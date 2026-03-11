Face recognition thresholds and rules — NEVER change these without explicit user request

## Thresholds (hardcoded, ignore DB face_threshold)
- MATCH_THRESHOLD: 0.38 (was 0.6 — strict match, same person)
- UNKNOWN_THRESHOLD: 0.5 (above = definitely different person)
- MIN_DETECTION_CONFIDENCE: 0.7 (ignore low quality frames)
- REQUIRED_CONSECUTIVE_MATCHES: 3 (multi-frame confirmation)
- SCAN_INTERVAL_MS: 200

## Rules
- Distance < 0.38 = same person ✅
- Distance 0.38–0.5 = uncertain ⚠️ — treat as unknown
- Distance > 0.5 = different person ❌
- 3 consecutive matching frames required before processing
- Average distance across 3 frames checked as final safety net
- consecutiveMatches reset on: no face, different face, uncertain match
- Progress dots shown during 3-frame confirmation
- Face descriptors validated: must be exactly 128 finite numbers
