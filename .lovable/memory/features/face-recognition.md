Face recognition thresholds, speed optimizations, and card timing rules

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
- FaceMatcher built ONCE after descriptors load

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
