Face recognition thresholds, speed optimizations, scaling rules, and card timing

## Thresholds (hardcoded, ignore DB face_threshold)
- MATCH_THRESHOLD: 0.38
- UNKNOWN_THRESHOLD: 0.5
- MIN_DETECTION_CONFIDENCE: 0.5 (TinyFaceDetector scoreThreshold)
- REQUIRED_CONSECUTIVE_MATCHES: 3
- SCAN_INTERVAL_MS: 100

## Speed Optimizations
- TinyFaceDetector (not SsdMobilenetv1) for all live scanning
- tinyFaceDetector + faceLandmark68TinyNet models (not full versions)
- Camera resolution: 640x480 (not 1280x720)
- Model warmup on blank canvas after loading
- isProcessingRef lock prevents frame stacking
- Parallel descriptor validation via Promise.all
- FaceMatcher built ONCE via faceMatcherRef — never rebuilt during scanning
- Camera + models loaded in parallel via Promise.all
- Canvas drawing throttled to 150ms via lastDrawTimeRef

## Scaling (250 participants)
- Descriptors loaded in chunks of 50 via range queries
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

## Rules
- Never switch back to SsdMobilenetv1 for live scanning
- inputSize: 224 for TinyFaceDetector
- 3 consecutive matches still required
- Average distance safety check on confirmation
- Call clearDescriptorCache() after re-uploading participant photos
