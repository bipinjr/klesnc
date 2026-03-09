import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import confetti from 'canvas-confetti';
import kleLogo from '@/assets/kle-logo.jpeg';
import QRCode from 'qrcode';

const RegisterSuccess = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const teamId = searchParams.get('team');
  const facesProcessed = parseInt(searchParams.get('facesProcessed') || '0');
  const totalMembers = parseInt(searchParams.get('totalMembers') || '0');

  const [team, setTeam] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [copied, setCopied] = useState(false);
  const [qrCodes, setQrCodes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Redirect if no team ID
    if (!teamId) {
      navigate('/register');
      return;
    }
    
    confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
    
    const fetchData = async () => {
      const { data: teamData } = await supabase.from('teams').select('*').eq('id', teamId).single();
      if (!teamData) {
        navigate('/register');
        return;
      }
      setTeam(teamData);
      
      const { data: membersData } = await supabase.from('public_participants' as any).select('id,name,team_name,is_team_leader,team_member_number,registration_id,is_present,college,team_id,checked_in_at').eq('team_id', teamId).order('team_member_number');
      setMembers(membersData || []);
      setLoading(false);
    };
    
    fetchData();
  }, [teamId, navigate]);

  // Generate QR codes when members are loaded
  useEffect(() => {
    async function generateQRCodes() {
      const codes: Record<string, string> = {};
      for (const member of members) {
        const qrData = JSON.stringify({
          registration_id: member.registration_id,
          name: member.name,
          team: member.team_name,
          event: 'HackMarch 2.0',
        });
        const qrDataUrl = await QRCode.toDataURL(qrData, {
          width: 200,
          margin: 2,
          color: { dark: '#000000', light: '#ffffff' },
          errorCorrectionLevel: 'H',
        });
        codes[member.registration_id] = qrDataUrl;

        // Save QR to Supabase storage
        try {
          const blob = await (await fetch(qrDataUrl)).blob();
          const filePath = `qrcodes/${member.registration_id}.png`;
          await supabase.storage.from('participant-photos').upload(filePath, blob, { contentType: 'image/png', upsert: true });
          // Store relative path (bucket is private)
          await supabase.from('participants').update({ qr_code_url: filePath } as any).eq('registration_id', member.registration_id);
        } catch (e) {
          console.warn('Failed to save QR to storage:', e);
        }
      }
      setQrCodes(codes);
    }
    if (members.length > 0) generateQRCodes();
  }, [members]);

  const copyIds = () => {
    const text = members.map(m => `${m.is_team_leader ? '👑' : '👤'} ${m.name} → ${m.registration_id}`).join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadQR = async (member: any) => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 520;
    const ctx = canvas.getContext('2d')!;

    // Background
    ctx.fillStyle = '#080812';
    ctx.fillRect(0, 0, 400, 520);

    // Border
    const gradient = ctx.createLinearGradient(0, 0, 400, 520);
    gradient.addColorStop(0, '#7c3aed');
    gradient.addColorStop(1, '#a855f7');
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 396, 516);

    // Event name
    ctx.fillStyle = '#a855f7';
    ctx.font = 'bold 22px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('⚡ HackMarch 2.0', 200, 48);

    // Name
    ctx.fillStyle = '#f1f0ff';
    ctx.font = 'bold 20px Arial';
    ctx.fillText(member.name, 200, 90);

    // Role
    ctx.fillStyle = member.is_team_leader ? '#a855f7' : 'rgba(241,240,255,0.5)';
    ctx.font = '14px Arial';
    ctx.fillText(member.is_team_leader ? '👑 Team Leader' : `👤 Member ${member.team_member_number}`, 200, 115);

    // Team
    ctx.fillStyle = 'rgba(241,240,255,0.6)';
    ctx.font = '14px Arial';
    ctx.fillText(`Team: ${member.team_name}`, 200, 140);

    // QR code
    const qrImg = new Image();
    qrImg.src = qrCodes[member.registration_id];
    await new Promise(r => { qrImg.onload = r; });

    ctx.fillStyle = 'white';
    ctx.beginPath();
    ctx.roundRect(100, 158, 200, 200, 12);
    ctx.fill();
    ctx.drawImage(qrImg, 110, 168, 180, 180);

    // Registration ID
    ctx.fillStyle = '#a855f7';
    ctx.font = 'bold 16px Arial';
    ctx.fillText(member.registration_id, 200, 390);

    // College
    ctx.fillStyle = 'rgba(241,240,255,0.5)';
    ctx.font = '13px Arial';
    ctx.fillText(member.college || '', 200, 415);

    // Footer
    ctx.fillStyle = 'rgba(241,240,255,0.3)';
    ctx.font = '11px Arial';
    ctx.fillText('Show this QR at check-in · HackMarch 2.0', 200, 460);
    ctx.fillText('KLE BCA, RAJAJINAGAR · 28th March 2026', 200, 478);

    const link = document.createElement('a');
    link.download = `HackMarch_${member.registration_id}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  if (loading || !team) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-2 border-primary border-t-transparent rounded-full mx-auto mb-4" style={{ animation: 'spin 1s linear infinite' }} />
          <p className="text-muted-foreground">Loading registration details...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12">
      <div className="max-w-2xl w-full" style={{ animation: 'successPop 0.5s ease-out' }}>
        <div className="text-center mb-8">
          <img
            src={kleLogo}
            alt="KLE BCA"
            style={{
              height: '48px',
              width: 'auto',
              objectFit: 'contain',
              marginBottom: '16px',
              filter: 'drop-shadow(0 0 10px rgba(255,255,255,0.1))',
              borderRadius: '6px',
            }}
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
          <div className="text-6xl mb-4">🎉</div>
          <h1 className="text-3xl font-display font-bold text-foreground mb-2">Registration Successful!</h1>
          <p className="text-muted-foreground">Welcome to HackMarch 2.0, {team?.team_name}! 🚀</p>
        </div>

        {/* QR Code Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
          {members.map((m) => (
            <div key={m.id} className="glass-bright rounded-2xl p-5 text-center" style={{ animation: 'fadeSlideIn 0.5s ease-out' }}>
              {/* Member info */}
              <div className="flex items-center gap-3 mb-4 text-left">
                <span className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-sm">
                  {m.is_team_leader ? '👑' : '👤'}
                </span>
                <div>
                  <p className="text-foreground font-semibold text-sm">{m.name}</p>
                  <p className="text-xs text-muted-foreground">{m.is_team_leader ? 'Team Leader' : `Member ${m.team_member_number}`}</p>
                </div>
              </div>

              {/* QR Code */}
              <div className="bg-white rounded-xl p-4 mb-3 inline-block" style={{ boxShadow: '0 0 30px rgba(124,58,237,0.2)' }}>
                {qrCodes[m.registration_id] ? (
                  <img src={qrCodes[m.registration_id]} alt={`QR ${m.registration_id}`} className="w-40 h-40 block" />
                ) : (
                  <div className="w-40 h-40 flex items-center justify-center text-muted-foreground text-sm">
                    Generating...
                  </div>
                )}
              </div>

              {/* Registration ID */}
              <div className="mb-3">
                <span className="font-mono text-primary text-xs bg-primary/10 px-3 py-1.5 rounded-lg">{m.registration_id}</span>
              </div>

              {/* Download */}
              <button
                onClick={() => downloadQR(m)}
                disabled={!qrCodes[m.registration_id]}
                className="w-full px-4 py-2.5 rounded-xl font-semibold text-sm text-primary-foreground gradient-purple-bg btn-glow transition-all disabled:opacity-50"
              >
                ⬇️ Download QR Card
              </button>
            </div>
          ))}
        </div>

        {/* Face Recognition Status */}
        {totalMembers > 0 && (
          <div className={`rounded-xl p-4 mb-6 text-sm ${facesProcessed === totalMembers ? 'bg-success/10 border border-success/30' : 'bg-warning/10 border border-warning/30'}`}>
            <p className={`font-semibold ${facesProcessed === totalMembers ? 'text-success' : 'text-warning'}`}>
              {facesProcessed === totalMembers ? '✅ Face Recognition Ready' : `⚠️ Face Recognition: ${facesProcessed}/${totalMembers} processed`}
            </p>
            <p className="text-muted-foreground text-xs mt-1">
              {facesProcessed === totalMembers
                ? 'All members are set up for instant face check-in at the event.'
                : 'Some photos could not be processed. Admin will handle this before the event.'}
            </p>
          </div>
        )}

        {/* Payment status */}
        <div className="glass rounded-xl p-4 mb-6 text-sm">
          <p className="text-warning font-medium">💳 Payment Status: ⏳ Pending Verification</p>
        </div>

        {/* Important notes */}
        <div className="glass rounded-xl p-4 mb-6 text-sm space-y-2 text-muted-foreground">
          <p className="text-foreground font-medium">⚠️ Important:</p>
          <p>• Download your QR cards — show at check-in</p>
          <p>• Payment verified within 24 hours</p>
          <p>• Carry ID proof on event day</p>
          <p>• Face check-in OR QR code accepted at the event</p>
        </div>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={() => members.forEach(m => downloadQR(m))}
            disabled={Object.keys(qrCodes).length === 0}
            className="flex-1 px-5 py-3 rounded-xl font-semibold border-2 border-primary/50 text-primary hover:bg-primary/10 transition-all text-sm disabled:opacity-50"
          >
            ⬇️ Download All QR Cards
          </button>
          <button onClick={copyIds} className="flex-1 px-5 py-3 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all text-sm">
            {copied ? '✅ Copied!' : '📋 Copy All IDs'}
          </button>
          <button onClick={() => navigate('/')} className="flex-1 px-5 py-3 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-all text-sm">
            🏠 Back to Home
          </button>
        </div>
      </div>
    </div>
  );
};

export default RegisterSuccess;
