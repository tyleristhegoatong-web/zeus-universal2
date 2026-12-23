use crate::error::{ApexError, ApexResult};
use crate::models::BackupEntry;

/// Structured representation of a static registry mutation parsed from a `reg add` / `reg delete` statement.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RegOp {
    Set {
        key_path: String,
        value_name: String,
        value_type: String,
        data: String,
    },
    DeleteValue {
        key_path: String,
        value_name: String,
    },
    DeleteKey {
        key_path: String,
    },
}

impl RegOp {
    /// Stable conflict key used to determine whether two tweaks write the same registry slot.
    pub fn conflict_key(&self) -> (String, String) {
        match self {
            RegOp::Set {
                key_path,
                value_name,
                ..
            }
            | RegOp::DeleteValue {
                key_path,
                value_name,
            } => (key_path.to_ascii_lowercase(), value_name.to_ascii_lowercase()),
            RegOp::DeleteKey { key_path } => (key_path.to_ascii_lowercase(), "*".into()),
        }
    }
}

/// Splits a PowerShell/batch command string on `;` while respecting single and double quotes.
/// Handles values like `"SwapEffectUpgradeEnable=1;VRROptimizeEnable=1;"` without corrupting them.
pub fn split_statements_quote_aware(script: &str) -> Vec<String> {
    let mut parts = Vec::new();
    let mut current = String::new();
    let mut in_single = false;
    let mut in_double = false;
    let mut chars = script.chars().peekable();

    while let Some(c) = chars.next() {
        match c {
            '\'' if !in_double => {
                in_single = !in_single;
                current.push(c);
            }
            '"' if !in_single => {
                in_double = !in_double;
                current.push(c);
            }
            '`' if in_double => {
                current.push(c);
                if let Some(next) = chars.next() {
                    current.push(next);
                }
            }
            ';' if !in_single && !in_double => {
                let trimmed = current.trim();
                if !trimmed.is_empty() {
                    parts.push(trimmed.to_string());
                }
                current.clear();
            }
            _ => current.push(c),
        }
    }

    let trimmed = current.trim();
    if !trimmed.is_empty() {
        parts.push(trimmed.to_string());
    }
    parts
}

fn is_supported_hive(key_path: &str) -> bool {
    let upper = key_path.to_ascii_uppercase();
    upper.starts_with("HKLM\\")
        || upper.starts_with("HKCU\\")
        || upper.starts_with("HKU\\")
        || upper.starts_with("HKCR\\")
        || upper.starts_with("HKEY_LOCAL_MACHINE\\")
        || upper.starts_with("HKEY_CURRENT_USER\\")
        || upper.starts_with("HKEY_USERS\\")
        || upper.starts_with("HKEY_CLASSES_ROOT\\")
}

/// Tokenizes a single `reg add` / `reg delete` command respecting double quotes.
fn tokenize_reg_cmd(stmt: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut current = String::new();
    let mut in_quotes = false;
    let mut saw_token = false;

    for c in stmt.chars() {
        match c {
            '"' => {
                in_quotes = !in_quotes;
                saw_token = true;
            }
            ch if ch.is_whitespace() && !in_quotes => {
                if saw_token {
                    tokens.push(current.clone());
                    current.clear();
                    saw_token = false;
                }
            }
            _ => {
                current.push(c);
                saw_token = true;
            }
        }
    }
    if saw_token {
        tokens.push(current);
    }
    tokens
}

/// Parses a single static `reg add` or `reg delete` statement into a `RegOp`.
/// Returns `None` if the statement contains PowerShell variables (`$`), piping (`|`), or unsupported syntax.
pub fn parse_reg_op(stmt: &str) -> Option<RegOp> {
    let trimmed = stmt.trim();
    if trimmed.contains('$') || trimmed.contains('|') || trimmed.contains("2>") {
        return None;
    }

    let tokens = tokenize_reg_cmd(trimmed);
    if tokens.len() < 3 {
        return None;
    }
    if !tokens[0].eq_ignore_ascii_case("reg") && !tokens[0].eq_ignore_ascii_case("reg.exe") {
        return None;
    }

    let subcmd = tokens[1].to_ascii_lowercase();
    let key_path = tokens[2].clone();
    if !is_supported_hive(&key_path) {
        return None;
    }

    if subcmd == "add" {
        let mut value_name: Option<String> = None;
        let mut value_type = "REG_SZ".to_string();
        let mut data: Option<String> = None;
        let mut i = 3;
        while i < tokens.len() {
            let flag = tokens[i].to_ascii_lowercase();
            match flag.as_str() {
                "/v" => {
                    value_name = Some(tokens.get(i + 1)?.clone());
                    i += 2;
                }
                "/ve" => {
                    value_name = Some(String::new());
                    i += 1;
                }
                "/t" => {
                    value_type = tokens.get(i + 1)?.to_ascii_uppercase();
                    i += 2;
                }
                "/d" => {
                    data = Some(tokens.get(i + 1)?.clone());
                    i += 2;
                }
                "/f" => {
                    i += 1;
                }
                _ => return None,
            }
        }
        let valid_type = matches!(
            value_type.as_str(),
            "REG_SZ" | "REG_EXPAND_SZ" | "REG_DWORD" | "REG_QWORD" | "REG_BINARY"
        );
        if !valid_type {
            return None;
        }
        Some(RegOp::Set {
            key_path,
            value_name: value_name?,
            value_type,
            data: data?,
        })
    } else if subcmd == "delete" {
        let mut value_name: Option<String> = None;
        let mut i = 3;
        while i < tokens.len() {
            let flag = tokens[i].to_ascii_lowercase();
            match flag.as_str() {
                "/v" => {
                    value_name = Some(tokens.get(i + 1)?.clone());
                    i += 2;
                }
                "/ve" => {
                    value_name = Some(String::new());
                    i += 1;
                }
                "/f" => {
                    i += 1;
                }
                _ => return None,
            }
        }
        match value_name {
            Some(name) => Some(RegOp::DeleteValue {
                key_path,
                value_name: name,
            }),
            None => Some(RegOp::DeleteKey { key_path }),
        }
    } else {
        None
    }
}

/// Returns `true` if a statement is only a descriptive `Write-Host` hint (no system mutation needed).
pub fn is_noop_write_host(stmt: &str) -> bool {
    let trimmed = stmt.trim();
    trimmed.len() >= 10 && trimmed[..10].eq_ignore_ascii_case("write-host")
}

/// Parses a full tweak command string into:
/// - `reg_ops`: static `reg add` / `reg delete` operations that execute natively via `winreg`
/// - `external_stmts`: remaining commands (`powercfg`, `sc`, `schtasks`, `bcdedit`, `netsh`, PowerShell)
/// - `has_powercfg`: true if any external statement touches `powercfg`
/// - `info_only`: true if the entire command was just `Write-Host` hints
#[derive(Debug, Clone, Default)]
pub struct DecomposedCommand {
    pub reg_ops: Vec<RegOp>,
    pub external_stmts: Vec<String>,
    pub has_powercfg: bool,
    pub info_only: bool,
}

pub fn decompose_tweak_command(cmd: &str) -> DecomposedCommand {
    let stmts = split_statements_quote_aware(cmd);
    let mut out = DecomposedCommand::default();
    if stmts.is_empty() {
        out.info_only = true;
        return out;
    }

    // If the command has PowerShell control structures (`ForEach-Object`, `if (`, `{`, `}`),
    // keep the entire command intact for the single batched PowerShell script.
    let has_ps_block = cmd.contains('{') || cmd.contains('}') || cmd.contains("$(");
    if has_ps_block {
        let lower = cmd.to_ascii_lowercase();
        out.has_powercfg = lower.contains("powercfg");
        out.external_stmts.push(cmd.trim().to_string());
        return out;
    }

    let mut only_write_host = true;
    for stmt in stmts {
        if is_noop_write_host(&stmt) {
            continue;
        }
        only_write_host = false;
        if let Some(op) = parse_reg_op(&stmt) {
            out.reg_ops.push(op);
        } else {
            let lower = stmt.to_ascii_lowercase();
            // Strip redundant intermediate `powercfg -setactive SCHEME_CURRENT` calls;
            // the batch runner issues ONE single flush at the end.
            let is_redundant_setactive = lower.contains("powercfg")
                && lower.contains("setactive")
                && lower.contains("scheme_current");
            if is_redundant_setactive {
                out.has_powercfg = true;
            } else {
                if lower.contains("powercfg") {
                    out.has_powercfg = true;
                }
                out.external_stmts.push(stmt);
            }
        }
    }

    if only_write_host && out.reg_ops.is_empty() && out.external_stmts.is_empty() {
        out.info_only = true;
    }
    out
}

/// Parses a `u32` from decimal or `0x`-prefixed hex strings.
pub fn parse_dword(raw: &str) -> ApexResult<u32> {
    let s = raw.trim();
    if let Some(hex) = s.strip_prefix("0x").or_else(|| s.strip_prefix("0X")) {
        u32::from_str_radix(hex, 16)
            .map_err(|e| ApexError::Validation(format!("Valore DWORD hex '{}' non valido: {}", s, e)))
    } else {
        s.parse::<u32>()
            .map_err(|e| ApexError::Validation(format!("Valore DWORD '{}' non valido: {}", s, e)))
    }
}

/// Parses a `u64` from decimal or `0x`-prefixed hex strings.
pub fn parse_qword(raw: &str) -> ApexResult<u64> {
    let s = raw.trim();
    if let Some(hex) = s.strip_prefix("0x").or_else(|| s.strip_prefix("0X")) {
        u64::from_str_radix(hex, 16)
            .map_err(|e| ApexError::Validation(format!("Valore QWORD hex '{}' non valido: {}", s, e)))
    } else {
        s.parse::<u64>()
            .map_err(|e| ApexError::Validation(format!("Valore QWORD '{}' non valido: {}", s, e)))
    }
}

/// Parses hex string like `9012038010000000` (REG_BINARY format used by `reg add /t REG_BINARY /d ...`).
pub fn parse_reg_binary(raw: &str) -> ApexResult<Vec<u8>> {
    let cleaned: String = raw
        .chars()
        .filter(|c| !c.is_whitespace() && *c != ',' && *c != '-')
        .collect();
    if cleaned.is_empty() {
        return Ok(Vec::new());
    }
    if cleaned.len() % 2 != 0 {
        return Err(ApexError::Validation(format!(
            "Valore REG_BINARY lunghezza dispari: '{}'",
            raw
        )));
    }
    hex::decode(&cleaned)
        .map_err(|e| ApexError::Validation(format!("Valore REG_BINARY '{}' non valido: {}", raw, e)))
}

#[cfg(windows)]
fn open_hive_and_subpath(key_path: &str) -> Option<(winreg::RegKey, &str)> {
    use winreg::enums::{HKEY_CLASSES_ROOT, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, HKEY_USERS};
    use winreg::RegKey;

    if let Some(rest) = key_path.strip_prefix("HKLM\\") {
        Some((RegKey::predef(HKEY_LOCAL_MACHINE), rest))
    } else if let Some(rest) = key_path.strip_prefix("HKEY_LOCAL_MACHINE\\") {
        Some((RegKey::predef(HKEY_LOCAL_MACHINE), rest))
    } else if let Some(rest) = key_path.strip_prefix("HKCU\\") {
        Some((RegKey::predef(HKEY_CURRENT_USER), rest))
    } else if let Some(rest) = key_path.strip_prefix("HKEY_CURRENT_USER\\") {
        Some((RegKey::predef(HKEY_CURRENT_USER), rest))
    } else if let Some(rest) = key_path.strip_prefix("HKU\\") {
        Some((RegKey::predef(HKEY_USERS), rest))
    } else if let Some(rest) = key_path.strip_prefix("HKEY_USERS\\") {
        Some((RegKey::predef(HKEY_USERS), rest))
    } else if let Some(rest) = key_path.strip_prefix("HKCR\\") {
        Some((RegKey::predef(HKEY_CLASSES_ROOT), rest))
    } else if let Some(rest) = key_path.strip_prefix("HKEY_CLASSES_ROOT\\") {
        Some((RegKey::predef(HKEY_CLASSES_ROOT), rest))
    } else {
        None
    }
}

/// Reads the live Windows registry value directly via `winreg` (zero PowerShell / reg.exe).
pub fn read_reg_value_native(key_path: &str, value_name: &str, value_type: &str) -> Option<String> {
    #[cfg(windows)]
    {
        let (root, subpath) = open_hive_and_subpath(key_path)?;
        let key = root.open_subkey(subpath).ok()?;
        match value_type.to_ascii_uppercase().as_str() {
            "REG_DWORD" => key.get_value::<u32, _>(value_name).ok().map(|v| v.to_string()),
            "REG_QWORD" => key.get_value::<u64, _>(value_name).ok().map(|v| v.to_string()),
            "REG_BINARY" => key
                .get_raw_value(value_name)
                .ok()
                .map(|rv| hex::encode(&rv.bytes)),
            _ => key.get_value::<String, _>(value_name).ok(),
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (key_path, value_name, value_type);
        None
    }
}

/// Executes a single `RegOp` directly via `winreg` (no PowerShell, no `reg.exe`).
pub fn apply_reg_op_native(op: &RegOp) -> ApexResult<()> {
    #[cfg(windows)]
    {
        use winreg::enums::RegType;
        use winreg::RegValue;

        match op {
            RegOp::Set {
                key_path,
                value_name,
                value_type,
                data,
            } => {
                let (root, subpath) = open_hive_and_subpath(key_path).ok_or_else(|| {
                    ApexError::Registry(format!("Hive non supportato: {}", key_path))
                })?;
                let (key, _) = root.create_subkey(subpath).map_err(|e| ApexError::Win32 {
                    context: format!("create_subkey {}", key_path),
                    message: e.to_string(),
                })?;
                let write_res = match value_type.to_ascii_uppercase().as_str() {
                    "REG_DWORD" => {
                        let num = parse_dword(data)?;
                        key.set_value(value_name, &num)
                    }
                    "REG_QWORD" => {
                        let num = parse_qword(data)?;
                        key.set_value(value_name, &num)
                    }
                    "REG_BINARY" => {
                        let bytes = parse_reg_binary(data)?;
                        let rv = RegValue {
                            bytes,
                            vtype: RegType::REG_BINARY,
                        };
                        key.set_raw_value(value_name, &rv)
                    }
                    "REG_EXPAND_SZ" => {
                        // Encode UTF-16LE with trailing NUL for REG_EXPAND_SZ.
                        let mut bytes = Vec::with_capacity((data.len() + 1) * 2);
                        for unit in data.encode_utf16() {
                            bytes.extend_from_slice(&unit.to_le_bytes());
                        }
                        bytes.extend_from_slice(&0u16.to_le_bytes());
                        let rv = RegValue {
                            bytes,
                            vtype: RegType::REG_EXPAND_SZ,
                        };
                        key.set_raw_value(value_name, &rv)
                    }
                    _ => key.set_value(value_name, data),
                };
                write_res.map_err(|e| ApexError::Win32 {
                    context: format!("set_value {}\\{}", key_path, value_name),
                    message: e.to_string(),
                })
            }
            RegOp::DeleteValue {
                key_path,
                value_name,
            } => {
                let (root, subpath) = open_hive_and_subpath(key_path).ok_or_else(|| {
                    ApexError::Registry(format!("Hive non supportato: {}", key_path))
                })?;
                if let Ok(key) = root.open_subkey_with_flags(
                    subpath,
                    winreg::enums::KEY_SET_VALUE | winreg::enums::KEY_READ,
                ) {
                    match key.delete_value(value_name) {
                        Ok(()) => Ok(()),
                        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
                        Err(e) => Err(ApexError::Win32 {
                            context: format!("delete_value {}\\{}", key_path, value_name),
                            message: e.to_string(),
                        }),
                    }
                } else {
                    Ok(())
                }
            }
            RegOp::DeleteKey { key_path } => {
                let (root, subpath) = open_hive_and_subpath(key_path).ok_or_else(|| {
                    ApexError::Registry(format!("Hive non supportato: {}", key_path))
                })?;
                match root.delete_subkey_all(subpath) {
                    Ok(()) => Ok(()),
                    Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
                    Err(e) => Err(ApexError::Win32 {
                        context: format!("delete_subkey_all {}", key_path),
                        message: e.to_string(),
                    }),
                }
            }
        }
    }
    #[cfg(not(windows))]
    {
        let _ = op;
        Err(ApexError::Win32 {
            context: "apply_reg_op_native".into(),
            message: "Scrittura registro nativa winreg disponibile solo su Windows 11.".into(),
        })
    }
}

/// Verifies that a registry write took effect by reading back the live value via `winreg`.
pub fn verify_reg_op_native(op: &RegOp) -> ApexResult<()> {
    #[cfg(windows)]
    {
        match op {
            RegOp::Set {
                key_path,
                value_name,
                value_type,
                data,
            } => {
                let actual = read_reg_value_native(key_path, value_name, value_type);
                let matched = match (actual.as_deref(), value_type.to_ascii_uppercase().as_str()) {
                    (Some(a), "REG_DWORD") => match (parse_dword(a), parse_dword(data)) {
                        (Ok(av), Ok(ev)) => av == ev,
                        _ => a.eq_ignore_ascii_case(data.trim()),
                    },
                    (Some(a), "REG_QWORD") => match (parse_qword(a), parse_qword(data)) {
                        (Ok(av), Ok(ev)) => av == ev,
                        _ => a.eq_ignore_ascii_case(data.trim()),
                    },
                    (Some(a), "REG_BINARY") => match (parse_reg_binary(a), parse_reg_binary(data)) {
                        (Ok(av), Ok(ev)) => av == ev,
                        _ => false,
                    },
                    (Some(a), _) => a == data,
                    (None, _) => false,
                };
                if !matched {
                    return Err(ApexError::Registry(format!(
                        "Verifica fallita per {}\\{}: atteso '{}', letto '{}'",
                        key_path,
                        value_name,
                        data,
                        actual.unwrap_or_else(|| "<ASSENTE>".into())
                    )));
                }
                Ok(())
            }
            RegOp::DeleteValue {
                key_path,
                value_name,
            } => {
                if read_reg_value_native(key_path, value_name, "REG_SZ").is_some() {
                    return Err(ApexError::Registry(format!(
                        "Verifica rimozione fallita: {}\\{} è ancora presente",
                        key_path, value_name
                    )));
                }
                Ok(())
            }
            RegOp::DeleteKey { .. } => Ok(()),
        }
    }
    #[cfg(not(windows))]
    {
        let _ = op;
        Ok(())
    }
}

/// Executes a `RegOp` via `winreg` and immediately reads back the registry value to verify it.
pub fn apply_reg_op_verified(op: &RegOp) -> ApexResult<()> {
    apply_reg_op_native(op)?;
    verify_reg_op_native(op)
}

/// Captures a `BackupEntry` for a single `RegOp` using direct `winreg` reads (no PowerShell).
pub fn snapshot_reg_op(op: &RegOp, restore_command: Option<String>) -> BackupEntry {
    match op {
        RegOp::Set {
            key_path,
            value_name,
            value_type,
            data,
        } => {
            let prev = read_reg_value_native(key_path, value_name, value_type);
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: key_path.clone(),
                value_name: value_name.clone(),
                value_type: value_type.clone(),
                previous_value: prev,
                applied_value: data.clone(),
                restore_command,
            }
        }
        RegOp::DeleteValue {
            key_path,
            value_name,
        } => {
            let prev = read_reg_value_native(key_path, value_name, "REG_SZ");
            BackupEntry {
                entry_kind: "registry".into(),
                key_path: key_path.clone(),
                value_name: value_name.clone(),
                value_type: "REG_SZ".into(),
                previous_value: prev,
                applied_value: "<DELETED>".into(),
                restore_command,
            }
        }
        RegOp::DeleteKey { key_path } => BackupEntry {
            entry_kind: "registry".into(),
            key_path: key_path.clone(),
            value_name: "*".into(),
            value_type: "REG_KEY".into(),
            previous_value: None,
            applied_value: "<DELETED_KEY>".into(),
            restore_command,
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn quote_aware_splitter_preserves_semicolons_inside_quotes() {
        let cmd = r#"reg add "HKCU\Software\Microsoft\DirectX\UserGpuPreferences" /v DirectXUserGlobalSettings /t REG_SZ /d "SwapEffectUpgradeEnable=1;VRROptimizeEnable=1;" /f; reg add "HKCU\Control Panel\Mouse" /v MouseSpeed /t REG_SZ /d "0" /f"#;
        let parts = split_statements_quote_aware(cmd);
        assert_eq!(parts.len(), 2);
        assert!(parts[0].contains("SwapEffectUpgradeEnable=1;VRROptimizeEnable=1;"));
    }

    #[test]
    fn parses_reg_add_with_all_supported_types_and_ve() {
        let ops = decompose_tweak_command(
            r#"reg add "HKLM\SYSTEM\CurrentControlSet\Control\GraphicsDrivers" /v HwSchMode /t REG_DWORD /d 2 /f; reg add "HKCU\AppEvents\Schemes" /ve /t REG_SZ /d ".None" /f; reg add "HKU\.DEFAULT\Control Panel\Mouse" /v MouseSpeed /t REG_SZ /d 0 /f; reg add "HKCU\Test" /v BinVal /t REG_BINARY /d 90120380 /f"#,
        );
        assert_eq!(ops.reg_ops.len(), 4);
        assert!(ops.external_stmts.is_empty());
        assert_eq!(
            ops.reg_ops[1],
            RegOp::Set {
                key_path: r"HKCU\AppEvents\Schemes".into(),
                value_name: "".into(),
                value_type: "REG_SZ".into(),
                data: ".None".into(),
            }
        );
        assert_eq!(parse_reg_binary("90120380").unwrap(), vec![0x90, 0x12, 0x03, 0x80]);
        assert_eq!(parse_dword("0x2222").unwrap(), 0x2222);
    }

    #[test]
    fn decomposes_mixed_reg_and_powercfg_deduplicating_setactive() {
        let cmd = r#"reg add "HKLM\SYSTEM\CurrentControlSet\Control\Power\PowerThrottling" /v PowerThrottlingOff /t REG_DWORD /d 1 /f; powercfg -setacvalueindex SCHEME_CURRENT SUB_PROCESSOR IDLEDISABLE 1; powercfg -setactive SCHEME_CURRENT"#;
        let d = decompose_tweak_command(cmd);
        assert_eq!(d.reg_ops.len(), 1);
        assert!(d.has_powercfg);
        assert_eq!(d.external_stmts.len(), 1);
        assert!(d.external_stmts[0].contains("IDLEDISABLE"));
    }

    #[test]
    fn rejects_powershell_variables_into_external_stmts() {
        let cmd = r#"Get-ChildItem 'HKLM:\Test' | ForEach-Object { $p = $_.Name; reg add $p /v TcpAckFrequency /t REG_DWORD /d 1 /f }"#;
        let d = decompose_tweak_command(cmd);
        assert!(d.reg_ops.is_empty());
        assert_eq!(d.external_stmts.len(), 1);
    }
}
