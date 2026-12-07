# Data Privacy — CropSafe AI

- **Zero Persistent PII Storage:** CropSafe AI uses no external database and stores no farmer phone numbers, names, or uploaded photos on disk.
- **Ephemeral Processing:** Uploaded photos/audio are validated in memory, passed to Gemini only when `GEMINI_API_KEY` is configured, and discarded immediately after generating the Action Card.
- **In-Memory Cache:** `LruTtlCache` stores only hashed keys (`SHA-256`) and generated Action Cards for up to 15 minutes (`maxEntries = 100`).
- **Audit Hash:** Each Action Card includes a deterministic `SHA-256` audit hash of the intake digest, hazards, severity, and contacts without exposing raw inputs in logs.
