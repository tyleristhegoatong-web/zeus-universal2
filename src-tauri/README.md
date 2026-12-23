# ApexPulse 13400F — Compilazione Desktop Windows 11 (Tauri v2)

Suite competitiva ottimizzata per **Windows 11 (23H2 / 24H2)**, **Intel Core i5-13400F**, **NVIDIA GeForce RTX 4060**, **16 GB DDR4**, **SteelSeries Apex Pro TKL Gen 3** e **Superstrike 2**.

## Prerequisiti
- Node.js 20+
- Rust stable (`rustup target add x86_64-pc-windows-msvc`)
- Visual Studio 2022 Build Tools (Desktop development with C++)
- WebView2 Runtime (già integrato in Windows 11)

## Comandi esatti
```powershell
# 1. Installa dipendenze frontend
npm install

# 2. Esegui test unitari backend Rust
cd src-tauri
cargo test

# 3. Avvia in sviluppo (desktop + frontend)
cd ..
npx tauri dev

# 4. Compila eseguibile Windows NSIS/MSI ottimizzato
npx tauri build
```

## Policy Anti-Cheat
- Nessuna DLL injection
- Nessuna modifica agli eseguibili di Fortnite o file protetti EAC/BattlEye/Vanguard
- Crosshair overlay realizzato come finestra desktop `WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE`
- Timer Resolution rilasciata automaticamente alla chiusura dell'applicazione
