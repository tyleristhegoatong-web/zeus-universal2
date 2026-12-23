use crate::error::{ApexError, ApexResult};
use crate::win_exec::run_hidden_powershell_command;
use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use chrono::Utc;
use ed25519_dalek::{Signature, Verifier, VerifyingKey};
use crate::models::RiskLevel;
use parking_lot::Mutex;
use rand::rngs::OsRng;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::State;

#[derive(Debug, Clone)]
pub struct LicenseRuntimeState {
    pub plan: String,
    pub username: String,
    pub valid: bool,
    pub key: Option<String>,
    pub expires_at: Option<i64>,
}

impl Default for LicenseRuntimeState {
    fn default() -> Self {
        Self {
            plan: "free".into(),
            username: "Ospite".into(),
            valid: false,
            key: None,
            expires_at: None,
        }
    }
}

pub type SharedLicenseState = Arc<Mutex<LicenseRuntimeState>>;

pub const STRONG_CONFIRM_TWEAK_IDS: &[&str] = &[
    "cpu_disable_spectre_meltdown_mitigations_warn",
    "cpu_disable_vbs_hvci_memory_integrity",
    "cpu_disable_hypervisor_launch_off",
    "gpu_force_p0_state_disable_d3",
    "gpu_tdr_level_off_extreme",
    "kbm_mouse_queue_ultra_8",
    "kbm_keyboard_queue_ultra_8",
    "proc_pause_windows_update_session",
    "proc_disable_non_essential_services",
    "timer_bcdedit_nx_alwaysoff",
];

pub const FREE_TIER_TWEAK_IDS: &[&str] = &[
    "kbm_epp_off",
    "kbm_accessibility_keys_off",
    "kbm_keyboard_repeat_max",
    "kbm_mouse_sensitivity_raw_10",
    "kbm_mouse_hover_time_min",
    "kbm_polling_usb_no_suspend",
    "fps_gamebar_startup_panel_off",
    "fps_disable_explorer_sync_provider_ads",
    "fps_disable_background_app_global_user",
    "fps_clean_shader_temp_caches",
    "fps_disable_fso_high_perf_gpu",
    "fps_fortnite_exe_high_priority_safe",
    "fps_disable_cloud_content_overlay_noise",
    "cpu_win32_priority_separation",
    "cpu_power_throttling_off_only",
    "cpu_throttle_states_min_100",
    "cpu_core_parking_pcores",
    "cpu_apexpulse_ultimate_plan",
    "gpu_hags_enable",
    "gpu_disable_mpo",
    "gpu_directflip_windowed_opt",
    "gpu_nvidia_telemetry_off",
    "gpu_dwm_transparency_aeropeek_off",
    "ping_disable_nagle",
    "ping_qos_nonbesteffort_zero",
    "ping_dns_cloudflare_fast_ipv4",
    "ping_netbios_over_tcpip_off",
    "ping_tcp_scaling_heuristics_off",
    "proc_disable_telemetry",
    "proc_disable_gamebar_dvr",
    "proc_disable_background_apps",
    "proc_disable_cortana_copilot",
    "proc_onedrive_autostart_off",
    "proc_consumer_ads_spotlight_off",
    "audio_exclusive_mode_on",
    "audio_windows_enhancements_off",
    "audio_comm_do_nothing",
];

const EXTREME_KEYWORDS: &[&str] = &[
    "spectre",
    "meltdown",
    "vbs_hvci",
    "hypervisor",
    "force_p0",
    "tdr_level",
    "bcdedit",
    "ultra_8",
    "sehop",
    "cfg_fortnite",
    "tsx_mitigation",
    "kernel_debug",
    "nx_alwaysoff",
    "pause_windows_update",
    "disable_windows_update",
    "nonessential_services",
    "disable_paging",
    "memory_compression",
    "msi_mode",
    "interrupt_moderation",
];

fn simple_hash_js(input: &str) -> u32 {
    let mut h: i32 = 2_166_136_261u32 as i32;
    for b in input.bytes() {
        h ^= b as i32;
        h = h.wrapping_mul(16_777_619);
    }
    h.wrapping_abs() as u32
}

pub fn plan_rank(plan: &str) -> u8 {
    match plan.to_ascii_lowercase().as_str() {
        "owner" => 3,
        "admin" => 2,
        "pro" => 1,
        _ => 0,
    }
}

pub fn classify_tweak_tier(tweak_id: &str, risk_level: &RiskLevel) -> &'static str {
    let id_lower = tweak_id.to_ascii_lowercase();
    let is_strong = STRONG_CONFIRM_TWEAK_IDS.iter().any(|&id| id == tweak_id);
    let is_extreme = matches!(risk_level, RiskLevel::Alto)
        || is_strong
        || EXTREME_KEYWORDS.iter().any(|kw| id_lower.contains(kw));
    if is_extreme {
        return "admin";
    }
    if FREE_TIER_TWEAK_IDS.iter().any(|&id| id == tweak_id) && matches!(risk_level, RiskLevel::Basso) {
        return "free";
    }
    let hash = simple_hash_js(tweak_id);
    if matches!(risk_level, RiskLevel::Basso) {
        if hash % 10 < 7 {
            "pro"
        } else {
            "admin"
        }
    } else if hash % 10 < 4 {
        "pro"
    } else {
        "admin"
    }
}

pub fn create_shared_license_state() -> SharedLicenseState {
    let mut initial = LicenseRuntimeState::default();
    if let Some(session) = load_session_from_keyring() {
        if session.remember {
            if let Ok(payload) = parse_and_verify_ed25519(&session.key) {
                let pc_id = compute_hardware_pc_id();
                let status = evaluate_payload_against_pc(&payload, &pc_id, Utc::now().timestamp(), true);
                if status.valid {
                    initial = LicenseRuntimeState {
                        plan: status.plan,
                        username: status.username,
                        valid: true,
                        key: Some(session.key),
                        expires_at: status.expires_at,
                    };
                }
            }
        }
    }
    Arc::new(Mutex::new(initial))
}

pub fn current_effective_plan(state: &SharedLicenseState) -> String {
    let mut guard = state.lock();
    if guard.plan == "owner" && guard.valid {
        return "owner".into();
    }
    if guard.plan != "free" && guard.valid {
        if let Some(exp) = guard.expires_at {
            let now = Utc::now().timestamp();
            if check_and_update_clock_guard(now) || now >= exp {
                guard.plan = "free".into();
                guard.valid = false;
                guard.expires_at = None;
                return "free".into();
            }
        }
        return guard.plan.clone();
    }
    "free".into()
}

pub fn ensure_tweak_authorized(
    state: &SharedLicenseState,
    tweak_id: &str,
    risk_level: &RiskLevel,
    is_apply: bool,
) -> ApexResult<()> {
    // Reverting/restoring a tweak back to defaults is always permitted on every tier.
    if !is_apply {
        return Ok(());
    }
    let user_plan = current_effective_plan(state);
    let required_tier = classify_tweak_tier(tweak_id, risk_level);
    if plan_rank(&user_plan) < plan_rank(required_tier) {
        return Err(ApexError::Validation(format!(
            "Tweak '{}' richiede il piano {} (piano attivo: {}).",
            tweak_id,
            required_tier.to_uppercase(),
            user_plan.to_uppercase()
        )));
    }
    Ok(())
}

/// Chiave PUBBLICA Ed25519 (32 byte hex = 64 caratteri).
/// Sostituisci questo valore con l'output di `keygen/public_key.hex` generato dal tuo CLI `/keygen`.
/// La chiave PRIVATA non va MAI inserita in questo file né su GitHub.
pub const EMBEDDED_PUBLIC_KEY_HEX: &str =
    "d795667b1ff54812848a6649df258dbda4e5bcff8f44031430b18566feb58f49";

/// Opzionale (consigliato): inserisci qui il SHA-256 ID PC del SOLO proprietario prima di compilare l'.exe.
/// Se valorizzato (64 caratteri hex), impedisce che qualsiasi chiave `owner` possa mai attivarsi su altri PC,
/// anche in aggiunta alla firma Ed25519 e all'ID PC dentro il token.
pub const EMBEDDED_OWNER_PC_ID: &str = "";

const KEYRING_SERVICE: &str = "ApexPulseUniversal";
const KEYRING_SERVICE_LEGACY: &str = "com.apexpulse.universal.license";
const KEYRING_ENTRY: &str = "active_session";
const CLOCK_SKEW_TOLERANCE_SECS: i64 = 300; // 5 min tolerance

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LicensePayload {
    pub username: String,
    pub password_hash: String,
    pub pc_id: String,
    pub plan: String,
    pub issued_at: i64,
    #[serde(default)]
    pub expires_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredSession {
    pub key: String,
    pub username: String,
    pub local_password_hash: Option<String>,
    pub remember: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClockGuardState {
    pub last_seen_utc: i64,
    pub clock_tampered: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LicenseStatusResponse {
    pub valid: bool,
    pub plan: String,
    pub username: String,
    pub pc_id: String,
    pub issued_at: Option<i64>,
    pub expires_at: Option<i64>,
    pub remaining_days: Option<i64>,
    pub expired: bool,
    pub clock_tampered: bool,
    pub message: String,
    pub remembered: bool,
}

fn state_file_path() -> PathBuf {
    #[cfg(windows)]
    {
        if let Ok(base) = std::env::var("LOCALAPPDATA") {
            return PathBuf::from(base).join("ApexPulse13400F").join("clock_guard.json");
        }
    }
    std::env::temp_dir().join("apexpulse_clock_guard.json")
}

fn load_clock_guard() -> ClockGuardState {
    let path = state_file_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(state) = serde_json::from_str::<ClockGuardState>(&raw) {
            return state;
        }
    }
    ClockGuardState {
        last_seen_utc: Utc::now().timestamp(),
        clock_tampered: false,
    }
}

fn save_clock_guard(state: &ClockGuardState) {
    let path = state_file_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(state) {
        let _ = fs::write(path, json);
    }
}

/// Checks and updates the monotonic anti-rollback UTC timestamp.
/// Returns `true` if clock rollback tampering is detected.
pub fn check_and_update_clock_guard(now_utc: i64) -> bool {
    let mut guard = load_clock_guard();
    if guard.clock_tampered {
        return true;
    }
    if now_utc + CLOCK_SKEW_TOLERANCE_SECS < guard.last_seen_utc {
        guard.clock_tampered = true;
        save_clock_guard(&guard);
        return true;
    }
    if now_utc > guard.last_seen_utc {
        guard.last_seen_utc = now_utc;
        save_clock_guard(&guard);
    }
    false
}

/// Computes the deterministic SHA-256 hardware PC ID from:
/// Motherboard UUID + BIOS serial + System Disk serial + MachineGuid.
pub fn compute_hardware_pc_id() -> String {
    #[cfg(windows)]
    {
        let machine_guid = crate::reg_native::read_reg_value_native(
            r"HKLM\SOFTWARE\Microsoft\Cryptography",
            "MachineGuid",
            "REG_SZ",
        )
        .unwrap_or_default();

        let hw_script = r#"
$mb = (Get-CimInstance Win32_ComputerSystemProduct -ErrorAction SilentlyContinue).UUID
$bios = (Get-CimInstance Win32_BIOS -ErrorAction SilentlyContinue).SerialNumber
$sysDrive = $env:SystemDrive
$disk = (Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$sysDrive'" -ErrorAction SilentlyContinue |
    Get-CimAssociatedInstance -ResultClassName Win32_DiskDrive -ErrorAction SilentlyContinue |
    Select-Object -First 1).SerialNumber
if (-not $disk) {
    $disk = (Get-CimInstance Win32_DiskDrive -ErrorAction SilentlyContinue | Select-Object -First 1).SerialNumber
}
Write-Output ("$mb|$bios|$disk")
"#;
        // Una query WMI fallita all'avvio cambierebbe l'ID PC: riprova e memorizza solo letture complete.
        static HW_CACHE: std::sync::OnceLock<String> = std::sync::OnceLock::new();
        let hw_raw = HW_CACHE.get().cloned().unwrap_or_else(|| {
            let mut last = String::new();
            for attempt in 0..3 {
                last = run_hidden_powershell_command(hw_script, "hwid").unwrap_or_default();
                let parts: Vec<&str> = last.trim().split('|').collect();
                if parts.len() == 3 && parts.iter().all(|p| !p.is_empty()) {
                    let _ = HW_CACHE.set(last.clone());
                    break;
                }
                if attempt < 2 {
                    std::thread::sleep(std::time::Duration::from_secs(1));
                }
            }
            last
        });
        let fingerprint = format!(
            "{}|{}",
            hw_raw.trim().to_uppercase(),
            machine_guid.trim().to_uppercase()
        );
        let mut hasher = Sha256::new();
        hasher.update(fingerprint.as_bytes());
        hex::encode(hasher.finalize())
    }
    #[cfg(not(windows))]
    {
        let fallback = format!(
            "NONWIN|{}|{}",
            std::env::var("USER").unwrap_or_else(|_| "dev".into()),
            std::env::var("HOSTNAME").unwrap_or_else(|_| "local".into())
        );
        let mut hasher = Sha256::new();
        hasher.update(fallback.as_bytes());
        hex::encode(hasher.finalize())
    }
}

fn active_public_key_bytes() -> ApexResult<[u8; 32]> {
    let hex_key = std::env::var("APEXPULSE_LICENSE_PUBKEY")
        .unwrap_or_else(|_| EMBEDDED_PUBLIC_KEY_HEX.to_string());
    let bytes = hex::decode(hex_key.trim())
        .map_err(|e| ApexError::Validation(format!("Chiave pubblica non valida: {}", e)))?;
    bytes
        .try_into()
        .map_err(|_| ApexError::Validation("Chiave pubblica Ed25519 deve essere di 32 byte.".into()))
}

fn parse_and_verify_ed25519(key: &str) -> ApexResult<LicensePayload> {
    let trimmed = key.trim();
    let parts: Vec<&str> = trimmed.split('.').collect();
    if parts.len() != 3 || parts[0] != "APX2" {
        return Err(ApexError::Validation(
            "Formato key non valido. Usa una key firmata APX2...".into(),
        ));
    }

    let pub_bytes = active_public_key_bytes()?;
    if pub_bytes == [0u8; 32] {
        return Err(ApexError::Validation(
            "Chiave pubblica Ed25519 non ancora configurata nella build (vedi /keygen).".into(),
        ));
    }

    let verifying_key = VerifyingKey::from_bytes(&pub_bytes)
        .map_err(|e| ApexError::Validation(format!("Chiave pubblica Ed25519 corrotta: {}", e)))?;

    let payload_bytes = URL_SAFE_NO_PAD
        .decode(parts[1])
        .map_err(|_| ApexError::Validation("Payload della key non decodificabile.".into()))?;
    let sig_bytes = URL_SAFE_NO_PAD
        .decode(parts[2])
        .map_err(|_| ApexError::Validation("Firma della key non decodificabile.".into()))?;

    let sig_arr: [u8; 64] = sig_bytes
        .try_into()
        .map_err(|_| ApexError::Validation("Lunghezza firma Ed25519 non valida.".into()))?;
    let signature = Signature::from_bytes(&sig_arr);

    verifying_key
        .verify(&payload_bytes, &signature)
        .map_err(|_| ApexError::Validation("Firma Ed25519 non valida o key manomessa.".into()))?;

    let payload: LicensePayload = serde_json::from_slice(&payload_bytes)
        .map_err(|_| ApexError::Validation("Dati interni della key non validi.".into()))?;

    Ok(payload)
}

fn verify_argon2_password(password: &str, hash_str: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash_str) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

fn hash_argon2_password(password: &str) -> ApexResult<String> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| ApexError::Validation(format!("Errore hash password Argon2: {}", e)))
}

fn save_session_to_keyring(session: &StoredSession) -> ApexResult<()> {
    let json = serde_json::to_string(session)
        .map_err(|e| ApexError::Validation(format!("Errore serializzazione sessione: {}", e)))?;
    
    // Always persist to %APPDATA%\ApexPulse\session.json as resilient fallback
    let app_dir = crate::persistence::apexpulse_appdata_dir();
    let _ = std::fs::create_dir_all(&app_dir);
    if let Err(e) = std::fs::write(app_dir.join("session.json"), &json) {
        crate::persistence::append_app_log("Keyring", &format!("Avviso salvataggio session.json su disco: {}", e));
    }

    match keyring::Entry::new(KEYRING_SERVICE, KEYRING_ENTRY) {
        Ok(entry) => {
            if let Err(e) = entry.set_password(&json) {
                let err_msg = format!("Errore scrittura Windows Credential Manager: {}", e);
                crate::persistence::append_app_log("Keyring", &err_msg);
                return Err(ApexError::Win32 {
                    context: "keyring::set_password".into(),
                    message: err_msg,
                });
            }
            crate::persistence::append_app_log(
                "Keyring",
                &format!("Sessione salvata con successo nel Windows Credential Manager per {}", session.username),
            );
            Ok(())
        }
        Err(e) => {
            let err_msg = format!("Errore creazione entry Windows Credential Manager: {}", e);
            crate::persistence::append_app_log("Keyring", &err_msg);
            Err(ApexError::Win32 {
                context: "keyring::Entry::new".into(),
                message: err_msg,
            })
        }
    }
}

fn load_session_from_keyring() -> Option<StoredSession> {
    // 1. Primary service name: ApexPulse13400F
    if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, KEYRING_ENTRY) {
        if let Ok(json) = entry.get_password() {
            if let Ok(session) = serde_json::from_str::<StoredSession>(&json) {
                return Some(session);
            }
        }
    }
    // 2. Legacy service name: com.apexpulse.zeusv1.license
    if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE_LEGACY, KEYRING_ENTRY) {
        if let Ok(json) = entry.get_password() {
            if let Ok(session) = serde_json::from_str::<StoredSession>(&json) {
                return Some(session);
            }
        }
    }
    // 3. Resilient disk fallback in %APPDATA%\ApexPulse\session.json
    let app_dir = crate::persistence::apexpulse_appdata_dir();
    if let Ok(json) = std::fs::read_to_string(app_dir.join("session.json")) {
        if let Ok(session) = serde_json::from_str::<StoredSession>(&json) {
            return Some(session);
        }
    }
    None
}

fn clear_session_from_keyring() {
    if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, KEYRING_ENTRY) {
        let _ = entry.delete_credential();
    }
    if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE_LEGACY, KEYRING_ENTRY) {
        let _ = entry.delete_credential();
    }
    let app_dir = crate::persistence::apexpulse_appdata_dir();
    let _ = std::fs::remove_file(app_dir.join("session.json"));
    crate::persistence::append_app_log("Keyring", "Sessione rimossa dal Credential Manager e dal disco");
}

fn evaluate_payload_against_pc(
    payload: &LicensePayload,
    pc_id: &str,
    now_utc: i64,
    remembered: bool,
) -> LicenseStatusResponse {
    if payload.pc_id.to_lowercase() != pc_id.to_lowercase() {
        return LicenseStatusResponse {
            valid: false,
            plan: "free".into(),
            username: payload.username.clone(),
            pc_id: pc_id.to_string(),
            issued_at: Some(payload.issued_at),
            expires_at: payload.expires_at,
            remaining_days: Some(0),
            expired: false,
            clock_tampered: false,
            message: "Questa key non è valida per questo PC".into(),
            remembered,
        };
    }

    let plan_lower = payload.plan.to_lowercase();
    if plan_lower == "owner" {
        let pinned_owner = EMBEDDED_OWNER_PC_ID.trim();
        if !pinned_owner.is_empty() && pinned_owner.to_lowercase() != pc_id.to_lowercase() {
            return LicenseStatusResponse {
                valid: false,
                plan: "free".into(),
                username: payload.username.clone(),
                pc_id: pc_id.to_string(),
                issued_at: Some(payload.issued_at),
                expires_at: None,
                remaining_days: Some(0),
                expired: false,
                clock_tampered: false,
                message: "Questa licenza Owner è riservata esclusivamente al PC del proprietario.".into(),
                remembered,
            };
        }
        return LicenseStatusResponse {
            valid: true,
            plan: "owner".into(),
            username: payload.username.clone(),
            pc_id: pc_id.to_string(),
            issued_at: Some(payload.issued_at),
            expires_at: None,
            remaining_days: None,
            expired: false,
            clock_tampered: false,
            message: "Licenza OWNER esclusiva attiva (Gratis · A vita)".into(),
            remembered,
        };
    }

    if payload.expires_at.is_some() && check_and_update_clock_guard(now_utc) {
        return LicenseStatusResponse {
            valid: false,
            plan: "free".into(),
            username: payload.username.clone(),
            pc_id: pc_id.to_string(),
            issued_at: Some(payload.issued_at),
            expires_at: payload.expires_at,
            remaining_days: Some(0),
            expired: false,
            clock_tampered: true,
            message: "Rilevata modifica dell'orologio di sistema. Licenza bloccata.".into(),
            remembered,
        };
    }

    let plan = match plan_lower.as_str() {
        "admin" => "admin",
        "pro" => "pro",
        _ => "free",
    }
    .to_string();

    let Some(expires_at) = payload.expires_at else {
        return LicenseStatusResponse {
            valid: true,
            plan: plan.clone(),
            username: payload.username.clone(),
            pc_id: pc_id.to_string(),
            issued_at: Some(payload.issued_at),
            expires_at: None,
            remaining_days: None,
            expired: false,
            clock_tampered: false,
            message: format!("Licenza {} attiva (Per sempre)", plan.to_uppercase()),
            remembered,
        };
    };

    if now_utc >= expires_at {
        return LicenseStatusResponse {
            valid: false,
            plan: "free".into(),
            username: payload.username.clone(),
            pc_id: pc_id.to_string(),
            issued_at: Some(payload.issued_at),
            expires_at: Some(expires_at),
            remaining_days: Some(0),
            expired: true,
            clock_tampered: false,
            message: "Il tuo piano è scaduto".into(),
            remembered,
        };
    }

    let remaining_secs = expires_at - now_utc;
    let remaining_days = (remaining_secs + 86_399) / 86_400;

    LicenseStatusResponse {
        valid: true,
        plan: plan.clone(),
        username: payload.username.clone(),
        pc_id: pc_id.to_string(),
        issued_at: Some(payload.issued_at),
        expires_at: Some(expires_at),
        remaining_days: Some(remaining_days),
        expired: false,
        clock_tampered: false,
        message: format!("Licenza {} attiva ({} giorni rimasti)", plan.to_uppercase(), remaining_days),
        remembered,
    }
}

#[tauri::command]
pub fn cmd_get_pc_id() -> String {
    compute_hardware_pc_id()
}

#[tauri::command(async)]
pub fn cmd_verify_license_login(
    state: State<'_, SharedLicenseState>,
    username: String,
    password: String,
    key: String,
    remember: bool,
) -> ApexResult<LicenseStatusResponse> {
    let pc_id = compute_hardware_pc_id();
    let payload = parse_and_verify_ed25519(&key)?;

    if !payload.username.eq_ignore_ascii_case(username.trim()) {
        return Err(ApexError::Validation("Username non corrispondente alla key.".into()));
    }

    // Check local password override if previously changed on this PC
    let existing = load_session_from_keyring();
    let expected_hash = existing
        .as_ref()
        .filter(|s| s.key == key.trim())
        .and_then(|s| s.local_password_hash.as_deref())
        .unwrap_or(&payload.password_hash);

    if !verify_argon2_password(&password, expected_hash) {
        return Err(ApexError::Validation("Password errata.".into()));
    }

    let status = evaluate_payload_against_pc(&payload, &pc_id, Utc::now().timestamp(), remember);
    {
        let mut guard = state.lock();
        if status.valid {
            guard.plan = status.plan.clone();
            guard.username = status.username.clone();
            guard.valid = true;
            guard.key = Some(key.trim().to_string());
            guard.expires_at = status.expires_at;
        } else {
            *guard = LicenseRuntimeState::default();
        }
    }

    if !status.valid {
        return Ok(status);
    }

    if remember {
        let session = StoredSession {
            key: key.trim().to_string(),
            username: payload.username.clone(),
            local_password_hash: existing
                .filter(|s| s.key == key.trim())
                .and_then(|s| s.local_password_hash),
            remember: true,
        };
        if let Err(e) = save_session_to_keyring(&session) {
            crate::persistence::append_app_log("Login", &format!("Avviso salvataggio credenziali: {}", e));
        }
    } else {
        clear_session_from_keyring();
    }

    Ok(status)
}

#[tauri::command(async)]
pub fn cmd_load_remembered_session(
    state: State<'_, SharedLicenseState>,
) -> Option<LicenseStatusResponse> {
    let session = load_session_from_keyring()?;
    if !session.remember {
        crate::persistence::append_app_log("Auth", "Sessione trovata ma remember=false");
        return None;
    }
    let pc_id = compute_hardware_pc_id();
    let payload = match parse_and_verify_ed25519(&session.key) {
        Ok(p) => p,
        Err(e) => {
            crate::persistence::append_app_log("Auth", &format!("Firma Ed25519 non valida per sessione ricordata: {}", e));
            return None;
        }
    };
    let status = evaluate_payload_against_pc(&payload, &pc_id, Utc::now().timestamp(), true);
    if !status.valid {
        crate::persistence::append_app_log("Auth", &format!("Sessione non valida all'avvio: {}", status.message));
        if status.clock_tampered || status.expired {
            clear_session_from_keyring();
        }
        return Some(status);
    }
    {
        let mut guard = state.lock();
        guard.plan = status.plan.clone();
        guard.username = status.username.clone();
        guard.valid = true;
        guard.key = Some(session.key);
        guard.expires_at = status.expires_at;
    }
    crate::persistence::append_app_log(
        "Auth",
        &format!("Accesso ricordato automatico valido: utente '{}' (piano: {})", status.username, status.plan),
    );
    Some(status)
}

#[tauri::command(async)]
pub fn cmd_check_license_status(
    state: State<'_, SharedLicenseState>,
    key: Option<String>,
) -> LicenseStatusResponse {
    let pc_id = compute_hardware_pc_id();
    let state_key = state.lock().key.clone();
    let resolved_key = key
        .map(|k| k.trim().to_string())
        .filter(|k| !k.is_empty())
        .or(state_key)
        .or_else(|| load_session_from_keyring().map(|s| s.key));

    let Some(effective_key) = resolved_key else {
        *state.lock() = LicenseRuntimeState::default();
        return LicenseStatusResponse {
            valid: false,
            plan: "free".into(),
            username: String::new(),
            pc_id,
            issued_at: None,
            expires_at: None,
            remaining_days: Some(0),
            expired: false,
            clock_tampered: false,
            message: "Nessuna licenza attiva".into(),
            remembered: false,
        };
    };

    let res = match parse_and_verify_ed25519(&effective_key) {
        Ok(payload) => evaluate_payload_against_pc(&payload, &pc_id, Utc::now().timestamp(), false),
        Err(err) => LicenseStatusResponse {
            valid: false,
            plan: "free".into(),
            username: String::new(),
            pc_id,
            issued_at: None,
            expires_at: None,
            remaining_days: Some(0),
            expired: false,
            clock_tampered: false,
            message: err.to_string(),
            remembered: false,
        },
    };
    {
        let mut guard = state.lock();
        if res.valid {
            guard.plan = res.plan.clone();
            guard.username = res.username.clone();
            guard.valid = true;
            guard.key = Some(effective_key);
            guard.expires_at = res.expires_at;
        } else {
            *guard = LicenseRuntimeState::default();
        }
    }
    res
}

#[tauri::command]
pub fn cmd_set_guest_free_session(state: State<'_, SharedLicenseState>) -> LicenseStatusResponse {
    *state.lock() = LicenseRuntimeState::default();
    LicenseStatusResponse {
        valid: true,
        plan: "free".into(),
        username: "Ospite".into(),
        pc_id: compute_hardware_pc_id(),
        issued_at: None,
        expires_at: None,
        remaining_days: None,
        expired: false,
        clock_tampered: false,
        message: "Modalità FREE attiva (15% tweak sicuri)".into(),
        remembered: false,
    }
}

#[tauri::command]
pub fn cmd_change_license_password(
    old_password: String,
    new_password: String,
    key: Option<String>,
) -> ApexResult<String> {
    if new_password.len() < 4 {
        return Err(ApexError::Validation(
            "La nuova password deve avere almeno 4 caratteri.".into(),
        ));
    }
    let existing = load_session_from_keyring();
    let effective_key = key
        .map(|k| k.trim().to_string())
        .filter(|k| !k.is_empty())
        .or_else(|| existing.as_ref().map(|s| s.key.clone()))
        .ok_or_else(|| ApexError::Validation("Nessuna licenza attiva trovata per il cambio password.".into()))?;

    let payload = parse_and_verify_ed25519(&effective_key)?;
    let expected_hash = existing
        .as_ref()
        .filter(|s| s.key == effective_key)
        .and_then(|s| s.local_password_hash.as_deref())
        .unwrap_or(&payload.password_hash);

    if !verify_argon2_password(&old_password, expected_hash) {
        return Err(ApexError::Validation("Password attuale errata.".into()));
    }

    let new_hash = hash_argon2_password(&new_password)?;
    let session = StoredSession {
        key: effective_key,
        username: payload.username,
        local_password_hash: Some(new_hash),
        remember: existing.map(|s| s.remember).unwrap_or(true),
    };
    save_session_to_keyring(&session)?;
    Ok("Password aggiornata con successo nel Windows Credential Manager.".into())
}

#[tauri::command]
pub fn cmd_logout_license(state: State<'_, SharedLicenseState>) -> ApexResult<()> {
    clear_session_from_keyring();
    *state.lock() = LicenseRuntimeState::default();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hw_pc_id_is_valid_sha256_hex() {
        let id = compute_hardware_pc_id();
        assert_eq!(id.len(), 64);
        assert!(id.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn argon2_round_trip_works() {
        let h = hash_argon2_password("TestPass123!").unwrap();
        assert!(verify_argon2_password("TestPass123!", &h));
        assert!(!verify_argon2_password("WrongPass", &h));
    }

    #[test]
    fn owner_license_is_lifetime_free_and_pc_locked() {
        let pc = "a".repeat(64);
        let payload = LicensePayload {
            username: "Owner".into(),
            password_hash: "$argon2id$stub".into(),
            pc_id: pc.clone(),
            plan: "owner".into(),
            issued_at: 1_760_000_000,
            expires_at: None,
        };
        let ok = evaluate_payload_against_pc(&payload, &pc, 1_900_000_000, true);
        assert!(ok.valid);
        assert_eq!(ok.plan, "owner");
        assert_eq!(ok.remaining_days, None);
        assert!(!ok.expired);

        let wrong_pc = "b".repeat(64);
        let bad = evaluate_payload_against_pc(&payload, &wrong_pc, 1_760_000_100, false);
        assert!(!bad.valid);
        assert_eq!(bad.plan, "free");
        assert_eq!(bad.message, "Questa key non è valida per questo PC");
    }

    #[test]
    fn lifetime_non_owner_keys_are_valid() {
        let pc = "c".repeat(64);
        let payload = LicensePayload {
            username: "Marco".into(),
            password_hash: "$argon2id$stub".into(),
            pc_id: pc.clone(),
            plan: "pro".into(),
            issued_at: 1_760_000_000,
            expires_at: None,
        };
        let ok = evaluate_payload_against_pc(&payload, &pc, 1_900_000_000, false);
        assert!(ok.valid);
        assert_eq!(ok.plan, "pro");
        assert_eq!(ok.remaining_days, None);
        assert!(!ok.expired);
    }

    #[test]
    fn rejects_invalid_key_format() {
        assert!(parse_and_verify_ed25519("INVALID-KEY").is_err());
    }
}
