import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import ParticleCanvas from '@/components/ParticleCanvas';
import { useCountdown } from '@/hooks/useCountdown';

const Landing = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({ checkedIn: 0, total: 0, teamsChecked: 0, totalTeams: 0, paymentVerified: 0 });
  const [eventDate, setEventDate] = useState<string | null>(null);

  useEffect(() => {
    const fetchStats = async () => {
      const { data: participants } = await supabase.from('participants').select('is_present');
      const { data: teams } = await supabase.from('teams').select('payment_verified');
      if (participants && teams) {
        const checkedIn = participants.filter((p: any) => p.is_present).length;
        const total = participants.length;
        const { data: teamSummary } = await supabase.from('team_attendance_summary' as any).select('*');
        const teamsFullyDone = (teamSummary || []).filter((t: any) => t.fully_checked_in).length;
        setStats({
          checkedIn, total,
          teamsChecked: teamsFullyDone,
          totalTeams: teams.length,
          paymentVerified: teams.filter((t: any) => t.payment_verified).length,
        });
      }
    };

    const fetchEventDate = async () => {
      const { data } = await supabase.from('event_settings').select('event_date, event_name').single();
      if (data?.event_date) {
        setEventDate(`${data.event_date}T10:00:00`);
      }
    };

    fetchStats();
    fetchEventDate();
  }, []);

  const timeLeft = useCountdown(eventDate);

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden bg-background">
      <ParticleCanvas />
      <div className="relative z-10 text-center px-4" style={{ animation: 'fadeSlideIn 0.6s ease-out' }}>
        <h1 className="text-5xl md:text-7xl font-bold font-display mb-4 gradient-text">
          ⚡ HackMarch 2.0
        </h1>
        <p className="text-lg md:text-xl text-muted-foreground mb-10 max-w-xl mx-auto">
          Smart Attendance Powered by Face Recognition Technology
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center mb-6" style={{ animation: 'fadeSlideIn 0.8s ease-out' }}>
          <button
            onClick={() => navigate('/register')}
            className="px-8 py-3.5 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all duration-200 text-base"
          >
            🚀 Register Your Team
          </button>
          <button
            onClick={() => navigate('/admin/login')}
            className="px-8 py-3.5 rounded-xl font-semibold border border-primary text-primary hover:bg-primary/10 btn-glow transition-all duration-200 text-base"
          >
            🔒 Admin Check-In Login
          </button>
        </div>
        <div className="flex justify-center gap-4 mb-8" style={{ animation: 'fadeSlideIn 0.9s ease-out' }}>
          <button onClick={() => navigate('/admin/login')} className="text-sm text-muted-foreground hover:text-primary transition-colors underline-offset-4 hover:underline">
            Admin Login →
          </button>
          <button onClick={() => navigate('/register/track')} className="text-sm text-muted-foreground hover:text-primary transition-colors underline-offset-4 hover:underline">
            Track Registration →
          </button>
        </div>

        {/* Countdown Timer */}
        {timeLeft && (
          <div className="mb-10" style={{ animation: 'fadeSlideIn 0.95s ease-out' }}>
            {timeLeft.isLive ? (
              <div className="inline-flex items-center gap-3 px-8 py-4 rounded-2xl" style={{
                background: 'rgba(16,185,129,0.1)',
                border: '1px solid rgba(16,185,129,0.3)',
                animation: 'livePulse 3s ease-in-out infinite',
              }}>
                <div className="w-3 h-3 rounded-full bg-success" style={{ animation: 'pulse-glow 2s ease-in-out infinite' }} />
                <span className="text-lg font-display font-bold text-success">HackMarch 2.0 is LIVE NOW!</span>
                <div className="w-3 h-3 rounded-full bg-success" style={{ animation: 'pulse-glow 2s ease-in-out infinite' }} />
              </div>
            ) : (
              <div>
                <div className="text-sm text-muted-foreground font-semibold tracking-widest mb-4">HACKMARCH 2.0 BEGINS IN</div>
                <div className="flex justify-center items-center gap-1">
                  {[
                    { value: timeLeft.days, label: 'DAYS' },
                    { value: timeLeft.hours, label: 'HOURS' },
                    { value: timeLeft.minutes, label: 'MINUTES' },
                    { value: timeLeft.seconds, label: 'SECONDS' },
                  ].map(({ value, label }, i) => (
                    <div key={label} className="flex items-center">
                      <div className="glass rounded-xl px-4 py-3 min-w-[72px]" style={{ borderTop: '2px solid hsl(var(--primary))' }}>
                        <div className="text-2xl md:text-3xl font-display font-bold text-foreground" style={{ animation: 'countFlip 0.3s ease-out' }}>
                          {String(value).padStart(2, '0')}
                        </div>
                        <div className="text-[0.6rem] text-muted-foreground font-semibold tracking-widest mt-1">{label}</div>
                      </div>
                      {i < 3 && (
                        <span className="text-2xl font-bold text-primary mx-1" style={{ animation: 'colonBlink 1s ease-in-out infinite' }}>:</span>
                      )}
                    </div>
                  ))}
                </div>
                <div className="text-xs text-muted-foreground mt-4">28 March 2026 • BCA - KLE S.Nijalingappa College • 24 Hours</div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-4 justify-center" style={{ animation: 'fadeSlideIn 1s ease-out' }}>
          <div className="glass rounded-xl px-5 py-3 text-sm">
            <span className="text-primary font-bold">{stats.checkedIn}/{stats.total}</span>
            <span className="text-muted-foreground ml-1.5">Participants Checked In</span>
          </div>
          <div className="glass rounded-xl px-5 py-3 text-sm">
            <span className="text-primary font-bold">{stats.teamsChecked}/{stats.totalTeams}</span>
            <span className="text-muted-foreground ml-1.5">Teams Fully Checked In</span>
          </div>
          <div className="glass rounded-xl px-5 py-3 text-sm">
            <span className="text-primary font-bold">{stats.paymentVerified}</span>
            <span className="text-muted-foreground ml-1.5">Teams Payment Verified</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Landing;
