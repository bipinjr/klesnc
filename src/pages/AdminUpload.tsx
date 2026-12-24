import { useState, useRef, useCallback, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import Papa from 'papaparse';
import * as faceapi from '@vladmandic/face-api';
import { getSignedPhotoUrl } from '@/lib/storage';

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

function convertDriveLink(url: string) {
  if (!url) return null;
  const f = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (f) return `https://drive.google.com/uc?export=view&id=${f[1]}`;
  const o = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (o) return `https://drive.google.com/uc?export=view&id=${o[1]}`;
  return url;
}

function parseCSVRow(row: Record<string, string>) {
  return {
    name: row['Name'] || row['name'] || '',
    email: row['Email'] || row['email'] || '',
    phone: row['Phone number'] || row['Phone'] || row['phone'] || '',
    college: row['College'] || row['college'] || '',
    team_name: row['team_name/team'] || row['team_name'] || row['Team'] || row['team'] || '',
    team_member_number: parseInt(row['team_member_number'] || row['Member Number'] || '1') || 1,
    is_team_leader: (row['team_member_number'] === '1' || row['is_leader'] === 'true'),
    registration_id: row['Registration id'] || row['Registration ID'] || row['registration_id'] || row['reg_id'] || '',
    photo_url: convertDriveLink(row['photo'] || row['Photo'] || row['photo_url'] || '') || '',
  };
}

const AdminUpload = () => {
  const [tab, setTab] = useState<'csv' | 'manual'>('csv');
  const [csvData, setCsvData] = useState<any[]>([]);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0, inserted: 0, skipped: 0 });
  const [processingFaces, setProcessingFaces] = useState(false);
  const [faceProgress, setFaceProgress] = useState({ current: 0, total: 0, processed: 0, noFace: 0, failed: 0, currentName: '', failDetails: [] as string[] });
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState<number | null>(null); // index of member being captured

  const openCamera = async (memberIdx: number) => {
    setCameraOpen(memberIdx);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
      });
      cameraStreamRef.current = stream;
      // Wait for ref to be available after render
      setTimeout(() => {
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          cameraVideoRef.current.play();
        }
      }, 100);
    } catch (err) {
      toast.error('Camera access denied');
      setCameraOpen(null);
    }
  };

  const capturePhoto = () => {
    if (cameraOpen === null || !cameraVideoRef.current) return;
    const video = cameraVideoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob(blob => {
      if (!blob) return;
      const file = new File([blob], `member-${cameraOpen + 1}-photo.jpg`, { type: 'image/jpeg' });
      handleMemberPhoto(cameraOpen!, file);
      closeCamera();
    }, 'image/jpeg', 0.9);
  };

  const closeCamera = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach(t => t.stop());
      cameraStreamRef.current = null;
    }
    setCameraOpen(null);
  };

  // Cleanup camera on unmount
  useEffect(() => {
    return () => {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  // Manual form state
  const [teamName, setTeamName] = useState('');
  const [teamCollege, setTeamCollege] = useState('');
  const [teamSize, setTeamSize] = useState(4);
  const [domain, setDomain] = useState('');
  const DOMAINS = ['BCA', 'B.Tech', 'BE', 'Other'];
  const emptyMember = () => ({ name: '', regId: '', email: '', phone: '', college: '', photo: null as File | null, photoPreview: '' });
  const [members, setMembers] = useState(Array.from({ length: 4 }, emptyMember));
  const [paymentFile, setPaymentFile] = useState<File | null>(null);
  const [paymentPreview, setPaymentPreview] = useState('');
  const [paymentVerified, setPaymentVerified] = useState(false);
  const [registering, setRegistering] = useState(false);

  const handleTeamSizeChange = (size: number) => {
    setTeamSize(size);
    setMembers(prev => {
      if (size > prev.length) {
        return [...prev, ...Array.from({ length: size - prev.length }, emptyMember)];
      }
      return prev.slice(0, size);
    });
  };

  const handleCSVFile = (file: File) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const parsed = results.data
          .map((row: any) => parseCSVRow(row))
          .filter((r: any) => r.name || r.registration_id);
        setCsvData(parsed);
      },
    });
  };

  const handleImport = async () => {
    if (csvData.length === 0) return;

    // Validate team sizes (min 2, max 4)
    const teamMemberCounts = new Map<string, number>();
    csvData.forEach(r => {
      if (r.team_name) teamMemberCounts.set(r.team_name, (teamMemberCounts.get(r.team_name) || 0) + 1);
    });
    const invalidTeams = Array.from(teamMemberCounts.entries()).filter(([, count]) => count < 2 || count > 4);
    if (invalidTeams.length > 0) {
      const names = invalidTeams.map(([name, count]) => `${name} (${count})`).join(', ');
      toast.error(`Teams must have 2–4 members. Invalid: ${names}`);
      return;
    }

    setImporting(true);
    const total = csvData.length;
    let inserted = 0, skipped = 0;

    // Collect unique teams
    const uniqueTeams = [...new Set(csvData.map(r => r.team_name).filter(Boolean))];
    const { error: teamsError } = await supabase.from('teams').upsert(
      uniqueTeams.map(tn => ({ team_name: tn, college: csvData.find(r => r.team_name === tn)?.college || '' })),
      { onConflict: 'team_name' },
    );
    if (teamsError) {
      toast.error(`Couldn't save the teams, so nothing was imported: ${teamsError.message}`);
      setImporting(false);
      return;
    }
    // Get all team ids
    const { data: teamRows } = await supabase.from('teams').select('id,team_name');
    const teamMap = new Map((teamRows || []).map((t: any) => [t.team_name, t.id]));

    // Batch insert
    for (let i = 0; i < total; i += 20) {
      const batch = csvData.slice(i, i + 20).map(r => ({
        team_id: teamMap.get(r.team_name) || null,
        team_name: r.team_name,
        team_member_number: r.team_member_number,
        is_team_leader: r.team_member_number === 1,
        name: r.name,
        email: r.email || null,
        phone: r.phone || null,
        college: r.college || null,
        registration_id: r.registration_id,
        photo_url: r.photo_url || null,
      }));
      const { error, data } = await supabase.from('participants').upsert(batch, { onConflict: 'registration_id', ignoreDuplicates: true });
      if (!error) inserted += batch.length;
      else skipped += batch.length;
      setImportProgress({ current: Math.min(i + 20, total), total, inserted, skipped });
    }
    setImporting(false);
    toast.success(`✅ ${inserted} imported, ${skipped} skipped`);
    setCsvData([]);
  };

  const handleMemberPhoto = (idx: number, file: File) => {
    const updated = [...members];
    updated[idx].photo = file;
    updated[idx].photoPreview = URL.createObjectURL(file);
    setMembers(updated);
  };

  const updateMember = (idx: number, field: string, value: string) => {
    const updated = [...members];
    (updated[idx] as any)[field] = value;
    setMembers(updated);
  };

  const handleRegisterTeam = async () => {
    if (!teamName) { toast.error('Team name required'); return; }
    if (!domain) { toast.error('Domain required'); return; }
    const activeMembers = members.slice(0, teamSize);
    if (activeMembers.some(m => !m.name || !m.regId)) { toast.error('Name and Registration ID required for all members'); return; }
    setRegistering(true);

    try {
      // Upload photos
      const photoUrls: (string | null)[] = [];
      for (let i = 0; i < teamSize; i++) {
        if (members[i].photo) {
          const ext = members[i].photo!.name.split('.').pop();
          const path = `${teamName}/${members[i].regId}.${ext}`;
          const { data } = await supabase.storage.from('participant-photos').upload(path, members[i].photo!, { upsert: true });
          if (data) {
            // Store relative path (bucket is private)
            photoUrls.push(path);
          } else photoUrls.push(null);
        } else photoUrls.push(null);
      }

      // Upload payment
      let paymentUrl = null;
      if (paymentFile) {
        const ext = paymentFile.name.split('.').pop();
        const path = `${teamName}/payment.${ext}`;
        const { error } = await supabase.storage.from('payment-screenshots').upload(path, paymentFile, { upsert: true });
        if (!error) {
          // Store path, not public URL (bucket is private)
          paymentUrl = path;
        }
      }

      // Create team
      const { data: teamData, error: teamError } = await supabase.from('teams').insert({
        team_name: teamName, college: teamCollege || members[0].college,
        domain: domain,
        payment_screenshot_url: paymentUrl, payment_verified: paymentVerified,
      }).select().single();
      if (teamError) throw teamError;

      // Insert participants
      const participantsToInsert = activeMembers.map((m, i) => ({
        team_id: teamData.id, team_name: teamName, team_member_number: i + 1,
        is_team_leader: i === 0, name: m.name, email: m.email || null,
        phone: m.phone || null, college: m.college || teamCollege,
        domain: domain,
        registration_id: m.regId, photo_url: photoUrls[i],
      }));
      await supabase.from('participants').insert(participantsToInsert);

      // Process faces
      const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);

      for (let i = 0; i < teamSize; i++) {
        if (photoUrls[i]) {
          try {
            const img = await loadImageForFaceApi(photoUrls[i]!);
            const det = await faceapi.detectSingleFace(img).withFaceLandmarks().withFaceDescriptor();
            if (det) {
              await supabase.from('participants')
                .update({ face_descriptor: Array.from(det.descriptor) as any })
                .eq('registration_id', activeMembers[i].regId);
            }
          } catch { /* skip */ }
        }
      }

      toast.success(`Team "${teamName}" registered — ${teamSize} members, faces processed ✅`);
      // Reset form
      setTeamName(''); setTeamCollege(''); setDomain(''); setTeamSize(4);
      setMembers(Array.from({ length: 4 }, emptyMember));
      setPaymentFile(null); setPaymentPreview(''); setPaymentVerified(false);
    } catch (e: any) {
      toast.error(e.message || 'Failed to register team');
    }
    setRegistering(false);
  };

  const processAllFaces = useCallback(async () => {
    setProcessingFaces(true);
    const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
    await Promise.all([
      faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);

    const { data: unprocessed } = await supabase.from('participants')
      .select('id,name,photo_url,team_name,team_member_number')
      .is('face_descriptor', null).not('photo_url', 'is', null);

    if (!unprocessed || unprocessed.length === 0) {
      toast.info('No unprocessed participants found');
      setProcessingFaces(false);
      return;
    }

    let processed = 0, noFace = 0, failed = 0;
    const failDetails: string[] = [];

    for (let i = 0; i < unprocessed.length; i++) {
      const p = unprocessed[i];
      setFaceProgress({ current: i + 1, total: unprocessed.length, processed, noFace, failed, currentName: `${p.name} (${p.team_name})`, failDetails });
      try {
        // Get signed URL for private bucket
        const signedUrl = await getSignedPhotoUrl(p.photo_url);
        const img = await loadImageForFaceApi(signedUrl);
        const det = await faceapi.detectSingleFace(img).withFaceLandmarks().withFaceDescriptor();
        if (det) {
          await supabase.from('participants')
            .update({ face_descriptor: Array.from(det.descriptor) as any })
            .eq('id', p.id);
          processed++;
        } else {
          noFace++;
          failDetails.push(`⚠️ ${p.name} — No face detected in image`);
        }
      } catch (e: any) {
        failed++;
        failDetails.push(`❌ ${p.name} — ${e.message || 'Image load error'}`);
      }
      await new Promise(r => setTimeout(r, 50));
    }

    setFaceProgress({ current: unprocessed.length, total: unprocessed.length, processed, noFace, failed, currentName: '', failDetails });
    toast.success(`Faces processed: ✅ ${processed}, ⚠️ ${noFace} no face, ❌ ${failed} failed`);
    setProcessingFaces(false);
  }, []);

  const sectionStyles = ['section-leader', 'section-member2', 'section-member3', 'section-member4'];
  const sectionLabels = ['👑 Team Leader', '👤 Member 2', '👤 Member 3', '👤 Member 4'];

  return (
    <div style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-display font-bold text-foreground">Upload Participants</h1>
        <div className="flex gap-2">
          <button onClick={async () => {
            if (!confirm('Reset registration ID sequence back to KLEHACK_001?')) return;
            const { error } = await supabase.rpc('reset_registration_sequence' as any);
            if (error) toast.error('Failed: ' + error.message);
            else toast.success('Registration ID sequence reset to 001');
          }} className="px-5 py-2.5 rounded-xl border border-destructive text-destructive hover:bg-destructive/10 transition-all text-sm font-medium">
            🔄 Reset Reg ID
          </button>
          <button onClick={processAllFaces} disabled={processingFaces}
            className="px-5 py-2.5 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all text-sm disabled:opacity-50">
            🧠 Process All Faces
          </button>
        </div>
      </div>

      {/* Face processing modal */}
      {processingFaces && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="glass-bright rounded-2xl p-8 max-w-md w-full mx-4" style={{ animation: 'successPop 0.4s ease-out' }}>
            <h3 className="text-lg font-display font-bold text-foreground mb-4">🧠 Processing Face Descriptors</h3>
            <div className="h-3 rounded-full bg-muted overflow-hidden mb-3">
              <div className="h-full rounded-full gradient-purple-bg transition-all" style={{ width: `${(faceProgress.current / Math.max(faceProgress.total, 1)) * 100}%` }} />
            </div>
            <div className="text-sm text-muted-foreground mb-2">{faceProgress.current} / {faceProgress.total}</div>
            <div className="space-y-1 text-sm">
              <div className="text-success">✅ Processed: {faceProgress.processed}</div>
              <div className="text-warning">⚠️ No face: {faceProgress.noFace}</div>
              <div className="text-destructive">❌ Failed: {faceProgress.failed}</div>
            </div>
            {faceProgress.currentName && <div className="mt-3 text-xs text-muted-foreground">Now: {faceProgress.currentName}</div>}
            {faceProgress.failDetails && faceProgress.failDetails.length > 0 && (
              <div className="mt-3 max-h-32 overflow-y-auto rounded-lg bg-muted/30 p-2 space-y-1">
                {faceProgress.failDetails.slice(-10).map((d, i) => (
                  <div key={i} className="text-xs text-muted-foreground">{d}</div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-6">
        <button onClick={() => setTab('csv')} className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-all ${tab === 'csv' ? 'gradient-purple-bg text-primary-foreground' : 'glass text-muted-foreground hover:text-foreground'}`}>
          📋 CSV Upload
        </button>
        <button onClick={() => setTab('manual')} className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-all ${tab === 'manual' ? 'gradient-purple-bg text-primary-foreground' : 'glass text-muted-foreground hover:text-foreground'}`}>
          ✏️ Manual Add Team
        </button>
      </div>

      {tab === 'csv' && (
        <div>
          {/* Dropzone */}
          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={e => { e.preventDefault(); e.currentTarget.style.borderColor = 'rgba(124,58,237,0.6)'; }}
            onDragLeave={e => { e.currentTarget.style.borderColor = 'rgba(124,58,237,0.3)'; }}
            onDrop={e => { e.preventDefault(); if (e.dataTransfer.files[0]) handleCSVFile(e.dataTransfer.files[0]); }}
            className="glass rounded-2xl p-12 text-center cursor-pointer hover-lift transition-all"
            style={{ border: '2px dashed rgba(124,58,237,0.3)' }}
          >
            <div className="text-4xl mb-3">📂</div>
            <p className="text-foreground font-medium mb-2">Drag & drop your Google Forms CSV here</p>
            <p className="text-sm text-muted-foreground">or click to browse</p>
            <p className="text-xs text-muted-foreground mt-4">✓ Google Drive links auto-converted · ✓ Timestamp column auto-ignored</p>
            <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={e => e.target.files?.[0] && handleCSVFile(e.target.files[0])} />
          </div>

          {/* Preview */}
          {csvData.length > 0 && (
            <div className="mt-6">
              <div className="glass rounded-xl overflow-hidden">
                <div className="p-4 border-b border-border flex justify-between items-center">
                  <span className="font-medium text-foreground">{csvData.length} participants parsed</span>
                </div>
                <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-card">
                      <tr className="text-muted-foreground border-b border-border">
                        <th className="text-left px-4 py-2">#</th>
                        <th className="text-left px-4 py-2">Name</th>
                        <th className="text-left px-4 py-2">Email</th>
                        <th className="text-left px-4 py-2">College</th>
                        <th className="text-left px-4 py-2">Team</th>
                        <th className="text-left px-4 py-2">Role</th>
                        <th className="text-left px-4 py-2">Photo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {csvData.map((r, i) => (
                        <tr key={i} className="border-b border-border/50">
                          <td className="px-4 py-2 text-muted-foreground">{i + 1}</td>
                          <td className="px-4 py-2 text-foreground">{r.name}</td>
                          <td className="px-4 py-2 text-muted-foreground">{r.email}</td>
                          <td className="px-4 py-2 text-muted-foreground">{r.college}</td>
                          <td className="px-4 py-2 text-muted-foreground">{r.team_name}</td>
                          <td className="px-4 py-2">{r.team_member_number === 1 ? '👑' : '👤'}</td>
                          <td className="px-4 py-2">{r.photo_url ? '✅' : '⚠️'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="flex gap-3 mt-4">
                <button onClick={() => setCsvData([])} className="px-5 py-2.5 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-all text-sm">Cancel</button>
                <button onClick={handleImport} disabled={importing} className="px-5 py-2.5 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all text-sm disabled:opacity-50">
                  {importing ? `Importing ${importProgress.current}/${importProgress.total}...` : `Import ${csvData.length} Participants →`}
                </button>
              </div>
            </div>
          )}

          {/* Import progress */}
          {importing && (
            <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center">
              <div className="glass-bright rounded-2xl p-8 max-w-md w-full mx-4">
                <h3 className="text-lg font-display font-bold text-foreground mb-4">Importing participants...</h3>
                <div className="h-3 rounded-full bg-muted overflow-hidden mb-3">
                  <div className="h-full rounded-full gradient-purple-bg transition-all" style={{ width: `${(importProgress.current / Math.max(importProgress.total, 1)) * 100}%` }} />
                </div>
                <div className="text-sm text-muted-foreground">{importProgress.current} / {importProgress.total}</div>
                <div className="text-sm text-success mt-1">✅ Inserted: {importProgress.inserted}</div>
                <div className="text-sm text-warning">⚠️ Skipped: {importProgress.skipped}</div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'manual' && (
        <div className="space-y-6">
          {/* Team info */}
          <div className="glass rounded-xl p-6">
            <h3 className="text-lg font-display font-semibold text-foreground mb-4">Team Information</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-muted-foreground mb-1">Team Name *</label>
                <input value={teamName} onChange={e => setTeamName(e.target.value)} className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all" placeholder="Build Crew" />
              </div>
              <div>
                <label className="block text-sm text-muted-foreground mb-1">College</label>
                <input value={teamCollege} onChange={e => setTeamCollege(e.target.value)} className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all" placeholder="KLE College" />
              </div>
              <div>
                <label className="block text-sm text-muted-foreground mb-1">Team Size *</label>
                <div className="flex gap-2">
                  {[2, 3, 4].map(size => (
                    <button key={size} onClick={() => handleTeamSizeChange(size)}
                      className={`px-5 py-3 rounded-xl text-sm font-semibold transition-all ${teamSize === size ? 'gradient-purple-bg text-primary-foreground' : 'bg-background border border-border text-muted-foreground hover:text-foreground hover:border-primary/50'}`}>
                      {size}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm text-muted-foreground mb-1">Domain *</label>
                <div className="flex gap-2 flex-wrap">
                  {DOMAINS.map(d => (
                    <button key={d} onClick={() => setDomain(d)}
                      className={`px-5 py-3 rounded-xl text-sm font-semibold transition-all ${(d === 'Other' ? !DOMAINS.slice(0, -1).includes(domain) && domain !== '' : domain === d) ? 'gradient-purple-bg text-primary-foreground' : 'bg-background border border-border text-muted-foreground hover:text-foreground hover:border-primary/50'}`}>
                      {d}
                    </button>
                  ))}
                </div>
                {(!DOMAINS.slice(0, -1).includes(domain) && domain !== '') && (
                  <input
                    value={domain === 'Other' ? '' : domain}
                    onChange={(e) => setDomain(e.target.value || 'Other')}
                    placeholder="Enter custom domain"
                    className="w-full mt-2 px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Member sections */}
          {members.slice(0, teamSize).map((m, i) => (
            <div key={i} className={`glass rounded-xl p-6 ${sectionStyles[i]}`}>
              <h3 className="text-base font-display font-semibold text-foreground mb-4">{sectionLabels[i]}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm text-muted-foreground mb-1">Full Name *</label>
                  <input value={m.name} onChange={e => updateMember(i, 'name', e.target.value)} className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all" />
                </div>
                <div>
                  <label className="block text-sm text-muted-foreground mb-1">Registration ID *</label>
                  <input value={m.regId} onChange={e => updateMember(i, 'regId', e.target.value)} className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all" />
                </div>
                <div>
                  <label className="block text-sm text-muted-foreground mb-1">Email</label>
                  <input value={m.email} onChange={e => updateMember(i, 'email', e.target.value)} className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all" />
                </div>
                <div>
                  <label className="block text-sm text-muted-foreground mb-1">Phone</label>
                  <input value={m.phone} onChange={e => updateMember(i, 'phone', e.target.value)} className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all" />
                </div>
                <div>
                  <label className="block text-sm text-muted-foreground mb-1">College</label>
                  <input value={m.college} onChange={e => updateMember(i, 'college', e.target.value)} className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all" />
                </div>
                <div>
                  <label className="block text-sm text-muted-foreground mb-1">Photo 📸</label>
                  {m.photoPreview ? (
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <img src={m.photoPreview} className="w-16 h-16 rounded-lg object-cover border border-border" />
                        <button onClick={() => { const updated = [...members]; updated[i].photo = null; updated[i].photoPreview = ''; setMembers(updated); }}
                          className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-destructive text-destructive-foreground text-xs flex items-center justify-center">✕</button>
                      </div>
                      <button type="button" onClick={() => openCamera(i)}
                        className="px-3 py-2.5 rounded-xl bg-primary/20 text-primary text-sm font-medium hover:bg-primary/30 transition-all">
                        📷 Retake
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <label className="flex-1 px-4 py-2.5 rounded-xl bg-background border border-border text-sm text-muted-foreground hover:border-primary/50 transition-all cursor-pointer text-center">
                        Choose File
                        <input type="file" accept="image/*" onChange={e => e.target.files?.[0] && handleMemberPhoto(i, e.target.files[0])} className="hidden" />
                      </label>
                      <button type="button" onClick={() => openCamera(i)}
                        className="px-4 py-2.5 rounded-xl bg-primary/20 text-primary text-sm font-medium hover:bg-primary/30 transition-all shrink-0">
                        📷 Camera
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}

          {/* Payment section */}
          <div className="glass rounded-xl p-6 section-payment">
            <h3 className="text-base font-display font-semibold text-foreground mb-4">💳 Payment Details</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-muted-foreground mb-1">Payment Screenshot 📎</label>
                <input type="file" accept="image/*" onChange={e => {
                  if (e.target.files?.[0]) { setPaymentFile(e.target.files[0]); setPaymentPreview(URL.createObjectURL(e.target.files[0])); }
                }} className="w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-success/20 file:text-success file:px-3 file:py-1.5 file:text-sm file:font-medium" />
                {paymentPreview && <img src={paymentPreview} className="mt-2 w-32 h-24 rounded-lg object-cover border border-border" />}
              </div>
              <div>
                <label className="block text-sm text-muted-foreground mb-2">Payment Status</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                    <input type="radio" name="payment" checked={!paymentVerified} onChange={() => setPaymentVerified(false)} className="accent-primary" /> Pending
                  </label>
                  <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                    <input type="radio" name="payment" checked={paymentVerified} onChange={() => setPaymentVerified(true)} className="accent-primary" /> Verified
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button onClick={() => { setTeamName(''); setTeamCollege(''); setDomain(''); setTeamSize(4); setMembers(Array.from({ length: 4 }, emptyMember)); }} className="px-5 py-2.5 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-all text-sm">Cancel</button>
            <button onClick={handleRegisterTeam} disabled={registering} className="px-5 py-2.5 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all text-sm disabled:opacity-50">
              {registering ? 'Registering...' : 'Register Team ✅'}
            </button>
          </div>
        </div>
      )}

      {/* Camera capture modal */}
      {cameraOpen !== null && (
        <div className="fixed inset-0 bg-background/90 backdrop-blur-sm z-50 flex items-center justify-center" onClick={closeCamera}>
          <div className="glass-bright rounded-2xl p-6 max-w-lg w-full mx-4" style={{ animation: 'successPop 0.3s ease-out' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-display font-bold text-foreground">
                📷 Capture Photo — {sectionLabels[cameraOpen]}
              </h3>
              <button onClick={closeCamera} className="w-8 h-8 rounded-lg bg-muted/50 text-muted-foreground hover:text-foreground flex items-center justify-center transition-all">✕</button>
            </div>
            <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3] mb-4">
              <video ref={cameraVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" style={{ transform: 'scaleX(-1)' }} />
              {/* Face guide overlay */}
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-40 h-48 rounded-full border-2 border-primary/50" style={{ boxShadow: '0 0 0 9999px rgba(0,0,0,0.3)' }} />
              </div>
            </div>
            <div className="flex gap-3 justify-center">
              <button onClick={closeCamera} className="px-5 py-2.5 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-all text-sm">
                Cancel
              </button>
              <button onClick={capturePhoto} className="px-6 py-2.5 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all text-sm">
                📸 Capture
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminUpload;
