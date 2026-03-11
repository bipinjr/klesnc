import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import * as faceapi from '@vladmandic/face-api';
import confetti from 'canvas-confetti';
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

const CheckIn = () => {
  const navigate = useNavigate();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [cameraLoading, setCameraLoading] = useState(true);
  const [cameraError, setCameraError] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [loadingDescriptors, setLoadingDescriptors] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [noDescriptorsWarning, setNoDescriptorsWarning] = useState(false);
  const [readyToScan, setReadyToScan] = useState(false);
  const [kioskState, setKioskState] = useState<KioskState>('scanning');
  const [faceDetected, setFaceDetected] = useState(false);
  const [matchProgress, setMatchProgress] = useState(0);

  const [faceMatcher, setFaceMatcher] = useState<faceapi.FaceMatcher | null>(null);
  const [participantsCache, setParticipantsCache] = useState<ParticipantData[]>([]);
  const [matchedParticipant, setMatchedParticipant] = useState<ParticipantData | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [teamCheckedIn, setTeamCheckedIn] = useState(0);
  const [teamTotal, setTeamTotal] = useState(0);
  const [teamPaymentVerified, setTeamPaymentVerified] = useState(false);
  const [checkedInCount, setCheckedInCount] = useState(0);
  const [checkInClosed, setCheckInClosed] = useState(false);
  const [kioskError, setKioskError] = useState<string | null>(null);

  // Multi-frame confirmation tracking
  const consecutiveMatchesRef = useRef<Record<string, { count: number; distances: number[] }>>({});
  const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Thresholds
  const MATCH_THRESHOLD = 0.38;
  const UNKNOWN_THRESHOLD = 0.5;
  const REQUIRED_CONSECUTIVE_MATCHES = 3;
  const MIN_DETECTION_CONFIDENCE = 0.7;

  // Initialize
  useEffect(() => {
    async function initialize() {
      // STEP 1 — camera
      setCameraLoading(true);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }
        });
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

      // STEP 2 — models
      setLoadingModels(true);
      const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      setLoadingModels(false);

      // STEP 3 — descriptors with quality validation
      setLoadingDescriptors(true);
      setLoadProgress(30);
      const { data } = await supabase.from('participants')
        .select('id,name,email,college,team_name,team_member_number,is_team_leader,registration_id,photo_url,face_descriptor,is_present,checked_in_at')
        .not('face_descriptor', 'is', null);
      setLoadProgress(80);

      // Get checked in count
      const { data: allP } = await supabase.from('participants').select('is_present');
      setCheckedInCount((allP || []).filter((p: any) => p.is_present).length);

      setLoadingDescriptors(false);
      setLoadProgress(100);

      if (!data || data.length === 0) {
        setNoDescriptorsWarning(true);
        return;
      }

      // STEP 4 — FaceMatcher with strict threshold
      const { data: settings } = await supabase.from('event_settings').select('face_threshold, check_in_open').limit(1).single();
      
      // Enforce check_in_open
      if (settings && settings.check_in_open === false) {
        setCheckInClosed(true);
        return;
      }

      // Resolve photo URLs (bucket is private)
      const resolvedData = await resolvePhotoUrls(data as any[]);

      // Validate and build labeled descriptors
      const labeledDescriptors: faceapi.LabeledFaceDescriptors[] = [];
      let skipped = 0;

      for (const p of resolvedData as any[]) {
        try {
          let descriptor = p.face_descriptor;
          if (typeof descriptor === 'string') {
            descriptor = JSON.parse(descriptor);
          }
          if (!Array.isArray(descriptor) || descriptor.length !== 128) {
            console.warn(`Invalid descriptor for ${p.name} — skipping`);
            skipped++;
            continue;
          }
          if (!descriptor.every((v: any) => typeof v === 'number' && isFinite(v))) {
            console.warn(`Corrupt descriptor for ${p.name} — skipping`);
            skipped++;
            continue;
          }
          const float32 = new Float32Array(descriptor);
          labeledDescriptors.push(new faceapi.LabeledFaceDescriptors(p.id, [float32]));
        } catch (e) {
          console.warn(`Failed to load descriptor for ${p.name}:`, e);
          skipped++;
        }
      }

      console.log(`Loaded ${labeledDescriptors.length} descriptors, skipped ${skipped}`);

      if (labeledDescriptors.length === 0) {
        setKioskError('No valid face data found. Please re-upload participant photos.');
        setNoDescriptorsWarning(true);
        return;
      }

      setFaceMatcher(new faceapi.FaceMatcher(labeledDescriptors, MATCH_THRESHOLD));
      setParticipantsCache(resolvedData as ParticipantData[]);

      // STEP 5 — ready
      setReadyToScan(true);
    }
    initialize();
    return () => {
      const stream = videoRef.current?.srcObject as MediaStream | null;
      stream?.getTracks().forEach(t => t.stop());
    };
  }, []);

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

  // Scan loop with multi-frame confirmation
  useEffect(() => {
    if (!readyToScan || !faceMatcher) return;

    consecutiveMatchesRef.current = {};
    setMatchProgress(0);

    scanIntervalRef.current = setInterval(async () => {
      if (kioskState !== 'scanning' || !videoRef.current) return;
      if (videoRef.current.readyState < 2) return;

      const det = await faceapi.detectSingleFace(
        videoRef.current,
        new faceapi.SsdMobilenetv1Options({ minConfidence: MIN_DETECTION_CONFIDENCE })
      ).withFaceLandmarks().withFaceDescriptor();

      if (!det) {
        setFaceDetected(false);
        setMatchProgress(0);
        consecutiveMatchesRef.current = {};
        const ctx = canvasRef.current?.getContext('2d');
        if (ctx && canvasRef.current) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        return;
      }

      setFaceDetected(true);
      drawBoundingBox(det);

      // Detection confidence check
      const detectionScore = det.detection.score;
      if (detectionScore < MIN_DETECTION_CONFIDENCE) {
        consecutiveMatchesRef.current = {};
        setMatchProgress(0);
        return;
      }

      const match = faceMatcher.findBestMatch(det.descriptor);
      const distance = match.distance;
      const label = match.label;

      console.log(`Match: ${label} | Distance: ${distance.toFixed(4)} | Confidence: ${detectionScore.toFixed(2)}`);

      // Definitely unknown
      if (label === 'unknown' || distance > UNKNOWN_THRESHOLD) {
        consecutiveMatchesRef.current = {};
        setMatchProgress(0);
        return;
      }

      // Uncertain — reject
      if (distance > MATCH_THRESHOLD) {
        console.log(`Uncertain match rejected: distance ${distance.toFixed(4)} > ${MATCH_THRESHOLD}`);
        consecutiveMatchesRef.current = {};
        setMatchProgress(0);
        return;
      }

      // Multi-frame confirmation
      if (!consecutiveMatchesRef.current[label]) {
        consecutiveMatchesRef.current[label] = { count: 0, distances: [] };
      }
      consecutiveMatchesRef.current[label].count++;
      consecutiveMatchesRef.current[label].distances.push(distance);

      // Reset counts for other labels
      Object.keys(consecutiveMatchesRef.current).forEach(id => {
        if (id !== label) consecutiveMatchesRef.current[id] = { count: 0, distances: [] };
      });

      setMatchProgress(consecutiveMatchesRef.current[label].count);
      console.log(`Consecutive matches for ${label}: ${consecutiveMatchesRef.current[label].count}/${REQUIRED_CONSECUTIVE_MATCHES}`);

      if (consecutiveMatchesRef.current[label].count < REQUIRED_CONSECUTIVE_MATCHES) {
        return; // keep scanning
      }

      // Final safety: check average distance
      const avgDistance = consecutiveMatchesRef.current[label].distances.reduce((a, b) => a + b, 0) / consecutiveMatchesRef.current[label].distances.length;
      console.log(`✅ CONFIRMED MATCH: ${label} | Avg distance: ${avgDistance.toFixed(4)}`);

      if (avgDistance > MATCH_THRESHOLD) {
        console.log(`❌ Average distance too high — rejected`);
        consecutiveMatchesRef.current = {};
        setMatchProgress(0);
        return;
      }

      // Stop scanning — process match
      if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
      consecutiveMatchesRef.current = {};
      setMatchProgress(0);

      const participant = participantsCache.find(p => p.id === label);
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
    }, 200);

    return () => {
      if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
    };
  }, [readyToScan, faceMatcher, kioskState, participantsCache, drawBoundingBox, fetchTeamStatus]);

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

  return (
    <div className="fixed inset-0 bg-background overflow-hidden">
      {/* Video */}
      <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" style={{ transform: 'scaleX(-1)' }} />

      {/* Canvas overlay */}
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
      {kioskState === 'scanning' && readyToScan && (
        <div className="absolute inset-0 flex items-center justify-center z-5 pointer-events-none">
          <div className="relative w-72 h-72 md:w-80 md:h-80" style={{ animation: 'pulseBorder 2s ease-in-out infinite', border: '2px solid rgba(124,58,237,0.6)', borderRadius: '24px' }}>
            {/* Corners */}
            <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-primary rounded-tl-xl" />
            <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-primary rounded-tr-xl" />
            <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-primary rounded-bl-xl" />
            <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-primary rounded-br-xl" />
            {/* Scan line */}
            <div className="absolute left-2 right-2 h-0.5 bg-primary/80" style={{ animation: 'scanLine 2s linear infinite' }} />
          </div>
        </div>
      )}

      {/* Match progress indicator */}
      {faceDetected && matchProgress > 0 && kioskState === 'scanning' && (
        <div className="absolute z-20 pointer-events-none" style={{
          bottom: '100px',
          left: '50%',
          transform: 'translateX(-50%)',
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

      {/* Bottom bar */}
      <div className="absolute bottom-0 left-0 right-0 z-10 p-4 text-center">
        {kioskState === 'scanning' && readyToScan && (
          <div className="px-6 py-3 rounded-xl inline-block mb-2" style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)' }}>
            <span className="text-foreground text-sm">👁️ Look at the camera to check in</span>
          </div>
        )}
        <div className="block">
          <span className="text-xs text-muted-foreground">🔒 Face data used only for attendance verification and permanently deleted after the event</span>
        </div>
      </div>

      {/* OVERLAYS */}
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
            {/* Hero Photo */}
            <div className="flex justify-center mb-4" style={{ animation: 'successPop 0.5s cubic-bezier(0.34,1.56,0.64,1)', animationDelay: '0.1s', animationFillMode: 'both' }}>
              <div className="relative" style={{ width: 120, height: 120 }}>
                {/* Outer glow ring */}
                <div className="absolute inset-0 rounded-full" style={{
                  background: 'conic-gradient(from 0deg, #7c3aed, #a855f7, #6366f1, #7c3aed)',
                  animation: 'rotateRing 3s linear infinite',
                  padding: 3,
                  borderRadius: '50%',
                }} />
                {/* Inner dark gap */}
                <div className="absolute rounded-full bg-background" style={{ top: 3, left: 3, right: 3, bottom: 3 }} />
                {/* Photo */}
                <img
                  src={matchedParticipant.photo_url || '/placeholder.svg'}
                  alt={matchedParticipant.name}
                  className="absolute rounded-full object-cover"
                  style={{ top: 6, left: 6, width: 108, height: 108 }}
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; ((e.target as HTMLElement).nextElementSibling as HTMLElement)!.style.display = 'flex'; }}
                />
                {/* Fallback avatar */}
                <div className="absolute rounded-full bg-primary/20 items-center justify-center text-3xl font-bold text-primary" style={{ top: 6, left: 6, width: 108, height: 108, display: 'none' }}>
                  {matchedParticipant.name?.charAt(0).toUpperCase()}
                </div>
                {/* Verified badge */}
                <div className="absolute flex items-center justify-center w-8 h-8 rounded-full bg-success text-white text-sm font-bold shadow-lg" style={{ bottom: 2, right: 2, border: '3px solid hsl(var(--background))' }}>
                  ✓
                </div>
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
                {/* Payment */}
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
            {/* Small photo */}
            <div className="flex justify-center mb-3">
              <div className="relative" style={{ width: 72, height: 72 }}>
                <img
                  src={matchedParticipant.photo_url || '/placeholder.svg'}
                  alt={matchedParticipant.name}
                  className="w-full h-full rounded-full object-cover border-2 border-primary/60"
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
