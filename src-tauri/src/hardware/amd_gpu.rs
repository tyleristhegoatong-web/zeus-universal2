use super::Hardware;

pub fn advice(hw: &Hardware) -> Vec<String> {
    if !(hw.gpu_has("radeon")) {
        return Vec::new();
    }
    vec!["Radeon: in Adrenalin attiva Anti-Lag e lascia spento Chill.".into()]
}
