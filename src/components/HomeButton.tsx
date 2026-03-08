import { useNavigate, useLocation } from 'react-router-dom';
import { Home } from 'lucide-react';

const HomeButton = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // Don't show on home page or check-in camera page
  if (location.pathname === '/' || location.pathname === '/checkin') return null;

  return (
    <button
      onClick={() => navigate('/')}
      className="fixed top-4 left-4 z-50 w-10 h-10 rounded-xl flex items-center justify-center text-muted-foreground hover:text-foreground transition-all duration-200"
      style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', backdropFilter: 'blur(8px)' }}
      title="Back to Home"
    >
      <Home size={18} />
    </button>
  );
};

export default HomeButton;
