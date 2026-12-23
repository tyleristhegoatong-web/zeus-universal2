use super::Hardware;

pub fn advice(hw: &Hardware) -> Vec<String> {
    if !(hw.gpu_has("nvidia")) {
        return Vec::new();
    }
    vec!["NVIDIA: attiva Reflex in Fortnite; nel Pannello di controllo imposta Gestione energia su Prestazioni massime.".into()]
}
