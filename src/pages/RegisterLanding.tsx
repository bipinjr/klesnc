import { useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import ParticleCanvas from '@/components/ParticleCanvas';

const RegisterLanding = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState({ teams: 0, participants: 0 });

  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc('get_public_event_stats' as any);
      if (data) {
        const d = data as any;
        setStats({ teams: Number(d.total_teams) || 0, participants: Number(d.total_participants) || 0 });
      }
    })();
  }, []);

  return (
    <div className="min-h-screen bg-background relative overflow-hidden flex flex-col items-center justify-center px-4">
      <ParticleCanvas />

      <div className="relative z-10 text-center max-w-3xl mx-auto" style={{ animation: 'fadeSlideIn 0.6s ease-out' }}>
        <h1 className="text-5xl md:text-6xl font-display font-bold mb-4 gradient-text">⚡ HackMarch 2.0</h1>
        <p className="text-lg text-muted-foreground mb-8">India's Biggest Student Hackathon — Register Your Team Now</p>

        {/* Event details chips */}
        <div className="flex flex-wrap justify-center gap-3 mb-10">
          {[
            '📅 28th March 2026',
            '📍 KLE BCA , RAJAJINAGAR',
            '⏰ 8 Hours',
            '🏆 ₹60,000 Prize Pool',
          ].map(chip => (
            <div key={chip} className="glass px-4 py-2 rounded-full text-sm text-foreground border border-primary/20">
              {chip}
            </div>
          ))}
        </div>

        {/* CTA */}
        <div className="flex items-center justify-center gap-4 mb-4 flex-wrap">
          <button
            onClick={() => navigate('/register/form')}
            className="px-10 py-4 rounded-xl font-bold text-lg text-primary-foreground gradient-purple-bg btn-glow transition-all hover:scale-105"
          >
            🚀 Register Your Team
          </button>
          <span className="text-sm text-red-400 font-semibold border border-red-400/30 bg-red-400/10 px-4 py-2 rounded-full">
            🔒 Online Registration is Officially Closed by 9:00 PM
          </span>
        </div>
        <div>
          <button onClick={() => navigate('/register/track')} className="text-sm text-muted-foreground hover:text-primary transition-colors mt-3 underline-offset-4 hover:underline">
            Already registered? Track your registration →
          </button>
        </div>

        {/* Info cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-12" style={{ animation: 'fadeSlideIn 0.8s ease-out 0.3s both' }}>
          {[
            { icon: '👥', title: 'Team Size', line1: '2 - 4 Members', line2: 'Min 2, Max 4' },
            { icon: '💰', title: 'Entry Fee', line1: '₹1200 / team', line2: 'Pay via QR' },
            { icon: '🎯', title: 'Domains', line1: 'Open to All', line2: 'TECH STUDENTS' },
          ].map(card => (
            <div key={card.title} className="glass-bright rounded-2xl p-6 text-center hover-lift transition-all">
              <div className="text-3xl mb-2">{card.icon}</div>
              <h3 className="text-foreground font-semibold mb-1">{card.title}</h3>
              <p className="text-sm text-muted-foreground">{card.line1}</p>
              <p className="text-xs text-muted-foreground">{card.line2}</p>
            </div>
          ))}
        </div>

        {/* Live stats */}
        <div className="flex justify-center gap-6 mt-8 text-sm text-muted-foreground">
          <span>{stats.participants} participants</span>
        </div>
      </div>
    </div>
  );
};

export default RegisterLanding;
