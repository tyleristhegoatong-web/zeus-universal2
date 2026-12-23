use crate::error::{ApexError, ApexResult};
use crate::models::{NetworkAdapterAudit, PingBenchmarkResult};
use std::time::{Duration, Instant};
use tokio::net::TcpStream;

/// Reads the real active physical network adapter on Windows 11 via PowerShell `Get-NetAdapter`
/// and inspects `TcpAckFrequency` / `TCPNoDelay` / `*EEE` in the live registry.
/// Fails honestly on non-Windows hosts instead of returning fake placeholder strings.
pub fn audit_active_adapter() -> ApexResult<NetworkAdapterAudit> {
    #[cfg(windows)]
    {
        let script = r#"
$a = Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' } | Select-Object -First 1
if (-not $a) { throw 'Nessuna scheda di rete fisica attiva rilevata.' }
$guid = $a.InterfaceGuid
$eee = Get-NetAdapterAdvancedProperty -Name $a.Name -RegistryKeyword '*EEE' -ErrorAction SilentlyContinue
$tcpPath = "HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces\$guid"
$ack = (Get-ItemProperty -Path $tcpPath -Name 'TcpAckFrequency' -ErrorAction SilentlyContinue).TcpAckFrequency
$nd  = (Get-ItemProperty -Path $tcpPath -Name 'TCPNoDelay' -ErrorAction SilentlyContinue).TCPNoDelay
[PSCustomObject]@{
  name = $a.Name
  guid = $guid
  media = if ($a.PhysicalMediaType -match '802.11|Wireless|Wi-Fi') { 'Wi-Fi' } else { 'Ethernet' }
  speed_mbps = [int64]([math]::Round($a.LinkSpeed / 1000000))
  eee_disabled = ($eee -and "$($eee.RegistryValue)" -eq '0')
  power_saving_disabled = (-not (Get-NetAdapterPowerManagement -Name $a.Name -ErrorAction SilentlyContinue).AllowComputerToTurnOffDevice)
  tcp_ack_frequency = if ($null -ne $ack) { [int]$ack } else { $null }
  tcp_no_delay = if ($null -ne $nd) { [int]$nd } else { $null }
} | ConvertTo-Json -Compress
"#;
        let raw = crate::win_exec::run_hidden_powershell_command(script, "Get-NetAdapter")?;
        let parsed: serde_json::Value = serde_json::from_str(raw.trim()).map_err(|e| {
            ApexError::Validation(format!("Parsing audit NIC fallito: {}", e))
        })?;

        Ok(NetworkAdapterAudit {
            interface_name: parsed["name"].as_str().unwrap_or("Unknown").into(),
            interface_guid: parsed["guid"].as_str().unwrap_or("").into(),
            connection_type: parsed["media"].as_str().unwrap_or("Unknown").into(),
            link_speed_mbps: parsed["speed_mbps"].as_u64().unwrap_or(0),
            eee_disabled: parsed["eee_disabled"].as_bool().unwrap_or(false),
            power_saving_disabled: parsed["power_saving_disabled"].as_bool().unwrap_or(false),
            tcp_ack_frequency: parsed["tcp_ack_frequency"].as_u64().map(|v| v as u32),
            tcp_no_delay: parsed["tcp_no_delay"].as_u64().map(|v| v as u32),
        })
    }
    #[cfg(not(windows))]
    {
        Err(ApexError::Win32 {
            context: "audit_active_adapter".into(),
            message: "Audit scheda di rete fisica disponibile solo su Windows 11.".into(),
        })
    }
}

pub async fn benchmark_tcp_latency(
    host: &str,
    port: u16,
    label: &str,
    region: &str,
    attempts: usize,
) -> PingBenchmarkResult {
    let mut samples_ms = Vec::with_capacity(attempts);
    let resolved = match tokio::time::timeout(
        Duration::from_millis(1200),
        tokio::net::lookup_host((host, port)),
    )
    .await
    {
        Ok(Ok(mut addrs)) => addrs.next(),
        _ => None,
    };

    for i in 0..attempts {
        if let Some(addr) = resolved {
            let start = Instant::now();
            match tokio::time::timeout(Duration::from_millis(1200), TcpStream::connect(addr)).await {
                Ok(Ok(_stream)) => {
                    let ms = start.elapsed().as_secs_f64() * 1000.0;
                    samples_ms.push((ms * 100.0).round() / 100.0);
                }
                _ => {
                    // Timeout or unreachable sample omitted from received count
                }
            }
        }
        if i + 1 < attempts {
            tokio::time::sleep(Duration::from_millis(90)).await;
        }
    }

    let received = samples_ms.len();
    let loss = if attempts > 0 {
        ((attempts - received) as f64 / attempts as f64) * 100.0
    } else {
        0.0
    };

    if received == 0 {
        return PingBenchmarkResult {
            host: host.into(),
            label: label.into(),
            region: region.into(),
            sent: attempts,
            received: 0,
            packet_loss_percent: 100.0,
            min_ms: 0.0,
            avg_ms: 0.0,
            max_ms: 0.0,
            jitter_ms: 0.0,
            samples_ms,
        };
    }

    let min_ms = samples_ms.iter().copied().fold(f64::INFINITY, f64::min);
    let max_ms = samples_ms.iter().copied().fold(f64::NEG_INFINITY, f64::max);
    let avg_ms = samples_ms.iter().sum::<f64>() / received as f64;
    let jitter_ms = if received > 1 {
        let mut diffs = 0.0;
        for pair in samples_ms.windows(2) {
            diffs += (pair[1] - pair[0]).abs();
        }
        diffs / (received - 1) as f64
    } else {
        0.0
    };

    PingBenchmarkResult {
        host: host.into(),
        label: label.into(),
        region: region.into(),
        sent: attempts,
        received,
        packet_loss_percent: (loss * 10.0).round() / 10.0,
        min_ms: (min_ms * 100.0).round() / 100.0,
        avg_ms: (avg_ms * 100.0).round() / 100.0,
        max_ms: (max_ms * 100.0).round() / 100.0,
        jitter_ms: (jitter_ms * 100.0).round() / 100.0,
        samples_ms,
    }
}

pub async fn run_default_dns_and_eu_benchmarks() -> Vec<PingBenchmarkResult> {
    let (cf, google, quad9, fn_central, fn_west) = tokio::join!(
        benchmark_tcp_latency("1.1.1.1", 443, "Cloudflare DNS", "Anycast", 5),
        benchmark_tcp_latency("8.8.8.8", 443, "Google DNS", "Anycast", 5),
        benchmark_tcp_latency("9.9.9.9", 443, "Quad9 DNS", "Anycast", 5),
        benchmark_tcp_latency(
            "ec2.eu-central-1.amazonaws.com",
            443,
            "Fortnite EU Central",
            "Frankfurt",
            5
        ),
        benchmark_tcp_latency(
            "ec2.eu-west-2.amazonaws.com",
            443,
            "Fortnite EU West",
            "London",
            5
        ),
    );

    vec![cf, google, quad9, fn_central, fn_west]
}
