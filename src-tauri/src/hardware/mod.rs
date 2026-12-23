//! Rilevamento hardware e regole per brand. Un brand nuovo = un file + una riga in `advice`.
mod amd;
mod amd_gpu;
mod arc;
mod intel;
mod nvidia;
mod peripherals;
mod ram;

use serde::{Deserialize, Serialize};
use std::sync::OnceLock;

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Hardware {
    pub cpu: String,
    pub cores: u32,
    pub threads: u32,
    pub gpus: Vec<String>,
    pub gpu_driver: String,
    pub ram_type: u32,
    pub ram_modules: u32,
    pub ram_speed: u32,
    pub ram_rated: u32,
    pub board: String,
    pub bios: String,
    pub disks: Vec<String>,
    pub refresh_hz: u32,
    pub refresh_max_hz: u32,
    pub devices: Vec<String>,
}

const SCRIPT: &str = r#"
$ErrorActionPreference='SilentlyContinue'
$c=Get-CimInstance Win32_Processor|Select-Object -First 1
$v=@(Get-CimInstance Win32_VideoController)
$m=@(Get-CimInstance Win32_PhysicalMemory)
$b=Get-CimInstance Win32_BaseBoard
[pscustomobject]@{
 cpu="$($c.Name)".Trim(); cores=[int]$c.NumberOfCores; threads=[int]$c.NumberOfLogicalProcessors
 gpus=@($v|ForEach-Object Name); gpu_driver="$($v[0].DriverVersion)"
 ram_type=[int]$m[0].SMBIOSMemoryType; ram_modules=$m.Count
 ram_speed=[int]$m[0].ConfiguredClockSpeed; ram_rated=[int]$m[0].Speed
 board="$($b.Manufacturer) $($b.Product)"; bios="$((Get-CimInstance Win32_BIOS).SMBIOSBIOSVersion)"
 disks=@(Get-PhysicalDisk|ForEach-Object {"$($_.FriendlyName) ($($_.BusType) $($_.MediaType))"})
 refresh_hz=[int]($v.CurrentRefreshRate|Measure-Object -Maximum).Maximum
 refresh_max_hz=[int]($v.MaxRefreshRate|Measure-Object -Maximum).Maximum
 devices=@(Get-PnpDevice -PresentOnly|Where-Object InstanceId -match 'VID_'|ForEach-Object InstanceId)
}|ConvertTo-Json -Compress
"#;

static CACHE: OnceLock<Hardware> = OnceLock::new();

/// Se il rilevamento fallisce restituisce un profilo vuoto (solo tweak generici) e riproverà.
pub fn detect() -> Hardware {
    if let Some(hw) = CACHE.get() {
        return hw.clone();
    }
    let parsed = crate::win_exec::run_hidden_powershell_command(SCRIPT, "hwdetect")
        .ok()
        .and_then(|raw| serde_json::from_str::<Hardware>(raw.trim()).ok());
    match parsed {
        Some(hw) => CACHE.get_or_init(|| hw).clone(),
        None => Hardware::default(),
    }
}

impl Hardware {
    fn cpu_has(&self, word: &str) -> bool {
        self.cpu.to_lowercase().contains(word)
    }
    fn gpu_has(&self, word: &str) -> bool {
        self.gpus.iter().any(|g| g.to_lowercase().contains(word))
    }
}

/// Maschere di affinità (P-core, E-core, tutti). Senza ibrido non si limita nulla.
pub fn cpu_masks() -> (u64, u64, u64) {
    let hw = detect();
    let mask = |n: u32| if n >= 64 { u64::MAX } else { (1u64 << n) - 1 };
    let threads = if hw.threads > 0 {
        hw.threads
    } else {
        std::thread::available_parallelism().map_or(1, |n| n.get() as u32)
    };
    let all = mask(threads);
    if !intel::is_hybrid(&hw) {
        return (all, all, all);
    }
    let p = mask((hw.threads - hw.cores) * 2);
    (p, all & !p, all)
}

#[derive(Serialize)]
pub struct HardwareReport {
    pub hardware: Hardware,
    pub advice: Vec<String>,
}

#[tauri::command(async)]
pub fn cmd_detect_hardware() -> HardwareReport {
    let hw = detect();
    let mut advice = Vec::new();
    for module in [intel::advice, amd::advice, nvidia::advice, amd_gpu::advice, arc::advice, ram::advice, peripherals::advice] {
        advice.extend(module(&hw));
    }
    HardwareReport { hardware: hw, advice }
}

/// Motivo per cui un tweak non si può ATTIVARE su questo PC. Il ripristino resta sempre permesso.
pub fn blocked_reason(id: &str) -> Option<&'static str> {
    const UNSAFE: [&str; 9] = [
        "cpu_disable_spectre_meltdown_mitigations_warn",
        "cpu_disable_cfg_fortnite_ifeo",
        "cpu_disable_hypervisor_launch_off",
        "cpu_disable_tsx_mitigation_override",
        "cpu_disable_vbs_hvci_memory_integrity",
        "proc_disable_defender_rtp_policy_alto",
        "proc_pause_defender_realtime_exclusion_fortnite",
        "timer_bcdedit_nx_alwaysoff",
        "cpu_disable_defender_scan_fortnite",
    ];
    if UNSAFE.contains(&id) {
        return Some("Disattivato in Universal: riduce le protezioni di Windows.");
    }
    let hw = detect();
    let lower = id.to_lowercase();
    if (lower.contains("pcore") || lower.contains("ecore")) && !intel::is_hybrid(&hw) {
        return Some("Richiede una CPU Intel con P-core ed E-core.");
    }
    if (lower.contains("nvidia") || lower.starts_with("nv_")) && !hw.gpu_has("nvidia") {
        return Some("Richiede una GPU NVIDIA.");
    }
    None
}
