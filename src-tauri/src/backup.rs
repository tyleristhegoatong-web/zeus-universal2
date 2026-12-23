use crate::error::{ApexError, ApexResult};
use crate::models::{BackupEntry, BackupSnapshot, RestorePointResult, RestoreReport};
use chrono::Utc;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};

pub fn backup_directory(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("backups")
}

pub fn compute_snapshot_hash(entries: &[BackupEntry], applied_ids: &[String]) -> String {
    let mut hasher = Sha256::new();
    let payload = serde_json::json!({
        "entries": entries,
        "applied_tweak_ids": applied_ids
    })
    .to_string();
    hasher.update(payload.as_bytes());
    hex::encode(hasher.finalize())
}

/// Creates a real Windows System Restore Point via PowerShell `Checkpoint-Computer` before applying tweaks.
/// Never swallows errors silently: returns exact Windows output (including the 24h frequency throttle error if active).
pub fn create_windows_restore_point(description: &str) -> ApexResult<RestorePointResult> {
    let safe_desc = description.replace('\'', "''");
    #[cfg(windows)]
    {
        let script = format!(
            "$ErrorActionPreference = 'Stop'; \
             try {{ Enable-ComputerRestore -Drive ($env:SystemDrive + '\\') -ErrorAction Stop }} catch {{}}; \
             Checkpoint-Computer -Description '{}' -RestorePointType 'MODIFY_SETTINGS' -ErrorAction Stop; \
             Write-Output 'RESTORE_POINT_OK'",
            safe_desc
        );
        crate::win_exec::run_hidden_powershell_command(&script, "Checkpoint-Computer").map_err(|e| {
            ApexError::Win32 {
                context: "Checkpoint-Computer".into(),
                message: format!(
                    "Impossibile creare il punto di ripristino Windows (verifica Protezione Sistema / limite 24h): {}",
                    e
                ),
            }
        })?;
        Ok(RestorePointResult {
            created: true,
            description: description.into(),
            message: "Punto di ripristino Windows creato correttamente.".into(),
        })
    }
    #[cfg(not(windows))]
    {
        let _ = safe_desc;
        Err(ApexError::Win32 {
            context: "Checkpoint-Computer".into(),
            message: "I punti di ripristino Windows sono disponibili solo su Windows 11.".into(),
        })
    }
}

pub fn create_snapshot(
    app_data_dir: &Path,
    label: String,
    profile_id: Option<String>,
    os_build: String,
    restore_point: Option<RestorePointResult>,
    entries: Vec<BackupEntry>,
    applied_tweak_ids: Vec<String>,
) -> ApexResult<BackupSnapshot> {
    let dir = backup_directory(app_data_dir);
    std::fs::create_dir_all(&dir)?;

    let created_at = Utc::now().to_rfc3339();
    let hash = compute_snapshot_hash(&entries, &applied_tweak_ids);
    let id = format!("snap_{}_{}", Utc::now().format("%Y%m%d_%H%M%S"), &hash[..8]);

    let snapshot = BackupSnapshot {
        id: id.clone(),
        label,
        profile_id,
        created_at,
        sha256_hash: hash,
        os_build,
        restore_point,
        entries,
        applied_tweak_ids,
    };

    let target = dir.join(format!("{}.json", id));
    let json = serde_json::to_string_pretty(&snapshot)?;
    std::fs::write(target, json)?;
    Ok(snapshot)
}

pub fn list_snapshots(app_data_dir: &Path) -> ApexResult<Vec<BackupSnapshot>> {
    let dir = backup_directory(app_data_dir);
    if !dir.exists() {
        return Ok(Vec::new());
    }
    let mut results = Vec::new();
    for entry in std::fs::read_dir(&dir)? {
        let path = entry?.path();
        if path.extension().and_then(|e| e.to_str()) == Some("json") {
            let content = std::fs::read_to_string(&path)?;
            if let Ok(snap) = serde_json::from_str::<BackupSnapshot>(&content) {
                results.push(snap);
            }
        }
    }
    results.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(results)
}

pub fn load_snapshot(app_data_dir: &Path, snapshot_id: &str) -> ApexResult<BackupSnapshot> {
    if !snapshot_id
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
    {
        return Err(ApexError::Validation(
            "ID snapshot contiene caratteri non validi.".into(),
        ));
    }
    let target = backup_directory(app_data_dir).join(format!("{}.json", snapshot_id));
    if !target.exists() {
        return Err(ApexError::NotFound(snapshot_id.into()));
    }
    let raw = std::fs::read_to_string(target)?;
    Ok(serde_json::from_str(&raw)?)
}

/// Finds the most recent saved `BackupEntry` items from an apply snapshot matching `tweak_id`
/// and any known `(key_path, value_name)` registry slots so "Ripristina" restores the user's
/// actual pre-tweak registry values (including deleting values that didn't exist before).
pub fn find_latest_apply_entries_for_tweak(
    app_data_dir: &Path,
    tweak_id: &str,
    slots: &[(String, String)],
) -> Vec<BackupEntry> {
    let Ok(snaps) = list_snapshots(app_data_dir) else {
        return Vec::new();
    };
    for snap in snaps {
        if !snap.applied_tweak_ids.iter().any(|id| id == tweak_id) {
            continue;
        }
        if snap.entries.is_empty() {
            continue;
        }
        if snap.applied_tweak_ids.len() == 1 && snap.applied_tweak_ids[0] == tweak_id {
            let reg_entries: Vec<BackupEntry> = snap
                .entries
                .into_iter()
                .filter(|e| {
                    e.entry_kind == "registry"
                        && (e.key_path.starts_with("HKLM\\")
                            || e.key_path.starts_with("HKCU\\")
                            || e.key_path.starts_with("HKU\\")
                            || e.key_path.starts_with("HKCR\\"))
                })
                .collect();
            if !reg_entries.is_empty() {
                return reg_entries;
            }
        } else if !slots.is_empty() {
            let mut matched = Vec::new();
            for entry in snap.entries {
                if entry.entry_kind != "registry" {
                    continue;
                }
                let k_low = entry.key_path.to_ascii_lowercase();
                let v_low = entry.value_name.to_ascii_lowercase();
                if slots
                    .iter()
                    .any(|(kp, vn)| kp.eq_ignore_ascii_case(&k_low) && vn.eq_ignore_ascii_case(&v_low))
                {
                    matched.push(entry);
                }
            }
            if !matched.is_empty() {
                return matched;
            }
        }
    }
    Vec::new()
}

/// Restores both exact registry values (HKLM/HKCU REG_DWORD/REG_SZ/REG_EXPAND_SZ/REG_QWORD)
/// and CLI-based tweaks (`restore_command` executed via PowerShell).
/// Reports honest per-entry failures instead of silently swallowing errors.
pub fn restore_snapshot_entries(entries: &[BackupEntry]) -> ApexResult<RestoreReport> {
    #[cfg(windows)]
    {
        use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
        use winreg::RegKey;

        let mut restored_count = 0usize;
        let mut skipped_count = 0usize;
        let mut failed = Vec::new();
        let mut ps_steps = Vec::new();
        let mut ps_names = std::collections::HashMap::<String, String>::new();

        for (idx, entry) in entries.iter().enumerate() {
            // Command-based tweaks (powercfg, netsh, sc, fsutil, PowerShell) -> batch into ONE single script
            if entry.entry_kind == "command" {
                if let Some(cmd) = &entry.restore_command {
                    let step_id = format!("restore_{}_{}", idx, entry.value_name);
                    ps_names.insert(step_id.clone(), entry.value_name.clone());
                    ps_steps.push(crate::win_exec::BatchedPsStep {
                        id: step_id,
                        script_body: cmd.clone(),
                    });
                } else {
                    skipped_count += 1;
                    failed.push(format!("{}: restore_command mancante", entry.value_name));
                }
                continue;
            }

            // Exact registry entries -> restore directly via winreg (no PowerShell / reg.exe)
            let (root, subpath) = if let Some(rest) = entry.key_path.strip_prefix("HKLM\\") {
                (RegKey::predef(HKEY_LOCAL_MACHINE), rest)
            } else if let Some(rest) = entry.key_path.strip_prefix("HKCU\\") {
                (RegKey::predef(HKEY_CURRENT_USER), rest)
            } else if let Some(rest) = entry.key_path.strip_prefix("HKU\\") {
                (RegKey::predef(winreg::enums::HKEY_USERS), rest)
            } else if let Some(rest) = entry.key_path.strip_prefix("HKCR\\") {
                (RegKey::predef(winreg::enums::HKEY_CLASSES_ROOT), rest)
            } else if let Some(cmd) = &entry.restore_command {
                let step_id = format!("restore_fb_{}_{}", idx, entry.value_name);
                ps_names.insert(step_id.clone(), entry.value_name.clone());
                ps_steps.push(crate::win_exec::BatchedPsStep {
                    id: step_id,
                    script_body: cmd.clone(),
                });
                continue;
            } else {
                skipped_count += 1;
                failed.push(format!("{}: percorso registro non valido ({})", entry.value_name, entry.key_path));
                continue;
            };

            let opened = root.create_subkey(subpath);
            let (key, _) = match opened {
                Ok(pair) => pair,
                Err(e) => {
                    failed.push(format!("{}\\{}: impossibile aprire chiave ({})", entry.key_path, entry.value_name, e));
                    continue;
                }
            };

            match &entry.previous_value {
                Some(prev) => {
                    let write_res = match entry.value_type.as_str() {
                        "REG_DWORD" => match crate::reg_native::parse_dword(prev) {
                            Ok(num) => key.set_value(&entry.value_name, &num),
                            Err(e) => {
                                failed.push(format!("{}: valore DWORD non valido '{}' ({})", entry.value_name, prev, e));
                                continue;
                            }
                        },
                        "REG_QWORD" => match crate::reg_native::parse_qword(prev) {
                            Ok(num) => key.set_value(&entry.value_name, &num),
                            Err(e) => {
                                failed.push(format!("{}: valore QWORD non valido '{}' ({})", entry.value_name, prev, e));
                                continue;
                            }
                        },
                        "REG_BINARY" => match crate::reg_native::parse_reg_binary(prev) {
                            Ok(bytes) => key.set_raw_value(
                                &entry.value_name,
                                &winreg::RegValue {
                                    bytes,
                                    vtype: winreg::enums::RegType::REG_BINARY,
                                },
                            ),
                            Err(e) => {
                                failed.push(format!("{}: valore REG_BINARY non valido ({})", entry.value_name, e));
                                continue;
                            }
                        },
                        _ => key.set_value(&entry.value_name, prev),
                    };
                    match write_res {
                        Ok(()) => restored_count += 1,
                        Err(e) => failed.push(format!("{}\\{}: errore scrittura ({})", entry.key_path, entry.value_name, e)),
                    }
                }
                None => match key.delete_value(&entry.value_name) {
                    Ok(()) => restored_count += 1,
                    Err(e) if e.kind() == std::io::ErrorKind::NotFound => restored_count += 1,
                    Err(e) => failed.push(format!("{}\\{}: errore eliminazione ({})", entry.key_path, entry.value_name, e)),
                },
            }
        }

        // Execute all command restores inside ONE single hidden PowerShell script
        if !ps_steps.is_empty() {
            if let Err(err) = crate::win_exec::run_batched_powershell_steps(&ps_steps, true, |outcome| {
                match outcome {
                    crate::win_exec::BatchedStepOutcome::Ok(_) => restored_count += 1,
                    crate::win_exec::BatchedStepOutcome::Err(id, msg) => {
                        let label = ps_names.get(&id).cloned().unwrap_or(id);
                        failed.push(format!("{}: comando fallito ({})", label, msg));
                    }
                }
            }) {
                failed.push(format!("Errore script batch ripristino: {}", err));
            }
        }

        Ok(RestoreReport {
            restored_count,
            skipped_count,
            failed,
        })
    }
    #[cfg(not(windows))]
    {
        let mut failed = Vec::new();
        for entry in entries {
            failed.push(format!(
                "{}: restore reale disponibile solo su Windows 11 (ambiente attuale non-Windows)",
                entry.value_name
            ));
        }
        Ok(RestoreReport {
            restored_count: 0,
            skipped_count: entries.len(),
            failed,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn snapshot_hash_is_deterministic_and_roundtrips() {
        let entries = vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: r"HKLM\SYSTEM\CurrentControlSet\Control\GraphicsDrivers".into(),
            value_name: "HwSchMode".into(),
            value_type: "REG_DWORD".into(),
            previous_value: Some("1".into()),
            applied_value: "2".into(),
            restore_command: Some(
                r#"reg add "HKLM\SYSTEM\CurrentControlSet\Control\GraphicsDrivers" /v HwSchMode /t REG_DWORD /d 1 /f"#.into(),
            ),
        }];
        let ids = vec!["gpu_hags_on".to_string()];
        let h1 = compute_snapshot_hash(&entries, &ids);
        let h2 = compute_snapshot_hash(&entries, &ids);
        assert_eq!(h1, h2);
        assert_eq!(h1.len(), 64);

        let tmp = std::env::temp_dir().join("apexpulse_backup_test");
        let _ = std::fs::remove_dir_all(&tmp);
        let snap = create_snapshot(
            &tmp,
            "Pre-CashCup".into(),
            Some("cash_cup".into()),
            "26100".into(),
            None,
            entries,
            ids,
        )
        .unwrap();
        let loaded = load_snapshot(&tmp, &snap.id).unwrap();
        assert_eq!(loaded.sha256_hash, snap.sha256_hash);
        let _ = std::fs::remove_dir_all(&tmp);
    }

    #[test]
    fn restore_point_fails_honestly_off_windows() {
        if !cfg!(windows) {
            assert!(create_windows_restore_point("Test").is_err());
        }
    }
}
