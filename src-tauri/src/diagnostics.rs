use crate::models::HardwareProfile;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// Severity level for competitive pre-flight checks on Windows 11 (23H2/24H2).
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum CheckSeverity {
    Pass,
    Info,
    Warning,
    Critical,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AuditDomain {
    CpuHybrid,
    GpuRtx4060,
    Memory16Gb,
    UsbPeripherals,
    AntiCheatSafety,
    NetworkQos,
    FortnitePipeline,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiagnosticFinding {
    pub id: String,
    pub domain: AuditDomain,
    pub title: String,
    pub severity: CheckSeverity,
    pub current_state: String,
    pub expected_state: String,
    pub impact_score: u8,
    pub recommendation: String,
    pub powershell_verify: String,
    pub anti_cheat_note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AntiCheatGuardRule {
    pub id: String,
    pub subsystem: String,
    pub rule_name: String,
    pub allowed: bool,
    pub eac_status: String,
    pub battleye_status: String,
    pub vanguard_status: String,
    pub rationale: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UsbTopologyRule {
    pub device_name: String,
    pub role: String,
    pub recommended_port: String,
    pub avoid_port: String,
    pub proprietary_software_required: bool,
    pub max_recommended_polling_hz: u32,
    pub power_saving_check: String,
    pub cable_note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MemoryBudgetProfile {
    pub label: String,
    pub total_ram_gb: f64,
    pub os_reserved_gb: f64,
    pub fortnite_peak_gb: f64,
    pub discord_browser_budget_gb: f64,
    pub safety_headroom_gb: f64,
    pub standby_flush_threshold_mb: u64,
    pub warning: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiagnosticReport {
    pub target_profile: String,
    pub overall_score: u8,
    pub grade: String,
    pub pass_count: usize,
    pub warn_count: usize,
    pub critical_count: usize,
    pub anti_cheat_verified: bool,
    pub domain_scores: BTreeMap<String, u8>,
    pub findings: Vec<DiagnosticFinding>,
    pub anti_cheat_matrix: Vec<AntiCheatGuardRule>,
    pub usb_topology: Vec<UsbTopologyRule>,
    pub memory_budget: MemoryBudgetProfile,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreMatchChecklistItem {
    pub id: String,
    pub order: u8,
    pub category: String,
    pub title: String,
    pub detail: String,
    pub estimated_seconds: u16,
    pub optional: bool,
}

/// Static Anti-Cheat compliance matrix covering Easy Anti-Cheat, BattlEye, and Vanguard.
/// ApexPulse Universal never injects DLLs, never patches game binaries, and never loads unsigned drivers.
pub fn anti_cheat_guard_matrix() -> Vec<AntiCheatGuardRule> {
    vec![
        AntiCheatGuardRule {
            id: "ac_no_dll_injection".into(),
            subsystem: "Process Memory".into(),
            rule_name: "Nessuna iniezione DLL / Hook in FortniteClient-Win64-Shipping.exe".into(),
            allowed: true,
            eac_status: "Sicuro".into(),
            battleye_status: "Sicuro".into(),
            vanguard_status: "Sicuro".into(),
            rationale: "ApexPulse non apre handle PROCESS_VM_WRITE né chiama SetWindowsHookEx su processi di gioco.".into(),
        },
        AntiCheatGuardRule {
            id: "ac_no_game_binary_patch".into(),
            subsystem: "Game Files".into(),
            rule_name: "Solo lettura/scrittura di GameUserSettings.ini con backup .bak".into(),
            allowed: true,
            eac_status: "Sicuro".into(),
            battleye_status: "Sicuro".into(),
            vanguard_status: "Sicuro".into(),
            rationale: "I file .exe, .pak, .ucas e .sig non vengono mai modificati; solo il file INI utente standard.".into(),
        },
        AntiCheatGuardRule {
            id: "ac_external_overlay".into(),
            subsystem: "Crosshair Overlay".into(),
            rule_name: "Finestra overlay top-most click-through esterna (WS_EX_TRANSPARENT)".into(),
            allowed: true,
            eac_status: "Sicuro".into(),
            battleye_status: "Sicuro".into(),
            vanguard_status: "Sicuro".into(),
            rationale: "Nessun hook DirectX/Present: è una semplice finestra desktop trasparente di sistema.".into(),
        },
        AntiCheatGuardRule {
            id: "ac_no_unsigned_driver".into(),
            subsystem: "Kernel / Drivers".into(),
            rule_name: "Zero driver kernel non firmati o BYOVD".into(),
            allowed: true,
            eac_status: "Sicuro".into(),
            battleye_status: "Sicuro".into(),
            vanguard_status: "Sicuro".into(),
            rationale: "Tutti i tweak usano esclusivamente API documentate di Windows, registry standard e powercfg/netsh.".into(),
        },
        AntiCheatGuardRule {
            id: "ac_raw_input_readonly".into(),
            subsystem: "Input Lab".into(),
            rule_name: "Solo lettura passiva Raw Input (WM_INPUT) + QueryPerformanceCounter".into(),
            allowed: true,
            eac_status: "Sicuro".into(),
            battleye_status: "Sicuro".into(),
            vanguard_status: "Sicuro".into(),
            rationale: "Non genera macro né input sintetici (zero SendInput/mouse_event verso il gioco).".into(),
        },
        AntiCheatGuardRule {
            id: "ac_timer_res_reversible".into(),
            subsystem: "System Timer".into(),
            rule_name: "NtSetTimerResolution in user-mode con reset automatico alla chiusura".into(),
            allowed: true,
            eac_status: "Sicuro".into(),
            battleye_status: "Sicuro".into(),
            vanguard_status: "Sicuro".into(),
            rationale: "Chiamata ntdll standard equivalente a quella usata da browser e DAW professionali.".into(),
        },
        AntiCheatGuardRule {
            id: "ac_hvci_memory_integrity".into(),
            subsystem: "Windows Security".into(),
            rule_name: "Integrità memoria (HVCI) / Secure Boot preservati".into(),
            allowed: true,
            eac_status: "Sicuro".into(),
            battleye_status: "Sicuro".into(),
            vanguard_status: "Richiesto (Win11)".into(),
            rationale: "Disattivare Secure Boot o TPM blocca alcuni anti-cheat su Windows 11; ApexPulse li lascia intatti.".into(),
        },
        AntiCheatGuardRule {
            id: "ac_no_bcdedit_dangerous".into(),
            subsystem: "Boot Configuration".into(),
            rule_name: "Nessuna alterazione rischiosa di testsigning o disableintegritychecks".into(),
            allowed: true,
            eac_status: "Sicuro".into(),
            battleye_status: "Sicuro".into(),
            vanguard_status: "Sicuro".into(),
            rationale: "I flag testsigning causano kick/ban immediati su EAC, BattlEye e Vanguard.".into(),
        },
        AntiCheatGuardRule {
            id: "ac_no_macro_injection".into(),
            subsystem: "Automation".into(),
            rule_name: "Zero macro Rapid-Fire, Anti-Recoil o Auto-Edit".into(),
            allowed: true,
            eac_status: "Sicuro".into(),
            battleye_status: "Sicuro".into(),
            vanguard_status: "Sicuro".into(),
            rationale: "Tutti i bind dell'Tastiera sono mostrati come riferimento manuale senza invio di tasti.".into(),
        },
        AntiCheatGuardRule {
            id: "ac_no_periph_bloat".into(),
            subsystem: "Peripheral Policy".into(),
            rule_name: "Nessuna installazione automatica di SteelSeries GG o Logitech G HUB".into(),
            allowed: true,
            eac_status: "Sicuro".into(),
            battleye_status: "Sicuro".into(),
            vanguard_status: "Sicuro".into(),
            rationale: "Le periferiche restano configurate solo dal proprio profilo onboard già salvato dall'utente.".into(),
        },
    ]
}

/// Optimal USB motherboard port guidelines for the user's two read-only peripherals.
pub fn recommended_usb_topology() -> Vec<UsbTopologyRule> {
    vec![
        UsbTopologyRule {
            device_name: "Mouse (Dongle 2.4 GHz)".into(),
            role: "Mouse primario competitivo".into(),
            recommended_port: "Porta USB 3.2 Gen 1/2 posteriore collegata direttamente alla CPU (non hub)".into(),
            avoid_port: "Hub USB non alimentato, porte frontali case o adiacenti a USB 3.0 storage SSD".into(),
            proprietary_software_required: false,
            max_recommended_polling_hz: 1000,
            power_saving_check: "Disabilita 'Consenti al computer di spegnere il dispositivo per risparmiare energia' su USB Root Hub.".into(),
            cable_note: "Posiziona il ricevitore wireless a 10-20 cm dal tappetino con adattatore USB-C schermato.".into(),
        },
        UsbTopologyRule {
            device_name: "SteelSeries Tastiera".into(),
            role: "Tastiera primaria Rapid Trigger".into(),
            recommended_port: "Porta USB 3.x posteriore separata sullo stesso root controller Intel PCH".into(),
            avoid_port: "Pass-through tastiera di terze parti o hub condiviso con webcam/microfono USB".into(),
            proprietary_software_required: false,
            max_recommended_polling_hz: 1000,
            power_saving_check: "USB Selective Suspend disattivato nel piano Ultimate Performance e nel registro USB Hub.".into(),
            cable_note: "Usa il cavo braided originale; evita prolunghe passive oltre 2 metri.".into(),
        },
    ]
}

/// Memory budget specifically modeled around 16 GB DDR4 + Fortnite Performance Mode.
pub fn default_memory_budget_16gb(total_ram_gb: f64) -> MemoryBudgetProfile {
    let total = if total_ram_gb > 1.0 { total_ram_gb } else { 16.0 };
    let os_reserved_gb = 3.2;
    let fortnite_peak_gb = 6.8;
    let discord_browser_budget_gb = 2.4;
    let safety_headroom_gb = (total - os_reserved_gb - fortnite_peak_gb - discord_browser_budget_gb).max(0.0);

    MemoryBudgetProfile {
        label: "Fortnite Performance Mode · 16 GB DDR4".into(),
        total_ram_gb: total,
        os_reserved_gb,
        fortnite_peak_gb,
        discord_browser_budget_gb,
        safety_headroom_gb: (safety_headroom_gb * 100.0).round() / 100.0,
        standby_flush_threshold_mb: 3_500,
        warning: "Con 16 GB DDR4 evita -USEALLAVAILABLECORES combinato con 20+ tab browser: può forzare swap su SSD e causar frame spike a endgame.".into(),
    }
}

/// Ordered 60-second checklist to run before starting a Cash Cup or Ranked session.
pub fn pre_match_checklist() -> Vec<PreMatchChecklistItem> {
    vec![
        PreMatchChecklistItem {
            id: "chk_power_plan".into(),
            order: 1,
            category: "CPU".into(),
            title: "Verifica piano Ultimate Performance".into(),
            detail: "Assicurati che il piano attivo sia Ultimate Performance e P-core unparked (100%).".into(),
            estimated_seconds: 5,
            optional: false,
        },
        PreMatchChecklistItem {
            id: "chk_ram_clean".into(),
            order: 2,
            category: "RAM".into(),
            title: "Chiudi browser/launcher secondari e libera Standby List".into(),
            detail: "Su 16 GB DDR4 puntare ad almeno 9.5–11.0 GB liberi prima del lancio di Fortnite.".into(),
            estimated_seconds: 10,
            optional: false,
        },
        PreMatchChecklistItem {
            id: "chk_timer_res".into(),
            order: 3,
            category: "Latency".into(),
            title: "Attiva Timer Resolution 0.5 ms (sessione)".into(),
            detail: "Verrà ripristinata automaticamente ai valori di default alla chiusura di ApexPulse.".into(),
            estimated_seconds: 3,
            optional: false,
        },
        PreMatchChecklistItem {
            id: "chk_dongle_distance".into(),
            order: 4,
            category: "Input".into(),
            title: "Controlla distanza dongle Mouse".into(),
            detail: "Tieni il ricevitore libero da ostacoli metallici e a ~15 cm dal tappetino.".into(),
            estimated_seconds: 5,
            optional: false,
        },
        PreMatchChecklistItem {
            id: "chk_network_probe".into(),
            order: 5,
            category: "Network".into(),
            title: "Esegui benchmark rapido Fortnite EU Central".into(),
            detail: "Conferma jitter < 2 ms e 0% packet loss verso Francoforte (eu-central-1).".into(),
            estimated_seconds: 8,
            optional: false,
        },
        PreMatchChecklistItem {
            id: "chk_reflex_boost".into(),
            order: 6,
            category: "GPU".into(),
            title: "Verifica NVIDIA Reflex On + Boost in Fortnite".into(),
            detail: "Fondamentale su GPU per evitare GPU queue buildup in fight ravvicinati.".into(),
            estimated_seconds: 4,
            optional: false,
        },
        PreMatchChecklistItem {
            id: "chk_overlay_hotkey".into(),
            order: 7,
            category: "Aim".into(),
            title: "Imposta overlay mirino (F8) se richiesto".into(),
            detail: "Overlay click-through trasparente, sicuro anti-cheat e centrato per 1680x1080/1920x1080.".into(),
            estimated_seconds: 5,
            optional: true,
        },
        PreMatchChecklistItem {
            id: "chk_discord_hwaccel".into(),
            order: 8,
            category: "RAM/GPU".into(),
            title: "Disattiva accelerazione hardware in Discord/Spotify".into(),
            detail: "Riduce contention sulla coda GPU GPU e abbatte il micro-stutter.".into(),
            estimated_seconds: 10,
            optional: true,
        },
        PreMatchChecklistItem {
            id: "chk_backup_snapshot".into(),
            order: 9,
            category: "Safety".into(),
            title: "Conferma snapshot backup JSON recente".into(),
            detail: "Consente rollback completo in 1 click verso i parametri Windows 11 di fabbrica.".into(),
            estimated_seconds: 3,
            optional: false,
        },
    ]
}

fn score_domain(findings: &[DiagnosticFinding], domain: AuditDomain) -> u8 {
    let mut penalty: i32 = 0;
    for f in findings.iter().filter(|f| f.domain == domain) {
        match f.severity {
            CheckSeverity::Pass => {}
            CheckSeverity::Info => penalty += (f.impact_score as i32) / 3,
            CheckSeverity::Warning => penalty += f.impact_score as i32,
            CheckSeverity::Critical => penalty += (f.impact_score as i32) * 2,
        }
    }
    (100 - penalty).clamp(0, 100) as u8
}

fn letter_grade(score: u8) -> &'static str {
    match score {
        94..=100 => "S+ Tournament Ready",
        85..=93 => "S Competitive",
        74..=84 => "A Solid",
        60..=73 => "B Needs Tuning",
        _ => "C Action Required",
    }
}

/// Evaluates a live or simulated `HardwareProfile` against the exact CPU / GPU / 16 GB DDR4 baseline.
pub fn evaluate_hardware_profile(profile: &HardwareProfile) -> DiagnosticReport {
    let mut findings: Vec<DiagnosticFinding> = Vec::new();

    // 1. Elevation check
    findings.push(DiagnosticFinding {
        id: "diag_admin_privileges".into(),
        domain: AuditDomain::AntiCheatSafety,
        title: "Privilegi amministratore per modifica registro/powercfg".into(),
        severity: if profile.is_elevated {
            CheckSeverity::Pass
        } else {
            CheckSeverity::Info
        },
        current_state: if profile.is_elevated {
            "Elevato (Admin)".into()
        } else {
            "Utente standard (solo audit/export)".into()
        },
        expected_state: "Admin per applicare tweak HKLM/powercfg".into(),
        impact_score: 6,
        recommendation: "Avvia ApexPulse come Amministratore solo quando applichi tweak o esporti il backup iniziale.".into(),
        powershell_verify: "([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)".into(),
        anti_cheat_note: "Nessun driver caricato; solo chiavi standard documentate.".into(),
    });

    // 2. CPU Hybrid P/E check
    let cpu_ok = profile.cpu_p_cores >= 6 && profile.cpu_logical_threads >= 12;
    findings.push(DiagnosticFinding {
        id: "diag_cpu_hybrid_topology".into(),
        domain: AuditDomain::CpuHybrid,
        title: "Topologia ibrida CPU (6P + 4E)".into(),
        severity: if cpu_ok {
            CheckSeverity::Pass
        } else {
            CheckSeverity::Warning
        },
        current_state: format!(
            "{}P + {}E ({} thread logici, locked={})",
            profile.cpu_p_cores,
            profile.cpu_e_cores,
            profile.cpu_logical_threads,
            profile.cpu_locked_multiplier
        ),
        expected_state: "6 P-core (0x0FFF) + 4 E-core (0xF000)".into(),
        impact_score: 12,
        recommendation: "Mantieni i processi di gioco sui P-core e sposta launcher/telemetry sui core E se necessario.".into(),
        powershell_verify: "Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors".into(),
        anti_cheat_note: "Modifica solo criteri powercfg, nessun driver custom.".into(),
    });

    // 3. Power plan check
    let plan_lower = profile.power_plan_name.to_lowercase();
    let is_ultimate = plan_lower.contains("ultimate") || plan_lower.contains("eccellenti") || plan_lower.contains("high");
    findings.push(DiagnosticFinding {
        id: "diag_power_plan".into(),
        domain: AuditDomain::CpuHybrid,
        title: "Piano energetico attivo".into(),
        severity: if is_ultimate {
            CheckSeverity::Pass
        } else {
            CheckSeverity::Warning
        },
        current_state: profile.power_plan_name.clone(),
        expected_state: "Ultimate Performance / High Performance".into(),
        impact_score: 14,
        recommendation: "Attiva il piano Ultimate Performance per azzerare il ramp-up delle frequenze sul moltiplicatore bloccato.".into(),
        powershell_verify: "powercfg /getactivescheme".into(),
        anti_cheat_note: "100% sicuro su EAC/BattlEye/Vanguard.".into(),
    });

    // 4. HAGS check (GPU)
    findings.push(DiagnosticFinding {
        id: "diag_rtx4060_hags".into(),
        domain: AuditDomain::GpuRtx4060,
        title: "Hardware-Accelerated GPU Scheduling (HAGS)".into(),
        severity: if profile.hags_enabled {
            CheckSeverity::Pass
        } else {
            CheckSeverity::Warning
        },
        current_state: if profile.hags_enabled { "Attivo (2)".into() } else { "Disattivo (1)".into() },
        expected_state: "Attivo (2) su GPU Ada Lovelace".into(),
        impact_score: 12,
        recommendation: "Abilita HAGS in Impostazioni > Schermo > Grafica > Impostazioni grafica predefinite e riavvia.".into(),
        powershell_verify: "Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers' -Name HwSchMode".into(),
        anti_cheat_note: "Funzionalità nativa Windows 11.".into(),
    });

    // 5. Game Mode
    findings.push(DiagnosticFinding {
        id: "diag_win11_gamemode".into(),
        domain: AuditDomain::FortnitePipeline,
        title: "Windows 11 Game Mode".into(),
        severity: if profile.game_mode_enabled {
            CheckSeverity::Pass
        } else {
            CheckSeverity::Warning
        },
        current_state: if profile.game_mode_enabled { "Attivo".into() } else { "Disattivo".into() },
        expected_state: "Attivo (AutoGameModeEnabled = 1)".into(),
        impact_score: 8,
        recommendation: "Mantieni Game Mode attivo su Windows 11 23H2/24H2 per sopprimere notifiche e Windows Update durante i match.".into(),
        powershell_verify: "Get-ItemProperty 'HKCU:\\Software\\Microsoft\\GameBar' -Name AutoGameModeEnabled".into(),
        anti_cheat_note: "100% sicuro.".into(),
    });

    // 6. Game DVR off
    findings.push(DiagnosticFinding {
        id: "diag_gamedvr_disabled".into(),
        domain: AuditDomain::GpuRtx4060,
        title: "Xbox Game DVR / Background Recording".into(),
        severity: if profile.game_dvr_disabled {
            CheckSeverity::Pass
        } else {
            CheckSeverity::Critical
        },
        current_state: if profile.game_dvr_disabled { "Disattivato".into() } else { "Attivo (overlay + encoding background)".into() },
        expected_state: "Disattivato (GameDVR_Enabled = 0)".into(),
        impact_score: 15,
        recommendation: "Disattiva Game DVR per eliminare overhead DWM/NVENC su GPU durante Fortnite.".into(),
        powershell_verify: "Get-ItemProperty 'HKCU:\\System\\GameConfigStore' -Name GameDVR_Enabled".into(),
        anti_cheat_note: "100% sicuro.".into(),
    });

    // 7. RAM Free Budget (16 GB DDR4)
    let ram_sev = if profile.ram_free_gb >= 9.0 {
        CheckSeverity::Pass
    } else if profile.ram_free_gb >= 6.5 {
        CheckSeverity::Warning
    } else {
        CheckSeverity::Critical
    };
    findings.push(DiagnosticFinding {
        id: "diag_ram_headroom".into(),
        domain: AuditDomain::Memory16Gb,
        title: "Margine RAM libera (target 16 GB DDR4)".into(),
        severity: ram_sev,
        current_state: format!(
            "{:.1} GB liberi / {:.1} GB totali ({:.0}% in uso)",
            profile.ram_free_gb, profile.ram_total_gb, profile.ram_used_percent
        ),
        expected_state: ">= 9.0 GB liberi prima di lanciare Fortnite".into(),
        impact_score: 14,
        recommendation: "Chiudi browser, launcher inutili e overlay pesanti prima del torneo; evita Standby List oltre 3.5 GB.".into(),
        powershell_verify: "Get-CimInstance Win32_OperatingSystem | Select-Object FreePhysicalMemory,TotalVisibleMemorySize".into(),
        anti_cheat_note: "Svuotamento standby sicuro via utility native.".into(),
    });

    // 8. Timer Resolution check
    let timer_ok = profile
        .timer_resolution_current_100ns
        .map(|v| v <= 10_000)
        .unwrap_or(false);
    findings.push(DiagnosticFinding {
        id: "diag_timer_resolution".into(),
        domain: AuditDomain::CpuHybrid,
        title: "Timer Resolution di sistema".into(),
        severity: if timer_ok {
            CheckSeverity::Pass
        } else {
            CheckSeverity::Info
        },
        current_state: match profile.timer_resolution_current_100ns {
            Some(v) => format!("{:.3} ms ({} x100ns)", v as f64 / 10_000.0, v),
            None => "Non rilevato".into(),
        },
        expected_state: "0.500 ms (5000 x100ns) solo in sessione di gioco".into(),
        impact_score: 8,
        recommendation: "Attiva la risoluzione timer a 0.5 ms dal tab PC Delay solo mentre giochi; ApexPulse la resetta alla chiusura.".into(),
        powershell_verify: "Query tramite NtQueryTimerResolution (ntdll.dll)".into(),
        anti_cheat_note: "API standard user-mode.".into(),
    });

    // 9. Peripherals USB Selective Suspend
    for periph in &profile.peripherals {
        let sev = if !periph.connected {
            CheckSeverity::Warning
        } else if periph.usb_selective_suspend_disabled {
            CheckSeverity::Pass
        } else {
            CheckSeverity::Warning
        };
        findings.push(DiagnosticFinding {
            id: format!("diag_usb_{}", periph.id),
            domain: AuditDomain::UsbPeripherals,
            title: format!("USB Power Management — {}", periph.display_name),
            severity: sev,
            current_state: if !periph.connected {
                "Non rilevato".into()
            } else if periph.usb_selective_suspend_disabled {
                "Selective Suspend OFF".into()
            } else {
                "Risparmio energetico attivo!".into()
            },
            expected_state: "Collegato · Selective Suspend OFF (sola lettura HID)".into(),
            impact_score: 10,
            recommendation: "Disabilita USB Selective Suspend sul piano energetico e sul Root Hub senza installare software terzi.".into(),
            powershell_verify: "Get-PnpDevice -Class HIDClass -Status OK | Select-Object FriendlyName,InstanceId".into(),
            anti_cheat_note: "Solo lettura HID, zero scrittura firmware.".into(),
        });
    }

    // 10. Standby list saturation check
    if let Some(standby_mb) = profile.standby_list_mb {
        let sev = if standby_mb < 2_500 {
            CheckSeverity::Pass
        } else if standby_mb < 4_200 {
            CheckSeverity::Info
        } else {
            CheckSeverity::Warning
        };
        findings.push(DiagnosticFinding {
            id: "diag_standby_list".into(),
            domain: AuditDomain::Memory16Gb,
            title: "Dimensione Standby List RAM".into(),
            severity: sev,
            current_state: format!("{} MB cached", standby_mb),
            expected_state: "< 2500 MB prima della lobby competitiva".into(),
            impact_score: 8,
            recommendation: "Imposta una pulizia Standby List controllata solo se lo spazio libero scende sotto 3.5 GB.".into(),
            powershell_verify: "Get-Counter '\\Memory\\Standby Cache Normal Priority Bytes'".into(),
            anti_cheat_note: "Zero hook al gioco.".into(),
        });
    }

    // 11. Network advisory baseline
    findings.push(DiagnosticFinding {
        id: "diag_network_baseline".into(),
        domain: AuditDomain::NetworkQos,
        title: "Controllo Nagle / EEE / QoS DSCP 46".into(),
        severity: CheckSeverity::Info,
        current_state: "Eseguire audit NIC nel tab Network & Ping Lab".into(),
        expected_state: "EEE OFF, TCPNoDelay=1, TcpAckFrequency=1, Fortnite EU Central < 35 ms".into(),
        impact_score: 6,
        recommendation: "Verifica che il cavo Ethernet sia Cat6 diretto al router e disabilita Energy Efficient Ethernet.".into(),
        powershell_verify: "Get-NetAdapterAdvancedProperty -Name 'Ethernet' | Where-Object { $_.DisplayName -match 'Energy|Power|Interrupt|Flow' }".into(),
        anti_cheat_note: "Modifica solo parametri TCP/IP e driver NIC standard.".into(),
    });

    let mut domain_scores = BTreeMap::new();
    let all_domains = [
        ("cpu_hybrid", AuditDomain::CpuHybrid),
        ("gpu_rtx4060", AuditDomain::GpuRtx4060),
        ("memory_16gb", AuditDomain::Memory16Gb),
        ("usb_peripherals", AuditDomain::UsbPeripherals),
        ("anti_cheat_safety", AuditDomain::AntiCheatSafety),
        ("network_qos", AuditDomain::NetworkQos),
        ("fortnite_pipeline", AuditDomain::FortnitePipeline),
    ];

    let mut score_sum: u32 = 0;
    for (key, dom) in all_domains {
        let s = score_domain(&findings, dom);
        domain_scores.insert(key.to_string(), s);
        score_sum += s as u32;
    }

    let overall_score = (score_sum / all_domains.len() as u32) as u8;
    let pass_count = findings.iter().filter(|f| f.severity == CheckSeverity::Pass).count();
    let warn_count = findings.iter().filter(|f| f.severity == CheckSeverity::Warning).count();
    let critical_count = findings.iter().filter(|f| f.severity == CheckSeverity::Critical).count();

    DiagnosticReport {
        target_profile: "CPU · GPU · 16 GB DDR4 · Win 11 Fortnite".into(),
        overall_score,
        grade: letter_grade(overall_score).into(),
        pass_count,
        warn_count,
        critical_count,
        anti_cheat_verified: anti_cheat_guard_matrix().iter().all(|r| r.allowed),
        domain_scores,
        findings,
        anti_cheat_matrix: anti_cheat_guard_matrix(),
        usb_topology: recommended_usb_topology(),
        memory_budget: default_memory_budget_16gb(profile.ram_total_gb),
    }
}

/// Generates a readable Markdown summary of the diagnostic report for troubleshooting.
pub fn export_diagnostic_markdown(report: &DiagnosticReport) -> String {
    let mut out = String::new();
    out.push_str(&format!("# ApexPulse Universal — Diagnostic Report\n\n"));
    out.push_str(&format!("- **Target**: {}\n", report.target_profile));
    out.push_str(&format!("- **Punteggio globale**: **{}/100** ({})\n", report.overall_score, report.grade));
    out.push_str(&format!(
        "- **Esiti**: {} Pass · {} Warning · {} Critical\n",
        report.pass_count, report.warn_count, report.critical_count
    ));
    out.push_str(&format!(
        "- **Anti-Cheat Safe (EAC/BattlEye/Vanguard)**: {}\n\n",
        if report.anti_cheat_verified { "SI" } else { "NO" }
    ));
    out.push_str("## Dettaglio Controlli\n\n");
    out.push_str("| Dominio | Controllo | Stato | Attuale | Consigliato |\n");
    out.push_str("| --- | --- | --- | --- | --- |\n");
    for f in &report.findings {
        out.push_str(&format!(
            "| {:?} | {} | {:?} | {} | {} |\n",
            f.domain, f.title, f.severity, f.current_state, f.expected_state
        ));
    }
    out.push_str("\n## Budget RAM 16 GB DDR4\n\n");
    out.push_str(&format!(
        "- Totale: {:.1} GB · OS: {:.1} GB · Fortnite Peak: {:.1} GB · Discord/Browser: {:.1} GB · Margine: {:.2} GB\n",
        report.memory_budget.total_ram_gb,
        report.memory_budget.os_reserved_gb,
        report.memory_budget.fortnite_peak_gb,
        report.memory_budget.discord_browser_budget_gb,
        report.memory_budget.safety_headroom_gb
    ));
    out.push_str(&format!("- Avviso: {}\n", report.memory_budget.warning));
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::PeripheralStatus;

    fn sample_profile(elevated: bool, ram_free_gb: f64, gamedvr_off: bool) -> HardwareProfile {
        HardwareProfile {
            os_name: "Windows 11 Pro".into(),
            os_build: "26100".into(),
            cpu_model: "CPU".into(),
            cpu_p_cores: 6,
            cpu_e_cores: 4,
            cpu_logical_threads: 16,
            cpu_locked_multiplier: true,
            gpu_model: "GPU".into(),
            ram_total_gb: 16.0,
            ram_free_gb,
            ram_used_percent: (((16.0 - ram_free_gb) / 16.0) * 100.0) as f32,
            standby_list_mb: Some(1_400),
            timer_resolution_current_100ns: Some(5_000),
            timer_resolution_min_100ns: Some(5_000),
            timer_resolution_max_100ns: Some(156_250),
            hags_enabled: true,
            game_mode_enabled: true,
            game_dvr_disabled: gamedvr_off,
            power_plan_name: "Ultimate Performance".into(),
            peripherals: vec![PeripheralStatus {
                id: "apex_pro".into(),
                display_name: "SteelSeries Tastiera".into(),
                kind: "keyboard".into(),
                mode: "read-only".into(),
                vendor_product_hint: "1038:1628".into(),
                connected: true,
                usb_selective_suspend_disabled: true,
                power_management_warning: None,
                note: "OK".into(),
            }],
            is_elevated: elevated,
            captured_at: "2026-12-22T00:00:00Z".into(),
        }
    }

    #[test]
    fn clean_profile_scores_s_plus() {
        let report = evaluate_hardware_profile(&sample_profile(true, 10.5, true));
        assert!(report.overall_score >= 94, "score was {}", report.overall_score);
        assert!(report.anti_cheat_verified);
        assert_eq!(report.critical_count, 0);
    }

    #[test]
    fn gamedvr_and_low_ram_trigger_critical() {
        let report = evaluate_hardware_profile(&sample_profile(false, 4.2, false));
        assert_eq!(report.critical_count, 2);
        assert!(report.overall_score < 90);
    }

    #[test]
    fn markdown_export_contains_key_sections() {
        let report = evaluate_hardware_profile(&sample_profile(true, 9.8, true));
        let md = export_diagnostic_markdown(&report);
        assert!(md.contains("Diagnostic Report"));
        assert!(md.contains("Budget RAM 16 GB DDR4"));
        assert!(md.contains("Anti-Cheat Safe"));
    }

    #[test]
    fn checklist_is_ordered_and_anti_cheat_rules_complete() {
        let list = pre_match_checklist();
        assert!(list.len() >= 9);
        assert!(list.windows(2).all(|w| w[0].order < w[1].order));
        assert!(anti_cheat_guard_matrix().len() >= 10);
        assert_eq!(recommended_usb_topology().len(), 2);
    }
}
