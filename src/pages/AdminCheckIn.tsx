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

  const [faceMatcher, setFaceMatcher] = useState<faceapi.FaceMatcher | null>(null);
  const [participantsCache, setParticipantsCache] = useState<ParticipantData[]>([]);
  const [matchedParticipant, setMatchedParticipant] = useState<ParticipantData | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [teamCheckedIn, setTeamCheckedIn] = useState(0);
  const [teamTotal, setTeamTotal] = useState(0);
  const [teamPaymentVerified, setTeamPaymentVerified] = useState(false);
  const [checkedInCount, setCheckedInCount] = useState(0);

  const stopEverything = useCallback(() => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    if (qrScanIntervalRef.current) {
      clearInterval(qrScanIntervalRef.current);
      qrScanIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => {
        track.stop();
        track.enabled = false;
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
      videoRef.current.load();
    }
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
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
      setCheckedInCount((allP || []).filter((p: any) => p.is_present).length);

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

    return () => {
      stopEverything();
    };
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
            }

            setTimeout(() => { setKioskState('scanning'); setMatchedParticipant(null); }, 4000);
          }
        } else {
          setKioskState('failed');
          setTimeout(() => setKioskState('scanning'), 3000);
        }
      }
    }, 300);

    return () => {
      if (scanIntervalRef.current) {
        clearInterval(scanIntervalRef.current);
        scanIntervalRef.current = null;
      }
    };
  }, [readyToScan, faceMatcher, kioskState, participantsCache, drawBoundingBox, fetchTeamStatus, scanMode]);

  // Visibility change — pause/resume scanning
  useEffect(() => {
    function handleVisibilityChange() {
      if (document.hidden) {
        if (scanIntervalRef.current) {
          clearInterval(scanIntervalRef.current);
          scanIntervalRef.current = null;
        }
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Listen for kioskExit custom event from sidebar
  useEffect(() => {
    function handleKioskExit() {
      stopEverything();
    }
    window.addEventListener('kioskExit', handleKioskExit);
    return () => window.removeEventListener('kioskExit', handleKioskExit);
  }, [stopEverything]);

  // Browser back button
  useEffect(() => {
    function handlePopState() {
      stopEverything();
    }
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

  return (
    <div className="fixed inset-0 bg-background overflow-hidden">
      <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" style={{ transform: 'scaleX(-1)' }} />
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" style={{ transform: 'scaleX(-1)', pointerEvents: 'none' }} />

      {/* Admin top bar */}
      <div className="absolute top-0 left-0 right-0 z-10 flex items-center justify-between p-4" style={{ background: 'linear-gradient(to bottom, rgba(8,8,18,0.95), transparent)' }}>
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
          <div className="px-4 py-2 rounded-xl text-sm" style={{ background: 'rgba(124,58,237,0.15)', border: '1px solid rgba(124,58,237,0.3)', backdropFilter: 'blur(8px)' }}>
            <span className="text-primary font-semibold">{checkedInCount}</span>
            <span className="text-muted-foreground text-xs ml-1">checked in</span>
          </div>
          <div className="px-3.5 py-2 rounded-xl text-xs font-semibold" style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', backdropFilter: 'blur(8px)', color: '#10b981' }}>
            🔒 Admin Mode
          </div>
        </div>
      </div>

      {/* Scan mode toggle */}
      <div className="absolute top-20 left-1/2 -translate-x-1/2 z-10 flex rounded-xl overflow-hidden" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.1)' }}>
        <button onClick={() => setScanMode('face')} className="px-4 py-2 text-sm font-semibold transition-all" style={{ background: scanMode === 'face' ? 'linear-gradient(135deg, #7c3aed, #a855f7)' : 'transparent', color: 'white' }}>
          👁️ Face Scan
        </button>
        <button onClick={() => setScanMode('qr')} className="px-4 py-2 text-sm font-semibold transition-all" style={{ background: scanMode === 'qr' ? 'linear-gradient(135deg, #7c3aed, #a855f7)' : 'transparent', color: 'white' }}>
          📱 QR Scan
        </button>
      </div>

      {/* Scanning frame */}
      {kioskState === 'scanning' && readyToScan && (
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

      {/* Bottom bar */}
      <div className="absolute bottom-0 left-0 right-0 z-10 p-4 text-center">
        {kioskState === 'scanning' && readyToScan && (
          <div className="px-6 py-3 rounded-xl inline-block mb-2" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
            <span className="text-foreground text-sm">{scanMode === 'face' ? '👁️ Look at the camera to check in' : '📱 Hold your QR code up to the camera'}</span>
          </div>
        )}
        <div className="block">
          <span className="text-xs text-muted-foreground">🔒 Face data used only for attendance verification and permanently deleted after the event</span>
        </div>
      </div>

      {/* Camera loading */}
      {cameraLoading && !cameraError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/90">
          <div className="text-center" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full mx-auto mb-4" style={{ animation: 'spin 1s linear infinite' }} />
            <p className="text-foreground">📷 Starting camera...</p>
          </div>
        </div>
      )}

      {/* Models loading */}
      {loadingModels && (
        <div className="absolute inset-0 z-30 flex items-center justify-center" style={{ background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)' }}>
          <div className="glass-bright rounded-2xl p-8 max-w-sm text-center" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <div className="text-4xl mb-3">⚙️</div>
            <h3 className="text-lg font-display font-bold text-foreground mb-2">Loading Face Recognition</h3>
            <p className="text-sm text-muted-foreground mb-4">Initializing AI models — takes a few seconds on first load</p>
            <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full mx-auto" style={{ animation: 'spin 1s linear infinite' }} />
          </div>
        </div>
      )}

      {/* Descriptors loading */}
      {loadingDescriptors && (
        <div className="absolute inset-0 z-30 flex items-center justify-center" style={{ background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)' }}>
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

      {/* SUCCESS */}
      {kioskState === 'success' && matchedParticipant && (
        <div className="absolute inset-0 z-30 flex items-center justify-center" style={{ background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)' }}>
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
                    <span className="text-xs text-muted-foreground">{m.is_present ? new Date(m.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Pending'}</span>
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
        <div className="absolute inset-0 z-30 flex items-center justify-center" style={{ background: 'rgba(8,8,18,0.85)', backdropFilter: 'blur(8px)' }}>
          <div className="glass-bright rounded-2xl p-8 max-w-md w-full mx-4 text-center" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <div className="flex justify-center mb-3">
              <div className="relative" style={{ width: 72, height: 72 }}>
                <img src={matchedParticipant.photo_url || '/placeholder.svg'} alt={matchedParticipant.name} className="w-full h-full rounded-full object-cover border-2 border-primary/60" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; ((e.target as HTMLElement).nextElementSibling as HTMLElement)!.style.display = 'flex'; }} />
                <div className="rounded-full bg-primary/20 items-center justify-center text-xl font-bold text-primary" style={{ width: 72, height: 72, display: 'none' }}>{matchedParticipant.name?.charAt(0).toUpperCase()}</div>
              </div>
            </div>
            <div className="text-5xl mb-3">🔄</div>
            <h2 className="text-2xl font-display font-bold text-foreground mb-2">Already Checked In</h2>
            <p className="text-sm text-muted-foreground mb-4">{matchedParticipant.name} — checked in at {matchedParticipant.checked_in_at ? new Date(matchedParticipant.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</p>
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
        <div className="absolute bottom-20 left-4 right-4 z-30">
          <div className="glass-bright rounded-xl p-4 text-center" style={{ borderColor: 'rgba(245,158,11,0.4)' }}>
            <span className="text-warning text-sm">⚠️ No face data found — upload and process participants from admin panel first</span>
          </div>
        </div>
      )}

      {/* Camera error */}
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
