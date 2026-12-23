use serde::{Deserialize, Serialize};

/// Real NVIDIA Profile Inspector (.nip) XML builder tuned for:
/// GPU (Ada Lovelace, 8 GB GDDR6) + Fortnite Performance Mode.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NipSetting {
    pub setting_id: u32,
    pub setting_id_hex: String,
    pub setting_name: String,
    pub setting_value: u32,
    pub setting_value_hex: String,
    pub value_type: String,
    pub human_value: String,
    pub rationale: String,
}

fn s(
    id: u32,
    name: &str,
    val: u32,
    value_type: &str,
    human: &str,
    rationale: &str,
) -> NipSetting {
    NipSetting {
        setting_id: id,
        setting_id_hex: format!("0x{:08X}", id),
        setting_name: name.into(),
        setting_value: val,
        setting_value_hex: format!("0x{:08X}", val),
        value_type: value_type.into(),
        human_value: human.into(),
        rationale: rationale.into(),
    }
}

pub fn rtx_4060_fortnite_nip_settings() -> Vec<NipSetting> {
    vec![
        s(
            0x1057EB71,
            "Power management mode",
            0x00000001,
            "Dword",
            "Prefer maximum performance",
            "Evita downclock dinamici della GPU durante pause brevi tra edit e peek.",
        ),
        s(
            0x00A06946,
            "Low Latency Mode",
            0x00000002,
            "Dword",
            "Ultra (NULL) — override if Reflex Off",
            "Limita coda pre-renderizzata a 0-1 fotogrammi quando Reflex non gestisce la pipeline.",
        ),
        s(
            0x20C1221E,
            "Threaded optimization",
            0x00000001,
            "Dword",
            "On",
            "Ottimizza dispatch multi-thread del driver NVIDIA sui 6 P-core + 4 E-core.",
        ),
        s(
            0x00198FFF,
            "Shader Cache Size",
            0x00019000,
            "Dword",
            "100 GB",
            "Previene shader eviction e ricompilazioni improvvise dopo patch stagionali.",
        ),
        s(
            0x00A879CF,
            "Vertical Sync",
            0x08416747,
            "Dword",
            "Force Off",
            "Rimuove qualsiasi ritardo buffering V-Sync lato driver.",
        ),
        s(
            0x00CE2691,
            "Texture filtering - Quality",
            0x00000014,
            "Dword",
            "High Performance",
            "Massimizza efficienza shading su GPU mantenendo chiarezza target.",
        ),
        s(
            0x00000000,
            "Texture filtering - Negative LOD bias",
            0x00000001,
            "Dword",
            "Clamp",
            "Riduce shimmering visivo su reti e griglie in movimento rapido.",
        ),
        s(
            0x0064B541,
            "Preferred refresh rate",
            0x00000001,
            "Dword",
            "Highest available",
            "Forza il refresh rate massimo del monitor (165 / 240 / 360 Hz).",
        ),
        s(
            0x101E61A9,
            "Maximum pre-rendered frames",
            0x00000001,
            "Dword",
            "1",
            "Riduce latenza click-to-photon evitando accodamenti CPU->GPU.",
        ),
        s(
            0x002C7F45,
            "CUDA - Force P2 State",
            0x00000000,
            "Dword",
            "Off",
            "Impedisce cali clock GDDR6 inutili durante sessioni gaming.",
        ),
        s(
            0x10ECDB82,
            "Antialiasing - Mode",
            0x00000001,
            "Dword",
            "Application-controlled",
            "Evita anti-aliasing driver pesanti in Performance Mode.",
        ),
        s(
            0x007BA09E,
            "Texture filtering - Trilinear optimization",
            0x00000000,
            "Dword",
            "On",
            "Leggero guadagno efficienza filtro texture su GPU.",
        ),
        s(
            0x208E55E3,
            "Enable Ansel",
            0x00000000,
            "Dword",
            "Off",
            "Disabilita hook Ansel in-game non utilizzato nel competitivo.",
        ),
        s(
            0x0021A13C,
            "Ultra Low Latency - CPL State",
            0x00000001,
            "Dword",
            "On",
            "Allinea lo stato Low Latency lato pannello controllo driver.",
        ),
    ]
}

fn xml_escape(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

pub fn render_fortnite_nip_xml(profile_label: &str) -> String {
    let settings = rtx_4060_fortnite_nip_settings();
    let mut xml = String::with_capacity(4096);
    xml.push_str("<?xml version=\"1.0\" encoding=\"utf-16\"?>\r\n");
    xml.push_str("<ArrayOfProfile>\r\n");
    xml.push_str("  <Profile>\r\n");
    xml.push_str(&format!(
        "    <ProfileName>{} — ApexPulse GPU</ProfileName>\r\n",
        xml_escape(profile_label)
    ));
    xml.push_str("    <Executeables>\r\n");
    xml.push_str("      <string>fortniteclient-win64-shipping.exe</string>\r\n");
    xml.push_str("      <string>fortniteclient-win64-shipping_eac_eos.exe</string>\r\n");
    xml.push_str("      <string>fortniteclient-win64-shipping_be.exe</string>\r\n");
    xml.push_str("    </Executeables>\r\n");
    xml.push_str("    <Settings>\r\n");

    for entry in settings {
        xml.push_str("      <ProfileSetting>\r\n");
        xml.push_str(&format!(
            "        <SettingNameInfo>{}</SettingNameInfo>\r\n",
            xml_escape(&entry.setting_name)
        ));
        xml.push_str(&format!("        <SettingID>{}</SettingID>\r\n", entry.setting_id));
        xml.push_str(&format!(
            "        <SettingValue>{}</SettingValue>\r\n",
            entry.setting_value
        ));
        xml.push_str(&format!(
            "        <ValueType>{}</ValueType>\r\n",
            xml_escape(&entry.value_type)
        ));
        xml.push_str("      </ProfileSetting>\r\n");
    }

    xml.push_str("    </Settings>\r\n");
    xml.push_str("  </Profile>\r\n");
    xml.push_str("</ArrayOfProfile>\r\n");
    xml
}

pub fn render_stock_rollback_nip_xml(profile_label: &str) -> String {
    format!(
        "<?xml version=\"1.0\" encoding=\"utf-16\"?>\r\n<ArrayOfProfile>\r\n  <Profile>\r\n    <ProfileName>{} — Reset Stock Defaults</ProfileName>\r\n    <Executeables>\r\n      <string>fortniteclient-win64-shipping.exe</string>\r\n    </Executeables>\r\n    <Settings />\r\n  </Profile>\r\n</ArrayOfProfile>\r\n",
        xml_escape(profile_label)
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_valid_rtx_4060_nip_profile() {
        let xml = render_fortnite_nip_xml("Fortnite");
        assert!(xml.contains("<ArrayOfProfile>"));
        assert!(xml.contains("fortniteclient-win64-shipping.exe"));
        assert!(xml.contains("Shader Cache Size"));
        assert!(xml.contains("Power management mode"));
        assert_eq!(rtx_4060_fortnite_nip_settings().len(), 14);
    }

    #[test]
    fn rollback_profile_is_empty_settings() {
        let xml = render_stock_rollback_nip_xml("Fortnite");
        assert!(xml.contains("<Settings />"));
    }
}
