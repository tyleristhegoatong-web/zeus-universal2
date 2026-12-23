use crate::error::{ApexError, ApexResult};
use crate::models::BackupEntry;
use serde::{Deserialize, Serialize};

/// Processes strictly protected from affinity modification (anti-cheat & game integrity).
pub const PROTECTED_PROCESS_PATTERNS: &[&str] = &[
    "fortnite",
    "easyanticheat",
    "battleye",
    "vanguard",
    "vgtray",
    "explorer",
    "dwm",
    "csrss",
    "lsass",
    "wininit",
    "system",
    "svchost",
];

pub const SAFE_ECORE_BACKGROUND_PATTERNS: &[&str] = &[
    "chrome",
    "msedge",
    "firefox",
    "discord",
    "onedrive",
    "spotify",
    "widgets",
    "phoneexperience",
    "steamwebhelper",
    "epicwebhelper",
    "wallpaper",
];

pub const BALANCED_SCHEME_GUID: &str = "381b4222-f694-41f0-9685-ff5bb260df2e";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PowerPlanApplyOutcome {
    pub plan_id: String,
    pub scheme_guid: String,
    pub scheme_name: String,
    pub verified: bool,
    pub message: String,
}

pub fn is_safe_for_ecore_offload(proc_name_lower: &str) -> bool {
    if PROTECTED_PROCESS_PATTERNS
        .iter()
        .any(|p| proc_name_lower.contains(p))
    {
        return false;
    }
    SAFE_ECORE_BACKGROUND_PATTERNS
        .iter()
        .any(|p| proc_name_lower.contains(p))
}

#[cfg(windows)]
pub fn read_active_power_scheme() -> ApexResult<(String, String)> {
    use std::time::Duration;
    let mut cmd = crate::win_exec::hidden_command("powercfg");
    cmd.arg("/getactivescheme");
    let out = crate::win_exec::run_command_with_timeout(
        cmd,
        Duration::from_secs(10),
        "powercfg /getactivescheme",
    )?;
    if !out.success {
        return Err(ApexError::Win32 {
            context: "powercfg /getactivescheme".into(),
            message: if !out.stderr.is_empty() {
                out.stderr
            } else {
                out.stdout
            },
        });
    }
    let text = out.stdout;
    let guid = text
        .split_whitespace()
        .find(|tok| tok.len() == 36 && tok.chars().filter(|c| *c == '-').count() == 4)
        .unwrap_or("")
        .to_lowercase();
    let name = if let (Some(s), Some(e)) = (text.find('('), text.rfind(')')) {
        if e > s {
            text[s + 1..e].trim().to_string()
        } else {
            text.clone()
        }
    } else {
        text.clone()
    };
    if guid.is_empty() {
        return Err(ApexError::Win32 {
            context: "powercfg /getactivescheme".into(),
            message: format!("Output powercfg inatteso: {}", text),
        });
    }
    Ok((guid, name))
}

pub fn verify_active_power_scheme_name_contains(substrs: &[&str]) -> bool {
    #[cfg(windows)]
    {
        if let Ok((_guid, name)) = read_active_power_scheme() {
            let lower = name.to_ascii_lowercase();
            return substrs.iter().any(|s| lower.contains(&s.to_ascii_lowercase()));
        }
        false
    }
    #[cfg(not(windows))]
    {
        let _ = substrs;
        false
    }
}

/// Applies and verifies one of the 4 ApexPulse power plans:
/// - `fortnite_cash_cup` -> ApexPulse Cash Cup (Ultimate/HighPerf + P-Core + min 100%, IDLEDISABLE=0)
/// - `ultra_low_delay`   -> ApexPulse Zero Delay (Ultimate/HighPerf + P-Core + min 100%, IDLEDISABLE=1)
/// - `balanced_daily`    -> Bilanciato Windows 11 (`381b4222-f694-41f0-9685-ff5bb260df2e`)
/// - `safe_default`      -> Bilanciato Stock (`381b4222-f694-41f0-9685-ff5bb260df2e`)
pub fn apply_named_power_plan(plan_id: &str) -> ApexResult<PowerPlanApplyOutcome> {
    #[cfg(windows)]
    {
        let (target_name, idle_disable, use_balanced) = match plan_id {
            "fortnite_cash_cup" => ("ApexPulse Cash Cup", "0", false),
            "ultra_low_delay" => ("ApexPulse Zero Delay", "1", false),
            "balanced_daily" => ("Bilanciato", "0", true),
            "safe_default" => ("Bilanciato", "0", true),
            _ => {
                return Err(ApexError::Validation(format!(
                    "Piano energetico sconosciuto: {}",
                    plan_id
                )))
            }
        };

        if use_balanced {
            let cmd = format!(
                "powercfg -setactive {guid}; \
                 powercfg -setacvalueindex {guid} SUB_PROCESSOR IDLEDISABLE 0 2>$null; \
                 powercfg -setactive {guid}",
                guid = BALANCED_SCHEME_GUID
            );
            crate::win_exec::run_hidden_powershell_command(&cmd, "apply_balanced_power_plan")?;
            let (active_guid, active_name) = read_active_power_scheme()?;
            if !active_guid.eq_ignore_ascii_case(BALANCED_SCHEME_GUID) {
                return Err(ApexError::Win32 {
                    context: "verify_power_plan".into(),
                    message: format!(
                        "Verifica powercfg /getactivescheme fallita: atteso {} (Bilanciato), attivo {} ({})",
                        BALANCED_SCHEME_GUID, active_guid, active_name
                    ),
                });
            }
            return Ok(PowerPlanApplyOutcome {
                plan_id: plan_id.into(),
                scheme_guid: active_guid,
                scheme_name: active_name.clone(),
                verified: true,
                message: format!("Piano '{}' attivato e verificato con powercfg /getactivescheme.", active_name),
            });
        }

        let safe_name = crate::win_exec::escape_ps_single_quoted(target_name);
        let script = format!(
            r#"
$ErrorActionPreference = 'Stop'
$existing = powercfg /list | Select-String '{name}' | Select-Object -First 1
$guid = $null
if ($existing -and ($existing.Line -match '([0-9a-fA-F\-]{{36}})')) {{
  $guid = $Matches[1]
}} else {{
  $dup = powercfg -duplicatescheme e9a42b02-d5df-448d-aa00-03f14749eb61 2>&1 | Out-String
  if ($dup -match '([0-9a-fA-F\-]{{36}})') {{ $guid = $Matches[1] }}
}}
if (-not $guid) {{
  $dup = powercfg -duplicatescheme 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c 2>&1 | Out-String
  if ($dup -match '([0-9a-fA-F\-]{{36}})') {{ $guid = $Matches[1] }}
}}
if (-not $guid) {{
  $dup = powercfg -duplicatescheme {balanced} 2>&1 | Out-String
  if ($dup -match '([0-9a-fA-F\-]{{36}})') {{ $guid = $Matches[1] }}
}}
if (-not $guid) {{ throw "Impossibile creare schema {name}" }}
powercfg -changename $guid "{name}" "Piano competitivo CPU gestito da ApexPulse"
powercfg -setactive $guid
powercfg -setacvalueindex $guid SUB_PROCESSOR PROCTHROTTLEMIN 100
powercfg -setacvalueindex $guid SUB_PROCESSOR PROCTHROTTLEMAX 100
powercfg -setacvalueindex $guid SUB_PROCESSOR CPMINCORES 100
powercfg -setacvalueindex $guid SUB_PROCESSOR HETEROPOLICY 4
powercfg -setacvalueindex $guid SUB_PROCESSOR IDLEDISABLE {idle}
powercfg -setactive $guid
Write-Output $guid
"#,
            name = safe_name,
            balanced = BALANCED_SCHEME_GUID,
            idle = idle_disable,
        );

        let expected_guid = crate::win_exec::run_hidden_powershell_command(
            &script,
            &format!("apply_power_plan_{}", plan_id),
        )?;
        let expected_guid = expected_guid.trim().to_lowercase();
        let (active_guid, active_name) = read_active_power_scheme()?;
        if !expected_guid.is_empty() && !active_guid.eq_ignore_ascii_case(&expected_guid) {
            return Err(ApexError::Win32 {
                context: "verify_power_plan".into(),
                message: format!(
                    "Verifica powercfg /getactivescheme fallita: atteso {} ({}), attivo {} ({})",
                    expected_guid, target_name, active_guid, active_name
                ),
            });
        }

        Ok(PowerPlanApplyOutcome {
            plan_id: plan_id.into(),
            scheme_guid: active_guid,
            scheme_name: active_name.clone(),
            verified: true,
            message: format!(
                "Piano '{}' attivato in background e verificato con powercfg /getactivescheme.",
                active_name
            ),
        })
    }
    #[cfg(not(windows))]
    {
        let _ = plan_id;
        Err(ApexError::Win32 {
            context: "cmd_apply_power_plan".into(),
            message: "Configurazione power plan powercfg disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn apply_apexpulse_ultimate_plan(enable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        let outcome = if enable {
            apply_named_power_plan("fortnite_cash_cup")?
        } else {
            apply_named_power_plan("safe_default")?
        };

        Ok(vec![BackupEntry {
            entry_kind: "command".into(),
            key_path: "powercfg".into(),
            value_name: "ActivePowerPlan".into(),
            value_type: "GUID".into(),
            previous_value: Some(BALANCED_SCHEME_GUID.into()),
            applied_value: outcome.scheme_name,
            restore_command: Some(format!("powercfg -setactive {}", BALANCED_SCHEME_GUID)),
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Err(ApexError::Win32 {
            context: "cpu_apexpulse_ultimate_plan".into(),
            message: "Creazione piano powercfg ApexPulse Ultimate disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_cstates_and_throttling_reduced(enable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;

        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let subpath = r"SYSTEM\CurrentControlSet\Control\Power\PowerThrottling";
        let (key, _) = hklm.create_subkey(subpath)?;
        let prev: Option<u32> = key.get_value("PowerThrottlingOff").ok();
        let val: u32 = if enable { 1 } else { 0 };
        key.set_value("PowerThrottlingOff", &val)?;
        let read_back: u32 = key.get_value("PowerThrottlingOff").map_err(|e| ApexError::Registry(
            format!("Verifica PowerThrottlingOff fallita dopo la scrittura: {}", e)
        ))?;
        if read_back != val {
            return Err(ApexError::Registry(format!(
                "Verifica PowerThrottlingOff fallita: atteso {}, letto {}",
                val, read_back
            )));
        }

        let idle_val = if enable { "1" } else { "0" };
        let cmd = format!(
            "powercfg -setacvalueindex SCHEME_CURRENT SUB_PROCESSOR IDLEDISABLE {}; powercfg -setactive SCHEME_CURRENT",
            idle_val
        );
        crate::win_exec::run_hidden_powershell_command(&cmd, "cpu_cstates_throttle_reduced")?;

        Ok(vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: format!(r"HKLM\{}", subpath),
            value_name: "PowerThrottlingOff".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev.map(|v| v.to_string()),
            applied_value: val.to_string(),
            restore_command: Some(
                "powercfg -setacvalueindex SCHEME_CURRENT SUB_PROCESSOR IDLEDISABLE 0; powercfg -setactive SCHEME_CURRENT".into(),
            ),
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Err(ApexError::Win32 {
            context: "cpu_cstates_throttle_reduced".into(),
            message: "PowerThrottling / C-States disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_fortnite_ifeo_priority(enable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;

        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let subpath = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options\FortniteClient-Win64-Shipping.exe\PerfOptions";
        let (key, _) = hklm.create_subkey(subpath)?;
        let prev_cpu: Option<u32> = key.get_value("CpuPriorityClass").ok();
        let prev_io: Option<u32> = key.get_value("IoPriority").ok();

        if enable {
            key.set_value("CpuPriorityClass", &3u32)?;
            key.set_value("IoPriority", &3u32)?;
            let rb_cpu: u32 = key.get_value("CpuPriorityClass")?;
            let rb_io: u32 = key.get_value("IoPriority")?;
            if rb_cpu != 3 || rb_io != 3 {
                return Err(ApexError::Registry(
                    "Verifica IFEO PerfOptions Fortnite fallita dopo la scrittura.".into(),
                ));
            }
        } else {
            for name in ["CpuPriorityClass", "IoPriority"] {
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
                value_name: "CpuPriorityClass".into(),
                value_type: "REG_DWORD".into(),
                previous_value: prev_cpu.map(|v| v.to_string()),
                applied_value: if enable { "3".into() } else { "Default".into() },
                restore_command: None,
            },
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: format!(r"HKLM\{}", subpath),
                value_name: "IoPriority".into(),
                value_type: "REG_DWORD".into(),
                previous_value: prev_io.map(|v| v.to_string()),
                applied_value: if enable { "3".into() } else { "Default".into() },
                restore_command: None,
            },
        ])
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Err(ApexError::Win32 {
            context: "cpu_fortnite_ifeo_priority".into(),
            message: "Configurazione IFEO Fortnite disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_win32_priority_separation(enable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;

        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let (key, _) = hklm.create_subkey(r"SYSTEM\CurrentControlSet\Control\PriorityControl")?;
        let prev: Option<u32> = key.get_value("Win32PrioritySeparation").ok();
        let target: u32 = if enable { 38 } else { 2 };
        key.set_value("Win32PrioritySeparation", &target)?;
        let rb: u32 = key.get_value("Win32PrioritySeparation")?;
        if rb != target {
            return Err(ApexError::Registry(format!(
                "Verifica Win32PrioritySeparation fallita: atteso {}, letto {}",
                target, rb
            )));
        }

        Ok(vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: r"HKLM\SYSTEM\CurrentControlSet\Control\PriorityControl".into(),
            value_name: "Win32PrioritySeparation".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev.map(|v| v.to_string()),
            applied_value: target.to_string(),
            restore_command: None,
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Err(ApexError::Win32 {
            context: "cpu_win32_priority_separation".into(),
            message: "Win32PrioritySeparation disponibile solo su Windows 10/11.".into(),
        })
    }
}

/// Safely pins whitelisted background processes onto CPU E-cores (CPUs 12..15 = 0xF000),
/// or restores full 16-thread affinity (0xFFFF). Strictly excludes Fortnite and all Anti-Cheat engines.
pub fn move_background_processes_to_ecores(enable: bool) -> ApexResult<usize> {
    #[cfg(windows)]
    {
        use sysinfo::{ProcessesToUpdate, System};
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Threading::{
            OpenProcess, SetProcessAffinityMask, PROCESS_QUERY_INFORMATION, PROCESS_SET_INFORMATION,
        };

        let mut sys = System::new_all();
        sys.refresh_processes(ProcessesToUpdate::All, true);
        let mask: usize = if enable { 0xF000 } else { 0xFFFF };
        let mut adjusted = 0usize;

        for (pid, proc_info) in sys.processes() {
            let name_lower = proc_info.name().to_string_lossy().to_lowercase();
            if !is_safe_for_ecore_offload(&name_lower) {
                continue;
            }
            unsafe {
                if let Ok(handle) = OpenProcess(
                    PROCESS_SET_INFORMATION | PROCESS_QUERY_INFORMATION,
                    false,
                    pid.as_u32(),
                ) {
                    if SetProcessAffinityMask(handle, mask).is_ok() {
                        adjusted += 1;
                    }
                    let _ = CloseHandle(handle);
                }
            }
        }
        Ok(adjusted)
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Err(ApexError::Win32 {
            context: "cpu_ecore_background_offload".into(),
            message: "SetProcessAffinityMask E-Core 0xF000 disponibile solo su Windows 10/11.".into(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fortnite_and_anticheat_never_touched_by_ecore_offload() {
        assert!(!is_safe_for_ecore_offload("fortniteclient-win64-shipping.exe"));
        assert!(!is_safe_for_ecore_offload("easyanticheat_eos.exe"));
        assert!(!is_safe_for_ecore_offload("dwm.exe"));
        assert!(is_safe_for_ecore_offload("chrome.exe"));
        assert!(is_safe_for_ecore_offload("onedrive.exe"));
    }
}
