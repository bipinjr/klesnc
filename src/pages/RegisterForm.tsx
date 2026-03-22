import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import * as faceapi from '@vladmandic/face-api';
import { getSignedPhotoUrl } from '@/lib/storage';
import paymentQrImage from '@/assets/payment-qr.jpeg';

async function loadImageForFaceApi(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img1 = new Image();
    img1.crossOrigin = 'anonymous';
    img1.onload = () => resolve(img1);
    img1.onerror = () => {
      const img2 = new Image();
      img2.crossOrigin = 'anonymous';
      img2.onload = () => resolve(img2);
      img2.onerror = () => reject(new Error('Failed to load image'));
      img2.src = url + (url.includes('?') ? '&' : '?') + 't=' + Date.now();
    };
    img1.src = url;
  });
}

interface MemberData {
  name: string;
  email: string;
  phone: string;
  college: string;
  photo: File | null;
  photoPreview: string;
}

const DOMAINS = ['BCA', 'B.Tech', 'BE', 'Other'];
const sectionColors = ['border-[#a855f7]', 'border-[#7c3aed]', 'border-[#6366f1]', 'border-[#4f46e5]'];
const sectionLabels = ['👑 Team Leader', '👤 Member 2', '👤 Member 3', '👤 Member 4'];

const RegisterForm = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [error, setError] = useState('');

  // Step 1
  const [teamName, setTeamName] = useState('');
  const [college, setCollege] = useState('');
  const [teamSize, setTeamSize] = useState(4);
  const [domain, setDomain] = useState('');
  const [teamNameStatus, setTeamNameStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [showTakenToast, setShowTakenToast] = useState(false);

  // Step 2 — photos stored as File objects, previews as local blob URLs
  const [members, setMembers] = useState<MemberData[]>(
    Array.from({ length: 4 }, () => ({ name: '', email: '', phone: '', college: '', photo: null, photoPreview: '' }))
  );

  // Step 3 — payment stored as File object
  const [paymentFile, setPaymentFile] = useState<File | null>(null);
  const [paymentPreview, setPaymentPreview] = useState('');
  const [transactionId, setTransactionId] = useState('');

  // Step 4
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitStep, setSubmitStep] = useState('');

  // Clean up blob URLs on unmount
  useEffect(() => {
    return () => {
      members.forEach((m) => {
        if (m.photoPreview) URL.revokeObjectURL(m.photoPreview);
      });
      if (paymentPreview) URL.revokeObjectURL(paymentPreview);
    };
  }, []);

  // Team name availability check — debounced, case-insensitive
  useEffect(() => {
    if (teamName.trim().length < 3) {setTeamNameStatus('idle');return;}
    setTeamNameStatus('checking');
    const timeout = setTimeout(async () => {
      const { data } = await supabase.
      from('teams').
      select('team_name').
      ilike('team_name', teamName.trim()).
      maybeSingle();
      if (data) {
        setTeamNameStatus('taken');
        setShowTakenToast(true);
        setTimeout(() => setShowTakenToast(false), 4000);
      } else {
        setTeamNameStatus('available');
        setShowTakenToast(false);
      }
    }, 700);
    return () => clearTimeout(timeout);
  }, [teamName]);

  const updateMember = (idx: number, field: keyof MemberData, value: any) => {
    setMembers((prev) => {
      const next = [...prev];
      (next[idx] as any)[field] = value;
      return next;
    });
  };

  const handleMemberPhoto = (idx: number, file: File) => {
    if (file.size > 5 * 1024 * 1024) {toast.error('Photo must be under 5MB');return;}
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {toast.error('Only JPG, PNG, WEBP accepted');return;}
    // Store File in state — NO Supabase upload
    updateMember(idx, 'photo', file);
    updateMember(idx, 'photoPreview', URL.createObjectURL(file));
  };

  const handlePaymentFile = (file: File) => {
    if (!file.type.startsWith('image/')) {toast.error('Please upload an image file');return;}
    if (file.size > 10 * 1024 * 1024) {toast.error('Payment screenshot must be under 10MB');return;}
    // Store File in state — NO Supabase upload
    setPaymentFile(file);
    setPaymentPreview(URL.createObjectURL(file));
  };

  const canProceedStep1 = teamName.trim().length >= 3 && teamNameStatus === 'available' && college.trim().length > 0 && domain !== '';
  const canProceedStep2 = members.slice(0, teamSize).every((m) => m.name && m.email && m.phone && m.photo);
  const canProceedStep3 = !!paymentFile && !!transactionId.trim();

  const validateStep = (): boolean => {
    setError('');
    if (step === 1) {
      if (!teamName.trim()) {setError('Team name is required');return false;}
      if (teamNameStatus === 'checking') {setError('Please wait — checking team name availability...');return false;}
      if (teamNameStatus === 'taken') {
        setShowTakenToast(true);
        setTimeout(() => setShowTakenToast(false), 4000);
        setError('This team name is already taken. Please choose a different name.');
        return false;
      }
      if (teamNameStatus !== 'available') {setError('Please wait for team name check');return false;}
      if (!college.trim()) {setError('College name is required');return false;}
      if (!domain || domain === 'Other') {setError('Please select or enter your domain / course');return false;}
      return true;
    }
    if (step === 2) {
      for (let i = 0; i < teamSize; i++) {
        const m = members[i];
        if (!m.name?.trim()) {setError(`Member ${i + 1} name is required`);return false;}
        if (!m.email?.trim()) {setError(`Member ${i + 1} email is required`);return false;}
        if (!m.phone?.trim()) {setError(`Member ${i + 1} phone is required`);return false;}
        if (!m.photo) {setError(`Please upload photo for Member ${i + 1}`);return false;}
      }
      return true;
    }
    if (step === 3) {
      if (!paymentFile) {setError('Please upload payment screenshot');return false;}
      if (!transactionId.trim()) {setError('Transaction ID is required');return false;}
      return true;
    }
    return true;
  };

  // NO Supabase calls in goNext — just state transitions
  const goNext = () => {
    if (!validateStep()) return;
    setStep((s) => s + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    setError('');
    if (step === 1) {
      navigate('/register');
    } else {
      setStep((s) => s - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // ALL Supabase writes happen here — only on final submit
  const submitRegistration = async () => {
    setSubmitting(true);
    setError('');

    try {
      // 1. Final duplicate check
      setSubmitStep('Checking team name...');
      const { data: existingTeam } = await supabase.
      from('teams').
      select('team_name').
      ilike('team_name', teamName.trim()).
      maybeSingle();

      if (existingTeam) {
        setError(`Team name "${teamName.trim()}" was just taken. Please go back and choose a different name.`);
        setSubmitting(false);
        setStep(1);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      // 2. Insert team — first Supabase write (generate ID client-side)
      setSubmitStep('Creating team...');
      const teamId = crypto.randomUUID();
      const { error: teamError } = await supabase.from('teams').insert({
        id: teamId,
        team_name: teamName.trim(),
        college: college.trim(),
        domain,
        payment_verified: false,
        transaction_id: transactionId.trim() || null
      } as any);

      if (teamError) {
        console.error('Team insert error:', teamError);
        if (teamError.code === '23505') {
          setError(`Team name "${teamName.trim()}" was just taken. Please choose a different name.`);
          setStep(1);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          setSubmitting(false);
          return;
        }
        setError('Registration failed. Please try again later.');
        setSubmitting(false);
        return;
      }

      // 3. Upload payment screenshot
      setSubmitStep('Uploading payment...');
      let paymentPath = '';
      if (paymentFile) {
        const ext = paymentFile.name.split('.').pop()?.toLowerCase() || 'jpg';
        const safeName = teamName.trim().replace(/[^a-zA-Z0-9]/g, '_');
        paymentPath = `${safeName}/payment_${Date.now()}.${ext}`;
        console.log('Uploading payment screenshot to:', paymentPath);
        const { error: payErr, data: uploadData } = await supabase.storage
          .from('payment-screenshots')
          .upload(paymentPath, paymentFile, { 
            upsert: true,
            contentType: paymentFile.type || 'image/jpeg'
          });
        if (payErr) {
          console.error('Payment upload failed:', payErr.message, payErr);
          toast.error('Payment screenshot upload failed: ' + payErr.message);
        } else {
          console.log('Payment uploaded successfully:', uploadData);
          const { data: rpcResult, error: rpcErr } = await supabase.rpc('update_team_payment_url' as any, {
            p_team_id: teamId,
            p_payment_url: paymentPath
          });
          if (rpcErr || rpcResult === false) {
            console.error('RPC payment update failed:', rpcErr?.message, 'result:', rpcResult);
            toast.error('Failed to save payment reference');
          } else {
            console.log('Payment URL saved to team record');
          }
        }
      }

      // 4. Generate sequential registration IDs
      setSubmitStep('Saving participant details...');
      const insertedParticipants: any[] = [];

      for (let i = 0; i < teamSize; i++) {
        const member = members[i];
        let photoUrl: string | null = null;

        // Upload photo
        if (member.photo) {
          setSubmitStep(`Uploading photo ${i + 1} of ${teamSize}...`);
          const ext = member.photo.name.split('.').pop()?.toLowerCase();
          const photoPath = `${teamName.trim().replace(/\s+/g, '_')}/${Date.now()}_member${i + 1}.${ext}`;
          const { error: uploadErr } = await supabase.storage.
          from('participant-photos').
          upload(photoPath, member.photo, { contentType: member.photo.type, upsert: true });
          if (!uploadErr) {
            photoUrl = photoPath;
          } else {
            console.warn(`Member ${i + 1} photo upload failed:`, uploadErr.message);
          }
        }

        // Get sequential registration ID from database
        const { data: regIdData } = await supabase.rpc('next_registration_id' as any);
        const participantRegId = (regIdData as string) || `KLEHACK_${Date.now()}_${i + 1}`;
        const { error: pErr } = await supabase.from('participants').insert({
          team_id: teamId,
          team_name: teamName.trim(),
          team_member_number: i + 1,
          is_team_leader: i === 0,
          name: member.name.trim(),
          email: member.email.trim(),
          phone: member.phone.trim(),
          college: member.college?.trim() || college.trim(),
          domain,
          registration_id: participantRegId,
          photo_url: photoUrl,
          face_descriptor: null,
          is_present: false
        } as any);

        if (pErr) {
          console.error(`Member ${i + 1} insert error:`, pErr);
          setError('Registration failed. Please try again later.');
          setSubmitting(false);
          return;
        }
        insertedParticipants.push({ registration_id: participantRegId, photo_url: photoUrl, name: member.name });
      }

      // 6. Face processing
      setSubmitStep('Loading face recognition models...');
      let facesProcessed = 0;
      try {
        const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
        if (!faceapi.nets.ssdMobilenetv1.isLoaded) {
          await Promise.all([
          faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)]
          );
        }

        setSubmitStep('Processing face recognition data...');
        for (let i = 0; i < insertedParticipants.length; i++) {
          const p = insertedParticipants[i];
          setSubmitStep(`Registering face ${i + 1} of ${insertedParticipants.length}: ${members[i].name}...`);
          try {
            // Use local blob URL (faster, no network call needed)
            const blobUrl = members[i].photoPreview;
            if (!blobUrl) continue;
            const img = await loadImageForFaceApi(blobUrl);
            const det = await faceapi.detectSingleFace(img).withFaceLandmarks().withFaceDescriptor();
            if (det) {
              await supabase.rpc('update_participant_after_registration' as any, {
                p_registration_id: p.registration_id,
                p_face_descriptor: Array.from(det.descriptor)
              });
              facesProcessed++;
            }
          } catch {/* continue */}
        }
      } catch (e) {
        console.warn('Face models failed:', e);
      }

      // 7. Navigate to success
      navigate(`/register/success?team=${teamId}&facesProcessed=${facesProcessed}&totalMembers=${insertedParticipants.length}`);
    } catch (err: any) {
      console.error('Registration error:', err);
      setError('Registration failed. Please try again later.');
    } finally {
      setSubmitting(false);
    }
  };

  const stepLabels = ['Team Details', 'Member Details', 'Payment', 'Confirmation'];

  return (
    <div className="min-h-screen bg-background px-4 py-8 md:py-12">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-2xl font-display font-bold gradient-text mb-1">⚡ HackMarch 2.0</h1>
          <p className="text-sm text-muted-foreground">Team Registration</p>
        </div>

        {/* Step indicator */}
        <div className="flex items-center justify-center gap-0 mb-10">
          {stepLabels.map((label, i) =>
          <div key={i} className="flex items-center">
              <div className="flex flex-col items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${i + 1 <= step ? 'gradient-purple-bg text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                  {i + 1 <= step ? '●' : i + 1}
                </div>
                <span className={`text-xs mt-1 ${i + 1 <= step ? 'text-primary' : 'text-muted-foreground'}`}>{label}</span>
              </div>
              {i < 3 && <div className={`w-12 md:w-20 h-0.5 mx-1 mt-[-16px] ${i + 1 < step ? 'bg-primary' : 'bg-muted'}`} />}
            </div>
          )}
        </div>

        {/* Taken toast popup */}
        {showTakenToast &&
        <div
          style={{
            position: 'fixed', top: '24px', left: '50%', transform: 'translateX(-50%)',
            zIndex: 9999, display: 'flex', alignItems: 'center', gap: '12px',
            background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.4)',
            borderRadius: '16px', padding: '14px 20px', backdropFilter: 'blur(12px)',
            maxWidth: '420px', width: '90%',
            animation: 'fadeSlideIn 0.3s ease-out'
          }}>
          
            <span style={{ fontSize: '1.4rem', flexShrink: 0 }}>⚠️</span>
            <div style={{ flex: 1 }}>
              <div style={{ color: '#f87171', fontSize: '0.85rem', fontWeight: 700 }}>Team name already taken!</div>
              <div style={{ color: 'rgba(241,240,255,0.5)', fontSize: '0.75rem', marginTop: '2px' }}>
                "{teamName.trim()}" is already registered. Please try a different name.
              </div>
            </div>
            <button
            onClick={() => setShowTakenToast(false)}
            style={{
              background: 'none', border: 'none', color: 'rgba(241,240,255,0.3)',
              cursor: 'pointer', fontSize: '1.2rem', padding: '4px', flexShrink: 0
            }}>
            
              ×
            </button>
          </div>
        }

        {/* STEP 1 */}
        {step === 1 &&
        <div className="glass-bright rounded-2xl p-6 md:p-8" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <h2 className="text-lg font-display font-bold text-foreground mb-6">🏷️ Team Information</h2>

            <div className="space-y-5">
              <div>
                <label className="block text-sm text-foreground mb-1.5">Team Name *</label>
                <input value={teamName} onChange={(e) => {setTeamName(e.target.value);setError('');}}
              className="w-full px-4 py-3 rounded-xl bg-background text-foreground focus-purple transition-all text-sm"
              style={{
                border: teamNameStatus === 'taken' ?
                '1px solid rgba(239,68,68,0.7)' :
                teamNameStatus === 'available' ?
                '1px solid rgba(34,197,94,0.6)' :
                '1px solid hsl(var(--border))',
                transition: 'border-color 0.3s ease'
              }}
              placeholder="Enter a unique team name" />
                {teamName.trim().length >= 3 &&
              <div className="mt-1.5 text-xs font-semibold flex items-center gap-1">
                    {teamNameStatus === 'checking' && <span className="text-muted-foreground">⏳ Checking availability...</span>}
                    {teamNameStatus === 'available' && <span className="text-success">✅ "{teamName.trim()}" is available</span>}
                    {teamNameStatus === 'taken' && <span className="text-destructive">❌ "{teamName.trim()}" is already taken — choose another name</span>}
                  </div>
              }
              </div>

              <div>
                <label className="block text-sm text-foreground mb-1.5">College / University *</label>
                <input value={college} onChange={(e) => setCollege(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm"
              placeholder="Your college name" />
              </div>

              <div>
                <label className="block text-sm text-foreground mb-1.5">Team Size *</label>
                <div className="flex gap-3">
                  {[2, 3, 4].map((n) =>
                <button key={n} onClick={() => setTeamSize(n)}
                className={`flex-1 py-3 rounded-xl text-sm font-medium transition-all ${teamSize === n ? 'gradient-purple-bg text-primary-foreground' : 'bg-muted/30 text-muted-foreground border border-border hover:border-primary/40'}`}>
                      {n}
                    </button>
                )}
                </div>
              </div>

              <div>
                <label className="block text-sm text-foreground mb-1.5">Domain / Course <span className="text-destructive">*</span></label>
                <select value={DOMAINS.includes(domain) ? domain : domain ? 'Other' : ''} onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'Other') { setDomain('Other'); } else { setDomain(val); }
                  setError('');
                }}
              className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm">
                  <option value="">Select your course</option>
                  {DOMAINS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
                {(domain === 'Other' || (!DOMAINS.slice(0, -1).includes(domain) && domain !== '')) && (
                  <input
                    value={domain === 'Other' ? '' : domain}
                    onChange={(e) => setDomain(e.target.value || 'Other')}
                    placeholder="Enter your domain / course"
                    className="w-full mt-2 px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm"
                  />
                )}
              </div>
            </div>

            {error &&
          <div className="mt-6 p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-sm">
                ⚠️ {error}
              </div>
          }

            <div className="flex justify-between mt-8">
              <button onClick={goBack} className="px-6 py-3 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-all text-sm">
                ← Back
              </button>
              <button onClick={goNext} disabled={!canProceedStep1}
            className="px-8 py-3 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all text-sm disabled:opacity-40 disabled:pointer-events-none">
                Next → Member Details
              </button>
            </div>
          </div>
        }

        {/* STEP 2 */}
        {step === 2 &&
        <div style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            {members.slice(0, teamSize).map((m, idx) =>
          <div key={idx} className={`glass-bright rounded-2xl p-6 md:p-8 mb-4 border-l-[3px] ${sectionColors[idx]}`}>
                <h3 className="text-sm font-display font-bold text-foreground mb-5">{sectionLabels[idx]}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">Full Name *</label>
                    <input value={m.name} onChange={(e) => updateMember(idx, 'name', e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">Email *</label>
                    <input type="email" value={m.email} onChange={(e) => updateMember(idx, 'email', e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">Phone *</label>
                    <input value={m.phone} onChange={(e) => updateMember(idx, 'phone', e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">College</label>
                    <input value={m.college || college} onChange={(e) => updateMember(idx, 'college', e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm" />
                  </div>
                </div>

                {/* Photo upload — stored in state only */}
                <div className="mt-4">
                  <label className="block text-xs text-muted-foreground mb-2">Photo * 📸</label>
                  <div className="flex items-center gap-4">
                    <label className="cursor-pointer">
                      <div className="w-20 h-20 rounded-full border-2 border-dashed border-primary/40 flex items-center justify-center overflow-hidden hover:border-primary/70 transition-colors">
                        {m.photoPreview ?
                    <img src={m.photoPreview} className="w-full h-full object-cover" /> :
                    <span className="text-2xl text-muted-foreground">📸</span>}
                      </div>
                      <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleMemberPhoto(idx, e.target.files[0])} />
                    </label>
                    <div className="text-xs text-muted-foreground">
                      <p>Upload a clear photo of your face with a plain/simple background</p>
                      <p>Avoid group photos, filters, or busy backgrounds</p>
                      <p>Used for face recognition check-in at event</p>
                      <p>Max 5MB · JPG, PNG, WEBP</p>
                    </div>
                  </div>
                </div>
              </div>
          )}

            {error &&
          <div className="mt-4 p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-sm">
                ⚠️ {error}
              </div>
          }

            <div className="flex justify-between mt-6">
              <button onClick={goBack} className="px-6 py-3 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-all text-sm">
                ← Back
              </button>
              <button onClick={goNext} disabled={!canProceedStep2}
            className="px-8 py-3 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all text-sm disabled:opacity-40 disabled:pointer-events-none">
                Next → Payment
              </button>
            </div>
          </div>
        }

        {/* STEP 3 */}
        {step === 3 &&
        <div className="glass-bright rounded-2xl p-6 md:p-8" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <h2 className="text-lg font-display font-bold text-foreground mb-6">💳 Registration Payment</h2>

            

            {/* QR Code */}
            <div className="flex justify-center mb-6">
              <div style={{ background: 'white', borderRadius: '16px', padding: '12px', boxShadow: '0 0 40px rgba(124,58,237,0.3)' }}>
                <img
                src={paymentQrImage}
                alt="UPI QR Code - Pay ₹1200"
                style={{ width: 220, height: 'auto', display: 'block', borderRadius: '8px' }} />
              
              </div>
            </div>

            <div className="text-center text-sm text-muted-foreground mb-6 space-y-1">
              <p>UPI ID: <span className="text-foreground font-bold select-all">9098196083061@cnrb</span></p>
              <p>Name: <span className="text-foreground font-bold">PRESIDENT KLE SOCIETY</span></p>
              <p className="text-info">Amount: <span className="text-foreground font-bold">₹1200</span></p>
            </div>

            <div className="bg-muted/20 rounded-xl p-4 mb-6 text-sm text-muted-foreground space-y-1">
              <p>1️⃣ Scan QR or use UPI ID above</p>
              <p>2️⃣ Pay exactly ₹1200</p>
              <p>3️⃣ Take screenshot of payment confirmation</p>
              <p>4️⃣ Upload screenshot below</p>
            </div>

            {/* Payment screenshot — stored in state only */}
            <div className="mb-4">
              <label className="block text-sm text-foreground mb-2">Payment Screenshot * 📎</label>
              <label className="cursor-pointer block">
                <div className="glass rounded-xl p-6 text-center border-2 border-dashed border-primary/30 hover:border-primary/60 transition-colors">
                  {paymentPreview ?
                <img src={paymentPreview} className="max-h-40 mx-auto rounded-lg" /> :
                <p className="text-muted-foreground text-sm">Click to upload screenshot</p>}
                </div>
                <input type="file" accept="image/*" className="hidden"
              onChange={(e) => e.target.files?.[0] && handlePaymentFile(e.target.files[0])} />
              </label>
            </div>

            <div className="mb-4">
              <label className="block text-sm text-foreground mb-1.5">Transaction ID <span className="text-destructive">*</span></label>
              <input value={transactionId} onChange={(e) => setTransactionId(e.target.value)}
            className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm"
            placeholder="Enter UPI transaction ID" />
            </div>

            <p className="text-xs text-warning mb-6">⚠️ Payment will be verified by admin before your registration is confirmed.</p>

            {error &&
          <div className="mt-4 p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-sm">
                ⚠️ {error}
              </div>
          }

            <div className="flex justify-between mt-4">
              <button onClick={goBack} className="px-6 py-3 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-all text-sm">
                ← Back
              </button>
              <button onClick={goNext} disabled={!canProceedStep3}
            className="px-8 py-3 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all text-sm disabled:opacity-40 disabled:pointer-events-none">
                Next → Confirm
              </button>
            </div>
          </div>
        }

        {/* STEP 4 */}
        {step === 4 &&
        <div style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <div className="glass-bright rounded-2xl p-6 md:p-8 mb-6">
              <h2 className="text-lg font-display font-bold text-foreground mb-6">✅ Review Your Registration</h2>

              <div className="mb-6">
                <h4 className="text-xs text-muted-foreground uppercase tracking-wider mb-2">🏷️ Team Details</h4>
                <div className="text-sm space-y-1">
                  <p className="text-foreground">Team Name: <span className="font-semibold">{teamName}</span></p>
                  <p className="text-foreground">College: {college}</p>
                  <p className="text-foreground">Team Size: {teamSize} Members</p>
                  {domain && <p className="text-foreground">Domain: {domain}</p>}
                </div>
              </div>

              {members.slice(0, teamSize).map((m, i) =>
            <div key={i} className={`mb-4 p-3 rounded-lg bg-muted/10 border-l-[3px] ${sectionColors[i]}`}>
                  <div className="flex items-center gap-3">
                    {m.photoPreview && <img src={m.photoPreview} className="w-10 h-10 rounded-full object-cover" />}
                    <div className="text-sm">
                      <p className="text-foreground font-medium">{i === 0 ? '👑' : '👤'} {m.name}</p>
                      <p className="text-xs text-muted-foreground">{m.email} · {m.phone}</p>
                    </div>
                  </div>
                </div>
            )}

              <div className="mt-4 p-3 rounded-lg bg-muted/10 border-l-[3px] border-success">
                <div className="flex items-center gap-3">
                  {paymentPreview && <img src={paymentPreview} className="w-10 h-10 rounded-lg object-cover" />}
                  <div className="text-sm">
                    <p className="text-foreground font-medium">💳 Payment</p>
                    <p className="text-xs text-muted-foreground"><p className="text-xs text-muted-foreground">₹1200 · Pending Verification</p></p>
                  </div>
                </div>
              </div>
            </div>

            {error &&
          <div className="mb-4 p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-sm">
                ⚠️ {error}
              </div>
          }

            <label className="flex items-start gap-3 mb-6 cursor-pointer">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-1 w-4 h-4 rounded accent-[#7c3aed]" />
              <span className="text-sm text-muted-foreground">I confirm all details are correct and payment has been made</span>
            </label>

            <div className="flex justify-between">
              <button onClick={goBack} className="px-6 py-3 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-all text-sm">
                ← Edit
              </button>
              <button onClick={submitRegistration} disabled={!confirmed || submitting}
            className="px-8 py-3 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all text-sm disabled:opacity-40 disabled:pointer-events-none">
                🚀 Submit Registration
              </button>
            </div>
          </div>
        }
      </div>

      {/* Submission progress modal */}
      {submitting &&
      <div className="fixed inset-0 bg-background/90 backdrop-blur-sm z-50 flex items-center justify-center px-4">
          <div className="glass-bright rounded-2xl p-8 max-w-sm w-full text-center" style={{ animation: 'successPop 0.4s ease-out' }}>
            <div className="text-4xl mb-3">🚀</div>
            <h3 className="text-lg font-display font-bold text-foreground mb-1">Completing Registration...</h3>
            <p className="text-xs text-muted-foreground mb-6">Please keep this tab open</p>

            <div className="space-y-3 text-left mb-6">
              {['Checking team name', 'Creating team record', 'Uploading payment', 'Saving participants & photos', 'Loading face recognition', 'Processing faces'].map((label, i) => {
              const stepKeys = ['Checking team name', 'Creating team', 'Uploading payment', 'Saving participant', 'Loading face', 'Registering face'];
              const currentIdx = stepKeys.findIndex((s) => submitStep.toLowerCase().includes(s.toLowerCase()));
              const isDone = i < currentIdx;
              const isActive = i === currentIdx;
              return (
                <div key={i} className="flex items-center gap-3">
                    <span className="text-sm">{isDone ? '✅' : isActive ? '🔄' : '⏳'}</span>
                    <span className={`text-sm ${isDone ? 'text-success' : isActive ? 'text-foreground' : 'text-muted-foreground'}`}>{label}</span>
                  </div>);

            })}
            </div>

            <p className="text-xs text-primary mb-4">{submitStep}</p>
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full mx-auto" style={{ animation: 'spin 1s linear infinite' }} />
          </div>
        </div>
      }
    </div>);

};

export default RegisterForm;