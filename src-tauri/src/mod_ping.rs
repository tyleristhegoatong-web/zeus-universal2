use crate::error::{ApexError, ApexResult};
use crate::models::BackupEntry;

pub fn set_nagle_disabled(disable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let root_path = r"SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces";
        let interfaces = hklm.open_subkey(root_path)?;
        let mut entries = Vec::new();
        let mut active_ifaces = 0usize;

        for sub in interfaces.enum_keys().flatten() {
            if let Ok(iface) = interfaces.create_subkey(&sub) {
                let key = iface.0;
                let has_ip: Result<String, _> = key.get_value("DhcpIPAddress");
                let has_static: Result<String, _> = key.get_value("IPAddress");
                let has_static_multi: Result<Vec<String>, _> = key.get_value("IPAddress");
                if has_ip.is_err() && has_static.is_err() && has_static_multi.is_err() {
                    continue;
                }
                active_ifaces += 1;
                let full = format!(r"HKLM\{}\{}", root_path, sub);
                for name in ["TcpAckFrequency", "TCPNoDelay", "TcpDelAckTicks"] {
                    let prev: Option<u32> = key.get_value(name).ok();
                    if disable {
                        let target = if name == "TcpDelAckTicks" { 0u32 } else { 1u32 };
                        key.set_value(name, &target)?;
                        let rb: u32 = key.get_value(name)?;
                        if rb != target {
                            return Err(ApexError::Registry(format!(
                                "Verifica Nagle fallita per {}\\{}: atteso {}, letto {}",
                                full, name, target, rb
                            )));
                        }
                        entries.push(BackupEntry {
                            entry_kind: "registry".into(),
                            key_path: full.clone(),
                            value_name: name.into(),
                            value_type: "REG_DWORD".into(),
                            previous_value: prev.map(|v| v.to_string()),
                            applied_value: target.to_string(),
                            restore_command: None,
                        });
                    } else {
                        match key.delete_value(name) {
                            Ok(()) => {}
                            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
                            Err(e) => return Err(e.into()),
                        }
                    }
                }
            }
        }
        if active_ifaces == 0 {
            return Err(ApexError::Win32 {
                context: "ping_disable_nagle".into(),
                message: "Nessuna interfaccia di rete con IPv4 attivo trovata nel registro.".into(),
            });
        }
        Ok(entries)
    }
    #[cfg(not(windows))]
    {
        let _ = disable;
        Err(ApexError::Win32 {
            context: "ping_disable_nagle".into(),
            message: "Disattivazione algoritmo Nagle disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_network_throttling_and_mmcss(optimize: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let subpath = r"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile";
        let (key, _) = hklm.create_subkey(subpath)?;

        let prev_nth: Option<u32> = key.get_value("NetworkThrottlingIndex").ok();
        let prev_sr: Option<u32> = key.get_value("SystemResponsiveness").ok();

        let target_nth: u32 = if optimize { 0xFFFF_FFFF } else { 10 };
        let target_sr: u32 = if optimize { 0 } else { 20 };
        key.set_value("NetworkThrottlingIndex", &target_nth)?;
        key.set_value("SystemResponsiveness", &target_sr)?;

        let rb_nth: u32 = key.get_value("NetworkThrottlingIndex")?;
        let rb_sr: u32 = key.get_value("SystemResponsiveness")?;
        if rb_nth != target_nth || rb_sr != target_sr {
            return Err(ApexError::Registry(
                "Verifica NetworkThrottlingIndex/SystemResponsiveness fallita dopo la scrittura.".into(),
            ));
        }

        Ok(vec![
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: format!(r"HKLM\{}", subpath),
                value_name: "NetworkThrottlingIndex".into(),
                value_type: "REG_DWORD".into(),
                previous_value: prev_nth.map(|v| v.to_string()),
                applied_value: target_nth.to_string(),
                restore_command: None,
            },
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: format!(r"HKLM\{}", subpath),
                value_name: "SystemResponsiveness".into(),
                value_type: "REG_DWORD".into(),
                previous_value: prev_sr.map(|v| v.to_string()),
                applied_value: target_sr.to_string(),
                restore_command: None,
            },
        ])
    }
    #[cfg(not(windows))]
    {
        let _ = optimize;
        Err(ApexError::Win32 {
            context: "ping_network_throttling_mmcss".into(),
            message: "NetworkThrottlingIndex e SystemResponsiveness disponibili solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_nic_low_latency_properties(optimize: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        let state = if optimize { "Disabled" } else { "Enabled" };
        let val = if optimize { "0" } else { "1" };
        let cmd = format!(
            "$nics = Get-NetAdapter -Physical | Where-Object {{ $_.Status -eq 'Up' }}; \
             if (-not $nics) {{ throw 'Nessuna scheda di rete fisica attiva rilevata.' }}; \
             $nics | ForEach-Object {{ \
               Set-NetAdapterAdvancedProperty -Name $_.Name -RegistryKeyword '*InterruptModeration' -RegistryValue '{v}' -ErrorAction SilentlyContinue; \
               Set-NetAdapterAdvancedProperty -Name $_.Name -RegistryKeyword '*EEE' -RegistryValue '{v}' -ErrorAction SilentlyContinue; \
               Set-NetAdapterAdvancedProperty -Name $_.Name -RegistryKeyword 'GreenEthernet' -RegistryValue '{v}' -ErrorAction SilentlyContinue; \
               Disable-NetAdapterPowerManagement -Name $_.Name -ErrorAction SilentlyContinue \
             }}",
            v = val
        );
        crate::win_exec::run_hidden_powershell_command(&cmd, "NIC Advanced Properties")?;
        Ok(vec![BackupEntry {
            entry_kind: "command".into(),
            key_path: "NetAdapter".into(),
            value_name: "NIC InterruptModeration/EEE/Power".into(),
            value_type: "POWERSHELL".into(),
            previous_value: Some("Enabled".into()),
            applied_value: state.into(),
            restore_command: Some(
                "Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' } | ForEach-Object { Set-NetAdapterAdvancedProperty -Name $_.Name -RegistryKeyword '*InterruptModeration' -RegistryValue '1' -ErrorAction SilentlyContinue; Set-NetAdapterAdvancedProperty -Name $_.Name -RegistryKeyword '*EEE' -RegistryValue '1' -ErrorAction SilentlyContinue }".into(),
            ),
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = optimize;
        Err(ApexError::Win32 {
            context: "ping_nic_interrupt_eee_power".into(),
            message: "Configurazione avanzata scheda di rete disponibile solo su Windows 10/11.".into(),
        })
    }
}
