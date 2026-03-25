import { useEffect, useState, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import Papa from 'papaparse';
import { Download, Eye, CheckCircle, XCircle, Search, Upload } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';

interface TeamRow {
  team_name: string;
  group_id: string;
  college: string;
  domain: string;
  registered_at: string;
  payment_verified: boolean;
  payment_screenshot_url: string | null;
  transaction_id: string | null;
  fully_checked_in: boolean;
  member_count: number;
  checked_in_count: number;
  members: {
    name: string;
    email: string;
    phone: string;
    registration_id: string;
    is_team_leader: boolean;
    is_present: boolean;
    checked_in_at: string | null;
  }[];
}

const AdminGroupReport = () => {
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingTeam, setUploadingTeam] = useState<string | null>(null);

  const handleManualUpload = (teamName: string) => {
    setUploadingTeam(teamName);
    fileInputRef.current?.click();
  };

  const onFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !uploadingTeam) return;
    const safeName = uploadingTeam.replace(/[^a-zA-Z0-9]/g, '_');
    const ext = file.name.split('.').pop() || 'jpg';
    const path = `${safeName}/payment_${Date.now()}.${ext}`;

    const { error: upErr } = await supabase.storage
      .from('payment-screenshots')
      .upload(path, file, { upsert: true, contentType: file.type || 'image/jpeg' });

    if (upErr) {
      toast.error('Upload failed: ' + upErr.message);
    } else {
      const { error: dbErr } = await supabase
        .from('teams')
        .update({ payment_screenshot_url: path })
        .eq('team_name', uploadingTeam);

      if (dbErr) {
        toast.error('Failed to save path: ' + dbErr.message);
      } else {
        toast.success(`Screenshot uploaded for ${uploadingTeam}`);
        setTeams(prev => prev.map(t => t.team_name === uploadingTeam ? { ...t, payment_screenshot_url: path } : t));
      }
    }
    setUploadingTeam(null);
    e.target.value = '';
  };

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    const [{ data: teamsData }, { data: partsData }] = await Promise.all([
      supabase.from('teams').select('*').order('registered_at', { ascending: true }),
      supabase.from('participants').select('name, email, phone, registration_id, is_team_leader, is_present, checked_in_at, team_name').order('team_member_number'),
    ]);

    if (!teamsData || !partsData) { setLoading(false); return; }

    // Sort teams by group_id sequence number
    const sortedTeams = [...teamsData].sort((a: any, b: any) => {
      const numA = parseInt((a.group_id || '').replace(/\D/g, '')) || Infinity;
      const numB = parseInt((b.group_id || '').replace(/\D/g, '')) || Infinity;
      return numA - numB;
    });

    const result: TeamRow[] = sortedTeams.map((t: any) => {
      const members = partsData.filter((p: any) => p.team_name === t.team_name);
      return {
        team_name: t.team_name,
        group_id: t.group_id || '—',
        college: t.college || '—',
        domain: t.domain || '—',
        registered_at: t.registered_at,
        payment_verified: t.payment_verified ?? false,
        payment_screenshot_url: t.payment_screenshot_url,
        transaction_id: t.transaction_id || null,
        fully_checked_in: t.fully_checked_in ?? false,
        member_count: members.length,
        checked_in_count: members.filter((m: any) => m.is_present).length,
        members: members.map((m: any) => ({
          name: m.name,
          email: m.email || '—',
          phone: m.phone || '—',
          registration_id: m.registration_id,
          is_team_leader: m.is_team_leader,
          is_present: m.is_present ?? false,
          checked_in_at: m.checked_in_at,
        })),
      };
    });

    setTeams(result);
    setLoading(false);
  };

  const viewScreenshot = async (path: string) => {
    const { data } = await supabase.storage.from('payment-screenshots').createSignedUrl(path, 120);
    if (data?.signedUrl) setPreviewUrl(data.signedUrl);
    else toast.error('Could not load screenshot');
  };

  const filtered = teams.filter(t => {
    const matchSearch = !search || t.team_name.toLowerCase().includes(search.toLowerCase()) || t.college.toLowerCase().includes(search.toLowerCase()) || t.group_id.toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === 'all' || (filter === 'paid' && t.payment_verified) || (filter === 'unpaid' && !t.payment_verified);
    return matchSearch && matchFilter;
  });

  const toggleSelect = (teamName: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(teamName)) next.delete(teamName);
      else next.add(teamName);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map(t => t.team_name)));
    }
  };

  const bulkVerifyPayment = async (verify: boolean) => {
    if (selected.size === 0) { toast.error('No teams selected'); return; }
    setBulkUpdating(true);
    const names = Array.from(selected);
    const { error } = await supabase
      .from('teams')
      .update({ payment_verified: verify })
      .in('team_name', names);

    if (error) {
      toast.error('Failed to update payments');
    } else {
      toast.success(`${names.length} team(s) marked as ${verify ? 'verified' : 'unverified'}`);
      setTeams(prev => prev.map(t => names.includes(t.team_name) ? { ...t, payment_verified: verify } : t));
      setSelected(new Set());
    }
    setBulkUpdating(false);
  };

  const exportCSV = () => {
    const rows: Record<string, string>[] = [];
    filtered.forEach((t, tIdx) => {
      t.members.forEach((m, mIdx) => {
        const row: Record<string, string> = {
          'SL.NO': mIdx === 0 ? String(tIdx + 1) : '',
          'Team ID': mIdx === 0 ? (t.group_id || '') : '',
          'Team Name': mIdx === 0 ? t.team_name : '',
          'College Name': mIdx === 0 ? (t.college || '') : '',
          'Members Name': m.name || '',
          'Member Email Id': m.email || '',
          'Members Ph No': m.phone || '',
          'Payment Transaction ID': mIdx === 0 ? (t.transaction_id || '') : '',
          'Payment Status': mIdx === 0 ? (t.payment_verified ? 'Verified' : 'Pending') : '',
          'Present': '',
          'Present Timing': '',
        };
        rows.push(row);
      });
    });
    const columns = ['SL.NO', 'Team ID', 'Team Name', 'College Name', 'Members Name', 'Member Email Id', 'Members Ph No', 'Payment Transaction ID', 'Payment Status', 'Present', 'Present Timing'];
    const csv = Papa.unparse({ fields: columns, data: rows.map(r => columns.map(c => r[c] || '')) });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `HackMarch_Attendance_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} teams`);
  };

  const totalPaid = teams.filter(t => t.payment_verified).length;
  const totalUnpaid = teams.filter(t => !t.payment_verified).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full" style={{ animation: 'spin 1s linear infinite' }} />
      </div>
    );
  }

  return (
    <div className="py-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-display font-bold text-foreground">📋 Group & Payment Report</h2>
          <p className="text-sm text-muted-foreground mt-1">{teams.length} teams · {totalPaid} paid · {totalUnpaid} unpaid</p>
        </div>
        <div className="flex items-center gap-2">
          {selected.size > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground font-medium">{selected.size} selected</span>
              <button
                onClick={() => bulkVerifyPayment(true)}
                disabled={bulkUpdating}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all disabled:opacity-50"
                style={{ background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.3)', color: 'hsl(var(--success, 160 84% 39%))' }}
              >
                <CheckCircle size={14} /> Mark Paid
              </button>
              <button
                onClick={() => bulkVerifyPayment(false)}
                disabled={bulkUpdating}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all disabled:opacity-50"
                style={{ background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.3)', color: '#f59e0b' }}
              >
                <XCircle size={14} /> Mark Unpaid
              </button>
            </div>
          )}
          <button
            onClick={exportCSV}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm text-primary-foreground transition-all"
            style={{ background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(262 83% 58%))', boxShadow: '0 4px 15px hsl(var(--primary) / 0.3)' }}
          >
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'Total Teams', value: teams.length, color: '#7c3aed' },
          { label: 'Payment Verified', value: totalPaid, color: '#10b981' },
          { label: 'Payment Pending', value: totalUnpaid, color: '#f59e0b' },
          { label: 'Fully Checked In', value: teams.filter(t => t.fully_checked_in).length, color: '#3b82f6' },
        ].map(s => (
          <div key={s.label} className="rounded-xl p-4" style={{ background: 'rgba(255,255,255,0.03)', border: `1px solid ${s.color}33` }}>
            <div className="text-2xl font-display font-bold" style={{ color: s.color }}>{s.value}</div>
            <div className="text-xs text-muted-foreground font-medium mt-1">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text" placeholder="Search team or college..." value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm text-foreground placeholder:text-muted-foreground"
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', outline: 'none' }}
          />
        </div>
        <div className="flex rounded-xl overflow-hidden" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
          {(['all', 'paid', 'unpaid'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} className="px-4 py-2.5 text-sm font-semibold transition-all capitalize"
              style={{ background: filter === f ? 'linear-gradient(135deg, hsl(var(--primary)), hsl(262 83% 58%))' : 'transparent', color: filter === f ? 'white' : 'hsl(var(--muted-foreground))' }}>
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl overflow-hidden" style={{ border: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ background: 'rgba(124,58,237,0.08)' }}>
                <th className="px-4 py-3 w-10">
                  <Checkbox
                    checked={filtered.length > 0 && selected.size === filtered.length}
                    onCheckedChange={toggleSelectAll}
                  />
                </th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground tracking-wider">#</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground tracking-wider">GROUP ID</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground tracking-wider">TEAM</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground tracking-wider">COLLEGE</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground tracking-wider">DOMAIN</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground tracking-wider">MEMBERS</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground tracking-wider">PAYMENT</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground tracking-wider">TXN ID</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground tracking-wider">SCREENSHOT</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-muted-foreground tracking-wider">CHECK-IN</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground tracking-wider">REGISTERED</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t, i) => (
                <tr key={t.team_name} className="transition-colors" style={{ background: selected.has(t.team_name) ? 'rgba(124,58,237,0.08)' : i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <td className="px-4 py-3">
                    <Checkbox
                      checked={selected.has(t.team_name)}
                      onCheckedChange={() => toggleSelect(t.team_name)}
                    />
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{i + 1}</td>
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs font-bold text-primary px-2 py-1 rounded-md" style={{ background: 'rgba(124,58,237,0.12)', border: '1px solid rgba(124,58,237,0.25)' }}>
                      {t.group_id}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-foreground">{t.team_name}</div>
                    <div className="text-xs text-muted-foreground mt-1 space-y-1">
                      {t.members.map(m => (
                        <div key={m.registration_id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          <span className="inline-flex items-center gap-1 font-medium text-foreground/80">
                            {m.is_team_leader && '👑'}{m.name}{m.is_present && <span className="text-success">✓</span>}
                          </span>
                          <span className="text-muted-foreground/70">📞 {m.phone}</span>
                          <span className="text-muted-foreground/70">✉ {m.email}</span>
                          <span className="font-mono text-muted-foreground/50 text-[0.65rem]">{m.registration_id}</span>
                        </div>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{t.college}</td>
                  <td className="px-4 py-3 text-muted-foreground">{t.domain}</td>
                  <td className="px-4 py-3 text-center"><span className="text-foreground font-semibold">{t.member_count}</span></td>
                  <td className="px-4 py-3 text-center">
                    {t.payment_verified ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold" style={{ background: 'rgba(16,185,129,0.12)', color: '#10b981', border: '1px solid rgba(16,185,129,0.25)' }}>
                        <CheckCircle size={12} /> Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold" style={{ background: 'rgba(245,158,11,0.12)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.25)' }}>
                        <XCircle size={12} /> Pending
                      </span>
                    )}
                   </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground font-mono">
                    {t.transaction_id || '—'}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {t.payment_screenshot_url ? (
                      <button onClick={() => viewScreenshot(t.payment_screenshot_url!)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                        style={{ background: 'rgba(124,58,237,0.1)', border: '1px solid rgba(124,58,237,0.25)', color: '#a855f7' }}>
                        <Eye size={12} /> View
                      </button>
                    ) : (
                      <button onClick={() => handleManualUpload(t.team_name)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                        style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.25)', color: '#f59e0b' }}>
                        <Upload size={12} /> Upload
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className={`text-xs font-semibold ${t.checked_in_count === t.member_count && t.member_count > 0 ? 'text-success' : t.checked_in_count > 0 ? 'text-warning' : 'text-muted-foreground'}`}>
                      {t.checked_in_count}/{t.member_count}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {t.registered_at ? new Date(t.registered_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <div className="text-center py-12 text-muted-foreground">No teams found</div>
        )}
      </div>

      {/* Hidden file input for manual upload */}
      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept="image/*"
        onChange={onFileSelected}
      />

      {/* Screenshot preview modal */}
      {previewUrl && (
        <div className="fixed inset-0 flex items-center justify-center" style={{ zIndex: 200, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)' }} onClick={() => setPreviewUrl(null)}>
          <div className="max-w-lg max-h-[80vh] rounded-2xl overflow-hidden" style={{ border: '1px solid rgba(124,58,237,0.3)', animation: 'cardSlideIn 0.3s ease-out' }} onClick={e => e.stopPropagation()}>
            <img src={previewUrl} alt="Payment Screenshot" className="w-full h-auto" />
            <div className="p-3 text-center" style={{ background: 'rgba(8,8,18,0.95)' }}>
              <button onClick={() => setPreviewUrl(null)} className="px-5 py-2 rounded-xl text-sm font-semibold text-muted-foreground" style={{ border: '1px solid rgba(255,255,255,0.15)' }}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminGroupReport;
