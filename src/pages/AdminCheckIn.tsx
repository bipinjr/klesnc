import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import * as faceapi from '@vladmandic/face-api';
import confetti from 'canvas-confetti';
import jsQR from 'jsqr';
import { toast } from 'sonner';
import { resolvePhotoUrls } from '@/lib/storage';

interface ParticipantData {
  id: string; name: string; email: string; college: string; team_name: string;
  team_member_number: number; is_team_leader: boolean; registration_id: string;
  photo_url: string; face_descriptor: number[]; is_present: boolean; checked_in_at: string;
}

interface TeamMember {
  id: string; name: string; is_team_leader: boolean; team_member_number: number;
  is_present: boolean; checked_in_at: string;
}

type KioskState = 'scanning' | 'success' | 'failed' | 'alreadyCheckedIn';

interface EmotionResult {
  emoji: string;
  label: string;
  color: string;
}

const FACE_MESH_CONNECTIONS = [
  [0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],
  [8,9],[9,10],[10,11],[11,12],[12,13],[13,14],[14,15],[15,16],
  [17,18],[18,19],[19,20],[20,21],
  [22,23],[23,24],[24,25],[25,26],
  [27,28],[28,29],[29,30],
  [30,31],[31,32],[32,33],[33,34],[34,35],
  [36,37],[37,38],[38,39],[39,40],[40,41],[41,36],
  [42,43],[43,44],[44,45],[45,46],[46,47],[47,42],
  [48,49],[49,50],[50,51],[51,52],[52,53],[53,54],
  [54,55],[55,56],[56,57],[57,58],[58,59],[59,48],
  [60,61],[61,62],[62,63],[63,64],[64,65],[65,66],[66,67],[67,60],
];

const KEY_POINTS = new Set([27, 30, 33, 36, 39, 42, 45, 48, 54, 8]);

const EMOTION_MAP: Record<string, EmotionResult> = {
  happy:     { emoji: '😄', label: 'EXCITED',    color: '#10b981' },
  surprised: { emoji: '😮', label: 'SURPRISED',  color: '#3b82f6' },
  neutral:   { emoji: '😐', label: 'FOCUSED',    color: '#a855f7' },
  sad:       { emoji: '😔', label: 'PENSIVE',    color: '#6366f1' },
  angry:     { emoji: '😤', label: 'DETERMINED', color: '#f59e0b' },
  fearful:   { emoji: '😬', label: 'NERVOUS',    color: '#f59e0b' },
  disgusted: { emoji: '🤔', label: 'THINKING',   color: '#8b5cf6' },
};

// Cache keys
const ADMIN_CACHE_KEY = 'hm_face_descriptors_v2';
const ADMIN_CACHE_TS_KEY = 'hm_face_descriptors_ts';
const ADMIN_CACHE_TTL_MS = 10 * 60 * 1000;

const AdminCheckIn = () => {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const qrScanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isProcessingRef = useRef(false);
  const lastDrawTimeRef = useRef(0);
  const lastMatchTimeRef = useRef(0);

  const [scanMode, setScanMode] = useState<'face' | 'qr'>('face');
  const [cameraLoading, setCameraLoading] = useState(true);
  const [cameraError, setCameraError] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [loadingDescriptors, setLoadingDescriptors] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [noDescriptorsWarning, setNoDescriptorsWarning] = useState(false);
  const [readyToScan, setReadyToScan] = useState(false);
  const [kioskState, setKioskState] = useState<KioskState>('scanning');
  const [faceDetected, setFaceDetected] = useState(false);
  const [kioskState, setKioskState] = useState<KioskState>('scanning');
  const [kioskError, setKioskError] = useState<string | null>(null);
  const [cardCountdown, setCardCountdown] = useState(8);

  const faceMatcherRef = useRef<faceapi.FaceMatcher | null>(null);
  const participantMapRef = useRef<Map<string, ParticipantData>>(new Map());
  const prebuiltDescriptorsRef = useRef<{ id: string; descriptor: Float32Array }[]>([]);
  const [participantsCache, setParticipantsCache] = useState<ParticipantData[]>([]);
  const [matchedParticipant, setMatchedParticipant] = useState<ParticipantData | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [teamCheckedIn, setTeamCheckedIn] = useState(0);
  const [teamTotal, setTeamTotal] = useState(0);
  const [teamPaymentVerified, setTeamPaymentVerified] = useState(false);
  const [checkedInCount, setCheckedInCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [teamsFullyDone, setTeamsFullyDone] = useState(0);
  const [checkInClosed, setCheckInClosed] = useState(false);

  // Multi-frame confirmation tracking
  const consecutiveMatchesRef = useRef<Record<string, { count: number; distances: number[] }>>({});

  // Thresholds
  const MATCH_THRESHOLD = 0.20;
  const UNKNOWN_THRESHOLD = 0.5;
  const REQUIRED_CONSECUTIVE_MATCHES = 1;
  const MIN_DETECTION_CONFIDENCE = 0.3;
  const DRAW_INTERVAL = 200;

  // Effect 1 — Voice
  const [isMuted, setIsMuted] = useState(false);
  // Effect 3 — Emotion
  const [detectedEmotion, setDetectedEmotion] = useState<EmotionResult | null>(null);
  // Effect 4 — Selfie
  const [arrivalSelfie, setArrivalSelfie] = useState<string | null>(null);
  const [photoTab, setPhotoTab] = useState<'Profile' | 'Arrival'>('Profile');
  const [selfieStoragePath, setSelfieStoragePath] = useState<string | null>(null);
  const selfieStoragePathRef = useRef<string | null>(null);

  // Particle state
  const [particles] = useState(() =>
    Array.from({ length: 30 }, (_, i) => ({
      id: i,
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: Math.random() * 3 + 1,
      speed: Math.random() * 0.3 + 0.1,
      opacity: Math.random() * 0.4 + 0.1,
    }))
  );
  const [particlePositions, setParticlePositions] = useState(particles);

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

  // Particle animation
  useEffect(() => {
    const interval = setInterval(() => {
      setParticlePositions(prev => prev.map(p => ({
        ...p,
        x: p.x + Math.sin(Date.now() * 0.001 + p.id) * 0.05,
        y: ((p.y - p.speed) + 100) % 100,
      })));
    }, 50);
    return () => clearInterval(interval);
  }, []);

  // Voice preload
  useEffect(() => {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => { window.speechSynthesis.getVoices(); };
    return () => { window.speechSynthesis.cancel(); };
  }, []);

  // === EFFECT 1 — Voice functions ===
  const speak = useCallback((text: string) => {
    if (isMuted) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.92;
    utterance.pitch = 1.05;
    utterance.volume = 1.0;
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v =>
      v.name.includes('Google UK English Female') ||
      v.name.includes('Samantha') ||
      v.name.includes('Karen') ||
      v.name.includes('Female')
    );
    if (preferred) utterance.voice = preferred;
    window.speechSynthesis.speak(utterance);
  }, [isMuted]);

  const speakAnnouncement = useCallback((participant: ParticipantData, tCheckedIn: number, tTotal: number, paymentVerified: boolean) => {
    const isFullTeam = tCheckedIn === tTotal;
    const role = participant.is_team_leader ? 'Team Leader' : `Member ${participant.team_member_number}`;
    let message = '';
    if (isFullTeam) {
      message = `Welcome ${participant.name}! ${role} of Team ${participant.team_name}. Fantastic — your entire team is now checked in! ${paymentVerified ? 'Payment verified. You are all set!' : 'Please verify your team payment at the admin desk.'} Enjoy HackMarch 2.0!`;
    } else {
      const remaining = tTotal - tCheckedIn;
      message = `Welcome ${participant.name}! ${role} of Team ${participant.team_name}. ${tCheckedIn} of ${tTotal} members checked in. ${remaining} teammate${remaining > 1 ? 's' : ''} still to arrive.`;
    }
    speak(message);
  }, [speak]);

  const speakAlreadyCheckedIn = useCallback((participant: ParticipantData) => {
    speak(`${participant.name}, you are already checked in. Welcome back!`);
  }, [speak]);

  // === EFFECT 2 — Face Mesh ===
  const drawFaceMesh = useCallback((det: faceapi.WithFaceDescriptor<faceapi.WithFaceLandmarks<{ detection: faceapi.FaceDetection }>>) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const landmarks = det.landmarks;
    const positions = landmarks.positions;

    // Draw mesh connections
    ctx.save();
    ctx.shadowColor = 'rgba(168,85,247,0.8)';
    ctx.shadowBlur = 6;
    ctx.strokeStyle = 'rgba(168,85,247,0.45)';
    ctx.lineWidth = 0.8;
    FACE_MESH_CONNECTIONS.forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(positions[a].x, positions[a].y);
      ctx.lineTo(positions[b].x, positions[b].y);
      ctx.stroke();
    });
    ctx.restore();

    // Draw landmark dots
    positions.forEach((pt, i) => {
      const isKey = KEY_POINTS.has(i);
      ctx.save();
      ctx.shadowColor = isKey ? 'rgba(168,85,247,1)' : 'rgba(168,85,247,0.6)';
      ctx.shadowBlur = isKey ? 10 : 4;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, isKey ? 2.5 : 1.5, 0, Math.PI * 2);
      ctx.fillStyle = isKey ? '#a855f7' : 'rgba(196,181,253,0.8)';
      ctx.fill();
      ctx.restore();
    });

    // Bounding box
    const box = det.detection.box;
    ctx.save();
    ctx.strokeStyle = 'rgba(168,85,247,0.7)';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = 'rgba(168,85,247,0.5)';
    ctx.shadowBlur = 8;
    ctx.strokeRect(box.x, box.y, box.width, box.height);
    ctx.restore();

    // Confidence label
    const score = Math.round(det.detection.score * 100);
    ctx.save();
    ctx.fillStyle = 'rgba(8,8,18,0.75)';
    ctx.fillRect(box.x, box.y - 22, 90, 20);
    ctx.fillStyle = '#a855f7';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`FACE ${score}%`, box.x + 6, box.y - 7);
    ctx.restore();
  }, []);

  // === EFFECT 3 — Emotion detection (uses TinyFaceDetector) ===
  const detectEmotion = useCallback(async (): Promise<EmotionResult | null> => {
    if (!videoRef.current) return null;
    try {
      const result = await faceapi
        .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 }))
        .withFaceLandmarks(true)
        .withFaceExpressions();
      if (!result) return null;
      const expressions = result.expressions as unknown as Record<string, number>;
      const dominant = Object.entries(expressions).sort(([, a], [, b]) => b - a)[0];
      return EMOTION_MAP[dominant[0]] || EMOTION_MAP['neutral'];
    } catch {
      return null;
    }
  }, []);

  // === EFFECT 4 — Selfie capture and upload ===
  const captureAndUploadSelfie = useCallback(async (participant: ParticipantData): Promise<{ dataUrl: string | null; storagePath: string }> => {
    const selfiePath = `selfies/${participant.id}.jpg`;
    if (!videoRef.current) return { dataUrl: null, storagePath: selfiePath };
    const video = videoRef.current;
    const capture = document.createElement('canvas');
    capture.width = video.videoWidth || 640;
    capture.height = video.videoHeight || 480;
    const ctx = capture.getContext('2d');
    if (!ctx) return { dataUrl: null, storagePath: selfiePath };
    // Mirror
    ctx.translate(capture.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, capture.width, capture.height);
    // Vignette
    ctx.scale(-1, 1);
    ctx.translate(-capture.width, 0);
    const gradient = ctx.createRadialGradient(
      capture.width / 2, capture.height / 2, capture.width * 0.3,
      capture.width / 2, capture.height / 2, capture.width * 0.75
    );
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(1, 'rgba(7,3,20,0.55)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, capture.width, capture.height);
    // Watermark
    ctx.fillStyle = 'rgba(168,85,247,0.7)';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(`HackMarch 2.0  |  ${new Date().toLocaleTimeString()}`, 14, capture.height - 14);

    const dataUrl = capture.toDataURL('image/jpeg', 0.82);

    // Upload with fixed predictable path (upsert overwrites old)
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const { error } = await supabase.storage.from('participant-photos').upload(selfiePath, blob, { contentType: 'image/jpeg', upsert: true });
      if (error) console.warn('Selfie upload error:', error.message);
    } catch (e) {
      console.warn('Selfie upload threw:', e);
    }

    return { dataUrl, storagePath: selfiePath };
  }, []);

  // === Hard delete selfie from storage ===
  const hardDeleteSelfie = useCallback(async (path: string | null) => {
    if (!path) return;
    console.log('Deleting selfie:', path);
    try {
      const { error } = await supabase.storage.from('participant-photos').remove([path]);
      if (error) {
        console.warn('Direct delete failed:', error.message);
        // Fallback: list and delete
        const folder = path.split('/')[0];
        const filename = path.split('/')[1];
        const { data: files } = await supabase.storage.from('participant-photos').list(folder, { search: filename });
        if (files && files.length > 0) {
          const paths = files.map(f => `${folder}/${f.name}`);
          const { error: e2 } = await supabase.storage.from('participant-photos').remove(paths);
          if (e2) console.warn('Fallback delete failed:', e2.message);
          else console.log('Selfie deleted via fallback:', paths);
        }
      } else {
        console.log('Selfie deleted successfully:', path);
      }
    } catch (e) {
      console.warn('hardDeleteSelfie threw:', e);
    }
  }, []);

  const stopEverything = useCallback(() => {
    if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
    if (qrScanIntervalRef.current) { clearInterval(qrScanIntervalRef.current); qrScanIntervalRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach(track => { track.stop(); track.enabled = false; }); streamRef.current = null; }
    if (videoRef.current) { videoRef.current.pause(); videoRef.current.srcObject = null; videoRef.current.load(); }
    if (canvasRef.current) { const ctx = canvasRef.current.getContext('2d'); ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height); }
    window.speechSynthesis.cancel();
    // Delete any pending selfie on exit
    if (selfieStoragePathRef.current) {
      hardDeleteSelfie(selfieStoragePathRef.current);
      selfieStoragePathRef.current = null;
    }
    setSelfieStoragePath(null);
    setArrivalSelfie(null);
  }, [hardDeleteSelfie]);

  const fetchTeamStatus = useCallback(async (teamName: string) => {
    const { data } = await supabase.from('participants')
      .select('id,name,is_team_leader,team_member_number,is_present,checked_in_at')
      .eq('team_name', teamName).order('team_member_number');
    const members = (data || []) as TeamMember[];
    const checkedIn = members.filter(m => m.is_present).length;
    const total = members.length;
    setTeamMembers(members);
    setTeamCheckedIn(checkedIn);
    setTeamTotal(total);
    const { data: teamData } = await supabase.from('teams')
      .select('payment_verified').eq('team_name', teamName).single();
    const verified = teamData?.payment_verified || false;
    setTeamPaymentVerified(verified);
    return { checkedIn, total, verified };
  }, []);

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

  // --- Single-query descriptor loading ---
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

    prebuiltDescriptorsRef.current = prebuilt;

    console.timeEnd('Descriptor load');
    console.log(`✅ Total descriptors loaded: ${labeled.length} (pre-compiled Float32Array)`);
    setLoadProgress(80);
    return labeled;
  }, []);

  // --- Descriptor caching ---
  const getDescriptorsWithCache = useCallback(async () => {
    try {
      const cachedTs = sessionStorage.getItem(ADMIN_CACHE_TS_KEY);
      const cachedRaw = sessionStorage.getItem(ADMIN_CACHE_KEY);
      const now = Date.now();
      if (cachedTs && cachedRaw && now - parseInt(cachedTs) < ADMIN_CACHE_TTL_MS) {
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
      sessionStorage.removeItem(ADMIN_CACHE_KEY);
      sessionStorage.removeItem(ADMIN_CACHE_TS_KEY);
    }

    const descriptors = await loadAllDescriptors();

    try {
      const serialized = descriptors.map(ld => ({
        label: ld.label,
        descriptors: ld.descriptors.map(d => Array.from(d)),
      }));
      sessionStorage.setItem(ADMIN_CACHE_KEY, JSON.stringify(serialized));
      sessionStorage.setItem(ADMIN_CACHE_TS_KEY, Date.now().toString());
    } catch (e) { console.warn('Cache write failed:', e); }

    return descriptors;
  }, [loadAllDescriptors]);

  // Initialize
  useEffect(() => {
    async function initialize() {
      // Camera + models in parallel
      setCameraLoading(true);
      setLoadingModels(true);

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

      try {
        const cameraPromise = (async () => {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 640, max: 640 }, height: { ideal: 480, max: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' }
          });
          streamRef.current = stream;
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.setAttribute('autoplay', '');
            videoRef.current.setAttribute('playsinline', '');
            videoRef.current.muted = true;
            await videoRef.current.play();
          }
          setCameraLoading(false);
        })();

        const modelsPromise = (async () => {
          const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
          await Promise.all([
            faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
            faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL),
            faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
            faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
          ]);
          setLoadingModels(false);
        })();

        await Promise.all([cameraPromise, modelsPromise]);
      } catch {
        setCameraError(true);
        setCameraLoading(false);
        setLoadingModels(false);
        return;
      }

      // Warmup + descriptors in parallel
      const warmupPromise = (async () => {
        console.time('Warmup');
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

      setLoadingDescriptors(true);
      const [_, descriptors] = await Promise.all([warmupPromise, getDescriptorsWithCache()]);
      setLoadingDescriptors(false);

      // Stats
      const { data: allP } = await supabase.from('participants').select('is_present');
      setCheckedInCount((allP || []).filter((p: any) => p.is_present).length);
      setTotalCount((allP || []).length);
      const { data: statsData } = await supabase.rpc('get_public_event_stats' as any);
      setTeamsFullyDone((statsData as any)?.teams_fully_done || 0);

      if (!descriptors || descriptors.length === 0) {
        setNoDescriptorsWarning(true);
        return;
      }

      const { data: settings } = await supabase.from('event_settings').select('check_in_open').limit(1).single();
      if (settings && settings.check_in_open === false) { setCheckInClosed(true); return; }

      // Build FaceMatcher ONCE
      console.time('FaceMatcher build');
      faceMatcherRef.current = new faceapi.FaceMatcher(descriptors, MATCH_THRESHOLD);
      console.timeEnd('FaceMatcher build');

      // Load participant map (separate query, no face_descriptor)
      const { data: participantsData } = await supabase.from('participants')
        .select('id, name, email, college, team_name, team_member_number, is_team_leader, registration_id, photo_url, is_present, checked_in_at')
        .order('name');
      const resolvedData = await resolvePhotoUrls(participantsData as any[] || []);
      participantMapRef.current = new Map((resolvedData as ParticipantData[]).map(p => [p.id, p]));
      setParticipantsCache(resolvedData as ParticipantData[]);
      console.log(`✅ Participant map ready: ${participantMapRef.current.size}`);

      setLoadProgress(100);
      setReadyToScan(true);
    }
    initialize();
    return () => { stopEverything(); };
  }, [stopEverything, getDescriptorsWithCache]);

  // Scan loop with multi-frame confirmation
  useEffect(() => {
    if (!readyToScan || prebuiltDescriptorsRef.current.length === 0 || scanMode !== 'face') return;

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

        // Throttled canvas drawing
        const now = Date.now();
        if (now - lastDrawTimeRef.current > DRAW_INTERVAL) {
          drawFaceMesh(det);
          lastDrawTimeRef.current = now;
        }

        // Fast manual euclidean distance matching — bypasses FaceMatcher overhead
        const t1 = performance.now();
        const match = findBestMatchFast(det.descriptor);
        const t2 = performance.now();

        if (!match) return;
        const { id: label, distance } = match;

        console.log(`Matching: ${(t2-t1).toFixed(0)}ms | Dist: ${distance.toFixed(4)}`);

        if (distance > MATCH_THRESHOLD) {
          return;
        }

        // INSTANT match — no multi-frame confirmation needed
        console.log(`✅ INSTANT MATCH: ${label} | Dist: ${distance.toFixed(4)}`);

        // Stop scanning immediately
        if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
        setMatchProgress(0);

        // O(1) Map lookup
        const participant = participantMapRef.current.get(label);
        if (!participant) return;

        if (participant.is_present) {
          setMatchedParticipant(participant);
          setKioskState('alreadyCheckedIn');
          speakAlreadyCheckedIn(participant);
          // Fetch team status in background
          fetchTeamStatus(participant.team_name);
          setTimeout(() => { setKioskState('scanning'); setMatchedParticipant(null); setDetectedEmotion(null); setArrivalSelfie(null); setPhotoTab('Profile'); }, 5000);
        } else {
          const updated = { ...participant, is_present: true, checked_in_at: new Date().toISOString() };
          // Update local Map immediately — prevents duplicate check-in
          participantMapRef.current.set(participant.id, updated);
          setParticipantsCache(prev => prev.map(p => p.id === participant.id ? updated : p));
          setCheckedInCount(c => c + 1);

          // ── SHOW CARD INSTANTLY — before ANY async work ──
          setMatchedParticipant(updated);
          setKioskState('success');

          // ── Everything else is fire-and-forget background work ──
          (async () => {
            try {
              // All background tasks in parallel
              const [selfieResult, emotion, teamStatus] = await Promise.all([
                captureAndUploadSelfie(participant),
                detectEmotion(),
                fetchTeamStatus(participant.team_name),
              ]);

              setArrivalSelfie(selfieResult.dataUrl);
              setSelfieStoragePath(selfieResult.storagePath);
              selfieStoragePathRef.current = selfieResult.storagePath;
              setDetectedEmotion(emotion);
              speakAnnouncement(updated, teamStatus.checkedIn, teamStatus.total, teamStatus.verified);

              // DB update (non-blocking)
              supabase.from('participants')
                .update({ is_present: true, checked_in_at: updated.checked_in_at })
                .eq('id', participant.id)
                .then(() => {
                  supabase.from('participants')
                    .select('is_present').eq('team_name', participant.team_name)
                    .then(({ data: teamData }) => {
                      if (teamData && teamData.every((m: any) => m.is_present)) {
                        confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
                        setTeamsFullyDone(c => c + 1);
                      }
                    });
                });
            } catch (err) {
              console.error('Background check-in error:', err);
            }
          })(); // fire and forget — never awaited

          setTimeout(async () => {
            if (selfieStoragePathRef.current) {
              await hardDeleteSelfie(selfieStoragePathRef.current);
              selfieStoragePathRef.current = null;
            }
            setKioskState('scanning');
            setMatchedParticipant(null);
            setDetectedEmotion(null);
            setArrivalSelfie(null);
            setSelfieStoragePath(null);
            setPhotoTab('Profile');
          }, 8000);
        }
      } finally {
        isProcessingRef.current = false;
      }
    }, 80);

    return () => {
      if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
    };
  }, [readyToScan, kioskState, drawFaceMesh, fetchTeamStatus, scanMode, speakAnnouncement, speakAlreadyCheckedIn, detectEmotion, captureAndUploadSelfie, hardDeleteSelfie, findBestMatchFast]);

  // Visibility change
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.hidden && scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  useEffect(() => {
    function handleKioskExit() { stopEverything(); }
    window.addEventListener('kioskExit', handleKioskExit);
    return () => window.removeEventListener('kioskExit', handleKioskExit);
  }, [stopEverything]);

  useEffect(() => {
    function handlePopState() { stopEverything(); }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [stopEverything]);

  // QR scan logic
  const scanQRFromVideo = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    if (video.readyState < 2) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'dontInvert' });
    if (!code) return;
    try {
      const parsed = JSON.parse(code.data);
      const registrationId = parsed.registration_id;
      if (!registrationId) return;
      const { data: participant } = await supabase.from('participants').select('*').eq('registration_id', registrationId).single();
      if (!participant) { setKioskState('failed'); setTimeout(() => setKioskState('scanning'), 3000); return; }
      if (participant.is_present) {
        // ALREADY CHECKED IN — no selfie
        setMatchedParticipant(participant as any);
        await fetchTeamStatus(participant.team_name);
        setKioskState('alreadyCheckedIn');
        speakAlreadyCheckedIn(participant as any);
        setTimeout(() => { setKioskState('scanning'); setMatchedParticipant(null); setDetectedEmotion(null); setArrivalSelfie(null); setPhotoTab('Profile'); }, 5000);
      } else {
        // NEW CHECK-IN
        await supabase.from('participants').update({ is_present: true, checked_in_at: new Date().toISOString() }).eq('id', participant.id);
        const updated = { ...participant, is_present: true, checked_in_at: new Date().toISOString() };
        setMatchedParticipant(updated as any);
        setCheckedInCount(c => c + 1);

        const { dataUrl: selfieDataUrl, storagePath: selfiePath } = await captureAndUploadSelfie(updated as any);
        setArrivalSelfie(selfieDataUrl);
        setSelfieStoragePath(selfiePath);
        selfieStoragePathRef.current = selfiePath;

        const emotion = await detectEmotion();
        setDetectedEmotion(emotion);

        const teamStatus = await fetchTeamStatus(participant.team_name);
        setKioskState('success');
        speakAnnouncement(updated as any, teamStatus.checkedIn, teamStatus.total, teamStatus.verified);

        const { data: teamData } = await supabase.from('participants').select('is_present').eq('team_name', participant.team_name);
        if (teamData && teamData.every((m: any) => m.is_present)) confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });

        setTimeout(async () => {
          await hardDeleteSelfie(selfiePath);
          setKioskState('scanning');
          setMatchedParticipant(null);
          setDetectedEmotion(null);
          setArrivalSelfie(null);
          setSelfieStoragePath(null);
          selfieStoragePathRef.current = null;
          setPhotoTab('Profile');
        }, 8000);
      }
    } catch {
      // invalid QR
    }
  }, [fetchTeamStatus, speakAlreadyCheckedIn, speakAnnouncement, captureAndUploadSelfie, detectEmotion, hardDeleteSelfie]);

  useEffect(() => {
    if (scanMode !== 'qr' || !readyToScan) return;
    qrScanIntervalRef.current = setInterval(() => {
      if (kioskState === 'scanning') scanQRFromVideo();
    }, 300);
    return () => {
      if (qrScanIntervalRef.current) { clearInterval(qrScanIntervalRef.current); qrScanIntervalRef.current = null; }
    };
  }, [scanMode, readyToScan, kioskState, scanQRFromVideo]);

  const hexPoints = "160,8 302,88 302,232 160,312 18,232 18,88";
  const hexVertices: [number, number][] = [[160,8],[302,88],[302,232],[160,312],[18,232],[18,88]];

  const successPhotoSrc = photoTab === 'Arrival' && arrivalSelfie
    ? arrivalSelfie
    : matchedParticipant?.photo_url || '/placeholder.svg';

  if (checkInClosed) {
    return (
      <div className="fixed inset-0 bg-background flex items-center justify-center">
        <div className="glass-bright rounded-2xl p-8 max-w-md text-center" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
          <div className="text-5xl mb-4">🚫</div>
          <h2 className="text-2xl font-display font-bold text-foreground mb-2">Check-In Closed</h2>
          <p className="text-muted-foreground mb-6">The check-in kiosk has been disabled by an administrator.</p>
          <button onClick={() => navigate('/admin/dashboard')} className="px-6 py-3 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all">
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-background overflow-hidden">
      {/* z1 — Video */}
      <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" style={{ zIndex: 1, transform: 'scaleX(-1)' }} />
      {/* z2 — Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" style={{ zIndex: 2, transform: 'scaleX(-1)', pointerEvents: 'none' }} />

      {/* z6 — Vignette + scanlines */}
      <div className="absolute inset-0" style={{ zIndex: 6, pointerEvents: 'none', background: 'radial-gradient(ellipse at center, transparent 50%, rgba(124,58,237,0.15) 100%)' }} />
      <div className="absolute inset-0" style={{ zIndex: 6, pointerEvents: 'none', opacity: 0.03, backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.05) 2px, rgba(255,255,255,0.05) 4px)', backgroundSize: '100% 4px' }} />

      {/* z7 — Grid overlay (face detected only) */}
      {faceDetected && kioskState === 'scanning' && (
        <div className="absolute inset-0" style={{ zIndex: 7, pointerEvents: 'none', opacity: 0.08, backgroundImage: 'linear-gradient(rgba(168,85,247,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(168,85,247,0.3) 1px, transparent 1px)', backgroundSize: '40px 40px', animation: 'gridFadeIn 0.3s ease-out' }} />
      )}

      {/* z8 — Particle field */}
      <svg className="absolute inset-0 w-full h-full" style={{ zIndex: 8, pointerEvents: 'none' }}>
        {particlePositions.map(p => (
          <circle key={p.id} cx={`${p.x}%`} cy={`${p.y}%`} r={p.size} fill="#a855f7" opacity={p.opacity} />
        ))}
      </svg>

      {/* z8 — Corner accents */}
      <div className="absolute top-6 left-6" style={{ zIndex: 8, pointerEvents: 'none' }}>
        {[0,1,2].map(i => (
          <div key={i} className="mb-1.5" style={{ width: `${40 - i * 12}px`, height: '2px', background: `rgba(168,85,247,${0.6 - i * 0.15})` }} />
        ))}
      </div>
      <div className="absolute bottom-6 right-6 flex flex-col items-end" style={{ zIndex: 8, pointerEvents: 'none' }}>
        {[0,1,2].map(i => (
          <div key={i} className="mb-1.5" style={{ width: `${40 - i * 12}px`, height: '2px', background: `rgba(168,85,247,${0.6 - i * 0.15})` }} />
        ))}
      </div>

      {/* z8 — Biometric scan active label */}
      {faceDetected && kioskState === 'scanning' && (
        <div className="absolute top-32 left-1/2 -translate-x-1/2" style={{ zIndex: 8, pointerEvents: 'none' }}>
          <span className="text-xs font-mono font-semibold tracking-widest px-4 py-1.5 rounded-full" style={{ background: 'rgba(168,85,247,0.15)', border: '1px solid rgba(168,85,247,0.4)', color: '#a855f7' }}>
            ◉ BIOMETRIC SCAN ACTIVE
          </span>
        </div>
      )}

      {/* z9 — Orbital rings */}
      {kioskState === 'scanning' && readyToScan && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 9, pointerEvents: 'none' }}>
          <svg width="400" height="400" viewBox="0 0 400 400" style={{ overflow: 'visible' }}>
            <circle cx="200" cy="200" r="185" fill="none" stroke="rgba(168,85,247,0.15)" strokeWidth="1" style={{ animation: 'orbitCW 20s linear infinite', transformOrigin: '200px 200px' }} />
            <circle cx="200" cy="200" r="195" fill="none" stroke="rgba(124,58,237,0.1)" strokeWidth="0.5" style={{ animation: 'orbitCCW 12s linear infinite', transformOrigin: '200px 200px' }} />
            <circle cx="200" cy="200" r="175" fill="none" stroke="rgba(168,85,247,0.08)" strokeWidth="0.5" strokeDasharray="8 12" style={{ animation: 'orbitCW 8s linear infinite', transformOrigin: '200px 200px' }} />
            <circle cx="385" cy="200" r="3" fill="#a855f7" opacity="0.8" style={{ animation: 'orbitCW 20s linear infinite', transformOrigin: '200px 200px' }} />
          </svg>
        </div>
      )}

      {/* z10 — Hexagonal scan frame (Face mode) */}
      {kioskState === 'scanning' && readyToScan && scanMode === 'face' && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 10, pointerEvents: 'none' }}>
          <svg width="320" height="320" viewBox="0 0 320 320" style={{ overflow: 'visible' }}>
            <defs>
              <linearGradient id="hexGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#a855f7" />
                <stop offset="50%" stopColor="#7c3aed" />
                <stop offset="100%" stopColor="#6366f1" />
              </linearGradient>
              <linearGradient id="hexGradInner" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#a855f7" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0.1" />
              </linearGradient>
              <clipPath id="hexClip"><polygon points={hexPoints} /></clipPath>
              <filter id="hexGlow"><feGaussianBlur stdDeviation="4" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            </defs>
            <polygon points={hexPoints} fill="none" stroke="url(#hexGrad)" strokeWidth="2" filter="url(#hexGlow)" style={{ animation: 'hexPulse 2s ease-in-out infinite' }} />
            <polygon points="160,24 290,96 290,224 160,296 30,224 30,96" fill="none" stroke="url(#hexGradInner)" strokeWidth="1" />
            {hexVertices.map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r="4" fill="#a855f7" opacity="0.8" style={{ animation: `dotPulse 2s ease-in-out ${i * 0.3}s infinite` }} />
            ))}
            <line x1="40" y1="160" x2="280" y2="160" stroke="#a855f7" strokeWidth="1.5" opacity="0.6" clipPath="url(#hexClip)" style={{ animation: 'hexScanLine 2.5s linear infinite' }} />
          </svg>
        </div>
      )}

      {/* z10 — QR Scanner viewfinder (QR mode) */}
      {kioskState === 'scanning' && readyToScan && scanMode === 'qr' && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 10, pointerEvents: 'none' }}>
          {/* Dark overlay with cutout */}
          <div className="absolute inset-0" style={{
            background: 'radial-gradient(circle 160px at center, transparent 140px, rgba(8,8,18,0.75) 160px)',
          }} />

          {/* QR Frame */}
          <div className="relative" style={{ width: 280, height: 280 }}>
            {/* Corner brackets */}
            {/* Top-left */}
            <div className="absolute" style={{ top: 0, left: 0, width: 50, height: 50, borderTop: '4px solid #a855f7', borderLeft: '4px solid #a855f7', borderRadius: '8px 0 0 0', filter: 'drop-shadow(0 0 8px rgba(168,85,247,0.6))' }} />
            {/* Top-right */}
            <div className="absolute" style={{ top: 0, right: 0, width: 50, height: 50, borderTop: '4px solid #a855f7', borderRight: '4px solid #a855f7', borderRadius: '0 8px 0 0', filter: 'drop-shadow(0 0 8px rgba(168,85,247,0.6))' }} />
            {/* Bottom-left */}
            <div className="absolute" style={{ bottom: 0, left: 0, width: 50, height: 50, borderBottom: '4px solid #a855f7', borderLeft: '4px solid #a855f7', borderRadius: '0 0 0 8px', filter: 'drop-shadow(0 0 8px rgba(168,85,247,0.6))' }} />
            {/* Bottom-right */}
            <div className="absolute" style={{ bottom: 0, right: 0, width: 50, height: 50, borderBottom: '4px solid #a855f7', borderRight: '4px solid #a855f7', borderRadius: '0 0 8px 0', filter: 'drop-shadow(0 0 8px rgba(168,85,247,0.6))' }} />

            {/* Animated scan line */}
            <div style={{
              position: 'absolute',
              left: 8,
              right: 8,
              height: 3,
              background: 'linear-gradient(90deg, transparent, #a855f7 20%, #7c3aed 50%, #a855f7 80%, transparent)',
              borderRadius: 999,
              boxShadow: '0 0 20px 4px rgba(168,85,247,0.4)',
              animation: 'qrScanLineMove 2s ease-in-out infinite',
            }} />

            {/* Inner grid pattern */}
            <div className="absolute inset-6" style={{
              opacity: 0.08,
              backgroundImage: 'linear-gradient(rgba(168,85,247,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(168,85,247,0.5) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }} />

            {/* Center crosshair */}
            <div className="absolute" style={{ top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }}>
              <div style={{ width: 24, height: 2, background: 'rgba(168,85,247,0.4)', position: 'absolute', top: -1, left: -12 }} />
              <div style={{ width: 2, height: 24, background: 'rgba(168,85,247,0.4)', position: 'absolute', left: -1, top: -12 }} />
            </div>

            {/* Pulsing corner dots */}
            {[[4, 4], [4, 272], [272, 4], [272, 272]].map(([x, y], i) => (
              <div key={i} className="absolute" style={{
                left: x, top: y, width: 6, height: 6,
                borderRadius: '50%',
                background: '#a855f7',
                boxShadow: '0 0 10px rgba(168,85,247,0.8)',
                animation: `dotPulse 2s ease-in-out ${i * 0.4}s infinite`,
                transform: 'translate(-50%, -50%)',
              }} />
            ))}
          </div>

          {/* Label below frame */}
          <div className="absolute" style={{ top: 'calc(50% + 160px)', left: '50%', transform: 'translateX(-50%)' }}>
            <div className="flex items-center gap-2 px-5 py-2.5 rounded-full" style={{
              background: 'rgba(8,8,18,0.85)',
              border: '1px solid rgba(168,85,247,0.3)',
              backdropFilter: 'blur(8px)',
            }}>
              <div className="w-2 h-2 rounded-full" style={{ background: '#a855f7', animation: 'pulse-glow 2s ease-in-out infinite' }} />
              <span className="text-xs font-mono font-semibold tracking-wider" style={{ color: '#a855f7' }}>
                SCANNING FOR QR CODE
              </span>
            </div>
          </div>
        </div>
      )}

      {/* z15 — Admin top bar */}
      <div className="absolute top-0 left-0 right-0 flex items-center justify-between p-4" style={{ zIndex: 15, background: 'linear-gradient(to bottom, rgba(8,8,18,0.95), transparent)' }}>
        <button
          onClick={() => { stopEverything(); navigate('/admin/dashboard'); }}
          className="px-5 py-2.5 rounded-xl text-foreground text-sm font-medium"
          style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', backdropFilter: 'blur(8px)' }}
        >
          ← Dashboard
        </button>

        <div className="text-center">
          <h1 className="text-lg font-display font-bold gradient-text">⚡ HackMarch 2.0</h1>
          <p className="text-[0.72rem] text-muted-foreground">Face Authentication Check-In Kiosk</p>
        </div>

        <div className="flex items-center gap-3">
          {/* Mute toggle */}
          <button
            onClick={() => { setIsMuted(m => !m); window.speechSynthesis.cancel(); }}
            style={{
              background: isMuted ? 'rgba(239,68,68,0.15)' : 'rgba(124,58,237,0.15)',
              border: `1px solid ${isMuted ? 'rgba(239,68,68,0.4)' : 'rgba(124,58,237,0.3)'}`,
              color: isMuted ? '#ef4444' : '#a855f7',
              borderRadius: '10px', padding: '8px 16px', fontSize: '0.85rem',
              fontWeight: '600', cursor: 'pointer', backdropFilter: 'blur(8px)', transition: 'all 0.2s ease',
            }}
          >
            {isMuted ? '🔇 Muted' : '🔊 Voice On'}
          </button>
          <div className="px-3.5 py-2 rounded-xl text-xs font-semibold" style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', backdropFilter: 'blur(8px)', color: '#10b981' }}>
            🔒 Admin Mode
          </div>
        </div>
      </div>

      {/* z15 — Scan mode toggle */}
      <div className="absolute top-20 left-1/2 -translate-x-1/2 flex rounded-xl overflow-hidden" style={{ zIndex: 15, background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.1)' }}>
        <button onClick={() => setScanMode('face')} className="px-4 py-2 text-sm font-semibold transition-all" style={{ background: scanMode === 'face' ? 'linear-gradient(135deg, #7c3aed, #a855f7)' : 'transparent', color: 'white' }}>
          👁️ Face Scan
        </button>
        <button onClick={() => setScanMode('qr')} className="px-4 py-2 text-sm font-semibold transition-all" style={{ background: scanMode === 'qr' ? 'linear-gradient(135deg, #7c3aed, #a855f7)' : 'transparent', color: 'white' }}>
          📱 QR Scan
        </button>
      </div>

      {/* Match progress indicator */}
      {faceDetected && matchProgress > 0 && kioskState === 'scanning' && scanMode === 'face' && (
        <div className="absolute pointer-events-none" style={{
          bottom: '100px',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 20,
        }}>
          <div style={{
            background: 'rgba(8,8,18,0.9)',
            border: '1px solid hsl(var(--primary) / 0.4)',
            borderRadius: '999px',
            padding: '8px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            backdropFilter: 'blur(8px)',
          }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              {[1, 2, 3].map(i => (
                <div key={i} style={{
                  width: '10px', height: '10px',
                  borderRadius: '50%',
                  background: i <= matchProgress
                    ? 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 0.7))'
                    : 'rgba(255,255,255,0.1)',
                  transition: 'all 0.2s ease',
                  boxShadow: i <= matchProgress
                    ? '0 0 8px hsl(var(--primary) / 0.8)'
                    : 'none',
                }} />
              ))}
            </div>
            <span style={{
              color: 'hsl(var(--muted-foreground))',
              fontSize: '0.78rem', fontWeight: '600',
            }}>
              {matchProgress < 3 ? 'Verifying identity...' : 'Confirmed!'}
            </span>
          </div>
        </div>
      )}

      {/* z15 — HUD stats */}
      <div className="absolute top-20 right-4 flex flex-col gap-2" style={{ zIndex: 15, pointerEvents: 'none' }}>
        {[
          { label: 'CHECKED IN', value: checkedInCount, color: '#10b981' },
          { label: 'PENDING', value: totalCount - checkedInCount, color: '#f59e0b' },
          { label: 'TEAMS DONE', value: teamsFullyDone, color: '#a855f7' },
        ].map(stat => (
          <div key={stat.label} className="px-3 py-2 rounded-lg" style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(8px)', border: `1px solid ${stat.color}33` }}>
            <div className="text-lg font-display font-bold" style={{ color: stat.color }}>{stat.value}</div>
            <div className="text-[0.6rem] font-semibold tracking-wider" style={{ color: `${stat.color}99` }}>{stat.label}</div>
          </div>
        ))}
      </div>

      {/* z15 — Status ring + text (bottom) */}
      <div className="absolute bottom-0 left-0 right-0 p-4 text-center" style={{ zIndex: 15 }}>
        {kioskState === 'scanning' && readyToScan && (
          <div className="flex flex-col items-center gap-3 mb-2">
            <div className="relative flex items-center justify-center" style={{ width: 48, height: 48 }}>
              <div className="absolute inset-0 rounded-full" style={{ border: `2px solid ${faceDetected ? '#a855f7' : '#10b981'}`, animation: 'statusPulseRing 2s ease-out infinite' }} />
              <div className="w-3 h-3 rounded-full" style={{ background: faceDetected ? '#a855f7' : '#10b981', boxShadow: `0 0 12px ${faceDetected ? '#a855f7' : '#10b981'}` }} />
            </div>
            <div className="px-6 py-3 rounded-xl inline-block" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
              <span className="text-foreground text-sm">
                {scanMode === 'qr' && '📱 Hold your QR code up to the camera'}
                {scanMode === 'face' && !faceDetected && '👁️ Look at the camera to check in'}
                {scanMode === 'face' && faceDetected && '✨ Face detected — hold still...'}
              </span>
            </div>
          </div>
        )}
        {kioskState === 'success' && (
          <div className="px-6 py-3 rounded-xl inline-block mb-2" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
            <span className="text-success text-sm font-semibold">✅ Check-in successful!</span>
          </div>
        )}
        {kioskState === 'failed' && (
          <div className="px-6 py-3 rounded-xl inline-block mb-2" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
            <span className="text-destructive text-sm font-semibold">❌ Face not recognised</span>
          </div>
        )}
        {kioskState === 'alreadyCheckedIn' && (
          <div className="px-6 py-3 rounded-xl inline-block mb-2" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
            <span className="text-warning text-sm font-semibold">🔄 Already checked in</span>
          </div>
        )}
        <div className="block">
          <span className="text-xs text-muted-foreground">🔒 Face data used only for attendance verification and permanently deleted after the event</span>
        </div>
      </div>

      {/* z20 — Camera loading */}
      {cameraLoading && !cameraError && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/90" style={{ zIndex: 20 }}>
          <div className="text-center" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full mx-auto mb-4" style={{ animation: 'spin 1s linear infinite' }} />
            <p className="text-foreground">📷 Starting camera...</p>
          </div>
        </div>
      )}

      {/* z20 — Models loading */}
      {loadingModels && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 20, background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)' }}>
          <div className="glass-bright rounded-2xl p-8 max-w-sm text-center" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <div className="text-4xl mb-3">⚙️</div>
            <h3 className="text-lg font-display font-bold text-foreground mb-2">Loading Face Recognition</h3>
            <p className="text-sm text-muted-foreground mb-4">Initializing AI models — takes a few seconds on first load</p>
            <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full mx-auto" style={{ animation: 'spin 1s linear infinite' }} />
          </div>
        </div>
      )}

      {/* z20 — Descriptors loading */}
      {loadingDescriptors && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 20, background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)' }}>
          <div className="glass-bright rounded-2xl p-8 max-w-sm text-center" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <div className="text-4xl mb-3">🧠</div>
            <h3 className="text-lg font-display font-bold text-foreground mb-2">Loading Participant Data</h3>
            <p className="text-sm text-muted-foreground mb-4">Fetching face descriptors from database...</p>
            <div className="h-2 rounded-full bg-muted overflow-hidden mb-2">
              <div className="h-full rounded-full gradient-purple-bg transition-all" style={{ width: `${loadProgress}%` }} />
            </div>
            <p className="text-xs text-muted-foreground">{loadProgress}% complete</p>
          </div>
        </div>
      )}

      {/* z30 — SUCCESS */}
      {kioskState === 'success' && matchedParticipant && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 30, background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)', animation: 'cardFadeIn 0.3s ease-out' }}>
          <div className="glass-bright rounded-[28px] p-8 max-w-md w-full mx-4 max-h-[90vh] overflow-y-auto relative" style={{ animation: 'cardSlideIn 0.5s ease-out' }}>
            {/* Countdown ring */}
            <div className="absolute top-4 right-4">
              <svg width="44" height="44" viewBox="0 0 44 44">
                <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
                <circle cx="22" cy="22" r="18" fill="none"
                  stroke={cardCountdown > 3 ? '#22c55e' : '#f87171'}
                  strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 18}`}
                  strokeDashoffset={`${2 * Math.PI * 18 * (1 - cardCountdown / 8)}`}
                  transform="rotate(-90 22 22)"
                  style={{ transition: 'stroke-dashoffset 1s linear, stroke 0.3s ease' }}
                />
                <text x="22" y="27" textAnchor="middle" fill={cardCountdown > 3 ? '#22c55e' : '#f87171'} fontSize="14" fontWeight="700" fontFamily="monospace">
                  {cardCountdown}
                </text>
              </svg>
            </div>

            {/* Photo tab toggle */}
            {arrivalSelfie && (
              <div className="flex justify-center gap-2 mb-4">
                {(['Profile', 'Arrival'] as const).map(tab => (
                  <button key={tab} onClick={() => setPhotoTab(tab)} style={{
                    background: photoTab === tab ? 'linear-gradient(135deg,#7c3aed,#a855f7)' : 'rgba(124,58,237,0.1)',
                    border: '1px solid rgba(124,58,237,0.3)', color: 'white', borderRadius: '8px',
                    padding: '5px 16px', fontSize: '0.78rem', fontWeight: '600', cursor: 'pointer', transition: 'all 0.2s ease',
                  }}>
                    {tab === 'Profile' ? '🪪 Profile' : '📸 Arrival'}
                  </button>
                ))}
              </div>
            )}

            {/* Photo */}
            <div className="flex justify-center mb-4" style={{ animation: 'successPop 0.5s cubic-bezier(0.34,1.56,0.64,1)', animationDelay: '0.1s', animationFillMode: 'both' }}>
              <div className="relative" style={{ width: 120, height: 120 }}>
                <div className="absolute inset-0 rounded-full" style={{ background: 'conic-gradient(from 0deg, #7c3aed, #a855f7, #6366f1, #7c3aed)', animation: 'rotateRing 3s linear infinite', padding: 3, borderRadius: '50%' }} />
                <div className="absolute rounded-full bg-background" style={{ top: 3, left: 3, right: 3, bottom: 3 }} />
                <img src={successPhotoSrc} alt={matchedParticipant.name} className="absolute rounded-full object-cover" style={{ top: 6, left: 6, width: 108, height: 108 }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; ((e.target as HTMLElement).nextElementSibling as HTMLElement)!.style.display = 'flex'; }} />
                <div className="absolute rounded-full bg-primary/20 items-center justify-center text-3xl font-bold text-primary" style={{ top: 6, left: 6, width: 108, height: 108, display: 'none' }}>{matchedParticipant.name?.charAt(0).toUpperCase()}</div>
                <div className="absolute flex items-center justify-center w-8 h-8 rounded-full bg-success text-white text-sm font-bold shadow-lg" style={{ bottom: 2, right: 2, border: '3px solid hsl(var(--background))' }}>✓</div>
                {photoTab === 'Arrival' && arrivalSelfie && (
                  <div className="absolute flex items-center justify-center w-7 h-7 rounded-full text-xs" style={{ top: 2, left: 2, background: 'rgba(124,58,237,0.9)', border: '2px solid hsl(var(--background))' }}>📸</div>
                )}
              </div>
            </div>

            <div className="text-center mb-1">
              <span className="text-xs font-bold tracking-widest px-3 py-1 rounded-full" style={{ background: 'rgba(34,197,94,0.15)', color: '#22c55e', border: '1px solid rgba(34,197,94,0.3)' }}>✅ CHECKED IN</span>
            </div>
            <h2 className="text-2xl font-display font-bold text-foreground text-center mb-1 mt-3">Welcome, {matchedParticipant.name.split(' ')[0]}! 👋</h2>

            {/* Emotion badge */}
            {detectedEmotion && (
              <div className="flex items-center justify-center gap-2 mb-3" style={{ animation: 'emotionPop 0.5s ease-out 0.3s both' }}>
                <span className="text-2xl">{detectedEmotion.emoji}</span>
                <div>
                  <div className="text-xs font-bold" style={{ color: detectedEmotion.color }}>{detectedEmotion.label}</div>
                  <div className="text-[0.6rem] text-muted-foreground">MOOD DETECTED</div>
                </div>
                <div className="w-2 h-2 rounded-full" style={{ background: detectedEmotion.color, animation: 'pulse-glow 2s ease-in-out infinite' }} />
              </div>
            )}

            {matchedParticipant.is_team_leader && (
              <div className="text-center mb-3"><span className="text-xs bg-primary/20 text-primary px-3 py-1 rounded-full">👑 Team Leader</span></div>
            )}
            <div className="flex justify-center gap-4 text-sm text-muted-foreground mb-4">
              <span>🏫 {matchedParticipant.college}</span>
              <span>👥 {matchedParticipant.team_name}</span>
              <span>🎫 {matchedParticipant.registration_id}</span>
            </div>
            <div className="bg-muted/20 rounded-xl p-4 mb-4">
              <h4 className="text-sm font-semibold text-foreground mb-3">Team Check-in Progress</h4>
              <div className="space-y-2">
                {teamMembers.map(m => (
                  <div key={m.id} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span>{m.is_present ? '✅' : '⏳'}</span>
                      <span className="text-foreground">{m.is_team_leader && '👑 '}{m.name}{m.id === matchedParticipant.id && <span className="text-xs text-primary ml-1">(you)</span>}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{m.is_present ? new Date(m.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : 'Pending'}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between text-sm border-t border-border/50 pt-2 mt-2">
                  <span>💳 Payment</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${teamPaymentVerified ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>{teamPaymentVerified ? '✅ Verified' : '⏳ Pending'}</span>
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

            {/* Download selfie button */}
            {arrivalSelfie && (
              <div className="text-center">
                <button onClick={() => { const a = document.createElement('a'); a.href = arrivalSelfie!; a.download = `HackMarch_${matchedParticipant.registration_id}_arrival.jpg`; a.click(); }}
                  style={{ background: 'rgba(124,58,237,0.12)', border: '1px solid rgba(124,58,237,0.3)', color: '#a855f7', borderRadius: '10px', padding: '8px 20px', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer', marginTop: '8px', transition: 'all 0.2s ease' }}>
                  📥 Download Arrival Photo
                </button>
              </div>
            )}

            {/* Progress bar at bottom */}
            <div className="absolute bottom-0 left-0 right-0 h-1 overflow-hidden" style={{ borderRadius: '0 0 28px 28px' }}>
              <div style={{
                height: '100%',
                background: cardCountdown > 3 ? 'linear-gradient(90deg, #22c55e, #10b981)' : 'linear-gradient(90deg, #f87171, #ef4444)',
                width: `${(cardCountdown / 8) * 100}%`,
                transition: 'width 1s linear, background 0.3s ease',
              }} />
            </div>
          </div>
        </div>
      )}

      {/* z30 — FAILED */}
      {kioskState === 'failed' && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 30, background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)' }}>
          <div className="glass-bright rounded-2xl p-8 max-w-md w-full mx-4 text-center" style={{ animation: 'fadeSlideIn 0.4s ease-out', borderColor: 'rgba(239,68,68,0.3)' }}>
            <div className="text-5xl mb-3">❌</div>
            <h2 className="text-2xl font-display font-bold text-foreground mb-2">Face Not Recognized</h2>
            <p className="text-sm text-muted-foreground mb-4">Please visit the admin desk for manual check-in assistance.</p>
            <p className="text-xs text-muted-foreground">Auto-resetting in 3 seconds...</p>
          </div>
        </div>
      )}

      {/* z30 — ALREADY CHECKED IN */}
      {kioskState === 'alreadyCheckedIn' && matchedParticipant && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 30, background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)', animation: 'cardFadeIn 0.3s ease-out' }}>
          <div className="glass-bright rounded-[28px] p-8 max-w-md w-full mx-4 text-center relative overflow-hidden" style={{ animation: 'cardSlideIn 0.5s ease-out' }}>
            <div className="absolute top-4 right-4">
              <svg width="44" height="44" viewBox="0 0 44 44">
                <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
                <circle cx="22" cy="22" r="18" fill="none" stroke={cardCountdown > 2 ? '#f59e0b' : '#f87171'} strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={`${2 * Math.PI * 18}`} strokeDashoffset={`${2 * Math.PI * 18 * (1 - cardCountdown / 5)}`}
                  transform="rotate(-90 22 22)" style={{ transition: 'stroke-dashoffset 1s linear, stroke 0.3s ease' }} />
                <text x="22" y="27" textAnchor="middle" fill={cardCountdown > 2 ? '#f59e0b' : '#f87171'} fontSize="14" fontWeight="700" fontFamily="monospace">{cardCountdown}</text>
              </svg>
            </div>
            <div className="flex justify-center mb-3">
              <div className="relative" style={{ width: 72, height: 72 }}>
                <img src={matchedParticipant.photo_url || '/placeholder.svg'} alt={matchedParticipant.name} className="w-full h-full rounded-full object-cover border-2 border-primary/60" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; ((e.target as HTMLElement).nextElementSibling as HTMLElement)!.style.display = 'flex'; }} />
                <div className="rounded-full bg-primary/20 items-center justify-center text-xl font-bold text-primary" style={{ width: 72, height: 72, display: 'none' }}>{matchedParticipant.name?.charAt(0).toUpperCase()}</div>
              </div>
            </div>
            <div className="text-5xl mb-3">🔄</div>
            <h2 className="text-2xl font-display font-bold text-foreground mb-2">Already Checked In</h2>
            <p className="text-sm text-muted-foreground mb-4">{matchedParticipant.name} — checked in at {matchedParticipant.checked_in_at ? new Date(matchedParticipant.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : ''}</p>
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
            <div className="absolute bottom-0 left-0 right-0 h-1 overflow-hidden" style={{ borderRadius: '0 0 28px 28px' }}>
              <div style={{ height: '100%', background: cardCountdown > 2 ? 'linear-gradient(90deg, #f59e0b, #eab308)' : 'linear-gradient(90deg, #f87171, #ef4444)', width: `${(cardCountdown / 5) * 100}%`, transition: 'width 1s linear, background 0.3s ease' }} />
            </div>
          </div>
        </div>
      )}

      {/* No descriptors */}
      {noDescriptorsWarning && (
        <div className="absolute bottom-20 left-4 right-4" style={{ zIndex: 30 }}>
          <div className="glass-bright rounded-xl p-4 text-center" style={{ borderColor: 'rgba(245,158,11,0.4)' }}>
            <span className="text-warning text-sm">⚠️ No face data found — upload and process participants from admin panel first</span>
          </div>
        </div>
      )}

      {/* Camera error */}
      {cameraError && (
        <div className="absolute inset-0 flex items-center justify-center bg-background" style={{ zIndex: 30 }}>
          <div className="text-center px-8" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <div className="text-6xl mb-4">🚫</div>
            <h2 className="text-2xl font-display font-bold text-foreground mb-2">Camera Access Required</h2>
            <p className="text-muted-foreground mb-6">Please allow camera permissions in your browser settings and refresh the page.</p>
            <button onClick={() => window.location.reload()} className="px-8 py-3.5 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all mb-3">
              🔄 Refresh Page
            </button>
            <br />
            <button onClick={() => { stopEverything(); navigate('/admin/dashboard'); }} className="px-6 py-3 rounded-xl text-muted-foreground border border-border/50 hover:text-foreground transition-all text-sm mt-2">
              ← Back to Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminCheckIn;
