use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HardwareProfile {
    pub os_name: String,
    pub os_build: String,
    pub cpu_model: String,
    pub cpu_p_cores: u32,
    pub cpu_e_cores: u32,
    pub cpu_logical_threads: u32,
    pub cpu_locked_multiplier: bool,
    pub gpu_model: String,
    pub ram_total_gb: f64,
    pub ram_free_gb: f64,
    pub ram_used_percent: f32,
    pub standby_list_mb: Option<u64>,
    pub timer_resolution_current_100ns: Option<u32>,
    pub timer_resolution_min_100ns: Option<u32>,
    pub timer_resolution_max_100ns: Option<u32>,
    pub hags_enabled: bool,
    pub game_mode_enabled: bool,
    pub game_dvr_disabled: bool,
    pub power_plan_name: String,
    pub peripherals: Vec<PeripheralStatus>,
    pub is_elevated: bool,
    pub captured_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PeripheralStatus {
    pub id: String,
    pub display_name: String,
    pub kind: String,
    pub mode: String,
    pub vendor_product_hint: String,
    pub connected: bool,
    pub usb_selective_suspend_disabled: bool,
    pub power_management_warning: Option<String>,
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RawInputSample {
    pub timestamp_qpc: u64,
    pub delta_us: f64,
    pub device_kind: String,
    pub event_code: String,
    pub dx: i32,
    pub dy: i32,
    pub wheel_delta: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InputStatsSummary {
    pub total_events: usize,
    pub polling_hz_avg: f64,
    pub polling_hz_peak: f64,
    pub interval_min_us: f64,
    pub interval_max_us: f64,
    pub interval_avg_us: f64,
    pub jitter_std_dev_us: f64,
    pub chatter_events_under_40ms: usize,
    pub rollover_peak: usize,
    pub missed_reports_estimate: usize,
    pub qpc_frequency_hz: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TweakCategory {
    CpuPower,
    GpuGraphics,
    UsbInput,
    WindowsLatencyRam,
    Network,
    Audio,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RiskLevel {
    Basso,
    Medio,
    Alto,
}

impl Default for RiskLevel {
    fn default() -> Self {
        RiskLevel::Basso
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TweakDiffItem {
    pub id: String,
    pub title: String,
    pub category: TweakCategory,
    pub target_hardware: String,
    pub registry_or_command: String,
    pub current_value: String,
    pub target_value: String,
    pub default_value: String,
    pub description: String,
    pub anti_cheat_safe: bool,
    pub requires_reboot: bool,
    pub requires_admin: bool,
    pub applied: bool,
    #[serde(default)]
    pub risk_level: RiskLevel,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupEntry {
    /// "registry" for exact HKLM/HKCU value rollback, or "command" for powercfg/netsh/sc/ps1 rollback.
    #[serde(default = "default_entry_kind")]
    pub entry_kind: String,
    pub key_path: String,
    pub value_name: String,
    pub value_type: String,
    pub previous_value: Option<String>,
    pub applied_value: String,
    /// Exact rollback command used when entry_kind == "command" (or fallback).
    #[serde(default)]
    pub restore_command: Option<String>,
}

fn default_entry_kind() -> String {
    "registry".into()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestorePointResult {
    pub created: bool,
    pub description: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RestoreReport {
    pub restored_count: usize,
    pub skipped_count: usize,
    pub failed: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupSnapshot {
    pub id: String,
    pub label: String,
    pub profile_id: Option<String>,
    pub created_at: String,
    pub sha256_hash: String,
    pub os_build: String,
    #[serde(default)]
    pub restore_point: Option<RestorePointResult>,
    pub entries: Vec<BackupEntry>,
    pub applied_tweak_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OptimizationProfile {
    pub id: String,
    pub name: String,
    pub subtitle: String,
    pub description: String,
    pub recommended_timer_100ns: u32,
    pub fortnite_fps_cap: u32,
    pub nvidia_reflex_mode: String,
    pub tweak_ids: Vec<String>,
    pub builtin: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NetworkAdapterAudit {
    pub interface_name: String,
    pub interface_guid: String,
    pub connection_type: String,
    pub link_speed_mbps: u64,
    pub eee_disabled: bool,
    pub power_saving_disabled: bool,
    pub tcp_ack_frequency: Option<u32>,
    pub tcp_no_delay: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PingBenchmarkResult {
    pub host: String,
    pub label: String,
    pub region: String,
    pub sent: usize,
    pub received: usize,
    pub packet_loss_percent: f64,
    pub min_ms: f64,
    pub avg_ms: f64,
    pub max_ms: f64,
    pub jitter_ms: f64,
    pub samples_ms: Vec<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrosshairOverlayConfig {
    pub enabled: bool,
    pub hotkey: String,
    pub shape: String,
    pub thickness: f32,
    pub length_x: f32,
    pub length_y: f32,
    pub gap: f32,
    pub dot: bool,
    pub dot_size: f32,
    pub outline: bool,
    pub outline_thickness: f32,
    pub outline_opacity: f32,
    pub color_hex: String,
    pub rotation_deg: f32,
    pub opacity: f32,
    pub resolution_preset: String,
    pub offset_x: i32,
    pub offset_y: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FortniteIniField {
    pub section: String,
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FortniteIniReport {
    pub path: String,
    pub exists: bool,
    pub is_read_only: bool,
    pub backup_path: Option<String>,
    pub raw_content: String,
    pub fields: Vec<FortniteIniField>,
}
