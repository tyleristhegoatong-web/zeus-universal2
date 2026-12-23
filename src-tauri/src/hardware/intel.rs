use super::Hardware;

pub fn is_hybrid(hw: &Hardware) -> bool {
    // CPU ibride: i thread non sono né uguali né il doppio dei core.
    hw.cpu_has("intel") && hw.threads > hw.cores && hw.threads < hw.cores * 2
}

pub fn advice(hw: &Hardware) -> Vec<String> {
    if !hw.cpu_has("intel") {
        return Vec::new();
    }
    let mut out = vec!["Intel: usa un piano ad alte prestazioni e tieni attivo il core parking predefinito sui portatili.".into()];
    if is_hybrid(hw) {
        out.push("CPU ibrida: lascia gli E-core attivi, Thread Director gestisce il gioco sui P-core.".into());
    }
    out
}
