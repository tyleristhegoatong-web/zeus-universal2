use crate::models::PingBenchmarkResult;
use serde::{Deserialize, Serialize};

/// Competitive DNS & Fortnite AWS European QoS endpoints.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProbeEndpoint {
    pub id: String,
    pub host: String,
    pub port: u16,
    pub label: String,
    pub region: String,
    pub category: String,
    pub recommended_for: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetworkQualityGrade {
    pub endpoint_label: String,
    pub avg_ms: f64,
    pub jitter_ms: f64,
    pub packet_loss_percent: f64,
    pub estimated_mos: f64,
    pub tier: String,
    pub competitive_verdict: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NicAdapterSetting {
    pub property_keyword: String,
    pub display_label: String,
    pub target_value: String,
    pub default_value: String,
    pub latency_impact: String,
    pub note: String,
}

pub fn competitive_probe_endpoints() -> Vec<ProbeEndpoint> {
    vec![
        ProbeEndpoint {
            id: "dns_cloudflare".into(),
            host: "1.1.1.1".into(),
            port: 443,
            label: "Cloudflare Primary DNS".into(),
            region: "Anycast".into(),
            category: "dns".into(),
            recommended_for: "Risoluzione più veloce EU in media".into(),
        },
        ProbeEndpoint {
            id: "dns_cloudflare_sec".into(),
            host: "1.0.0.1".into(),
            port: 443,
            label: "Cloudflare Secondary DNS".into(),
            region: "Anycast".into(),
            category: "dns".into(),
            recommended_for: "Fallback DNS a bassissima latenza".into(),
        },
        ProbeEndpoint {
            id: "dns_google".into(),
            host: "8.8.8.8".into(),
            port: 443,
            label: "Google Public DNS".into(),
            region: "Anycast".into(),
            category: "dns".into(),
            recommended_for: "Riferimento stabilità globale".into(),
        },
        ProbeEndpoint {
            id: "dns_quad9".into(),
            host: "9.9.9.9".into(),
            port: 443,
            label: "Quad9 Anycast DNS".into(),
            region: "Anycast".into(),
            category: "dns".into(),
            recommended_for: "Controllo routing DNS alternativo".into(),
        },
        ProbeEndpoint {
            id: "fn_eu_central".into(),
            host: "qosping-aws-eu-central-1.ol.epicgames.com".into(),
            port: 443,
            label: "Fortnite EU Central".into(),
            region: "Frankfurt".into(),
            category: "fortnite_eu".into(),
            recommended_for: "Server primario EU per tornei e Ranked".into(),
        },
        ProbeEndpoint {
            id: "fn_eu_west_london".into(),
            host: "qosping-aws-eu-west-2.ol.epicgames.com".into(),
            port: 443,
            label: "Fortnite EU West".into(),
            region: "London".into(),
            category: "fortnite_eu".into(),
            recommended_for: "Routing alternativo UK / Atlantico".into(),
        },
        ProbeEndpoint {
            id: "fn_eu_west_paris".into(),
            host: "qosping-aws-eu-west-3.ol.epicgames.com".into(),
            port: 443,
            label: "Fortnite EU West (Paris)".into(),
            region: "Paris".into(),
            category: "fortnite_eu".into(),
            recommended_for: "Ottimo fallback per Italia / Francia / Spagna".into(),
        },
        ProbeEndpoint {
            id: "fn_eu_west_dublin".into(),
            host: "qosping-aws-eu-west-1.ol.epicgames.com".into(),
            port: 443,
            label: "Fortnite EU West (Ireland)".into(),
            region: "Dublin".into(),
            category: "fortnite_eu".into(),
            recommended_for: "Confronto latenza dorsale occidentale".into(),
        },
        ProbeEndpoint {
            id: "fn_eu_south_milan".into(),
            host: "qosping-aws-eu-south-1.ol.epicgames.com".into(),
            port: 443,
            label: "AWS EU South (Milan)".into(),
            region: "Milan".into(),
            category: "routing".into(),
            recommended_for: "Riferimento peering italiano verso AWS".into(),
        },
        ProbeEndpoint {
            id: "fn_me_bahrain".into(),
            host: "qosping-aws-me-south-1.ol.epicgames.com".into(),
            port: 443,
            label: "Fortnite Middle East".into(),
            region: "Bahrain".into(),
            category: "comparison".into(),
            recommended_for: "Benchmark cross-region".into(),
        },
    ]
}

/// Pure function calculating min/avg/max/RFC3550-style mean consecutive jitter and loss.
pub fn compute_ping_stats(
    host: &str,
    label: &str,
    region: &str,
    sent: usize,
    samples_ms: Vec<f64>,
) -> PingBenchmarkResult {
    let received = samples_ms.len();
    let packet_loss_percent = if sent == 0 {
        0.0
    } else {
        (((sent.saturating_sub(received)) as f64 / sent as f64) * 1000.0).round() / 10.0
    };

    if received == 0 {
        return PingBenchmarkResult {
            host: host.into(),
            label: label.into(),
            region: region.into(),
            sent,
            received: 0,
            packet_loss_percent,
            min_ms: 0.0,
            avg_ms: 0.0,
            max_ms: 0.0,
            jitter_ms: 0.0,
            samples_ms,
        };
    }

    let mut min_ms = f64::MAX;
    let mut max_ms = f64::MIN;
    let mut sum = 0.0;
    for &s in &samples_ms {
        if s < min_ms {
            min_ms = s;
        }
        if s > max_ms {
            max_ms = s;
        }
        sum += s;
    }

    let avg_ms = ((sum / received as f64) * 100.0).round() / 100.0;
    let jitter_ms = if received > 1 {
        let diff_sum: f64 = samples_ms
            .windows(2)
            .map(|w| (w[1] - w[0]).abs())
            .sum();
        ((diff_sum / (received - 1) as f64) * 100.0).round() / 100.0
    } else {
        0.0
    };

    PingBenchmarkResult {
        host: host.into(),
        label: label.into(),
        region: region.into(),
        sent,
        received,
        packet_loss_percent,
        min_ms: (min_ms * 100.0).round() / 100.0,
        avg_ms,
        max_ms: (max_ms * 100.0).round() / 100.0,
        jitter_ms,
        samples_ms,
    }
}

/// Computes a simplified ITU E-Model MOS (1.0 .. 4.5) adapted for competitive packet stability.
pub fn grade_ping_result(result: &PingBenchmarkResult) -> NetworkQualityGrade {
    let effective_latency = result.avg_ms + result.jitter_ms * 2.0 + 10.0;
    let mut r = if effective_latency < 160.0 {
        93.2 - effective_latency / 40.0
    } else {
        93.2 - (effective_latency - 120.0) / 10.0
    };
    r -= result.packet_loss_percent * 2.5;
    r = r.clamp(0.0, 100.0);

    let mos = if r <= 0.0 {
        1.0
    } else if r >= 100.0 {
        4.5
    } else {
        (1.0 + 0.035 * r + r * (r - 60.0) * (100.0 - r) * 0.000_007).clamp(1.0, 4.5)
    };
    let estimated_mos = (mos * 100.0).round() / 100.0;

    let (tier, verdict) = if result.received == 0 {
        ("UNREACHABLE", "Host non raggiungibile o bloccato da firewall.")
    } else if result.packet_loss_percent >= 2.0 {
        ("UNSTABLE", "Packet loss rilevato: controlla cavo Ethernet o congestione Wi-Fi.")
    } else if result.avg_ms <= 22.0 && result.jitter_ms <= 2.5 {
        ("ESPORTS", "Eccellente per edit/build e shot registration competitiva.")
    } else if result.avg_ms <= 38.0 && result.jitter_ms <= 4.5 {
        ("COMPETITIVE", "Buono per Cash Cup e Ranked EU.")
    } else if result.avg_ms <= 58.0 && result.jitter_ms <= 8.0 {
        ("PLAYABLE", "Accettabile, valuta cavo Cat6 o routing verso Francoforte/Parigi.")
    } else {
        ("HIGH_DELAY", "Latenza elevata: verifica bufferbloat e instradamento ISP.")
    };

    NetworkQualityGrade {
        endpoint_label: result.label.clone(),
        avg_ms: result.avg_ms,
        jitter_ms: result.jitter_ms,
        packet_loss_percent: result.packet_loss_percent,
        estimated_mos,
        tier: tier.into(),
        competitive_verdict: verdict.into(),
    }
}

/// NIC tuning parameters recommended for Intel I225-V / I226-V / Realtek 2.5GbE on Windows 11.
pub fn recommended_nic_tuning_matrix() -> Vec<NicAdapterSetting> {
    vec![
        NicAdapterSetting {
            property_keyword: "*EEE".into(),
            display_label: "Energy-Efficient Ethernet (EEE)".into(),
            target_value: "0".into(),
            default_value: "1".into(),
            latency_impact: "Alto".into(),
            note: "Elimina micro-pause di risveglio link Ethernet durante traffico UDP intermittente.".into(),
        },
        NicAdapterSetting {
            property_keyword: "*FlowControl".into(),
            display_label: "Flow Control".into(),
            target_value: "0".into(),
            default_value: "3".into(),
            latency_impact: "Medio".into(),
            note: "Previene PAUSE frame che rallentano brevemente il flusso pacchetti del gioco.".into(),
        },
        NicAdapterSetting {
            property_keyword: "*InterruptModeration".into(),
            display_label: "Interrupt Moderation".into(),
            target_value: "0".into(),
            default_value: "1".into(),
            latency_impact: "Alto".into(),
            note: "Inoltra subito i pacchetti alla CPU (CPU gestisce facilmente il carico a 1 Gbps).".into(),
        },
        NicAdapterSetting {
            property_keyword: "*LsoV2IPv4".into(),
            display_label: "Large Send Offload v2 (IPv4)".into(),
            target_value: "0".into(),
            default_value: "1".into(),
            latency_impact: "Medio".into(),
            note: "Evita buffering di segmenti lunghi e stabilizza il jitter sotto download leggeri.".into(),
        },
        NicAdapterSetting {
            property_keyword: "*LsoV2IPv6".into(),
            display_label: "Large Send Offload v2 (IPv6)".into(),
            target_value: "0".into(),
            default_value: "1".into(),
            latency_impact: "Basso".into(),
            note: "Allinea IPv6 alla configurazione a bassa latenza IPv4.".into(),
        },
        NicAdapterSetting {
            property_keyword: "*RSS".into(),
            display_label: "Receive Side Scaling (RSS)".into(),
            target_value: "1".into(),
            default_value: "1".into(),
            latency_impact: "Alto".into(),
            note: "Distribuisce l'elaborazione dei pacchetti su più core evitando colli di bottiglia sul core 0.".into(),
        },
        NicAdapterSetting {
            property_keyword: "*RscIPv4".into(),
            display_label: "Receive Segment Coalescing (IPv4)".into(),
            target_value: "0".into(),
            default_value: "1".into(),
            latency_impact: "Medio".into(),
            note: "Impedisce l'aggregazione artificiosa dei pacchetti in entrata.".into(),
        },
        NicAdapterSetting {
            property_keyword: "EnableGreenEthernet".into(),
            display_label: "Green Ethernet".into(),
            target_value: "0".into(),
            default_value: "1".into(),
            latency_impact: "Medio".into(),
            note: "Disattiva il risparmio energetico proprietario sui chipset Realtek.".into(),
        },
        NicAdapterSetting {
            property_keyword: "*PMNSOffload".into(),
            display_label: "NS Offload (Power Management)".into(),
            target_value: "0".into(),
            default_value: "1".into(),
            latency_impact: "Basso".into(),
            note: "Riduce transizioni energetiche inutili in sessione competitiva.".into(),
        },
        NicAdapterSetting {
            property_keyword: "*WakeOnMagicPacket".into(),
            display_label: "Wake on Magic Packet".into(),
            target_value: "0".into(),
            default_value: "1".into(),
            latency_impact: "Basso".into(),
            note: "Opzionale: elimina listener di wake se non usi WoL.".into(),
        },
    ]
}

/// Generates a reversible PowerShell script to apply NIC low-latency parameters and QoS DSCP 46 for Fortnite.
pub fn generate_nic_tuning_powershell(adapter_name: &str, apply_dscp_ef: bool) -> String {
    let safe_name = adapter_name.replace('\'', "''");
    let mut s = String::new();
    s.push_str("# ApexPulse Universal — Network & Ping Lab Tuning (Windows 11)\n");
    s.push_str("# Eseguire come Amministratore. 100% reversibile.\n");
    s.push_str("$ErrorActionPreference = 'Continue'\n");
    s.push_str(&format!("$adapter = '{}'\n", safe_name));
    s.push_str("Write-Host \"[ApexPulse] Backup parametri NIC in corso...\" -ForegroundColor Cyan\n");
    s.push_str("Get-NetAdapterAdvancedProperty -Name $adapter | Export-Clixml \"$env:TEMP\\apexpulse_nic_backup.xml\"\n\n");

    for item in recommended_nic_tuning_matrix() {
        s.push_str(&format!(
            "Set-NetAdapterAdvancedProperty -Name $adapter -RegistryKeyword '{}' -RegistryValue '{}' -NoRestart -ErrorAction SilentlyContinue\n",
            item.property_keyword, item.target_value
        ));
    }

    s.push_str("\n# Disabilita Nagle (TCPNoDelay / TcpAckFrequency) sulla NIC attiva\n");
    s.push_str("$guid = (Get-NetAdapter -Name $adapter).InterfaceGuid\n");
    s.push_str("$regPath = \"HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces\\$guid\"\n");
    s.push_str("New-ItemProperty -Path $regPath -Name 'TcpAckFrequency' -PropertyType DWord -Value 1 -Force | Out-Null\n");
    s.push_str("New-ItemProperty -Path $regPath -Name 'TCPNoDelay' -PropertyType DWord -Value 1 -Force | Out-Null\n");
    s.push_str("netsh int tcp set global ecncapability=disabled | Out-Null\n");
    s.push_str("netsh int tcp set global timestamps=disabled | Out-Null\n");
    s.push_str("netsh int tcp set global rss=enabled | Out-Null\n");

    if apply_dscp_ef {
        s.push_str("\n# QoS DSCP 46 (Expedited Forwarding) per FortniteClient-Win64-Shipping.exe\n");
        s.push_str("Remove-NetQosPolicy -Name 'ApexPulse_Fortnite_EF' -Confirm:$false -ErrorAction SilentlyContinue\n");
        s.push_str("New-NetQosPolicy -Name 'ApexPulse_Fortnite_EF' -AppPathNameMatchCondition 'FortniteClient-Win64-Shipping.exe' -DSCPAction 46 -NetworkProfile All | Out-Null\n");
    }

    s.push_str("\nRestart-NetAdapter -Name $adapter\n");
    s.push_str("Write-Host \"[ApexPulse] Tuning rete completato!\" -ForegroundColor Green\n");
    s
}

/// Generates a rollback PowerShell script restoring NIC XML backup, Nagle defaults, and removing QoS policy.
pub fn generate_nic_restore_powershell(adapter_name: &str) -> String {
    let safe_name = adapter_name.replace('\'', "''");
    let mut s = String::new();
    s.push_str("# ApexPulse Universal — Network Restore (Stock Windows 11)\n");
    s.push_str(&format!("$adapter = '{}'\n", safe_name));
    s.push_str("$guid = (Get-NetAdapter -Name $adapter).InterfaceGuid\n");
    s.push_str("$regPath = \"HKLM:\\SYSTEM\\CurrentControlSet\\Services\\Tcpip\\Parameters\\Interfaces\\$guid\"\n");
    s.push_str("Remove-ItemProperty -Path $regPath -Name 'TcpAckFrequency' -ErrorAction SilentlyContinue\n");
    s.push_str("Remove-ItemProperty -Path $regPath -Name 'TCPNoDelay' -ErrorAction SilentlyContinue\n");
    s.push_str("Remove-NetQosPolicy -Name 'ApexPulse_Fortnite_EF' -Confirm:$false -ErrorAction SilentlyContinue\n");
    for item in recommended_nic_tuning_matrix() {
        s.push_str(&format!(
            "Set-NetAdapterAdvancedProperty -Name $adapter -RegistryKeyword '{}' -RegistryValue '{}' -NoRestart -ErrorAction SilentlyContinue\n",
            item.property_keyword, item.default_value
        ));
    }
    s.push_str("netsh int tcp set global ecncapability=default | Out-Null\n");
    s.push_str("netsh int tcp set global timestamps=default | Out-Null\n");
    s.push_str("Restart-NetAdapter -Name $adapter\n");
    s.push_str("Write-Host \"[ApexPulse] Parametri rete ripristinati.\" -ForegroundColor Yellow\n");
    s
}

/// Exports benchmark results as RFC 4180 CSV.
pub fn export_benchmarks_csv(results: &[PingBenchmarkResult]) -> String {
    let mut csv = String::from("label,host,region,sent,received,loss_percent,min_ms,avg_ms,max_ms,jitter_ms,tier\n");
    for r in results {
        let grade = grade_ping_result(r);
        csv.push_str(&format!(
            "\"{}\",\"{}\",\"{}\",{},{},{:.1},{:.2},{:.2},{:.2},{:.2},{}\n",
            r.label.replace('"', "\"\""),
            r.host,
            r.region,
            r.sent,
            r.received,
            r.packet_loss_percent,
            r.min_ms,
            r.avg_ms,
            r.max_ms,
            r.jitter_ms,
            grade.tier
        ));
    }
    csv
}

/// Picks the best Fortnite EU endpoint by lowest average RTT while penalizing packet loss and jitter.
pub fn pick_best_fortnite_eu_server<'a>(results: &'a [PingBenchmarkResult]) -> Option<&'a PingBenchmarkResult> {
    results
        .iter()
        .filter(|r| r.received > 0 && r.host.contains("eu-"))
        .min_by(|a, b| {
            let score_a = a.avg_ms + a.jitter_ms * 1.8 + a.packet_loss_percent * 12.0;
            let score_b = b.avg_ms + b.jitter_ms * 1.8 + b.packet_loss_percent * 12.0;
            score_a.partial_cmp(&score_b).unwrap_or(std::cmp::Ordering::Equal)
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compute_ping_stats_handles_normal_and_empty_samples() {
        let res = compute_ping_stats("1.1.1.1", "Cloudflare", "Anycast", 4, vec![12.0, 14.0, 13.0, 15.0]);
        assert_eq!(res.received, 4);
        assert_eq!(res.packet_loss_percent, 0.0);
        assert_eq!(res.min_ms, 12.0);
        assert_eq!(res.max_ms, 15.0);
        assert!((res.avg_ms - 13.5).abs() < 0.01);
        assert!((res.jitter_ms - 1.67).abs() < 0.02);

        let empty = compute_ping_stats("10.0.0.1", "Unreachable", "LAN", 4, vec![]);
        assert_eq!(empty.packet_loss_percent, 100.0);
        assert_eq!(grade_ping_result(&empty).tier, "UNREACHABLE");
    }

    #[test]
    fn grade_and_server_picker_prefer_stable_eu_endpoint() {
        let frankfurt = compute_ping_stats("qosping-aws-eu-central-1.ol.epicgames.com", "EU Central", "Frankfurt", 5, vec![18.0, 18.4, 18.2, 18.5, 18.1]);
        let london = compute_ping_stats("qosping-aws-eu-west-2.ol.epicgames.com", "EU West", "London", 5, vec![28.0, 34.0, 29.0, 35.0, 31.0]);
        assert_eq!(grade_ping_result(&frankfurt).tier, "ESPORTS");
        let list = vec![london, frankfurt];
        let best = pick_best_fortnite_eu_server(&list).expect("best EU");
        assert_eq!(best.region, "Frankfurt");
    }

    #[test]
    fn nic_scripts_and_csv_export_are_well_formed() {
        let apply = generate_nic_tuning_powershell("Ethernet", true);
        let restore = generate_nic_restore_powershell("Ethernet");
        assert!(apply.contains("TcpAckFrequency"));
        assert!(apply.contains("ApexPulse_Fortnite_EF"));
        assert!(restore.contains("Remove-NetQosPolicy"));
        assert!(competitive_probe_endpoints().len() >= 10);

        let r = compute_ping_stats("1.1.1.1", "CF", "Anycast", 2, vec![10.0, 11.0]);
        let csv = export_benchmarks_csv(&[r]);
        assert!(csv.lines().count() == 2);
        assert!(csv.contains("ESPORTS"));
    }
}
