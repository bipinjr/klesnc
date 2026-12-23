import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Search } from 'lucide-react';

const RegisterTrack = () => {
  const [query, setQuery] = useState('');
  const [team, setTeam] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setSearched(true);
    setFailed(false);

    // Try by registration ID first
    const { data: byReg, error: regError } = await supabase.rpc('get_public_participants' as any, {
      p_registration_id: query.trim().toUpperCase(),
    });

    // The records could not be reached: say so instead of "no registration found"
    if (regError) {
      setTeam(null);
      setMembers([]);
      setFailed(true);
      setLoading(false);
      return;
    }

    if (byReg && (byReg as any[]).length > 0) {
      const teamName = (byReg as any[])[0].team_name;
      const { data: teamRows } = await supabase.rpc('get_public_team_info' as any, { p_team_name: teamName });
      const teamData = (teamRows as any[])?.[0] || null;
      const { data: allMembers } = await supabase.rpc('get_public_participants' as any, {
        p_team_name: teamName,
      });
      setTeam(teamData);
      setMembers((allMembers as any[]) || []);
      setLoading(false);
      return;
    }

    // Try by team name
    const { data: teamRows } = await supabase.rpc('get_public_team_info' as any, { p_team_name: query.trim() });
    const teamData = (teamRows as any[])?.[0] || null;
    if (teamData) {
      const { data: allMembers } = await supabase.rpc('get_public_participants' as any, {
        p_team_name: teamData.team_name,
      });
      setTeam(teamData);
      setMembers((allMembers as any[]) || []);
    } else {
      setTeam(null);
      setMembers([]);
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-12">
      <div className="max-w-lg w-full" style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
        <div className="text-center mb-8">
          <h1 className="text-3xl font-display font-bold text-foreground mb-2">🔍 Track Your Registration</h1>
          <p className="text-muted-foreground text-sm">Enter your Registration ID or Team Name</p>
        </div>

        <div className="glass-bright rounded-2xl p-6 mb-6">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                placeholder='e.g. HM2025-847-1 or "Build Crew"'
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm"
              />
            </div>
            <button onClick={handleSearch} disabled={loading} className="px-5 py-3 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all text-sm disabled:opacity-50">
              {loading ? '...' : '🔍'}
            </button>
          </div>
        </div>

        {searched && !loading && team && (
          <div className="glass-bright rounded-2xl p-6" style={{ animation: 'fadeSlideIn 0.3s ease-out' }}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display font-bold text-foreground">{team.team_name}</h3>
                <p className="text-xs text-muted-foreground">{team.college}</p>
              </div>
              <span className={`text-xs px-2 py-1 rounded-full ${team.payment_verified ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                💳 {team.payment_verified ? '✅ Verified' : '⏳ Pending'}
              </span>
            </div>

            <div className="space-y-3 mb-4">
              {members.map((m: any) => (
                <div key={m.id} className="flex items-center justify-between text-sm bg-muted/10 rounded-lg p-3">
                  <div className="flex items-center gap-2">
                    <span>{m.is_team_leader ? '👑' : '👤'}</span>
                    <div>
                      <span className="text-foreground font-medium">{m.name}</span>
                      <span className="text-xs text-muted-foreground ml-2 font-mono">{m.registration_id}</span>
                    </div>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full ${m.is_present ? 'bg-success/20 text-success' : 'bg-muted text-muted-foreground'}`}>
                    {m.is_present ? '✅ Checked In' : '⏳ Pending'}
                  </span>
                </div>
              ))}
            </div>

            <div className="text-xs text-muted-foreground">
              📅 Registered: {team.registered_at ? new Date(team.registered_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A'}
            </div>
          </div>
        )}

        {searched && !loading && !team && (
          <div className="glass rounded-xl p-6 text-center text-muted-foreground text-sm">
            {failed
              ? "We couldn't reach the registration records just now. Please try again later."
              : 'No registration found. Check your Registration ID or Team Name.'}
          </div>
        )}

        <div className="text-center mt-6">
          <a href="/register" className="text-sm text-muted-foreground hover:text-primary transition-colors">← Back to Registration</a>
        </div>
      </div>
    </div>
  );
};

export default RegisterTrack;
