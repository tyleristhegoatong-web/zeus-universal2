use crate::error::{ApexError, ApexResult};
use crate::models::{FortniteIniField, FortniteIniReport};
use chrono::Utc;
use std::collections::HashMap;
use std::path::{Path, PathBuf};

pub fn default_game_user_settings_path() -> PathBuf {
    let local = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| r"C:\Users\Default\AppData\Local".into());
    PathBuf::from(local)
        .join("FortniteGame")
        .join("Saved")
        .join("Config")
        .join("WindowsClient")
        .join("GameUserSettings.ini")
}

pub fn parse_ini_fields(content: &str) -> Vec<FortniteIniField> {
    let mut section = String::new();
    let mut fields = Vec::new();
    for raw_line in content.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with(';') || line.starts_with('#') {
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') {
            section = line[1..line.len() - 1].trim().to_string();
            continue;
        }
        if let Some((k, v)) = line.split_once('=') {
            fields.push(FortniteIniField {
                section: section.clone(),
                key: k.trim().to_string(),
                value: v.trim().to_string(),
            });
        }
    }
    fields
}

pub fn apply_ini_updates(content: &str, updates: &HashMap<(String, String), String>) -> String {
    let mut section = String::new();
    let mut touched = std::collections::HashSet::new();
    let mut out = Vec::new();

    for raw_line in content.lines() {
        let trimmed = raw_line.trim();
        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            section = trimmed[1..trimmed.len() - 1].trim().to_string();
            out.push(raw_line.to_string());
            continue;
        }
        if let Some((k, _v)) = trimmed.split_once('=') {
            let key_clean = k.trim().to_string();
            let lookup = (section.clone(), key_clean.clone());
            if let Some(next_val) = updates.get(&lookup) {
                touched.insert(lookup);
                out.push(format!("{}={}", key_clean, next_val));
                continue;
            }
        }
        out.push(raw_line.to_string());
    }

    for ((sec, key), val) in updates {
        if !touched.contains(&(sec.clone(), key.clone())) {
            out.push(format!("\n[{}]", sec));
            out.push(format!("{}={}", key, val));
        }
    }

    out.join("\r\n")
}

pub fn upsert_ini_key(content: &str, section: &str, key: &str, value: &str) -> String {
    let target_section = section.trim();
    let target_key = key.trim();
    let mut _current_section = String::new();
    let mut in_target = false;
    let mut found_section = false;
    let mut updated = false;
    let mut out = Vec::new();

    for raw_line in content.lines() {
        let trimmed = raw_line.trim();
        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            if in_target && !updated {
                out.push(format!("{}={}", target_key, value));
                updated = true;
            }
            _current_section = trimmed[1..trimmed.len() - 1].trim().to_string();
            in_target = _current_section == target_section;
            if in_target {
                found_section = true;
            }
            out.push(raw_line.to_string());
            continue;
        }
        if in_target {
            if let Some((k, _)) = trimmed.split_once('=') {
                if k.trim() == target_key {
                    out.push(format!("{}={}", target_key, value));
                    updated = true;
                    continue;
                }
            }
        }
        out.push(raw_line.to_string());
    }

    if !found_section {
        if !out.is_empty() && !out.last().map(|l| l.is_empty()).unwrap_or(false) {
            out.push(String::new());
        }
        out.push(format!("[{}]", target_section));
        out.push(format!("{}={}", target_key, value));
    } else if !updated {
        out.push(format!("{}={}", target_key, value));
    }

    out.join("\r\n")
}

pub fn read_game_user_settings(path: &Path) -> ApexResult<FortniteIniReport> {
    if !path.exists() {
        return Ok(FortniteIniReport {
            path: path.to_string_lossy().into(),
            exists: false,
            is_read_only: false,
            backup_path: None,
            raw_content: String::new(),
            fields: Vec::new(),
        });
    }
    let meta = std::fs::metadata(path)?;
    let raw_content = std::fs::read_to_string(path)?;
    let fields = parse_ini_fields(&raw_content);
    Ok(FortniteIniReport {
        path: path.to_string_lossy().into(),
        exists: true,
        is_read_only: meta.permissions().readonly(),
        backup_path: None,
        raw_content,
        fields,
    })
}

pub fn write_game_user_settings_with_backup(
    path: &Path,
    new_content: &str,
    set_read_only: bool,
) -> ApexResult<String> {
    let fname = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    if fname != "gameusersettings.ini" {
        return Err(ApexError::AntiCheatPolicyBlocked(
            "Consentita solo la scrittura su GameUserSettings.ini.".into(),
        ));
    }

    let parent = path
        .parent()
        .ok_or_else(|| ApexError::Validation("Percorso file non valido.".into()))?;
    std::fs::create_dir_all(parent)?;

    let stamp = Utc::now().format("%Y%m%d_%H%M%S");
    let bak_path = parent.join(format!("GameUserSettings_{}.bak", stamp));

    if path.exists() {
        let mut perms = std::fs::metadata(path)?.permissions();
        if perms.readonly() {
            perms.set_readonly(false);
            std::fs::set_permissions(path, perms)?;
        }
        std::fs::copy(path, &bak_path)?;
    }

    std::fs::write(path, new_content)?;

    if set_read_only {
        let mut perms = std::fs::metadata(path)?.permissions();
        perms.set_readonly(true);
        std::fs::set_permissions(path, perms)?;
    }

    Ok(bak_path.to_string_lossy().into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_and_updates_fortnite_ini_preserving_sections() {
        let sample = "[/Script/FortniteGame.FortGameUserSettings]\r\nFrameRateLimit=144.000000\r\nPreferredFeatureLevel=SM5\r\n[ScalabilityGroups]\r\nsg.ShadowQuality=2";
        let fields = parse_ini_fields(sample);
        assert_eq!(fields.len(), 3);
        let mut updates = HashMap::new();
        updates.insert(
            ("/Script/FortniteGame.FortGameUserSettings".into(), "FrameRateLimit".into()),
            "240.000000".into(),
        );
        let next = apply_ini_updates(sample, &updates);
        assert!(next.contains("FrameRateLimit=240.000000"));
        assert!(next.contains("sg.ShadowQuality=2"));

        let up1 = upsert_ini_key(sample, "ScalabilityGroups", "sg.ShadowQuality", "0");
        assert!(up1.contains("sg.ShadowQuality=0"));
        let up2 = upsert_ini_key(&up1, "ScalabilityGroups", "sg.EffectsQuality", "0");
        assert!(up2.contains("sg.EffectsQuality=0"));
        let up3 = upsert_ini_key(&up2, "NewSection", "CustomKey", "True");
        assert!(up3.contains("[NewSection]\r\nCustomKey=True"));
    }
}
