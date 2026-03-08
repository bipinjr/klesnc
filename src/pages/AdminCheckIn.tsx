import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import * as faceapi from '@vladmandic/face-api';
import confetti from 'canvas-confetti';
import jsQR from 'jsqr';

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

const AdminCheckIn = () => {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const qrScanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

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

  const [faceMatcher, setFaceMatcher] = useState<faceapi.FaceMatcher | null>(null);
  const [participantsCache, setParticipantsCache] = useState<ParticipantData[]>([]);
  const [matchedParticipant, setMatchedParticipant] = useState<ParticipantData | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [teamCheckedIn, setTeamCheckedIn] = useState(0);
  const [teamTotal, setTeamTotal] = useState(0);
  const [teamPaymentVerified, setTeamPaymentVerified] = useState(false);
  const [checkedInCount, setCheckedInCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [teamsFullyDone, setTeamsFullyDone] = useState(0);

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

  const stopEverything = useCallback(() => {
    if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
    if (qrScanIntervalRef.current) { clearInterval(qrScanIntervalRef.current); qrScanIntervalRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach(track => { track.stop(); track.enabled = false; }); streamRef.current = null; }
    if (videoRef.current) { videoRef.current.pause(); videoRef.current.srcObject = null; videoRef.current.load(); }
    if (canvasRef.current) { const ctx = canvasRef.current.getContext('2d'); ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height); }
  }, []);

  const fetchTeamStatus = useCallback(async (teamName: string) => {
    const { data } = await supabase.from('participants')
      .select('id,name,is_team_leader,team_member_number,is_present,checked_in_at')
      .eq('team_name', teamName).order('team_member_number');
    setTeamMembers((data || []) as TeamMember[]);
    setTeamCheckedIn((data || []).filter((m: any) => m.is_present).length);
    setTeamTotal((data || []).length);
    const { data: teamData } = await supabase.from('teams')
      .select('payment_verified').eq('team_name', teamName).single();
    setTeamPaymentVerified(teamData?.payment_verified || false);
  }, []);

  const drawBoundingBox = useCallback((det: faceapi.WithFaceDescriptor<faceapi.WithFaceLandmarks<{ detection: faceapi.FaceDetection }>>) => {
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

  // Initialize
  useEffect(() => {
    async function initialize() {
      setCameraLoading(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }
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
      } catch {
        setCameraError(true);
        setCameraLoading(false);
        return;
      }

      setLoadingModels(true);
      const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      setLoadingModels(false);

      setLoadingDescriptors(true);
      setLoadProgress(30);
      const { data } = await supabase.from('participants')
        .select('id,name,email,college,team_name,team_member_number,is_team_leader,registration_id,photo_url,face_descriptor,is_present,checked_in_at')
        .not('face_descriptor', 'is', null);
      setLoadProgress(80);

      const { data: allP } = await supabase.from('participants').select('is_present');
      const presentCount = (allP || []).filter((p: any) => p.is_present).length;
      setCheckedInCount(presentCount);
      setTotalCount((allP || []).length);

      // Count fully done teams
      const { data: teamSummary } = await supabase.from('team_attendance_summary').select('fully_checked_in');
      setTeamsFullyDone((teamSummary || []).filter((t: any) => t.fully_checked_in).length);

      setLoadingDescriptors(false);
      setLoadProgress(100);

      if (!data || data.length === 0) {
        setNoDescriptorsWarning(true);
        return;
      }

      const { data: settings } = await supabase.from('event_settings').select('face_threshold').limit(1).single();
      const threshold = settings?.face_threshold || 0.6;

      const labeled = data.map((p: any) =>
        new faceapi.LabeledFaceDescriptors(p.id, [new Float32Array(p.face_descriptor)])
      );
      setFaceMatcher(new faceapi.FaceMatcher(labeled, threshold));
      setParticipantsCache(data as ParticipantData[]);
      setReadyToScan(true);
    }
    initialize();
    return () => { stopEverything(); };
  }, [stopEverything]);

  // Scan loop
  useEffect(() => {
    if (!readyToScan || !faceMatcher || scanMode !== 'face') return;

    scanIntervalRef.current = setInterval(async () => {
      if (kioskState !== 'scanning' || !videoRef.current) return;
      if (videoRef.current.readyState < 2) return;

      const det = await faceapi.detectSingleFace(videoRef.current)
        .withFaceLandmarks().withFaceDescriptor();

      if (det) {
        setFaceDetected(true);
        drawBoundingBox(det);
        const match = faceMatcher.findBestMatch(det.descriptor);
        if (match.label !== 'unknown') {
          const participant = participantsCache.find(p => p.id === match.label);
          if (!participant) return;

          if (participant.is_present) {
            setMatchedParticipant(participant);
            await fetchTeamStatus(participant.team_name);
            setKioskState('alreadyCheckedIn');
            setTimeout(() => { setKioskState('scanning'); setMatchedParticipant(null); }, 3000);
          } else {
            await supabase.from('participants')
              .update({ is_present: true, checked_in_at: new Date().toISOString() })
              .eq('id', participant.id);
            const updated = { ...participant, is_present: true, checked_in_at: new Date().toISOString() };
            setMatchedParticipant(updated);
            setCheckedInCount(c => c + 1);
            setParticipantsCache(prev => prev.map(p => p.id === participant.id ? updated : p));
            await fetchTeamStatus(participant.team_name);
            setKioskState('success');

            const { data: teamData } = await supabase.from('participants')
              .select('is_present').eq('team_name', participant.team_name);
            if (teamData && teamData.every((m: any) => m.is_present)) {
              confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
              setTeamsFullyDone(c => c + 1);
            }

            setTimeout(() => { setKioskState('scanning'); setMatchedParticipant(null); }, 4000);
          }
        } else {
          setKioskState('failed');
          setTimeout(() => setKioskState('scanning'), 3000);
        }
      } else {
        setFaceDetected(false);
      }
    }, 300);

    return () => {
      if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
    };
  }, [readyToScan, faceMatcher, kioskState, participantsCache, drawBoundingBox, fetchTeamStatus, scanMode]);

  // Visibility change
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.hidden && scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // kioskExit event
  useEffect(() => {
    function handleKioskExit() { stopEverything(); }
    window.addEventListener('kioskExit', handleKioskExit);
    return () => window.removeEventListener('kioskExit', handleKioskExit);
  }, [stopEverything]);

  // Browser back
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
        setMatchedParticipant(participant as any);
        await fetchTeamStatus(participant.team_name);
        setKioskState('alreadyCheckedIn');
        setTimeout(() => { setKioskState('scanning'); setMatchedParticipant(null); }, 3000);
      } else {
        await supabase.from('participants').update({ is_present: true, checked_in_at: new Date().toISOString() }).eq('id', participant.id);
        const updated = { ...participant, is_present: true, checked_in_at: new Date().toISOString() };
        setMatchedParticipant(updated as any);
        setCheckedInCount(c => c + 1);
        await fetchTeamStatus(participant.team_name);
        setKioskState('success');
        const { data: teamData } = await supabase.from('participants').select('is_present').eq('team_name', participant.team_name);
        if (teamData && teamData.every((m: any) => m.is_present)) confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
        setTimeout(() => { setKioskState('scanning'); setMatchedParticipant(null); }, 4000);
      }
    } catch {
      // invalid QR
    }
  }, [fetchTeamStatus]);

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

  return (
    <div className="fixed inset-0 bg-background overflow-hidden">
      {/* z1 — Video */}
      <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" style={{ zIndex: 1, transform: 'scaleX(-1)' }} />
      {/* z2 — Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" style={{ zIndex: 2, transform: 'scaleX(-1)', pointerEvents: 'none' }} />

      {/* z6 — Vignette + scanlines */}
      <div className="absolute inset-0" style={{
        zIndex: 6, pointerEvents: 'none',
        background: 'radial-gradient(ellipse at center, transparent 50%, rgba(124,58,237,0.15) 100%)',
      }} />
      <div className="absolute inset-0" style={{
        zIndex: 6, pointerEvents: 'none', opacity: 0.03,
        backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(255,255,255,0.05) 2px, rgba(255,255,255,0.05) 4px)',
        backgroundSize: '100% 4px',
      }} />

      {/* z7 — Grid overlay (face detected only) */}
      {faceDetected && kioskState === 'scanning' && (
        <div className="absolute inset-0" style={{
          zIndex: 7, pointerEvents: 'none', opacity: 0.08,
          backgroundImage: 'linear-gradient(rgba(168,85,247,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(168,85,247,0.3) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
          animation: 'gridFadeIn 0.3s ease-out',
        }} />
      )}

      {/* z8 — Particle field */}
      <svg className="absolute inset-0 w-full h-full" style={{ zIndex: 8, pointerEvents: 'none' }}>
        {particlePositions.map(p => (
          <circle
            key={p.id}
            cx={`${p.x}%`}
            cy={`${p.y}%`}
            r={p.size}
            fill="#a855f7"
            opacity={p.opacity}
          />
        ))}
      </svg>

      {/* z8 — Corner accent top-left */}
      <div className="absolute top-6 left-6" style={{ zIndex: 8, pointerEvents: 'none' }}>
        {[0,1,2].map(i => (
          <div key={i} className="mb-1.5" style={{
            width: `${40 - i * 12}px`, height: '2px',
            background: `rgba(168,85,247,${0.6 - i * 0.15})`,
          }} />
        ))}
      </div>
      {/* z8 — Corner accent bottom-right */}
      <div className="absolute bottom-6 right-6 flex flex-col items-end" style={{ zIndex: 8, pointerEvents: 'none' }}>
        {[0,1,2].map(i => (
          <div key={i} className="mb-1.5" style={{
            width: `${40 - i * 12}px`, height: '2px',
            background: `rgba(168,85,247,${0.6 - i * 0.15})`,
          }} />
        ))}
      </div>

      {/* z9 — Orbital rings */}
      {kioskState === 'scanning' && readyToScan && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 9, pointerEvents: 'none' }}>
          <svg width="400" height="400" viewBox="0 0 400 400" style={{ overflow: 'visible' }}>
            {/* Ring 1 — slow CW */}
            <circle cx="200" cy="200" r="185" fill="none" stroke="rgba(168,85,247,0.15)" strokeWidth="1"
              style={{ animation: 'orbitCW 20s linear infinite', transformOrigin: '200px 200px' }} />
            {/* Ring 2 — medium CCW */}
            <circle cx="200" cy="200" r="195" fill="none" stroke="rgba(124,58,237,0.1)" strokeWidth="0.5"
              style={{ animation: 'orbitCCW 12s linear infinite', transformOrigin: '200px 200px' }} />
            {/* Ring 3 — fast CW dashed */}
            <circle cx="200" cy="200" r="175" fill="none" stroke="rgba(168,85,247,0.08)" strokeWidth="0.5"
              strokeDasharray="8 12"
              style={{ animation: 'orbitCW 8s linear infinite', transformOrigin: '200px 200px' }} />
            {/* Orbiting dot */}
            <circle cx="385" cy="200" r="3" fill="#a855f7" opacity="0.8"
              style={{ animation: 'orbitCW 20s linear infinite', transformOrigin: '200px 200px' }} />
          </svg>
        </div>
      )}

      {/* z10 — Hexagonal scan frame */}
      {kioskState === 'scanning' && readyToScan && (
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
              <clipPath id="hexClip">
                <polygon points={hexPoints} />
              </clipPath>
              <filter id="hexGlow">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            {/* Outer hex — animated glow */}
            <polygon points={hexPoints} fill="none" stroke="url(#hexGrad)" strokeWidth="2"
              filter="url(#hexGlow)"
              style={{ animation: 'hexPulse 2s ease-in-out infinite' }} />
            {/* Inner hex — subtle */}
            <polygon points="160,24 290,96 290,224 160,296 30,224 30,96" fill="none"
              stroke="url(#hexGradInner)" strokeWidth="1" />
            {/* Corner dots */}
            {hexVertices.map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r="4" fill="#a855f7" opacity="0.8"
                style={{ animation: `dotPulse 2s ease-in-out ${i * 0.3}s infinite` }} />
            ))}
            {/* Scan line inside hex */}
            <line x1="40" y1="160" x2="280" y2="160" stroke="#a855f7" strokeWidth="1.5"
              opacity="0.6" clipPath="url(#hexClip)"
              style={{ animation: 'hexScanLine 2.5s linear infinite' }} />
          </svg>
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

      {/* z15 — HUD stats panel (top-right) */}
      <div className="absolute top-20 right-4 flex flex-col gap-2" style={{ zIndex: 15, pointerEvents: 'none' }}>
        {[
          { label: 'CHECKED IN', value: checkedInCount, color: '#10b981' },
          { label: 'PENDING', value: totalCount - checkedInCount, color: '#f59e0b' },
          { label: 'TEAMS DONE', value: teamsFullyDone, color: '#a855f7' },
        ].map(stat => (
          <div key={stat.label} className="px-3 py-2 rounded-lg" style={{ background: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(8px)', border: `1px solid ${stat.color}33` }}>
            <div className="text-lg font-display font-bold" style={{ color: stat.color }}>
              {stat.value}
            </div>
            <div className="text-[0.6rem] font-semibold tracking-wider" style={{ color: `${stat.color}99` }}>
              {stat.label}
            </div>
          </div>
        ))}
      </div>

      {/* z15 — Dynamic status ring + text (bottom) */}
      <div className="absolute bottom-0 left-0 right-0 p-4 text-center" style={{ zIndex: 15 }}>
        {kioskState === 'scanning' && readyToScan && (
          <div className="flex flex-col items-center gap-3 mb-2">
            <div className="relative flex items-center justify-center" style={{ width: 48, height: 48 }}>
              <div className="absolute inset-0 rounded-full" style={{
                border: `2px solid ${faceDetected ? '#a855f7' : '#10b981'}`,
                animation: 'statusPulseRing 2s ease-out infinite',
              }} />
              <div className="w-3 h-3 rounded-full" style={{
                background: faceDetected ? '#a855f7' : '#10b981',
                boxShadow: `0 0 12px ${faceDetected ? '#a855f7' : '#10b981'}`,
              }} />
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
        <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 30, background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)' }}>
          <div className="glass-bright rounded-2xl p-8 max-w-md w-full mx-4" style={{ animation: 'successPop 0.5s ease-out' }}>
            <div className="flex justify-center mb-4" style={{ animation: 'successPop 0.5s cubic-bezier(0.34,1.56,0.64,1)', animationDelay: '0.1s', animationFillMode: 'both' }}>
              <div className="relative" style={{ width: 120, height: 120 }}>
                <div className="absolute inset-0 rounded-full" style={{ background: 'conic-gradient(from 0deg, #7c3aed, #a855f7, #6366f1, #7c3aed)', animation: 'rotateRing 3s linear infinite', padding: 3, borderRadius: '50%' }} />
                <div className="absolute rounded-full bg-background" style={{ top: 3, left: 3, right: 3, bottom: 3 }} />
                <img src={matchedParticipant.photo_url || '/placeholder.svg'} alt={matchedParticipant.name} className="absolute rounded-full object-cover" style={{ top: 6, left: 6, width: 108, height: 108 }} onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; ((e.target as HTMLElement).nextElementSibling as HTMLElement)!.style.display = 'flex'; }} />
                <div className="absolute rounded-full bg-primary/20 items-center justify-center text-3xl font-bold text-primary" style={{ top: 6, left: 6, width: 108, height: 108, display: 'none' }}>{matchedParticipant.name?.charAt(0).toUpperCase()}</div>
                <div className="absolute flex items-center justify-center w-8 h-8 rounded-full bg-success text-white text-sm font-bold shadow-lg" style={{ bottom: 2, right: 2, border: '3px solid hsl(var(--background))' }}>✓</div>
              </div>
            </div>
            <div className="text-5xl text-center mb-3">✅</div>
            <h2 className="text-2xl font-display font-bold text-foreground text-center mb-1">Welcome, {matchedParticipant.name}!</h2>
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
            <p className="text-xs text-muted-foreground text-center">Auto-resetting in 4 seconds...</p>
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
        <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 30, background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)' }}>
          <div className="glass-bright rounded-2xl p-8 max-w-md w-full mx-4 text-center" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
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
            <p className="text-xs text-muted-foreground">Auto-resetting in 3 seconds...</p>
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
