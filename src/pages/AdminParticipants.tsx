import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Search, Download } from 'lucide-react';

interface Participant {
  id: string; name: string; team_name: string; team_id: string; is_team_leader: boolean;
  team_member_number: number; college: string; photo_url: string; registration_id: string;
  checked_in_at: string; is_present: boolean; face_descriptor: any; email: string; phone: string;
}

const AdminParticipants = () => {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'list' | 'team'>('list');
  const [filter, setFilter] = useState<'all' | 'present' | 'absent'>('all');
  const [expandedTeams, setExpandedTeams] = useState<Set<string>>(new Set());

  const fetchParticipants = async () => {
    const { data } = await supabase.from('participants').select('*').order('team_name').order('team_member_number');
    setParticipants((data || []) as Participant[]);
  };

  useEffect(() => { fetchParticipants(); }, []);

  const filtered = participants.filter(p => {
    if (filter === 'present' && !p.is_present) return false;
    if (filter === 'absent' && p.is_present) return false;
    if (search) {
      const s = search.toLowerCase();
      return p.name.toLowerCase().includes(s) || p.team_name.toLowerCase().includes(s) || p.registration_id.toLowerCase().includes(s);
    }
    return true;
  });

  const teamGroups = filtered.reduce<Record<string, Participant[]>>((acc, p) => {
    if (!acc[p.team_name]) acc[p.team_name] = [];
    acc[p.team_name].push(p);
    return acc;
  }, {});

  const markPresent = async (id: string) => {
    await supabase.from('participants').update({ is_present: true, checked_in_at: new Date().toISOString() }).eq('id', id);
    toast.success('Marked present');
    fetchParticipants();
  };

  const deleteParticipant = async (id: string) => {
    await supabase.from('participants').delete().eq('id', id);
    toast.success('Deleted');
    fetchParticipants();
  };

  const markTeamPresent = async (teamName: string) => {
    await supabase.from('participants').update({ is_present: true, checked_in_at: new Date().toISOString() }).eq('team_name', teamName);
    toast.success(`All members of ${teamName} marked present`);
    fetchParticipants();
  };

  const exportCSV = () => {
    const headers = 'Name,Team,Role,College,Reg ID,Status,Check-in Time\n';
    const rows = participants.map(p => `"${p.name}","${p.team_name}","${p.is_team_leader ? 'Leader' : 'Member'}","${p.college}","${p.registration_id}","${p.is_present ? 'Present' : 'Absent'}","${p.checked_in_at || ''}"`).join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'participants.csv'; a.click();
  };

  const sectionStyles = ['section-leader', 'section-member2', 'section-member3', 'section-member4'];

  return (
    <div style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-display font-bold text-foreground">Manage Participants</h1>
        <button onClick={exportCSV} className="flex items-center gap-2 px-4 py-2 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-all text-sm">
          <Download size={16} /> Export CSV
        </button>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, team, reg ID..." className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm" />
        </div>
        <div className="flex gap-1">
          {(['list', 'team'] as const).map(v => (
            <button key={v} onClick={() => setView(v)} className={`px-4 py-2 rounded-xl text-sm transition-all ${view === v ? 'gradient-purple-bg text-primary-foreground' : 'glass text-muted-foreground'}`}>
              {v === 'list' ? 'List View' : 'Group by Team'}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          {(['all', 'present', 'absent'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} className={`px-3 py-2 rounded-xl text-sm capitalize transition-all ${filter === f ? 'gradient-purple-bg text-primary-foreground' : 'glass text-muted-foreground'}`}>
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* List View */}
      {view === 'list' && (
        <div className="glass rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground border-b border-border">
                  <th className="text-left px-4 py-3">#</th>
                  <th className="text-left px-4 py-3">Photo</th>
                  <th className="text-left px-4 py-3">Name</th>
                  <th className="text-left px-4 py-3">Team</th>
                  <th className="text-left px-4 py-3">Role</th>
                  <th className="text-left px-4 py-3">College</th>
                  <th className="text-left px-4 py-3">Reg ID</th>
                  <th className="text-left px-4 py-3">Face</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-left px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p, i) => (
                  <tr key={p.id} className="border-b border-border/50 hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-3 text-muted-foreground">{i + 1}</td>
                    <td className="px-4 py-3"><img src={p.photo_url || '/placeholder.svg'} className="w-8 h-8 rounded-full object-cover border border-border" /></td>
                    <td className="px-4 py-3 font-medium text-foreground">{p.name}</td>
                    <td className="px-4 py-3 text-muted-foreground">{p.team_name}</td>
                    <td className="px-4 py-3">{p.is_team_leader ? <span className="text-xs bg-primary/20 text-primary px-2 py-0.5 rounded-full">👑</span> : '👤'}</td>
                    <td className="px-4 py-3 text-muted-foreground">{p.college}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{p.registration_id}</td>
                    <td className="px-4 py-3">{p.face_descriptor ? '✅' : '⚠️'}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-1 rounded-full ${p.is_present ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                        {p.is_present ? '✅ Present' : '⏳ Pending'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        {!p.is_present && <button onClick={() => markPresent(p.id)} className="text-xs text-success hover:underline">✓</button>}
                        <button onClick={() => deleteParticipant(p.id)} className="text-xs text-destructive hover:underline">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Team View */}
      {view === 'team' && Object.entries(teamGroups).map(([teamName, members]) => {
        const expanded = expandedTeams.has(teamName);
        const checkedIn = members.filter(m => m.is_present).length;
        return (
          <div key={teamName} className="glass rounded-xl mb-4 overflow-hidden">
            <button
              onClick={() => { const n = new Set(expandedTeams); expanded ? n.delete(teamName) : n.add(teamName); setExpandedTeams(n); }}
              className="w-full flex items-center justify-between p-5 hover:bg-muted/10 transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="text-muted-foreground">{expanded ? '▼' : '▶'}</span>
                <span className="font-display font-bold text-foreground uppercase">{teamName}</span>
                <span className="text-sm text-muted-foreground">[{checkedIn}/{members.length}]</span>
                <div className="flex gap-0.5">
                  {members.map((m, i) => (
                    <div key={i} className={`w-3 h-3 rounded-sm ${m.is_present ? 'gradient-purple-bg' : 'bg-muted'}`} />
                  ))}
                </div>
                {checkedIn === members.length && <span className="text-sm">🎉</span>}
              </div>
              <div className="flex gap-2">
                <button onClick={e => { e.stopPropagation(); markTeamPresent(teamName); }} className="text-xs px-3 py-1 rounded-lg bg-success/20 text-success hover:bg-success/30 transition-colors">Mark All Present</button>
              </div>
            </button>
            {expanded && (
              <div className="px-5 pb-5 space-y-2" style={{ animation: 'fadeSlideIn 0.3s ease-out' }}>
                {members.sort((a, b) => a.team_member_number - b.team_member_number).map((m, i) => (
                  <div key={m.id} className={`flex items-center gap-4 p-3 rounded-lg bg-muted/10 ${sectionStyles[Math.min(i, 3)]}`}>
                    <img src={m.photo_url || '/placeholder.svg'} className="w-10 h-10 rounded-full object-cover border border-border" />
                    <div className="flex-1">
                      <div className="text-sm font-medium text-foreground">{m.is_team_leader && '👑 '}{m.name}</div>
                      <div className="text-xs text-muted-foreground">{m.college} · {m.registration_id}</div>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full ${m.is_present ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                      {m.is_present ? `✅ ${new Date(m.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '⏳ Pending'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default AdminParticipants;
