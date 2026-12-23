pub mod backup;
pub mod batch_engine;
pub mod benchmark;
pub mod crosshair_overlay;
pub mod crosshair_presets;
pub mod diagnostics;
pub mod dns_bench;
pub mod error;
pub mod fortnite_config;
pub mod fortnite_engine;
pub mod hardware;
pub mod input_analyzer;
pub mod input_lab;
pub mod license;
pub mod mod_cpu;
pub mod mod_fps_boost;
pub mod mod_gpu;
pub mod mod_kbm;
pub mod mod_ping;
pub mod mod_process;
pub mod mod_timer;
pub mod models;
pub mod network;
pub mod nvidia_nip;
pub mod persistence;
pub mod profiles;
pub mod reg_native;
pub mod scheduler;
pub mod telemetry;
pub mod tweak_commands;
pub mod tweaks;
pub mod win_exec;

use crate::benchmark::BenchmarkMetrics;
use crate::crosshair_presets::CrosshairPreset;
use crate::diagnostics::{DiagnosticReport, PreMatchChecklistItem};
use crate::dns_bench::{NetworkQualityGrade, NicAdapterSetting, ProbeEndpoint};
use crate::error::ApexResult;
use crate::fortnite_engine::{ActuationBindRow, FortnitePreset, LaunchArgDescriptor};
use crate::input_analyzer::InputDeepAnalysis;
use crate::input_lab::{
    compute_input_stats, export_samples_csv, export_samples_json, InputLabState, SharedInputLab,
};
use crate::models::{
    BackupSnapshot, CrosshairOverlayConfig, FortniteIniReport, HardwareProfile, InputStatsSummary,
    NetworkAdapterAudit, OptimizationProfile, PingBenchmarkResult, RestorePointResult,
    RestoreReport, TweakDiffItem,
};
use crate::nvidia_nip::NipSetting;
use crate::scheduler::{AffinityRecommendation, MmcssProfileSpec};
use crate::tweaks::{DryRunReport, TweakAuditSummary, TweakDetail};
use parking_lot::Mutex;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Manager, State};

#[tauri::command]
async fn cmd_get_hardware_profile() -> ApexResult<HardwareProfile> {
    tokio::task::spawn_blocking(telemetry::collect_hardware_profile)
        .await
        .map_err(|e| crate::error::ApexError::Tauri(format!("Hardware task join error: {}", e)))?
}

#[tauri::command]
async fn cmd_run_diagnostics() -> ApexResult<DiagnosticReport> {
    tokio::task::spawn_blocking(|| {
        let hw = telemetry::collect_hardware_profile()?;
        Ok(diagnostics::evaluate_hardware_profile(&hw))
    })
    .await
    .map_err(|e| crate::error::ApexError::Tauri(format!("Diagnostics task join error: {}", e)))?
}

#[tauri::command]
fn cmd_get_pre_match_checklist() -> Vec<PreMatchChecklistItem> {
    diagnostics::pre_match_checklist()
}

#[tauri::command]
fn cmd_set_timer_resolution(desired_100ns: u32, enable: bool) -> ApexResult<u32> {
    telemetry::set_timer_resolution_safe(desired_100ns, enable)
}

#[tauri::command]
async fn cmd_audit_tweaks() -> ApexResult<Vec<TweakDiffItem>> {
    tokio::task::spawn_blocking(tweaks::audit_tweaks)
        .await
        .map_err(|e| crate::error::ApexError::Tauri(format!("Audit tweaks join error: {}", e)))
}

#[tauri::command(async)]
fn cmd_get_detailed_tweaks() -> Vec<TweakDetail> {
    tweaks::build_detailed_tweak_catalog()
}

#[tauri::command]
fn cmd_get_tweak_summary() -> TweakAuditSummary {
    tweaks::summarize_tweak_catalog()
}

#[tauri::command]
fn cmd_export_tweaks_apply_ps1(selected_ids: Vec<String>, dry_run: bool) -> String {
    tweaks::generate_powershell_apply_script(&selected_ids, dry_run)
}

#[tauri::command]
fn cmd_export_tweaks_restore_ps1() -> String {
    tweaks::generate_powershell_restore_script()
}

#[tauri::command]
fn cmd_dry_run_tweaks(selected_ids: Vec<String>) -> ApexResult<DryRunReport> {
    tweaks::preview_dry_run(&selected_ids)
}

#[tauri::command]
fn cmd_create_restore_point(description: String) -> ApexResult<RestorePointResult> {
    backup::create_windows_restore_point(&description)
}

#[tauri::command]
fn cmd_parse_frametime_csv(csv_text: String) -> Option<BenchmarkMetrics> {
    benchmark::parse_frametime_csv(&csv_text)
}

#[tauri::command]
async fn cmd_apply_tweaks(
    app: AppHandle,
    selected_ids: Vec<String>,
    label: String,
    profile_id: Option<String>,
    require_restore_point: bool,
) -> ApexResult<BackupSnapshot> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| crate::error::ApexError::Tauri(e.to_string()))?;
    tokio::task::spawn_blocking(move || {
        let os_build = sysinfo::System::os_version().unwrap_or_else(|| "Windows 11".into());
        tweaks::apply_tweaks_with_backup(
            &dir,
            &os_build,
            &selected_ids,
            label,
            profile_id,
            require_restore_point,
        )
    })
    .await
    .map_err(|e| crate::error::ApexError::Tauri(format!("Task join error: {}", e)))?
}

#[tauri::command]
fn cmd_list_snapshots(app: AppHandle) -> ApexResult<Vec<BackupSnapshot>> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| crate::error::ApexError::Tauri(e.to_string()))?;
    backup::list_snapshots(&dir)
}

#[tauri::command]
async fn cmd_restore_snapshot(app: AppHandle, snapshot_id: String) -> ApexResult<RestoreReport> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| crate::error::ApexError::Tauri(e.to_string()))?;
    tokio::task::spawn_blocking(move || {
        let snap = backup::load_snapshot(&dir, &snapshot_id)?;
        backup::restore_snapshot_entries(&snap.entries)
    })
    .await
    .map_err(|e| crate::error::ApexError::Tauri(format!("Restore task join error: {}", e)))?
}

#[tauri::command]
fn cmd_get_profiles() -> Vec<OptimizationProfile> {
    profiles::builtin_profiles()
}

#[tauri::command]
fn cmd_get_scheduler_affinities() -> Vec<AffinityRecommendation> {
    scheduler::recommended_i5_13400f_affinities()
}

#[tauri::command]
fn cmd_get_mmcss_profiles() -> Vec<MmcssProfileSpec> {
    scheduler::recommended_mmcss_profiles()
}

#[tauri::command]
fn cmd_input_lab_start(state: State<'_, SharedInputLab>) {
    let mut lab = state.lock();
    lab.reset();
    lab.recording = true;
}

#[tauri::command]
fn cmd_input_lab_stop(state: State<'_, SharedInputLab>) -> InputStatsSummary {
    let mut lab = state.lock();
    lab.recording = false;
    compute_input_stats(&lab.samples, lab.chatter_count, lab.rollover_peak, lab.qpc_frequency_hz)
}

#[tauri::command]
fn cmd_input_lab_deep_analysis(state: State<'_, SharedInputLab>) -> InputDeepAnalysis {
    let lab = state.lock();
    input_analyzer::run_deep_input_analysis(&lab.samples, lab.qpc_frequency_hz)
}

#[tauri::command]
fn cmd_input_lab_export(state: State<'_, SharedInputLab>, path: String, format: String) -> ApexResult<usize> {
    let lab = state.lock();
    let dest = PathBuf::from(path);
    match format.as_str() {
        "csv" => export_samples_csv(&lab.samples, &dest),
        _ => export_samples_json(&lab.samples, &dest),
    }
}

#[tauri::command]
async fn cmd_audit_network() -> ApexResult<NetworkAdapterAudit> {
    tokio::task::spawn_blocking(network::audit_active_adapter)
        .await
        .map_err(|e| crate::error::ApexError::Tauri(format!("Network audit join error: {}", e)))?
}

#[tauri::command]
fn cmd_get_probe_endpoints() -> Vec<ProbeEndpoint> {
    dns_bench::competitive_probe_endpoints()
}

#[tauri::command]
fn cmd_get_nic_tuning_matrix() -> Vec<NicAdapterSetting> {
    dns_bench::recommended_nic_tuning_matrix()
}

#[tauri::command]
fn cmd_export_nic_ps1(adapter_name: String, apply_dscp_ef: bool) -> String {
    dns_bench::generate_nic_tuning_powershell(&adapter_name, apply_dscp_ef)
}

#[tauri::command]
fn cmd_grade_ping_results(results: Vec<PingBenchmarkResult>) -> Vec<NetworkQualityGrade> {
    results.iter().map(dns_bench::grade_ping_result).collect()
}

#[tauri::command]
async fn cmd_run_ping_benchmark() -> Vec<PingBenchmarkResult> {
    network::run_default_dns_and_eu_benchmarks().await
}

#[tauri::command]
fn cmd_get_crosshair_presets(category: Option<String>, query: String) -> Vec<CrosshairPreset> {
    crosshair_presets::filter_crosshair_presets(category.as_deref(), &query)
}

#[tauri::command]
fn cmd_set_crosshair_overlay(app: AppHandle, config: CrosshairOverlayConfig) -> ApexResult<()> {
    crosshair_overlay::apply_overlay_visibility(&app, &config)
}

#[tauri::command]
fn cmd_toggle_crosshair_overlay(app: AppHandle) -> ApexResult<bool> {
    crosshair_overlay::toggle_overlay(&app)
}

#[tauri::command]
fn cmd_read_fortnite_ini() -> ApexResult<FortniteIniReport> {
    fortnite_config::read_game_user_settings(&fortnite_config::default_game_user_settings_path())
}

#[tauri::command]
fn cmd_write_fortnite_ini(new_content: String, set_read_only: bool) -> ApexResult<String> {
    fortnite_config::write_game_user_settings_with_backup(
        &fortnite_config::default_game_user_settings_path(),
        &new_content,
        set_read_only,
    )
}

#[tauri::command]
fn cmd_get_fortnite_presets() -> Vec<FortnitePreset> {
    fortnite_engine::builtin_fortnite_presets()
}

#[tauri::command]
fn cmd_get_epic_launch_args() -> Vec<LaunchArgDescriptor> {
    fortnite_engine::epic_launch_arg_catalog()
}

#[tauri::command]
fn cmd_get_apex_pro_binds() -> Vec<ActuationBindRow> {
    fortnite_engine::apex_pro_recommended_binds()
}

#[tauri::command]
fn cmd_get_nvidia_nip_settings() -> Vec<NipSetting> {
    nvidia_nip::rtx_4060_fortnite_nip_settings()
}

#[tauri::command]
fn cmd_export_nvidia_nip_xml(selected_ids: Vec<String>) -> String {
    let label = if selected_ids.is_empty() {
        "Fortnite Competitive".to_string()
    } else {
        selected_ids.join(", ")
    };
    nvidia_nip::render_fortnite_nip_xml(&label)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let shared_lab: SharedInputLab = Arc::new(Mutex::new(InputLabState::new()));
    let shared_game_session: mod_process::SharedGameSession =
        Arc::new(Mutex::new(mod_process::GameSessionManager::default()));
    let shared_license = license::create_shared_license_state();
    mod_process::spawn_game_session_watcher(shared_game_session.clone());

    tauri::Builder::default()
        .manage(shared_lab)
        .manage(shared_game_session)
        .manage(shared_license)
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            cmd_get_hardware_profile,
            cmd_run_diagnostics,
            cmd_get_pre_match_checklist,
            cmd_set_timer_resolution,
            cmd_audit_tweaks,
            cmd_get_detailed_tweaks,
            cmd_get_tweak_summary,
            cmd_export_tweaks_apply_ps1,
            cmd_export_tweaks_restore_ps1,
            cmd_dry_run_tweaks,
            cmd_create_restore_point,
            cmd_parse_frametime_csv,
            cmd_apply_tweaks,
            cmd_list_snapshots,
            cmd_restore_snapshot,
            cmd_get_profiles,
            cmd_get_scheduler_affinities,
            cmd_get_mmcss_profiles,
            cmd_input_lab_start,
            cmd_input_lab_stop,
            cmd_input_lab_deep_analysis,
            cmd_input_lab_export,
            cmd_audit_network,
            cmd_get_probe_endpoints,
            cmd_get_nic_tuning_matrix,
            cmd_export_nic_ps1,
            cmd_grade_ping_results,
            cmd_run_ping_benchmark,
            cmd_get_crosshair_presets,
            cmd_set_crosshair_overlay,
            cmd_toggle_crosshair_overlay,
            cmd_read_fortnite_ini,
            cmd_write_fortnite_ini,
            cmd_get_fortnite_presets,
            cmd_get_epic_launch_args,
            cmd_get_apex_pro_binds,
            cmd_get_nvidia_nip_settings,
            cmd_export_nvidia_nip_xml,
            tweak_commands::cmd_tweak_kbm_epp_off,
            tweak_commands::cmd_restore_kbm_epp_off,
            tweak_commands::cmd_tweak_kbm_markc_fix,
            tweak_commands::cmd_restore_kbm_markc_fix,
            tweak_commands::cmd_tweak_kbm_mouse_queue,
            tweak_commands::cmd_restore_kbm_mouse_queue,
            tweak_commands::cmd_tweak_kbm_keyboard_queue,
            tweak_commands::cmd_restore_kbm_keyboard_queue,
            tweak_commands::cmd_tweak_kbm_accessibility_keys_off,
            tweak_commands::cmd_restore_kbm_accessibility_keys_off,
            tweak_commands::cmd_tweak_kbm_keyboard_repeat_max,
            tweak_commands::cmd_restore_kbm_keyboard_repeat_max,
            tweak_commands::cmd_tweak_kbm_polling_usb_no_suspend,
            tweak_commands::cmd_restore_kbm_polling_usb_no_suspend,
            tweak_commands::cmd_tweak_cpu_apexpulse_ultimate_plan,
            tweak_commands::cmd_restore_cpu_apexpulse_ultimate_plan,
            tweak_commands::cmd_tweak_cpu_cstates_throttle_reduced,
            tweak_commands::cmd_restore_cpu_cstates_throttle_reduced,
            tweak_commands::cmd_tweak_cpu_fortnite_ifeo_priority,
            tweak_commands::cmd_restore_cpu_fortnite_ifeo_priority,
            tweak_commands::cmd_tweak_cpu_win32_priority_separation,
            tweak_commands::cmd_restore_cpu_win32_priority_separation,
            tweak_commands::cmd_tweak_cpu_ecore_background_offload,
            tweak_commands::cmd_restore_cpu_ecore_background_offload,
            tweak_commands::cmd_detect_gpu_vendor,
            tweak_commands::cmd_tweak_gpu_hags_enable,
            tweak_commands::cmd_restore_gpu_hags_enable,
            tweak_commands::cmd_tweak_gpu_disable_mpo,
            tweak_commands::cmd_restore_gpu_disable_mpo,
            tweak_commands::cmd_tweak_gpu_nvidia_low_latency_ultra,
            tweak_commands::cmd_restore_gpu_nvidia_low_latency_ultra,
            tweak_commands::cmd_tweak_gpu_nvidia_prefer_max_perf,
            tweak_commands::cmd_restore_gpu_nvidia_prefer_max_perf,
            tweak_commands::cmd_tweak_gpu_nvidia_shader_cache_unlimited,
            tweak_commands::cmd_restore_gpu_nvidia_shader_cache_unlimited,
            tweak_commands::cmd_tweak_gpu_amd_antilag_tuning,
            tweak_commands::cmd_restore_gpu_amd_antilag_tuning,
            tweak_commands::cmd_tweak_timer_res_05ms_service,
            tweak_commands::cmd_restore_timer_res_05ms_service,
            tweak_commands::cmd_tweak_timer_bcdedit_dynamic_tick_off,
            tweak_commands::cmd_restore_timer_bcdedit_dynamic_tick_off,
            tweak_commands::cmd_tweak_timer_bcdedit_hpet_off,
            tweak_commands::cmd_restore_timer_bcdedit_hpet_off,
            tweak_commands::cmd_tweak_ping_disable_nagle,
            tweak_commands::cmd_restore_ping_disable_nagle,
            tweak_commands::cmd_tweak_ping_network_throttling_mmcss,
            tweak_commands::cmd_restore_ping_network_throttling_mmcss,
            tweak_commands::cmd_tweak_ping_nic_interrupt_eee_power,
            tweak_commands::cmd_restore_ping_nic_interrupt_eee_power,
            tweak_commands::cmd_tweak_proc_disable_telemetry,
            tweak_commands::cmd_restore_proc_disable_telemetry,
            tweak_commands::cmd_tweak_proc_disable_gamebar_dvr,
            tweak_commands::cmd_restore_proc_disable_gamebar_dvr,
            tweak_commands::cmd_tweak_proc_disable_background_apps,
            tweak_commands::cmd_restore_proc_disable_background_apps,
            tweak_commands::cmd_tweak_proc_disable_cortana_copilot,
            tweak_commands::cmd_restore_proc_disable_cortana_copilot,
            tweak_commands::cmd_tweak_proc_pause_search_indexing,
            tweak_commands::cmd_restore_proc_pause_search_indexing,
            tweak_commands::cmd_game_session_set,
            tweak_commands::cmd_game_session_status,
            tweak_commands::cmd_tweak_fps_clean_shader_temp_caches,
            tweak_commands::cmd_restore_fps_clean_shader_temp_caches,
            tweak_commands::cmd_tweak_fps_disable_fso_high_perf_gpu,
            tweak_commands::cmd_restore_fps_disable_fso_high_perf_gpu,
            tweak_commands::cmd_tweak_fps_fortnite_ini_performance_preset,
            tweak_commands::cmd_restore_fps_fortnite_ini_performance_preset,
            tweak_commands::cmd_tweak_kbm_mouse_sensitivity_raw_10,
            tweak_commands::cmd_restore_kbm_mouse_sensitivity_raw_10,
            tweak_commands::cmd_tweak_kbm_mouse_hover_time_min,
            tweak_commands::cmd_restore_kbm_mouse_hover_time_min,
            tweak_commands::cmd_tweak_kbm_mouse_trails_snap_off,
            tweak_commands::cmd_restore_kbm_mouse_trails_snap_off,
            tweak_commands::cmd_tweak_kbm_hid_thread_priority_31,
            tweak_commands::cmd_restore_kbm_hid_thread_priority_31,
            tweak_commands::cmd_tweak_kbm_usb_wmi_power_lock,
            tweak_commands::cmd_restore_kbm_usb_wmi_power_lock,
            tweak_commands::cmd_tweak_kbm_csrss_input_priority,
            tweak_commands::cmd_restore_kbm_csrss_input_priority,
            tweak_commands::cmd_tweak_cpu_core_parking_pcores,
            tweak_commands::cmd_restore_cpu_core_parking_pcores,
            tweak_commands::cmd_tweak_cpu_core_parking_ecores_class1,
            tweak_commands::cmd_restore_cpu_core_parking_ecores_class1,
            tweak_commands::cmd_tweak_cpu_hetero_policy_perf,
            tweak_commands::cmd_restore_cpu_hetero_policy_perf,
            tweak_commands::cmd_tweak_cpu_short_running_thread_policy,
            tweak_commands::cmd_restore_cpu_short_running_thread_policy,
            tweak_commands::cmd_tweak_cpu_epp_zero,
            tweak_commands::cmd_restore_cpu_epp_zero,
            tweak_commands::cmd_tweak_cpu_perf_boost_mode_aggressive,
            tweak_commands::cmd_restore_cpu_perf_boost_mode_aggressive,
            tweak_commands::cmd_tweak_cpu_perf_increase_policy_rocket,
            tweak_commands::cmd_restore_cpu_perf_increase_policy_rocket,
            tweak_commands::cmd_tweak_cpu_throttle_states_min_100,
            tweak_commands::cmd_restore_cpu_throttle_states_min_100,
            tweak_commands::cmd_tweak_cpu_cstates_idle_demote_promote,
            tweak_commands::cmd_restore_cpu_cstates_idle_demote_promote,
            tweak_commands::cmd_tweak_cpu_interrupt_steering_disabled,
            tweak_commands::cmd_restore_cpu_interrupt_steering_disabled,
            tweak_commands::cmd_tweak_cpu_core_parking_utility_conc,
            tweak_commands::cmd_restore_cpu_core_parking_utility_conc,
            tweak_commands::cmd_tweak_cpu_perf_autonomous_mode_off,
            tweak_commands::cmd_restore_cpu_perf_autonomous_mode_off,
            tweak_commands::cmd_tweak_gpu_pcie_aspm_l0_off,
            tweak_commands::cmd_restore_gpu_pcie_aspm_l0_off,
            tweak_commands::cmd_tweak_gpu_tdr_delay_tuning,
            tweak_commands::cmd_restore_gpu_tdr_delay_tuning,
            tweak_commands::cmd_tweak_gpu_preemption_disable,
            tweak_commands::cmd_restore_gpu_preemption_disable,
            tweak_commands::cmd_tweak_gpu_directflip_windowed_opt,
            tweak_commands::cmd_restore_gpu_directflip_windowed_opt,
            tweak_commands::cmd_tweak_gpu_d3d_flip_novsync,
            tweak_commands::cmd_restore_gpu_d3d_flip_novsync,
            tweak_commands::cmd_tweak_gpu_nvidia_telemetry_off,
            tweak_commands::cmd_restore_gpu_nvidia_telemetry_off,
            tweak_commands::cmd_tweak_gpu_nvidia_sched_tasks_off,
            tweak_commands::cmd_restore_gpu_nvidia_sched_tasks_off,
            tweak_commands::cmd_tweak_gpu_dwm_transparency_aeropeek_off,
            tweak_commands::cmd_restore_gpu_dwm_transparency_aeropeek_off,
            tweak_commands::cmd_tweak_gpu_msi_mode_audit_verify,
            tweak_commands::cmd_restore_gpu_msi_mode_audit_verify,
            tweak_commands::cmd_tweak_timer_coalescing_interval_zero,
            tweak_commands::cmd_restore_timer_coalescing_interval_zero,
            tweak_commands::cmd_tweak_timer_dpc_watchdog_offset,
            tweak_commands::cmd_restore_timer_dpc_watchdog_offset,
            tweak_commands::cmd_tweak_timer_mmcss_clock_priority,
            tweak_commands::cmd_restore_timer_mmcss_clock_priority,
            tweak_commands::cmd_tweak_timer_tsc_sync_enhanced,
            tweak_commands::cmd_restore_timer_tsc_sync_enhanced,
            tweak_commands::cmd_tweak_ping_mmcss_games_profile,
            tweak_commands::cmd_restore_ping_mmcss_games_profile,
            tweak_commands::cmd_tweak_ping_nic_flow_control_off,
            tweak_commands::cmd_restore_ping_nic_flow_control_off,
            tweak_commands::cmd_tweak_ping_nic_rsc_off,
            tweak_commands::cmd_restore_ping_nic_rsc_off,
            tweak_commands::cmd_tweak_ping_nic_lso_off,
            tweak_commands::cmd_restore_ping_nic_lso_off,
            tweak_commands::cmd_tweak_ping_nic_rss_multicore_on,
            tweak_commands::cmd_restore_ping_nic_rss_multicore_on,
            tweak_commands::cmd_tweak_ping_tcp_ecn_off,
            tweak_commands::cmd_restore_ping_tcp_ecn_off,
            tweak_commands::cmd_tweak_ping_tcp_timestamps_off,
            tweak_commands::cmd_restore_ping_tcp_timestamps_off,
            tweak_commands::cmd_tweak_ping_tcp_stack_gaming,
            tweak_commands::cmd_restore_ping_tcp_stack_gaming,
            tweak_commands::cmd_tweak_ping_qos_fortnite_dscp_ef,
            tweak_commands::cmd_restore_ping_qos_fortnite_dscp_ef,
            tweak_commands::cmd_tweak_ping_dns_negative_cache_zero,
            tweak_commands::cmd_restore_ping_dns_negative_cache_zero,
            tweak_commands::cmd_tweak_proc_disable_dvr_hklm_policy,
            tweak_commands::cmd_restore_proc_disable_dvr_hklm_policy,
            tweak_commands::cmd_tweak_proc_disable_bing_widgets_shell,
            tweak_commands::cmd_restore_proc_disable_bing_widgets_shell,
            tweak_commands::cmd_tweak_proc_disable_sysmain_superfetch,
            tweak_commands::cmd_restore_proc_disable_sysmain_superfetch,
            tweak_commands::cmd_tweak_proc_disable_delivery_p2p,
            tweak_commands::cmd_restore_proc_disable_delivery_p2p,
            tweak_commands::cmd_tweak_proc_disable_non_essential_services,
            tweak_commands::cmd_restore_proc_disable_non_essential_services,
            tweak_commands::cmd_tweak_proc_disable_feedback_siuf,
            tweak_commands::cmd_restore_proc_disable_feedback_siuf,
            tweak_commands::cmd_tweak_proc_memory_compression_off,
            tweak_commands::cmd_restore_proc_memory_compression_off,
            tweak_commands::cmd_tweak_proc_paging_executive_ram,
            tweak_commands::cmd_restore_proc_paging_executive_ram,
            tweak_commands::cmd_tweak_proc_large_system_cache_zero,
            tweak_commands::cmd_restore_proc_large_system_cache_zero,
            tweak_commands::cmd_tweak_proc_gamemode_enable,
            tweak_commands::cmd_restore_proc_gamemode_enable,
            tweak_commands::cmd_tweak_proc_wer_error_reporting_off,
            tweak_commands::cmd_restore_proc_wer_error_reporting_off,
            tweak_commands::cmd_tweak_fps_fse_behavior_mode_classic,
            tweak_commands::cmd_restore_fps_fse_behavior_mode_classic,
            tweak_commands::cmd_tweak_fps_ntfs_last_access_disable,
            tweak_commands::cmd_restore_fps_ntfs_last_access_disable,
            tweak_commands::cmd_tweak_fps_fast_startup_hibernation_off,
            tweak_commands::cmd_restore_fps_fast_startup_hibernation_off,
            tweak_commands::cmd_tweak_fps_menu_show_delay_zero,
            tweak_commands::cmd_restore_fps_menu_show_delay_zero,
            tweak_commands::cmd_tweak_fps_power_video_idle_off,
            tweak_commands::cmd_restore_fps_power_video_idle_off,
            tweak_commands::cmd_tweak_fps_storage_sense_clean_off,
            tweak_commands::cmd_restore_fps_storage_sense_clean_off,
            tweak_commands::cmd_tweak_fps_gameconfigstore_win11_sync,
            tweak_commands::cmd_restore_fps_gameconfigstore_win11_sync,
            tweak_commands::cmd_tweak_fps_prefetch_boot_only,
            tweak_commands::cmd_restore_fps_prefetch_boot_only,
            tweak_commands::cmd_tweak_fps_nvme_write_cache_flush_safe,
            tweak_commands::cmd_restore_fps_nvme_write_cache_flush_safe,
            tweak_commands::cmd_tweak_fps_fullscreen_mouse_cursor_shadow_off,
            tweak_commands::cmd_restore_fps_fullscreen_mouse_cursor_shadow_off,
            tweak_commands::cmd_tweak_fps_foreground_lock_timeout_zero,
            tweak_commands::cmd_restore_fps_foreground_lock_timeout_zero,
            tweak_commands::cmd_tweak_fps_fortnite_epic_launch_args_hint,
            tweak_commands::cmd_restore_fps_fortnite_epic_launch_args_hint,
            tweak_commands::cmd_apply_custom_kbm_delay,
            tweak_commands::cmd_kill_selected_bloat_now,
            tweak_commands::cmd_tweak_kbm_hid_xhci_idle_d3_off,
            tweak_commands::cmd_restore_kbm_hid_xhci_idle_d3_off,
            tweak_commands::cmd_tweak_kbm_double_click_drag_tight,
            tweak_commands::cmd_restore_kbm_double_click_drag_tight,
            tweak_commands::cmd_tweak_kbm_beep_sys_alerts_off,
            tweak_commands::cmd_restore_kbm_beep_sys_alerts_off,
            tweak_commands::cmd_tweak_kbm_xhci_controller_msi_mode,
            tweak_commands::cmd_restore_kbm_xhci_controller_msi_mode,
            tweak_commands::cmd_tweak_kbm_drag_full_windows_off,
            tweak_commands::cmd_restore_kbm_drag_full_windows_off,
            tweak_commands::cmd_tweak_cpu_disable_spectre_meltdown_mitigations_warn,
            tweak_commands::cmd_restore_cpu_disable_spectre_meltdown_mitigations_warn,
            tweak_commands::cmd_tweak_cpu_mmcss_nolazymode_alwayson,
            tweak_commands::cmd_restore_cpu_mmcss_nolazymode_alwayson,
            tweak_commands::cmd_tweak_cpu_active_cooling_usb3_u1u2_off,
            tweak_commands::cmd_restore_cpu_active_cooling_usb3_u1u2_off,
            tweak_commands::cmd_tweak_gpu_pcie_msi_high_priority,
            tweak_commands::cmd_restore_gpu_pcie_msi_high_priority,
            tweak_commands::cmd_tweak_gpu_dwm_animations_menu_fade_off,
            tweak_commands::cmd_restore_gpu_dwm_animations_menu_fade_off,
            tweak_commands::cmd_tweak_gpu_avalon_disable_hw_accel_bg_off,
            tweak_commands::cmd_restore_gpu_avalon_disable_hw_accel_bg_off,
            tweak_commands::cmd_tweak_gpu_nvidia_overlay_capture_hook_off,
            tweak_commands::cmd_restore_gpu_nvidia_overlay_capture_hook_off,
            tweak_commands::cmd_tweak_timer_serialize_expiration_off,
            tweak_commands::cmd_restore_timer_serialize_expiration_off,
            tweak_commands::cmd_tweak_timer_pdc_idle_resiliency_off,
            tweak_commands::cmd_restore_timer_pdc_idle_resiliency_off,
            tweak_commands::cmd_tweak_timer_latency_hint_perf_100,
            tweak_commands::cmd_restore_timer_latency_hint_perf_100,
            tweak_commands::cmd_tweak_ping_tcp_fastopen_syn_tune,
            tweak_commands::cmd_restore_ping_tcp_fastopen_syn_tune,
            tweak_commands::cmd_tweak_ping_nic_buffers_ptp_off,
            tweak_commands::cmd_restore_ping_nic_buffers_ptp_off,
            tweak_commands::cmd_tweak_ping_qos_nonbesteffort_zero,
            tweak_commands::cmd_restore_ping_qos_nonbesteffort_zero,
            tweak_commands::cmd_tweak_ping_afd_udp_fast_datagram,
            tweak_commands::cmd_restore_ping_afd_udp_fast_datagram,
            tweak_commands::cmd_tweak_proc_svchost_split_threshold_16gb,
            tweak_commands::cmd_restore_proc_svchost_split_threshold_16gb,
            tweak_commands::cmd_tweak_proc_ceip_scheduled_tasks_off,
            tweak_commands::cmd_restore_proc_ceip_scheduled_tasks_off,
            tweak_commands::cmd_tweak_proc_xbox_background_services_manual,
            tweak_commands::cmd_restore_proc_xbox_background_services_manual,
            tweak_commands::cmd_tweak_proc_diag_hub_wdi_services_off,
            tweak_commands::cmd_restore_proc_diag_hub_wdi_services_off,
            tweak_commands::cmd_tweak_proc_spooler_wia_manual,
            tweak_commands::cmd_restore_proc_spooler_wia_manual,
            tweak_commands::cmd_tweak_proc_remote_desktop_services_off,
            tweak_commands::cmd_restore_proc_remote_desktop_services_off,
            tweak_commands::cmd_tweak_proc_biometrics_smartcard_manual,
            tweak_commands::cmd_restore_proc_biometrics_smartcard_manual,
            tweak_commands::cmd_tweak_proc_edge_background_startup_off,
            tweak_commands::cmd_restore_proc_edge_background_startup_off,
            tweak_commands::cmd_tweak_proc_chrome_background_mode_off,
            tweak_commands::cmd_restore_proc_chrome_background_mode_off,
            tweak_commands::cmd_tweak_proc_onedrive_autostart_off,
            tweak_commands::cmd_restore_proc_onedrive_autostart_off,
            tweak_commands::cmd_tweak_proc_phone_link_yourphone_off,
            tweak_commands::cmd_restore_proc_phone_link_yourphone_off,
            tweak_commands::cmd_tweak_proc_consumer_ads_spotlight_off,
            tweak_commands::cmd_restore_proc_consumer_ads_spotlight_off,
            tweak_commands::cmd_tweak_proc_activity_timeline_tailored_off,
            tweak_commands::cmd_restore_proc_activity_timeline_tailored_off,
            tweak_commands::cmd_tweak_proc_auto_maintenance_defrag_off,
            tweak_commands::cmd_restore_proc_auto_maintenance_defrag_off,
            tweak_commands::cmd_tweak_fps_fortnite_user_directx_priority_path,
            tweak_commands::cmd_restore_fps_fortnite_user_directx_priority_path,
            tweak_commands::cmd_tweak_fps_clean_deep_crash_logs_dx,
            tweak_commands::cmd_restore_fps_clean_deep_crash_logs_dx,
            tweak_commands::cmd_tweak_fps_spotlight_tips_bg_off,
            tweak_commands::cmd_restore_fps_spotlight_tips_bg_off,
            tweak_commands::cmd_tweak_fps_mmcss_sfio_clock_rate,
            tweak_commands::cmd_restore_fps_mmcss_sfio_clock_rate,
            tweak_commands::cmd_tweak_fps_nvme_apst_idle_off,
            tweak_commands::cmd_restore_fps_nvme_apst_idle_off,
            tweak_commands::cmd_tweak_kbm_usb_affinity_pcores,
            tweak_commands::cmd_restore_kbm_usb_affinity_pcores,
            tweak_commands::cmd_tweak_kbm_markc_175,
            tweak_commands::cmd_restore_kbm_markc_175,
            tweak_commands::cmd_tweak_audio_format_48k_24bit,
            tweak_commands::cmd_restore_audio_format_48k_24bit,
            tweak_commands::cmd_tweak_audio_windows_enhancements_off,
            tweak_commands::cmd_restore_audio_windows_enhancements_off,
            tweak_commands::cmd_tweak_audio_spatial_sound_off,
            tweak_commands::cmd_restore_audio_spatial_sound_off,
            tweak_commands::cmd_tweak_audio_exclusive_mode_on,
            tweak_commands::cmd_restore_audio_exclusive_mode_on,
            tweak_commands::cmd_tweak_audio_comm_do_nothing,
            tweak_commands::cmd_restore_audio_comm_do_nothing,
            tweak_commands::cmd_tweak_audio_thx_driver_latency_opt,
            tweak_commands::cmd_restore_audio_thx_driver_latency_opt,
            tweak_commands::cmd_tweak_audio_mic_format_48k,
            tweak_commands::cmd_restore_audio_mic_format_48k,
            tweak_commands::cmd_tweak_audio_mic_boost_off,
            tweak_commands::cmd_restore_audio_mic_boost_off,
            tweak_commands::cmd_tweak_audio_mic_enhancements_off,
            tweak_commands::cmd_restore_audio_mic_enhancements_off,
            tweak_commands::cmd_tweak_audio_mic_exclusive_off,
            tweak_commands::cmd_restore_audio_mic_exclusive_off,
            tweak_commands::cmd_tweak_audio_low_latency_endpoint_buffer,
            tweak_commands::cmd_restore_audio_low_latency_endpoint_buffer,
            tweak_commands::cmd_tweak_audio_sample_rate_glitch_guard,
            tweak_commands::cmd_restore_audio_sample_rate_glitch_guard,
            tweak_commands::cmd_tweak_audio_game_audio_priority_mmcss,
            tweak_commands::cmd_restore_audio_game_audio_priority_mmcss,
            tweak_commands::cmd_tweak_audio_disable_audio_device_power_saving,
            tweak_commands::cmd_restore_audio_disable_audio_device_power_saving,
            tweak_commands::cmd_tweak_kbm_mouse_queue_ultra_8,
            tweak_commands::cmd_restore_kbm_mouse_queue_ultra_8,
            tweak_commands::cmd_tweak_kbm_keyboard_queue_ultra_8,
            tweak_commands::cmd_restore_kbm_keyboard_queue_ultra_8,
            tweak_commands::cmd_tweak_kbm_hid_usb_selective_suspend_global_off,
            tweak_commands::cmd_restore_kbm_hid_usb_selective_suspend_global_off,
            tweak_commands::cmd_tweak_kbm_csrss_realtime_io_page_priority,
            tweak_commands::cmd_restore_kbm_csrss_realtime_io_page_priority,
            tweak_commands::cmd_tweak_kbm_mouse_accel_default_hku_off,
            tweak_commands::cmd_restore_kbm_mouse_accel_default_hku_off,
            tweak_commands::cmd_tweak_kbm_tablet_ink_touch_lag_off,
            tweak_commands::cmd_restore_kbm_tablet_ink_touch_lag_off,
            tweak_commands::cmd_tweak_kbm_filterkeys_rapid_0_120_10,
            tweak_commands::cmd_restore_kbm_filterkeys_rapid_0_120_10,
            tweak_commands::cmd_tweak_kbm_usb_root_hub_idle_off,
            tweak_commands::cmd_restore_kbm_usb_root_hub_idle_off,
            tweak_commands::cmd_tweak_cpu_disable_vbs_hvci_memory_integrity,
            tweak_commands::cmd_restore_cpu_disable_vbs_hvci_memory_integrity,
            tweak_commands::cmd_tweak_cpu_disable_hypervisor_launch_off,
            tweak_commands::cmd_restore_cpu_disable_hypervisor_launch_off,
            tweak_commands::cmd_tweak_cpu_disable_cfg_fortnite_ifeo,
            tweak_commands::cmd_restore_cpu_disable_cfg_fortnite_ifeo,
            tweak_commands::cmd_tweak_cpu_disable_sehop_global_off,
            tweak_commands::cmd_restore_cpu_disable_sehop_global_off,
            tweak_commands::cmd_tweak_cpu_disable_tsx_mitigation_override,
            tweak_commands::cmd_restore_cpu_disable_tsx_mitigation_override,
            tweak_commands::cmd_tweak_cpu_latency_hint_unpark_100,
            tweak_commands::cmd_restore_cpu_latency_hint_unpark_100,
            tweak_commands::cmd_tweak_cpu_ecore_hetero_threshold_min,
            tweak_commands::cmd_restore_cpu_ecore_hetero_threshold_min,
            tweak_commands::cmd_tweak_cpu_intel_ipf_dptf_power_limit_off,
            tweak_commands::cmd_restore_cpu_intel_ipf_dptf_power_limit_off,
            tweak_commands::cmd_tweak_gpu_disable_cuda_context_preemption,
            tweak_commands::cmd_restore_gpu_disable_cuda_context_preemption,
            tweak_commands::cmd_tweak_gpu_tdr_level_off_extreme,
            tweak_commands::cmd_restore_gpu_tdr_level_off_extreme,
            tweak_commands::cmd_tweak_gpu_force_p0_state_disable_d3,
            tweak_commands::cmd_restore_gpu_force_p0_state_disable_d3,
            tweak_commands::cmd_tweak_gpu_disable_hdcp_nvidia,
            tweak_commands::cmd_restore_gpu_disable_hdcp_nvidia,
            tweak_commands::cmd_tweak_gpu_dwm_max_queued_buffers_1,
            tweak_commands::cmd_restore_gpu_dwm_max_queued_buffers_1,
            tweak_commands::cmd_tweak_gpu_disable_dxgkrnl_flip_wait,
            tweak_commands::cmd_restore_gpu_disable_dxgkrnl_flip_wait,
            tweak_commands::cmd_tweak_gpu_d3d_shader_disk_cache_max,
            tweak_commands::cmd_restore_gpu_d3d_shader_disk_cache_max,
            tweak_commands::cmd_tweak_gpu_amd_ulps_deep_sleep_off,
            tweak_commands::cmd_restore_gpu_amd_ulps_deep_sleep_off,
            tweak_commands::cmd_tweak_timer_bcdedit_useplatformtick_yes,
            tweak_commands::cmd_restore_timer_bcdedit_useplatformtick_yes,
            tweak_commands::cmd_tweak_timer_bcdedit_tscsyncpolicy_legacy,
            tweak_commands::cmd_restore_timer_bcdedit_tscsyncpolicy_legacy,
            tweak_commands::cmd_tweak_timer_bcdedit_nx_alwaysoff,
            tweak_commands::cmd_restore_timer_bcdedit_nx_alwaysoff,
            tweak_commands::cmd_tweak_timer_bcdedit_boot_quiet_fast,
            tweak_commands::cmd_restore_timer_bcdedit_boot_quiet_fast,
            tweak_commands::cmd_tweak_timer_irq8_priority_high,
            tweak_commands::cmd_restore_timer_irq8_priority_high,
            tweak_commands::cmd_tweak_timer_disable_kernel_debug_checks,
            tweak_commands::cmd_restore_timer_disable_kernel_debug_checks,
            tweak_commands::cmd_tweak_ping_tcp_max_user_port_timed_wait,
            tweak_commands::cmd_restore_ping_tcp_max_user_port_timed_wait,
            tweak_commands::cmd_tweak_ping_tcp_initial_rto_2000,
            tweak_commands::cmd_restore_ping_tcp_initial_rto_2000,
            tweak_commands::cmd_tweak_ping_nic_interrupt_moderation_off,
            tweak_commands::cmd_restore_ping_nic_interrupt_moderation_off,
            tweak_commands::cmd_tweak_ping_wifi_autoconfig_bg_scan_off,
            tweak_commands::cmd_restore_ping_wifi_autoconfig_bg_scan_off,
            tweak_commands::cmd_tweak_ping_disable_ipv6_teredo_isatap,
            tweak_commands::cmd_restore_ping_disable_ipv6_teredo_isatap,
            tweak_commands::cmd_tweak_ping_disable_llmnr_netbt,
            tweak_commands::cmd_restore_ping_disable_llmnr_netbt,
            tweak_commands::cmd_tweak_proc_disable_windows_update_services_alto,
            tweak_commands::cmd_restore_proc_disable_windows_update_services_alto,
            tweak_commands::cmd_tweak_proc_pause_defender_realtime_exclusion_fortnite,
            tweak_commands::cmd_restore_proc_pause_defender_realtime_exclusion_fortnite,
            tweak_commands::cmd_tweak_proc_disable_defender_rtp_policy_alto,
            tweak_commands::cmd_restore_proc_disable_defender_rtp_policy_alto,
            tweak_commands::cmd_tweak_proc_disable_wpn_cdp_services,
            tweak_commands::cmd_restore_proc_disable_wpn_cdp_services,
            tweak_commands::cmd_tweak_proc_disable_lanmanserver_smb,
            tweak_commands::cmd_restore_proc_disable_lanmanserver_smb,
            tweak_commands::cmd_tweak_proc_disable_eventlog_telemetry_channels,
            tweak_commands::cmd_restore_proc_disable_eventlog_telemetry_channels,
            tweak_commands::cmd_tweak_proc_disable_crash_dumps_autoreboot,
            tweak_commands::cmd_restore_proc_disable_crash_dumps_autoreboot,
            tweak_commands::cmd_tweak_proc_disable_themes_ux_service,
            tweak_commands::cmd_restore_proc_disable_themes_ux_service,
            tweak_commands::cmd_tweak_fps_disable_8dot3_ntfs_names,
            tweak_commands::cmd_restore_fps_disable_8dot3_ntfs_names,
            tweak_commands::cmd_tweak_fps_disable_ntfs_compression_encrypt,
            tweak_commands::cmd_restore_fps_disable_ntfs_compression_encrypt,
            tweak_commands::cmd_tweak_fps_fortnite_high_gpu_io_page_ifeo,
            tweak_commands::cmd_restore_fps_fortnite_high_gpu_io_page_ifeo,
            tweak_commands::cmd_tweak_fps_disable_visual_fx_best_perf,
            tweak_commands::cmd_restore_fps_disable_visual_fx_best_perf,
            tweak_commands::cmd_tweak_fps_disable_notifications_focus_assist,
            tweak_commands::cmd_restore_fps_disable_notifications_focus_assist,
            tweak_commands::cmd_tweak_fps_disable_print_bt_sensors_unused,
            tweak_commands::cmd_restore_fps_disable_print_bt_sensors_unused,
            tweak_commands::cmd_tweak_fps_ntfs_memory_usage_high,
            tweak_commands::cmd_restore_fps_ntfs_memory_usage_high,
            tweak_commands::cmd_tweak_fps_disable_game_dvr_bar_presence,
            tweak_commands::cmd_restore_fps_disable_game_dvr_bar_presence,
            tweak_commands::cmd_tweak_audio_audiosrv_priority_high,
            tweak_commands::cmd_restore_audio_audiosrv_priority_high,
            tweak_commands::cmd_tweak_audio_disable_usb_audio_idle_sleep,
            tweak_commands::cmd_restore_audio_disable_usb_audio_idle_sleep,
            tweak_commands::cmd_tweak_audio_disable_mic_auto_gain_duck,
            tweak_commands::cmd_restore_audio_disable_mic_auto_gain_duck,
            tweak_commands::cmd_tweak_audio_endpoint_exclusive_priority_pro,
            tweak_commands::cmd_restore_audio_endpoint_exclusive_priority_pro,
            tweak_commands::cmd_tweak_kbm_xhci_msi_priority_high,
            tweak_commands::cmd_restore_kbm_xhci_msi_priority_high,
            tweak_commands::cmd_tweak_kbm_usb_affinity_single_pcore,
            tweak_commands::cmd_restore_kbm_usb_affinity_single_pcore,
            tweak_commands::cmd_tweak_kbm_usb_hub_hid_power_off_all,
            tweak_commands::cmd_restore_kbm_usb_hub_hid_power_off_all,
            tweak_commands::cmd_tweak_kbm_usb_best_port_audit,
            tweak_commands::cmd_restore_kbm_usb_best_port_audit,
            tweak_commands::cmd_tweak_kbm_usb_xhci_d3cold_off,
            tweak_commands::cmd_restore_kbm_usb_xhci_d3cold_off,
            tweak_commands::cmd_tweak_cpu_power_throttling_off_only,
            tweak_commands::cmd_restore_cpu_power_throttling_off_only,
            tweak_commands::cmd_tweak_cpu_mmcss_games_sfio_full,
            tweak_commands::cmd_restore_cpu_mmcss_games_sfio_full,
            tweak_commands::cmd_tweak_gpu_nvidia_overlay_app_off,
            tweak_commands::cmd_restore_gpu_nvidia_overlay_app_off,
            tweak_commands::cmd_tweak_gpu_energy_driver_off,
            tweak_commands::cmd_restore_gpu_energy_driver_off,
            tweak_commands::cmd_tweak_proc_standby_list_cleaner_auto,
            tweak_commands::cmd_restore_proc_standby_list_cleaner_auto,
            tweak_commands::cmd_tweak_proc_pause_windows_update_session,
            tweak_commands::cmd_restore_proc_pause_windows_update_session,
            tweak_commands::cmd_tweak_proc_overlay_discord_off,
            tweak_commands::cmd_restore_proc_overlay_discord_off,
            tweak_commands::cmd_tweak_proc_overlay_steam_off,
            tweak_commands::cmd_restore_proc_overlay_steam_off,
            tweak_commands::cmd_tweak_proc_overlay_xbox_gamebar_full_off,
            tweak_commands::cmd_restore_proc_overlay_xbox_gamebar_full_off,
            tweak_commands::cmd_tweak_ping_nic_msi_mode_enable,
            tweak_commands::cmd_restore_ping_nic_msi_mode_enable,
            tweak_commands::cmd_tweak_ping_nic_rx_tx_buffers_tuned,
            tweak_commands::cmd_restore_ping_nic_rx_tx_buffers_tuned,
            tweak_commands::cmd_tweak_ping_qos_fortnite_dscp_udp_ports,
            tweak_commands::cmd_restore_ping_qos_fortnite_dscp_udp_ports,
            tweak_commands::cmd_tweak_ping_nic_green_gigabit_lite_off,
            tweak_commands::cmd_restore_ping_nic_green_gigabit_lite_off,
            tweak_commands::cmd_tweak_ping_nic_pnp_power_save_off,
            tweak_commands::cmd_restore_ping_nic_pnp_power_save_off,
            tweak_commands::cmd_tweak_ping_nic_arp_ns_wol_off,
            tweak_commands::cmd_restore_ping_nic_arp_ns_wol_off,
            tweak_commands::cmd_tweak_ping_nic_rss_base_cpu_pcore,
            tweak_commands::cmd_restore_ping_nic_rss_base_cpu_pcore,
            tweak_commands::cmd_tweak_ping_netbios_over_tcpip_off,
            tweak_commands::cmd_restore_ping_netbios_over_tcpip_off,
            tweak_commands::cmd_tweak_ping_tcp_scaling_heuristics_off,
            tweak_commands::cmd_restore_ping_tcp_scaling_heuristics_off,
            tweak_commands::cmd_tweak_ping_tcp_congestion_ctcp,
            tweak_commands::cmd_restore_ping_tcp_congestion_ctcp,
            tweak_commands::cmd_tweak_ping_dns_cloudflare_fast_ipv4,
            tweak_commands::cmd_restore_ping_dns_cloudflare_fast_ipv4,
            tweak_commands::cmd_tweak_ping_nic_udp_checksum_offload_off,
            tweak_commands::cmd_restore_ping_nic_udp_checksum_offload_off,
            tweak_commands::cmd_tweak_ping_nic_vlan_lldp_bindings_off,
            tweak_commands::cmd_restore_ping_nic_vlan_lldp_bindings_off,
            tweak_commands::cmd_tweak_fps_fortnite_auto_cache_post_update,
            tweak_commands::cmd_restore_fps_fortnite_auto_cache_post_update,
            tweak_commands::cmd_tweak_fps_fortnite_pcore_affinity_script,
            tweak_commands::cmd_restore_fps_fortnite_pcore_affinity_script,
            tweak_commands::cmd_tweak_fps_fortnite_exe_high_priority_safe,
            tweak_commands::cmd_restore_fps_fortnite_exe_high_priority_safe,
            tweak_commands::cmd_tweak_fps_fortnite_gus_monitor_cap_preset,
            tweak_commands::cmd_restore_fps_fortnite_gus_monitor_cap_preset,
            tweak_commands::cmd_tweak_fps_gamebar_startup_panel_off,
            tweak_commands::cmd_restore_fps_gamebar_startup_panel_off,
            tweak_commands::cmd_tweak_fps_graphics_miracast_support_off,
            tweak_commands::cmd_restore_fps_graphics_miracast_support_off,
            tweak_commands::cmd_tweak_fps_mmcss_display_postproc_off,
            tweak_commands::cmd_restore_fps_mmcss_display_postproc_off,
            tweak_commands::cmd_tweak_fps_mmcss_distribution_low,
            tweak_commands::cmd_restore_fps_mmcss_distribution_low,
            tweak_commands::cmd_tweak_fps_d3d_gpu_max_frame_pacing_perf,
            tweak_commands::cmd_restore_fps_d3d_gpu_max_frame_pacing_perf,
            tweak_commands::cmd_tweak_fps_disable_cloud_content_overlay_noise,
            tweak_commands::cmd_restore_fps_disable_cloud_content_overlay_noise,
            tweak_commands::cmd_tweak_fps_disable_explorer_sync_provider_ads,
            tweak_commands::cmd_restore_fps_disable_explorer_sync_provider_ads,
            tweak_commands::cmd_tweak_fps_disable_background_app_global_user,
            tweak_commands::cmd_restore_fps_disable_background_app_global_user,
            tweak_commands::cmd_reboot_windows,
            tweak_commands::cmd_apply_power_plan,
            tweak_commands::cmd_apply_tweaks_batch,
            tweak_commands::cmd_optimize_low_risk_all,
            license::cmd_get_pc_id,
            license::cmd_verify_license_login,
            license::cmd_load_remembered_session,
            license::cmd_check_license_status,
            hardware::cmd_detect_hardware,
            license::cmd_set_guest_free_session,
            license::cmd_change_license_password,
            license::cmd_logout_license,
        ])
        .on_window_event(|_window, event| {
            if let tauri::WindowEvent::CloseRequested { .. } = event {
                // Cleanly release custom timer resolution when the desktop app closes
                let _ = telemetry::set_timer_resolution_safe(156_250, false);
            }
        })
        .run(tauri::generate_context!())
        .expect("Errore avvio ApexPulse Universal Tauri runtime");
}
