import { useEffect } from 'react';
import { useNavigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { LayoutDashboard, Upload, Users, Building2, FileBarChart, Settings, LogOut, Home, Camera, Monitor } from 'lucide-react';
import NotificationBell from '@/components/NotificationBell';

const navItems = [
  { label: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Upload Participants', path: '/admin/upload', icon: Upload },
  { label: 'Manage Participants', path: '/admin/participants', icon: Users },
  { label: 'Teams View', path: '/admin/teams', icon: Building2 },
  { label: 'Attendance Report', path: '/admin/report', icon: FileBarChart },
  { label: 'Check-In Kiosk', path: '/admin/checkin', icon: Camera, highlight: true },
  { label: 'Arrivals Screen', path: '/arrivals', icon: Monitor, external: true },
  { label: 'Settings', path: '/admin/settings', icon: Settings },
] as const;

const AdminLayout = () => {
  const { user, loading, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!loading && (!user || !isAdmin)) {
      navigate('/admin/login');
    }
  }, [user, loading, isAdmin, navigate]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full" style={{ animation: 'spin 1s linear infinite' }} />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar */}
      <aside className="w-[260px] min-h-screen border-r border-border flex flex-col" style={{ background: '#080812' }}>
        <div className="p-6">
          <h1 className="text-xl font-display font-bold gradient-text">⚡ HackMarch 2.0</h1>
          <p className="text-xs text-muted-foreground mt-1">Admin Panel</p>
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {navItems.map(item => {
            const active = location.pathname === item.path;
            return (
              <button
                key={item.path}
                onClick={() => {
                  if (location.pathname === '/admin/checkin') {
                    window.dispatchEvent(new CustomEvent('kioskExit'));
                  }
                  if ('external' in item && item.external) {
                    window.open(item.path, '_blank');
                  } else {
                    navigate(item.path);
                  }
                }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${active ? 'active-nav text-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted/30'} ${'highlight' in item && item.highlight ? 'text-primary' : ''}`}
              >
                <item.icon size={18} />
                {item.label}
                {'external' in item && item.external && (
                  <span className="ml-auto text-xs text-muted-foreground">↗</span>
                )}
                {'highlight' in item && item.highlight && (
                  <span className="ml-auto w-2 h-2 rounded-full bg-success" style={{ boxShadow: '0 0 8px rgba(16,185,129,0.8)', animation: 'pulse 2s ease-in-out infinite' }} />
                )}
              </button>
            );
          })}
        </nav>
        <div className="p-3 space-y-1">
          <button onClick={() => navigate('/')} className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-all">
            <Home size={18} /> Back to Home
          </button>
          <button onClick={() => { signOut(); navigate('/admin/login'); }} className="w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all">
            <LogOut size={18} /> Logout
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        <div className="flex items-center justify-end px-6 md:px-8 pt-4">
          <NotificationBell />
        </div>
        <div className="px-6 md:px-8 pb-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default AdminLayout;
