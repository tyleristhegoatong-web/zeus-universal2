use crate::error::{ApexError, ApexResult};
use crate::models::BackupEntry;
use crate::telemetry::set_timer_resolution_safe;

pub fn set_timer_resolution_05ms_service(enable: bool) -> ApexResult<(Vec<BackupEntry>, u32)> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let (key, _) =
            hklm.create_subkey(r"SYSTEM\CurrentControlSet\Control\Session Manager\kernel")?;
        let prev: Option<u32> = key.get_value("GlobalTimerResolutionRequests").ok();
        if enable {
            key.set_value("GlobalTimerResolutionRequests", &1u32)?;
            let rb: u32 = key.get_value("GlobalTimerResolutionRequests")?;
            if rb != 1 {
                return Err(ApexError::Registry(format!(
                    "Verifica GlobalTimerResolutionRequests fallita: atteso 1, letto {}",
                    rb
                )));
            }
        } else {
            match key.delete_value("GlobalTimerResolutionRequests") {
                Ok(()) => {}
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
                Err(e) => return Err(e.into()),
            }
        }

        let current_100ns = set_timer_resolution_safe(if enable { 5000 } else { 156_250 }, enable)?;

        let entries = vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: r"HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel".into(),
            value_name: "GlobalTimerResolutionRequests".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev.map(|v| v.to_string()),
            applied_value: if enable { "1".into() } else { "Default".into() },
            restore_command: None,
        }];
        Ok((entries, current_100ns))
    }
    #[cfg(not(windows))]
    {
        let _ = (enable, set_timer_resolution_safe(5000, enable));
        Err(ApexError::Win32 {
            context: "timer_res_05ms_service".into(),
            message: "NtSetTimerResolution e GlobalTimerResolutionRequests disponibili solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_bcdedit_dynamic_tick_off(disable_tick: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use std::time::Duration;
        let mut cmd = crate::win_exec::hidden_command("bcdedit.exe");
        if disable_tick {
            cmd.args(["/set", "disabledynamictick", "yes"]);
        } else {
            cmd.args(["/deletevalue", "disabledynamictick"]);
        }
        let out = crate::win_exec::run_command_with_timeout(
            cmd,
            Duration::from_secs(15),
            "bcdedit disabledynamictick",
        )?;
        if !out.success && disable_tick {
            let detail = if !out.stderr.is_empty() {
                out.stderr
            } else {
                out.stdout
            };
            return Err(ApexError::Win32 {
                context: "bcdedit disabledynamictick".into(),
                message: detail,
            });
        }
        Ok(vec![BackupEntry {
            entry_kind: "command".into(),
            key_path: "bcdedit".into(),
            value_name: "disabledynamictick".into(),
            value_type: "BCD".into(),
            previous_value: Some("Default (Enabled)".into()),
            applied_value: if disable_tick {
                "yes".into()
            } else {
                "Default".into()
            },
            restore_command: Some("bcdedit /deletevalue disabledynamictick".into()),
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = disable_tick;
        Err(ApexError::Win32 {
            context: "timer_bcdedit_dynamic_tick_off".into(),
            message: "bcdedit disponibile solo su Windows 10/11 con permessi Admin.".into(),
        })
    }
}

pub fn set_bcdedit_hpet_off(disable_hpet: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        let script = if disable_hpet {
            "bcdedit /deletevalue useplatformclock 2>$null; bcdedit /deletevalue useplatformtick 2>$null; $global:LASTEXITCODE = 0; bcdedit /set tscsyncpolicy Enhanced"
        } else {
            "bcdedit /deletevalue tscsyncpolicy 2>$null; $global:LASTEXITCODE = 0"
        };
        crate::win_exec::run_hidden_powershell_command(script, "bcdedit HPET/TSC")?;
        Ok(vec![BackupEntry {
            entry_kind: "command".into(),
            key_path: "bcdedit".into(),
            value_name: "HPET & TSC".into(),
            value_type: "BCD".into(),
            previous_value: Some("Default".into()),
            applied_value: if disable_hpet {
                "useplatformclock deleted + tscsyncpolicy Enhanced".into()
            } else {
                "Default".into()
            },
            restore_command: Some("bcdedit /deletevalue tscsyncpolicy".into()),
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = disable_hpet;
        Err(ApexError::Win32 {
            context: "timer_bcdedit_hpet_off".into(),
            message: "Configurazione bcdedit HPET/TSC disponibile solo su Windows 10/11.".into(),
        })
    }
}
