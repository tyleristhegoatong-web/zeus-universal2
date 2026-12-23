#[cfg(not(windows))]
use crate::error::ApexError;
use crate::error::ApexResult;
use crate::models::BackupEntry;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetectedGpuInfo {
    pub vendor: String,
    pub adapter_name: String,
}

pub fn detect_primary_gpu() -> DetectedGpuInfo {
    #[cfg(windows)]
    {
        let mut cmd = crate::win_exec::hidden_command("powershell.exe");
        cmd.args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            "Get-CimInstance Win32_VideoController | Select-Object -First 1 -ExpandProperty Name",
        ]);
        if let Ok(out) = crate::win_exec::run_command_with_timeout(
            cmd,
            std::time::Duration::from_secs(8),
            "detect_primary_gpu",
        ) {
            if out.success {
                let name = out.stdout;
                let upper = name.to_uppercase();
                let vendor = if upper.contains("NVIDIA") || upper.contains("GEFORCE") || upper.contains("RTX") {
                    "NVIDIA"
                } else if upper.contains("AMD") || upper.contains("RADEON") {
                    "AMD"
                } else if upper.contains("INTEL") {
                    "Intel"
                } else {
                    "Unknown"
                };
                if !name.is_empty() {
                    return DetectedGpuInfo {
                        vendor: vendor.into(),
                        adapter_name: name,
                    };
                }
            }
        }
    }
    DetectedGpuInfo {
        vendor: "NVIDIA".into(),
        adapter_name: "GPU (Profilo Baseline)".into(),
    }
}

pub fn set_hags_enabled(enable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let (key, _) = hklm.create_subkey(r"SYSTEM\CurrentControlSet\Control\GraphicsDrivers")?;
        let prev: Option<u32> = key.get_value("HwSchMode").ok();
        let val: u32 = if enable { 2 } else { 1 };
        key.set_value("HwSchMode", &val)?;
        let rb: u32 = key.get_value("HwSchMode")?;
        if rb != val {
            return Err(crate::error::ApexError::Registry(format!(
                "Verifica HwSchMode fallita: atteso {}, letto {}",
                val, rb
            )));
        }
        Ok(vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: r"HKLM\SYSTEM\CurrentControlSet\Control\GraphicsDrivers".into(),
            value_name: "HwSchMode".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev.map(|v| v.to_string()),
            applied_value: val.to_string(),
            restore_command: None,
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Err(ApexError::Win32 {
            context: "gpu_hags_enable".into(),
            message: "HwSchMode (HAGS) disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_mpo_disabled(disable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let (key, _) = hklm.create_subkey(r"SOFTWARE\Microsoft\Windows\Dwm")?;
        let prev: Option<u32> = key.get_value("OverlayTestMode").ok();
        if disable {
            key.set_value("OverlayTestMode", &5u32)?;
            let rb: u32 = key.get_value("OverlayTestMode")?;
            if rb != 5 {
                return Err(crate::error::ApexError::Registry(format!(
                    "Verifica OverlayTestMode fallita: atteso 5, letto {}",
                    rb
                )));
            }
        } else {
            match key.delete_value("OverlayTestMode") {
                Ok(()) => {}
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
                Err(e) => return Err(e.into()),
            }
        }
        Ok(vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: r"HKLM\SOFTWARE\Microsoft\Windows\Dwm".into(),
            value_name: "OverlayTestMode".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev.map(|v| v.to_string()),
            applied_value: if disable { "5".into() } else { "Default".into() },
            restore_command: None,
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = disable;
        Err(ApexError::Win32 {
            context: "gpu_disable_mpo".into(),
            message: "OverlayTestMode (MPO) disponibile solo su Windows 10/11.".into(),
        })
    }
}

#[cfg(windows)]
fn find_nvidia_class_subkey() -> Option<String> {
    use winreg::enums::HKEY_LOCAL_MACHINE;
    use winreg::RegKey;
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let class_key = hklm
        .open_subkey(r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}")
        .ok()?;
    for sub in class_key.enum_keys().flatten() {
        if let Ok(k) = class_key.open_subkey(&sub) {
            let desc: String = k.get_value("DriverDesc").unwrap_or_default();
            if desc.to_uppercase().contains("NVIDIA") {
                return Some(format!(
                    r"SYSTEM\CurrentControlSet\Control\Class\{{4d36e968-e325-11ce-bfc1-08002be10318}}\{}",
                    sub
                ));
            }
        }
    }
    None
}

pub fn set_nvidia_low_latency_ultra(enable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let subpath = find_nvidia_class_subkey().unwrap_or_else(|| {
            r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0000".into()
        });
        let (key, _) = hklm.create_subkey(&subpath)?;
        let prev_rm: Option<u32> = key.get_value("RMGpuIdleHoldoff").ok();
        let val: u32 = if enable { 1 } else { 0 };
        key.set_value("RMGpuIdleHoldoff", &val)?;
        Ok(vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: format!(r"HKLM\{}", subpath),
            value_name: "RMGpuIdleHoldoff".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev_rm.map(|v| v.to_string()),
            applied_value: val.to_string(),
            restore_command: None,
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Err(ApexError::Win32 {
            context: "gpu_nvidia_low_latency_ultra".into(),
            message: "Impostazione NVIDIA Low Latency disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_nvidia_prefer_max_perf(enable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let subpath = find_nvidia_class_subkey().unwrap_or_else(|| {
            r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0000".into()
        });
        let (key, _) = hklm.create_subkey(&subpath)?;
        let prev_enable: Option<u32> = key.get_value("PowerMizerEnable").ok();
        let prev_level: Option<u32> = key.get_value("PowerMizerLevel").ok();
        let prev_src: Option<u32> = key.get_value("PerfLevelSrc").ok();

        if enable {
            key.set_value("PowerMizerEnable", &1u32)?;
            key.set_value("PowerMizerLevel", &1u32)?;
            key.set_value("PerfLevelSrc", &0x2222u32)?;
        } else {
            for name in ["PowerMizerEnable", "PowerMizerLevel", "PerfLevelSrc"] {
                match key.delete_value(name) {
                    Ok(()) => {}
                    Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
                    Err(e) => return Err(e.into()),
                }
            }
        }

        Ok(vec![
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: format!(r"HKLM\{}", subpath),
                value_name: "PowerMizerEnable".into(),
                value_type: "REG_DWORD".into(),
                previous_value: prev_enable.map(|v| v.to_string()),
                applied_value: if enable { "1".into() } else { "Default".into() },
                restore_command: None,
            },
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: format!(r"HKLM\{}", subpath),
                value_name: "PowerMizerLevel".into(),
                value_type: "REG_DWORD".into(),
                previous_value: prev_level.map(|v| v.to_string()),
                applied_value: if enable { "1".into() } else { "Default".into() },
                restore_command: None,
            },
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: format!(r"HKLM\{}", subpath),
                value_name: "PerfLevelSrc".into(),
                value_type: "REG_DWORD".into(),
                previous_value: prev_src.map(|v| v.to_string()),
                applied_value: if enable { "8738".into() } else { "Default".into() },
                restore_command: None,
            },
        ])
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Err(ApexError::Win32 {
            context: "gpu_nvidia_prefer_max_perf".into(),
            message: "PowerMizer NVIDIA disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_nvidia_shader_cache_unlimited(enable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let (key, _) = hkcu.create_subkey(r"SOFTWARE\NVIDIA Corporation\Global\NVTweak")?;
        let prev: Option<u32> = key.get_value("ShaderCacheMaxSizeMb").ok();
        if enable {
            key.set_value("ShaderCacheMaxSizeMb", &0xFFFF_FFFFu32)?;
        } else {
            match key.delete_value("ShaderCacheMaxSizeMb") {
                Ok(()) => {}
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
                Err(e) => return Err(e.into()),
            }
        }
        Ok(vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: r"HKCU\SOFTWARE\NVIDIA Corporation\Global\NVTweak".into(),
            value_name: "ShaderCacheMaxSizeMb".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev.map(|v| v.to_string()),
            applied_value: if enable { "4294967295".into() } else { "Default".into() },
            restore_command: None,
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Err(ApexError::Win32 {
            context: "gpu_nvidia_shader_cache_unlimited".into(),
            message: "Shader Cache NVIDIA illimitata disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_amd_antilag_tuning(enable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let subpath = r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0000\UMD";
        let (key, _) = hklm.create_subkey(subpath)?;
        let prev_ulps: Option<u32> = key.get_value("EnableUlps").ok();
        let val: u32 = if enable { 0 } else { 1 };
        key.set_value("EnableUlps", &val)?;
        Ok(vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: format!(r"HKLM\{}", subpath),
            value_name: "EnableUlps".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev_ulps.map(|v| v.to_string()),
            applied_value: val.to_string(),
            restore_command: None,
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Err(ApexError::Win32 {
            context: "gpu_amd_antilag_tuning".into(),
            message: "Tuning AMD Radeon UMD disponibile solo su Windows 10/11.".into(),
        })
    }
}
