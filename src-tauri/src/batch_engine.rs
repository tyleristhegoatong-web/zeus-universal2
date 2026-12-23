use crate::backup;
use crate::error::{ApexError, ApexResult};
use crate::license::{classify_tweak_tier, plan_rank};
use crate::models::BackupEntry;
use crate::reg_native::{
    apply_reg_op_verified, decompose_tweak_command, snapshot_reg_op, DecomposedCommand, RegOp,
};
use crate::telemetry::is_process_elevated;
use crate::tweaks::{build_detailed_tweak_catalog, TweakDetail};
use crate::win_exec::{run_batched_powershell_steps, BatchedPsStep, BatchedStepOutcome};
use crate::{mod_cpu, mod_fps_boost, mod_gpu, mod_kbm, mod_ping, mod_timer};
use parking_lot::Mutex;
use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Instant;
use tauri::{AppHandle, Emitter};

pub const ONECLICK_PROGRESS_EVENT: &str = "oneclick-progress";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchProgressEvent {
    pub tweak_id: String,
    pub title: String,
    pub current: usize,
    pub total: usize,
    /// "info" | "ok" | "error" | "skipped"
    pub status: String,
    pub message: String,
    pub requires_reboot: bool,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchTweakFailure {
    pub tweak_id: String,
    pub title: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchTweakResult {
    pub total: usize,
    pub applied_count: usize,
    pub error_count: usize,
    pub applied_ids: Vec<String>,
    pub failed: Vec<BatchTweakFailure>,
    pub snapshot_id: Option<String>,
    pub snapshot_hash: Option<String>,
    pub duration_ms: u64,
    pub used_parallel_registry: usize,
    pub used_single_script: usize,
}

/// Execution phase priority for external commands inside the single batched PowerShell script.
/// Ensures dependent tweaks (like power plan creation) run strictly before tweaks modifying SCHEME_CURRENT.
pub fn external_phase_priority(id: &str, script_body: &str) -> u8 {
    if id == "cpu_apexpulse_ultimate_plan" {
        return 0;
    }
    let lower = script_body.to_ascii_lowercase();
    if lower.contains("powercfg") {
        return 1;
    }
    if lower.contains("stop-service")
        || lower.contains("set-service")
        || lower.contains("start-service")
        || lower.contains("sc.exe ")
        || lower.starts_with("sc ")
        || lower.contains("schtasks")
    {
        return 2;
    }
    if lower.contains("netsh")
        || lower.contains("netadapter")
        || lower.contains("nettcp")
        || lower.contains("dnsclient")
    {
        return 3;
    }
    if lower.contains("bcdedit") || lower.contains("fsutil") {
        return 4;
    }
    5
}

/// Native Rust special handlers (winreg / Win32 API / file ops) that must never spawn PowerShell.
fn is_special_native_tweak(id: &str) -> bool {
    matches!(
        id,
        "kbm_markc_fix"
            | "timer_res_05ms_service"
            | "cpu_ecore_background_offload"
            | "fps_clean_shader_temp_caches"
            | "fps_disable_fso_high_perf_gpu"
            | "fps_fortnite_ini_performance_preset"
            | "gpu_hags_enable"
            | "gpu_disable_mpo"
            | "gpu_nvidia_low_latency_ultra"
            | "gpu_nvidia_prefer_max_perf"
            | "gpu_nvidia_shader_cache_unlimited"
            | "gpu_amd_antilag_tuning"
            | "ping_disable_nagle"
            | "ping_network_throttling_mmcss"
    )
}

fn run_special_native_tweak(id: &str, apply: bool) -> ApexResult<Vec<BackupEntry>> {
    match id {
        "kbm_markc_fix" => mod_kbm::apply_markc_mouse_fix(apply, 100),
        "timer_res_05ms_service" => {
            mod_timer::set_timer_resolution_05ms_service(apply).map(|(e, _)| e)
        }
        "cpu_ecore_background_offload" => {
            mod_cpu::move_background_processes_to_ecores(apply).map(|count| {
                vec![BackupEntry {
                    entry_kind: "command".into(),
                    key_path: "SetProcessAffinityMask".into(),
                    value_name: "BackgroundECoreMask".into(),
                    value_type: "AFFINITY".into(),
                    previous_value: Some("0xFFFF".into()),
                    applied_value: if apply {
                        format!("0x{:04X} ({})", crate::hardware::cpu_masks().1, count)
                    } else {
                        "0xFFFF".into()
                    },
                    restore_command: None,
                }]
            })
        }
        "fps_clean_shader_temp_caches" => {
            let count = if apply {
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
        }
        "fps_disable_fso_high_perf_gpu" => {
            mod_fps_boost::set_fso_and_gpu_high_performance(apply, None)
        }
        "fps_fortnite_ini_performance_preset" => {
            let msg = mod_fps_boost::apply_recommended_fortnite_ini_preset(apply)?;
            Ok(vec![BackupEntry {
                entry_kind: "command".into(),
                key_path: "GameUserSettings.ini".into(),
                value_name: "PerformancePreset".into(),
                value_type: "INI".into(),
                previous_value: Some("GameUserSettings.ini.bak".into()),
                applied_value: msg,
                restore_command: None,
            }])
        }
        "gpu_hags_enable" => mod_gpu::set_hags_enabled(apply),
        "gpu_disable_mpo" => mod_gpu::set_mpo_disabled(apply),
        "gpu_nvidia_low_latency_ultra" => mod_gpu::set_nvidia_low_latency_ultra(apply),
        "gpu_nvidia_prefer_max_perf" => mod_gpu::set_nvidia_prefer_max_perf(apply),
        "gpu_nvidia_shader_cache_unlimited" => mod_gpu::set_nvidia_shader_cache_unlimited(apply),
        "gpu_amd_antilag_tuning" => mod_gpu::set_amd_antilag_tuning(apply),
        "ping_disable_nagle" => mod_ping::set_nagle_disabled(apply),
        "ping_network_throttling_mmcss" => mod_ping::set_network_throttling_and_mmcss(apply),
        _ => Err(ApexError::Validation(format!(
            "Handler nativo non registrato: {}",
            id
        ))),
    }
}

/// Prepared execution plan for a single tweak in a batch run.
#[derive(Debug, Clone)]
struct PreparedTweak {
    order_idx: usize,
    id: String,
    title: String,
    requires_reboot: bool,
    target_value: String,
    default_value: String,
    restore_command: String,
    is_special_native: bool,
    decomposed: DecomposedCommand,
}

/// Splits pure-registry tweaks into:
/// - `parallel_safe`: tweaks whose registry keys/values are NOT shared with any other tweak in the batch
/// - `sequential_ordered`: tweaks that share at least one `(key_path, value_name)` and must run in order
pub fn partition_registry_conflicts<'a>(
    items: &'a [PreparedTweak],
) -> (Vec<&'a PreparedTweak>, Vec<&'a PreparedTweak>) {
    let mut key_counts: HashMap<(String, String), usize> = HashMap::new();
    for item in items {
        let mut seen_in_item = HashSet::new();
        for op in &item.decomposed.reg_ops {
            let ck = op.conflict_key();
            if seen_in_item.insert(ck.clone()) {
                *key_counts.entry(ck).or_insert(0) += 1;
            }
        }
    }

    let mut parallel_safe = Vec::new();
    let mut sequential_ordered = Vec::new();
    for item in items {
        let has_conflict = item
            .decomposed
            .reg_ops
            .iter()
            .any(|op| key_counts.get(&op.conflict_key()).copied().unwrap_or(0) > 1);
        if has_conflict {
            sequential_ordered.push(item);
        } else {
            parallel_safe.push(item);
        }
    }
    (parallel_safe, sequential_ordered)
}

fn emit_progress(app: &AppHandle, evt: &BatchProgressEvent) {
    let _ = app.emit(ONECLICK_PROGRESS_EVENT, evt);
}

fn record_reg_ops(ops: &[RegOp]) -> Result<(), String> {
    for op in ops {
        apply_reg_op_verified(op).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// High-speed One Click batch engine:
/// 1. Reads all target registry keys in parallel via `winreg` and writes ONE single JSON backup snapshot.
/// 2. Optionally creates ONE Windows System Restore Point (only if `create_restore_point == true`).
/// 3. Runs independent static registry tweaks in parallel via `rayon` (zero PowerShell, zero `reg.exe`).
/// 4. Runs conflicting registry tweaks sequentially in deterministic order via `winreg`.
/// 5. Runs special native Win32/registry tweaks directly in Rust.
/// 6. Runs ALL external commands (powercfg, services, tasks, netsh, bcdedit, fsutil, WMI) inside
///    ONE single hidden `powershell.exe -File` process with `CREATE_NO_WINDOW (0x08000000)`.
/// 7. Emits real-time `oneclick-progress` events so the UI progress bar & per-tweak log update live.
pub fn execute_batch_tweaks(
    app: &AppHandle,
    app_data_dir: &Path,
    tweak_ids: &[String],
    label: String,
    apply: bool,
    create_restore_point: bool,
    user_plan: &str,
) -> ApexResult<BatchTweakResult> {
    let run_start = Instant::now();
    let total = tweak_ids.len();
    let catalog: HashMap<String, TweakDetail> = build_detailed_tweak_catalog()
        .into_iter()
        .map(|d| (d.item.id.clone(), d))
        .collect();

    let progress_counter = Arc::new(AtomicUsize::new(0));
    let applied_ids = Arc::new(Mutex::new(Vec::<String>::with_capacity(total)));
    let failed_list = Arc::new(Mutex::new(Vec::<BatchTweakFailure>::new()));
    let mut prepared = Vec::<PreparedTweak>::with_capacity(total);
    let mut admin_needed = false;

    for (idx, id) in tweak_ids.iter().enumerate() {
        if let Some(message) = apply.then(|| crate::hardware::blocked_reason(id)).flatten() {
            progress_counter.fetch_add(1, Ordering::SeqCst);
            failed_list.lock().push(BatchTweakFailure {
                tweak_id: id.clone(),
                title: id.clone(),
                message: message.into(),
            });
            continue;
        }
        let Some(detail) = catalog.get(id) else {
            let cur = progress_counter.fetch_add(1, Ordering::SeqCst) + 1;
            let msg = format!("Tweak sconosciuto nel catalogo: {}", id);
            failed_list.lock().push(BatchTweakFailure {
                tweak_id: id.clone(),
                title: id.clone(),
                message: msg.clone(),
            });
            emit_progress(
                app,
                &BatchProgressEvent {
                    tweak_id: id.clone(),
                    title: id.clone(),
                    current: cur,
                    total,
                    status: "error".into(),
                    message: msg,
                    requires_reboot: false,
                    duration_ms: 0,
                },
            );
            continue;
        };

        if !detail.item.anti_cheat_safe {
            let cur = progress_counter.fetch_add(1, Ordering::SeqCst) + 1;
            let msg = "Operazione bloccata dalla policy Anti-Cheat.".to_string();
            failed_list.lock().push(BatchTweakFailure {
                tweak_id: id.clone(),
                title: detail.item.title.clone(),
                message: msg.clone(),
            });
            emit_progress(
                app,
                &BatchProgressEvent {
                    tweak_id: id.clone(),
                    title: detail.item.title.clone(),
                    current: cur,
                    total,
                    status: "error".into(),
                    message: msg,
                    requires_reboot: detail.item.requires_reboot,
                    duration_ms: 0,
                },
            );
            continue;
        }

        if apply {
            let required_tier = classify_tweak_tier(&detail.item.id, &detail.item.risk_level);
            if plan_rank(user_plan) < plan_rank(required_tier) {
                let cur = progress_counter.fetch_add(1, Ordering::SeqCst) + 1;
                let msg = format!(
                    "Richiede piano {} (piano attuale: {}).",
                    required_tier.to_uppercase(),
                    user_plan.to_uppercase()
                );
                failed_list.lock().push(BatchTweakFailure {
                    tweak_id: id.clone(),
                    title: detail.item.title.clone(),
                    message: msg.clone(),
                });
                emit_progress(
                    app,
                    &BatchProgressEvent {
                        tweak_id: id.clone(),
                        title: detail.item.title.clone(),
                        current: cur,
                        total,
                        status: "skipped".into(),
                        message: msg,
                        requires_reboot: detail.item.requires_reboot,
                        duration_ms: 0,
                    },
                );
                continue;
            }
        }

        if detail.item.requires_admin {
            admin_needed = true;
        }

        let cmd_str = if apply {
            &detail.item.registry_or_command
        } else {
            &detail.restore_command
        };

        let is_special = is_special_native_tweak(id);
        let decomposed = if is_special {
            DecomposedCommand::default()
        } else {
            decompose_tweak_command(cmd_str)
        };

        prepared.push(PreparedTweak {
            order_idx: idx,
            id: detail.item.id.clone(),
            title: detail.item.title.clone(),
            requires_reboot: detail.item.requires_reboot,
            target_value: detail.item.target_value.clone(),
            default_value: detail.item.default_value.clone(),
            restore_command: detail.restore_command.clone(),
            is_special_native: is_special,
            decomposed,
        });
    }

    if admin_needed && cfg!(windows) && !is_process_elevated() {
        return Err(ApexError::ElevationRequired(
            "Avvia l'app come Amministratore per applicare i tweak selezionati.".into(),
        ));
    }

    // 1. Optional single System Restore Point (ONLY if explicitly requested)
    let restore_point = if apply && create_restore_point {
        emit_progress(
            app,
            &BatchProgressEvent {
                tweak_id: "__restore_point__".into(),
                title: "Punto di Ripristino Windows".into(),
                current: progress_counter.load(Ordering::SeqCst),
                total,
                status: "info".into(),
                message: "Creazione punto di ripristino Windows in corso...".into(),
                requires_reboot: false,
                duration_ms: 0,
            },
        );
        match backup::create_windows_restore_point(&format!("ApexPulse Pre-Apply: {}", label)) {
            Ok(rp) => Some(rp),
            Err(e) => {
                emit_progress(
                    app,
                    &BatchProgressEvent {
                        tweak_id: "__restore_point__".into(),
                        title: "Punto di Ripristino Windows".into(),
                        current: progress_counter.load(Ordering::SeqCst),
                        total,
                        status: "skipped".into(),
                        message: format!("Avviso: {} — procedo con il backup JSON.", e),
                        requires_reboot: false,
                        duration_ms: 0,
                    },
                );
                None
            }
        }
    } else {
        None
    };

    // 2. ONE single batch JSON backup snapshot BEFORE mutating any registry key (parallel winreg reads!)
    let backup_entries: Vec<BackupEntry> = if apply {
        prepared
            .par_iter()
            .flat_map(|item| {
                if !item.decomposed.reg_ops.is_empty() {
                    item.decomposed
                        .reg_ops
                        .iter()
                        .map(|op| snapshot_reg_op(op, Some(item.restore_command.clone())))
                        .collect::<Vec<_>>()
                } else {
                    vec![BackupEntry {
                        entry_kind: if item.is_special_native {
                            "registry".into()
                        } else {
                            "command".into()
                        },
                        key_path: item.id.clone(),
                        value_name: item.id.clone(),
                        value_type: if item.is_special_native {
                            "NATIVE".into()
                        } else {
                            "COMMAND".into()
                        },
                        previous_value: Some(item.default_value.clone()),
                        applied_value: item.target_value.clone(),
                        restore_command: Some(item.restore_command.clone()),
                    }]
                }
            })
            .collect()
    } else {
        Vec::new()
    };

    let (snapshot_id, snapshot_hash) = if apply {
        let os_build = sysinfo::System::os_version().unwrap_or_else(|| "Windows 11".into());
        let snap_result = backup::create_snapshot(
            app_data_dir,
            label,
            None,
            os_build,
            restore_point,
            backup_entries.clone(),
            prepared.iter().map(|p| p.id.clone()).collect(),
        );
        match &snap_result {
            Ok(s) => {
                emit_progress(
                    app,
                    &BatchProgressEvent {
                        tweak_id: "__backup__".into(),
                        title: "Backup JSON unico".into(),
                        current: progress_counter.load(Ordering::SeqCst),
                        total,
                        status: "info".into(),
                        message: format!(
                            "Snapshot {} salvato in un colpo solo ({} chiavi/comandi, SHA-256 {}...).",
                            s.id,
                            s.entries.len(),
                            &s.sha256_hash[..12.min(s.sha256_hash.len())]
                        ),
                        requires_reboot: false,
                        duration_ms: run_start.elapsed().as_millis() as u64,
                    },
                );
                (Some(s.id.clone()), Some(s.sha256_hash.clone()))
            }
            Err(e) => {
                emit_progress(
                    app,
                    &BatchProgressEvent {
                        tweak_id: "__backup__".into(),
                        title: "Backup JSON unico".into(),
                        current: progress_counter.load(Ordering::SeqCst),
                        total,
                        status: "skipped".into(),
                        message: format!("Avviso backup JSON: {} — procedo comunque.", e),
                        requires_reboot: false,
                        duration_ms: run_start.elapsed().as_millis() as u64,
                    },
                );
                (None, None)
            }
        }
    } else {
        (None, None)
    };

    // 3. Partition into: info-only, special native, pure registry, mixed (reg + external), pure external
    let mut info_items = Vec::<&PreparedTweak>::new();
    let mut special_items = Vec::<&PreparedTweak>::new();
    let mut pure_reg_items = Vec::<PreparedTweak>::new();
    let mut external_items = Vec::<&PreparedTweak>::new();
    let mut reg_error_by_id = HashMap::<String, String>::new();

    for item in &prepared {
        if item.is_special_native {
            special_items.push(item);
        } else if item.decomposed.info_only {
            info_items.push(item);
        } else if item.decomposed.external_stmts.is_empty() && !item.decomposed.reg_ops.is_empty() {
            pure_reg_items.push(item.clone());
        } else {
            external_items.push(item);
        }
    }

    // 3a. Info-only hint tweaks (instant OK, zero processes)
    for item in info_items {
        let cur = progress_counter.fetch_add(1, Ordering::SeqCst) + 1;
        applied_ids.lock().push(item.id.clone());
        emit_progress(
            app,
            &BatchProgressEvent {
                tweak_id: item.id.clone(),
                title: item.title.clone(),
                current: cur,
                total,
                status: "ok".into(),
                message: format!(
                    "Registrato ({} → {})",
                    if apply {
                        &item.default_value
                    } else {
                        &item.target_value
                    },
                    if apply {
                        &item.target_value
                    } else {
                        &item.default_value
                    }
                ),
                requires_reboot: item.requires_reboot,
                duration_ms: 0,
            },
        );
    }

    // 3b. Pure registry tweaks via winreg: independent in parallel (rayon), conflicting in order!
    let (parallel_reg, sequential_reg) = partition_registry_conflicts(&pure_reg_items);
    let used_parallel_registry = parallel_reg.len();

    parallel_reg.par_iter().for_each(|item| {
        let t0 = Instant::now();
        let res = if !apply {
            let slots: Vec<(String, String)> = item
                .decomposed
                .reg_ops
                .iter()
                .filter_map(|op| match op {
                    RegOp::Set { key_path, value_name, .. }
                    | RegOp::DeleteValue { key_path, value_name } => {
                        Some((key_path.clone(), value_name.clone()))
                    }
                    RegOp::DeleteKey { .. } => None,
                })
                .collect();
            let saved = backup::find_latest_apply_entries_for_tweak(app_data_dir, &item.id, &slots);
            if !saved.is_empty() {
                match backup::restore_snapshot_entries(&saved) {
                    Ok(rep) if rep.failed.is_empty() => Ok(()),
                    Ok(rep) => Err(rep.failed.join("; ")),
                    Err(e) => Err(e.to_string()),
                }
            } else {
                record_reg_ops(&item.decomposed.reg_ops)
            }
        } else {
            record_reg_ops(&item.decomposed.reg_ops)
        };
        let dur = t0.elapsed().as_millis() as u64;
        let cur = progress_counter.fetch_add(1, Ordering::SeqCst) + 1;
        match res {
            Ok(()) => {
                applied_ids.lock().push(item.id.clone());
                emit_progress(
                    app,
                    &BatchProgressEvent {
                        tweak_id: item.id.clone(),
                        title: item.title.clone(),
                        current: cur,
                        total,
                        status: "ok".into(),
                        message: format!(
                            "Registro nativo winreg ({} → {}) [{}ms]",
                            if apply {
                                &item.default_value
                            } else {
                                &item.target_value
                            },
                            if apply {
                                &item.target_value
                            } else {
                                &item.default_value
                            },
                            dur
                        ),
                        requires_reboot: item.requires_reboot,
                        duration_ms: dur,
                    },
                );
            }
            Err(err) => {
                failed_list.lock().push(BatchTweakFailure {
                    tweak_id: item.id.clone(),
                    title: item.title.clone(),
                    message: err.clone(),
                });
                emit_progress(
                    app,
                    &BatchProgressEvent {
                        tweak_id: item.id.clone(),
                        title: item.title.clone(),
                        current: cur,
                        total,
                        status: "error".into(),
                        message: format!("Errore winreg: {}", err),
                        requires_reboot: item.requires_reboot,
                        duration_ms: dur,
                    },
                );
            }
        }
    });

    for item in sequential_reg {
        let t0 = Instant::now();
        let res = if !apply {
            let slots: Vec<(String, String)> = item
                .decomposed
                .reg_ops
                .iter()
                .filter_map(|op| match op {
                    RegOp::Set { key_path, value_name, .. }
                    | RegOp::DeleteValue { key_path, value_name } => {
                        Some((key_path.clone(), value_name.clone()))
                    }
                    RegOp::DeleteKey { .. } => None,
                })
                .collect();
            let saved = backup::find_latest_apply_entries_for_tweak(app_data_dir, &item.id, &slots);
            if !saved.is_empty() {
                match backup::restore_snapshot_entries(&saved) {
                    Ok(rep) if rep.failed.is_empty() => Ok(()),
                    Ok(rep) => Err(rep.failed.join("; ")),
                    Err(e) => Err(e.to_string()),
                }
            } else {
                record_reg_ops(&item.decomposed.reg_ops)
            }
        } else {
            record_reg_ops(&item.decomposed.reg_ops)
        };
        let dur = t0.elapsed().as_millis() as u64;
        let cur = progress_counter.fetch_add(1, Ordering::SeqCst) + 1;
        match res {
            Ok(()) => {
                applied_ids.lock().push(item.id.clone());
                emit_progress(
                    app,
                    &BatchProgressEvent {
                        tweak_id: item.id.clone(),
                        title: item.title.clone(),
                        current: cur,
                        total,
                        status: "ok".into(),
                        message: format!(
                            "Registro nativo ordinato ({} → {}) [{}ms]",
                            if apply {
                                &item.default_value
                            } else {
                                &item.target_value
                            },
                            if apply {
                                &item.target_value
                            } else {
                                &item.default_value
                            },
                            dur
                        ),
                        requires_reboot: item.requires_reboot,
                        duration_ms: dur,
                    },
                );
            }
            Err(err) => {
                failed_list.lock().push(BatchTweakFailure {
                    tweak_id: item.id.clone(),
                    title: item.title.clone(),
                    message: err.clone(),
                });
                emit_progress(
                    app,
                    &BatchProgressEvent {
                        tweak_id: item.id.clone(),
                        title: item.title.clone(),
                        current: cur,
                        total,
                        status: "error".into(),
                        message: format!("Errore winreg: {}", err),
                        requires_reboot: item.requires_reboot,
                        duration_ms: dur,
                    },
                );
            }
        }
    }

    // 3c. Mixed tweaks: apply their static registry parts natively via winreg first
    for item in &external_items {
        if !item.decomposed.reg_ops.is_empty() {
            if let Err(err) = record_reg_ops(&item.decomposed.reg_ops) {
                reg_error_by_id.insert(item.id.clone(), err);
            }
        }
    }

    // 3d. Special native Rust module tweaks (direct Win32 / winreg / INI / cache cleanup)
    for item in special_items {
        let t0 = Instant::now();
        let res = run_special_native_tweak(&item.id, apply);
        let dur = t0.elapsed().as_millis() as u64;
        let cur = progress_counter.fetch_add(1, Ordering::SeqCst) + 1;
        match res {
            Ok(_) => {
                applied_ids.lock().push(item.id.clone());
                emit_progress(
                    app,
                    &BatchProgressEvent {
                        tweak_id: item.id.clone(),
                        title: item.title.clone(),
                        current: cur,
                        total,
                        status: "ok".into(),
                        message: format!(
                            "Applicato modulo nativo Rust ({} → {}) [{}ms]",
                            if apply {
                                &item.default_value
                            } else {
                                &item.target_value
                            },
                            if apply {
                                &item.target_value
                            } else {
                                &item.default_value
                            },
                            dur
                        ),
                        requires_reboot: item.requires_reboot,
                        duration_ms: dur,
                    },
                );
            }
            Err(err) => {
                let msg = err.to_string();
                failed_list.lock().push(BatchTweakFailure {
                    tweak_id: item.id.clone(),
                    title: item.title.clone(),
                    message: msg.clone(),
                });
                emit_progress(
                    app,
                    &BatchProgressEvent {
                        tweak_id: item.id.clone(),
                        title: item.title.clone(),
                        current: cur,
                        total,
                        status: "error".into(),
                        message: msg,
                        requires_reboot: item.requires_reboot,
                        duration_ms: dur,
                    },
                );
            }
        }
    }

    // 4. ALL external commands (powercfg, services, tasks, netsh, bcdedit, fsutil, WMI)
    //    grouped in dependency order into ONE single hidden PowerShell script!
    let mut ps_steps = Vec::<BatchedPsStep>::new();
    let mut item_by_id = HashMap::<String, &PreparedTweak>::new();
    let mut any_powercfg = false;

    for item in &external_items {
        if item.decomposed.has_powercfg {
            any_powercfg = true;
        }
        item_by_id.insert(item.id.clone(), *item);
        if item.decomposed.external_stmts.is_empty() {
            // Pure powercfg -setactive SCHEME_CURRENT was deduplicated into the final flush
            let cur = progress_counter.fetch_add(1, Ordering::SeqCst) + 1;
            if let Some(reg_err) = reg_error_by_id.get(&item.id) {
                failed_list.lock().push(BatchTweakFailure {
                    tweak_id: item.id.clone(),
                    title: item.title.clone(),
                    message: reg_err.clone(),
                });
                emit_progress(
                    app,
                    &BatchProgressEvent {
                        tweak_id: item.id.clone(),
                        title: item.title.clone(),
                        current: cur,
                        total,
                        status: "error".into(),
                        message: reg_err.clone(),
                        requires_reboot: item.requires_reboot,
                        duration_ms: 0,
                    },
                );
            } else {
                applied_ids.lock().push(item.id.clone());
                emit_progress(
                    app,
                    &BatchProgressEvent {
                        tweak_id: item.id.clone(),
                        title: item.title.clone(),
                        current: cur,
                        total,
                        status: "ok".into(),
                        message: "Applicato (winreg + powercfg batch)".into(),
                        requires_reboot: item.requires_reboot,
                        duration_ms: 0,
                    },
                );
            }
            continue;
        }

        let body = item.decomposed.external_stmts.join(";\r\n  ");
        ps_steps.push(BatchedPsStep {
            id: item.id.clone(),
            script_body: body,
        });
    }

    ps_steps.sort_by_key(|step| {
        let ord = item_by_id.get(&step.id).map(|i| i.order_idx).unwrap_or(0);
        (external_phase_priority(&step.id, &step.script_body), ord)
    });

    let used_single_script = ps_steps.len();
    if !ps_steps.is_empty() {
        let ps_start = Instant::now();
        let mut seen_outcomes = HashSet::<String>::new();
        let batch_exec_res = run_batched_powershell_steps(&ps_steps, any_powercfg, |outcome| {
            let cur = progress_counter.fetch_add(1, Ordering::SeqCst) + 1;
            let dur = ps_start.elapsed().as_millis() as u64;
            match outcome {
                BatchedStepOutcome::Ok(id) => {
                    seen_outcomes.insert(id.clone());
                    let meta = item_by_id.get(&id).copied();
                    let title = meta.map(|m| m.title.clone()).unwrap_or_else(|| id.clone());
                    let reboot = meta.map(|m| m.requires_reboot).unwrap_or(false);
                    if let Some(reg_err) = reg_error_by_id.get(&id) {
                        failed_list.lock().push(BatchTweakFailure {
                            tweak_id: id.clone(),
                            title: title.clone(),
                            message: reg_err.clone(),
                        });
                        emit_progress(
                            app,
                            &BatchProgressEvent {
                                tweak_id: id,
                                title,
                                current: cur,
                                total,
                                status: "error".into(),
                                message: format!("Parte registro fallita: {}", reg_err),
                                requires_reboot: reboot,
                                duration_ms: dur,
                            },
                        );
                    } else if cfg!(windows)
                        && apply
                        && id == "cpu_apexpulse_ultimate_plan"
                        && !mod_cpu::verify_active_power_scheme_name_contains(&[
                            "apexpulse",
                            "ultimate",
                            "cash cup",
                            "zero delay",
                        ])
                    {
                        let msg = "Verifica powercfg /getactivescheme fallita: il piano ApexPulse non risulta attivo.".to_string();
                        failed_list.lock().push(BatchTweakFailure {
                            tweak_id: id.clone(),
                            title: title.clone(),
                            message: msg.clone(),
                        });
                        emit_progress(
                            app,
                            &BatchProgressEvent {
                                tweak_id: id,
                                title,
                                current: cur,
                                total,
                                status: "error".into(),
                                message: msg,
                                requires_reboot: reboot,
                                duration_ms: dur,
                            },
                        );
                    } else {
                        applied_ids.lock().push(id.clone());
                        emit_progress(
                            app,
                            &BatchProgressEvent {
                                tweak_id: id,
                                title,
                                current: cur,
                                total,
                                status: "ok".into(),
                                message: "Applicato via script batch nascosto".into(),
                                requires_reboot: reboot,
                                duration_ms: dur,
                            },
                        );
                    }
                }
                BatchedStepOutcome::Err(id, msg) => {
                    seen_outcomes.insert(id.clone());
                    let meta = item_by_id.get(&id).copied();
                    let title = meta.map(|m| m.title.clone()).unwrap_or_else(|| id.clone());
                    let reboot = meta.map(|m| m.requires_reboot).unwrap_or(false);
                    failed_list.lock().push(BatchTweakFailure {
                        tweak_id: id.clone(),
                        title: title.clone(),
                        message: msg.clone(),
                    });
                    emit_progress(
                        app,
                        &BatchProgressEvent {
                            tweak_id: id,
                            title,
                            current: cur,
                            total,
                            status: "error".into(),
                            message: msg,
                            requires_reboot: reboot,
                            duration_ms: dur,
                        },
                    );
                }
            }
        });
        if let Err(err) = batch_exec_res {
            let err_str = err.to_string();
            for step in &ps_steps {
                if !seen_outcomes.contains(&step.id) {
                    let cur = progress_counter.fetch_add(1, Ordering::SeqCst) + 1;
                    let meta = item_by_id.get(&step.id).copied();
                    let title = meta.map(|m| m.title.clone()).unwrap_or_else(|| step.id.clone());
                    let reboot = meta.map(|m| m.requires_reboot).unwrap_or(false);
                    failed_list.lock().push(BatchTweakFailure {
                        tweak_id: step.id.clone(),
                        title: title.clone(),
                        message: err_str.clone(),
                    });
                    emit_progress(
                        app,
                        &BatchProgressEvent {
                            tweak_id: step.id.clone(),
                            title,
                            current: cur,
                            total,
                            status: "error".into(),
                            message: err_str.clone(),
                            requires_reboot: reboot,
                            duration_ms: ps_start.elapsed().as_millis() as u64,
                        },
                    );
                }
            }
        }
    }

    let final_applied = applied_ids.lock().clone();
    let final_failed = failed_list.lock().clone();
    let total_ms = run_start.elapsed().as_millis() as u64;

    crate::persistence::record_batch_tweak_states(&final_applied, apply, &backup_entries);

    Ok(BatchTweakResult {
        total,
        applied_count: final_applied.len(),
        error_count: final_failed.len(),
        applied_ids: final_applied,
        failed: final_failed,
        snapshot_id,
        snapshot_hash,
        duration_ms: total_ms,
        used_parallel_registry,
        used_single_script,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn external_phase_ordering_puts_power_plan_before_powercfg_and_bcdedit() {
        assert!(
            external_phase_priority("cpu_apexpulse_ultimate_plan", "powercfg -duplicatescheme")
                < external_phase_priority("cpu_epp_zero", "powercfg -setacvalueindex SCHEME_CURRENT")
        );
        assert!(
            external_phase_priority("cpu_epp_zero", "powercfg -setacvalueindex")
                < external_phase_priority("proc_wsearch", "Stop-Service WSearch")
        );
        assert!(
            external_phase_priority("proc_wsearch", "Stop-Service WSearch")
                < external_phase_priority("ping_tcp", "netsh int tcp set global")
        );
        assert!(
            external_phase_priority("ping_tcp", "netsh int tcp set global")
                < external_phase_priority("timer_tick", "bcdedit /set disabledynamictick yes")
        );
    }

    #[test]
    fn conflict_partitioning_separates_independent_and_overlapping_registry_keys() {
        let make = |idx: usize, id: &str, cmd: &str| PreparedTweak {
            order_idx: idx,
            id: id.into(),
            title: id.into(),
            requires_reboot: false,
            target_value: "1".into(),
            default_value: "0".into(),
            restore_command: "".into(),
            is_special_native: false,
            decomposed: decompose_tweak_command(cmd),
        };
        let items = vec![
            make(0, "a", r#"reg add "HKLM\SYSTEM\A" /v Val1 /t REG_DWORD /d 1 /f"#),
            make(1, "b", r#"reg add "HKLM\SYSTEM\Shared" /v Q /t REG_DWORD /d 16 /f"#),
            make(2, "c", r#"reg add "HKLM\SYSTEM\Shared" /v Q /t REG_DWORD /d 8 /f"#),
            make(3, "d", r#"reg add "HKCU\Control Panel\D" /v X /t REG_SZ /d 0 /f"#),
        ];
        let (par, seq) = partition_registry_conflicts(&items);
        let par_ids: Vec<&str> = par.iter().map(|i| i.id.as_str()).collect();
        let seq_ids: Vec<&str> = seq.iter().map(|i| i.id.as_str()).collect();
        assert_eq!(par_ids, vec!["a", "d"]);
        assert_eq!(seq_ids, vec!["b", "c"]);
    }
}
