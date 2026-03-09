import { useState, useRef, useCallback, useEffect } from 'react';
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
      // Retry with cache-bust (no third-party proxy)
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
  photoUrl: string;
}

const DOMAINS = ['BCA', 'B.Tech', 'BE'];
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

  // Step 2
  const [members, setMembers] = useState<MemberData[]>(
    Array.from({ length: 4 }, () => ({ name: '', email: '', phone: '', college: '', photo: null, photoPreview: '', photoUrl: '' }))
  );

  // Step 3
  const [paymentFile, setPaymentFile] = useState<File | null>(null);
  const [paymentPreview, setPaymentPreview] = useState('');
  const [paymentUrl, setPaymentUrl] = useState('');
  const [transactionId, setTransactionId] = useState('');

  // Step 4
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitStep, setSubmitStep] = useState('');

  // Team name check with debounce
  useEffect(() => {
    if (teamName.length < 3) { setTeamNameStatus('idle'); return; }
    setTeamNameStatus('checking');
    const timeout = setTimeout(async () => {
      const { data } = await supabase.from('teams').select('team_name').eq('team_name', teamName).maybeSingle();
      setTeamNameStatus(data ? 'taken' : 'available');
    }, 600);
    return () => clearTimeout(timeout);
  }, [teamName]);

  const updateMember = (idx: number, field: keyof MemberData, value: any) => {
    setMembers(prev => {
      const next = [...prev];
      (next[idx] as any)[field] = value;
      return next;
    });
  };

  const handleMemberPhoto = (idx: number, file: File) => {
    if (file.size > 5 * 1024 * 1024) { toast.error('Photo must be under 5MB'); return; }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { toast.error('Only JPG, PNG, WEBP accepted'); return; }
    updateMember(idx, 'photo', file);
    updateMember(idx, 'photoPreview', URL.createObjectURL(file));
  };

  const handlePaymentFile = (file: File) => {
    setPaymentFile(file);
    setPaymentPreview(URL.createObjectURL(file));
  };

  // Upload photos on step 2→3 transition
  const uploadPhotos = async () => {
    for (let i = 0; i < teamSize; i++) {
      const m = members[i];
      if (m.photo && !m.photoUrl) {
        const ext = m.photo.name.split('.').pop();
        const path = `${teamName.replace(/\s+/g, '_')}/${Date.now()}_member${i + 1}.${ext}`;
        const { error } = await supabase.storage.from('participant-photos').upload(path, m.photo, { upsert: true });
        if (!error) {
          // Store relative path (bucket is private, use signed URLs for display)
          updateMember(i, 'photoUrl', path);
        }
      }
    }
  };

  // Upload payment on step 3→4 transition
  const uploadPayment = async () => {
    if (paymentFile && !paymentUrl) {
      const ext = paymentFile.name.split('.').pop();
      const path = `${teamName.replace(/\s+/g, '_')}/payment_${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from('payment-screenshots').upload(path, paymentFile, { upsert: true });
      if (!error) {
        // Store the path, not public URL (bucket is private)
        setPaymentUrl(path);
      }
    }
  };

  const canProceedStep1 = teamName.length >= 3 && teamNameStatus === 'available' && college.length > 0 && domain !== '';
  const canProceedStep2 = members.slice(0, teamSize).every(m => m.name && m.email && m.phone && m.photo);
  const canProceedStep3 = !!paymentFile;

  const validateStep = (): boolean => {
    setError('');
    if (step === 1) {
      if (!teamName.trim()) { setError('Team name is required'); return false; }
      if (teamNameStatus === 'taken') { setError('Team name is already taken'); return false; }
      if (teamNameStatus !== 'available') { setError('Please wait for team name check'); return false; }
      if (!college.trim()) { setError('College name is required'); return false; }
      if (!domain) { setError('Please select your domain / course'); return false; }
      return true;
    }
    if (step === 2) {
      for (let i = 0; i < teamSize; i++) {
        const m = members[i];
        if (!m.name?.trim()) { setError(`Member ${i + 1} name is required`); return false; }
        if (!m.email?.trim()) { setError(`Member ${i + 1} email is required`); return false; }
        if (!m.phone?.trim()) { setError(`Member ${i + 1} phone is required`); return false; }
        if (!m.photo) { setError(`Please upload photo for Member ${i + 1}`); return false; }
      }
      return true;
    }
    if (step === 3) {
      if (!paymentFile) { setError('Please upload payment screenshot'); return false; }
      return true;
    }
    return true;
  };

  const goNext = async () => {
    if (!validateStep()) return;
    if (step === 2) await uploadPhotos();
    if (step === 3) await uploadPayment();
    setStep(s => s + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    setError('');
    if (step === 1) {
      navigate('/register');
    } else {
      setStep(s => s - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const submitRegistration = async () => {
    setSubmitting(true);
    setSubmitStep('Creating team...');

    const { data: team, error: teamError } = await supabase.from('teams').insert({
      team_name: teamName,
      college,
      domain,
      payment_screenshot_url: paymentUrl,
      payment_verified: false,
    } as any).select().single();

    if (teamError) { toast.error('Failed to create team: ' + teamError.message); setSubmitting(false); return; }

    // Get next registration number
    const { count } = await supabase.from('participants').select('*', { count: 'exact', head: true });
    const nextNum = (count || 0) + 1;

    setSubmitStep('Saving participant details...');
    const memberRows = members.slice(0, teamSize).map((m, i) => ({
      team_id: team.id,
      team_name: teamName,
      team_member_number: i + 1,
      is_team_leader: i === 0,
      name: m.name,
      email: m.email,
      phone: m.phone,
      college: m.college || college,
      domain,
      registration_id: `KLEHACK_${String(nextNum + i).padStart(3, '0')}`,
      photo_url: m.photoUrl,
      face_descriptor: null,
      is_present: false,
    } as any));

    const { data: insertedParticipants, error: insertError } = await supabase.from('participants').insert(memberRows).select();
    if (insertError) { toast.error('Failed to save participants'); setSubmitting(false); return; }

    // Face processing
    setSubmitStep('Loading face recognition models...');
    let facesProcessed = 0;
    try {
      const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
      if (!faceapi.nets.ssdMobilenetv1.isLoaded) {
        await Promise.all([
          faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
        ]);
      }

      setSubmitStep('Processing face recognition data...');
      for (let i = 0; i < insertedParticipants!.length; i++) {
        const p = insertedParticipants![i];
        setSubmitStep(`Registering face ${i + 1} of ${insertedParticipants!.length}: ${members[i].name}...`);
        try {
          // Get signed URL for private bucket
          const signedUrl = await getSignedPhotoUrl(p.photo_url);
          const img = await loadImageForFaceApi(signedUrl);
          const det = await faceapi.detectSingleFace(img).withFaceLandmarks().withFaceDescriptor();
          if (det) {
            await supabase.from('participants').update({ face_descriptor: Array.from(det.descriptor) as any }).eq('id', p.id);
            facesProcessed++;
          }
        } catch { /* continue */ }
      }
    } catch (e) {
      console.warn('Face models failed:', e);
    }

    navigate(`/register/success?team=${team.id}&prefix=KLEHACK&startNum=${nextNum}&facesProcessed=${facesProcessed}&totalMembers=${insertedParticipants!.length}`);
  };

  const stepLabels = ['Team Details', 'Member Details', 'Payment', 'Confirmation'];
  const submissionSteps = ['Creating team...', 'Saving participant details...', 'Loading face recognition models...', 'Registering face'];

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
          {stepLabels.map((label, i) => (
            <div key={i} className="flex items-center">
              <div className="flex flex-col items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${i + 1 <= step ? 'gradient-purple-bg text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                  {i + 1 <= step ? '●' : i + 1}
                </div>
                <span className={`text-xs mt-1 ${i + 1 <= step ? 'text-primary' : 'text-muted-foreground'}`}>{label}</span>
              </div>
              {i < 3 && <div className={`w-12 md:w-20 h-0.5 mx-1 mt-[-16px] ${i + 1 < step ? 'bg-primary' : 'bg-muted'}`} />}
            </div>
          ))}
        </div>

        {/* STEP 1 */}
        {step === 1 && (
          <div className="glass-bright rounded-2xl p-6 md:p-8" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <h2 className="text-lg font-display font-bold text-foreground mb-6">🏷️ Team Information</h2>

            <div className="space-y-5">
              <div>
                <label className="block text-sm text-foreground mb-1.5">Team Name *</label>
                <input value={teamName} onChange={e => setTeamName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm"
                  placeholder="Enter a unique team name" />
                {teamNameStatus === 'checking' && <p className="text-xs text-muted-foreground mt-1">Checking availability...</p>}
                {teamNameStatus === 'available' && <p className="text-xs text-success mt-1">✅ Team name available</p>}
                {teamNameStatus === 'taken' && <p className="text-xs text-destructive mt-1">❌ Team name already taken</p>}
              </div>

              <div>
                <label className="block text-sm text-foreground mb-1.5">College / University *</label>
                <input value={college} onChange={e => setCollege(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm"
                  placeholder="Your college name" />
              </div>

              <div>
                <label className="block text-sm text-foreground mb-1.5">Team Size *</label>
                <div className="flex gap-3">
                  {[2, 3, 4].map(n => (
                    <button key={n} onClick={() => setTeamSize(n)}
                      className={`flex-1 py-3 rounded-xl text-sm font-medium transition-all ${teamSize === n ? 'gradient-purple-bg text-primary-foreground' : 'bg-muted/30 text-muted-foreground border border-border hover:border-primary/40'}`}>
                      {n} Members
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm text-foreground mb-1.5">Domain / Course <span className="text-destructive">*</span></label>
                <select value={domain} onChange={e => { setDomain(e.target.value); setError(''); }}
                  className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm">
                  <option value="">Select your course</option>
                  {DOMAINS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </div>

            {/* Error display */}
            {error && (
              <div className="mt-6 p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-sm">
                ⚠️ {error}
              </div>
            )}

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
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            {members.slice(0, teamSize).map((m, idx) => (
              <div key={idx} className={`glass-bright rounded-2xl p-6 md:p-8 mb-4 border-l-[3px] ${sectionColors[idx]}`}>
                <h3 className="text-sm font-display font-bold text-foreground mb-5">{sectionLabels[idx]}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">Full Name *</label>
                    <input value={m.name} onChange={e => updateMember(idx, 'name', e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">Email *</label>
                    <input type="email" value={m.email} onChange={e => updateMember(idx, 'email', e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">Phone *</label>
                    <input value={m.phone} onChange={e => updateMember(idx, 'phone', e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">College</label>
                    <input value={m.college || college} onChange={e => updateMember(idx, 'college', e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm" />
                  </div>
                </div>

                {/* Photo upload */}
                <div className="mt-4">
                  <label className="block text-xs text-muted-foreground mb-2">Photo * 📸</label>
                  <div className="flex items-center gap-4">
                    <label className="cursor-pointer">
                      <div className="w-20 h-20 rounded-full border-2 border-dashed border-primary/40 flex items-center justify-center overflow-hidden hover:border-primary/70 transition-colors">
                        {m.photoPreview
                          ? <img src={m.photoPreview} className="w-full h-full object-cover" />
                          : <span className="text-2xl text-muted-foreground">📸</span>}
                      </div>
                      <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
                        onChange={e => e.target.files?.[0] && handleMemberPhoto(idx, e.target.files[0])} />
                    </label>
                    <div className="text-xs text-muted-foreground">
                      <p>Clear passport-size photo of your face</p>
                      <p>Used for face recognition check-in at event</p>
                      <p>Max 5MB · JPG, PNG, WEBP</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {/* Error display */}
            {error && (
              <div className="mt-4 p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-sm">
                ⚠️ {error}
              </div>
            )}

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
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div className="glass-bright rounded-2xl p-6 md:p-8" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <h2 className="text-lg font-display font-bold text-foreground mb-6">💳 Registration Payment</h2>

            <p className="text-foreground text-sm mb-6">Registration Fee: <span className="font-bold text-primary">₹1000 per team</span></p>

            {/* QR Code */}
            <div className="flex justify-center mb-6">
              <div style={{ background: 'white', borderRadius: '16px', padding: '20px', boxShadow: '0 0 40px rgba(124,58,237,0.3)' }}>
                <img
                  src="https://upiqr.in/api/qr?name=HackMarch2.0&vpa=hackmarch@upi&amount=1000&tn=HackMarch2.0Registration"
                  alt="UPI QR Code"
                  style={{ width: 200, height: 200, display: 'block' }}
                  onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
                <p className="text-center text-xs text-gray-600 mt-2 font-medium">Scan to pay ₹1000</p>
              </div>
            </div>

            <div className="text-center text-sm text-muted-foreground mb-6 space-y-1">
              <p>UPI ID: <span className="text-foreground font-mono">hackmarch@upi</span></p>
              <p>Name: <span className="text-foreground">HackMarch 2.0</span></p>
            </div>

            <div className="bg-muted/20 rounded-xl p-4 mb-6 text-sm text-muted-foreground space-y-1">
              <p>1️⃣ Scan QR or use UPI ID above</p>
              <p>2️⃣ Pay exactly ₹1000</p>
              <p>3️⃣ Take screenshot of payment confirmation</p>
              <p>4️⃣ Upload screenshot below</p>
            </div>

            {/* Payment screenshot */}
            <div className="mb-4">
              <label className="block text-sm text-foreground mb-2">Payment Screenshot * 📎</label>
              <label className="cursor-pointer block">
                <div className="glass rounded-xl p-6 text-center border-2 border-dashed border-primary/30 hover:border-primary/60 transition-colors">
                  {paymentPreview
                    ? <img src={paymentPreview} className="max-h-40 mx-auto rounded-lg" />
                    : <p className="text-muted-foreground text-sm">Click to upload screenshot</p>}
                </div>
                <input type="file" accept="image/*" className="hidden"
                  onChange={e => e.target.files?.[0] && handlePaymentFile(e.target.files[0])} />
              </label>
            </div>

            <div className="mb-4">
              <label className="block text-sm text-foreground mb-1.5">Transaction ID (optional)</label>
              <input value={transactionId} onChange={e => setTransactionId(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm"
                placeholder="Enter UPI transaction ID" />
            </div>

            <p className="text-xs text-warning mb-6">⚠️ Payment will be verified by admin before your registration is confirmed.</p>

            {/* Error display */}
            {error && (
              <div className="mt-4 p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-sm">
                ⚠️ {error}
              </div>
            )}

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
        )}

        {/* STEP 4 */}
        {step === 4 && (
          <div style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
            <div className="glass-bright rounded-2xl p-6 md:p-8 mb-6">
              <h2 className="text-lg font-display font-bold text-foreground mb-6">✅ Review Your Registration</h2>

              {/* Team details */}
              <div className="mb-6">
                <h4 className="text-xs text-muted-foreground uppercase tracking-wider mb-2">🏷️ Team Details</h4>
                <div className="text-sm space-y-1">
                  <p className="text-foreground">Team Name: <span className="font-semibold">{teamName}</span></p>
                  <p className="text-foreground">College: {college}</p>
                  <p className="text-foreground">Team Size: {teamSize} Members</p>
                  {domain && <p className="text-foreground">Domain: {domain}</p>}
                </div>
              </div>

              {/* Members */}
              {members.slice(0, teamSize).map((m, i) => (
                <div key={i} className={`mb-4 p-3 rounded-lg bg-muted/10 border-l-[3px] ${sectionColors[i]}`}>
                  <div className="flex items-center gap-3">
                    {m.photoPreview && <img src={m.photoPreview} className="w-10 h-10 rounded-full object-cover" />}
                    <div className="text-sm">
                      <p className="text-foreground font-medium">{i === 0 ? '👑' : '👤'} {m.name}</p>
                      <p className="text-xs text-muted-foreground">{m.email} · {m.phone}</p>
                    </div>
                  </div>
                </div>
              ))}

              {/* Payment */}
              <div className="mt-4 p-3 rounded-lg bg-muted/10 border-l-[3px] border-success">
                <div className="flex items-center gap-3">
                  {paymentPreview && <img src={paymentPreview} className="w-10 h-10 rounded-lg object-cover" />}
                  <div className="text-sm">
                    <p className="text-foreground font-medium">💳 Payment</p>
                    <p className="text-xs text-muted-foreground">₹1000 · Pending Verification</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Confirm checkbox */}
            <label className="flex items-start gap-3 mb-6 cursor-pointer">
              <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}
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
        )}
      </div>

      {/* Submission progress modal */}
      {submitting && (
        <div className="fixed inset-0 bg-background/90 backdrop-blur-sm z-50 flex items-center justify-center px-4">
          <div className="glass-bright rounded-2xl p-8 max-w-sm w-full text-center" style={{ animation: 'successPop 0.4s ease-out' }}>
            <div className="text-4xl mb-3">🚀</div>
            <h3 className="text-lg font-display font-bold text-foreground mb-1">Completing Registration...</h3>
            <p className="text-xs text-muted-foreground mb-6">Please keep this tab open</p>

            <div className="space-y-3 text-left mb-6">
              {['Creating team record', 'Saving participant details', 'Loading face recognition models', 'Processing face recognition data'].map((label, i) => {
                const stepKeys = ['Creating team...', 'Saving participant details...', 'Loading face recognition models...', 'Registering face'];
                const currentIdx = stepKeys.findIndex(s => submitStep.startsWith(s));
                const isDone = i < currentIdx;
                const isActive = i === currentIdx;
                return (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-sm">{isDone ? '✅' : isActive ? '🔄' : '⏳'}</span>
                    <span className={`text-sm ${isDone ? 'text-success' : isActive ? 'text-foreground' : 'text-muted-foreground'}`}>{label}</span>
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-primary mb-4">{submitStep}</p>
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full mx-auto" style={{ animation: 'spin 1s linear infinite' }} />
          </div>
        </div>
      )}
    </div>
  );
};

export default RegisterForm;
