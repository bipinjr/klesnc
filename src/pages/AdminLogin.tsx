import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import kleLogo from '@/assets/kle-logo.jpeg';
import hackmarchLogo from '@/assets/hackmarch-logo.png';

const AdminLogin = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [shake, setShake] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setLoading(false);
      setShake(true);
      setTimeout(() => setShake(false), 500);
      toast.error(
        error.name === 'AuthRetryableFetchError'
          ? "Couldn't reach the sign-in service. Please try again later."
          : 'Invalid credentials'
      );
      return;
    }
    // Check admin role
    const { data: role } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', data.user.id)
      .eq('role', 'admin')
      .maybeSingle();
    if (!role) {
      await supabase.auth.signOut();
      setLoading(false);
      setShake(true);
      setTimeout(() => setShake(false), 500);
      toast.error('You do not have admin access');
      return;
    }
    setLoading(false);
    navigate('/admin/dashboard');
  };

  return (
    <div className="min-h-screen flex bg-background">
      {/* Left decorative panel */}
      <div className="hidden lg:flex flex-1 items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0" style={{ background: 'radial-gradient(circle at 30% 50%, rgba(124,58,237,0.15) 0%, transparent 60%)' }} />
        <div className="relative z-10 text-center px-8">
          <img src={kleLogo} alt="KLE BCA Logo" className="w-32 h-auto mx-auto mb-6 rounded-xl" />
          <h2 className="text-3xl font-display font-bold gradient-text mb-3">Face Recognition</h2>
          <p className="text-muted-foreground">Powered by AI for seamless check-in</p>
          <div className="mt-10 flex gap-4 justify-center">
            <div className="glass rounded-xl p-4 text-center hover-lift" style={{ animation: 'fadeSlideIn 0.6s ease-out' }}>
              <div className="text-2xl mb-1">👥</div>
              <div className="text-xs text-muted-foreground">Participants</div>
            </div>
            <div className="glass rounded-xl p-4 text-center hover-lift" style={{ animation: 'fadeSlideIn 0.8s ease-out' }}>
              <div className="text-2xl mb-1">📊</div>
              <div className="text-xs text-muted-foreground">Live Stats</div>
            </div>
            <div className="glass rounded-xl p-4 text-center hover-lift" style={{ animation: 'fadeSlideIn 1s ease-out' }}>
              <div className="text-2xl mb-1">✅</div>
              <div className="text-xs text-muted-foreground">Attendance</div>
            </div>
          </div>
        </div>
      </div>

      {/* Right login form */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-[420px]" style={{ animation: 'fadeSlideIn 0.5s ease-out' }}>
          <img src={kleLogo} alt="KLE BCA Logo" className="w-16 h-auto mb-4 rounded-lg lg:hidden" />
          <h1 className="text-3xl font-display font-bold gradient-text mb-1">⚡ HackMarch 2.0</h1>
          <p className="text-muted-foreground mb-8">Admin Portal</p>

          <form onSubmit={handleLogin} className={`space-y-5 ${shake ? 'animate-[shake_0.3s_ease-in-out]' : ''}`}>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Email</label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all duration-200"
                placeholder="admin@hackmarch.com"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all duration-200 pr-12"
                  placeholder="••••••••"
                  required
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all duration-200 disabled:opacity-50"
            >
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <button
            onClick={() => navigate('/')}
            className="mt-6 text-sm text-muted-foreground hover:text-foreground transition-colors block"
          >
            ← Back to Home
          </button>
          <div className="mt-8 flex flex-col items-center gap-2">
            <img src={hackmarchLogo} alt="HackMarch Logo" className="w-10 h-auto" />
            <p className="text-xs text-muted-foreground/50 text-center">© {new Date().getFullYear()} KLE S.Nijalingappa College, BCA. All rights reserved.</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;
