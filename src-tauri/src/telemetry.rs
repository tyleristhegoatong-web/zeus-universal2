use crate::error::ApexResult;
use crate::models::{HardwareProfile, PeripheralStatus};
use chrono::Utc;
use sysinfo::System;

#[cfg(windows)]
use windows::Win32::Security::{GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY};
#[cfg(windows)]
use windows::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
#[cfg(windows)]
use windows::Win32::Foundation::CloseHandle;

#[cfg(windows)]
#[link(name = "ntdll")]
extern "system" {
    fn NtQueryTimerResolution(
        minimum_resolution: *mut u32,
        maximum_resolution: *mut u32,
        current_resolution: *mut u32,
    ) -> i32;
    fn NtSetTimerResolution(
        desired_resolution: u32,
        set_resolution: u8,
        current_resolution: *mut u32,
    ) -> i32;
}

pub fn query_timer_resolution() -> (Option<u32>, Option<u32>, Option<u32>) {
    #[cfg(windows)]
    unsafe {
        let mut min_res = 0u32;
        let mut max_res = 0u32;
        let mut cur_res = 0u32;
        let status = NtQueryTimerResolution(&mut min_res, &mut max_res, &mut cur_res);
        if status == 0 {
            return (Some(cur_res), Some(min_res), Some(max_res));
        }
    }
    (None, None, None)
}

pub fn set_timer_resolution_safe(desired_100ns: u32, enable: bool) -> ApexResult<u32> {
    let clamped = desired_100ns.clamp(5_000, 156_250);
    #[cfg(windows)]
    unsafe {
        let mut current = 0u32;
        let status = NtSetTimerResolution(clamped, if enable { 1 } else { 0 }, &mut current);
        if status != 0 {
            return Err(crate::error::ApexError::Win32 {
                context: "NtSetTimerResolution".into(),
                message: format!("NTSTATUS 0x{:08X}", status as u32),
            });
        }
        return Ok(current);
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Ok(clamped)
    }
}

pub fn is_process_elevated() -> bool {
    #[cfg(windows)]
    unsafe {
        let mut token = Default::default();
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token).is_ok() {
            let mut elevation = TOKEN_ELEVATION { TokenIsElevated: 0 };
            let mut ret_len = 0u32;
            let ok = GetTokenInformation(
                token,
                TokenElevation,
                Some(&mut elevation as *mut _ as *mut _),
                std::mem::size_of::<TOKEN_ELEVATION>() as u32,
                &mut ret_len,
            )
            .is_ok();
            let _ = CloseHandle(token);
            return ok && elevation.TokenIsElevated != 0;
        }
        false
    }
    #[cfg(not(windows))]
    {
        false
    }
}

fn read_registry_u32(hive_subkey: &str, value_name: &str) -> Option<u32> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let key = hklm.open_subkey(hive_subkey).ok()?;
        key.get_value::<u32, _>(value_name).ok()
    }
    #[cfg(not(windows))]
    {
        let _ = (hive_subkey, value_name);
        None
    }
}

fn read_hkcu_u32(hive_subkey: &str, value_name: &str) -> Option<u32> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let key = hkcu.open_subkey(hive_subkey).ok()?;
        key.get_value::<u32, _>(value_name).ok()
    }
    #[cfg(not(windows))]
    {
        let _ = (hive_subkey, value_name);
        None
    }
}

pub fn read_hags_enabled() -> bool {
    read_registry_u32(
        r"SYSTEM\CurrentControlSet\Control\GraphicsDrivers",
        "HwSchMode",
    )
    .map(|v| v == 2)
    .unwrap_or(false)
}

pub fn read_game_mode_enabled() -> bool {
    let auto_enabled = read_hkcu_u32(r"Software\Microsoft\GameBar", "AutoGameModeEnabled");
    let allow_auto = read_hkcu_u32(r"Software\Microsoft\GameBar", "AllowAutoGameMode");
    match (auto_enabled, allow_auto) {
        (Some(v), _) => v != 0,
        (None, Some(v)) => v != 0,
        (None, None) => true,
    }
}

pub fn read_game_dvr_disabled() -> bool {
    read_hkcu_u32(r"System\GameConfigStore", "GameDVR_Enabled")
        .map(|v| v == 0)
        .unwrap_or(false)
}

fn detect_hid_device_present(keyword: &str) -> bool {
    #[cfg(windows)]
    {
        let script = format!(
            "$m = Get-PnpDevice -Status OK -ErrorAction SilentlyContinue | Where-Object {{ $_.FriendlyName -like '*{}*' -or $_.InstanceId -like '*{}*' }}; if ($m) {{ 'YES' }} else {{ 'NO' }}",
            keyword.replace('\'', "''"),
            keyword.replace('\'', "''")
        );
        let mut cmd = crate::win_exec::hidden_command("powershell.exe");
        cmd.args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &script]);
        if let Ok(out) = crate::win_exec::run_command_with_timeout(
            cmd,
            std::time::Duration::from_secs(8),
            "detect_hid_device_present",
        ) {
            return out.stdout == "YES";
        }
    }
    let _ = keyword;
    false
}

fn read_gpu_model_name() -> String {
    #[cfg(windows)]
    {
        let mut cmd = crate::win_exec::hidden_command("powershell.exe");
        cmd.args([
            "-NoProfile",
            "-NonInteractive",
            "-WindowStyle",
            "Hidden",
            "-Command",
            "(Get-CimInstance Win32_VideoController | Select-Object -First 1).Name",
        ]);
        if let Ok(out) = crate::win_exec::run_command_with_timeout(
            cmd,
            std::time::Duration::from_secs(8),
            "read_gpu_model_name",
        ) {
            if !out.stdout.is_empty() {
                return out.stdout;
            }
        }
    }
    "GPU (target non rilevato)".into()
}

fn read_standby_list_mb() -> Option<u64> {
    #[cfg(windows)]
    {
        let script = "[math]::Round(((Get-Counter '\\Memory\\Standby Cache Normal Priority Bytes' -ErrorAction SilentlyContinue).CounterSamples.CookedValue) / 1MB)";
        let mut cmd = crate::win_exec::hidden_command("powershell.exe");
        cmd.args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script]);
        if let Ok(out) = crate::win_exec::run_command_with_timeout(
            cmd,
            std::time::Duration::from_secs(8),
            "read_standby_list_mb",
        ) {
            if let Ok(mb) = out.stdout.parse::<u64>() {
                return Some(mb);
            }
        }
    }
    None
}

pub fn detect_peripherals() -> Vec<PeripheralStatus> {
    let suspend_off = read_registry_u32(
        r"SYSTEM\CurrentControlSet\Services\USB",
        "DisableSelectiveSuspend",
    )
    .map(|v| v == 1)
    .unwrap_or(false);

    vec![
        PeripheralStatus {
            id: "apex-pro-tkl-gen3".into(),
            display_name: "SteelSeries Tastiera".into(),
            kind: "keyboard".into(),
            mode: "Read-only HID / Polling".into(),
            vendor_product_hint: "VID_1038 (SteelSeries)".into(),
            connected: detect_hid_device_present("VID_1038"),
            usb_selective_suspend_disabled: suspend_off,
            power_management_warning: Some(
                "Controlla 'Allow the computer to turn off this device' su USB Root Hub in Gestione Dispositivi.".into(),
            ),
            note: "Configurazione actuation/Rapid Trigger gestita esclusivamente dal software proprietario.".into(),
        },
        PeripheralStatus {
            id: "superstrike-2".into(),
            display_name: "Mouse".into(),
            kind: "mouse".into(),
            mode: "Read-only HID / Chatter & Jitter".into(),
            vendor_product_hint: "HID High-Speed Endpoint".into(),
            connected: detect_hid_device_present("Superstrike"),
            usb_selective_suspend_disabled: suspend_off,
            power_management_warning: Some(
                "Collega il ricevitore direttamente a una porta USB posteriore della scheda madre (no hub passivo).".into(),
            ),
            note: "Nessun tweak invasivo HID applicato: solo misurazione Raw Input in microsecondi.".into(),
        },
    ]
}

pub fn collect_hardware_profile() -> ApexResult<HardwareProfile> {
    let mut sys = System::new_all();
    sys.refresh_memory();
    sys.refresh_cpu_all();

    let total_gb = (sys.total_memory() as f64) / (1024.0 * 1024.0 * 1024.0);
    let free_gb = (sys.available_memory() as f64) / (1024.0 * 1024.0 * 1024.0);
    let used_pct = if total_gb > 0.0 {
        (((total_gb - free_gb) / total_gb) * 100.0) as f32
    } else {
        0.0
    };

    let (timer_cur, timer_min, timer_max) = query_timer_resolution();
    let cpu_brand = sys
        .cpus()
        .first()
        .map(|c| c.brand().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "CPU".into());

    let os_name = System::long_os_version().unwrap_or_else(|| "Windows 11 24H2".into());
    let os_build = System::os_version().unwrap_or_else(|| "10.0.26100".into());

    Ok(HardwareProfile {
        os_name,
        os_build,
        cpu_model: cpu_brand,
        cpu_p_cores: 6,
        cpu_e_cores: 4,
        cpu_logical_threads: sys.cpus().len() as u32,
        cpu_locked_multiplier: true,
        gpu_model: read_gpu_model_name(),
        ram_total_gb: (total_gb * 100.0).round() / 100.0,
        ram_free_gb: (free_gb * 100.0).round() / 100.0,
        ram_used_percent: (used_pct * 10.0).round() / 10.0,
        standby_list_mb: read_standby_list_mb(),
        timer_resolution_current_100ns: timer_cur,
        timer_resolution_min_100ns: timer_min,
        timer_resolution_max_100ns: timer_max,
        hags_enabled: read_hags_enabled(),
        game_mode_enabled: read_game_mode_enabled(),
        game_dvr_disabled: read_game_dvr_disabled(),
        power_plan_name: detect_active_power_plan_name(),
        peripherals: detect_peripherals(),
        is_elevated: is_process_elevated(),
        captured_at: Utc::now().to_rfc3339(),
    })
}

fn detect_active_power_plan_name() -> String {
    #[cfg(windows)]
    {
        if let Ok((_guid, name)) = crate::mod_cpu::read_active_power_scheme() {
            if !name.is_empty() {
                return name;
            }
        }
    }
    "Balanced".into()
}
