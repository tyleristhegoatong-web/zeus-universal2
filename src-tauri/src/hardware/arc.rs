use super::Hardware;

pub fn advice(hw: &Hardware) -> Vec<String> {
    if !(hw.gpu_has("arc")) {
        return Vec::new();
    }
    vec!["Intel Arc: aggiorna il driver e controlla che Resizable BAR sia attivo nel BIOS.".into()]
}
