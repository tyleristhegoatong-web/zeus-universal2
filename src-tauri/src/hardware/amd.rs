use super::Hardware;

pub fn advice(hw: &Hardware) -> Vec<String> {
    if !hw.cpu_has("amd") {
        return Vec::new();
    }
    let mut out = vec!["Ryzen: installa i driver chipset AMD e usa il piano Bilanciato o Ryzen.".into()];
    if hw.cpu_has("x3d") {
        out.push("X3D: tieni attivi Game Mode e Xbox Game Bar, servono a scegliere i core con V-Cache sui modelli a due CCD.".into());
    }
    out
}
