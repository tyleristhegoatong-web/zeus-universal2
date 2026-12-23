use crate::backup;
use crate::error::{ApexError, ApexResult};
use crate::license::{current_effective_plan, ensure_tweak_authorized, SharedLicenseState};
use crate::models::{BackupEntry, BackupSnapshot, RestorePointResult, RiskLevel};
use crate::mod_gpu::DetectedGpuInfo;
use crate::mod_process::{GameSessionStatus, SharedGameSession};
use crate::tweaks::build_detailed_tweak_catalog;
use crate::{
    mod_cpu, mod_fps_boost, mod_gpu, mod_kbm, mod_ping, mod_process, mod_timer,
};
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tauri::{AppHandle, Manager, State};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TweakCommandOutcome {
    pub tweak_id: String,
    pub applied: bool,
    pub message: String,
    pub restore_point: Option<RestorePointResult>,
    pub snapshot: Option<BackupSnapshot>,
}

fn persist_tweak_backup(
    app: &AppHandle,
    label: &str,
    entries: Vec<BackupEntry>,
    applied_ids: Vec<String>,
) -> ApexResult<BackupSnapshot> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| ApexError::Tauri(e.to_string()))?;
    let os_build = sysinfo::System::os_version().unwrap_or_else(|| "Windows 11".into());
    backup::create_snapshot(
        &dir,
        label.to_string(),
        None,
        os_build,
        None,
        entries,
        applied_ids,
    )
}

fn lookup_tweak_meta(tweak_id: &str) -> (RiskLevel, bool, Vec<(String, String)>) {
    let catalog = build_detailed_tweak_catalog();
    if let Some(d) = catalog.into_iter().find(|t| t.item.id == tweak_id) {
        let dec = crate::reg_native::decompose_tweak_command(&d.item.registry_or_command);
        let slots = if !dec.reg_ops.is_empty() && dec.external_stmts.is_empty() {
            dec.reg_ops
                .into_iter()
                .filter_map(|op| match op {
                    crate::reg_native::RegOp::Set { key_path, value_name, .. }
                    | crate::reg_native::RegOp::DeleteValue { key_path, value_name } => {
                        Some((key_path, value_name))
                    }
                    crate::reg_native::RegOp::DeleteKey { .. } => None,
                })
                .collect()
        } else {
            Vec::new()
        };
        (d.item.risk_level, d.item.requires_admin, slots)
    } else {
        (RiskLevel::Basso, true, Vec::new())
    }
}

async fn run_single_tweak_async<F>(
    app: AppHandle,
    license_state: SharedLicenseState,
    tweak_id: &'static str,
    apply: bool,
    create_restore_point: bool,
    exec: F,
) -> ApexResult<TweakCommandOutcome>
where
    F: FnOnce(bool) -> ApexResult<Vec<BackupEntry>> + Send + 'static,
{
    let (risk_level, requires_admin, _) = lookup_tweak_meta(tweak_id);
    if tweak_id != "kbm_custom_delay_studio" {
        ensure_tweak_authorized(&license_state, tweak_id, &risk_level, apply)?;
    if apply {
        let reason = tokio::task::spawn_blocking(move || crate::hardware::blocked_reason(tweak_id))
            .await
            .map_err(|e| ApexError::Tauri(e.to_string()))?;
        if let Some(reason) = reason {
            return Err(ApexError::Validation(reason.into()));
        }
    }
    }
    if requires_admin && cfg!(windows) && !crate::telemetry::is_process_elevated() {
        return Err(ApexError::ElevationRequired(format!(
            "Esegui ApexPulse Universal come Amministratore per modificare '{}'.",
            tweak_id
        )));
    }

    tokio::task::spawn_blocking(move || {
        let rp_pre = if apply && create_restore_point {
            backup::create_windows_restore_point(&format!("ApexPulse {}", tweak_id)).ok()
        } else {
            None
        };
        let entries = exec(apply)?;
        crate::persistence::record_tweak_state(tweak_id, apply, entries.clone());
        let snap = persist_tweak_backup(
            &app,
            &format!("{} ({})", tweak_id, if apply { "ON" } else { "Ripristino" }),
            entries,
            if apply { vec![tweak_id.into()] } else { Vec::new() },
        )?;
        Ok(TweakCommandOutcome {
            tweak_id: tweak_id.into(),
            applied: apply,
            message: if apply {
                format!("Tweak '{}' applicato e verificato con backup JSON salvato.", tweak_id)
            } else {
                format!("Tweak '{}' ripristinato ai valori originali.", tweak_id)
            },
            restore_point: rp_pre,
            snapshot: Some(snap),
        })
    })
    .await
    .map_err(|e| ApexError::Tauri(format!("Task join error: {}", e)))?
}

async fn run_catalog_tweak_async(
    app: AppHandle,
    license_state: SharedLicenseState,
    tweak_id: &'static str,
    apply: bool,
    create_restore_point: bool,
) -> ApexResult<TweakCommandOutcome> {
    let (risk_level, requires_admin, slots) = lookup_tweak_meta(tweak_id);
    ensure_tweak_authorized(&license_state, tweak_id, &risk_level, apply)?;
    if requires_admin && cfg!(windows) && !crate::telemetry::is_process_elevated() {
        return Err(ApexError::ElevationRequired(format!(
            "Esegui ApexPulse Universal come Amministratore per modificare '{}'.",
            tweak_id
        )));
    }

    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| ApexError::Tauri(e.to_string()))?;

    tokio::task::spawn_blocking(move || {
        let rp_pre = if apply && create_restore_point {
            backup::create_windows_restore_point(&format!("ApexPulse {}", tweak_id)).ok()
        } else {
            None
        };

        let entries = if !apply && !slots.is_empty() {
            let saved = backup::find_latest_apply_entries_for_tweak(&dir, tweak_id, &slots);
            if !saved.is_empty() {
                let rep = backup::restore_snapshot_entries(&saved)?;
                if !rep.failed.is_empty() {
                    return Err(ApexError::Win32 {
                        context: tweak_id.into(),
                        message: rep.failed.join("; "),
                    });
                }
                saved
            } else {
                crate::tweaks::execute_catalog_tweak(tweak_id, false)?
            }
        } else {
            crate::tweaks::execute_catalog_tweak(tweak_id, apply)?
        };

        crate::persistence::record_tweak_state(tweak_id, apply, entries.clone());
        let snap = persist_tweak_backup(
            &app,
            &format!("{} ({})", tweak_id, if apply { "ON" } else { "Ripristino" }),
            entries,
            if apply { vec![tweak_id.into()] } else { Vec::new() },
        )?;
        Ok(TweakCommandOutcome {
            tweak_id: tweak_id.into(),
            applied: apply,
            message: if apply {
                format!("Tweak '{}' applicato e verificato con backup JSON salvato.", tweak_id)
            } else {
                format!("Tweak '{}' ripristinato ai valori originali.", tweak_id)
            },
            restore_point: rp_pre,
            snapshot: Some(snap),
        })
    })
    .await
    .map_err(|e| ApexError::Tauri(format!("Task join error: {}", e)))?
}

// ==================== 2. ZERO DELAY KBM ====================
#[tauri::command]
pub async fn cmd_tweak_kbm_epp_off(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_epp_off", apply, create_restore_point.unwrap_or(false), mod_kbm::set_enhance_pointer_precision).await
}
#[tauri::command]
pub async fn cmd_restore_kbm_epp_off(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_epp_off", false, false, mod_kbm::set_enhance_pointer_precision).await
}

#[tauri::command]
pub async fn cmd_tweak_kbm_markc_fix(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    scale_pct: Option<u32>,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    let pct = scale_pct.unwrap_or(100);
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_markc_fix", apply, create_restore_point.unwrap_or(false), move |en| {
        mod_kbm::apply_markc_mouse_fix(en, pct)
    })
    .await
}
#[tauri::command]
pub async fn cmd_restore_kbm_markc_fix(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_markc_fix", false, false, |en| {
        mod_kbm::apply_markc_mouse_fix(en, 100)
    })
    .await
}

#[tauri::command]
pub async fn cmd_tweak_kbm_mouse_queue(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_mouse_queue", apply, create_restore_point.unwrap_or(false), mod_kbm::set_mouse_queue_size).await
}
#[tauri::command]
pub async fn cmd_restore_kbm_mouse_queue(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_mouse_queue", false, false, mod_kbm::set_mouse_queue_size).await
}

#[tauri::command]
pub async fn cmd_tweak_kbm_keyboard_queue(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_keyboard_queue", apply, create_restore_point.unwrap_or(false), mod_kbm::set_keyboard_queue_size).await
}
#[tauri::command]
pub async fn cmd_restore_kbm_keyboard_queue(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_keyboard_queue", false, false, mod_kbm::set_keyboard_queue_size).await
}

#[tauri::command]
pub async fn cmd_tweak_kbm_accessibility_keys_off(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_accessibility_keys_off", apply, create_restore_point.unwrap_or(false), mod_kbm::set_accessibility_keys_disabled).await
}
#[tauri::command]
pub async fn cmd_restore_kbm_accessibility_keys_off(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_accessibility_keys_off", false, false, mod_kbm::set_accessibility_keys_disabled).await
}

#[tauri::command]
pub async fn cmd_tweak_kbm_keyboard_repeat_max(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_keyboard_repeat_max", apply, create_restore_point.unwrap_or(false), mod_kbm::set_keyboard_repeat_max).await
}
#[tauri::command]
pub async fn cmd_restore_kbm_keyboard_repeat_max(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_keyboard_repeat_max", false, false, mod_kbm::set_keyboard_repeat_max).await
}

#[tauri::command]
pub async fn cmd_tweak_kbm_polling_usb_no_suspend(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_polling_usb_no_suspend", apply, create_restore_point.unwrap_or(false), mod_kbm::set_usb_selective_suspend_off).await
}
#[tauri::command]
pub async fn cmd_restore_kbm_polling_usb_no_suspend(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "kbm_polling_usb_no_suspend", false, false, mod_kbm::set_usb_selective_suspend_off).await
}

#[allow(clippy::too_many_arguments)]
#[tauri::command]
pub async fn cmd_apply_custom_kbm_delay(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    keyboard_delay: u32,
    keyboard_speed: u32,
    filter_keys: bool,
    filter_wait_ms: u32,
    filter_repeat_delay_ms: u32,
    filter_repeat_rate_ms: u32,
    filter_bounce_ms: u32,
    mouse_queue_size: u32,
    keyboard_queue_size: u32,
    mouse_hover_ms: u32,
    double_click_ms: u32,
    mouse_sensitivity: u32,
    epp_off: bool,
    markc_scale_pct: Option<u32>,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    let pct = markc_scale_pct.unwrap_or(100);
    run_single_tweak_async(
        app,
        Arc::clone(&*license_state),
        "kbm_custom_delay_studio",
        true,
        create_restore_point.unwrap_or(false),
        move |_| {
            mod_kbm::apply_custom_kbm_delay(
                keyboard_delay,
                keyboard_speed,
                filter_keys,
                filter_wait_ms,
                filter_repeat_delay_ms,
                filter_repeat_rate_ms,
                filter_bounce_ms,
                mouse_queue_size,
                keyboard_queue_size,
                mouse_hover_ms,
                double_click_ms,
                mouse_sensitivity,
                epp_off,
                pct,
            )
        },
    )
    .await
}

// ==================== 4. CPU OPTIMIZATION (CPU) ====================
#[tauri::command]
pub async fn cmd_tweak_cpu_apexpulse_ultimate_plan(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "cpu_apexpulse_ultimate_plan", apply, create_restore_point.unwrap_or(false), mod_cpu::apply_apexpulse_ultimate_plan).await
}
#[tauri::command]
pub async fn cmd_restore_cpu_apexpulse_ultimate_plan(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "cpu_apexpulse_ultimate_plan", false, false, mod_cpu::apply_apexpulse_ultimate_plan).await
}

#[tauri::command]
pub async fn cmd_tweak_cpu_cstates_throttle_reduced(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "cpu_cstates_throttle_reduced", apply, create_restore_point.unwrap_or(false), mod_cpu::set_cstates_and_throttling_reduced).await
}
#[tauri::command]
pub async fn cmd_restore_cpu_cstates_throttle_reduced(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "cpu_cstates_throttle_reduced", false, false, mod_cpu::set_cstates_and_throttling_reduced).await
}

#[tauri::command]
pub async fn cmd_tweak_cpu_fortnite_ifeo_priority(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "cpu_fortnite_ifeo_priority", apply, create_restore_point.unwrap_or(false), mod_cpu::set_fortnite_ifeo_priority).await
}
#[tauri::command]
pub async fn cmd_restore_cpu_fortnite_ifeo_priority(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "cpu_fortnite_ifeo_priority", false, false, mod_cpu::set_fortnite_ifeo_priority).await
}

#[tauri::command]
pub async fn cmd_tweak_cpu_win32_priority_separation(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "cpu_win32_priority_separation", apply, create_restore_point.unwrap_or(false), mod_cpu::set_win32_priority_separation).await
}
#[tauri::command]
pub async fn cmd_restore_cpu_win32_priority_separation(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "cpu_win32_priority_separation", false, false, mod_cpu::set_win32_priority_separation).await
}

async fn inner_cpu_ecore_background_offload(
    app: AppHandle,
    license_state: SharedLicenseState,
    apply: bool,
    create_restore_point: bool,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, license_state, "cpu_ecore_background_offload", apply, create_restore_point, move |en| {
        let count = mod_cpu::move_background_processes_to_ecores(en)?;
        Ok(vec![BackupEntry {
            entry_kind: "command".into(),
            key_path: "SetProcessAffinityMask".into(),
            value_name: "BackgroundECoreMask".into(),
            value_type: "AFFINITY".into(),
            previous_value: Some("0xFFFF".into()),
            applied_value: if en {
                format!("0xF000 ({} processi)", count)
            } else {
                format!("0xFFFF ({} processi ripristinati)", count)
            },
            restore_command: None,
        }])
    })
    .await
}

#[tauri::command]
pub async fn cmd_tweak_cpu_ecore_background_offload(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    inner_cpu_ecore_background_offload(app, Arc::clone(&*license_state), apply, create_restore_point.unwrap_or(false)).await
}
#[tauri::command]
pub async fn cmd_restore_cpu_ecore_background_offload(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    inner_cpu_ecore_background_offload(app, Arc::clone(&*license_state), false, false).await
}

// ==================== 5. GPU TUNING ====================
#[tauri::command]
pub async fn cmd_detect_gpu_vendor() -> DetectedGpuInfo {
    tokio::task::spawn_blocking(mod_gpu::detect_primary_gpu)
        .await
        .unwrap_or_else(|_| DetectedGpuInfo {
            vendor: "NVIDIA".into(),
            adapter_name: "GPU Detection Error".into(),
        })
}

#[tauri::command]
pub async fn cmd_tweak_gpu_hags_enable(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "gpu_hags_enable", apply, create_restore_point.unwrap_or(false), mod_gpu::set_hags_enabled).await
}
#[tauri::command]
pub async fn cmd_restore_gpu_hags_enable(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "gpu_hags_enable", false, false, mod_gpu::set_hags_enabled).await
}

#[tauri::command]
pub async fn cmd_tweak_gpu_disable_mpo(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "gpu_disable_mpo", apply, create_restore_point.unwrap_or(false), mod_gpu::set_mpo_disabled).await
}
#[tauri::command]
pub async fn cmd_restore_gpu_disable_mpo(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "gpu_disable_mpo", false, false, mod_gpu::set_mpo_disabled).await
}

#[tauri::command]
pub async fn cmd_tweak_gpu_nvidia_low_latency_ultra(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "gpu_nvidia_low_latency_ultra", apply, create_restore_point.unwrap_or(false), mod_gpu::set_nvidia_low_latency_ultra).await
}
#[tauri::command]
pub async fn cmd_restore_gpu_nvidia_low_latency_ultra(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "gpu_nvidia_low_latency_ultra", false, false, mod_gpu::set_nvidia_low_latency_ultra).await
}

#[tauri::command]
pub async fn cmd_tweak_gpu_nvidia_prefer_max_perf(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "gpu_nvidia_prefer_max_perf", apply, create_restore_point.unwrap_or(false), mod_gpu::set_nvidia_prefer_max_perf).await
}
#[tauri::command]
pub async fn cmd_restore_gpu_nvidia_prefer_max_perf(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "gpu_nvidia_prefer_max_perf", false, false, mod_gpu::set_nvidia_prefer_max_perf).await
}

#[tauri::command]
pub async fn cmd_tweak_gpu_nvidia_shader_cache_unlimited(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "gpu_nvidia_shader_cache_unlimited", apply, create_restore_point.unwrap_or(false), mod_gpu::set_nvidia_shader_cache_unlimited).await
}
#[tauri::command]
pub async fn cmd_restore_gpu_nvidia_shader_cache_unlimited(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "gpu_nvidia_shader_cache_unlimited", false, false, mod_gpu::set_nvidia_shader_cache_unlimited).await
}

#[tauri::command]
pub async fn cmd_tweak_gpu_amd_antilag_tuning(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "gpu_amd_antilag_tuning", apply, create_restore_point.unwrap_or(false), mod_gpu::set_amd_antilag_tuning).await
}
#[tauri::command]
pub async fn cmd_restore_gpu_amd_antilag_tuning(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "gpu_amd_antilag_tuning", false, false, mod_gpu::set_amd_antilag_tuning).await
}

// ==================== 6. TIMER E LATENZA ====================
async fn inner_timer_res_05ms_service(
    app: AppHandle,
    license_state: SharedLicenseState,
    apply: bool,
    create_restore_point: bool,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, license_state, "timer_res_05ms_service", apply, create_restore_point, |en| {
        let (entries, _) = mod_timer::set_timer_resolution_05ms_service(en)?;
        Ok(entries)
    })
    .await
}

#[tauri::command]
pub async fn cmd_tweak_timer_res_05ms_service(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    inner_timer_res_05ms_service(app, Arc::clone(&*license_state), apply, create_restore_point.unwrap_or(false)).await
}
#[tauri::command]
pub async fn cmd_restore_timer_res_05ms_service(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    inner_timer_res_05ms_service(app, Arc::clone(&*license_state), false, false).await
}

#[tauri::command]
pub async fn cmd_tweak_timer_bcdedit_dynamic_tick_off(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "timer_bcdedit_dynamic_tick_off", apply, create_restore_point.unwrap_or(false), mod_timer::set_bcdedit_dynamic_tick_off).await
}
#[tauri::command]
pub async fn cmd_restore_timer_bcdedit_dynamic_tick_off(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "timer_bcdedit_dynamic_tick_off", false, false, mod_timer::set_bcdedit_dynamic_tick_off).await
}

#[tauri::command]
pub async fn cmd_tweak_timer_bcdedit_hpet_off(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "timer_bcdedit_hpet_off", apply, create_restore_point.unwrap_or(false), mod_timer::set_bcdedit_hpet_off).await
}
#[tauri::command]
pub async fn cmd_restore_timer_bcdedit_hpet_off(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "timer_bcdedit_hpet_off", false, false, mod_timer::set_bcdedit_hpet_off).await
}

// ==================== 7. PING REDUCER ====================
#[tauri::command]
pub async fn cmd_tweak_ping_disable_nagle(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "ping_disable_nagle", apply, create_restore_point.unwrap_or(false), mod_ping::set_nagle_disabled).await
}
#[tauri::command]
pub async fn cmd_restore_ping_disable_nagle(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "ping_disable_nagle", false, false, mod_ping::set_nagle_disabled).await
}

#[tauri::command]
pub async fn cmd_tweak_ping_network_throttling_mmcss(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "ping_network_throttling_mmcss", apply, create_restore_point.unwrap_or(false), mod_ping::set_network_throttling_and_mmcss).await
}
#[tauri::command]
pub async fn cmd_restore_ping_network_throttling_mmcss(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "ping_network_throttling_mmcss", false, false, mod_ping::set_network_throttling_and_mmcss).await
}

#[tauri::command]
pub async fn cmd_tweak_ping_nic_interrupt_eee_power(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "ping_nic_interrupt_eee_power", apply, create_restore_point.unwrap_or(false), mod_ping::set_nic_low_latency_properties).await
}
#[tauri::command]
pub async fn cmd_restore_ping_nic_interrupt_eee_power(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "ping_nic_interrupt_eee_power", false, false, mod_ping::set_nic_low_latency_properties).await
}

// ==================== 8. PROCESS REDUCER & GAME SESSION ====================
#[tauri::command]
pub async fn cmd_tweak_proc_disable_telemetry(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "proc_disable_telemetry", apply, create_restore_point.unwrap_or(false), mod_process::set_telemetry_disabled).await
}
#[tauri::command]
pub async fn cmd_restore_proc_disable_telemetry(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "proc_disable_telemetry", false, false, mod_process::set_telemetry_disabled).await
}

#[tauri::command]
pub async fn cmd_tweak_proc_disable_gamebar_dvr(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "proc_disable_gamebar_dvr", apply, create_restore_point.unwrap_or(false), mod_process::set_gamebar_dvr_disabled).await
}
#[tauri::command]
pub async fn cmd_restore_proc_disable_gamebar_dvr(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "proc_disable_gamebar_dvr", false, false, mod_process::set_gamebar_dvr_disabled).await
}

#[tauri::command]
pub async fn cmd_tweak_proc_disable_background_apps(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "proc_disable_background_apps", apply, create_restore_point.unwrap_or(false), mod_process::set_background_uwp_apps_disabled).await
}
#[tauri::command]
pub async fn cmd_restore_proc_disable_background_apps(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "proc_disable_background_apps", false, false, mod_process::set_background_uwp_apps_disabled).await
}

#[tauri::command]
pub async fn cmd_tweak_proc_disable_cortana_copilot(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "proc_disable_cortana_copilot", apply, create_restore_point.unwrap_or(false), mod_process::set_cortana_copilot_disabled).await
}
#[tauri::command]
pub async fn cmd_restore_proc_disable_cortana_copilot(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "proc_disable_cortana_copilot", false, false, mod_process::set_cortana_copilot_disabled).await
}

#[tauri::command]
pub async fn cmd_tweak_proc_pause_search_indexing(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "proc_pause_search_indexing", apply, create_restore_point.unwrap_or(false), mod_process::set_search_indexing_paused).await
}
#[tauri::command]
pub async fn cmd_restore_proc_pause_search_indexing(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, Arc::clone(&*license_state), "proc_pause_search_indexing", false, false, mod_process::set_search_indexing_paused).await
}

#[tauri::command]
pub fn cmd_game_session_set(
    state: State<'_, SharedGameSession>,
    armed: bool,
    selected_processes: Vec<String>,
) -> GameSessionStatus {
    let mut mgr = state.lock();
    mgr.armed = armed;
    mgr.selected_processes = selected_processes;
    GameSessionStatus {
        armed: mgr.armed,
        fortnite_running: mgr.fortnite_running,
        selected_processes: mgr.selected_processes.clone(),
        suspended_apps: mgr
            .closed_executables
            .iter()
            .map(|(k, v)| (k.clone(), v.display().to_string()))
            .collect(),
    }
}

#[tauri::command]
pub fn cmd_game_session_status(state: State<'_, SharedGameSession>) -> GameSessionStatus {
    let mgr = state.lock();
    GameSessionStatus {
        armed: mgr.armed,
        fortnite_running: mgr.fortnite_running,
        selected_processes: mgr.selected_processes.clone(),
        suspended_apps: mgr
            .closed_executables
            .iter()
            .map(|(k, v)| (k.clone(), v.display().to_string()))
            .collect(),
    }
}

#[tauri::command]
pub async fn cmd_kill_selected_bloat_now(selected_processes: Vec<String>) -> ApexResult<Vec<String>> {
    tokio::task::spawn_blocking(move || mod_process::kill_selected_processes_now(&selected_processes))
        .await
        .map_err(|e| ApexError::Tauri(format!("Task join error: {}", e)))?
}

// ==================== 9. FPS BOOST ====================
async fn inner_fps_clean_shader_temp_caches(
    app: AppHandle,
    license_state: SharedLicenseState,
    apply: bool,
    create_restore_point: bool,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, license_state, "fps_clean_shader_temp_caches", apply, create_restore_point, |en| {
        let count = if en {
            mod_fps_boost::clean_shader_and_temp_caches()?
        } else {
            0
        };
        Ok(vec![BackupEntry {
            entry_kind: "command".into(),
            key_path: "ShaderCacheCleanup".into(),
            value_name: "CacheFilesRemoved".into(),
            value_type: "COUNT".into(),
            previous_value: None,
            applied_value: format!("{} elementi rimossi", count),
            restore_command: None,
        }])
    })
    .await
}

#[tauri::command]
pub async fn cmd_tweak_fps_clean_shader_temp_caches(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    inner_fps_clean_shader_temp_caches(app, Arc::clone(&*license_state), apply, create_restore_point.unwrap_or(false)).await
}
#[tauri::command]
pub async fn cmd_restore_fps_clean_shader_temp_caches(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    inner_fps_clean_shader_temp_caches(app, Arc::clone(&*license_state), false, false).await
}

async fn inner_fps_disable_fso_high_perf_gpu(
    app: AppHandle,
    license_state: SharedLicenseState,
    apply: bool,
    exe_path: Option<String>,
    create_restore_point: bool,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, license_state, "fps_disable_fso_high_perf_gpu", apply, create_restore_point, move |en| {
        mod_fps_boost::set_fso_and_gpu_high_performance(en, exe_path)
    })
    .await
}

#[tauri::command]
pub async fn cmd_tweak_fps_disable_fso_high_perf_gpu(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    exe_path: Option<String>,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    inner_fps_disable_fso_high_perf_gpu(app, Arc::clone(&*license_state), apply, exe_path, create_restore_point.unwrap_or(false)).await
}
#[tauri::command]
pub async fn cmd_restore_fps_disable_fso_high_perf_gpu(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    inner_fps_disable_fso_high_perf_gpu(app, Arc::clone(&*license_state), false, None, false).await
}

async fn inner_fps_fortnite_ini_performance_preset(
    app: AppHandle,
    license_state: SharedLicenseState,
    apply: bool,
    create_restore_point: bool,
) -> ApexResult<TweakCommandOutcome> {
    run_single_tweak_async(app, license_state, "fps_fortnite_ini_performance_preset", apply, create_restore_point, |en| {
        let msg = mod_fps_boost::apply_recommended_fortnite_ini_preset(en)?;
        Ok(vec![BackupEntry {
            entry_kind: "command".into(),
            key_path: "GameUserSettings.ini".into(),
            value_name: "PerformancePreset".into(),
            value_type: "INI".into(),
            previous_value: Some("GameUserSettings.ini.bak".into()),
            applied_value: msg,
            restore_command: None,
        }])
    })
    .await
}

#[tauri::command]
pub async fn cmd_tweak_fps_fortnite_ini_performance_preset(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<TweakCommandOutcome> {
    inner_fps_fortnite_ini_performance_preset(app, Arc::clone(&*license_state), apply, create_restore_point.unwrap_or(false)).await
}
#[tauri::command]
pub async fn cmd_restore_fps_fortnite_ini_performance_preset(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
) -> ApexResult<TweakCommandOutcome> {
    inner_fps_fortnite_ini_performance_preset(app, Arc::clone(&*license_state), false, false).await
}

// ==================== 245 CATALOG TWEAK COMMANDS ====================
macro_rules! catalog_tweak_cmd {
    ($tweak_fn:ident, $restore_fn:ident, $id:literal) => {
        #[tauri::command]
        pub async fn $tweak_fn(
            app: AppHandle,
            license_state: State<'_, SharedLicenseState>,
            apply: bool,
            create_restore_point: Option<bool>,
        ) -> ApexResult<TweakCommandOutcome> {
            run_catalog_tweak_async(
                app,
                Arc::clone(&*license_state),
                $id,
                apply,
                create_restore_point.unwrap_or(false),
            )
            .await
        }

        #[tauri::command]
        pub async fn $restore_fn(
            app: AppHandle,
            license_state: State<'_, SharedLicenseState>,
        ) -> ApexResult<TweakCommandOutcome> {
            run_catalog_tweak_async(app, Arc::clone(&*license_state), $id, false, false).await
        }
    };
}

catalog_tweak_cmd!(cmd_tweak_kbm_mouse_sensitivity_raw_10, cmd_restore_kbm_mouse_sensitivity_raw_10, "kbm_mouse_sensitivity_raw_10");
catalog_tweak_cmd!(cmd_tweak_kbm_mouse_hover_time_min, cmd_restore_kbm_mouse_hover_time_min, "kbm_mouse_hover_time_min");
catalog_tweak_cmd!(cmd_tweak_kbm_mouse_trails_snap_off, cmd_restore_kbm_mouse_trails_snap_off, "kbm_mouse_trails_snap_off");
catalog_tweak_cmd!(cmd_tweak_kbm_hid_thread_priority_31, cmd_restore_kbm_hid_thread_priority_31, "kbm_hid_thread_priority_31");
catalog_tweak_cmd!(cmd_tweak_kbm_usb_wmi_power_lock, cmd_restore_kbm_usb_wmi_power_lock, "kbm_usb_wmi_power_lock");
catalog_tweak_cmd!(cmd_tweak_kbm_csrss_input_priority, cmd_restore_kbm_csrss_input_priority, "kbm_csrss_input_priority");
catalog_tweak_cmd!(cmd_tweak_cpu_core_parking_pcores, cmd_restore_cpu_core_parking_pcores, "cpu_core_parking_pcores");
catalog_tweak_cmd!(cmd_tweak_cpu_core_parking_ecores_class1, cmd_restore_cpu_core_parking_ecores_class1, "cpu_core_parking_ecores_class1");
catalog_tweak_cmd!(cmd_tweak_cpu_hetero_policy_perf, cmd_restore_cpu_hetero_policy_perf, "cpu_hetero_policy_perf");
catalog_tweak_cmd!(cmd_tweak_cpu_short_running_thread_policy, cmd_restore_cpu_short_running_thread_policy, "cpu_short_running_thread_policy");
catalog_tweak_cmd!(cmd_tweak_cpu_epp_zero, cmd_restore_cpu_epp_zero, "cpu_epp_zero");
catalog_tweak_cmd!(cmd_tweak_cpu_perf_boost_mode_aggressive, cmd_restore_cpu_perf_boost_mode_aggressive, "cpu_perf_boost_mode_aggressive");
catalog_tweak_cmd!(cmd_tweak_cpu_perf_increase_policy_rocket, cmd_restore_cpu_perf_increase_policy_rocket, "cpu_perf_increase_policy_rocket");
catalog_tweak_cmd!(cmd_tweak_cpu_throttle_states_min_100, cmd_restore_cpu_throttle_states_min_100, "cpu_throttle_states_min_100");
catalog_tweak_cmd!(cmd_tweak_cpu_cstates_idle_demote_promote, cmd_restore_cpu_cstates_idle_demote_promote, "cpu_cstates_idle_demote_promote");
catalog_tweak_cmd!(cmd_tweak_cpu_interrupt_steering_disabled, cmd_restore_cpu_interrupt_steering_disabled, "cpu_interrupt_steering_disabled");
catalog_tweak_cmd!(cmd_tweak_cpu_core_parking_utility_conc, cmd_restore_cpu_core_parking_utility_conc, "cpu_core_parking_utility_conc");
catalog_tweak_cmd!(cmd_tweak_cpu_perf_autonomous_mode_off, cmd_restore_cpu_perf_autonomous_mode_off, "cpu_perf_autonomous_mode_off");
catalog_tweak_cmd!(cmd_tweak_gpu_pcie_aspm_l0_off, cmd_restore_gpu_pcie_aspm_l0_off, "gpu_pcie_aspm_l0_off");
catalog_tweak_cmd!(cmd_tweak_gpu_tdr_delay_tuning, cmd_restore_gpu_tdr_delay_tuning, "gpu_tdr_delay_tuning");
catalog_tweak_cmd!(cmd_tweak_gpu_preemption_disable, cmd_restore_gpu_preemption_disable, "gpu_preemption_disable");
catalog_tweak_cmd!(cmd_tweak_gpu_directflip_windowed_opt, cmd_restore_gpu_directflip_windowed_opt, "gpu_directflip_windowed_opt");
catalog_tweak_cmd!(cmd_tweak_gpu_d3d_flip_novsync, cmd_restore_gpu_d3d_flip_novsync, "gpu_d3d_flip_novsync");
catalog_tweak_cmd!(cmd_tweak_gpu_nvidia_telemetry_off, cmd_restore_gpu_nvidia_telemetry_off, "gpu_nvidia_telemetry_off");
catalog_tweak_cmd!(cmd_tweak_gpu_nvidia_sched_tasks_off, cmd_restore_gpu_nvidia_sched_tasks_off, "gpu_nvidia_sched_tasks_off");
catalog_tweak_cmd!(cmd_tweak_gpu_dwm_transparency_aeropeek_off, cmd_restore_gpu_dwm_transparency_aeropeek_off, "gpu_dwm_transparency_aeropeek_off");
catalog_tweak_cmd!(cmd_tweak_gpu_msi_mode_audit_verify, cmd_restore_gpu_msi_mode_audit_verify, "gpu_msi_mode_audit_verify");
catalog_tweak_cmd!(cmd_tweak_timer_coalescing_interval_zero, cmd_restore_timer_coalescing_interval_zero, "timer_coalescing_interval_zero");
catalog_tweak_cmd!(cmd_tweak_timer_dpc_watchdog_offset, cmd_restore_timer_dpc_watchdog_offset, "timer_dpc_watchdog_offset");
catalog_tweak_cmd!(cmd_tweak_timer_mmcss_clock_priority, cmd_restore_timer_mmcss_clock_priority, "timer_mmcss_clock_priority");
catalog_tweak_cmd!(cmd_tweak_timer_tsc_sync_enhanced, cmd_restore_timer_tsc_sync_enhanced, "timer_tsc_sync_enhanced");
catalog_tweak_cmd!(cmd_tweak_ping_mmcss_games_profile, cmd_restore_ping_mmcss_games_profile, "ping_mmcss_games_profile");
catalog_tweak_cmd!(cmd_tweak_ping_nic_flow_control_off, cmd_restore_ping_nic_flow_control_off, "ping_nic_flow_control_off");
catalog_tweak_cmd!(cmd_tweak_ping_nic_rsc_off, cmd_restore_ping_nic_rsc_off, "ping_nic_rsc_off");
catalog_tweak_cmd!(cmd_tweak_ping_nic_lso_off, cmd_restore_ping_nic_lso_off, "ping_nic_lso_off");
catalog_tweak_cmd!(cmd_tweak_ping_nic_rss_multicore_on, cmd_restore_ping_nic_rss_multicore_on, "ping_nic_rss_multicore_on");
catalog_tweak_cmd!(cmd_tweak_ping_tcp_ecn_off, cmd_restore_ping_tcp_ecn_off, "ping_tcp_ecn_off");
catalog_tweak_cmd!(cmd_tweak_ping_tcp_timestamps_off, cmd_restore_ping_tcp_timestamps_off, "ping_tcp_timestamps_off");
catalog_tweak_cmd!(cmd_tweak_ping_tcp_stack_gaming, cmd_restore_ping_tcp_stack_gaming, "ping_tcp_stack_gaming");
catalog_tweak_cmd!(cmd_tweak_ping_qos_fortnite_dscp_ef, cmd_restore_ping_qos_fortnite_dscp_ef, "ping_qos_fortnite_dscp_ef");
catalog_tweak_cmd!(cmd_tweak_ping_dns_negative_cache_zero, cmd_restore_ping_dns_negative_cache_zero, "ping_dns_negative_cache_zero");
catalog_tweak_cmd!(cmd_tweak_proc_disable_dvr_hklm_policy, cmd_restore_proc_disable_dvr_hklm_policy, "proc_disable_dvr_hklm_policy");
catalog_tweak_cmd!(cmd_tweak_proc_disable_bing_widgets_shell, cmd_restore_proc_disable_bing_widgets_shell, "proc_disable_bing_widgets_shell");
catalog_tweak_cmd!(cmd_tweak_proc_disable_sysmain_superfetch, cmd_restore_proc_disable_sysmain_superfetch, "proc_disable_sysmain_superfetch");
catalog_tweak_cmd!(cmd_tweak_proc_disable_delivery_p2p, cmd_restore_proc_disable_delivery_p2p, "proc_disable_delivery_p2p");
catalog_tweak_cmd!(cmd_tweak_proc_disable_non_essential_services, cmd_restore_proc_disable_non_essential_services, "proc_disable_non_essential_services");
catalog_tweak_cmd!(cmd_tweak_proc_disable_feedback_siuf, cmd_restore_proc_disable_feedback_siuf, "proc_disable_feedback_siuf");
catalog_tweak_cmd!(cmd_tweak_proc_memory_compression_off, cmd_restore_proc_memory_compression_off, "proc_memory_compression_off");
catalog_tweak_cmd!(cmd_tweak_proc_paging_executive_ram, cmd_restore_proc_paging_executive_ram, "proc_paging_executive_ram");
catalog_tweak_cmd!(cmd_tweak_proc_large_system_cache_zero, cmd_restore_proc_large_system_cache_zero, "proc_large_system_cache_zero");
catalog_tweak_cmd!(cmd_tweak_proc_gamemode_enable, cmd_restore_proc_gamemode_enable, "proc_gamemode_enable");
catalog_tweak_cmd!(cmd_tweak_proc_wer_error_reporting_off, cmd_restore_proc_wer_error_reporting_off, "proc_wer_error_reporting_off");
catalog_tweak_cmd!(cmd_tweak_fps_fse_behavior_mode_classic, cmd_restore_fps_fse_behavior_mode_classic, "fps_fse_behavior_mode_classic");
catalog_tweak_cmd!(cmd_tweak_fps_ntfs_last_access_disable, cmd_restore_fps_ntfs_last_access_disable, "fps_ntfs_last_access_disable");
catalog_tweak_cmd!(cmd_tweak_fps_fast_startup_hibernation_off, cmd_restore_fps_fast_startup_hibernation_off, "fps_fast_startup_hibernation_off");
catalog_tweak_cmd!(cmd_tweak_fps_menu_show_delay_zero, cmd_restore_fps_menu_show_delay_zero, "fps_menu_show_delay_zero");
catalog_tweak_cmd!(cmd_tweak_fps_power_video_idle_off, cmd_restore_fps_power_video_idle_off, "fps_power_video_idle_off");
catalog_tweak_cmd!(cmd_tweak_fps_storage_sense_clean_off, cmd_restore_fps_storage_sense_clean_off, "fps_storage_sense_clean_off");
catalog_tweak_cmd!(cmd_tweak_fps_gameconfigstore_win11_sync, cmd_restore_fps_gameconfigstore_win11_sync, "fps_gameconfigstore_win11_sync");
catalog_tweak_cmd!(cmd_tweak_fps_prefetch_boot_only, cmd_restore_fps_prefetch_boot_only, "fps_prefetch_boot_only");
catalog_tweak_cmd!(cmd_tweak_fps_nvme_write_cache_flush_safe, cmd_restore_fps_nvme_write_cache_flush_safe, "fps_nvme_write_cache_flush_safe");
catalog_tweak_cmd!(cmd_tweak_fps_fullscreen_mouse_cursor_shadow_off, cmd_restore_fps_fullscreen_mouse_cursor_shadow_off, "fps_fullscreen_mouse_cursor_shadow_off");
catalog_tweak_cmd!(cmd_tweak_fps_foreground_lock_timeout_zero, cmd_restore_fps_foreground_lock_timeout_zero, "fps_foreground_lock_timeout_zero");
catalog_tweak_cmd!(cmd_tweak_fps_fortnite_epic_launch_args_hint, cmd_restore_fps_fortnite_epic_launch_args_hint, "fps_fortnite_epic_launch_args_hint");
catalog_tweak_cmd!(cmd_tweak_kbm_hid_xhci_idle_d3_off, cmd_restore_kbm_hid_xhci_idle_d3_off, "kbm_hid_xhci_idle_d3_off");
catalog_tweak_cmd!(cmd_tweak_kbm_double_click_drag_tight, cmd_restore_kbm_double_click_drag_tight, "kbm_double_click_drag_tight");
catalog_tweak_cmd!(cmd_tweak_kbm_beep_sys_alerts_off, cmd_restore_kbm_beep_sys_alerts_off, "kbm_beep_sys_alerts_off");
catalog_tweak_cmd!(cmd_tweak_kbm_xhci_controller_msi_mode, cmd_restore_kbm_xhci_controller_msi_mode, "kbm_xhci_controller_msi_mode");
catalog_tweak_cmd!(cmd_tweak_kbm_drag_full_windows_off, cmd_restore_kbm_drag_full_windows_off, "kbm_drag_full_windows_off");
catalog_tweak_cmd!(cmd_tweak_cpu_disable_spectre_meltdown_mitigations_warn, cmd_restore_cpu_disable_spectre_meltdown_mitigations_warn, "cpu_disable_spectre_meltdown_mitigations_warn");
catalog_tweak_cmd!(cmd_tweak_cpu_mmcss_nolazymode_alwayson, cmd_restore_cpu_mmcss_nolazymode_alwayson, "cpu_mmcss_nolazymode_alwayson");
catalog_tweak_cmd!(cmd_tweak_cpu_active_cooling_usb3_u1u2_off, cmd_restore_cpu_active_cooling_usb3_u1u2_off, "cpu_active_cooling_usb3_u1u2_off");
catalog_tweak_cmd!(cmd_tweak_gpu_pcie_msi_high_priority, cmd_restore_gpu_pcie_msi_high_priority, "gpu_pcie_msi_high_priority");
catalog_tweak_cmd!(cmd_tweak_gpu_dwm_animations_menu_fade_off, cmd_restore_gpu_dwm_animations_menu_fade_off, "gpu_dwm_animations_menu_fade_off");
catalog_tweak_cmd!(cmd_tweak_gpu_avalon_disable_hw_accel_bg_off, cmd_restore_gpu_avalon_disable_hw_accel_bg_off, "gpu_avalon_disable_hw_accel_bg_off");
catalog_tweak_cmd!(cmd_tweak_gpu_nvidia_overlay_capture_hook_off, cmd_restore_gpu_nvidia_overlay_capture_hook_off, "gpu_nvidia_overlay_capture_hook_off");
catalog_tweak_cmd!(cmd_tweak_timer_serialize_expiration_off, cmd_restore_timer_serialize_expiration_off, "timer_serialize_expiration_off");
catalog_tweak_cmd!(cmd_tweak_timer_pdc_idle_resiliency_off, cmd_restore_timer_pdc_idle_resiliency_off, "timer_pdc_idle_resiliency_off");
catalog_tweak_cmd!(cmd_tweak_timer_latency_hint_perf_100, cmd_restore_timer_latency_hint_perf_100, "timer_latency_hint_perf_100");
catalog_tweak_cmd!(cmd_tweak_ping_tcp_fastopen_syn_tune, cmd_restore_ping_tcp_fastopen_syn_tune, "ping_tcp_fastopen_syn_tune");
catalog_tweak_cmd!(cmd_tweak_ping_nic_buffers_ptp_off, cmd_restore_ping_nic_buffers_ptp_off, "ping_nic_buffers_ptp_off");
catalog_tweak_cmd!(cmd_tweak_ping_qos_nonbesteffort_zero, cmd_restore_ping_qos_nonbesteffort_zero, "ping_qos_nonbesteffort_zero");
catalog_tweak_cmd!(cmd_tweak_ping_afd_udp_fast_datagram, cmd_restore_ping_afd_udp_fast_datagram, "ping_afd_udp_fast_datagram");
catalog_tweak_cmd!(cmd_tweak_proc_svchost_split_threshold_16gb, cmd_restore_proc_svchost_split_threshold_16gb, "proc_svchost_split_threshold_16gb");
catalog_tweak_cmd!(cmd_tweak_proc_ceip_scheduled_tasks_off, cmd_restore_proc_ceip_scheduled_tasks_off, "proc_ceip_scheduled_tasks_off");
catalog_tweak_cmd!(cmd_tweak_proc_xbox_background_services_manual, cmd_restore_proc_xbox_background_services_manual, "proc_xbox_background_services_manual");
catalog_tweak_cmd!(cmd_tweak_proc_diag_hub_wdi_services_off, cmd_restore_proc_diag_hub_wdi_services_off, "proc_diag_hub_wdi_services_off");
catalog_tweak_cmd!(cmd_tweak_proc_spooler_wia_manual, cmd_restore_proc_spooler_wia_manual, "proc_spooler_wia_manual");
catalog_tweak_cmd!(cmd_tweak_proc_remote_desktop_services_off, cmd_restore_proc_remote_desktop_services_off, "proc_remote_desktop_services_off");
catalog_tweak_cmd!(cmd_tweak_proc_biometrics_smartcard_manual, cmd_restore_proc_biometrics_smartcard_manual, "proc_biometrics_smartcard_manual");
catalog_tweak_cmd!(cmd_tweak_proc_edge_background_startup_off, cmd_restore_proc_edge_background_startup_off, "proc_edge_background_startup_off");
catalog_tweak_cmd!(cmd_tweak_proc_chrome_background_mode_off, cmd_restore_proc_chrome_background_mode_off, "proc_chrome_background_mode_off");
catalog_tweak_cmd!(cmd_tweak_proc_onedrive_autostart_off, cmd_restore_proc_onedrive_autostart_off, "proc_onedrive_autostart_off");
catalog_tweak_cmd!(cmd_tweak_proc_phone_link_yourphone_off, cmd_restore_proc_phone_link_yourphone_off, "proc_phone_link_yourphone_off");
catalog_tweak_cmd!(cmd_tweak_proc_consumer_ads_spotlight_off, cmd_restore_proc_consumer_ads_spotlight_off, "proc_consumer_ads_spotlight_off");
catalog_tweak_cmd!(cmd_tweak_proc_activity_timeline_tailored_off, cmd_restore_proc_activity_timeline_tailored_off, "proc_activity_timeline_tailored_off");
catalog_tweak_cmd!(cmd_tweak_proc_auto_maintenance_defrag_off, cmd_restore_proc_auto_maintenance_defrag_off, "proc_auto_maintenance_defrag_off");
catalog_tweak_cmd!(cmd_tweak_fps_fortnite_user_directx_priority_path, cmd_restore_fps_fortnite_user_directx_priority_path, "fps_fortnite_user_directx_priority_path");
catalog_tweak_cmd!(cmd_tweak_fps_clean_deep_crash_logs_dx, cmd_restore_fps_clean_deep_crash_logs_dx, "fps_clean_deep_crash_logs_dx");
catalog_tweak_cmd!(cmd_tweak_fps_spotlight_tips_bg_off, cmd_restore_fps_spotlight_tips_bg_off, "fps_spotlight_tips_bg_off");
catalog_tweak_cmd!(cmd_tweak_fps_mmcss_sfio_clock_rate, cmd_restore_fps_mmcss_sfio_clock_rate, "fps_mmcss_sfio_clock_rate");
catalog_tweak_cmd!(cmd_tweak_fps_nvme_apst_idle_off, cmd_restore_fps_nvme_apst_idle_off, "fps_nvme_apst_idle_off");
catalog_tweak_cmd!(cmd_tweak_kbm_usb_affinity_pcores, cmd_restore_kbm_usb_affinity_pcores, "kbm_usb_affinity_pcores");
catalog_tweak_cmd!(cmd_tweak_kbm_markc_175, cmd_restore_kbm_markc_175, "kbm_markc_175");
catalog_tweak_cmd!(cmd_tweak_audio_format_48k_24bit, cmd_restore_audio_format_48k_24bit, "audio_format_48k_24bit");
catalog_tweak_cmd!(cmd_tweak_audio_windows_enhancements_off, cmd_restore_audio_windows_enhancements_off, "audio_windows_enhancements_off");
catalog_tweak_cmd!(cmd_tweak_audio_spatial_sound_off, cmd_restore_audio_spatial_sound_off, "audio_spatial_sound_off");
catalog_tweak_cmd!(cmd_tweak_audio_exclusive_mode_on, cmd_restore_audio_exclusive_mode_on, "audio_exclusive_mode_on");
catalog_tweak_cmd!(cmd_tweak_audio_comm_do_nothing, cmd_restore_audio_comm_do_nothing, "audio_comm_do_nothing");
catalog_tweak_cmd!(cmd_tweak_audio_thx_driver_latency_opt, cmd_restore_audio_thx_driver_latency_opt, "audio_thx_driver_latency_opt");
catalog_tweak_cmd!(cmd_tweak_audio_mic_format_48k, cmd_restore_audio_mic_format_48k, "audio_mic_format_48k");
catalog_tweak_cmd!(cmd_tweak_audio_mic_boost_off, cmd_restore_audio_mic_boost_off, "audio_mic_boost_off");
catalog_tweak_cmd!(cmd_tweak_audio_mic_enhancements_off, cmd_restore_audio_mic_enhancements_off, "audio_mic_enhancements_off");
catalog_tweak_cmd!(cmd_tweak_audio_mic_exclusive_off, cmd_restore_audio_mic_exclusive_off, "audio_mic_exclusive_off");
catalog_tweak_cmd!(cmd_tweak_audio_low_latency_endpoint_buffer, cmd_restore_audio_low_latency_endpoint_buffer, "audio_low_latency_endpoint_buffer");
catalog_tweak_cmd!(cmd_tweak_audio_sample_rate_glitch_guard, cmd_restore_audio_sample_rate_glitch_guard, "audio_sample_rate_glitch_guard");
catalog_tweak_cmd!(cmd_tweak_audio_game_audio_priority_mmcss, cmd_restore_audio_game_audio_priority_mmcss, "audio_game_audio_priority_mmcss");
catalog_tweak_cmd!(cmd_tweak_audio_disable_audio_device_power_saving, cmd_restore_audio_disable_audio_device_power_saving, "audio_disable_audio_device_power_saving");
catalog_tweak_cmd!(cmd_tweak_kbm_mouse_queue_ultra_8, cmd_restore_kbm_mouse_queue_ultra_8, "kbm_mouse_queue_ultra_8");
catalog_tweak_cmd!(cmd_tweak_kbm_keyboard_queue_ultra_8, cmd_restore_kbm_keyboard_queue_ultra_8, "kbm_keyboard_queue_ultra_8");
catalog_tweak_cmd!(cmd_tweak_kbm_hid_usb_selective_suspend_global_off, cmd_restore_kbm_hid_usb_selective_suspend_global_off, "kbm_hid_usb_selective_suspend_global_off");
catalog_tweak_cmd!(cmd_tweak_kbm_csrss_realtime_io_page_priority, cmd_restore_kbm_csrss_realtime_io_page_priority, "kbm_csrss_realtime_io_page_priority");
catalog_tweak_cmd!(cmd_tweak_kbm_mouse_accel_default_hku_off, cmd_restore_kbm_mouse_accel_default_hku_off, "kbm_mouse_accel_default_hku_off");
catalog_tweak_cmd!(cmd_tweak_kbm_tablet_ink_touch_lag_off, cmd_restore_kbm_tablet_ink_touch_lag_off, "kbm_tablet_ink_touch_lag_off");
catalog_tweak_cmd!(cmd_tweak_kbm_filterkeys_rapid_0_120_10, cmd_restore_kbm_filterkeys_rapid_0_120_10, "kbm_filterkeys_rapid_0_120_10");
catalog_tweak_cmd!(cmd_tweak_kbm_usb_root_hub_idle_off, cmd_restore_kbm_usb_root_hub_idle_off, "kbm_usb_root_hub_idle_off");
catalog_tweak_cmd!(cmd_tweak_cpu_disable_vbs_hvci_memory_integrity, cmd_restore_cpu_disable_vbs_hvci_memory_integrity, "cpu_disable_vbs_hvci_memory_integrity");
catalog_tweak_cmd!(cmd_tweak_cpu_disable_hypervisor_launch_off, cmd_restore_cpu_disable_hypervisor_launch_off, "cpu_disable_hypervisor_launch_off");
catalog_tweak_cmd!(cmd_tweak_cpu_disable_cfg_fortnite_ifeo, cmd_restore_cpu_disable_cfg_fortnite_ifeo, "cpu_disable_cfg_fortnite_ifeo");
catalog_tweak_cmd!(cmd_tweak_cpu_disable_sehop_global_off, cmd_restore_cpu_disable_sehop_global_off, "cpu_disable_sehop_global_off");
catalog_tweak_cmd!(cmd_tweak_cpu_disable_tsx_mitigation_override, cmd_restore_cpu_disable_tsx_mitigation_override, "cpu_disable_tsx_mitigation_override");
catalog_tweak_cmd!(cmd_tweak_cpu_latency_hint_unpark_100, cmd_restore_cpu_latency_hint_unpark_100, "cpu_latency_hint_unpark_100");
catalog_tweak_cmd!(cmd_tweak_cpu_ecore_hetero_threshold_min, cmd_restore_cpu_ecore_hetero_threshold_min, "cpu_ecore_hetero_threshold_min");
catalog_tweak_cmd!(cmd_tweak_cpu_intel_ipf_dptf_power_limit_off, cmd_restore_cpu_intel_ipf_dptf_power_limit_off, "cpu_intel_ipf_dptf_power_limit_off");
catalog_tweak_cmd!(cmd_tweak_gpu_disable_cuda_context_preemption, cmd_restore_gpu_disable_cuda_context_preemption, "gpu_disable_cuda_context_preemption");
catalog_tweak_cmd!(cmd_tweak_gpu_tdr_level_off_extreme, cmd_restore_gpu_tdr_level_off_extreme, "gpu_tdr_level_off_extreme");
catalog_tweak_cmd!(cmd_tweak_gpu_force_p0_state_disable_d3, cmd_restore_gpu_force_p0_state_disable_d3, "gpu_force_p0_state_disable_d3");
catalog_tweak_cmd!(cmd_tweak_gpu_disable_hdcp_nvidia, cmd_restore_gpu_disable_hdcp_nvidia, "gpu_disable_hdcp_nvidia");
catalog_tweak_cmd!(cmd_tweak_gpu_dwm_max_queued_buffers_1, cmd_restore_gpu_dwm_max_queued_buffers_1, "gpu_dwm_max_queued_buffers_1");
catalog_tweak_cmd!(cmd_tweak_gpu_disable_dxgkrnl_flip_wait, cmd_restore_gpu_disable_dxgkrnl_flip_wait, "gpu_disable_dxgkrnl_flip_wait");
catalog_tweak_cmd!(cmd_tweak_gpu_d3d_shader_disk_cache_max, cmd_restore_gpu_d3d_shader_disk_cache_max, "gpu_d3d_shader_disk_cache_max");
catalog_tweak_cmd!(cmd_tweak_gpu_amd_ulps_deep_sleep_off, cmd_restore_gpu_amd_ulps_deep_sleep_off, "gpu_amd_ulps_deep_sleep_off");
catalog_tweak_cmd!(cmd_tweak_timer_bcdedit_useplatformtick_yes, cmd_restore_timer_bcdedit_useplatformtick_yes, "timer_bcdedit_useplatformtick_yes");
catalog_tweak_cmd!(cmd_tweak_timer_bcdedit_tscsyncpolicy_legacy, cmd_restore_timer_bcdedit_tscsyncpolicy_legacy, "timer_bcdedit_tscsyncpolicy_legacy");
catalog_tweak_cmd!(cmd_tweak_timer_bcdedit_nx_alwaysoff, cmd_restore_timer_bcdedit_nx_alwaysoff, "timer_bcdedit_nx_alwaysoff");
catalog_tweak_cmd!(cmd_tweak_timer_bcdedit_boot_quiet_fast, cmd_restore_timer_bcdedit_boot_quiet_fast, "timer_bcdedit_boot_quiet_fast");
catalog_tweak_cmd!(cmd_tweak_timer_irq8_priority_high, cmd_restore_timer_irq8_priority_high, "timer_irq8_priority_high");
catalog_tweak_cmd!(cmd_tweak_timer_disable_kernel_debug_checks, cmd_restore_timer_disable_kernel_debug_checks, "timer_disable_kernel_debug_checks");
catalog_tweak_cmd!(cmd_tweak_ping_tcp_max_user_port_timed_wait, cmd_restore_ping_tcp_max_user_port_timed_wait, "ping_tcp_max_user_port_timed_wait");
catalog_tweak_cmd!(cmd_tweak_ping_tcp_initial_rto_2000, cmd_restore_ping_tcp_initial_rto_2000, "ping_tcp_initial_rto_2000");
catalog_tweak_cmd!(cmd_tweak_ping_nic_interrupt_moderation_off, cmd_restore_ping_nic_interrupt_moderation_off, "ping_nic_interrupt_moderation_off");
catalog_tweak_cmd!(cmd_tweak_ping_wifi_autoconfig_bg_scan_off, cmd_restore_ping_wifi_autoconfig_bg_scan_off, "ping_wifi_autoconfig_bg_scan_off");
catalog_tweak_cmd!(cmd_tweak_ping_disable_ipv6_teredo_isatap, cmd_restore_ping_disable_ipv6_teredo_isatap, "ping_disable_ipv6_teredo_isatap");
catalog_tweak_cmd!(cmd_tweak_ping_disable_llmnr_netbt, cmd_restore_ping_disable_llmnr_netbt, "ping_disable_llmnr_netbt");
catalog_tweak_cmd!(cmd_tweak_proc_disable_windows_update_services_alto, cmd_restore_proc_disable_windows_update_services_alto, "proc_disable_windows_update_services_alto");
catalog_tweak_cmd!(cmd_tweak_proc_pause_defender_realtime_exclusion_fortnite, cmd_restore_proc_pause_defender_realtime_exclusion_fortnite, "proc_pause_defender_realtime_exclusion_fortnite");
catalog_tweak_cmd!(cmd_tweak_proc_disable_defender_rtp_policy_alto, cmd_restore_proc_disable_defender_rtp_policy_alto, "proc_disable_defender_rtp_policy_alto");
catalog_tweak_cmd!(cmd_tweak_proc_disable_wpn_cdp_services, cmd_restore_proc_disable_wpn_cdp_services, "proc_disable_wpn_cdp_services");
catalog_tweak_cmd!(cmd_tweak_proc_disable_lanmanserver_smb, cmd_restore_proc_disable_lanmanserver_smb, "proc_disable_lanmanserver_smb");
catalog_tweak_cmd!(cmd_tweak_proc_disable_eventlog_telemetry_channels, cmd_restore_proc_disable_eventlog_telemetry_channels, "proc_disable_eventlog_telemetry_channels");
catalog_tweak_cmd!(cmd_tweak_proc_disable_crash_dumps_autoreboot, cmd_restore_proc_disable_crash_dumps_autoreboot, "proc_disable_crash_dumps_autoreboot");
catalog_tweak_cmd!(cmd_tweak_proc_disable_themes_ux_service, cmd_restore_proc_disable_themes_ux_service, "proc_disable_themes_ux_service");
catalog_tweak_cmd!(cmd_tweak_fps_disable_8dot3_ntfs_names, cmd_restore_fps_disable_8dot3_ntfs_names, "fps_disable_8dot3_ntfs_names");
catalog_tweak_cmd!(cmd_tweak_fps_disable_ntfs_compression_encrypt, cmd_restore_fps_disable_ntfs_compression_encrypt, "fps_disable_ntfs_compression_encrypt");
catalog_tweak_cmd!(cmd_tweak_fps_fortnite_high_gpu_io_page_ifeo, cmd_restore_fps_fortnite_high_gpu_io_page_ifeo, "fps_fortnite_high_gpu_io_page_ifeo");
catalog_tweak_cmd!(cmd_tweak_fps_disable_visual_fx_best_perf, cmd_restore_fps_disable_visual_fx_best_perf, "fps_disable_visual_fx_best_perf");
catalog_tweak_cmd!(cmd_tweak_fps_disable_notifications_focus_assist, cmd_restore_fps_disable_notifications_focus_assist, "fps_disable_notifications_focus_assist");
catalog_tweak_cmd!(cmd_tweak_fps_disable_print_bt_sensors_unused, cmd_restore_fps_disable_print_bt_sensors_unused, "fps_disable_print_bt_sensors_unused");
catalog_tweak_cmd!(cmd_tweak_fps_ntfs_memory_usage_high, cmd_restore_fps_ntfs_memory_usage_high, "fps_ntfs_memory_usage_high");
catalog_tweak_cmd!(cmd_tweak_fps_disable_game_dvr_bar_presence, cmd_restore_fps_disable_game_dvr_bar_presence, "fps_disable_game_dvr_bar_presence");
catalog_tweak_cmd!(cmd_tweak_audio_audiosrv_priority_high, cmd_restore_audio_audiosrv_priority_high, "audio_audiosrv_priority_high");
catalog_tweak_cmd!(cmd_tweak_audio_disable_usb_audio_idle_sleep, cmd_restore_audio_disable_usb_audio_idle_sleep, "audio_disable_usb_audio_idle_sleep");
catalog_tweak_cmd!(cmd_tweak_audio_disable_mic_auto_gain_duck, cmd_restore_audio_disable_mic_auto_gain_duck, "audio_disable_mic_auto_gain_duck");
catalog_tweak_cmd!(cmd_tweak_audio_endpoint_exclusive_priority_pro, cmd_restore_audio_endpoint_exclusive_priority_pro, "audio_endpoint_exclusive_priority_pro");
catalog_tweak_cmd!(cmd_tweak_kbm_xhci_msi_priority_high, cmd_restore_kbm_xhci_msi_priority_high, "kbm_xhci_msi_priority_high");
catalog_tweak_cmd!(cmd_tweak_kbm_usb_affinity_single_pcore, cmd_restore_kbm_usb_affinity_single_pcore, "kbm_usb_affinity_single_pcore");
catalog_tweak_cmd!(cmd_tweak_kbm_usb_hub_hid_power_off_all, cmd_restore_kbm_usb_hub_hid_power_off_all, "kbm_usb_hub_hid_power_off_all");
catalog_tweak_cmd!(cmd_tweak_kbm_usb_best_port_audit, cmd_restore_kbm_usb_best_port_audit, "kbm_usb_best_port_audit");
catalog_tweak_cmd!(cmd_tweak_kbm_usb_xhci_d3cold_off, cmd_restore_kbm_usb_xhci_d3cold_off, "kbm_usb_xhci_d3cold_off");
catalog_tweak_cmd!(cmd_tweak_cpu_power_throttling_off_only, cmd_restore_cpu_power_throttling_off_only, "cpu_power_throttling_off_only");
catalog_tweak_cmd!(cmd_tweak_cpu_mmcss_games_sfio_full, cmd_restore_cpu_mmcss_games_sfio_full, "cpu_mmcss_games_sfio_full");
catalog_tweak_cmd!(cmd_tweak_gpu_nvidia_overlay_app_off, cmd_restore_gpu_nvidia_overlay_app_off, "gpu_nvidia_overlay_app_off");
catalog_tweak_cmd!(cmd_tweak_gpu_energy_driver_off, cmd_restore_gpu_energy_driver_off, "gpu_energy_driver_off");
catalog_tweak_cmd!(cmd_tweak_proc_standby_list_cleaner_auto, cmd_restore_proc_standby_list_cleaner_auto, "proc_standby_list_cleaner_auto");
catalog_tweak_cmd!(cmd_tweak_proc_pause_windows_update_session, cmd_restore_proc_pause_windows_update_session, "proc_pause_windows_update_session");
catalog_tweak_cmd!(cmd_tweak_proc_overlay_discord_off, cmd_restore_proc_overlay_discord_off, "proc_overlay_discord_off");
catalog_tweak_cmd!(cmd_tweak_proc_overlay_steam_off, cmd_restore_proc_overlay_steam_off, "proc_overlay_steam_off");
catalog_tweak_cmd!(cmd_tweak_proc_overlay_xbox_gamebar_full_off, cmd_restore_proc_overlay_xbox_gamebar_full_off, "proc_overlay_xbox_gamebar_full_off");
catalog_tweak_cmd!(cmd_tweak_ping_nic_msi_mode_enable, cmd_restore_ping_nic_msi_mode_enable, "ping_nic_msi_mode_enable");
catalog_tweak_cmd!(cmd_tweak_ping_nic_rx_tx_buffers_tuned, cmd_restore_ping_nic_rx_tx_buffers_tuned, "ping_nic_rx_tx_buffers_tuned");
catalog_tweak_cmd!(cmd_tweak_ping_qos_fortnite_dscp_udp_ports, cmd_restore_ping_qos_fortnite_dscp_udp_ports, "ping_qos_fortnite_dscp_udp_ports");
catalog_tweak_cmd!(cmd_tweak_ping_nic_green_gigabit_lite_off, cmd_restore_ping_nic_green_gigabit_lite_off, "ping_nic_green_gigabit_lite_off");
catalog_tweak_cmd!(cmd_tweak_ping_nic_pnp_power_save_off, cmd_restore_ping_nic_pnp_power_save_off, "ping_nic_pnp_power_save_off");
catalog_tweak_cmd!(cmd_tweak_ping_nic_arp_ns_wol_off, cmd_restore_ping_nic_arp_ns_wol_off, "ping_nic_arp_ns_wol_off");
catalog_tweak_cmd!(cmd_tweak_ping_nic_rss_base_cpu_pcore, cmd_restore_ping_nic_rss_base_cpu_pcore, "ping_nic_rss_base_cpu_pcore");
catalog_tweak_cmd!(cmd_tweak_ping_netbios_over_tcpip_off, cmd_restore_ping_netbios_over_tcpip_off, "ping_netbios_over_tcpip_off");
catalog_tweak_cmd!(cmd_tweak_ping_tcp_scaling_heuristics_off, cmd_restore_ping_tcp_scaling_heuristics_off, "ping_tcp_scaling_heuristics_off");
catalog_tweak_cmd!(cmd_tweak_ping_tcp_congestion_ctcp, cmd_restore_ping_tcp_congestion_ctcp, "ping_tcp_congestion_ctcp");
catalog_tweak_cmd!(cmd_tweak_ping_dns_cloudflare_fast_ipv4, cmd_restore_ping_dns_cloudflare_fast_ipv4, "ping_dns_cloudflare_fast_ipv4");
catalog_tweak_cmd!(cmd_tweak_ping_nic_udp_checksum_offload_off, cmd_restore_ping_nic_udp_checksum_offload_off, "ping_nic_udp_checksum_offload_off");
catalog_tweak_cmd!(cmd_tweak_ping_nic_vlan_lldp_bindings_off, cmd_restore_ping_nic_vlan_lldp_bindings_off, "ping_nic_vlan_lldp_bindings_off");
catalog_tweak_cmd!(cmd_tweak_fps_fortnite_auto_cache_post_update, cmd_restore_fps_fortnite_auto_cache_post_update, "fps_fortnite_auto_cache_post_update");
catalog_tweak_cmd!(cmd_tweak_fps_fortnite_pcore_affinity_script, cmd_restore_fps_fortnite_pcore_affinity_script, "fps_fortnite_pcore_affinity_script");
catalog_tweak_cmd!(cmd_tweak_fps_fortnite_exe_high_priority_safe, cmd_restore_fps_fortnite_exe_high_priority_safe, "fps_fortnite_exe_high_priority_safe");
catalog_tweak_cmd!(cmd_tweak_fps_fortnite_gus_monitor_cap_preset, cmd_restore_fps_fortnite_gus_monitor_cap_preset, "fps_fortnite_gus_monitor_cap_preset");
catalog_tweak_cmd!(cmd_tweak_fps_gamebar_startup_panel_off, cmd_restore_fps_gamebar_startup_panel_off, "fps_gamebar_startup_panel_off");
catalog_tweak_cmd!(cmd_tweak_fps_graphics_miracast_support_off, cmd_restore_fps_graphics_miracast_support_off, "fps_graphics_miracast_support_off");
catalog_tweak_cmd!(cmd_tweak_fps_mmcss_display_postproc_off, cmd_restore_fps_mmcss_display_postproc_off, "fps_mmcss_display_postproc_off");
catalog_tweak_cmd!(cmd_tweak_fps_mmcss_distribution_low, cmd_restore_fps_mmcss_distribution_low, "fps_mmcss_distribution_low");
catalog_tweak_cmd!(cmd_tweak_fps_d3d_gpu_max_frame_pacing_perf, cmd_restore_fps_d3d_gpu_max_frame_pacing_perf, "fps_d3d_gpu_max_frame_pacing_perf");
catalog_tweak_cmd!(cmd_tweak_fps_disable_cloud_content_overlay_noise, cmd_restore_fps_disable_cloud_content_overlay_noise, "fps_disable_cloud_content_overlay_noise");
catalog_tweak_cmd!(cmd_tweak_fps_disable_explorer_sync_provider_ads, cmd_restore_fps_disable_explorer_sync_provider_ads, "fps_disable_explorer_sync_provider_ads");
catalog_tweak_cmd!(cmd_tweak_fps_disable_background_app_global_user, cmd_restore_fps_disable_background_app_global_user, "fps_disable_background_app_global_user");

#[tauri::command]
pub fn cmd_reboot_windows() -> ApexResult<()> {
    #[cfg(windows)]
    {
        crate::win_exec::hidden_command("shutdown")
            .args(["/r", "/t", "5"])
            .spawn()
            .map_err(|e| crate::error::ApexError::Win32 {
                context: "cmd_reboot_windows".into(),
                message: e.to_string(),
            })?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        Err(crate::error::ApexError::Win32 {
            context: "cmd_reboot_windows".into(),
            message: "Riavvio Windows disponibile solo su sistema desktop Windows.".into(),
        })
    }
}

/// Applies and verifies one of the 4 Windows power plans in background (`spawn_blocking` + `CREATE_NO_WINDOW` + timeout):
/// `fortnite_cash_cup` | `ultra_low_delay` | `balanced_daily` | `safe_default`.
/// JS camelCase arg: `{ planId: string }`.
#[tauri::command]
pub async fn cmd_apply_power_plan(
    plan_id: String,
) -> ApexResult<mod_cpu::PowerPlanApplyOutcome> {
    tokio::task::spawn_blocking(move || mod_cpu::apply_named_power_plan(&plan_id))
        .await
        .map_err(|e| ApexError::Tauri(format!("Power plan task join error: {}", e)))?
}

/// High-speed async One Click batch command:
/// Runs in `tokio::task::spawn_blocking`, writes ONE single JSON backup snapshot,
/// executes independent registry tweaks in parallel via `winreg` + `rayon`,
/// runs ALL external commands (powercfg, services, tasks, netsh, bcdedit) in ONE single hidden
/// PowerShell script with `CREATE_NO_WINDOW`, and emits live `oneclick-progress` events.
/// Enforces active Free/Pro/Admin/Owner license tier inside the Rust backend.
/// JS camelCase args: `{ tweakIds: string[], label: string, apply: boolean, createRestorePoint?: boolean }`.
#[tauri::command]
pub async fn cmd_apply_tweaks_batch(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    tweak_ids: Vec<String>,
    label: String,
    apply: bool,
    create_restore_point: Option<bool>,
) -> ApexResult<crate::batch_engine::BatchTweakResult> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| ApexError::Tauri(e.to_string()))?;
    let rp_flag = create_restore_point.unwrap_or(false);
    let user_plan = current_effective_plan(&license_state);
    tokio::task::spawn_blocking(move || {
        crate::batch_engine::execute_batch_tweaks(
            &app,
            &dir,
            &tweak_ids,
            label,
            apply,
            rp_flag,
            &user_plan,
        )
    })
    .await
    .map_err(|e| ApexError::Tauri(format!("Batch task join error: {}", e)))?
}

/// Applies ONLY low-risk (`Basso`) tweaks asynchronously via the unified batch engine
/// (single JSON snapshot, parallel winreg, single hidden PowerShell script, live progress events).
#[tauri::command]
pub async fn cmd_optimize_low_risk_all(
    app: AppHandle,
    license_state: State<'_, SharedLicenseState>,
    low_risk_ids: Vec<String>,
) -> ApexResult<BackupSnapshot> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| ApexError::Tauri(e.to_string()))?;
    let dir_clone = dir.clone();
    let user_plan = current_effective_plan(&license_state);
    let batch_res = tokio::task::spawn_blocking(move || {
        crate::batch_engine::execute_batch_tweaks(
            &app,
            &dir_clone,
            &low_risk_ids,
            "Ottimizza Tutto (Solo Rischio Basso)".into(),
            true,
            true,
            &user_plan,
        )
    })
    .await
    .map_err(|e| ApexError::Tauri(format!("Low-risk batch join error: {}", e)))??;

    if let Some(snap_id) = batch_res.snapshot_id {
        backup::load_snapshot(&dir, &snap_id)
    } else {
        let os_build = sysinfo::System::os_version().unwrap_or_else(|| "Windows 11".into());
        backup::create_snapshot(
            &dir,
            "Ottimizza Tutto (Solo Rischio Basso)".into(),
            Some("low_risk_auto".into()),
            os_build,
            None,
            Vec::new(),
            batch_res.applied_ids,
        )
    }
}
