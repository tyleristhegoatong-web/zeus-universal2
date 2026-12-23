use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// Comprehensive Fortnite Competitive Optimization Engine for:
/// CPU (6P + 4E) · GPU (8 GB) · 16 GB DDR4
/// SteelSeries Tastiera · Mouse.

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FortnitePreset {
    pub id: String,
    pub name: String,
    pub subtitle: String,
    pub description: String,
    pub fps_target: u32,
    pub resolution_x: u32,
    pub resolution_y: u32,
    pub rendering_mode: String,
    pub settings: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LaunchArgDescriptor {
    pub flag: String,
    pub label: String,
    pub description: String,
    pub safety_tier: String,
    pub default_enabled: bool,
    pub hardware_note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActuationBindRow {
    pub category: String,
    pub action: String,
    pub primary_bind: String,
    pub secondary_bind: String,
    pub actuation_mm: f32,
    pub rapid_trigger_enabled: bool,
    pub rapid_trigger_mm: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LaunchArgValidationReport {
    pub combined_string: String,
    pub warnings: Vec<String>,
    pub has_memory_risk: bool,
    pub has_renderer_conflict: bool,
}

pub const FORTNITE_USER_SETTINGS_SECTION: &str = "/Script/FortniteGame.FortGameUserSettings";

fn base_competitive_map(res_x: &str, res_y: &str, fps: &str, view_dist: &str, perf: bool) -> BTreeMap<String, String> {
    let mut m = BTreeMap::new();
    m.insert("ResolutionSizeX".into(), res_x.into());
    m.insert("ResolutionSizeY".into(), res_y.into());
    m.insert("LastUserConfirmedResolutionSizeX".into(), res_x.into());
    m.insert("LastUserConfirmedResolutionSizeY".into(), res_y.into());
    m.insert("DesiredScreenWidth".into(), res_x.into());
    m.insert("DesiredScreenHeight".into(), res_y.into());
    m.insert("FullscreenMode".into(), "0".into());
    m.insert("PreferredFullscreenMode".into(), "0".into());
    m.insert("bUseVSync".into(), "False".into());
    m.insert("FrameRateLimit".into(), format!("{}.000000", fps));
    m.insert("bShowGrass".into(), "False".into());
    m.insert("bMotionBlur".into(), "False".into());
    m.insert("bLatencyTweak1".into(), "2".into());
    m.insert("bLatencyTweak2".into(), "2".into());
    m.insert("bUseLowLatencyMode".into(), "True".into());
    m.insert("bDisableMouseAcceleration".into(), "True".into());
    m.insert("RayTracing".into(), "False".into());
    m.insert("bPreferFeatureLevelES31".into(), if perf { "True" } else { "False" }.into());
    m.insert("bPreferPerformanceMode".into(), if perf { "True" } else { "False" }.into());
    m.insert("MeshQuality".into(), "0".into());
    m.insert("sg.ResolutionQuality".into(), "100.000000".into());
    m.insert("sg.ViewDistanceQuality".into(), view_dist.into());
    m.insert("sg.AntiAliasingQuality".into(), if perf { "0" } else { "1" }.into());
    m.insert("sg.ShadowQuality".into(), "0".into());
    m.insert("sg.GlobalIlluminationQuality".into(), "0".into());
    m.insert("sg.ReflectionQuality".into(), "0".into());
    m.insert("sg.PostProcessQuality".into(), "0".into());
    m.insert("sg.TextureQuality".into(), if perf { "0" } else { "1" }.into());
    m.insert("sg.EffectsQuality".into(), "0".into());
    m.insert("sg.FoliageQuality".into(), "0".into());
    m.insert("sg.ShadingQuality".into(), "0".into());
    m
}

pub fn builtin_fortnite_presets() -> Vec<FortnitePreset> {
    vec![
        FortnitePreset {
            id: "cash_cup_max_fps".into(),
            name: "Cash Cup Max FPS (Low Delay)".into(),
            subtitle: "1920x1080 · Performance Mode · 360 Cap".into(),
            description: "Profilo torneo ottimizzato per GPU e CPU: ombre e foliage zero, view distance Epic per avvistamento endgame.".into(),
            fps_target: 360,
            resolution_x: 1920,
            resolution_y: 1080,
            rendering_mode: "Performance Mode (ES3.1)".into(),
            settings: base_competitive_map("1920", "1080", "360", "3", true),
        },
        FortnitePreset {
            id: "perf_mode_pro_240".into(),
            name: "Performance Mode 240Hz Locked".into(),
            subtitle: "1920x1080 · Frame Pacing Piatto · 240 Cap".into(),
            description: "Limita leggermente i picchi CPU nei fight affollati garantendo 1% Low FPS stabili su monitor 240 Hz.".into(),
            fps_target: 240,
            resolution_x: 1920,
            resolution_y: 1080,
            rendering_mode: "Performance Mode (ES3.1)".into(),
            settings: base_competitive_map("1920", "1080", "240", "2", true),
        },
        FortnitePreset {
            id: "stretched_1680".into(),
            name: "Stretched 1680x1080 Pro Boxfight".into(),
            subtitle: "1680x1080 · Close-Range Visibility".into(),
            description: "Riduce il carico pixel di ~12.5% sulla GPU offrendo visibilità ampia nei close fight.".into(),
            fps_target: 360,
            resolution_x: 1680,
            resolution_y: 1080,
            rendering_mode: "Performance Mode (ES3.1)".into(),
            settings: base_competitive_map("1680", "1080", "360", "2", true),
        },
        FortnitePreset {
            id: "low_ram_16gb_safe".into(),
            name: "16 GB DDR4 Anti-Stutter Safe".into(),
            subtitle: "1920x1080 · Zero Pagefile Spikes".into(),
            description: "Ottimizzato per 16 GB DDR4 quando Discord o browser restano aperti in background.".into(),
            fps_target: 240,
            resolution_x: 1920,
            resolution_y: 1080,
            rendering_mode: "Performance Mode (Low Meshes)".into(),
            settings: {
                let mut m = base_competitive_map("1920", "1080", "240", "1", true);
                m.insert("sg.ResolutionQuality".into(), "95.000000".into());
                m
            },
        },
        FortnitePreset {
            id: "dx12_clean_1080p".into(),
            name: "DX12 Balanced Clean".into(),
            subtitle: "1920x1080 · DirectX 12 · Reflex On+Boost".into(),
            description: "Modalità DX12 pulita senza ombre per sfruttare async shader caching della GPU.".into(),
            fps_target: 240,
            resolution_x: 1920,
            resolution_y: 1080,
            rendering_mode: "DirectX 12 (No Shadows)".into(),
            settings: base_competitive_map("1920", "1080", "240", "3", false),
        },
    ]
}

pub fn epic_launch_arg_catalog() -> Vec<LaunchArgDescriptor> {
    vec![
        LaunchArgDescriptor {
            flag: "-USEALLAVAILABLECORES".into(),
            label: "Usa tutti i thread CPU disponibili".into(),
            description: "Sfrutta i 6 P-core + 4 E-core (16 thread) gestiti da Intel Thread Director.".into(),
            safety_tier: "Consigliato".into(),
            default_enabled: true,
            hardware_note: "Ideale per CPU su Windows 11 23H2/24H2.".into(),
        },
        LaunchArgDescriptor {
            flag: "-NOSPLASH".into(),
            label: "Salta Splash Screen all'avvio".into(),
            description: "Velocizza l'entrata verso la schermata lobby.".into(),
            safety_tier: "Consigliato".into(),
            default_enabled: true,
            hardware_note: "Flag standard Unreal Engine 5.".into(),
        },
        LaunchArgDescriptor {
            flag: "-LANPLAY".into(),
            label: "Profilo packet rate bassa latenza".into(),
            description: "Minimizza il buffering client-server su Ethernet stabile.".into(),
            safety_tier: "Consigliato".into(),
            default_enabled: true,
            hardware_note: "Abbinato a Nagle Off e QoS DSCP 46.".into(),
        },
        LaunchArgDescriptor {
            flag: "-LIMITCLIENTTICKS".into(),
            label: "Limita tick client ridondanti".into(),
            description: "Aiuta a smussare picchi CPU durante endgame con molti giocatori.".into(),
            safety_tier: "Opzionale".into(),
            default_enabled: false,
            hardware_note: "Testare prima in Creative e scrim.".into(),
        },
        LaunchArgDescriptor {
            flag: "-NOTEXTURESTREAMING".into(),
            label: "Disattiva Texture Streaming".into(),
            description: "Aumenta sensibilmente l'uso di RAM/VRAM pre-caricando texture.".into(),
            safety_tier: "Attenzione 16 GB".into(),
            default_enabled: false,
            hardware_note: "Rischio pagefile stutter su 16 GB DDR4 se Discord/Chrome sono aperti.".into(),
        },
        LaunchArgDescriptor {
            flag: "-PREFERREDPROCESSOR 6".into(),
            label: "Preferisci i 6 P-Core ad alta frequenza".into(),
            description: "Suggerisce allo scheduler UE di assegnare i thread principali ai P-core.".into(),
            safety_tier: "Opzionale".into(),
            default_enabled: false,
            hardware_note: "Confrontare 1% low FPS con solo -USEALLAVAILABLECORES.".into(),
        },
        LaunchArgDescriptor {
            flag: "-DX12".into(),
            label: "Forza DirectX 12".into(),
            description: "Usare solo se Performance Mode è disattivato.".into(),
            safety_tier: "Opzionale".into(),
            default_enabled: false,
            hardware_note: "Incompatibile con -D3D11.".into(),
        },
        LaunchArgDescriptor {
            flag: "-D3D11".into(),
            label: "Forza DirectX 11".into(),
            description: "Utile per diagnostica micro-stutter o confronto shader.".into(),
            safety_tier: "Opzionale".into(),
            default_enabled: false,
            hardware_note: "Incompatibile con -DX12.".into(),
        },
    ]
}

pub fn validate_launch_args(flags: &[String], ram_gb: u32) -> LaunchArgValidationReport {
    let mut normalized: Vec<String> = Vec::new();
    let mut warnings = Vec::new();
    let mut has_memory_risk = false;
    let mut has_dx12 = false;
    let mut has_d3d11 = false;

    for raw in flags {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            continue;
        }
        let upper = trimmed.to_uppercase();
        if !normalized.iter().any(|existing| existing.to_uppercase() == upper) {
            normalized.push(trimmed.to_string());
        }
        if upper == "-NOTEXTURESTREAMING" && ram_gb <= 16 {
            has_memory_risk = true;
            warnings.push(
                "Attenzione: -NOTEXTURESTREAMING può saturare 16 GB DDR4 e causare stuttering.".into(),
            );
        }
        if upper == "-DX12" {
            has_dx12 = true;
        }
        if upper == "-D3D11" {
            has_d3d11 = true;
        }
    }

    let has_renderer_conflict = has_dx12 && has_d3d11;
    if has_renderer_conflict {
        warnings.push("Conflitto rilevato: non combinare -DX12 e -D3D11 nello stesso avvio.".into());
    }

    LaunchArgValidationReport {
        combined_string: normalized.join(" "),
        warnings,
        has_memory_risk,
        has_renderer_conflict,
    }
}

pub fn apex_pro_recommended_binds() -> Vec<ActuationBindRow> {
    vec![
        ActuationBindRow {
            category: "Movimento".into(),
            action: "Avanti / Indietro / Sinistra / Destra".into(),
            primary_bind: "W / S / A / D".into(),
            secondary_bind: "-".into(),
            actuation_mm: 0.4,
            rapid_trigger_enabled: true,
            rapid_trigger_mm: 0.2,
        },
        ActuationBindRow {
            category: "Movimento".into(),
            action: "Salto".into(),
            primary_bind: "Space".into(),
            secondary_bind: "Mouse Wheel Up".into(),
            actuation_mm: 0.5,
            rapid_trigger_enabled: true,
            rapid_trigger_mm: 0.3,
        },
        ActuationBindRow {
            category: "Movimento".into(),
            action: "Slide / Crouch".into(),
            primary_bind: "Left Ctrl".into(),
            secondary_bind: "C".into(),
            actuation_mm: 0.5,
            rapid_trigger_enabled: false,
            rapid_trigger_mm: 0.0,
        },
        ActuationBindRow {
            category: "Build".into(),
            action: "Muro (Wall)".into(),
            primary_bind: "Mouse 5 (Forward)".into(),
            secondary_bind: "Q".into(),
            actuation_mm: 0.2,
            rapid_trigger_enabled: true,
            rapid_trigger_mm: 0.1,
        },
        ActuationBindRow {
            category: "Build".into(),
            action: "Scala (Stair)".into(),
            primary_bind: "Mouse 4 (Back)".into(),
            secondary_bind: "V".into(),
            actuation_mm: 0.2,
            rapid_trigger_enabled: true,
            rapid_trigger_mm: 0.1,
        },
        ActuationBindRow {
            category: "Build".into(),
            action: "Pavimento (Floor)".into(),
            primary_bind: "C".into(),
            secondary_bind: "E".into(),
            actuation_mm: 0.2,
            rapid_trigger_enabled: true,
            rapid_trigger_mm: 0.1,
        },
        ActuationBindRow {
            category: "Build".into(),
            action: "Cono / Tetto (Cone)".into(),
            primary_bind: "Left Shift / Q".into(),
            secondary_bind: "Caps Lock".into(),
            actuation_mm: 0.2,
            rapid_trigger_enabled: true,
            rapid_trigger_mm: 0.1,
        },
        ActuationBindRow {
            category: "Edit".into(),
            action: "Modifica Struttura (Edit)".into(),
            primary_bind: "F".into(),
            secondary_bind: "Mouse Wheel Down (Reset)".into(),
            actuation_mm: 0.1,
            rapid_trigger_enabled: true,
            rapid_trigger_mm: 0.1,
        },
        ActuationBindRow {
            category: "Armi".into(),
            action: "Pompa (Shotgun Slot 1)".into(),
            primary_bind: "2".into(),
            secondary_bind: "3".into(),
            actuation_mm: 0.2,
            rapid_trigger_enabled: true,
            rapid_trigger_mm: 0.1,
        },
        ActuationBindRow {
            category: "Armi".into(),
            action: "AR / SMG (Slot 2-3)".into(),
            primary_bind: "3 / 4".into(),
            secondary_bind: "X / Z".into(),
            actuation_mm: 0.3,
            rapid_trigger_enabled: false,
            rapid_trigger_mm: 0.0,
        },
        ActuationBindRow {
            category: "Utility".into(),
            action: "Cure / Shield".into(),
            primary_bind: "5 / 6".into(),
            secondary_bind: "B / G".into(),
            actuation_mm: 0.8,
            rapid_trigger_enabled: false,
            rapid_trigger_mm: 0.0,
        },
    ]
}

/// Applies preset key/value updates cleanly to a GameUserSettings.ini buffer
/// preserving unrelated sections and comments.
pub fn apply_preset_to_ini(raw_ini: &str, preset: &FortnitePreset) -> String {
    let mut lines: Vec<String> = raw_ini.lines().map(|l| l.to_string()).collect();
    let mut in_target = false;
    let mut found_section = false;
    let mut updated_keys: BTreeMap<String, bool> = BTreeMap::new();

    for line in &mut lines {
        let trimmed = line.trim().to_string();
        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            if in_target {
                in_target = false;
            }
            if trimmed == format!("[{}]", FORTNITE_USER_SETTINGS_SECTION) {
                in_target = true;
                found_section = true;
            }
            continue;
        }
        if in_target {
            if let Some((k, _)) = trimmed.split_once('=') {
                let key_name = k.trim();
                if let Some(new_val) = preset.settings.get(key_name) {
                    *line = format!("{}={}", key_name, new_val);
                    updated_keys.insert(key_name.to_string(), true);
                }
            }
        }
    }

    if !found_section {
        lines.push(String::new());
        lines.push(format!("[{}]", FORTNITE_USER_SETTINGS_SECTION));
    }

    for (k, v) in &preset.settings {
        if !updated_keys.contains_key(k) {
            lines.push(format!("{}={}", k, v));
        }
    }

    lines.join("\r\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn provides_five_competitive_presets() {
        let presets = builtin_fortnite_presets();
        assert_eq!(presets.len(), 5);
        assert!(presets.iter().all(|p| p.settings.get("bUseVSync").map(String::as_str) == Some("False")));
    }

    #[test]
    fn flags_notexturestreaming_risk_on_16gb_ram() {
        let flags = vec!["-USEALLAVAILABLECORES".into(), "-NOTEXTURESTREAMING".into()];
        let report = validate_launch_args(&flags, 16);
        assert!(report.has_memory_risk);
        assert!(!report.warnings.is_empty());
    }

    #[test]
    fn detects_dx12_d3d11_conflict() {
        let flags = vec!["-DX12".into(), "-D3D11".into()];
        let report = validate_launch_args(&flags, 16);
        assert!(report.has_renderer_conflict);
    }

    #[test]
    fn applies_preset_cleanly_to_ini() {
        let preset = &builtin_fortnite_presets()[0];
        let base = format!("[{}]\r\nFrameRateLimit=60.000000\r\n", FORTNITE_USER_SETTINGS_SECTION);
        let result = apply_preset_to_ini(&base, preset);
        assert!(result.contains("FrameRateLimit=360.000000"));
        assert!(result.contains("bUseVSync=False"));
    }
}
