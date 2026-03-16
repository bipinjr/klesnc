import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const AdminSettings = () => {
  const [eventName, setEventName] = useState('HackMarch 2.0');
  const [eventDate, setEventDate] = useState('');
  const [checkInOpen, setCheckInOpen] = useState(true);
  const [threshold, setThreshold] = useState(0.6);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetch = async () => {
      const { data } = await supabase.from('event_settings').select('*').limit(1).single();
      if (data) {
        setEventName(data.event_name || 'HackMarch 2.0');
        setEventDate(data.event_date || '');
        setCheckInOpen(data.check_in_open ?? true);
        setThreshold(data.face_threshold ?? 0.6);
      }
    };
    fetch();
  }, []);

  const saveSettings = async () => {
    setSaving(true);
    const { data: existing } = await supabase.from('event_settings').select('id').limit(1).single();
    if (existing) {
      await supabase.from('event_settings').update({
        event_name: eventName, event_date: eventDate || null,
        check_in_open: checkInOpen, face_threshold: threshold,
      }).eq('id', existing.id);
    }
    toast.success('Settings saved');
    setSaving(false);
  };

  const resetAttendance = async () => {
    if (!confirm('This will reset ALL attendance data. Are you sure?')) return;
    await supabase.from('participants').update({ is_present: false, checked_in_at: null }).neq('id', '00000000-0000-0000-0000-000000000000');
    toast.success('All attendance reset');
  };

  return (
    <div style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
      <h1 className="text-2xl font-display font-bold text-foreground mb-6">Settings</h1>

      {/* Event Configuration */}
      <div className="glass rounded-xl p-6 mb-6">
        <h2 className="text-lg font-display font-semibold text-foreground mb-4">Event Configuration</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-sm text-muted-foreground mb-1">Event Name</label>
            <input value={eventName} onChange={e => setEventName(e.target.value)} className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all" />
          </div>
          <div>
            <label className="block text-sm text-muted-foreground mb-1">Event Date</label>
            <input type="date" value={eventDate} onChange={e => setEventDate(e.target.value)} className="w-full px-4 py-3 rounded-xl bg-background border border-border text-foreground focus-purple transition-all" />
          </div>
        </div>
        <button onClick={saveSettings} disabled={saving} className="px-5 py-2.5 rounded-xl font-semibold text-primary-foreground gradient-purple-bg btn-glow transition-all text-sm disabled:opacity-50">
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>

      {/* Kiosk Control */}
      <div className="glass rounded-xl p-6 mb-6">
        <h2 className="text-lg font-display font-semibold text-foreground mb-4">Kiosk Control</h2>
        <div className="flex items-center gap-4">
          <span className="text-sm text-foreground">Check-In Kiosk:</span>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="radio" checked={checkInOpen} onChange={() => setCheckInOpen(true)} className="accent-primary" />
            <span className="text-success">Enabled</span>
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="radio" checked={!checkInOpen} onChange={() => setCheckInOpen(false)} className="accent-primary" />
            <span className="text-muted-foreground">Disabled</span>
          </label>
        </div>
      </div>

      {/* Face Recognition */}
      <div className="glass rounded-xl p-6 mb-6">
        <h2 className="text-lg font-display font-semibold text-foreground mb-4">Face Recognition</h2>
        <div>
          <label className="block text-sm text-muted-foreground mb-2">Match Threshold: {threshold.toFixed(1)}</label>
          <input type="range" min="0.1" max="1.0" step="0.05" value={threshold} onChange={e => setThreshold(parseFloat(e.target.value))}
            className="w-full max-w-md accent-primary" />
          <p className="text-xs text-muted-foreground mt-1">Lower = stricter matching</p>
        </div>
      </div>

      {/* Danger Zone */}
      <div className="glass rounded-xl p-6" style={{ borderColor: 'rgba(239,68,68,0.3)' }}>
        <h2 className="text-lg font-display font-semibold text-destructive mb-4">Danger Zone</h2>
        <div className="flex flex-wrap gap-3">
          <button onClick={resetAttendance} className="px-5 py-2.5 rounded-xl border border-destructive text-destructive hover:bg-destructive/10 transition-all text-sm font-medium">
            ⚠️ Reset All Attendance
          </button>
          <button onClick={async () => {
            if (!confirm('Reset registration ID sequence back to KLEHACK_001?')) return;
            const { error } = await supabase.rpc('reset_registration_sequence' as any);
            if (error) toast.error('Failed: ' + error.message);
            else toast.success('Registration ID sequence reset to 001');
          }} className="px-5 py-2.5 rounded-xl border border-destructive text-destructive hover:bg-destructive/10 transition-all text-sm font-medium">
            🔄 Reset Reg ID Sequence
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminSettings;
