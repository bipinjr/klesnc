import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import ParticleCanvas from '@/components/ParticleCanvas';

const Landing = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({ checkedIn: 0, total: 0, teamsChecked: 0, totalTeams: 0, paymentVerified: 0 });

  useEffect(() => {
    const fetchStats = async () => {
      const { data: participants } = await supabase.from('participants').select('is_present');
      const { data: teams } = await supabase.from('teams').select('payment_verified');
      if (participants && teams) {
        const checkedIn = participants.filter((p: any) => p.is_present).length;
        const total = participants.length;
        // For teams fully checked in, we need a different query
        const { data: teamSummary } = await supabase.from('team_attendance_summary' as any).select('*');
        const teamsFullyDone = (teamSummary || []).filter((t: any) => t.fully_checked_in).length;
        setStats({
          checkedIn,
          total,
          teamsChecked: teamsFullyDone,
          totalTeams: teams.length,
          paymentVerified: teams.filter((t: any) => t.payment_verified).length,
        });
      }
    };
    fetchStats();
  }, []);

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
        <div className="flex justify-center gap-4 mb-12" style={{ animation: 'fadeSlideIn 0.9s ease-out' }}>
          <button onClick={() => navigate('/admin/login')} className="text-sm text-muted-foreground hover:text-primary transition-colors underline-offset-4 hover:underline">
            Admin Login →
          </button>
          <button onClick={() => navigate('/register/track')} className="text-sm text-muted-foreground hover:text-primary transition-colors underline-offset-4 hover:underline">
            Track Registration →
          </button>
        </div>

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
