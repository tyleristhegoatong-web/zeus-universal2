use super::Hardware;

/// (USB Vendor ID, marca, software). Per un brand nuovo aggiungi una riga.
const BRANDS: [(&str, &str, &str); 7] = [
    ("VID_046D", "Logitech", "G HUB"),
    ("VID_1532", "Razer", "Synapse"),
    ("VID_1038", "SteelSeries", "SteelSeries GG"),
    ("VID_1B1C", "Corsair", "iCUE"),
    ("VID_0951", "HyperX", "NGENUITY"),
    ("VID_258A", "Glorious", "Glorious CORE"),
    ("VID_31E3", "Wooting", "Wootility"),
];

pub fn advice(hw: &Hardware) -> Vec<String> {
    BRANDS
        .iter()
        .filter(|(vid, _, _)| hw.devices.iter().any(|d| d.to_uppercase().contains(vid)))
        .map(|(_, brand, app)| format!("{brand}: imposta DPI e polling rate in {app}, salva nel profilo onboard se disponibile e chiudi il software durante il gioco."))
        .collect()
}
