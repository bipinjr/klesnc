Face recognition thresholds, speed optimizations, scaling rules, and card timing

## Thresholds (hardcoded, ignore DB face_threshold)
- MATCH_THRESHOLD: 0.20 (80% match required)
- UNKNOWN_THRESHOLD: 0.5
- MIN_DETECTION_CONFIDENCE: 0.5 (TinyFaceDetector scoreThreshold)
- REQUIRED_CONSECUTIVE_MATCHES: 3
- SCAN_INTERVAL_MS: 80
- inputSize: 160 (fastest TinyFaceDetector size for live scanning)

## Speed Optimizations
- TinyFaceDetector (not SsdMobilenetv1) for all live scanning
- tinyFaceDetector + faceLandmark68TinyNet models (not full versions)
- Camera resolution: 640x480 (not 1280x720)
- forceWebGL() called BEFORE any faceapi operation — GPU acceleration
- findBestMatchFast() — manual euclidean distance loop, bypasses FaceMatcher overhead (5-10x faster for 20-50 people)
- prebuiltDescriptorsRef stores Float32Array descriptors — converted ONCE at load, never during scan
- FaceMatcher still built for compatibility but NOT used in scan loop
- Model warmup uses real video frame when available (better GPU priming)
- isProcessingRef lock prevents frame stacking
- Camera + models loaded in parallel via Promise.all
- Warmup + descriptor loading in parallel via Promise.all
- Canvas drawing throttled to 150ms via lastDrawTimeRef
- Single-query descriptor loading (no chunking/pagination) — all in one Supabase call
- Models cached by browser after first CDN load — second startup is instant
- Performance timing logs in scan loop (Detection ms + Matching ms)

## Scaling (250 participants)
- All descriptors loaded in single query (no pagination)
- SessionStorage cache with 10min TTL (keys: hm_face_descriptors_v2, hm_face_descriptors_ts)
- participantMapRef (Map) for O(1) lookup — never use array.find()
- After check-in: update Map locally, no full refetch
- Separate participant data query (no face_descriptor column)

## Card Display Timing
- Success card: 8 seconds with countdown ring (green → red at 3s)
- Already checked in: 5 seconds with countdown ring (amber → red at 2s)
- Failed: 3 seconds
- Progress bar at bottom drains matching countdown
- cardFadeIn + cardSlideIn animations on cards

## Loading UI (CheckIn.tsx)
- 4-step progress: Camera → Models → Faces → Ready
- loadStep state tracks current step (0-3)
- Step indicators with ✅/⏳/○ icons and color transitions

## Rules
- forceWebGL() called before ANY faceapi operation
- findBestMatchFast() used instead of faceapi.FaceMatcher.findBestMatch() in scan loop
- Float32Array conversion happens ONCE at load — never during scan
- Never switch back to SsdMobilenetv1 for live scanning
- inputSize: 160 for TinyFaceDetector (fastest) — never go higher for live scan
- 3 consecutive matches still required
- Average distance safety check on confirmation
- Call clearDescriptorCache() after re-uploading participant photos
- SCAN_INTERVAL_MS = 80 — never go below 80ms (CPU limit)
- Warmup uses real video frame when available
