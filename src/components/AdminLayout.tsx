import { useEffect, useState } from 'react';
import { useNavigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { LayoutDashboard, Upload, Users, Building2, FileBarChart, Settings, LogOut, Home, Camera, Monitor, ClipboardList } from 'lucide-react';
import NotificationBell from '@/components/NotificationBell';

const navItems = [
  { label: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Upload Participants', path: '/admin/upload', icon: Upload },
  { label: 'Manage Participants', path: '/admin/participants', icon: Users },
  { label: 'Teams View', path: '/admin/teams', icon: Building2 },
  { label: 'Group Report', path: '/admin/group-report', icon: ClipboardList },
  { label: 'Attendance Report', path: '/admin/report', icon: FileBarChart },
  { label: 'Check-In Kiosk', path: '/admin/checkin', icon: Camera, highlight: true },
  { label: 'Arrivals Screen', path: '/arrivals', icon: Monitor, external: true },
  { label: 'Settings', path: '/admin/settings', icon: Settings },
] as const;

const AdminLayout = () => {
  const { user, loading, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [sidebarOpen, setSidebarOpen] = useState(() => {
    const saved = localStorage.getItem('hackmarch_sidebar');
    return saved !== null ? JSON.parse(saved) : true;
  });

  useEffect(() => {
    localStorage.setItem('hackmarch_sidebar', JSON.stringify(sidebarOpen));
  }, [sidebarOpen]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === '[' && !e.ctrlKey && !e.metaKey) {
        setSidebarOpen((prev: boolean) => !prev);
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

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
    <div className="min-h-screen bg-background">
      {/* Sidebar */}
      <div style={{
        position: 'fixed',
        top: 0, left: 0, bottom: 0,
        width: sidebarOpen ? '260px' : '0px',
        transition: 'width 0.3s cubic-bezier(0.4,0,0.2,1)',
        overflow: 'hidden',
        zIndex: 100,
        background: '#080812',
        borderRight: sidebarOpen ? '1px solid rgba(124,58,237,0.15)' : 'none',
        flexShrink: 0,
      }}>
        <aside className="w-[260px] min-h-screen flex flex-col">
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
      </div>

      {/* Toggle strip */}
      <div
        onClick={() => setSidebarOpen((prev: boolean) => !prev)}
        style={{
          position: 'fixed',
          top: 0, bottom: 0,
          left: sidebarOpen ? '260px' : '0px',
          width: '18px',
          zIndex: 101,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transition: 'left 0.3s cubic-bezier(0.4,0,0.2,1)',
          background: sidebarOpen ? 'transparent' : 'rgba(124,58,237,0.15)',
          borderRight: sidebarOpen ? 'none' : '1px solid rgba(124,58,237,0.3)',
        }}
        onMouseEnter={e => {
          e.currentTarget.style.background = 'rgba(124,58,237,0.18)';
        }}
        onMouseLeave={e => {
          e.currentTarget.style.background = sidebarOpen ? 'transparent' : 'rgba(124,58,237,0.15)';
        }}
      >
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="rgba(168,85,247,0.7)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: sidebarOpen ? 'rotate(0deg)' : 'rotate(180deg)', transition: 'transform 0.3s ease', flexShrink: 0 }}>
          <polyline points="15 18 9 12 15 6"/>
        </svg>
      </div>

      {/* Vertical label when collapsed */}
      {!sidebarOpen && (
        <div style={{
          position: 'fixed', top: '50%', left: '22px',
          transform: 'translateY(-50%)', zIndex: 102,
          background: 'rgba(8,8,18,0.92)',
          border: '1px solid rgba(124,58,237,0.3)',
          borderRadius: '8px', padding: '6px 12px',
          color: 'rgba(241,240,255,0.4)', fontSize: '0.7rem',
          fontWeight: '600', letterSpacing: '0.05em',
          whiteSpace: 'nowrap', writingMode: 'vertical-rl',
          textOrientation: 'mixed', backdropFilter: 'blur(8px)',
          pointerEvents: 'none', opacity: 0.7,
        }}>
          HackMarch 2.0
        </div>
      )}

      {/* Main content */}
      <div style={{
        marginLeft: sidebarOpen ? '278px' : '18px',
        transition: 'margin-left 0.3s cubic-bezier(0.4,0,0.2,1)',
        minHeight: '100vh',
      }}>
        <div className="flex items-center px-6 md:px-8 pt-4">
          <button
            onClick={() => setSidebarOpen((prev: boolean) => !prev)}
            style={{
              background: 'rgba(124,58,237,0.10)',
              border: '1px solid rgba(124,58,237,0.25)',
              color: '#a855f7',
              borderRadius: '8px',
              padding: '8px 10px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all 0.2s ease',
              marginRight: '16px',
              flexShrink: 0,
            }}
            onMouseEnter={e => {
              e.currentTarget.style.background = 'rgba(124,58,237,0.22)';
              e.currentTarget.style.borderColor = 'rgba(124,58,237,0.5)';
            }}
            onMouseLeave={e => {
              e.currentTarget.style.background = 'rgba(124,58,237,0.10)';
              e.currentTarget.style.borderColor = 'rgba(124,58,237,0.25)';
            }}
            title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="3" y1="6" x2="21" y2="6"/>
              <line x1="3" y1="12" x2="21" y2="12"/>
              <line x1="3" y1="18" x2="21" y2="18"/>
            </svg>
          </button>
          <div className="ml-auto">
            <NotificationBell />
          </div>
        </div>
        <div className="px-6 md:px-8 pb-8">
          <Outlet />
        </div>
      </div>
    </div>
  );
};

export default AdminLayout;
