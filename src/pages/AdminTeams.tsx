import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import html2canvas from 'html2canvas';
import { toast } from 'sonner';
import { resolvePhotoUrls } from '@/lib/storage';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

interface TeamSummary {
  team_name: string; college: string; payment_verified: boolean; payment_screenshot_url: string;
  members: { id: string; name: string; is_team_leader: boolean; team_member_number: number; is_present: boolean; checked_in_at: string; photo_url: string; registration_id: string; college: string }[];
}

const BATTLE_MOTTOS = [
  "We code at dawn.", "Sleep is for the shipped.", "404: Sleep not found.",
  "Ctrl + Alt + Defeat the competition.", "Commit. Push. Dominate.",
  "Our bugs are features in disguise.", "We don't stop when we're tired. We stop when we win.",
  "Stack overflow? We are the overflow.", "Born to debug. Forced to attend lectures.",
  "The coffee is strong and so are we.", "We came, we saw, we deployed.",
  "May the merge conflicts be ever in your favour.", "Ship it. Break it. Fix it. Repeat.",
  "undefined is not a problem. It's an opportunity.", "Fuelled by caffeine and chaos.",
  "Our uptime is better than our sleep time.", "We write code like Shakespeare — in one draft.",
  "NullPointerException? Never heard of her.", "sudo make us win.",
  "git commit -m 'First place'",
];

const TEAM_COLORS = [
  { from: '#7c3aed', to: '#a855f7', accent: '#c4b5fd' },
  { from: '#1d4ed8', to: '#3b82f6', accent: '#93c5fd' },
  { from: '#065f46', to: '#10b981', accent: '#6ee7b7' },
  { from: '#92400e', to: '#f59e0b', accent: '#fde68a' },
  { from: '#9d174d', to: '#ec4899', accent: '#fbcfe8' },
  { from: '#1e3a5f', to: '#0ea5e9', accent: '#7dd3fc' },
  { from: '#4c1d95', to: '#8b5cf6', accent: '#ddd6fe' },
  { from: '#134e4a', to: '#14b8a6', accent: '#99f6e4' },
];

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash);
}

function getTeamMotto(teamName: string) { return BATTLE_MOTTOS[hashString(teamName) % BATTLE_MOTTOS.length]; }
function getTeamColor(teamName: string) { return TEAM_COLORS[hashString(teamName) % TEAM_COLORS.length]; }

const AdminTeams = () => {
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null);
  const [activeBattleCard, setActiveBattleCard] = useState<TeamSummary | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const deleteTeam = async (teamName: string) => {
    setDeleting(true);
    try {
      await supabase.from('participants').delete().eq('team_name', teamName);
      await supabase.from('teams').delete().eq('team_name', teamName);
      setTeams(prev => prev.filter(t => t.team_name !== teamName));
      toast.success(`Team "${teamName}" deleted`);
    } catch {
      toast.error('Failed to delete team');
    }
    setDeleting(false);
    setDeleteTarget(null);
  };

  useEffect(() => {
    const fetch = async () => {
      const { data: teamsData } = await supabase.from('teams').select('*');
      const { data: parts } = await supabase.from('participants').select('*').order('team_member_number');
      if (!teamsData || !parts) return;

      // Resolve photo URLs (bucket is private)
      const resolvedParts = await resolvePhotoUrls(parts);

      const result: TeamSummary[] = teamsData.map((t: any) => ({
        team_name: t.team_name, college: t.college, payment_verified: t.payment_verified,
        payment_screenshot_url: t.payment_screenshot_url,
        members: resolvedParts.filter((p: any) => p.team_name === t.team_name),
      }));
      setTeams(result);
    };
    fetch();
  }, []);

  const togglePayment = async (teamName: string, current: boolean) => {
    const show = (verified: boolean) =>
      setTeams(all => all.map(t => (t.team_name === teamName ? { ...t, payment_verified: verified } : t)));
    show(!current); // instant; put back if the save fails
    const { data, error } = await supabase.from('teams').update({ payment_verified: !current }).eq('team_name', teamName).select('id');
    if (error || !data?.length) {
      show(current);
      toast.error(`Couldn't save that: ${error?.message ?? 'nothing was changed'}`);
    }
  };

  const downloadBattleCard = async (teamName: string) => {
    const element = document.getElementById(`battle-card-${teamName.replace(/\s+/g, '-')}`);
    if (!element) return;
    setDownloading(teamName);
    try {
      const canvas = await html2canvas(element, {
        scale: 2, backgroundColor: null, useCORS: true, allowTaint: false, logging: false,
      });
      const link = document.createElement('a');
      link.download = `HackMarch_${teamName.replace(/\s+/g, '_')}_BattleCard.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch {
      toast.error('Could not generate card — try again');
    }
    setDownloading(null);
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
              <th className="text-left px-5 py-3">Card</th>
              <th className="text-left px-5 py-3">Actions</th>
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
                    <td className="px-5 py-3">
                      <button
                        onClick={(e) => { e.stopPropagation(); setActiveBattleCard(t); }}
                        style={{
                          background: 'rgba(124,58,237,0.12)', border: '1px solid rgba(124,58,237,0.3)',
                          color: '#a855f7', borderRadius: '8px', padding: '6px 14px', fontSize: '0.82rem',
                          fontWeight: '600', cursor: 'pointer', transition: 'all 0.2s ease',
                        }}
                      >
                        ⚔️ Battle Card
                      </button>
                    </td>
                    <td className="px-5 py-3">
                      <button
                        onClick={(e) => { e.stopPropagation(); setDeleteTarget(t.team_name); }}
                        style={{
                          background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)',
                          color: '#ef4444', borderRadius: '8px', padding: '6px 14px', fontSize: '0.82rem',
                          fontWeight: '600', cursor: 'pointer', transition: 'all 0.2s ease',
                        }}
                      >
                        🗑️ Delete
                      </button>
                    </td>
                  </tr>
                  {expanded && (
                    <tr key={`${t.team_name}-expanded`}>
                      <td colSpan={7} className="px-5 py-4 bg-muted/5" style={{ animation: 'fadeSlideIn 0.3s ease-out' }}>
                        <div className="space-y-2">
                          {t.members.sort((a, b) => a.team_member_number - b.team_member_number).map((m, i) => (
                            <div key={m.id} className={`flex items-center gap-4 p-3 rounded-lg bg-muted/10 ${sectionStyles[Math.min(i, 3)]}`}>
                              <img loading="lazy" src={m.photo_url || '/placeholder.svg'} className="w-10 h-10 rounded-full object-cover border border-border" />
                              <div className="flex-1">
                                <div className="text-sm font-medium text-foreground">{m.is_team_leader && '👑 '}{m.name}</div>
                                <div className="text-xs text-muted-foreground">{m.college} · {m.registration_id}</div>
                              </div>
                              <span className={`text-xs px-2 py-1 rounded-full ${m.is_present ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                                {m.is_present ? `✅ ${new Date(m.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}` : '⏳ Pending'}
                              </span>
                            </div>
                          ))}
                          <div className="flex items-center gap-4 p-3 rounded-lg bg-muted/10 section-payment">
                            <span className="text-lg">💳</span>
                            <div className="flex-1">
                              <div className="text-sm font-medium text-foreground">Payment</div>
                              {t.payment_screenshot_url && (
                                <button
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    const { data } = await supabase.storage.from('payment-screenshots').createSignedUrl(t.payment_screenshot_url, 3600);
                                    if (data?.signedUrl) window.open(data.signedUrl, '_blank');
                                  }}
                                  className="text-xs text-primary hover:underline"
                                >
                                  View Screenshot
                                </button>
                              )}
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

      {/* Battle Card Modal */}
      {activeBattleCard && (
        <div className="fixed inset-0 flex items-center justify-center" style={{ zIndex: 50, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)' }}>
          <div className="glass-bright rounded-2xl p-6 max-w-lg w-full mx-4" style={{ animation: 'fadeSlideIn 0.3s ease-out' }}>
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-display font-bold text-foreground">⚔️ Battle Card — {activeBattleCard.team_name}</h3>
              <button onClick={() => setActiveBattleCard(null)} style={{ background: 'transparent', border: 'none', color: 'rgba(241,240,255,0.4)', fontSize: '1.3rem', cursor: 'pointer' }}>✕</button>
            </div>

            <BattleCardPreview team={activeBattleCard} />

            <div className="flex gap-3 mt-5">
              <button
                onClick={() => downloadBattleCard(activeBattleCard.team_name)}
                className="flex-1"
                style={{
                  background: 'linear-gradient(135deg, #7c3aed, #a855f7)', color: 'white', border: 'none',
                  borderRadius: '12px', padding: '13px', fontSize: '0.9rem', fontWeight: '600',
                  cursor: 'pointer', boxShadow: '0 4px 20px rgba(124,58,237,0.4)',
                }}
              >
                {downloading === activeBattleCard.team_name ? '⏳ Generating...' : '⬇️ Download PNG'}
              </button>
              <button
                onClick={() => setActiveBattleCard(null)}
                style={{
                  background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
                  color: 'rgba(241,240,255,0.5)', borderRadius: '12px', padding: '13px 20px',
                  fontSize: '0.9rem', cursor: 'pointer',
                }}
              >
                Close
              </button>
            </div>

            <div className="text-center mt-3">
              <span className="text-xs text-muted-foreground">Share on Instagram, WhatsApp, or LinkedIn</span>
            </div>
          </div>
        </div>
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Team "{deleteTarget}"?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the team and all its members. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={() => deleteTarget && deleteTeam(deleteTarget)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

function BattleCardPreview({ team }: { team: TeamSummary }) {
  const motto = getTeamMotto(team.team_name);
  const color = getTeamColor(team.team_name);

  return (
    <div
      id={`battle-card-${team.team_name.replace(/\s+/g, '-')}`}
      className="relative rounded-2xl overflow-hidden p-6"
      style={{
        background: `linear-gradient(135deg, ${color.from}, ${color.to})`,
        minHeight: 280,
      }}
    >
      {/* Background pattern */}
      <div className="absolute inset-0" style={{
        opacity: 0.06,
        backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }} />
      <div className="absolute top-0 right-0 w-40 h-40 rounded-full" style={{
        background: `radial-gradient(circle, ${color.accent}33, transparent)`,
      }} />
      <div className="absolute bottom-0 left-0 w-32 h-32 rounded-full" style={{
        background: `radial-gradient(circle, ${color.accent}22, transparent)`,
      }} />

      {/* Top row — event branding */}
      <div className="relative flex items-start justify-between mb-5">
        <div>
          <div className="text-[0.6rem] font-bold tracking-[0.2em] mb-1" style={{ color: `${color.accent}cc` }}>
            HACKMARCH 2.0 • KLE COLLEGE
          </div>
          <div className="text-2xl font-display font-bold text-white">{team.team_name}</div>
          <div className="text-sm text-white/60">{team.college}</div>
        </div>
        <div className="px-3 py-1.5 rounded-lg" style={{ background: 'rgba(255,255,255,0.15)', backdropFilter: 'blur(4px)' }}>
          <div className="text-[0.6rem] font-bold tracking-wider text-white/80">OPEN INNOVATION</div>
        </div>
      </div>

      {/* Members row */}
      <div className="relative flex gap-3 mb-5 flex-wrap">
        {team.members.map(m => (
          <div key={m.id} className="flex flex-col items-center gap-1">
            <img
              src={m.photo_url || '/placeholder.svg'}
              alt={m.name}
              className="w-12 h-12 rounded-full object-cover"
              style={{ border: '2px solid rgba(255,255,255,0.4)' }}
              onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder.svg'; }}
            />
            <span className="text-[0.65rem] text-white/80 font-medium">
              {m.is_team_leader ? '👑 ' : ''}{m.name.split(' ')[0]}
            </span>
          </div>
        ))}
      </div>

      {/* Battle motto */}
      <div className="relative rounded-xl p-4" style={{ background: 'rgba(0,0,0,0.25)', backdropFilter: 'blur(4px)' }}>
        <div className="text-[0.55rem] font-bold tracking-[0.15em] mb-1" style={{ color: color.accent }}>BATTLE MOTTO</div>
        <div className="text-sm font-medium text-white italic">"{motto}"</div>
      </div>

      {/* Bottom watermark */}
      <div className="relative text-right mt-3">
        <span className="text-[0.55rem] text-white/30 font-mono tracking-wider">07 MAR 2026</span>
      </div>
    </div>
  );
}

export default AdminTeams;
