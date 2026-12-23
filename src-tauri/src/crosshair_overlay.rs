use crate::error::{ApexError, ApexResult};
use crate::models::CrosshairOverlayConfig;
use tauri::{AppHandle, Manager};

pub fn apply_overlay_visibility(app: &AppHandle, config: &CrosshairOverlayConfig) -> ApexResult<()> {
    let window = app
        .get_webview_window("crosshair_overlay")
        .ok_or_else(|| ApexError::NotFound("Finestra crosshair_overlay non inizializzata.".into()))?;

    window
        .set_ignore_cursor_events(true)
        .map_err(|e| ApexError::Tauri(e.to_string()))?;

    window
        .set_always_on_top(true)
        .map_err(|e| ApexError::Tauri(e.to_string()))?;

    #[cfg(windows)]
    {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{
            GetWindowLongW, SetWindowLongW, GWL_EXSTYLE, WS_EX_LAYERED, WS_EX_NOACTIVATE,
            WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
        };
        if let Ok(hwnd_raw) = window.hwnd() {
            unsafe {
                let hwnd = HWND(hwnd_raw.0);
                let ex = GetWindowLongW(hwnd, GWL_EXSTYLE);
                let next = ex
                    | WS_EX_LAYERED.0 as i32
                    | WS_EX_TRANSPARENT.0 as i32
                    | WS_EX_NOACTIVATE.0 as i32
                    | WS_EX_TOOLWINDOW.0 as i32;
                SetWindowLongW(hwnd, GWL_EXSTYLE, next);
            }
        }
    }

    if config.enabled {
        window.show().map_err(|e| ApexError::Tauri(e.to_string()))?;
    } else {
        window.hide().map_err(|e| ApexError::Tauri(e.to_string()))?;
    }

    Ok(())
}

pub fn toggle_overlay(app: &AppHandle) -> ApexResult<bool> {
    let window = app
        .get_webview_window("crosshair_overlay")
        .ok_or_else(|| ApexError::NotFound("Finestra crosshair_overlay non trovata.".into()))?;
    let visible = window
        .is_visible()
        .map_err(|e| ApexError::Tauri(e.to_string()))?;
    if visible {
        window.hide().map_err(|e| ApexError::Tauri(e.to_string()))?;
        Ok(false)
    } else {
        window
            .set_ignore_cursor_events(true)
            .map_err(|e| ApexError::Tauri(e.to_string()))?;
        window.show().map_err(|e| ApexError::Tauri(e.to_string()))?;
        Ok(true)
    }
}
