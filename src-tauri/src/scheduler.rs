use serde::{Deserialize, Serialize};

/// CPU (Raptor Lake / Alder Lake-S stepping) Hybrid Topology:
/// - 6 Performance Cores (HT Enabled) => Logical Processors 0..=11 (mask 0x0FFF)
/// - 4 Efficiency Cores (Single-Thread) => Logical Processors 12..=15 (mask 0xF000)
/// - Total: 10 physical cores / 16 logical threads.

pub const I5_13400F_PCORE_MASK: u64 = 0x0FFF;
pub const I5_13400F_ECORE_MASK: u64 = 0xF000;
pub const I5_13400F_ALL_MASK: u64 = 0xFFFF;
pub const I5_13400F_PCORE_PHYSICAL_NO_HT_MASK: u64 = 0x0555;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Win32PriorityDecoded {
    pub raw_value: u32,
    pub hex_value: String,
    pub quantum_length: String,
    pub quantum_type: String,
    pub foreground_boost: String,
    pub competitive_rating: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AffinityRecommendation {
    pub process_name: String,
    pub recommended_mask: u64,
    pub mask_hex: String,
    pub core_group: String,
    pub rationale: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MmcssProfileSpec {
    pub task_name: String,
    pub priority: u32,
    pub gpu_priority: u32,
    pub scheduling_category: String,
    pub sfio_priority: String,
    pub background_only: String,
}

/// Decodes the Windows `Win32PrioritySeparation` bitfield (6 bits: QQ TT BB).
pub fn decode_win32_priority_separation(val: u32) -> Win32PriorityDecoded {
    let bits = val & 0x3F;
    let quantum_bits = (bits >> 4) & 0x03;
    let type_bits = (bits >> 2) & 0x03;
    let boost_bits = bits & 0x03;

    let quantum_length = match quantum_bits {
        0 => "Default OS".into(),
        1 => "Long".into(),
        2 => "Short (Low Delay)".into(),
        _ => "Reserved".into(),
    };

    let quantum_type = match type_bits {
        0 => "Default OS".into(),
        1 => "Variable".into(),
        2 => "Fixed".into(),
        _ => "Reserved".into(),
    };

    let foreground_boost = match boost_bits {
        0 => "1:1 (No Boost)".into(),
        1 => "2:1 (Moderate)".into(),
        2 => "3:1 (Maximum Foreground)".into(),
        _ => "Reserved".into(),
    };

    let competitive_rating = match bits {
        0x26 => "Optimal (Short, Variable, 3:1 Foreground)".into(),
        0x28 => "Strong (Short, Fixed, 1:1 — test frame pacing)".into(),
        0x16 => "Balanced (Long, Variable, 3:1)".into(),
        0x02 => "Windows Default".into(),
        _ => "Custom".into(),
    };

    Win32PriorityDecoded {
        raw_value: val,
        hex_value: format!("0x{:02X}", bits),
        quantum_length,
        quantum_type,
        foreground_boost,
        competitive_rating,
    }
}

/// Produces safe affinity planning guidance for background apps alongside Fortnite.
/// Note: Anti-Cheat protected game executables must NOT be forcefully pinned by third-party injectors.
pub fn recommended_i5_13400f_affinities() -> Vec<AffinityRecommendation> {
    vec![
        AffinityRecommendation {
            process_name: "FortniteClient-Win64-Shipping.exe".into(),
            recommended_mask: crate::hardware::cpu_masks().2,
            mask_hex: format!("0x{:04X}", crate::hardware::cpu_masks().2),
            core_group: "Managed by Win11 Thread Director (HETEROPOLICY=4)".into(),
            rationale: "Non forzare SetProcessAffinityMask sul processo protetto da EAC/BattlEye; usa HETEROPOLICY=4.".into(),
        },
        AffinityRecommendation {
            process_name: "Discord.exe".into(),
            recommended_mask: crate::hardware::cpu_masks().1,
            mask_hex: format!("0x{:04X}", crate::hardware::cpu_masks().1),
            core_group: "4 E-Cores (Thread 12-15)".into(),
            rationale: "Sposta encoding voice/chat sugli E-core lasciando tutti i 6 P-core liberi per Fortnite.".into(),
        },
        AffinityRecommendation {
            process_name: "chrome.exe / msedge.exe".into(),
            recommended_mask: crate::hardware::cpu_masks().1,
            mask_hex: format!("0x{:04X}", crate::hardware::cpu_masks().1),
            core_group: "4 E-Cores (Thread 12-15)".into(),
            rationale: "Riduce interferenza tab secondarie sulla cache L2/L3 dei P-core.".into(),
        },
        AffinityRecommendation {
            process_name: "obs64.exe (if streaming)".into(),
            recommended_mask: crate::hardware::cpu_masks().1,
            mask_hex: format!("0x{:04X}", crate::hardware::cpu_masks().1),
            core_group: "4 E-Cores + NVENC GPU".into(),
            rationale: "Utilizza encoder NVENC AV1/H.264 dedicato sulla GPU senza gravare sui P-core.".into(),
        },
    ]
}

pub fn recommended_mmcss_profiles() -> Vec<MmcssProfileSpec> {
    vec![
        MmcssProfileSpec {
            task_name: "Games".into(),
            priority: 6,
            gpu_priority: 8,
            scheduling_category: "High".into(),
            sfio_priority: "High".into(),
            background_only: "False".into(),
        },
        MmcssProfileSpec {
            task_name: "Audio".into(),
            priority: 6,
            gpu_priority: 2,
            scheduling_category: "Medium".into(),
            sfio_priority: "High".into(),
            background_only: "True".into(),
        },
        MmcssProfileSpec {
            task_name: "Pro Audio".into(),
            priority: 1,
            gpu_priority: 8,
            scheduling_category: "High".into(),
            sfio_priority: "High".into(),
            background_only: "False".into(),
        },
    ]
}

/// Converts a 100ns Timer Resolution integer to human milliseconds.
pub fn timer_100ns_to_ms(units_100ns: u32) -> f64 {
    (units_100ns as f64) / 10_000.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_0x26_as_optimal_short_variable_3_to_1() {
        let d = decode_win32_priority_separation(0x26);
        assert_eq!(d.hex_value, "0x26");
        assert!(d.quantum_length.contains("Short"));
        assert_eq!(d.quantum_type, "Variable");
        assert!(d.foreground_boost.contains("3:1"));
        assert!(d.competitive_rating.contains("Optimal"));
    }

    #[test]
    fn validates_i5_13400f_masks_sum_to_all_16_threads() {
        assert_eq!(I5_13400F_PCORE_MASK | I5_13400F_ECORE_MASK, I5_13400F_ALL_MASK);
        assert_eq!(I5_13400F_PCORE_MASK & I5_13400F_ECORE_MASK, 0);
        assert_eq!(I5_13400F_PCORE_PHYSICAL_NO_HT_MASK.count_ones(), 6);
    }

    #[test]
    fn converts_timer_resolution_accurately() {
        assert!((timer_100ns_to_ms(5_000) - 0.5).abs() < 1e-6);
        assert!((timer_100ns_to_ms(156_250) - 15.625).abs() < 1e-6);
    }
}
