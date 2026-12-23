use crate::error::{ApexError, ApexResult};
use crate::models::BackupEntry;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::PathBuf;

/// Path to `%APPDATA%\ApexPulse` or fallback to `%LOCALAPPDATA%\ApexPulse` or temp dir.
pub fn apexpulse_appdata_dir() -> PathBuf {
    if let Ok(appdata) = std::env::var("APPDATA") {
        PathBuf::from(appdata).join("ApexPulseUniversal")
    } else if let Ok(local) = std::env::var("LOCALAPPDATA") {
        PathBuf::from(local).join("ApexPulse")
    } else {
        std::env::temp_dir().join("ApexPulse")
    }
}

pub fn tweak_state_file_path() -> PathBuf {
    apexpulse_appdata_dir().join("tweak_state.json")
}

pub fn log_file_path() -> PathBuf {
    apexpulse_appdata_dir().join("apexpulse.log")
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TweakStateRecord {
    pub id: String,
    pub applied: bool,
    pub updated_at: String,
    #[serde(default)]
    pub original_backup_values: Vec<BackupEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct TweakStateDatabase {
    pub last_updated: String,
    pub tweaks: HashMap<String, TweakStateRecord>,
}

/// Appends an event or error message to `%APPDATA%\ApexPulse\apexpulse.log`
pub fn append_app_log(source: &str, message: &str) {
    let dir = apexpulse_appdata_dir();
    let _ = fs::create_dir_all(&dir);
    let log_file = log_file_path();
    let line = format!("[{}] [{}] {}\n", Utc::now().to_rfc3339(), source, message);
    if let Ok(mut f) = fs::OpenOptions::new().create(true).append(true).open(log_file) {
        let _ = f.write_all(line.as_bytes());
    }
    eprintln!("[ApexPulse::{}] {}", source, message);
}

/// Loads the persistent tweak state from `%APPDATA%\ApexPulse\tweak_state.json`
pub fn load_persisted_tweak_state() -> TweakStateDatabase {
    let path = tweak_state_file_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(db) = serde_json::from_str::<TweakStateDatabase>(&raw) {
            return db;
        }
    }
    // Also check secondary/legacy file if present
    let alt_path = apexpulse_appdata_dir().join("tweaks_state.json");
    if let Ok(raw) = fs::read_to_string(&alt_path) {
        if let Ok(db) = serde_json::from_str::<TweakStateDatabase>(&raw) {
            return db;
        }
    }
    TweakStateDatabase {
        last_updated: Utc::now().to_rfc3339(),
        tweaks: HashMap::new(),
    }
}

/// Saves the persistent tweak state to `%APPDATA%\ApexPulse\tweak_state.json`
pub fn save_persisted_tweak_state(db: &TweakStateDatabase) -> ApexResult<()> {
    let dir = apexpulse_appdata_dir();
    fs::create_dir_all(&dir).map_err(|e| ApexError::Win32 {
        context: "create_dir_all ApexPulse".into(),
        message: e.to_string(),
    })?;
    let path = tweak_state_file_path();
    let json = serde_json::to_string_pretty(db).map_err(|e| ApexError::Validation(e.to_string()))?;
    fs::write(&path, &json).map_err(|e| ApexError::Win32 {
        context: "write tweak_state.json".into(),
        message: e.to_string(),
    })?;
    // Secondary duplicate file for resilience
    let _ = fs::write(dir.join("tweaks_state.json"), &json);
    Ok(())
}

/// Updates and persists the state for a single tweak
pub fn record_tweak_state(tweak_id: &str, applied: bool, backup_entries: Vec<BackupEntry>) {
    let mut db = load_persisted_tweak_state();
    let now = Utc::now().to_rfc3339();

    let original_values = if applied {
        if !backup_entries.is_empty() {
            backup_entries
        } else if let Some(existing) = db.tweaks.get(tweak_id) {
            existing.original_backup_values.clone()
        } else {
            Vec::new()
        }
    } else if let Some(existing) = db.tweaks.get(tweak_id) {
        existing.original_backup_values.clone()
    } else {
        Vec::new()
    };

    db.tweaks.insert(
        tweak_id.to_string(),
        TweakStateRecord {
            id: tweak_id.to_string(),
            applied,
            updated_at: now.clone(),
            original_backup_values: original_values,
        },
    );
    db.last_updated = now;
    if let Err(e) = save_persisted_tweak_state(&db) {
        append_app_log(
            "Persistence",
            &format!("Errore salvataggio tweak state per {}: {}", tweak_id, e),
        );
    } else {
        append_app_log(
            "Persistence",
            &format!("Tweak '{}' salvato con applied={}", tweak_id, applied),
        );
    }
}

/// Updates and persists the state for a batch of applied or reverted tweaks
pub fn record_batch_tweak_states(
    applied_ids: &[String],
    applied: bool,
    backup_entries: &[BackupEntry],
) {
    if applied_ids.is_empty() {
        return;
    }
    let mut db = load_persisted_tweak_state();
    let now = Utc::now().to_rfc3339();

    for id in applied_ids {
        let matching_entries: Vec<BackupEntry> = backup_entries
            .iter()
            .filter(|e| e.restore_command.as_ref().map_or(false, |rc| rc.contains(id)))
            .cloned()
            .collect();

        let original_values = if applied && !matching_entries.is_empty() {
            matching_entries
        } else if let Some(existing) = db.tweaks.get(id) {
            existing.original_backup_values.clone()
        } else {
            Vec::new()
        };

        db.tweaks.insert(
            id.clone(),
            TweakStateRecord {
                id: id.clone(),
                applied,
                updated_at: now.clone(),
                original_backup_values: original_values,
            },
        );
    }

    db.last_updated = now;
    if let Err(e) = save_persisted_tweak_state(&db) {
        append_app_log(
            "Persistence",
            &format!("Errore salvataggio batch tweak states: {}", e),
        );
    } else {
        append_app_log(
            "Persistence",
            &format!(
                "Batch di {} tweak salvato con applied={}",
                applied_ids.len(),
                applied
            ),
        );
    }
}
