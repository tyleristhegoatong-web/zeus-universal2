use crate::error::{ApexError, ApexResult};
use crate::models::BackupEntry;

/// Exact 40-byte MarkC Windows 10/11 1:1 Linear SmoothMouseXCurve / SmoothMouseYCurve tables
/// indexed by display DPI scaling (100%, 125%, 150%).
pub fn markc_linear_curves(scale_pct: u32) -> ([u8; 40], [u8; 40]) {
    let x_curve: [u8; 40] = [
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        0xC0, 0xCC, 0x0C, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x80, 0x99, 0x19, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x40, 0x66, 0x26, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x33, 0x33, 0x00, 0x00, 0x00, 0x00, 0x00,
    ];

    let y_curve: [u8; 40] = match scale_pct {
        125 => [
            0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x4C, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x98, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0xE4, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x30, 0x01, 0x00, 0x00, 0x00, 0x00,
        ],
        150 => [
            0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x5B, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0xB6, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x11, 0x01, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x6C, 0x01, 0x00, 0x00, 0x00, 0x00,
        ],
        _ => [
            0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x38, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x70, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0xA8, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0xE0, 0x00, 0x00, 0x00, 0x00, 0x00,
        ],
    };

    (x_curve, y_curve)
}

#[cfg(windows)]
fn default_windows_curves() -> ([u8; 40], [u8; 40]) {
    let x: [u8; 40] = [
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x15, 0x6e, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x40, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x29, 0xdc, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x28, 0x00, 0x00, 0x00, 0x00, 0x00,
    ];
    let y: [u8; 40] = [
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        0xfd, 0x11, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x24, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0xfc, 0x12, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0xc0, 0xbb, 0x01, 0x00, 0x00, 0x00, 0x00,
    ];
    (x, y)
}

pub fn set_enhance_pointer_precision(disable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let (key, _) = hkcu.create_subkey(r"Control Panel\Mouse")?;
        let mut entries = Vec::new();

        let targets = if disable {
            [("MouseSpeed", "0"), ("MouseThreshold1", "0"), ("MouseThreshold2", "0")]
        } else {
            [("MouseSpeed", "1"), ("MouseThreshold1", "6"), ("MouseThreshold2", "10")]
        };

        for (name, val) in targets {
            let prev: Option<String> = key.get_value(name).ok();
            key.set_value(name, &val)?;
            entries.push(BackupEntry {
                entry_kind: "registry".into(),
                key_path: r"HKCU\Control Panel\Mouse".into(),
                value_name: name.into(),
                value_type: "REG_SZ".into(),
                previous_value: prev,
                applied_value: val.into(),
                restore_command: None,
            });
        }
        Ok(entries)
    }
    #[cfg(not(windows))]
    {
        let _ = disable;
        Err(ApexError::Win32 {
            context: "kbm_epp_off".into(),
            message: "Modifica registro EPP disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn apply_markc_mouse_fix(enable: bool, scale_pct: u32) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::{HKEY_CURRENT_USER, REG_BINARY};
        use winreg::{RegKey, RegValue};
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let (key, _) = hkcu.create_subkey(r"Control Panel\Mouse")?;

        let prev_x = key.get_raw_value("SmoothMouseXCurve").ok().map(|v| hex::encode(v.bytes));
        let prev_y = key.get_raw_value("SmoothMouseYCurve").ok().map(|v| hex::encode(v.bytes));

        let (x_bytes, y_bytes) = if enable {
            markc_linear_curves(scale_pct)
        } else {
            default_windows_curves()
        };

        let x_val = RegValue {
            bytes: x_bytes.to_vec(),
            vtype: REG_BINARY,
        };
        let y_val = RegValue {
            bytes: y_bytes.to_vec(),
            vtype: REG_BINARY,
        };
        key.set_raw_value("SmoothMouseXCurve", &x_val)?;
        key.set_raw_value("SmoothMouseYCurve", &y_val)?;

        let rb_x = key.get_raw_value("SmoothMouseXCurve")?;
        let rb_y = key.get_raw_value("SmoothMouseYCurve")?;
        if rb_x.bytes != x_bytes || rb_y.bytes != y_bytes {
            return Err(ApexError::Registry(
                "Verifica SmoothMouseXCurve/YCurve fallita dopo la scrittura.".into(),
            ));
        }

        let x_hex = hex::encode(x_bytes);
        let y_hex = hex::encode(y_bytes);
        let (def_x, def_y) = default_windows_curves();
        let fallback_restore = format!(
            r#"reg add "HKCU\Control Panel\Mouse" /v SmoothMouseXCurve /t REG_BINARY /d {} /f; reg add "HKCU\Control Panel\Mouse" /v SmoothMouseYCurve /t REG_BINARY /d {} /f"#,
            hex::encode(def_x),
            hex::encode(def_y)
        );

        Ok(vec![
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: r"HKCU\Control Panel\Mouse".into(),
                value_name: "SmoothMouseXCurve".into(),
                value_type: "REG_BINARY".into(),
                previous_value: prev_x,
                applied_value: x_hex,
                restore_command: Some(fallback_restore.clone()),
            },
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: r"HKCU\Control Panel\Mouse".into(),
                value_name: "SmoothMouseYCurve".into(),
                value_type: "REG_BINARY".into(),
                previous_value: prev_y,
                applied_value: y_hex,
                restore_command: Some(fallback_restore),
            },
        ])
    }
    #[cfg(not(windows))]
    {
        let _ = (enable, scale_pct);
        Err(ApexError::Win32 {
            context: "kbm_markc_fix".into(),
            message: "Scrittura SmoothMouseCurve disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_mouse_queue_size(compact: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let (key, _) = hklm.create_subkey(r"SYSTEM\CurrentControlSet\Services\mouclass\Parameters")?;
        let prev: Option<u32> = key.get_value("MouseDataQueueSize").ok();
        let target: u32 = if compact { 16 } else { 100 };
        key.set_value("MouseDataQueueSize", &target)?;
        Ok(vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: r"HKLM\SYSTEM\CurrentControlSet\Services\mouclass\Parameters".into(),
            value_name: "MouseDataQueueSize".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev.map(|v| v.to_string()),
            applied_value: target.to_string(),
            restore_command: None,
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = compact;
        Err(ApexError::Win32 {
            context: "kbm_mouse_queue".into(),
            message: "Modifica MouseDataQueueSize disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_keyboard_queue_size(compact: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_LOCAL_MACHINE;
        use winreg::RegKey;
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let (key, _) = hklm.create_subkey(r"SYSTEM\CurrentControlSet\Services\kbdclass\Parameters")?;
        let prev: Option<u32> = key.get_value("KeyboardDataQueueSize").ok();
        let target: u32 = if compact { 16 } else { 100 };
        key.set_value("KeyboardDataQueueSize", &target)?;
        Ok(vec![BackupEntry {
            entry_kind: "registry".into(),
            key_path: r"HKLM\SYSTEM\CurrentControlSet\Services\kbdclass\Parameters".into(),
            value_name: "KeyboardDataQueueSize".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev.map(|v| v.to_string()),
            applied_value: target.to_string(),
            restore_command: None,
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = compact;
        Err(ApexError::Win32 {
            context: "kbm_keyboard_queue".into(),
            message: "Modifica KeyboardDataQueueSize disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_accessibility_keys_disabled(disable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let specs = if disable {
            [
                (r"Control Panel\Accessibility\StickyKeys", "506"),
                (r"Control Panel\Accessibility\Keyboard Response", "122"),
                (r"Control Panel\Accessibility\ToggleKeys", "58"),
            ]
        } else {
            [
                (r"Control Panel\Accessibility\StickyKeys", "510"),
                (r"Control Panel\Accessibility\Keyboard Response", "126"),
                (r"Control Panel\Accessibility\ToggleKeys", "62"),
            ]
        };

        let mut entries = Vec::new();
        for (subpath, val) in specs {
            let (key, _) = hkcu.create_subkey(subpath)?;
            let prev: Option<String> = key.get_value("Flags").ok();
            key.set_value("Flags", &val)?;
            entries.push(BackupEntry {
                entry_kind: "registry".into(),
                key_path: format!(r"HKCU\{}", subpath),
                value_name: "Flags".into(),
                value_type: "REG_SZ".into(),
                previous_value: prev,
                applied_value: val.into(),
                restore_command: None,
            });
        }
        Ok(entries)
    }
    #[cfg(not(windows))]
    {
        let _ = disable;
        Err(ApexError::Win32 {
            context: "kbm_accessibility_keys_off".into(),
            message: "Modifica Sticky/Filter/Toggle Keys disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_keyboard_repeat_max(enable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let (key, _) = hkcu.create_subkey(r"Control Panel\Keyboard")?;
        let prev_delay: Option<String> = key.get_value("KeyboardDelay").ok();
        let prev_speed: Option<String> = key.get_value("KeyboardSpeed").ok();

        let delay = if enable { "0" } else { "1" };
        let speed = "31";
        key.set_value("KeyboardDelay", &delay)?;
        key.set_value("KeyboardSpeed", &speed)?;

        Ok(vec![
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: r"HKCU\Control Panel\Keyboard".into(),
                value_name: "KeyboardDelay".into(),
                value_type: "REG_SZ".into(),
                previous_value: prev_delay,
                applied_value: delay.into(),
                restore_command: None,
            },
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: r"HKCU\Control Panel\Keyboard".into(),
                value_name: "KeyboardSpeed".into(),
                value_type: "REG_SZ".into(),
                previous_value: prev_speed,
                applied_value: speed.into(),
                restore_command: None,
            },
        ])
    }
    #[cfg(not(windows))]
    {
        let _ = enable;
        Err(ApexError::Win32 {
            context: "kbm_keyboard_repeat_max".into(),
            message: "Modifica velocità ripetizione tastiera disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn set_usb_selective_suspend_off(disable: bool) -> ApexResult<Vec<BackupEntry>> {
    #[cfg(windows)]
    {
        let val = if disable { "0" } else { "1" };
        let cmd = format!(
            "powercfg -setacvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 {}; \
             powercfg -setdcvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 {}; \
             powercfg -setactive SCHEME_CURRENT",
            val, val
        );
        crate::win_exec::run_hidden_powershell_command(&cmd, "powercfg USB selective suspend")?;
        Ok(vec![BackupEntry {
            entry_kind: "command".into(),
            key_path: "powercfg".into(),
            value_name: "USB Selective Suspend".into(),
            value_type: "POWERCFG".into(),
            previous_value: Some("1".into()),
            applied_value: val.into(),
            restore_command: Some(
                "powercfg -setacvalueindex SCHEME_CURRENT 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 1; powercfg -setactive SCHEME_CURRENT".into(),
            ),
        }])
    }
    #[cfg(not(windows))]
    {
        let _ = disable;
        Err(ApexError::Win32 {
            context: "kbm_polling_usb_no_suspend".into(),
            message: "Powercfg USB Selective Suspend disponibile solo su Windows 10/11.".into(),
        })
    }
}

pub fn clamp_kbm_delay_value(val: u32, min: u32, max: u32) -> u32 {
    val.clamp(min, max)
}

#[allow(clippy::too_many_arguments)]
pub fn apply_custom_kbm_delay(
    keyboard_delay: u32,
    keyboard_speed: u32,
    filter_keys: bool,
    filter_wait_ms: u32,
    filter_repeat_delay_ms: u32,
    filter_repeat_rate_ms: u32,
    filter_bounce_ms: u32,
    mouse_queue_size: u32,
    keyboard_queue_size: u32,
    mouse_hover_ms: u32,
    double_click_ms: u32,
    mouse_sensitivity: u32,
    epp_off: bool,
    markc_scale_pct: u32,
) -> ApexResult<Vec<BackupEntry>> {
    let kb_delay = clamp_kbm_delay_value(keyboard_delay, 0, 3);
    let kb_speed = clamp_kbm_delay_value(keyboard_speed, 0, 31);
    let fk_wait = clamp_kbm_delay_value(filter_wait_ms, 0, 100);
    let fk_delay = clamp_kbm_delay_value(filter_repeat_delay_ms, 80, 400);
    let fk_rate = clamp_kbm_delay_value(filter_repeat_rate_ms, 5, 60);
    let fk_bounce = clamp_kbm_delay_value(filter_bounce_ms, 0, 20);
    let mq = clamp_kbm_delay_value(mouse_queue_size, 12, 100);
    let kq = clamp_kbm_delay_value(keyboard_queue_size, 16, 100);
    let hover = clamp_kbm_delay_value(mouse_hover_ms, 0, 400);
    let dbl = clamp_kbm_delay_value(double_click_ms, 200, 900);
    let sens = clamp_kbm_delay_value(mouse_sensitivity, 1, 20);

    #[cfg(windows)]
    {
        use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
        use winreg::RegKey;

        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
        let mut entries = Vec::new();

        // HKCU Keyboard Delay & Speed
        let (kb_key, _) = hkcu.create_subkey(r"Control Panel\Keyboard")?;
        for (name, target) in [
            ("KeyboardDelay", kb_delay.to_string()),
            ("KeyboardSpeed", kb_speed.to_string()),
        ] {
            let prev: Option<String> = kb_key.get_value(name).ok();
            kb_key.set_value(name, &target)?;
            entries.push(BackupEntry {
                entry_kind: "registry".into(),
                key_path: r"HKCU\Control Panel\Keyboard".into(),
                value_name: name.into(),
                value_type: "REG_SZ".into(),
                previous_value: prev,
                applied_value: target,
                restore_command: None,
            });
        }

        // HKCU FilterKeys Precision Repeat
        let (fk_key, _) = hkcu.create_subkey(r"Control Panel\Accessibility\Keyboard Response")?;
        let fk_flags = if filter_keys { "59" } else { "122" };
        for (name, target) in [
            ("Flags", fk_flags.to_string()),
            ("DelayBeforeAcceptance", fk_wait.to_string()),
            ("AutoRepeatDelay", fk_delay.to_string()),
            ("AutoRepeatRate", fk_rate.to_string()),
            ("BounceTime", fk_bounce.to_string()),
        ] {
            let prev: Option<String> = fk_key.get_value(name).ok();
            fk_key.set_value(name, &target)?;
            entries.push(BackupEntry {
                entry_kind: "registry".into(),
                key_path: r"HKCU\Control Panel\Accessibility\Keyboard Response".into(),
                value_name: name.into(),
                value_type: "REG_SZ".into(),
                previous_value: prev,
                applied_value: target,
                restore_command: None,
            });
        }

        // HKCU Mouse Hover, DoubleClick, Sensitivity
        let (mouse_key, _) = hkcu.create_subkey(r"Control Panel\Mouse")?;
        for (name, target) in [
            ("MouseHoverTime", hover.to_string()),
            ("DoubleClickSpeed", dbl.to_string()),
            ("MouseSensitivity", sens.to_string()),
        ] {
            let prev: Option<String> = mouse_key.get_value(name).ok();
            mouse_key.set_value(name, &target)?;
            entries.push(BackupEntry {
                entry_kind: "registry".into(),
                key_path: r"HKCU\Control Panel\Mouse".into(),
                value_name: name.into(),
                value_type: "REG_SZ".into(),
                previous_value: prev,
                applied_value: target,
                restore_command: None,
            });
        }

        entries.extend(set_enhance_pointer_precision(epp_off)?);
        entries.extend(apply_markc_mouse_fix(true, markc_scale_pct)?);

        // HKLM Queue sizes (mouclass / kbdclass)
        let (mou_key, _) = hklm.create_subkey(r"SYSTEM\CurrentControlSet\Services\mouclass\Parameters")?;
        let prev_mq: Option<u32> = mou_key.get_value("MouseDataQueueSize").ok();
        mou_key.set_value("MouseDataQueueSize", &mq)?;
        entries.push(BackupEntry {
            entry_kind: "registry".into(),
            key_path: r"HKLM\SYSTEM\CurrentControlSet\Services\mouclass\Parameters".into(),
            value_name: "MouseDataQueueSize".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev_mq.map(|v| v.to_string()),
            applied_value: mq.to_string(),
            restore_command: None,
        });

        let (kbd_key, _) = hklm.create_subkey(r"SYSTEM\CurrentControlSet\Services\kbdclass\Parameters")?;
        let prev_kq: Option<u32> = kbd_key.get_value("KeyboardDataQueueSize").ok();
        kbd_key.set_value("KeyboardDataQueueSize", &kq)?;
        entries.push(BackupEntry {
            entry_kind: "registry".into(),
            key_path: r"HKLM\SYSTEM\CurrentControlSet\Services\kbdclass\Parameters".into(),
            value_name: "KeyboardDataQueueSize".into(),
            value_type: "REG_DWORD".into(),
            previous_value: prev_kq.map(|v| v.to_string()),
            applied_value: kq.to_string(),
            restore_command: None,
        });

        Ok(entries)
    }

    #[cfg(not(windows))]
    {
        let _ = (
            kb_delay,
            kb_speed,
            filter_keys,
            fk_wait,
            fk_delay,
            fk_rate,
            fk_bounce,
            mq,
            kq,
            hover,
            dbl,
            sens,
            epp_off,
            markc_scale_pct,
        );
        Err(ApexError::Win32 {
            context: "apply_custom_kbm_delay".into(),
            message: "Configurazione personalizzata Delay Mouse & Tastiera disponibile solo su Windows 10/11.".into(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn markc_curves_always_40_bytes_and_distinct_per_scale() {
        let (x100, y100) = markc_linear_curves(100);
        let (_, y125) = markc_linear_curves(125);
        let (_, y150) = markc_linear_curves(150);
        assert_eq!(x100.len(), 40);
        assert_eq!(y100.len(), 40);
        assert_ne!(y100, y125);
        assert_ne!(y125, y150);
    }

    #[test]
    fn custom_kbm_delay_clamping_is_bounded() {
        assert_eq!(clamp_kbm_delay_value(99, 0, 3), 3);
        assert_eq!(clamp_kbm_delay_value(2, 5, 60), 5);
        assert_eq!(clamp_kbm_delay_value(16, 12, 100), 16);
    }
}
