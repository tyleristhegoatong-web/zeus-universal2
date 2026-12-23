use crate::models::OptimizationProfile;
use crate::tweaks::build_tweak_catalog;
use std::collections::HashSet;

/// Returns all 4 built-in competitive profiles mapped cleanly across the 245-tweak catalog.
pub fn builtin_profiles() -> Vec<OptimizationProfile> {
    let all_catalog_ids: Vec<String> = build_tweak_catalog()
        .into_iter()
        .map(|t| t.id)
        .collect();
    let total_count = all_catalog_ids.len();

    let ultra_low_delay_ids: Vec<String> = vec![
        "kbm_epp_off",
        "kbm_markc_fix",
        "kbm_mouse_sensitivity_raw_10",
        "kbm_mouse_hover_time_min",
        "kbm_mouse_trails_snap_off",
        "kbm_mouse_queue",
        "kbm_keyboard_queue",
        "kbm_hid_thread_priority_31",
        "kbm_accessibility_keys_off",
        "kbm_keyboard_repeat_max",
        "kbm_polling_usb_no_suspend",
        "kbm_usb_wmi_power_lock",
        "kbm_csrss_input_priority",
        "cpu_apexpulse_ultimate_plan",
        "cpu_core_parking_pcores",
        "cpu_hetero_policy_perf",
        "cpu_cstates_throttle_reduced",
        "cpu_fortnite_ifeo_priority",
        "cpu_win32_priority_separation",
        "cpu_ecore_background_offload",
        "cpu_interrupt_steering_disabled",
        "cpu_perf_autonomous_mode_off",
        "gpu_hags_enable",
        "gpu_disable_mpo",
        "gpu_nvidia_low_latency_ultra",
        "gpu_nvidia_prefer_max_perf",
        "gpu_tdr_delay_tuning",
        "gpu_preemption_disable",
        "timer_res_05ms_service",
        "timer_coalescing_interval_zero",
        "timer_dpc_watchdog_offset",
        "timer_mmcss_clock_priority",
        "timer_tsc_sync_enhanced",
        "timer_bcdedit_dynamic_tick_off",
        "timer_bcdedit_hpet_off",
        "ping_disable_nagle",
        "ping_network_throttling_mmcss",
        "ping_nic_interrupt_eee_power",
        "proc_disable_telemetry",
        "proc_disable_gamebar_dvr",
        "proc_memory_compression_off",
        "proc_paging_executive_ram",
        "fps_clean_shader_temp_caches",
        "fps_disable_fso_high_perf_gpu",
        "fps_fortnite_ini_performance_preset",
        "fps_nvme_write_cache_flush_safe",
        "kbm_hid_xhci_idle_d3_off",
        "kbm_xhci_controller_msi_mode",
        "cpu_mmcss_nolazymode_alwayson",
        "gpu_pcie_msi_high_priority",
        "timer_serialize_expiration_off",
        "timer_latency_hint_perf_100",
        "ping_afd_udp_fast_datagram",
        "proc_svchost_split_threshold_16gb",
        "proc_ceip_scheduled_tasks_off",
        "fps_mmcss_sfio_clock_rate",
        "fps_nvme_apst_idle_off",
    ]
    .into_iter()
    .map(String::from)
    .collect();

    let balanced_daily_ids: Vec<String> = vec![
        "kbm_epp_off",
        "kbm_markc_fix",
        "kbm_mouse_sensitivity_raw_10",
        "kbm_mouse_hover_time_min",
        "kbm_mouse_trails_snap_off",
        "kbm_accessibility_keys_off",
        "kbm_keyboard_repeat_max",
        "kbm_polling_usb_no_suspend",
        "kbm_usb_wmi_power_lock",
        "cpu_apexpulse_ultimate_plan",
        "cpu_core_parking_pcores",
        "cpu_core_parking_ecores_class1",
        "cpu_hetero_policy_perf",
        "cpu_short_running_thread_policy",
        "cpu_epp_zero",
        "cpu_perf_boost_mode_aggressive",
        "cpu_perf_increase_policy_rocket",
        "cpu_throttle_states_min_100",
        "cpu_cstates_idle_demote_promote",
        "cpu_fortnite_ifeo_priority",
        "cpu_win32_priority_separation",
        "cpu_ecore_background_offload",
        "cpu_core_parking_utility_conc",
        "gpu_hags_enable",
        "gpu_disable_mpo",
        "gpu_nvidia_low_latency_ultra",
        "gpu_nvidia_prefer_max_perf",
        "gpu_nvidia_shader_cache_unlimited",
        "gpu_amd_antilag_tuning",
        "gpu_pcie_aspm_l0_off",
        "gpu_directflip_windowed_opt",
        "gpu_d3d_flip_novsync",
        "gpu_nvidia_telemetry_off",
        "gpu_nvidia_sched_tasks_off",
        "gpu_dwm_transparency_aeropeek_off",
        "gpu_msi_mode_audit_verify",
        "timer_res_05ms_service",
        "timer_coalescing_interval_zero",
        "timer_dpc_watchdog_offset",
        "timer_mmcss_clock_priority",
        "ping_disable_nagle",
        "ping_network_throttling_mmcss",
        "ping_mmcss_games_profile",
        "ping_nic_interrupt_eee_power",
        "ping_nic_flow_control_off",
        "ping_nic_rsc_off",
        "ping_nic_lso_off",
        "ping_nic_rss_multicore_on",
        "ping_tcp_ecn_off",
        "ping_tcp_timestamps_off",
        "ping_tcp_stack_gaming",
        "ping_qos_fortnite_dscp_ef",
        "ping_dns_negative_cache_zero",
        "proc_disable_telemetry",
        "proc_disable_gamebar_dvr",
        "proc_disable_dvr_hklm_policy",
        "proc_disable_background_apps",
        "proc_disable_cortana_copilot",
        "proc_disable_bing_widgets_shell",
        "proc_pause_search_indexing",
        "proc_disable_sysmain_superfetch",
        "proc_disable_delivery_p2p",
        "proc_disable_non_essential_services",
        "proc_disable_feedback_siuf",
        "proc_large_system_cache_zero",
        "proc_gamemode_enable",
        "proc_wer_error_reporting_off",
        "fps_clean_shader_temp_caches",
        "fps_disable_fso_high_perf_gpu",
        "fps_fse_behavior_mode_classic",
        "fps_fortnite_ini_performance_preset",
        "fps_ntfs_last_access_disable",
        "fps_fast_startup_hibernation_off",
        "fps_menu_show_delay_zero",
        "fps_power_video_idle_off",
        "fps_storage_sense_clean_off",
        "fps_gameconfigstore_win11_sync",
        "fps_prefetch_boot_only",
        "fps_fullscreen_mouse_cursor_shadow_off",
        "fps_foreground_lock_timeout_zero",
        "fps_fortnite_epic_launch_args_hint",
        "kbm_hid_xhci_idle_d3_off",
        "kbm_double_click_drag_tight",
        "kbm_beep_sys_alerts_off",
        "kbm_drag_full_windows_off",
        "cpu_mmcss_nolazymode_alwayson",
        "cpu_active_cooling_usb3_u1u2_off",
        "gpu_dwm_animations_menu_fade_off",
        "gpu_avalon_disable_hw_accel_bg_off",
        "gpu_nvidia_overlay_capture_hook_off",
        "timer_serialize_expiration_off",
        "timer_latency_hint_perf_100",
        "ping_tcp_fastopen_syn_tune",
        "ping_nic_buffers_ptp_off",
        "ping_qos_nonbesteffort_zero",
        "proc_svchost_split_threshold_16gb",
        "proc_ceip_scheduled_tasks_off",
        "proc_xbox_background_services_manual",
        "proc_diag_hub_wdi_services_off",
        "proc_spooler_wia_manual",
        "proc_remote_desktop_services_off",
        "proc_biometrics_smartcard_manual",
        "proc_edge_background_startup_off",
        "proc_chrome_background_mode_off",
        "proc_onedrive_autostart_off",
        "proc_phone_link_yourphone_off",
        "proc_consumer_ads_spotlight_off",
        "proc_activity_timeline_tailored_off",
        "proc_auto_maintenance_defrag_off",
        "fps_fortnite_user_directx_priority_path",
        "fps_clean_deep_crash_logs_dx",
        "fps_spotlight_tips_bg_off",
        "fps_mmcss_sfio_clock_rate",
        "fps_nvme_apst_idle_off",
    ]
    .into_iter()
    .map(String::from)
    .collect();

    let balanced_count = balanced_daily_ids.len();

    vec![
        OptimizationProfile {
            id: "fortnite_cash_cup".into(),
            name: "Fortnite Cash Cup".into(),
            subtitle: format!("Torneo · {}/{} Max FPS", total_count, total_count),
            description: format!("Applica tutti i {} tweak sicuri Anti-Cheat calibrati per CPU (6P+4E), GPU, 16 GB DDR4 e Fortnite Performance Mode.", total_count),
            recommended_timer_100ns: 5_000,
            fortnite_fps_cap: 240,
            nvidia_reflex_mode: "On + Boost".into(),
            tweak_ids: all_catalog_ids,
            builtin: true,
        },
        OptimizationProfile {
            id: "ultra_low_delay".into(),
            name: "Ultra Low Delay".into(),
            subtitle: "Input First · 0.5 ms Timer".into(),
            description: "Set aggressivo focalizzato su latenza DPC/USB, P-core unparked, scheduler Win32 e coda input per Tastiera e Mouse.".into(),
            recommended_timer_100ns: 5_000,
            fortnite_fps_cap: 360,
            nvidia_reflex_mode: "On + Boost".into(),
            tweak_ids: ultra_low_delay_ids,
            builtin: true,
        },
        OptimizationProfile {
            id: "balanced_daily".into(),
            name: "Balanced Daily".into(),
            subtitle: format!("Rischio Basso · {} Tweak Sicuri", balanced_count),
            description: format!("Le {} ottimizzazioni bilanciate senza toccare HPET/Dynamic Tick, TDR o servizi critici: ideale per studio e Ranked.", balanced_count),
            recommended_timer_100ns: 10_000,
            fortnite_fps_cap: 165,
            nvidia_reflex_mode: "On".into(),
            tweak_ids: balanced_daily_ids,
            builtin: true,
        },
        OptimizationProfile {
            id: "safe_default".into(),
            name: "Safe Default".into(),
            subtitle: "Stock Windows 11".into(),
            description: "Ripristina i parametri originali di Windows 11 e la risoluzione timer di sistema predefinita.".into(),
            recommended_timer_100ns: 156_250,
            fortnite_fps_cap: 144,
            nvidia_reflex_mode: "On".into(),
            tweak_ids: vec![],
            builtin: true,
        },
    ]
}

/// Finds a built-in profile by ID.
pub fn get_profile_by_id(id: &str) -> Option<OptimizationProfile> {
    builtin_profiles().into_iter().find(|p| p.id == id)
}

/// Computes tweak IDs that would be added or removed when switching profiles.
pub fn diff_profile_tweaks(from: &OptimizationProfile, to: &OptimizationProfile) -> (Vec<String>, Vec<String>) {
    let from_set: HashSet<&str> = from.tweak_ids.iter().map(|s| s.as_str()).collect();
    let to_set: HashSet<&str> = to.tweak_ids.iter().map(|s| s.as_str()).collect();
    let to_enable: Vec<String> = to
        .tweak_ids
        .iter()
        .filter(|id| !from_set.contains(id.as_str()))
        .cloned()
        .collect();
    let to_disable: Vec<String> = from
        .tweak_ids
        .iter()
        .filter(|id| !to_set.contains(id.as_str()))
        .cloned()
        .collect();
    (to_enable, to_disable)
}

/// Validates that every tweak ID referenced by built-in profiles exists in the 245-tweak catalog.
pub fn validate_profile_ids() -> Result<(), Vec<String>> {
    let catalog_ids: HashSet<String> = build_tweak_catalog().into_iter().map(|t| t.id).collect();
    let mut missing = Vec::new();
    for profile in builtin_profiles() {
        for id in profile.tweak_ids {
            if !catalog_ids.contains(&id) {
                missing.push(format!("{}:{}", profile.id, id));
            }
        }
    }
    if missing.is_empty() {
        Ok(())
    } else {
        Err(missing)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_profile_tweak_ids_exist_in_catalog() {
        assert!(validate_profile_ids().is_ok());
        let cash_cup = get_profile_by_id("fortnite_cash_cup").expect("cash cup");
        assert_eq!(cash_cup.tweak_ids.len(), 245);
        let balanced = get_profile_by_id("balanced_daily").expect("balanced");
        assert_eq!(balanced.tweak_ids.len(), 115);
    }

    #[test]
    fn profile_diff_reports_additions_and_removals() {
        let safe = get_profile_by_id("safe_default").unwrap();
        let balanced = get_profile_by_id("balanced_daily").unwrap();
        let (add, rem) = diff_profile_tweaks(&safe, &balanced);
        assert_eq!(add.len(), balanced.tweak_ids.len());
        assert!(rem.is_empty());
    }
}
