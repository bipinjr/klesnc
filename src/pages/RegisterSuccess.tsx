import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import confetti from 'canvas-confetti';

const RegisterSuccess = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const teamId = searchParams.get('team');
  const suffix = searchParams.get('suffix');
  const facesProcessed = parseInt(searchParams.get('facesProcessed') || '0');
  const totalMembers = parseInt(searchParams.get('totalMembers') || '0');

  const [team, setTeam] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    confetti({ particleCount: 150, spread: 80, origin: { y: 0.6 } });
    if (teamId) {
      supabase.from('teams').select('*').eq('id', teamId).single().then(({ data }) => setTeam(data));
      supabase.from('participants').select('*').eq('team_id', teamId).order('team_member_number').then(({ data }) => setMembers(data || []));
    }
  }, [teamId]);

  const copyIds = () => {
    const text = members.map(m => `${m.is_team_leader ? '👑' : '👤'} ${m.name} → ${m.registration_id}`).join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12">
      <div className="max-w-lg w-full" style={{ animation: 'successPop 0.5s ease-out' }}>
        <div className="text-center mb-8">
          <div className="text-6xl mb-4">🎉</div>
          <h1 className="text-3xl font-display font-bold text-foreground mb-2">Registration Successful!</h1>
          <p className="text-muted-foreground">Welcome to HackMarch 2.0, {team?.team_name}! 🚀</p>
        </div>

        {/* Registration IDs */}
        <div className="glass-bright rounded-2xl p-6 mb-6">
          <h3 className="text-sm font-semibold text-foreground mb-4">Your Registration IDs — Save These!</h3>
          <div className="space-y-3">
            {members.map(m => (
              <div key={m.id} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span>{m.is_team_leader ? '👑' : '👤'}</span>
                  <span className="text-foreground">{m.name}</span>
                  {m.is_team_leader && <span className="text-xs text-primary">(Leader)</span>}
                </div>
                <span className="font-mono text-primary text-xs bg-primary/10 px-2 py-1 rounded">{m.registration_id}</span>
              </div>
            ))}
          </div>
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
          <p>• Screenshot your Registration IDs</p>
          <p>• Payment verified within 24 hours</p>
          <p>• Carry ID proof on event day</p>
          <p>• Face check-in will use your uploaded photo</p>
        </div>

        {/* Actions */}
        <div className="flex gap-3">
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
