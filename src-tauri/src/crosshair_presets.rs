use crate::models::CrosshairOverlayConfig;
use serde::{Deserialize, Serialize};

/// Competitive crosshair preset definition mirrored with the React Crosshair Studio.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrosshairPreset {
    pub id: String,
    pub name: String,
    pub category: String,
    pub shape: String,
    pub thickness: f32,
    pub length_x: f32,
    pub length_y: f32,
    pub gap: f32,
    pub dot: bool,
    pub dot_size: f32,
    pub outline: bool,
    pub outline_thickness: f32,
    pub color_hex: String,
    pub rotation_deg: f32,
    pub opacity: f32,
}

#[derive(Debug, Clone)]
struct CategorySpec {
    slug: &'static str,
    title: &'static str,
    shape: &'static str,
    color_base: &'static str,
    base_thick: f32,
    base_lx: f32,
    base_ly: f32,
    base_gap: f32,
    dot_default: bool,
    rot_default: f32,
}

const CATEGORIES: [CategorySpec; 9] = [
    CategorySpec {
        slug: "crimson_pro",
        title: "Crimson Pro",
        shape: "cross",
        color_base: "#FF2A4A",
        base_thick: 1.8,
        base_lx: 6.0,
        base_ly: 6.0,
        base_gap: 2.5,
        dot_default: true,
        rot_default: 0.0,
    },
    CategorySpec {
        slug: "micro_dot",
        title: "Micro Dot",
        shape: "dot",
        color_base: "#00FF9C",
        base_thick: 1.5,
        base_lx: 0.0,
        base_ly: 0.0,
        base_gap: 0.0,
        dot_default: true,
        rot_default: 0.0,
    },
    CategorySpec {
        slug: "box_fight_t",
        title: "Box Fight T",
        shape: "tshape",
        color_base: "#FFFFFF",
        base_thick: 2.0,
        base_lx: 5.5,
        base_ly: 6.0,
        base_gap: 3.0,
        dot_default: false,
        rot_default: 0.0,
    },
    CategorySpec {
        slug: "pump_diamond",
        title: "Pump Diamond",
        shape: "diamond",
        color_base: "#00E5FF",
        base_thick: 1.6,
        base_lx: 5.0,
        base_ly: 5.0,
        base_gap: 2.0,
        dot_default: true,
        rot_default: 45.0,
    },
    CategorySpec {
        slug: "tracker_circle",
        title: "Tracker Circle",
        shape: "circle",
        color_base: "#FFEA00",
        base_thick: 1.5,
        base_lx: 4.0,
        base_ly: 4.0,
        base_gap: 4.0,
        dot_default: true,
        rot_default: 0.0,
    },
    CategorySpec {
        slug: "x_reticle",
        title: "X Reticle",
        shape: "xshape",
        color_base: "#FF4D6D",
        base_thick: 1.7,
        base_lx: 5.5,
        base_ly: 5.5,
        base_gap: 2.2,
        dot_default: false,
        rot_default: 45.0,
    },
    CategorySpec {
        slug: "stretched_1680",
        title: "Stretched 1680",
        shape: "cross",
        color_base: "#38BDF8",
        base_thick: 2.0,
        base_lx: 5.0,
        base_ly: 6.5,
        base_gap: 2.8,
        dot_default: false,
        rot_default: 0.0,
    },
    CategorySpec {
        slug: "bracket_ar",
        title: "Bracket AR",
        shape: "bracket",
        color_base: "#A3E635",
        base_thick: 1.6,
        base_lx: 6.0,
        base_ly: 4.0,
        base_gap: 5.0,
        dot_default: true,
        rot_default: 0.0,
    },
    CategorySpec {
        slug: "winter_frost",
        title: "Winter Frost",
        shape: "cross",
        color_base: "#E0F2FE",
        base_thick: 1.5,
        base_lx: 4.5,
        base_ly: 4.5,
        base_gap: 2.0,
        dot_default: true,
        rot_default: 0.0,
    },
];

const VARIANT_SUFFIXES: [(&'static str, f32, f32, f32, bool, f32, &'static str); 12] = [
    ("Zero", 0.0, 0.0, -0.5, false, 1.0, ""),
    ("Tight", 0.0, -1.0, -1.0, true, 1.0, ""),
    ("Classic", 0.0, 0.0, 0.0, true, 0.95, ""),
    ("Bold", 0.8, 0.5, 0.5, true, 1.0, ""),
    ("Ghost", -0.3, -0.5, 0.5, false, 0.72, ""),
    ("Long", 0.0, 2.5, 0.5, true, 0.95, ""),
    ("Wide", 0.4, 1.0, 1.8, false, 0.9, ""),
    ("Crisp", 0.2, -0.5, -0.5, true, 1.0, "#FFFFFF"),
    ("Cyan", 0.0, 0.0, 0.0, true, 0.95, "#00F5FF"),
    ("Mint", 0.0, 0.5, 0.2, true, 0.95, "#00FF9C"),
    ("Crimson", 0.2, 0.5, 0.0, true, 0.96, "#FF2A4A"),
    ("Gold", 0.3, 0.0, 0.5, true, 0.92, "#FACC15"),
];

/// Curated signature pro presets added before the 108 parametric variants (= 116 total).
pub fn signature_pro_presets() -> Vec<CrosshairPreset> {
    vec![
        CrosshairPreset {
            id: "sig_apex_cashcup".into(),
            name: "Apex Cash Cup Zero".into(),
            category: "Signature Pro".into(),
            shape: "cross".into(),
            thickness: 1.6,
            length_x: 4.5,
            length_y: 4.5,
            gap: 2.0,
            dot: false,
            dot_size: 1.6,
            outline: true,
            outline_thickness: 1.0,
            color_hex: "#00FF9C".into(),
            rotation_deg: 0.0,
            opacity: 0.96,
        },
        CrosshairPreset {
            id: "sig_crimson_dot".into(),
            name: "Crimson Shotgun Micro".into(),
            category: "Signature Pro".into(),
            shape: "dot".into(),
            thickness: 1.5,
            length_x: 0.0,
            length_y: 0.0,
            gap: 0.0,
            dot: true,
            dot_size: 2.4,
            outline: true,
            outline_thickness: 1.2,
            color_hex: "#FF2A4A".into(),
            rotation_deg: 0.0,
            opacity: 1.0,
        },
        CrosshairPreset {
            id: "sig_box_fight_t".into(),
            name: "Box Fight White T".into(),
            category: "Signature Pro".into(),
            shape: "tshape".into(),
            thickness: 1.8,
            length_x: 5.0,
            length_y: 5.0,
            gap: 2.5,
            dot: true,
            dot_size: 1.4,
            outline: true,
            outline_thickness: 1.0,
            color_hex: "#FFFFFF".into(),
            rotation_deg: 0.0,
            opacity: 0.94,
        },
        CrosshairPreset {
            id: "sig_1680_cyan".into(),
            name: "1680x1080 Stretched Cyan".into(),
            category: "Signature Pro".into(),
            shape: "cross".into(),
            thickness: 1.8,
            length_x: 4.2,
            length_y: 5.8,
            gap: 2.4,
            dot: false,
            dot_size: 1.5,
            outline: true,
            outline_thickness: 1.0,
            color_hex: "#00E5FF".into(),
            rotation_deg: 0.0,
            opacity: 0.98,
        },
        CrosshairPreset {
            id: "sig_pump_ring".into(),
            name: "Pump Spread Ring".into(),
            category: "Signature Pro".into(),
            shape: "circle".into(),
            thickness: 1.4,
            length_x: 3.0,
            length_y: 3.0,
            gap: 5.0,
            dot: true,
            dot_size: 1.8,
            outline: true,
            outline_thickness: 0.9,
            color_hex: "#FACC15".into(),
            rotation_deg: 0.0,
            opacity: 0.88,
        },
        CrosshairPreset {
            id: "sig_winter_star".into(),
            name: "Winter Snowflake 45°".into(),
            category: "Signature Pro".into(),
            shape: "xshape".into(),
            thickness: 1.5,
            length_x: 5.2,
            length_y: 5.2,
            gap: 2.0,
            dot: true,
            dot_size: 1.6,
            outline: true,
            outline_thickness: 1.0,
            color_hex: "#BAE6FD".into(),
            rotation_deg: 45.0,
            opacity: 0.95,
        },
        CrosshairPreset {
            id: "sig_tracker_lime".into(),
            name: "SMG Tracker Lime".into(),
            category: "Signature Pro".into(),
            shape: "cross".into(),
            thickness: 1.5,
            length_x: 3.8,
            length_y: 3.8,
            gap: 1.8,
            dot: true,
            dot_size: 1.5,
            outline: true,
            outline_thickness: 1.0,
            color_hex: "#84CC16".into(),
            rotation_deg: 0.0,
            opacity: 0.92,
        },
        CrosshairPreset {
            id: "sig_no_outline_pro".into(),
            name: "Ultra Clean No Outline".into(),
            category: "Signature Pro".into(),
            shape: "cross".into(),
            thickness: 1.4,
            length_x: 5.0,
            length_y: 5.0,
            gap: 2.2,
            dot: false,
            dot_size: 1.4,
            outline: false,
            outline_thickness: 0.0,
            color_hex: "#22D3EE".into(),
            rotation_deg: 0.0,
            opacity: 0.96,
        },
    ]
}

/// Builds the full 116-preset competitive crosshair library (8 signature + 9 × 12 parametric).
pub fn build_crosshair_library() -> Vec<CrosshairPreset> {
    let mut presets = signature_pro_presets();
    for cat in &CATEGORIES {
        for (idx, &(suffix, d_thick, d_len, d_gap, outline, opacity, override_color)) in
            VARIANT_SUFFIXES.iter().enumerate()
        {
            let color = if override_color.is_empty() {
                cat.color_base
            } else {
                override_color
            };
            let thickness = (cat.base_thick + d_thick).clamp(1.0, 5.0);
            let length_x = if cat.shape == "dot" {
                0.0
            } else {
                (cat.base_lx + d_len).clamp(2.0, 14.0)
            };
            let length_y = if cat.shape == "dot" {
                0.0
            } else {
                (cat.base_ly + d_len).clamp(2.0, 14.0)
            };
            let gap = if cat.shape == "dot" {
                0.0
            } else {
                (cat.base_gap + d_gap).clamp(0.0, 12.0)
            };

            presets.push(CrosshairPreset {
                id: format!("{}_{:02}_{}", cat.slug, idx + 1, suffix.to_lowercase()),
                name: format!("{} {}", cat.title, suffix),
                category: cat.title.into(),
                shape: cat.shape.into(),
                thickness: (thickness * 10.0).round() / 10.0,
                length_x: (length_x * 10.0).round() / 10.0,
                length_y: (length_y * 10.0).round() / 10.0,
                gap: (gap * 10.0).round() / 10.0,
                dot: cat.dot_default || idx % 3 == 0,
                dot_size: if cat.shape == "dot" {
                    (2.0 + (idx as f32) * 0.25).min(4.8)
                } else {
                    1.6
                },
                outline,
                outline_thickness: if outline { 1.0 } else { 0.0 },
                color_hex: color.into(),
                rotation_deg: cat.rot_default,
                opacity,
            });
        }
    }
    presets
}

/// Converts a preset into an overlay runtime config ready for `crosshair_overlay.rs`.
pub fn preset_to_overlay_config(
    preset: &CrosshairPreset,
    resolution_preset: &str,
    hotkey: &str,
) -> CrosshairOverlayConfig {
    CrosshairOverlayConfig {
        enabled: true,
        hotkey: hotkey.into(),
        shape: preset.shape.clone(),
        thickness: preset.thickness,
        length_x: preset.length_x,
        length_y: preset.length_y,
        gap: preset.gap,
        dot: preset.dot,
        dot_size: preset.dot_size,
        outline: preset.outline,
        outline_thickness: preset.outline_thickness,
        outline_opacity: 0.85,
        color_hex: preset.color_hex.clone(),
        rotation_deg: preset.rotation_deg,
        opacity: preset.opacity,
        resolution_preset: resolution_preset.into(),
        offset_x: 0,
        offset_y: 0,
    }
}

/// Encodes a crosshair configuration into the portable `APX1:...` share code format.
pub fn encode_crosshair_apx1(cfg: &CrosshairOverlayConfig) -> String {
    let color_clean = cfg.color_hex.trim_start_matches('#');
    format!(
        "APX1:{};t={:.1};lx={:.1};ly={:.1};g={:.1};d={};ds={:.1};o={};ot={:.1};c={};r={:.0};a={:.2};ox={};oy={}",
        cfg.shape,
        cfg.thickness,
        cfg.length_x,
        cfg.length_y,
        cfg.gap,
        if cfg.dot { 1 } else { 0 },
        cfg.dot_size,
        if cfg.outline { 1 } else { 0 },
        cfg.outline_thickness,
        color_clean,
        cfg.rotation_deg,
        cfg.opacity,
        cfg.offset_x,
        cfg.offset_y
    )
}

/// Decodes an `APX1:...` string back into a `CrosshairOverlayConfig`, returning `None` if malformed.
pub fn decode_crosshair_apx1(code: &str) -> Option<CrosshairOverlayConfig> {
    let trimmed = code.trim();
    let rest = trimmed.strip_prefix("APX1:")?;
    let mut parts = rest.split(';');
    let shape = parts.next()?.to_string();
    let mut cfg = CrosshairOverlayConfig {
        enabled: true,
        hotkey: "F8".into(),
        shape,
        thickness: 1.8,
        length_x: 5.0,
        length_y: 5.0,
        gap: 2.5,
        dot: false,
        dot_size: 1.6,
        outline: true,
        outline_thickness: 1.0,
        outline_opacity: 0.85,
        color_hex: "#FF2A4A".into(),
        rotation_deg: 0.0,
        opacity: 0.96,
        resolution_preset: "1920x1080".into(),
        offset_x: 0,
        offset_y: 0,
    };

    for kv in parts {
        let (k, v) = kv.split_once('=')?;
        match k {
            "t" => cfg.thickness = v.parse().ok()?,
            "lx" => cfg.length_x = v.parse().ok()?,
            "ly" => cfg.length_y = v.parse().ok()?,
            "g" => cfg.gap = v.parse().ok()?,
            "d" => cfg.dot = v == "1",
            "ds" => cfg.dot_size = v.parse().ok()?,
            "o" => cfg.outline = v == "1",
            "ot" => cfg.outline_thickness = v.parse().ok()?,
            "c" => {
                if v.len() == 6 && v.chars().all(|c| c.is_ascii_hexdigit()) {
                    cfg.color_hex = format!("#{}", v.to_uppercase());
                } else {
                    return None;
                }
            }
            "r" => cfg.rotation_deg = v.parse().ok()?,
            "a" => cfg.opacity = v.parse().ok()?,
            "ox" => cfg.offset_x = v.parse().ok()?,
            "oy" => cfg.offset_y = v.parse().ok()?,
            _ => {}
        }
    }
    Some(cfg)
}

/// Renders a crisp standalone SVG preview string (64×64) for any crosshair config.
pub fn render_crosshair_svg(cfg: &CrosshairOverlayConfig) -> String {
    let cx = 32.0 + cfg.offset_x.clamp(-12, 12) as f32;
    let cy = 32.0 + cfg.offset_y.clamp(-12, 12) as f32;
    let mut svg = String::new();
    svg.push_str(&format!(
        "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"64\" height=\"64\" viewBox=\"0 0 64 64\">"
    ));
    svg.push_str(&format!(
        "<g transform=\"rotate({:.1} {:.1} {:.1})\" opacity=\"{:.2}\">",
        cfg.rotation_deg, cx, cy, cfg.opacity
    ));

    let draw_line = |buf: &mut String, x1: f32, y1: f32, x2: f32, y2: f32| {
        if cfg.outline && cfg.outline_thickness > 0.0 {
            buf.push_str(&format!(
                "<line x1=\"{:.2}\" y1=\"{:.2}\" x2=\"{:.2}\" y2=\"{:.2}\" stroke=\"#000000\" stroke-opacity=\"{:.2}\" stroke-width=\"{:.2}\" stroke-linecap=\"square\"/>",
                x1, y1, x2, y2, cfg.outline_opacity, cfg.thickness + cfg.outline_thickness * 2.0
            ));
        }
        buf.push_str(&format!(
            "<line x1=\"{:.2}\" y1=\"{:.2}\" x2=\"{:.2}\" y2=\"{:.2}\" stroke=\"{}\" stroke-width=\"{:.2}\" stroke-linecap=\"square\"/>",
            x1, y1, x2, y2, cfg.color_hex, cfg.thickness
        ));
    };

    match cfg.shape.as_str() {
        "circle" => {
            let r = (cfg.gap + cfg.length_x * 0.5).max(3.0);
            if cfg.outline {
                svg.push_str(&format!(
                    "<circle cx=\"{:.1}\" cy=\"{:.1}\" r=\"{:.2}\" fill=\"none\" stroke=\"#000000\" stroke-width=\"{:.2}\"/>",
                    cx, cy, r, cfg.thickness + cfg.outline_thickness * 2.0
                ));
            }
            svg.push_str(&format!(
                "<circle cx=\"{:.1}\" cy=\"{:.1}\" r=\"{:.2}\" fill=\"none\" stroke=\"{}\" stroke-width=\"{:.2}\"/>",
                cx, cy, r, cfg.color_hex, cfg.thickness
            ));
        }
        "tshape" => {
            draw_line(&mut svg, cx - cfg.gap - cfg.length_x, cy, cx - cfg.gap, cy);
            draw_line(&mut svg, cx + cfg.gap, cy, cx + cfg.gap + cfg.length_x, cy);
            draw_line(&mut svg, cx, cy + cfg.gap, cx, cy + cfg.gap + cfg.length_y);
        }
        "bracket" => {
            draw_line(&mut svg, cx - cfg.gap, cy - cfg.length_y, cx - cfg.gap, cy + cfg.length_y);
            draw_line(&mut svg, cx + cfg.gap, cy - cfg.length_y, cx + cfg.gap, cy + cfg.length_y);
        }
        "dot" => {}
        _ => {
            draw_line(&mut svg, cx - cfg.gap - cfg.length_x, cy, cx - cfg.gap, cy);
            draw_line(&mut svg, cx + cfg.gap, cy, cx + cfg.gap + cfg.length_x, cy);
            draw_line(&mut svg, cx, cy - cfg.gap - cfg.length_y, cx, cy - cfg.gap);
            draw_line(&mut svg, cx, cy + cfg.gap, cx, cy + cfg.gap + cfg.length_y);
        }
    }

    if cfg.dot {
        if cfg.outline {
            svg.push_str(&format!(
                "<circle cx=\"{:.1}\" cy=\"{:.1}\" r=\"{:.2}\" fill=\"#000000\"/>",
                cx, cy, cfg.dot_size * 0.5 + cfg.outline_thickness
            ));
        }
        svg.push_str(&format!(
            "<circle cx=\"{:.1}\" cy=\"{:.1}\" r=\"{:.2}\" fill=\"{}\"/>",
            cx, cy, cfg.dot_size * 0.5, cfg.color_hex
        ));
    }

    svg.push_str("</g></svg>");
    svg
}

/// Filters presets by category and case-insensitive search query.
pub fn filter_crosshair_presets(category: Option<&str>, query: &str) -> Vec<CrosshairPreset> {
    let q = query.trim().to_lowercase();
    build_crosshair_library()
        .into_iter()
        .filter(|p| {
            let cat_ok = category
                .filter(|c| !c.is_empty() && !c.eq_ignore_ascii_case("all"))
                .map(|c| p.category.eq_ignore_ascii_case(c))
                .unwrap_or(true);
            let q_ok = q.is_empty()
                || p.name.to_lowercase().contains(&q)
                || p.shape.to_lowercase().contains(&q)
                || p.color_hex.to_lowercase().contains(&q);
            cat_ok && q_ok
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn library_has_over_110_unique_presets() {
        let lib = build_crosshair_library();
        assert_eq!(lib.len(), 116);
        let ids: HashSet<&str> = lib.iter().map(|p| p.id.as_str()).collect();
        assert_eq!(ids.len(), 116);
    }

    #[test]
    fn apx1_roundtrip_preserves_geometry() {
        let first = &build_crosshair_library()[0];
        let cfg = preset_to_overlay_config(first, "1680x1080", "F8");
        let code = encode_crosshair_apx1(&cfg);
        let decoded = decode_crosshair_apx1(&code).expect("decode APX1");
        assert_eq!(decoded.shape, cfg.shape);
        assert_eq!(decoded.color_hex, cfg.color_hex);
        assert!((decoded.gap - cfg.gap).abs() < 0.05);
        assert!(decode_crosshair_apx1("INVALID").is_none());
    }

    #[test]
    fn svg_and_filter_work() {
        let filtered = filter_crosshair_presets(Some("Winter Frost"), "frost");
        assert_eq!(filtered.len(), 12);
        let cfg = preset_to_overlay_config(&filtered[0], "1920x1080", "F8");
        let svg = render_crosshair_svg(&cfg);
        assert!(svg.starts_with("<svg"));
        assert!(svg.contains("</svg>"));
    }
}
