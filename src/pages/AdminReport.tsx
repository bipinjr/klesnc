import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

const AdminReport = () => {
  const [participants, setParticipants] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);

  useEffect(() => {
    const fetch = async () => {
      const { data: p } = await supabase.from('participants').select('*').order('checked_in_at');
      const { data: t } = await supabase.from('teams').select('*');
      setParticipants(p || []);
      setTeams(t || []);
    };
    fetch();
  }, []);

  const total = participants.length;
  const present = participants.filter(p => p.is_present).length;
  const absent = total - present;
  const rate = total ? Math.round((present / total) * 100) : 0;

  // Teams summary
  const teamMap = new Map<string, { total: number; done: number }>();
  participants.forEach(p => {
    if (!teamMap.has(p.team_name)) teamMap.set(p.team_name, { total: 0, done: 0 });
    const t = teamMap.get(p.team_name)!;
    t.total++;
    if (p.is_present) t.done++;
  });
  const teamsDone = [...teamMap.values()].filter(v => v.done === v.total).length;

  // Hourly chart data
  const hourlyMap = new Map<number, number>();
  participants.filter(p => p.is_present && p.checked_in_at).forEach(p => {
    const h = new Date(p.checked_in_at).getHours();
    hourlyMap.set(h, (hourlyMap.get(h) || 0) + 1);
  });
  const chartData = Array.from(hourlyMap.entries()).sort((a, b) => a[0] - b[0]).map(([h, c]) => ({ hour: `${h}:00`, count: c }));

  const exportCSV = () => {
    const headers = 'Name,Team,Role,College,Reg ID,Status,Check-in Time\n';
    const rows = participants.map(p => `"${p.name}","${p.team_name}","${p.is_team_leader ? 'Leader' : 'Member'}","${p.college}","${p.registration_id}","${p.is_present ? 'Present' : 'Absent'}","${p.checked_in_at || ''}"`).join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'attendance_report.csv'; a.click();
  };

  return (
    <div style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-display font-bold text-foreground">Attendance Report — HackMarch 2.0</h1>
        <div className="flex gap-2">
          <button onClick={exportCSV} className="px-4 py-2 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-all text-sm">Export CSV</button>
          <button onClick={() => window.print()} className="px-4 py-2 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-all text-sm">🖨 Print</button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        {[
          { label: 'Total', value: total, color: '#7c3aed' },
          { label: 'Present', value: present, color: '#10b981' },
          { label: 'Absent', value: absent, color: '#ef4444' },
          { label: 'Rate', value: `${rate}%`, color: '#3b82f6' },
          { label: 'Teams', value: `${teamsDone}/${teams.length}`, color: '#f59e0b' },
        ].map((s, i) => (
          <div key={i} className="glass rounded-xl p-5 hover-lift" style={{ borderTop: `3px solid ${s.color}` }}>
            <div className="text-sm text-muted-foreground mb-1">{s.label}</div>
            <div className="text-2xl font-bold font-display gradient-text">{s.value}</div>
          </div>
        ))}
      </div>

      {/* Chart */}
      {chartData.length > 0 && (
        <div className="glass rounded-xl p-5 mb-8">
          <h2 className="text-lg font-display font-semibold text-foreground mb-4">Check-ins Per Hour</h2>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={chartData}>
              <XAxis dataKey="hour" stroke="rgba(241,240,255,0.3)" fontSize={12} />
              <YAxis stroke="rgba(241,240,255,0.3)" fontSize={12} />
              <Tooltip contentStyle={{ background: '#121220', border: '1px solid rgba(124,58,237,0.3)', borderRadius: '8px', color: '#f1f0ff' }} />
              <Bar dataKey="count" fill="#7c3aed" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Team Summary */}
      <div className="glass rounded-xl overflow-hidden mb-8">
        <div className="p-5 border-b border-border"><h2 className="text-lg font-display font-semibold text-foreground">Team Summary</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-muted-foreground border-b border-border">
              <th className="text-left px-5 py-3">Team</th><th className="text-left px-5 py-3">Checked</th>
              <th className="text-left px-5 py-3">Total</th><th className="text-left px-5 py-3">%</th>
              <th className="text-left px-5 py-3">Payment</th>
            </tr></thead>
            <tbody>
              {[...teamMap.entries()].map(([name, val]) => {
                const team = teams.find((t: any) => t.team_name === name);
                return (
                  <tr key={name} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                    <td className="px-5 py-3 font-medium text-foreground">{name}</td>
                    <td className="px-5 py-3 text-muted-foreground">{val.done}</td>
                    <td className="px-5 py-3 text-muted-foreground">{val.total}</td>
                    <td className="px-5 py-3 text-muted-foreground">{val.total ? Math.round((val.done / val.total) * 100) : 0}%</td>
                    <td className="px-5 py-3">
                      <span className={`text-xs px-2 py-1 rounded-full ${team?.payment_verified ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                        {team?.payment_verified ? '✅' : '⏳'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Full participant table */}
      <div className="glass rounded-xl overflow-hidden">
        <div className="p-5 border-b border-border"><h2 className="text-lg font-display font-semibold text-foreground">All Participants</h2></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-muted-foreground border-b border-border">
              <th className="text-left px-4 py-3">#</th><th className="text-left px-4 py-3">Name</th>
              <th className="text-left px-4 py-3">Team</th><th className="text-left px-4 py-3">Role</th>
              <th className="text-left px-4 py-3">College</th><th className="text-left px-4 py-3">Reg ID</th>
              <th className="text-left px-4 py-3">Status</th><th className="text-left px-4 py-3">Time</th>
            </tr></thead>
            <tbody>
              {participants.map((p, i) => (
                <tr key={p.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                  <td className="px-4 py-2 text-muted-foreground">{i + 1}</td>
                  <td className="px-4 py-2 font-medium text-foreground">{p.name}</td>
                  <td className="px-4 py-2 text-muted-foreground">{p.team_name}</td>
                  <td className="px-4 py-2">{p.is_team_leader ? '👑' : '👤'}</td>
                  <td className="px-4 py-2 text-muted-foreground">{p.college}</td>
                  <td className="px-4 py-2 font-mono text-xs text-muted-foreground">{p.registration_id}</td>
                  <td className="px-4 py-2">
                    <span className={`text-xs px-2 py-1 rounded-full ${p.is_present ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                      {p.is_present ? '✅' : '⏳'}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-xs text-muted-foreground">{p.checked_in_at ? new Date(p.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdminReport;
