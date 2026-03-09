import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { resolvePhotoUrls } from '@/lib/storage';

interface ArrivalParticipant {
  id: string;
  name: string;
  photo_url: string | null;
  team_name: string;
  college: string | null;
  is_team_leader: boolean;
  team_member_number: number;
  checked_in_at: string;
  registration_id: string;
  teamTotal?: number;
  teamCheckedIn?: number;
}

const Arrivals = () => {
  const [recentArrivals, setRecentArrivals] = useState<ArrivalParticipant[]>([]);
  const [totalCheckedIn, setTotalCheckedIn] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [teamsFullyDone, setTeamsFullyDone] = useState(0);
  const [currentTime, setCurrentTime] = useState('');

  async function enrichWithTeamData(arrivals: any[]): Promise<ArrivalParticipant[]> {
    if (!arrivals || arrivals.length === 0) return [];
    const teamNames = [...new Set(arrivals.map(p => p.team_name))];
    const { data: allMembers } = await supabase
      .from('public_participants')
      .select('team_name, is_present')
      .in('team_name', teamNames);
    const teamStats: Record<string, { total: number; checkedIn: number }> = {};
    allMembers?.forEach((m: any) => {
      if (!teamStats[m.team_name]) teamStats[m.team_name] = { total: 0, checkedIn: 0 };
      teamStats[m.team_name].total++;
      if (m.is_present) teamStats[m.team_name].checkedIn++;
    });
    return arrivals.map(p => ({
      ...p,
      teamTotal: teamStats[p.team_name]?.total || 1,
      teamCheckedIn: teamStats[p.team_name]?.checkedIn || 0,
    }));
  }

  async function fetchStats() {
    const [{ count: total }, { count: present }, { data: teams }] = await Promise.all([
      supabase.from('public_participants').select('*', { count: 'exact', head: true }),
      supabase.from('public_participants').select('*', { count: 'exact', head: true }).eq('is_present', true),
      supabase.from('team_attendance_summary').select('fully_checked_in'),
    ]);
    setTotalCount(total || 0);
    setTotalCheckedIn(present || 0);
    setTeamsFullyDone((teams || []).filter((t: any) => t.fully_checked_in).length);
  }

  async function fetchArrivals() {
    const { data, error } = await supabase
      .from('public_participants')
      .select('id, name, photo_url, team_name, college, is_team_leader, team_member_number, checked_in_at, registration_id, is_present')
      .eq('is_present', true)
      .not('checked_in_at', 'is', null)
      .order('checked_in_at', { ascending: false })
      .limit(6);
    if (error) {
      console.error('Arrivals fetch error:', error.message);
      return;
    }
    if (data && data.length > 0) {
      const enriched = await enrichWithTeamData(data);
      const resolved = await resolvePhotoUrls(enriched);
      setRecentArrivals(resolved);
    } else {
      setRecentArrivals([]);
    }
  }

  useEffect(() => {
    fetchStats();
    fetchArrivals();

    const channel = supabase
      .channel('arrivals-feed')
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'participants',
      }, async (payload) => {
        if (payload.new.is_present === true && payload.old.is_present === false) {
          fetchArrivals();
          fetchStats();
        }
      })
      .subscribe((status) => {
        console.log('Arrivals realtime status:', status);
      });

    const pollInterval = setInterval(() => {
      fetchArrivals();
      fetchStats();
    }, 30000);

    const clockInterval = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString([], {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
      }));
    }, 1000);
    setCurrentTime(new Date().toLocaleTimeString([], {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
    }));

    return () => {
      supabase.removeChannel(channel);
      clearInterval(clockInterval);
      clearInterval(pollInterval);
    };
  }, []);

  return (
    <div className="fixed inset-0 bg-background overflow-hidden flex flex-col">
      {/* Animated background grid */}
      <div className="absolute inset-0" style={{
        pointerEvents: 'none', opacity: 0.04,
        backgroundImage: 'linear-gradient(rgba(168,85,247,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(168,85,247,0.3) 1px, transparent 1px)',
        backgroundSize: '60px 60px',
      }} />

      {/* Top header bar */}
      <div className="relative z-10 flex items-center justify-between px-8 py-5" style={{
        background: 'linear-gradient(to bottom, rgba(8,8,18,0.98), rgba(8,8,18,0.85))',
        borderBottom: '1px solid rgba(124,58,237,0.2)',
      }}>
        {/* Left — logo */}
        <div>
          <div className="text-2xl font-display font-bold gradient-text">⚡ HackMarch 2.0</div>
          <div className="text-xs text-muted-foreground mt-0.5">Live Arrival Feed — BCA - KLE S.Nijalingappa College</div>
        </div>

        {/* Center — live stats */}
        <div className="flex gap-8">
          {[
            { label: 'CHECKED IN', value: totalCheckedIn, color: '#10b981' },
            { label: 'REMAINING', value: totalCount - totalCheckedIn, color: '#f59e0b' },
            { label: 'TEAMS DONE', value: teamsFullyDone, color: '#a855f7' },
          ].map(stat => (
            <div key={stat.label} className="text-center">
              <div className="text-3xl font-display font-bold" style={{ color: stat.color }}>{stat.value}</div>
              <div className="text-[0.65rem] font-semibold tracking-widest" style={{ color: `${stat.color}88` }}>{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Right — live indicator + time */}
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-destructive" style={{ animation: 'pulse-glow 2s ease-in-out infinite' }} />
            <span className="text-xs font-bold tracking-widest text-destructive">LIVE</span>
          </div>
          <div className="text-lg font-mono text-muted-foreground">{currentTime}</div>
        </div>
      </div>

      {/* Main arrivals grid */}
      <div className="relative z-10 flex-1 p-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 auto-rows-min overflow-auto">
        {recentArrivals.slice(0, 6).map((participant, index) => (
          <ArrivalCard key={participant.id} participant={participant} index={index} isNewest={index === 0} />
        ))}
        {recentArrivals.length === 0 && (
          <div className="col-span-full flex items-center justify-center h-64">
            <div className="text-center">
              <div className="text-5xl mb-4">👁️</div>
              <div className="text-xl font-display font-bold text-foreground mb-2">Waiting for check-ins...</div>
              <div className="text-sm text-muted-foreground">Arrivals will appear here in real time</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

function ArrivalCard({ participant, index, isNewest }: { participant: ArrivalParticipant; index: number; isNewest: boolean }) {
  const progressPercent = participant.teamTotal
    ? (participant.teamCheckedIn! / participant.teamTotal) * 100
    : 0;

  return (
    <div
      className="relative glass-bright rounded-2xl p-5 overflow-hidden"
      style={{
        animation: `arrivalSlideIn 0.5s ease-out ${index * 0.1}s both`,
        ...(isNewest ? { boxShadow: '0 0 30px rgba(124,58,237,0.3)' } : {}),
      }}
    >
      {/* NEW badge */}
      {isNewest && (
        <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-[0.65rem] font-bold tracking-wider"
          style={{
            background: 'linear-gradient(135deg, #7c3aed, #a855f7)',
            color: 'white',
            animation: 'newBadgePulse 2s ease-in-out infinite',
          }}>
          JUST ARRIVED
        </div>
      )}

      {/* Photo + info row */}
      <div className="flex items-center gap-4 mb-4">
        <div className="relative" style={{ width: 56, height: 56 }}>
          <div className="absolute inset-0 rounded-full" style={{
            background: 'conic-gradient(from 0deg, #7c3aed, #a855f7, #6366f1, #7c3aed)',
            padding: 2, borderRadius: '50%',
            animation: 'rotateRing 4s linear infinite',
          }} />
          <img
            src={participant.photo_url || '/placeholder.svg'}
            alt={participant.name}
            className="absolute rounded-full object-cover"
            style={{ top: 3, left: 3, width: 50, height: 50 }}
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; ((e.target as HTMLElement).nextElementSibling as HTMLElement)!.style.display = 'flex'; }}
          />
          <div className="absolute rounded-full bg-primary/20 items-center justify-center text-lg font-bold text-primary"
            style={{ top: 3, left: 3, width: 50, height: 50, display: 'none' }}>
            {participant.name?.charAt(0).toUpperCase()}
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            {participant.is_team_leader && <span className="text-sm">👑</span>}
            <span className="text-base font-display font-bold text-foreground truncate">{participant.name}</span>
          </div>
          <div className="text-xs text-muted-foreground">
            {participant.is_team_leader ? 'Team Leader' : `Member ${participant.team_member_number}`}
          </div>
        </div>
      </div>

      {/* Team + college info */}
      <div className="flex items-center justify-between mb-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-primary truncate">{participant.team_name}</div>
          <div className="text-xs text-muted-foreground truncate">{participant.college}</div>
        </div>
        {/* Team progress mini bar */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="w-16 h-1.5 rounded-full bg-muted overflow-hidden">
            <div className="h-full rounded-full gradient-purple-bg transition-all" style={{ width: `${progressPercent}%` }} />
          </div>
          <span className="text-xs text-muted-foreground">{participant.teamCheckedIn}/{participant.teamTotal}</span>
        </div>
      </div>

      {/* Check-in time */}
      <div className="flex items-center justify-between">
        <span className="text-xs text-success font-semibold">✅ Checked In</span>
        <span className="text-xs text-muted-foreground font-mono">
          {new Date(participant.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
        </span>
      </div>
    </div>
  );
}

export default Arrivals;
