use crate::error::{ApexError, ApexResult};
use crate::fortnite_config;
use crate::models::BackupEntry;

#[cfg(windows)]
fn clear_directory_contents(dir: &std::path::Path) -> usize {
    let mut removed = 0usize;
    if !dir.exists() {
        return 0;
    }
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                if std::fs::remove_dir_all(&p).is_ok() {
                    removed += 1;
                }
            } else if std::fs::remove_file(&p).is_ok() {
                removed += 1;
            }
        }
    }
    removed
}

pub fn clean_shader_and_temp_caches() -> ApexResult<usize> {
    #[cfg(windows)]
    {
        let local = std::env::var("LOCALAPPDATA").unwrap_or_default();
        let temp = std::env::var("TEMP").unwrap_or_default();
        let mut total = 0usize;

        if !temp.is_empty() {
            total += clear_directory_contents(std::path::Path::new(&temp));
        }
        if !local.is_empty() {
            let base = std::path::Path::new(&local);
            total += clear_directory_contents(&base.join("D3DSCache"));
            total += clear_directory_contents(&base.join(r"NVIDIA\DXCache"));
            total += clear_directory_contents(&base.join(r"NVIDIA\GLCache"));
            total += clear_directory_contents(&base.join(r"AMD\DxCache"));
            total += clear_directory_contents(&base.join(r"FortniteGame\Saved\Config\CrashReportClient"));
        }
        Ok(total)
    }
    #[cfg(not(windows))]
    {
        Err(ApexError::Win32 {
            context: "fps_clean_shader_temp_caches".into(),
            message: "Pulizia cache DirectX/NVIDIA/TEMP disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_fso_and_gpu_high_performance(enable: bool, custom_exe_path: Option<String>) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let exe_path = custom_exe_path.unwrap_or_else(|| {
            let candidates = [
                r"C:\Program Files\Epic Games\Fortnite\FortniteGame\Binaries\Win64\FortniteClient-Win64-Shipping.exe",
                r"D:\Epic Games\Fortnite\FortniteGame\Binaries\Win64\FortniteClient-Win64-Shipping.exe",
                r"E:\Epic Games\Fortnite\FortniteGame\Binaries\Win64\FortniteClient-Win64-Shipping.exe",
            ];
            candidates
                .iter()
                .find(|p| std::path::Path::new(p).exists())
                .copied()
                .unwrap_or(candidates[0])
                .to_string()
        });
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let (layers, _) = hkcu.create_subkey(r"Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers")?;
        let (gpu_pref, _) = hkcu.create_subkey(r"Software\Microsoft\DirectX\UserGpuPreferences")?;

        let prev_layer: Option<String> = layers.get_value(&exe_path).ok();
        let prev_gpu: Option<String> = gpu_pref.get_value(&exe_path).ok();

        if enable {
            layers.set_value(&exe_path, &"~ DISABLEDXMAXIMIZEDWINDOWEDMODE")?;
            gpu_pref.set_value(&exe_path, &"GpuPreference=2;")?;
        } else {
            let _ = layers.delete_value(&exe_path);
            let _ = gpu_pref.delete_value(&exe_path);
        }

        Ok(vec![
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: r"HKCU\Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers".into(),
                value_name: exe_path.clone(),
                value_type: "REG_SZ".into(),
                previous_value: prev_layer,
                applied_value: if enable { "~ DISABLEDXMAXIMIZEDWINDOWEDMODE".into() } else { "Default".into() },
                restore_command: None,
            },
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: r"HKCU\Software\Microsoft\DirectX\UserGpuPreferences".into(),
                value_name: exe_path,
                value_type: "REG_SZ".into(),
                previous_value: prev_gpu,
                applied_value: if enable { "GpuPreference=2;".into() } else { "Default".into() },
                restore_command: None,
            },
        ])
    }
    #[cfg(not(windows))]
    {
        let _ = (enable, custom_exe_path);
        Err(ApexError::Win32 {
            context: "fps_disable_fso_high_perf_gpu".into(),
            message: "AppCompatFlags & DirectX UserGpuPreferences disponibili solo su Windows 10/11.".into(),
        })
    }
}

pub fn apply_recommended_fortnite_ini_preset(enable: bool) -> ApexResult<String> {
    let path = fortnite_config::default_game_user_settings_path();
    if !enable {
        let backup = path.with_extension("ini.bak");
        if backup.exists() {
            std::fs::copy(&backup, &path)?;
            return Ok("GameUserSettings.ini ripristinato dal backup .bak".into());
        }
        return Err(ApexError::NotFound("File .bak non trovato".into()));
    }

    let report = fortnite_config::read_game_user_settings(&path)?;
    if !report.exists {
        return Err(ApexError::NotFound(format!(
            "GameUserSettings.ini non trovato in {}",
            report.path
        )));
    }
    let updated = fortnite_config::upsert_ini_key(&report.raw_content, "ScalabilityGroups", "sg.ShadowQuality", "0");
    let updated = fortnite_config::upsert_ini_key(&updated, "ScalabilityGroups", "sg.EffectsQuality", "0");
    let updated = fortnite_config::upsert_ini_key(&updated, "ScalabilityGroups", "sg.PostProcessQuality", "0");
    let updated = fortnite_config::upsert_ini_key(&updated, "ScalabilityGroups", "sg.ViewDistanceQuality", "1");
    let updated = fortnite_config::upsert_ini_key(&updated, "/Script/FortniteGame.FortGameUserSettings", "bMotionBlur", "False");
    let updated = fortnite_config::upsert_ini_key(&updated, "/Script/FortniteGame.FortGameUserSettings", "bPreferPerformanceMode", "True");
    fortnite_config::write_game_user_settings_with_backup(&path, &updated, false)?;
    Ok(format!("Preset Performance applicato a {} (backup .bak creato)", report.path))
}
