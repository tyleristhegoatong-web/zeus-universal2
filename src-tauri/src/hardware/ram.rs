use super::Hardware;

pub fn advice(hw: &Hardware) -> Vec<String> {
    let mut out = Vec::new();
    if hw.ram_modules == 1 {
        out.push("RAM: un solo modulo, quindi probabilmente single channel. Aggiungine un secondo identico.".into());
    }
    // Stima: velocità JEDEC di base = XMP/EXPO probabilmente spento.
    let jedec_max = match hw.ram_type {
        26 => 2666,
        34 => 4800,
        _ => 0,
    };
    if jedec_max > 0 && hw.ram_speed > 0 && hw.ram_speed <= jedec_max {
        out.push(format!("RAM a {} MT/s: controlla nel BIOS se XMP/EXPO è attivo.", hw.ram_speed));
    }
    if hw.refresh_max_hz > hw.refresh_hz + 5 {
        out.push(format!("Monitor a {} Hz: in Impostazioni schermo puoi salire fino a {} Hz.", hw.refresh_hz, hw.refresh_max_hz));
    }
    out
}
