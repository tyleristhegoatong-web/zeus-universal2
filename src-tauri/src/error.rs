use thiserror::Error;

#[derive(Debug, Error)]
pub enum ApexError {
    #[error("Errore I/O sul filesystem: {0}")]
    Io(#[from] std::io::Error),

    #[error("Errore serializzazione JSON: {0}")]
    Serde(#[from] serde_json::Error),

    #[error("Permessi amministratore richiesti per applicare: {0}")]
    ElevationRequired(String),

    #[error("Operazione bloccata dalla policy Anti-Cheat: {0}")]
    AntiCheatPolicyBlocked(String),

    #[error("Chiave di registro o percorso non valido: {0}")]
    Registry(String),

    #[error("File di configurazione non trovato: {0}")]
    NotFound(String),

    #[error("Input non valido: {0}")]
    Validation(String),

    #[error("Errore Win32 API ({context}): {message}")]
    Win32 { context: String, message: String },

    #[error("Errore comando esterno ({command}): {stderr}")]
    CommandFailed { command: String, stderr: String },

    #[error("Errore runtime Tauri: {0}")]
    Tauri(String),
}

impl serde::Serialize for ApexError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

pub type ApexResult<T> = Result<T, ApexError>;
