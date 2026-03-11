import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { resolvePhotoUrls } from '@/lib/storage';

interface Participant {
  id: string; name: string; team_name: string; is_team_leader: boolean; college: string;
  photo_url: string; registration_id: string; checked_in_at: string; is_present: boolean;
}

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({ total: 0, checkedIn: 0, pending: 0, rate: 0, totalTeams: 0, teamsFullyDone: 0, teamsPartial: 0, paymentVerified: 0 });
  const [recentCheckins, setRecentCheckins] = useState<Participant[]>([]);

  useEffect(() => {
    const fetch = async () => {
      const { data: participants } = await supabase.from('participants').select('*').order('checked_in_at', { ascending: false });
      const { data: teams } = await supabase.from('teams').select('*');
      if (!participants || !teams) return;

      const checkedIn = participants.filter(p => p.is_present).length;
      const total = participants.length;

      // Calculate teams fully done
      const teamMap = new Map<string, { total: number; done: number }>();
      participants.forEach((p: any) => {
        if (!teamMap.has(p.team_name)) teamMap.set(p.team_name, { total: 0, done: 0 });
        const t = teamMap.get(p.team_name)!;
        t.total++;
        if (p.is_present) t.done++;
      });
      let fullyDone = 0, partial = 0;
      teamMap.forEach(v => { if (v.done === v.total) fullyDone++; else if (v.done > 0) partial++; });

      setStats({
        total, checkedIn, pending: total - checkedIn,
        rate: total ? Math.round((checkedIn / total) * 100) : 0,
        totalTeams: teams.length, teamsFullyDone: fullyDone, teamsPartial: partial,
        paymentVerified: teams.filter((t: any) => t.payment_verified).length,
      });
      const recentPresent = participants.filter((p: any) => p.is_present).slice(0, 10);
      const resolvedRecent = await resolvePhotoUrls(recentPresent);
      setRecentCheckins(resolvedRecent as Participant[]);
    };
    fetch();
  }, []);

  const statCards = [
    { label: 'Total Registered', value: stats.total, color: '#7c3aed' },
    { label: 'Checked In', value: stats.checkedIn, color: '#10b981' },
    { label: 'Pending', value: stats.pending, color: '#f59e0b' },
    { label: 'Check-In Rate', value: `${stats.rate}%`, color: '#3b82f6' },
    { label: 'Total Teams', value: stats.totalTeams, color: '#7c3aed' },
    { label: 'Teams Fully Done 🎉', value: stats.teamsFullyDone, color: '#10b981' },
    { label: 'Teams Partial ⚡', value: stats.teamsPartial, color: '#f59e0b' },
    { label: 'Payment Verified 💳', value: stats.paymentVerified, color: '#3b82f6' },
  ];

  const timeAgo = (d: string) => {
    if (!d) return '-';
    const diff = Date.now() - new Date(d).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins} min ago`;
    return `${Math.floor(mins / 60)}h ago`;
  };

  return (
    <div style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
      <h1 className="text-2xl font-display font-bold text-foreground mb-6">Dashboard Overview</h1>

      {/* Kiosk Launch Card */}
      <div className="glass rounded-2xl p-6 mb-7 flex items-center justify-between" style={{ borderColor: 'rgba(124,58,237,0.4)', background: 'linear-gradient(135deg, rgba(124,58,237,0.15), rgba(168,85,247,0.08))', boxShadow: '0 0 40px rgba(124,58,237,0.1)' }}>
        <div>
          <h3 className="text-foreground text-lg font-display font-bold mb-1">📷 Face Check-In Kiosk</h3>
          <p className="text-sm text-muted-foreground">Launch the full-screen face authentication attendance kiosk</p>
        </div>
        <button
          onClick={() => navigate('/admin/checkin')}
          className="px-7 py-3.5 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all duration-200 whitespace-nowrap"
        >
          🚀 Launch Kiosk
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {statCards.map((s, i) => (
          <div key={i} className="glass rounded-xl p-5 hover-lift" style={{ borderTop: `3px solid ${s.color}` }}>
            <div className="text-sm text-muted-foreground mb-1">{s.label}</div>
            <div className="text-3xl font-bold font-display gradient-text">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Progress bar */}
      <div className="glass rounded-xl p-5 mb-8">
        <div className="flex justify-between mb-2">
          <span className="text-sm font-medium text-foreground">Overall Check-in Progress</span>
          <span className="text-sm text-muted-foreground">{stats.checkedIn} of {stats.total}</span>
        </div>
        <div className="h-3 rounded-full bg-muted overflow-hidden">
          <div className="h-full rounded-full gradient-purple-bg transition-all duration-1000" style={{ width: `${stats.rate}%` }} />
        </div>
        <div className="text-right text-sm text-primary font-semibold mt-1">{stats.rate}%</div>
      </div>

      {/* Recent check-ins */}
      <div className="glass rounded-xl overflow-hidden">
        <div className="p-5 border-b border-border">
          <h2 className="text-lg font-display font-semibold text-foreground">Recent Check-ins</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground border-b border-border">
                <th className="text-left px-5 py-3">#</th>
                <th className="text-left px-5 py-3">Photo</th>
                <th className="text-left px-5 py-3">Name</th>
                <th className="text-left px-5 py-3">Team</th>
                <th className="text-left px-5 py-3">Role</th>
                <th className="text-left px-5 py-3">College</th>
                <th className="text-left px-5 py-3">Time</th>
                <th className="text-left px-5 py-3">Reg ID</th>
              </tr>
            </thead>
            <tbody>
              {recentCheckins.map((p, i) => (
                <tr key={p.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors" style={{ animation: `fadeSlideIn ${0.3 + i * 0.05}s ease-out` }}>
                  <td className="px-5 py-3 text-muted-foreground">{i + 1}</td>
                  <td className="px-5 py-3">
                    <img src={p.photo_url || '/placeholder.svg'} alt={p.name} className="w-8 h-8 rounded-full object-cover border border-border" />
                  </td>
                  <td className="px-5 py-3 font-medium text-foreground">{p.name}</td>
                  <td className="px-5 py-3 text-muted-foreground">{p.team_name}</td>
                  <td className="px-5 py-3">{p.is_team_leader ? <span className="text-xs bg-primary/20 text-primary px-2 py-0.5 rounded-full">👑 Leader</span> : <span className="text-xs text-muted-foreground">👤 Member</span>}</td>
                  <td className="px-5 py-3 text-muted-foreground">{p.college}</td>
                  <td className="px-5 py-3 text-muted-foreground" title={p.checked_in_at}>{timeAgo(p.checked_in_at)}</td>
                  <td className="px-5 py-3 text-muted-foreground font-mono text-xs">{p.registration_id}</td>
                </tr>
              ))}
              {recentCheckins.length === 0 && (
                <tr><td colSpan={8} className="px-5 py-10 text-center text-muted-foreground">No check-ins yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
