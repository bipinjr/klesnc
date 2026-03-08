import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

interface TeamSummary {
  team_name: string; college: string; payment_verified: boolean; payment_screenshot_url: string;
  members: { id: string; name: string; is_team_leader: boolean; team_member_number: number; is_present: boolean; checked_in_at: string; photo_url: string; registration_id: string; college: string }[];
}

const AdminTeams = () => {
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null);

  useEffect(() => {
    const fetch = async () => {
      const { data: teamsData } = await supabase.from('teams').select('*');
      const { data: parts } = await supabase.from('participants').select('*').order('team_member_number');
      if (!teamsData || !parts) return;

      const result: TeamSummary[] = teamsData.map((t: any) => ({
        team_name: t.team_name, college: t.college, payment_verified: t.payment_verified,
        payment_screenshot_url: t.payment_screenshot_url,
        members: parts.filter((p: any) => p.team_name === t.team_name),
      }));
      setTeams(result);
    };
    fetch();
  }, []);

  const togglePayment = async (teamName: string, current: boolean) => {
    await supabase.from('teams').update({ payment_verified: !current }).eq('team_name', teamName);
    setTeams(teams.map(t => t.team_name === teamName ? { ...t, payment_verified: !current } : t));
  };

  const stats = {
    total: teams.length,
    fullyDone: teams.filter(t => t.members.length > 0 && t.members.every(m => m.is_present)).length,
    partial: teams.filter(t => t.members.some(m => m.is_present) && !t.members.every(m => m.is_present)).length,
    absent: teams.filter(t => t.members.every(m => !m.is_present)).length,
    paymentVerified: teams.filter(t => t.payment_verified).length,
    paymentPending: teams.filter(t => !t.payment_verified).length,
  };

  const statCards = [
    { label: 'Total Teams', value: stats.total, color: '#7c3aed' },
    { label: 'Fully Done 🎉', value: stats.fullyDone, color: '#10b981' },
    { label: 'Partial ⚡', value: stats.partial, color: '#f59e0b' },
    { label: 'Absent 😴', value: stats.absent, color: '#6b7280' },
    { label: 'Payment Verified 💳', value: stats.paymentVerified, color: '#3b82f6' },
    { label: 'Payment Pending ⏳', value: stats.paymentPending, color: '#ef4444' },
  ];

  const sectionStyles = ['section-leader', 'section-member2', 'section-member3', 'section-member4'];

  return (
    <div style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
      <h1 className="text-2xl font-display font-bold text-foreground mb-6">Teams View</h1>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
        {statCards.map((s, i) => (
          <div key={i} className="glass rounded-xl p-5 hover-lift" style={{ borderTop: `3px solid ${s.color}` }}>
            <div className="text-sm text-muted-foreground mb-1">{s.label}</div>
            <div className="text-3xl font-bold font-display gradient-text">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="glass rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-muted-foreground border-b border-border">
              <th className="text-left px-5 py-3">Team</th>
              <th className="text-left px-5 py-3">College</th>
              <th className="text-left px-5 py-3">Members</th>
              <th className="text-left px-5 py-3">Progress</th>
              <th className="text-left px-5 py-3">Payment</th>
              <th className="text-left px-5 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {teams.map(t => {
              const checked = t.members.filter(m => m.is_present).length;
              const total = t.members.length;
              const fullyDone = checked === total && total > 0;
              const expanded = expandedTeam === t.team_name;
              const status = fullyDone ? '🟢 Complete 🎉' : checked > 0 ? '🔵 Partial' : '⚫ Absent';

              return (
                <>
                  <tr key={t.team_name} onClick={() => setExpandedTeam(expanded ? null : t.team_name)}
                    className="border-b border-border/50 hover:bg-muted/20 transition-colors cursor-pointer">
                    <td className="px-5 py-3 font-medium text-foreground">{t.team_name}</td>
                    <td className="px-5 py-3 text-muted-foreground">{t.college}</td>
                    <td className="px-5 py-3 text-muted-foreground">👑 + {Math.max(0, total - 1)}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex gap-0.5">{Array.from({ length: 4 }).map((_, i) => (
                          <div key={i} className={`w-4 h-2 rounded-sm ${i < checked ? 'gradient-purple-bg' : 'bg-muted'}`} />
                        ))}</div>
                        <span className="text-xs text-muted-foreground">{checked}/{total}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <span className={`text-xs px-2 py-1 rounded-full ${t.payment_verified ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                        {t.payment_verified ? '✅ Verified' : '⏳ Pending'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-sm">{status}</td>
                  </tr>
                  {expanded && (
                    <tr key={`${t.team_name}-expanded`}>
                      <td colSpan={6} className="px-5 py-4 bg-muted/5" style={{ animation: 'fadeSlideIn 0.3s ease-out' }}>
                        <div className="space-y-2">
                          {t.members.sort((a, b) => a.team_member_number - b.team_member_number).map((m, i) => (
                            <div key={m.id} className={`flex items-center gap-4 p-3 rounded-lg bg-muted/10 ${sectionStyles[Math.min(i, 3)]}`}>
                              <img src={m.photo_url || '/placeholder.svg'} className="w-10 h-10 rounded-full object-cover border border-border" />
                              <div className="flex-1">
                                <div className="text-sm font-medium text-foreground">{m.is_team_leader && '👑 '}{m.name}</div>
                                <div className="text-xs text-muted-foreground">{m.college} · {m.registration_id}</div>
                              </div>
                              <span className={`text-xs px-2 py-1 rounded-full ${m.is_present ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                                {m.is_present ? `✅ ${new Date(m.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}` : '⏳ Pending'}
                              </span>
                            </div>
                          ))}
                          {/* Payment section */}
                          <div className="flex items-center gap-4 p-3 rounded-lg bg-muted/10 section-payment">
                            <span className="text-lg">💳</span>
                            <div className="flex-1">
                              <div className="text-sm font-medium text-foreground">Payment</div>
                              {t.payment_screenshot_url && <a href={t.payment_screenshot_url} target="_blank" className="text-xs text-primary hover:underline">View Screenshot</a>}
                            </div>
                            <button onClick={e => { e.stopPropagation(); togglePayment(t.team_name, t.payment_verified); }}
                              className={`text-xs px-3 py-1.5 rounded-lg transition-all ${t.payment_verified ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                              {t.payment_verified ? '✅ Verified' : '⏳ Mark Verified'}
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminTeams;
