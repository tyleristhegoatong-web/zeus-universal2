use crate::error::{ApexError, ApexResult};
use crate::models::BackupEntry;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameSessionStatus {
    pub armed: bool,
    pub fortnite_running: bool,
    pub selected_processes: Vec<String>,
    pub suspended_apps: Vec<(String, String)>,
}

pub struct GameSessionManager {
    pub armed: bool,
    pub fortnite_running: bool,
    pub selected_processes: Vec<String>,
    pub closed_executables: HashMap<String, PathBuf>,
}

impl Default for GameSessionManager {
    fn default() -> Self {
        Self {
            armed: false,
            fortnite_running: false,
            selected_processes: vec![
                "chrome.exe".into(),
                "msedge.exe".into(),
                "msedgewebview2.exe".into(),
                "brave.exe".into(),
                "opera.exe".into(),
                "firefox.exe".into(),
                "OneDrive.exe".into(),
                "Widgets.exe".into(),
                "Steam.exe".into(),
                "steamwebhelper.exe".into(),
                "Battle.net.exe".into(),
                "EADesktop.exe".into(),
                "RiotClientServices.exe".into(),
                "upc.exe".into(),
                "Dropbox.exe".into(),
                "Spotify.exe".into(),
                "Medal.exe".into(),
                "Outplayed.exe".into(),
                "WallpaperEngine.exe".into(),
                "iCUE.exe".into(),
                "ArmouryCrate.exe".into(),
                "RazerCentralService.exe".into(),
                "PhoneExperienceHost.exe".into(),
                "GameBarPresenceWriter.exe".into(),
            ],
            closed_executables: HashMap::new(),
        }
    }
}

pub type SharedGameSession = Arc<Mutex<GameSessionManager>>;

pub fn is_never_kill_process(name_lower: &str) -> bool {
    const BLOCKED: &[&str] = &[
        "fortnite",
        "easyanticheat",
        "battleye",
        "epicgameslauncher",
        "explorer.exe",
        "dwm.exe",
        "csrss.exe",
        "svchost.exe",
        "lsass.exe",
        "wininit.exe",
    ];
    BLOCKED.iter().any(|b| name_lower.contains(b))
}

pub fn set_telemetry_disabled(disable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let subpath = r"SOFTWARE\Policies\Microsoft\Windows\DataCollection";
        let (key, _) = hklm.create_subkey(subpath)?;
        let prev: Option<u32> = key.get_value("AllowTelemetry").ok();
        let val: u32 = if disable { 0 } else { 1 };
        key.set_value("AllowTelemetry", &val)?;
        let verified: u32 = key.get_value("AllowTelemetry").unwrap_or(u32::MAX);
        if verified != val {
            return Err(ApexError::Win32 {
                context: "proc_disable_telemetry".into(),
                message: format!("Verifica AllowTelemetry fallita (atteso {}, letto {}).", val, verified),
            });
        }

        let cmd = if disable {
            "Stop-Service DiagTrack -Force -ErrorAction SilentlyContinue; Set-Service DiagTrack -StartupType Disabled -ErrorAction SilentlyContinue"
        } else {
            "Set-Service DiagTrack -StartupType Automatic -ErrorAction SilentlyContinue; Start-Service DiagTrack -ErrorAction SilentlyContinue"
        };
        let _ = crate::win_exec::run_hidden_powershell_command(cmd, "DiagTrack");

        Ok(vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: format!(r"HKLM\{}", subpath),
            value_name: "AllowTelemetry".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev.map(|v| v.to_string()),
            applied_value: val.to_string(),
            restore_command: Some(
                "Set-Service DiagTrack -StartupType Automatic; Start-Service DiagTrack".into(),
            ),
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = disable;
        Err(ApexError::Win32 {
            context: "proc_disable_telemetry".into(),
            message: "Disattivazione DiagTrack / Telemetry disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_gamebar_dvr_disabled(disable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let (gcs, _) = hkcu.create_subkey(r"System\GameConfigStore")?;
        let (dvr, _) = hkcu.create_subkey(r"SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR")?;

        let prev_gcs: Option<u32> = gcs.get_value("GameDVR_Enabled").ok();
        let prev_dvr: Option<u32> = dvr.get_value("AppCaptureEnabled").ok();
        let val: u32 = if disable { 0 } else { 1 };
        gcs.set_value("GameDVR_Enabled", &val)?;
        dvr.set_value("AppCaptureEnabled", &val)?;
        let read_gcs: u32 = gcs.get_value("GameDVR_Enabled").unwrap_or(u32::MAX);
        let read_dvr: u32 = dvr.get_value("AppCaptureEnabled").unwrap_or(u32::MAX);
        if read_gcs != val || read_dvr != val {
            return Err(ApexError::Win32 {
                context: "proc_disable_gamebar_dvr".into(),
                message: format!(
                    "Verifica GameDVR fallita (atteso {}, letto GameDVR_Enabled={}, AppCaptureEnabled={}).",
                    val, read_gcs, read_dvr
                ),
            });
        }

        Ok(vec![
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: r"HKCU\System\GameConfigStore".into(),
                value_name: "GameDVR_Enabled".into(),
                value_type: "REG_DWORD".into(),
                previous_value: prev_gcs.map(|v| v.to_string()),
                applied_value: val.to_string(),
                restore_command: None,
            },
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: r"HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR".into(),
                value_name: "AppCaptureEnabled".into(),
                value_type: "REG_DWORD".into(),
                previous_value: prev_dvr.map(|v| v.to_string()),
                applied_value: val.to_string(),
                restore_command: None,
            },
        ])
    }
    #[cfg(not(windows))]
    {
        let _ = disable;
        Err(ApexError::Win32 {
            context: "proc_disable_gamebar_dvr".into(),
            message: "Configurazione GameBar/GameDVR disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_background_uwp_apps_disabled(disable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let subpath = r"Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications";
        let (key, _) = hkcu.create_subkey(subpath)?;
        let prev: Option<u32> = key.get_value("GlobalUserDisabled").ok();
        let val: u32 = if disable { 1 } else { 0 };
        key.set_value("GlobalUserDisabled", &val)?;
        let verified: u32 = key.get_value("GlobalUserDisabled").unwrap_or(u32::MAX);
        if verified != val {
            return Err(ApexError::Win32 {
                context: "proc_disable_background_apps".into(),
                message: format!("Verifica GlobalUserDisabled fallita (atteso {}, letto {}).", val, verified),
            });
        }
        Ok(vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: format!(r"HKCU\{}", subpath),
            value_name: "GlobalUserDisabled".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev.map(|v| v.to_string()),
            applied_value: val.to_string(),
            restore_command: None,
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = disable;
        Err(ApexError::Win32 {
            context: "proc_disable_background_apps".into(),
            message: "GlobalUserDisabled disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_cortana_copilot_disabled(disable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let subpath = r"Software\Policies\Microsoft\Windows\WindowsCopilot";
        let (key, _) = hkcu.create_subkey(subpath)?;
        let prev: Option<u32> = key.get_value("TurnOffWindowsCopilot").ok();
        if disable {
            key.set_value("TurnOffWindowsCopilot", &1u32)?;
        } else {
            match key.delete_value("TurnOffWindowsCopilot") {
                Ok(()) => {}
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
                Err(e) => return Err(e.into()),
            }
        }
        Ok(vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: format!(r"HKCU\{}", subpath),
            value_name: "TurnOffWindowsCopilot".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev.map(|v| v.to_string()),
            applied_value: if disable { "1".into() } else { "Default".into() },
            restore_command: None,
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = disable;
        Err(ApexError::Win32 {
            context: "proc_disable_cortana_copilot".into(),
            message: "Policies Cortana/Copilot disponibili solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_search_indexing_paused(pause: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        let cmd = if pause {
            "Stop-Service WSearch -Force -ErrorAction SilentlyContinue; Set-Service WSearch -StartupType Manual -ErrorAction Stop"
        } else {
            "Set-Service WSearch -StartupType Automatic -ErrorAction Stop; Start-Service WSearch -ErrorAction SilentlyContinue"
        };
        crate::win_exec::run_hidden_powershell_command(cmd, "WSearch")?;
        Ok(vec![BackupEntry {
            entry_kind: "command".into(),
            key_path: "Service:WSearch".into(),
            value_name: "WSearch".into(),
            value_type: "SERVICE".into(),
            previous_value: Some("Automatic".into()),
            applied_value: if pause { "Manual (Stopped)".into() } else { "Automatic".into() },
            restore_command: Some("Set-Service WSearch -StartupType Automatic; Start-Service WSearch".into()),
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = pause;
        Err(ApexError::Win32 {
            context: "proc_pause_search_indexing".into(),
            message: "Gestione servizio WSearch disponibile solo su Windows 10/11.".into(),
        })
    }
}

/// Starts background polling loop checking every 3s for FortniteClient-Win64-Shipping.exe.
/// When armed and Fortnite starts, records exe paths & terminates selected non-critical apps.
/// When Fortnite closes, cleanly relaunches previously closed apps.
pub fn spawn_game_session_watcher(shared: SharedGameSession) {
    #[cfg(windows)]
    {
        std::thread::spawn(move || {
            use sysinfo::{ProcessesToUpdate, System};
            let mut sys = System::new_all();
            loop {
                std::thread::sleep(std::time::Duration::from_secs(3));
                let armed = shared.lock().armed;
                if !armed {
                    continue;
                }

                sys.refresh_processes(ProcessesToUpdate::All, true);
                let fn_active = sys.processes().values().any(|p| {
                    p.name()
                        .to_string_lossy()
                        .eq_ignore_ascii_case("FortniteClient-Win64-Shipping.exe")
                });

                let mut mgr = shared.lock();
                if fn_active && !mgr.fortnite_running {
                    mgr.fortnite_running = true;
                    let targets: Vec<String> = mgr
                        .selected_processes
                        .iter()
                        .map(|s| s.to_lowercase())
                        .collect();
                    let mut closed = HashMap::new();
                    for proc_info in sys.processes().values() {
                        let pname = proc_info.name().to_string_lossy().to_lowercase();
                        if is_never_kill_process(&pname) {
                            continue;
                        }
                        if targets.iter().any(|t| pname == *t) {
                            if let Some(exe) = proc_info.exe() {
                                closed.insert(pname.clone(), exe.to_path_buf());
                            }
                            let _ = proc_info.kill();
                        }
                    }
                    mgr.closed_executables = closed;
                } else if !fn_active && mgr.fortnite_running {
                    mgr.fortnite_running = false;
                    let to_relaunch: Vec<PathBuf> = mgr.closed_executables.values().cloned().collect();
                    mgr.closed_executables.clear();
                    drop(mgr);
                    for exe_path in to_relaunch {
                        if exe_path.exists() {
                            let _ = std::process::Command::new(exe_path).spawn();
                        }
                    }
                }
            }
        });
    }
    #[cfg(not(windows))]
    {
        let _ = shared;
    }
}

pub fn kill_selected_processes_now(selected: &[String]) -> ApexResult<Vec<String>> {
    let targets: Vec<String> = selected
        .iter()
        .map(|s| s.to_lowercase())
        .filter(|s| !is_never_kill_process(s))
        .collect();

    #[cfg(windows)]
    {
        use sysinfo::{ProcessesToUpdate, System};
        let mut sys = System::new_all();
        sys.refresh_processes(ProcessesToUpdate::All, true);
        let mut terminated = Vec::new();
        for proc_info in sys.processes().values() {
            let pname = proc_info.name().to_string_lossy().to_lowercase();
            if is_never_kill_process(&pname) {
                continue;
            }
            if targets.iter().any(|t| pname == *t) && proc_info.kill() {
                terminated.push(proc_info.name().to_string_lossy().to_string());
            }
        }
        Ok(terminated)
    }
    #[cfg(not(windows))]
    {
        let _ = targets;
        Err(ApexError::Win32 {
            context: "kill_selected_processes_now".into(),
            message: "Chiusura immediata processi in background disponibile solo su Windows 10/11.".into(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn critical_processes_blocked_in_game_session() {
        assert!(is_never_kill_process("fortniteclient-win64-shipping.exe"));
        assert!(is_never_kill_process("easyanticheat_eos.exe"));
        assert!(is_never_kill_process("explorer.exe"));
        assert!(!is_never_kill_process("onedrive.exe"));
    }

    #[test]
    fn default_selected_processes_count_is_24_and_all_safe() {
        let mgr = GameSessionManager::default();
        assert_eq!(mgr.selected_processes.len(), 24);
        for p in &mgr.selected_processes {
            assert!(!is_never_kill_process(&p.to_lowercase()));
        }
    }
}
