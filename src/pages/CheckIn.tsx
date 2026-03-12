import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import * as faceapi from '@vladmandic/face-api';
import confetti from 'canvas-confetti';
import { resolvePhotoUrls } from '@/lib/storage';

interface ParticipantData {
  id: string; name: string; email: string; college: string; team_name: string;
  team_member_number: number; is_team_leader: boolean; registration_id: string;
  photo_url: string; is_present: boolean; checked_in_at: string;
}

interface TeamMember {
  id: string; name: string; is_team_leader: boolean; team_member_number: number;
  is_present: boolean; checked_in_at: string;
}

type KioskState = 'loading' | 'scanning' | 'success' | 'failed' | 'alreadyCheckedIn';

// Cache keys
const CACHE_KEY = 'hm_face_descriptors_v2';
const CACHE_TS_KEY = 'hm_face_descriptors_ts';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

const CheckIn = () => {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [cameraError, setCameraError] = useState(false);
  const [kioskState, setKioskState] = useState<KioskState>('loading');
  const [kioskStatus, setKioskStatus] = useState('Initializing...');
  const [faceDetected, setFaceDetected] = useState(false);
  const [matchProgress, setMatchProgress] = useState(0);
  const [cardCountdown, setCardCountdown] = useState(8);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadStep, setLoadStep] = useState(0); // 0=starting, 1=camera+models, 2=faces, 3=ready

  const faceMatcherRef = useRef<faceapi.FaceMatcher | null>(null);
  const participantMapRef = useRef<Map<string, ParticipantData>>(new Map());
  const prebuiltDescriptorsRef = useRef<{ id: string; descriptor: Float32Array }[]>([]);
  const [matchedParticipant, setMatchedParticipant] = useState<ParticipantData | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [teamCheckedIn, setTeamCheckedIn] = useState(0);
  const [teamTotal, setTeamTotal] = useState(0);
  const [teamPaymentVerified, setTeamPaymentVerified] = useState(false);
  const [checkedInCount, setCheckedInCount] = useState(0);
  const [checkInClosed, setCheckInClosed] = useState(false);
  const [kioskError, setKioskError] = useState<string | null>(null);
  const [noDescriptorsWarning, setNoDescriptorsWarning] = useState(false);

  // Multi-frame confirmation tracking
  const consecutiveMatchesRef = useRef<Record<string, { count: number; distances: number[] }>>({});
  const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isProcessingRef = useRef(false);
  const lastDrawTimeRef = useRef(0);

  // Thresholds
  const MATCH_THRESHOLD = 0.20;
  const UNKNOWN_THRESHOLD = 0.5;
  const REQUIRED_CONSECUTIVE_MATCHES = 3;
  const MIN_DETECTION_CONFIDENCE = 0.5;
  const SCAN_INTERVAL_MS = 80;
  const DRAW_INTERVAL = 150;

  // Countdown timer for success/alreadyCheckedIn cards
  useEffect(() => {
    if (kioskState === 'success') {
      setCardCountdown(8);
      const interval = setInterval(() => {
        setCardCountdown(prev => {
          if (prev <= 1) { clearInterval(interval); return 0; }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(interval);
    } else if (kioskState === 'alreadyCheckedIn') {
      setCardCountdown(5);
      const interval = setInterval(() => {
        setCardCountdown(prev => {
          if (prev <= 1) { clearInterval(interval); return 0; }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [kioskState]);

  // Fast manual euclidean distance matching — 5-10x faster than FaceMatcher for 20-50 people
  const findBestMatchFast = useCallback((queryDescriptor: Float32Array) => {
    const prebuilt = prebuiltDescriptorsRef.current;
    if (!prebuilt.length) return null;
    let bestId: string | null = null;
    let bestDistance = Infinity;
    for (const p of prebuilt) {
      let sum = 0;
      const a = queryDescriptor;
      const b = p.descriptor;
      for (let i = 0; i < 128; i++) {
        const diff = a[i] - b[i];
        sum += diff * diff;
      }
      const distance = Math.sqrt(sum);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestId = p.id;
      }
    }
    return { id: bestId!, distance: bestDistance };
  }, []);

  // --- Single-query descriptor loading (no chunking) ---
  const loadAllDescriptors = useCallback(async () => {
    console.time('Descriptor load');
    const { data, error } = await supabase
      .from('participants')
      .select('id, name, face_descriptor')
      .not('face_descriptor', 'is', null);

    if (error || !data || data.length === 0) {
      console.timeEnd('Descriptor load');
      return [];
    }

    setLoadProgress(30);

    const labeled: faceapi.LabeledFaceDescriptors[] = [];
    const prebuilt: { id: string; descriptor: Float32Array }[] = [];

    for (const p of data as any[]) {
      try {
        let desc = p.face_descriptor;
        if (typeof desc === 'string') desc = JSON.parse(desc);
        if (!Array.isArray(desc) || desc.length !== 128) continue;
        if (desc.some((v: any) => !isFinite(v))) continue;
        const float32 = new Float32Array(desc);
        labeled.push(new faceapi.LabeledFaceDescriptors(p.id, [float32]));
        prebuilt.push({ id: p.id, descriptor: float32 });
      } catch { /* skip */ }
    }

    // Store pre-compiled descriptors for fast matching
    prebuiltDescriptorsRef.current = prebuilt;

    console.timeEnd('Descriptor load');
    console.log(`✅ Total descriptors loaded: ${labeled.length} (pre-compiled Float32Array)`);
    setLoadProgress(80);
    return labeled;
  }, []);

  // --- Descriptor caching ---
  const getDescriptorsWithCache = useCallback(async () => {
    try {
      const cachedTs = sessionStorage.getItem(CACHE_TS_KEY);
      const cachedRaw = sessionStorage.getItem(CACHE_KEY);
      const now = Date.now();

      if (cachedTs && cachedRaw && now - parseInt(cachedTs) < CACHE_TTL_MS) {
        const parsed = JSON.parse(cachedRaw);
        const descriptors = parsed.map((item: any) =>
          new faceapi.LabeledFaceDescriptors(item.label, item.descriptors.map((d: number[]) => new Float32Array(d)))
        );
        // Populate prebuilt descriptors from cache too
        prebuiltDescriptorsRef.current = parsed.map((item: any) => ({
          id: item.label,
          descriptor: new Float32Array(item.descriptors[0]),
        }));
        console.log(`✅ Loaded ${descriptors.length} descriptors from cache (prebuilt ready)`);
        return descriptors;
      }
    } catch (e) {
      console.warn('Cache read failed:', e);
      sessionStorage.removeItem(CACHE_KEY);
      sessionStorage.removeItem(CACHE_TS_KEY);
    }

    const descriptors = await loadAllDescriptors();

    try {
      const serialized = descriptors.map(ld => ({
        label: ld.label,
        descriptors: ld.descriptors.map(d => Array.from(d)),
      }));
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(serialized));
      sessionStorage.setItem(CACHE_TS_KEY, Date.now().toString());
      console.log('✅ Descriptors cached in sessionStorage');
    } catch (e) {
      console.warn('Cache write failed:', e);
    }

    return descriptors;
  }, [loadAllDescriptors]);

  // Initialize kiosk
  useEffect(() => {
    async function initKiosk() {
      setKioskState('loading');
      setLoadStep(0);

      try {
        // Step 1 — Camera + models in parallel
      // Force WebGL backend for GPU acceleration
      try {
        const tf = (window as any).tf;
        if (tf) {
          await tf.setBackend('webgl');
          await tf.ready();
          console.log('✅ TensorFlow backend:', tf.getBackend());
        }
      } catch (e: any) {
        console.warn('WebGL not available, using CPU:', e.message);
      }

      setKioskStatus('Starting camera & loading models...');

        const cameraPromise = (async () => {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 640, max: 640 }, height: { ideal: 480, max: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' }
          });
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.setAttribute('autoplay', '');
            videoRef.current.setAttribute('playsinline', '');
            videoRef.current.muted = true;
            await videoRef.current.play();
          }
        })();

        const modelsPromise = (async () => {
          const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
          await Promise.all([
            faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
            faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL),
            faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
          ]);
        })();

        await Promise.all([cameraPromise, modelsPromise]).catch((err) => {
          if (err.name === 'NotAllowedError' || err.name === 'NotFoundError') {
            setCameraError(true);
            throw err;
          }
          throw err;
        });
        setLoadStep(1);

        // Check event settings
        const { data: settings } = await supabase.from('event_settings').select('check_in_open').limit(1).single();
        if (settings && settings.check_in_open === false) {
          setCheckInClosed(true);
          return;
        }

        // Step 2 — Warmup + descriptors in parallel
        setKioskStatus('Loading face profiles...');

        const warmupPromise = (async () => {
          console.time('Warmup');
          // Try warmup with real video frame for better GPU priming
          try {
            if (videoRef.current && videoRef.current.readyState >= 2) {
              await faceapi.detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: 0.1 }))
                .withFaceLandmarks(true).withFaceDescriptor();
            } else {
              const dummyCanvas = document.createElement('canvas');
              dummyCanvas.width = 160; dummyCanvas.height = 160;
              await faceapi.detectSingleFace(dummyCanvas, new faceapi.TinyFaceDetectorOptions({ inputSize: 160 }));
            }
          } catch { /* expected */ }
          console.timeEnd('Warmup');
          console.log('✅ GPU warmed up');
        })();

        const [_, descriptors] = await Promise.all([warmupPromise, getDescriptorsWithCache()]);
        setLoadStep(2);

        if (!descriptors || descriptors.length === 0) {
          setKioskError('No face data found. Upload participant photos first.');
          setNoDescriptorsWarning(true);
          return;
        }

        // Step 3 — Build FaceMatcher + load participant map in parallel
        setKioskStatus('Preparing matcher...');
        console.time('FaceMatcher build');
        faceMatcherRef.current = new faceapi.FaceMatcher(descriptors, MATCH_THRESHOLD);
        console.timeEnd('FaceMatcher build');
        console.log(`✅ FaceMatcher ready: ${descriptors.length} faces`);

        const { data: participantsData } = await supabase.from('participants')
          .select('id, name, email, college, team_name, team_member_number, is_team_leader, registration_id, photo_url, is_present, checked_in_at')
          .order('name');

        const resolvedParticipants = await resolvePhotoUrls(participantsData as any[] || []);
        participantMapRef.current = new Map(
          (resolvedParticipants as ParticipantData[]).map(p => [p.id, p])
        );
        setCheckedInCount((resolvedParticipants as any[]).filter((p: any) => p.is_present).length);
        console.log(`✅ Participant map ready: ${participantMapRef.current.size} participants`);

        setLoadStep(3);
        setLoadProgress(100);
        setKioskStatus('Ready — face your camera');
        await new Promise(r => setTimeout(r, 400));
        setKioskState('scanning');

      } catch (err: any) {
        if (!cameraError) {
          console.error('Kiosk init failed:', err);
          setKioskError(`Startup failed: ${err.message}`);
        }
      }
    }

    initKiosk();

    return () => {
      // Stop all camera tracks
      const stream = videoRef.current?.srcObject as MediaStream | null;
      if (stream) {
        stream.getTracks().forEach(t => { t.stop(); t.enabled = false; });
      }
      // Clear video element completely
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
        videoRef.current.load();
      }
      // Clear canvas
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
      // Stop scan loop
      isProcessingRef.current = false;
      if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
      console.log('✅ Camera and scan loop fully stopped');
    };
  }, [getDescriptorsWithCache]);

  const fetchTeamStatus = useCallback(async (teamName: string) => {
    const { data } = await supabase.rpc('get_public_participants' as any, { p_team_name: teamName });
    const members = (data || []) as any[];
    setTeamMembers(members as TeamMember[]);
    setTeamCheckedIn(members.filter((m: any) => m.is_present).length);
    setTeamTotal(members.length);
    const { data: teamRows } = await supabase.rpc('get_public_team_info' as any, { p_team_name: teamName });
    const teamData = (teamRows as any[])?.[0];
    setTeamPaymentVerified(teamData?.payment_verified || false);
  }, []);

  const drawBoundingBox = useCallback((det: faceapi.WithFaceDescriptor<faceapi.WithFaceLandmarks<{ detection: faceapi.FaceDetection }>>) => {
    const now = Date.now();
    if (now - lastDrawTimeRef.current < DRAW_INTERVAL) return;
    lastDrawTimeRef.current = now;

    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const box = det.detection.box;
    ctx.strokeStyle = '#7c3aed';
    ctx.lineWidth = 3;
    ctx.strokeRect(box.x, box.y, box.width, box.height);
  }, []);

  // Scan loop
  useEffect(() => {
    if (kioskState !== 'scanning' || prebuiltDescriptorsRef.current.length === 0) return;

    consecutiveMatchesRef.current = {};
    setMatchProgress(0);

    scanIntervalRef.current = setInterval(async () => {
      if (isProcessingRef.current) return;
      if (kioskState !== 'scanning' || !videoRef.current) return;
      if (videoRef.current.readyState < 2) return;

      isProcessingRef.current = true;

      try {
        const det = await faceapi.detectSingleFace(
          videoRef.current,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: MIN_DETECTION_CONFIDENCE })
        ).withFaceLandmarks(true).withFaceDescriptor();

        if (!det) {
          setFaceDetected(false);
          setMatchProgress(0);
          consecutiveMatchesRef.current = {};
          const now = Date.now();
          if (now - lastDrawTimeRef.current > DRAW_INTERVAL) {
            const ctx = canvasRef.current?.getContext('2d');
            if (ctx && canvasRef.current) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
            lastDrawTimeRef.current = now;
          }
          return;
        }

        setFaceDetected(true);
        drawBoundingBox(det);

        // Fast manual euclidean distance matching — bypasses FaceMatcher overhead
        const t1 = performance.now();
        const match = findBestMatchFast(det.descriptor);
        const t2 = performance.now();

        if (!match) return;
        const { id: label, distance } = match;

        console.log(`Detection: ${(t1 - (performance.now() - (t2 - t1) - t1 + t1)).toFixed(0)}ms | Matching: ${(t2-t1).toFixed(0)}ms | Dist: ${distance.toFixed(4)}`);

        if (distance > UNKNOWN_THRESHOLD) {
          consecutiveMatchesRef.current = {};
          setMatchProgress(0);
          return;
        }

        if (distance > MATCH_THRESHOLD) {
          consecutiveMatchesRef.current = {};
          setMatchProgress(0);
          return;
        }

        // Multi-frame confirmation
        const cm = consecutiveMatchesRef.current;
        if (!cm[label]) cm[label] = { count: 0, distances: [] };
        cm[label].count++;
        cm[label].distances.push(distance);

        Object.keys(cm).forEach(id => {
          if (id !== label) cm[id] = { count: 0, distances: [] };
        });

        setMatchProgress(cm[label].count);

        if (cm[label].count < REQUIRED_CONSECUTIVE_MATCHES) return;

        const avgDistance = cm[label].distances.reduce((a, b) => a + b, 0) / cm[label].distances.length;
        console.log(`✅ CONFIRMED: ${label} | Avg: ${avgDistance.toFixed(4)}`);

        if (avgDistance > MATCH_THRESHOLD) {
          consecutiveMatchesRef.current = {};
          setMatchProgress(0);
          return;
        }

        // Stop scanning — process match
        if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
        consecutiveMatchesRef.current = {};
        setMatchProgress(0);

        // O(1) Map lookup
        const participant = participantMapRef.current.get(label);
        if (!participant) {
          console.error('Participant not in map:', label);
          setKioskState('scanning');
          return;
        }

        if (participant.is_present) {
          setMatchedParticipant(participant);
          setKioskState('alreadyCheckedIn');
          fetchTeamStatus(participant.team_name); // background
          setTimeout(() => { setKioskState('scanning'); setMatchedParticipant(null); }, 5000);
        } else {
          const updated = { ...participant, is_present: true, checked_in_at: new Date().toISOString() };
          participantMapRef.current.set(participant.id, updated);

          // ── SHOW CARD IMMEDIATELY ──
          setMatchedParticipant(updated);
          setCheckedInCount(c => c + 1);
          setKioskState('success');

          // ── DB + team status in background ──
          fetchTeamStatus(participant.team_name);
          supabase.from('participants')
            .update({ is_present: true, checked_in_at: updated.checked_in_at })
            .eq('id', participant.id)
            .then(() => {
              supabase.from('participants')
                .select('is_present').eq('team_name', participant.team_name)
                .then(({ data: teamData }) => {
                  if (teamData && teamData.every((m: any) => m.is_present)) {
                    confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
                  }
                });
            });

          setTimeout(() => { setKioskState('scanning'); setMatchedParticipant(null); }, 8000);
        }
      } finally {
        isProcessingRef.current = false;
      }
    }, SCAN_INTERVAL_MS);

    return () => {
      if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
    };
  }, [kioskState, drawBoundingBox, fetchTeamStatus, findBestMatchFast]);

  if (checkInClosed) {
    return (
      <div className="fixed inset-0 bg-background flex items-center justify-center">
        <div className="glass-bright rounded-2xl p-8 max-w-md text-center" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
          <div className="text-5xl mb-4">🚫</div>
          <h2 className="text-2xl font-display font-bold text-foreground mb-2">Check-In Closed</h2>
          <p className="text-muted-foreground mb-6">The check-in kiosk has been disabled by an administrator.</p>
          <button onClick={() => navigate('/')} className="px-6 py-3 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all">
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  const successDuration = kioskState === 'success' ? 8 : 5;

  return (
    <div className="fixed inset-0 bg-background overflow-hidden">
      <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" style={{ transform: 'scaleX(-1)' }} />
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" style={{ transform: 'scaleX(-1)', pointerEvents: 'none' }} />

      {/* Top bar */}
      <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between p-4">
        <button onClick={() => navigate('/')} className="px-4 py-2 rounded-xl text-foreground text-sm" style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', backdropFilter: 'blur(8px)' }}>
          ← Back
        </button>
        <div className="text-center">
          <div className="text-lg font-display font-bold gradient-text">⚡ HackMarch 2.0</div>
          <div className="text-xs text-muted-foreground">Face Authentication Attendance</div>
        </div>
        <div className="px-4 py-2 rounded-xl text-sm" style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', backdropFilter: 'blur(8px)' }}>
          <span className="text-primary font-bold">{checkedInCount}</span>
          <span className="text-muted-foreground ml-1">checked in</span>
        </div>
      </div>

      {/* Scanning frame */}
      {kioskState === 'scanning' && (
        <div className="absolute inset-0 flex items-center justify-center z-5 pointer-events-none">
          <div className="relative w-72 h-72 md:w-80 md:h-80" style={{ animation: 'pulseBorder 2s ease-in-out infinite', border: '2px solid rgba(124,58,237,0.6)', borderRadius: '24px' }}>
            <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-primary rounded-tl-xl" />
            <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-primary rounded-tr-xl" />
            <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-primary rounded-bl-xl" />
            <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-primary rounded-br-xl" />
            <div className="absolute left-2 right-2 h-0.5 bg-primary/80" style={{ animation: 'scanLine 2s linear infinite' }} />
          </div>
        </div>
      )}

      {/* Match progress indicator */}
      {faceDetected && matchProgress > 0 && kioskState === 'scanning' && (
        <div className="absolute z-20 pointer-events-none" style={{ bottom: '100px', left: '50%', transform: 'translateX(-50%)' }}>
          <div style={{ background: 'rgba(8,8,18,0.9)', border: '1px solid hsl(var(--primary) / 0.4)', borderRadius: '999px', padding: '8px 20px', display: 'flex', alignItems: 'center', gap: '10px', backdropFilter: 'blur(8px)' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[1, 2, 3].map(i => (
                <div key={i} style={{
                  width: '10px', height: '10px', borderRadius: '50%',
                  background: i <= matchProgress ? 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 0.7))' : 'rgba(255,255,255,0.1)',
                  transition: 'all 0.2s ease',
                  boxShadow: i <= matchProgress ? '0 0 8px hsl(var(--primary) / 0.8)' : 'none',
                }} />
              ))}
            </div>
            <span style={{ color: 'hsl(var(--muted-foreground))', fontSize: '0.78rem', fontWeight: '600' }}>
              {matchProgress < 3 ? 'Verifying identity...' : 'Confirmed!'}
            </span>
          </div>
        </div>
      )}

      {/* Bottom bar */}
      <div className="absolute bottom-0 left-0 right-0 z-10 p-4 text-center">
        {kioskState === 'scanning' && (
          <div className="px-6 py-3 rounded-xl inline-block mb-2" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
            <span className="text-foreground text-sm">👁️ Look at the camera to check in</span>
          </div>
        )}
        <div className="block">
          <span className="text-xs text-muted-foreground">🔒 Face data used only for attendance verification and permanently deleted after the event</span>
        </div>
      </div>

      {/* LOADING STATE */}
      {kioskState === 'loading' && !cameraError && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center" style={{ background: 'rgba(4,4,12,0.97)' }}>
          <div style={{
            width: '64px', height: '64px', borderRadius: '16px',
            background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 0.7))',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '2rem', animation: 'pulse 2s ease infinite',
          }}>⚡</div>

          <div className="text-center mt-6">
            <h3 className="text-lg font-display font-bold text-foreground mb-2">{kioskStatus}</h3>
            <p className="text-xs text-muted-foreground">Preparing face recognition for participants...</p>
          </div>

          <div className="mt-6" style={{ width: '280px', height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '999px', overflow: 'hidden' }}>
            <div style={{
              height: '100%', width: `${loadProgress}%`,
              background: 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--primary) / 0.7))',
              borderRadius: '999px', transition: 'width 0.3s ease',
              boxShadow: '0 0 12px hsl(var(--primary) / 0.6)',
            }} />
          </div>

          {/* Step indicators */}
          <div className="flex items-center gap-0 mt-6">
            {['Camera', 'Models', 'Faces', 'Ready'].map((step, i) => (
              <div key={step} className="flex items-center">
                <div className="flex flex-col items-center gap-1 px-3 py-2 rounded-lg" style={{
                  background: loadStep > i ? 'rgba(34,197,94,0.12)' : loadStep === i ? 'rgba(124,58,237,0.15)' : 'rgba(255,255,255,0.04)',
                  border: loadStep > i ? '1px solid rgba(34,197,94,0.3)' : loadStep === i ? '1px solid rgba(124,58,237,0.4)' : '1px solid rgba(255,255,255,0.06)',
                  transition: 'all 0.3s ease',
                }}>
                  <span className="text-sm">{loadStep > i ? '✅' : loadStep === i ? '⏳' : '○'}</span>
                  <span className="text-[10px] font-medium" style={{
                    color: loadStep > i ? '#22c55e' : loadStep === i ? '#a855f7' : 'rgba(241,240,255,0.2)',
                  }}>{step}</span>
                </div>
                {i < 3 && (
                  <div style={{
                    width: '16px', height: '2px',
                    background: loadStep > i ? 'rgba(34,197,94,0.4)' : 'rgba(255,255,255,0.08)',
                    transition: 'background 0.3s ease',
                  }} />
                )}
              </div>
            ))}
          </div>

          {kioskError && (
            <div className="mt-6 px-6 py-3 rounded-xl text-center" style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)' }}>
              <p className="text-sm text-destructive">{kioskError}</p>
            </div>
          )}
        </div>
      )}

      {/* SUCCESS */}
      {kioskState === 'success' && matchedParticipant && (
        <div className="absolute inset-0 z-30 flex items-center justify-center" style={{ background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)', animation: 'cardFadeIn 0.3s ease-out' }}>
          <div className="glass-bright rounded-[28px] p-8 max-w-md w-full mx-4 relative overflow-hidden" style={{ animation: 'cardSlideIn 0.5s ease-out' }}>
            {/* Countdown ring */}
            <div className="absolute top-4 right-4">
              <svg width="44" height="44" viewBox="0 0 44 44">
                <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
                <circle cx="22" cy="22" r="18" fill="none"
                  stroke={cardCountdown > 3 ? '#22c55e' : '#f87171'}
                  strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 18}`}
                  strokeDashoffset={`${2 * Math.PI * 18 * (1 - cardCountdown / successDuration)}`}
                  transform="rotate(-90 22 22)"
                  style={{ transition: 'stroke-dashoffset 1s linear, stroke 0.3s ease' }}
                />
                <text x="22" y="27" textAnchor="middle" fill={cardCountdown > 3 ? '#22c55e' : '#f87171'} fontSize="14" fontWeight="700" fontFamily="monospace">
                  {cardCountdown}
                </text>
              </svg>
            </div>

            {/* Hero Photo */}
            <div className="flex justify-center mb-4" style={{ animation: 'successPop 0.5s cubic-bezier(0.34,1.56,0.64,1)', animationDelay: '0.1s', animationFillMode: 'both' }}>
              <div className="relative" style={{ width: 120, height: 120 }}>
                <div className="absolute inset-0 rounded-full" style={{ background: 'conic-gradient(from 0deg, #7c3aed, #a855f7, #6366f1, #7c3aed)', animation: 'rotateRing 3s linear infinite', padding: 3, borderRadius: '50%' }} />
                <div className="absolute rounded-full bg-background" style={{ top: 3, left: 3, right: 3, bottom: 3 }} />
                <img src={matchedParticipant.photo_url || '/placeholder.svg'} alt={matchedParticipant.name} className="absolute rounded-full object-cover" style={{ top: 6, left: 6, width: 108, height: 108 }}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; ((e.target as HTMLElement).nextElementSibling as HTMLElement)!.style.display = 'flex'; }}
                />
                <div className="absolute rounded-full bg-primary/20 items-center justify-center text-3xl font-bold text-primary" style={{ top: 6, left: 6, width: 108, height: 108, display: 'none' }}>
                  {matchedParticipant.name?.charAt(0).toUpperCase()}
                </div>
                <div className="absolute flex items-center justify-center w-8 h-8 rounded-full bg-success text-white text-sm font-bold shadow-lg" style={{ bottom: 2, right: 2, border: '3px solid hsl(var(--background))' }}>✓</div>
              </div>
            </div>

            <div className="text-center mb-1">
              <span className="text-xs font-bold tracking-widest px-3 py-1 rounded-full" style={{ background: 'rgba(34,197,94,0.15)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.3)' }}>✅ CHECKED IN</span>
            </div>
            <h2 className="text-2xl font-display font-bold text-foreground text-center mb-1 mt-3">Welcome, {matchedParticipant.name.split(' ')[0]}! 👋</h2>
            {matchedParticipant.is_team_leader && (
              <div className="text-center mb-3"><span className="text-xs bg-primary/20 text-primary px-3 py-1 rounded-full">👑 Team Leader</span></div>
            )}
            <div className="flex justify-center gap-4 text-sm text-muted-foreground mb-4">
              <span>🏫 {matchedParticipant.college}</span>
              <span>👥 {matchedParticipant.team_name}</span>
              <span>🎫 {matchedParticipant.registration_id}</span>
            </div>

            {/* Team progress */}
            <div className="bg-muted/20 rounded-xl p-4 mb-4">
              <h4 className="text-sm font-semibold text-foreground mb-3">Team Check-in Progress</h4>
              <div className="space-y-2">
                {teamMembers.map(m => (
                  <div key={m.id} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span>{m.is_present ? '✅' : '⏳'}</span>
                      <span className="text-foreground">
                        {m.is_team_leader && '👑 '}{m.name}
                        {m.id === matchedParticipant.id && <span className="text-xs text-primary ml-1">(you)</span>}
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {m.is_present ? new Date(m.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : 'Pending'}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between text-sm border-t border-border/50 pt-2 mt-2">
                  <span>💳 Payment</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${teamPaymentVerified ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                    {teamPaymentVerified ? '✅ Verified' : '⏳ Pending'}
                  </span>
                </div>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden mt-3">
                <div className="h-full rounded-full gradient-purple-bg transition-all" style={{ width: `${(teamCheckedIn / Math.max(teamTotal, 1)) * 100}%` }} />
              </div>
              <p className="text-xs text-muted-foreground mt-1">{teamCheckedIn} / {teamTotal} members checked in</p>
              {teamCheckedIn === teamTotal && (
                <div className="mt-2 text-center text-sm text-success font-semibold">🎉 Entire team is now checked in!</div>
              )}
            </div>

            {/* Progress bar at bottom */}
            <div className="absolute bottom-0 left-0 right-0 h-1 overflow-hidden" style={{ borderRadius: '0 0 28px 28px' }}>
              <div style={{
                height: '100%',
                background: cardCountdown > 3 ? 'linear-gradient(90deg, #22c55e, #10b981)' : 'linear-gradient(90deg, #f87171, #ef4444)',
                width: `${(cardCountdown / successDuration) * 100}%`,
                transition: 'width 1s linear, background 0.3s ease',
              }} />
            </div>
          </div>
        </div>
      )}

      {/* FAILED */}
      {kioskState === 'failed' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center" style={{ background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)' }}>
          <div className="glass-bright rounded-2xl p-8 max-w-md w-full mx-4 text-center" style={{ animation: 'fadeSlideIn 0.4s ease-out', borderColor: 'rgba(239,68,68,0.3)' }}>
            <div className="text-5xl mb-3">❌</div>
            <h2 className="text-2xl font-display font-bold text-foreground mb-2">Face Not Recognized</h2>
            <p className="text-sm text-muted-foreground mb-4">Please visit the admin desk for manual check-in assistance.</p>
            <p className="text-xs text-muted-foreground">Auto-resetting in 3 seconds...</p>
          </div>
        </div>
      )}

      {/* ALREADY CHECKED IN */}
      {kioskState === 'alreadyCheckedIn' && matchedParticipant && (
        <div className="absolute inset-0 z-30 flex items-center justify-center" style={{ background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)', animation: 'cardFadeIn 0.3s ease-out' }}>
          <div className="glass-bright rounded-[28px] p-8 max-w-md w-full mx-4 text-center relative overflow-hidden" style={{ animation: 'cardSlideIn 0.5s ease-out' }}>
            {/* Countdown ring */}
            <div className="absolute top-4 right-4">
              <svg width="44" height="44" viewBox="0 0 44 44">
                <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
                <circle cx="22" cy="22" r="18" fill="none"
                  stroke={cardCountdown > 2 ? '#f59e0b' : '#f87171'}
                  strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 18}`}
                  strokeDashoffset={`${2 * Math.PI * 18 * (1 - cardCountdown / 5)}`}
                  transform="rotate(-90 22 22)"
                  style={{ transition: 'stroke-dashoffset 1s linear, stroke 0.3s ease' }}
                />
                <text x="22" y="27" textAnchor="middle" fill={cardCountdown > 2 ? '#f59e0b' : '#f87171'} fontSize="14" fontWeight="700" fontFamily="monospace">
                  {cardCountdown}
                </text>
              </svg>
            </div>

            <div className="flex justify-center mb-3">
              <div className="relative" style={{ width: 72, height: 72 }}>
                <img src={matchedParticipant.photo_url || '/placeholder.svg'} alt={matchedParticipant.name} className="w-full h-full rounded-full object-cover border-2 border-primary/60"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; ((e.target as HTMLElement).nextElementSibling as HTMLElement)!.style.display = 'flex'; }}
                />
                <div className="rounded-full bg-primary/20 items-center justify-center text-xl font-bold text-primary" style={{ width: 72, height: 72, display: 'none' }}>
                  {matchedParticipant.name?.charAt(0).toUpperCase()}
                </div>
              </div>
            </div>
            <div className="text-5xl mb-3">🔄</div>
            <h2 className="text-2xl font-display font-bold text-foreground mb-2">Already Checked In</h2>
            <p className="text-sm text-muted-foreground mb-4">
              {matchedParticipant.name} — checked in at {matchedParticipant.checked_in_at ? new Date(matchedParticipant.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : ''}
            </p>
            <div className="bg-muted/20 rounded-xl p-3 mb-4 text-left">
              <p className="text-sm font-medium text-foreground mb-2">Team: {matchedParticipant.team_name}</p>
              <div className="space-y-1">
                {teamMembers.map(m => (
                  <div key={m.id} className="flex items-center gap-2 text-sm">
                    <span>{m.is_present ? '✅' : '⏳'}</span>
                    <span className="text-muted-foreground">{m.is_team_leader ? '👑 ' : ''}{m.name}</span>
                  </div>
                ))}
              </div>
              {teamTotal - teamCheckedIn > 0 && (
                <p className="text-xs text-muted-foreground mt-2">{teamTotal - teamCheckedIn} teammate(s) still need to check in</p>
              )}
            </div>

            {/* Progress bar */}
            <div className="absolute bottom-0 left-0 right-0 h-1 overflow-hidden" style={{ borderRadius: '0 0 28px 28px' }}>
              <div style={{
                height: '100%',
                background: cardCountdown > 2 ? 'linear-gradient(90deg, #f59e0b, #eab308)' : 'linear-gradient(90deg, #f87171, #ef4444)',
                width: `${(cardCountdown / 5) * 100}%`,
                transition: 'width 1s linear, background 0.3s ease',
              }} />
            </div>
          </div>
        </div>
      )}

      {noDescriptorsWarning && (
        <div className="absolute bottom-20 left-4 right-4 z-30">
          <div className="glass-bright rounded-xl p-4 text-center" style={{ borderColor: 'rgba(245,158,11,0.4)' }}>
            <span className="text-warning text-sm">⚠️ No face data found — upload and process participants from admin panel first</span>
          </div>
        </div>
      )}

      {cameraError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-background">
          <div className="text-center px-8" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <div className="text-6xl mb-4">🚫</div>
            <h2 className="text-2xl font-display font-bold text-foreground mb-2">Camera Access Required</h2>
            <p className="text-muted-foreground mb-6">Please allow camera permissions in your browser settings and refresh the page.</p>
            <button onClick={() => window.location.reload()} className="px-8 py-3.5 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all mb-3">
              🔄 Refresh Page
            </button>
            <br />
            <button onClick={() => navigate('/')} className="px-6 py-3 rounded-xl text-muted-foreground border border-border/50 hover:text-foreground transition-all text-sm mt-2">
              ← Back to Home
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CheckIn;
