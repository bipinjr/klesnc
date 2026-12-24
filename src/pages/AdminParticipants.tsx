import { useEffect, useState, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { Search, Download, Trash2, Upload, UserPlus, Camera } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { resolvePhotoUrls } from '@/lib/storage';
import {
  AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle,
  AlertDialogDescription, AlertDialogFooter, AlertDialogCancel
} from '@/components/ui/alert-dialog';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter
} from '@/components/ui/dialog';

interface Participant {
  id: string; name: string; team_name: string; team_id: string; is_team_leader: boolean;
  team_member_number: number; college: string; photo_url: string; registration_id: string;
  checked_in_at: string; is_present: boolean; face_descriptor: any; email: string; phone: string;
}

const AdminParticipants = () => {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [search, setSearch] = useState('');
  const [view, setView] = useState<'list' | 'team' | 'college'>('list');
  const [filter, setFilter] = useState<'all' | 'present' | 'absent'>('all');
  const [expandedTeams, setExpandedTeams] = useState<Set<string>>(new Set());

  // Bulk delete state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteProgress, setDeleteProgress] = useState({ current: 0, total: 0 });

  // Photo upload state
  const [photoUploadTarget, setPhotoUploadTarget] = useState<Participant | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [uploading, setUploading] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Add member to team state
  const [showAddMember, setShowAddMember] = useState(false);
  const [addMemberTeam, setAddMemberTeam] = useState('');
  const [newMember, setNewMember] = useState({ name: '', email: '', phone: '', college: '' });
  const [newMemberPhoto, setNewMemberPhoto] = useState<File | null>(null);
  const [newMemberPhotoPreview, setNewMemberPhotoPreview] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const newMemberPhotoRef = useRef<HTMLInputElement>(null);

  // Get unique team names for the add member dropdown
  const teamNames = [...new Set(participants.map(p => p.team_name))].sort();

  const fetchParticipants = async () => {
    const { data } = await supabase.from('participants').select('*').order('team_name').order('team_member_number');
    const resolved = await resolvePhotoUrls(data || []);
    setParticipants(resolved as Participant[]);
    setSelectedIds(new Set());
  };

  useEffect(() => { fetchParticipants(); }, []);

  const filtered = participants.filter(p => {
    if (filter === 'present' && !p.is_present) return false;
    if (filter === 'absent' && p.is_present) return false;
    if (search) {
      const s = search.toLowerCase();
      return p.name.toLowerCase().includes(s) || p.team_name.toLowerCase().includes(s) || p.registration_id.toLowerCase().includes(s);
    }
    return true;
  });

  const filteredIds = new Set(filtered.map(p => p.id));
  const selectedCount = selectedIds.size;
  const allFilteredSelected = filtered.length > 0 && filtered.every(p => selectedIds.has(p.id));
  const someFilteredSelected = filtered.some(p => selectedIds.has(p.id)) && !allFilteredSelected;

  const teamGroups = filtered.reduce<Record<string, Participant[]>>((acc, p) => {
    if (!acc[p.team_name]) acc[p.team_name] = [];
    acc[p.team_name].push(p);
    return acc;
  }, {});

  const collegeGroups = filtered.reduce<Record<string, Participant[]>>((acc, p) => {
    const college = p.college || 'Unknown College';
    if (!acc[college]) acc[college] = [];
    acc[college].push(p);
    return acc;
  }, {});

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      // Deselect all filtered
      setSelectedIds(prev => {
        const next = new Set(prev);
        filtered.forEach(p => next.delete(p.id));
        return next;
      });
    } else {
      // Select all filtered
      setSelectedIds(prev => {
        const next = new Set(prev);
        filtered.forEach(p => next.add(p.id));
        return next;
      });
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const deselectAll = () => setSelectedIds(new Set());

  const handleBulkDelete = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setDeleting(true);
    const ids = Array.from(selectedIds);
    setDeleteProgress({ current: 0, total: ids.length });

    // Get team names of selected participants for cleanup
    const affectedTeams = new Set(
      participants.filter(p => selectedIds.has(p.id)).map(p => p.team_name)
    );

    // Batch delete in groups of 20
    for (let i = 0; i < ids.length; i += 20) {
      const batch = ids.slice(i, i + 20);
      await supabase.from('participants').delete().in('id', batch);
      setDeleteProgress({ current: Math.min(i + 20, ids.length), total: ids.length });
    }

    // Check for orphaned teams
    let teamsRemoved = 0;
    for (const teamName of affectedTeams) {
      const { data: remaining } = await supabase.from('participants')
        .select('id').eq('team_name', teamName).limit(1);
      if (!remaining || remaining.length === 0) {
        await supabase.from('teams').delete().eq('team_name', teamName);
        teamsRemoved++;
      }
    }

    toast.success(`✅ ${ids.length} participants deleted${teamsRemoved > 0 ? ` (${teamsRemoved} teams removed)` : ''}`);
    setShowDeleteModal(false);
    setDeleteConfirmText('');
    setDeleting(false);
    setSelectedIds(new Set());
    fetchParticipants();
  };

  // Shows the change at once, and puts back exactly these rows if the save fails.
  const savePresent = async (column: 'id' | 'team_name', value: string, done: string) => {
    const change = { is_present: true, checked_in_at: new Date().toISOString() };
    const before = new Map(participants.filter(p => p[column] === value).map(p => [p.id, p]));
    setParticipants(all => all.map(p => (before.has(p.id) ? { ...p, ...change } : p)));
    const { data, error } = await supabase.from('participants').update(change).eq(column, value).select('id');
    if (error || !data?.length) {
      setParticipants(all => all.map(p => {
        const old = before.get(p.id);
        return old ? { ...p, is_present: old.is_present, checked_in_at: old.checked_in_at } : p;
      }));
      toast.error(`Couldn't save that: ${error?.message ?? 'nothing was changed'}`);
      return;
    }
    toast.success(done);
  };

  const markPresent = (id: string) => savePresent('id', id, 'Marked present');

  const deleteParticipant = async (id: string) => {
    await supabase.from('participants').delete().eq('id', id);
    toast.success('Deleted');
    fetchParticipants();
  };

  const markTeamPresent = (teamName: string) =>
    savePresent('team_name', teamName, `All members of ${teamName} marked present`);

  // Photo upload handler
  const handlePhotoUpload = async () => {
    if (!photoUploadTarget || !photoFile) return;
    setUploading(true);
    try {
      const ext = photoFile.name.split('.').pop()?.toLowerCase() || 'jpg';
      const safeName = photoUploadTarget.team_name.replace(/[^a-zA-Z0-9]/g, '_');
      const photoPath = `${safeName}/${Date.now()}_member${photoUploadTarget.team_member_number}.${ext}`;
      
      const { error: uploadErr } = await supabase.storage
        .from('participant-photos')
        .upload(photoPath, photoFile, { contentType: photoFile.type, upsert: true });
      
      if (uploadErr) throw uploadErr;
      
      await supabase.from('participants').update({ photo_url: photoPath }).eq('id', photoUploadTarget.id);
      
      // Try to process face descriptor
      try {
        const faceapi = await import('@vladmandic/face-api');
        const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
        if (!faceapi.nets.ssdMobilenetv1.isLoaded) {
          await Promise.all([
            faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
            faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
            faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
          ]);
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.src = URL.createObjectURL(photoFile);
        await new Promise(r => { img.onload = r; });
        const det = await faceapi.detectSingleFace(img).withFaceLandmarks().withFaceDescriptor();
        if (det) {
          await supabase.from('participants').update({ face_descriptor: Array.from(det.descriptor) as any }).eq('id', photoUploadTarget.id);
          toast.success('✅ Photo uploaded & face registered!');
        } else {
          toast.success('📸 Photo uploaded (no face detected — try a clearer photo for face check-in)');
        }
      } catch {
        toast.success('📸 Photo uploaded (face processing skipped)');
      }
      
      // Clear sessionStorage face descriptor cache
      sessionStorage.removeItem('hm_face_descriptors_v2');
      sessionStorage.removeItem('hm_face_descriptors_ts');
      
      setPhotoUploadTarget(null);
      setPhotoFile(null);
      setPhotoPreview('');
      fetchParticipants();
    } catch (err: any) {
      toast.error('Upload failed: ' + err.message);
    }
    setUploading(false);
  };

  // Add member to existing team handler
  const handleAddMember = async () => {
    if (!addMemberTeam || !newMember.name.trim()) return;
    setAddingMember(true);
    try {
      // Get team info
      const { data: teamData } = await supabase.from('teams').select('*').eq('team_name', addMemberTeam).single();
      if (!teamData) { toast.error('Team not found'); setAddingMember(false); return; }
      
      // Get current max member number for this team
      const { data: existingMembers } = await supabase.from('participants')
        .select('team_member_number').eq('team_name', addMemberTeam).order('team_member_number', { ascending: false }).limit(1);
      const nextNumber = (existingMembers?.[0]?.team_member_number || 0) + 1;
      
      if (nextNumber > 6) { toast.error('Team already has maximum members'); setAddingMember(false); return; }
      
      // Upload photo if provided
      let photoUrl: string | null = null;
      if (newMemberPhoto) {
        const ext = newMemberPhoto.name.split('.').pop()?.toLowerCase() || 'jpg';
        const safeName = addMemberTeam.replace(/[^a-zA-Z0-9]/g, '_');
        const photoPath = `${safeName}/${Date.now()}_member${nextNumber}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from('participant-photos')
          .upload(photoPath, newMemberPhoto, { contentType: newMemberPhoto.type, upsert: true });
        if (!uploadErr) photoUrl = photoPath;
      }
      
      // Get next registration ID
      const { data: regIdData } = await supabase.rpc('next_registration_id');
      const regId = (regIdData as string) || `KLEHACK_${Date.now()}`;
      
      // Insert participant
      const { error: insertErr } = await supabase.from('participants').insert({
        team_id: teamData.id,
        team_name: addMemberTeam,
        team_member_number: nextNumber,
        is_team_leader: false,
        name: newMember.name.trim(),
        email: newMember.email.trim() || null,
        phone: newMember.phone.trim() || null,
        college: newMember.college.trim() || teamData.college,
        domain: teamData.domain,
        registration_id: regId,
        photo_url: photoUrl,
        is_present: false,
      } as any);
      
      if (insertErr) throw insertErr;
      
      // Process face if photo provided
      if (newMemberPhoto) {
        try {
          const faceapi = await import('@vladmandic/face-api');
          const MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model/';
          if (!faceapi.nets.ssdMobilenetv1.isLoaded) {
            await Promise.all([
              faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
              faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
              faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
            ]);
          }
          const img = new Image();
          img.src = URL.createObjectURL(newMemberPhoto);
          await new Promise(r => { img.onload = r; });
          const det = await faceapi.detectSingleFace(img).withFaceLandmarks().withFaceDescriptor();
          if (det) {
            await supabase.from('participants').update({ face_descriptor: Array.from(det.descriptor) as any }).eq('registration_id', regId);
          }
        } catch { /* skip face */ }
      }
      
      sessionStorage.removeItem('hm_face_descriptors_v2');
      sessionStorage.removeItem('hm_face_descriptors_ts');
      
      toast.success(`✅ ${newMember.name} added to ${addMemberTeam} (${regId})`);
      setShowAddMember(false);
      setNewMember({ name: '', email: '', phone: '', college: '' });
      setNewMemberPhoto(null);
      setNewMemberPhotoPreview('');
      setAddMemberTeam('');
      fetchParticipants();
    } catch (err: any) {
      toast.error('Failed to add member: ' + err.message);
    }
    setAddingMember(false);
  };

  const exportCSV = () => {
    const headers = 'Name,Team,Role,College,Reg ID,Status,Check-in Time\n';
    const rows = participants.map(p => `"${p.name}","${p.team_name}","${p.is_team_leader ? 'Leader' : 'Member'}","${p.college}","${p.registration_id}","${p.is_present ? 'Present' : 'Absent'}","${p.checked_in_at || ''}"`).join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'participants.csv'; a.click();
  };

  const sectionStyles = ['section-leader', 'section-member2', 'section-member3', 'section-member4'];

  return (
    <div style={{ animation: 'fadeSlideIn 0.4s ease-out' }}>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-display font-bold text-foreground">Manage Participants</h1>
        <div className="flex gap-2">
          <button onClick={() => setShowAddMember(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl gradient-purple-bg text-primary-foreground transition-all text-sm font-semibold btn-glow">
            <UserPlus size={16} /> Add to Team
          </button>
          <button onClick={exportCSV} className="flex items-center gap-2 px-4 py-2 rounded-xl border border-border text-muted-foreground hover:text-foreground transition-all text-sm">
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap gap-3 mb-6">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, team, reg ID..." className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm" />
        </div>
        <div className="flex gap-1">
          {(['list', 'team', 'college'] as const).map(v => (
            <button key={v} onClick={() => setView(v)} className={`px-4 py-2 rounded-xl text-sm transition-all ${view === v ? 'gradient-purple-bg text-primary-foreground' : 'glass text-muted-foreground'}`}>
              {v === 'list' ? 'List View' : v === 'team' ? 'Group by Team' : 'Group by College'}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          {(['all', 'present', 'absent'] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)} className={`px-3 py-2 rounded-xl text-sm capitalize transition-all ${filter === f ? 'gradient-purple-bg text-primary-foreground' : 'glass text-muted-foreground'}`}>
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* List View */}
      {view === 'list' && (
        <div className="glass rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground border-b border-border">
                  <th className="text-left px-4 py-3 w-10">
                    <Checkbox
                      checked={allFilteredSelected ? true : someFilteredSelected ? 'indeterminate' : false}
                      onCheckedChange={toggleSelectAll}
                      className="border-primary data-[state=checked]:bg-primary data-[state=indeterminate]:bg-primary"
                    />
                  </th>
                  <th className="text-left px-4 py-3">#</th>
                  <th className="text-left px-4 py-3">Photo</th>
                  <th className="text-left px-4 py-3">Name</th>
                  <th className="text-left px-4 py-3">Team</th>
                  <th className="text-left px-4 py-3">Role</th>
                  <th className="text-left px-4 py-3">College</th>
                  <th className="text-left px-4 py-3">Reg ID</th>
                  <th className="text-left px-4 py-3">Face</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-left px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p, i) => (
                  <tr
                    key={p.id}
                    className={`border-b border-border/50 hover:bg-muted/20 transition-colors ${selectedIds.has(p.id) ? 'bg-primary/[0.08]' : ''}`}
                  >
                    <td className="px-4 py-3">
                      <Checkbox
                        checked={selectedIds.has(p.id)}
                        onCheckedChange={() => toggleSelect(p.id)}
                        className="border-primary data-[state=checked]:bg-primary"
                      />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{i + 1}</td>
                    <td className="px-4 py-3">
                      <div className="relative group cursor-pointer" onClick={() => setPhotoUploadTarget(p)}>
                        <img loading="lazy" src={p.photo_url || '/placeholder.svg'} className="w-8 h-8 rounded-full object-cover border border-border" />
                        <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <Upload size={12} className="text-white" />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">{p.name}</td>
                    <td className="px-4 py-3 text-muted-foreground">{p.team_name}</td>
                    <td className="px-4 py-3">{p.is_team_leader ? <span className="text-xs bg-primary/20 text-primary px-2 py-0.5 rounded-full">👑</span> : '👤'}</td>
                    <td className="px-4 py-3 text-muted-foreground">{p.college}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{p.registration_id}</td>
                    <td className="px-4 py-3">{p.face_descriptor ? '✅' : '⚠️'}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-1 rounded-full ${p.is_present ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                        {p.is_present ? '✅ Present' : '⏳ Pending'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        {!p.is_present && <button onClick={() => markPresent(p.id)} className="text-xs text-success hover:underline">✓</button>}
                        <button onClick={() => deleteParticipant(p.id)} className="text-xs text-destructive hover:underline">Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Team View */}
      {view === 'team' && Object.entries(teamGroups).map(([teamName, members]) => {
        const expanded = expandedTeams.has(teamName);
        const checkedIn = members.filter(m => m.is_present).length;
        return (
          <div key={teamName} className="glass rounded-xl mb-4 overflow-hidden">
            <button
              onClick={() => { const n = new Set(expandedTeams); expanded ? n.delete(teamName) : n.add(teamName); setExpandedTeams(n); }}
              className="w-full flex items-center justify-between p-5 hover:bg-muted/10 transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="text-muted-foreground">{expanded ? '▼' : '▶'}</span>
                <span className="font-display font-bold text-foreground uppercase">{teamName}</span>
                <span className="text-sm text-muted-foreground">[{checkedIn}/{members.length}]</span>
                <div className="flex gap-0.5">
                  {members.map((m, i) => (
                    <div key={i} className={`w-3 h-3 rounded-sm ${m.is_present ? 'gradient-purple-bg' : 'bg-muted'}`} />
                  ))}
                </div>
                {checkedIn === members.length && <span className="text-sm">🎉</span>}
              </div>
              <div className="flex gap-2">
                <button onClick={e => { e.stopPropagation(); markTeamPresent(teamName); }} className="text-xs px-3 py-1 rounded-lg bg-success/20 text-success hover:bg-success/30 transition-colors">Mark All Present</button>
              </div>
            </button>
            {expanded && (
              <div className="px-5 pb-5 space-y-2" style={{ animation: 'fadeSlideIn 0.3s ease-out' }}>
                {members.sort((a, b) => a.team_member_number - b.team_member_number).map((m, i) => (
                  <div key={m.id} className={`flex items-center gap-4 p-3 rounded-lg bg-muted/10 ${sectionStyles[Math.min(i, 3)]}`}>
                    <img loading="lazy" src={m.photo_url || '/placeholder.svg'} className="w-10 h-10 rounded-full object-cover border border-border" />
                    <div className="flex-1">
                      <div className="text-sm font-medium text-foreground">{m.is_team_leader && '👑 '}{m.name}</div>
                      <div className="text-xs text-muted-foreground">{m.college} · {m.registration_id}</div>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full ${m.is_present ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                      {m.is_present ? `✅ ${new Date(m.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}` : '⏳ Pending'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {/* College View */}
      {view === 'college' && Object.entries(collegeGroups).sort(([a], [b]) => a.localeCompare(b)).map(([collegeName, members]) => {
        const expanded = expandedTeams.has(collegeName);
        const checkedIn = members.filter(m => m.is_present).length;
        const teams = [...new Set(members.map(m => m.team_name))];
        return (
          <div key={collegeName} className="glass rounded-xl mb-4 overflow-hidden">
            <button
              onClick={() => { const n = new Set(expandedTeams); expanded ? n.delete(collegeName) : n.add(collegeName); setExpandedTeams(n); }}
              className="w-full flex items-center justify-between p-5 hover:bg-muted/10 transition-colors"
            >
              <div className="flex items-center gap-3">
                <span className="text-muted-foreground">{expanded ? '▼' : '▶'}</span>
                <span className="font-display font-bold text-foreground">{collegeName}</span>
                <span className="text-sm text-muted-foreground">[{checkedIn}/{members.length} checked in · {teams.length} team{teams.length !== 1 ? 's' : ''}]</span>
                {checkedIn === members.length && <span className="text-sm">🎉</span>}
              </div>
            </button>
            {expanded && (
              <div className="px-5 pb-5 space-y-2" style={{ animation: 'fadeSlideIn 0.3s ease-out' }}>
                {members.sort((a, b) => a.team_name.localeCompare(b.team_name) || a.team_member_number - b.team_member_number).map((m) => (
                  <div key={m.id} className="flex items-center gap-4 p-3 rounded-lg bg-muted/10">
                    <img loading="lazy" src={m.photo_url || '/placeholder.svg'} className="w-10 h-10 rounded-full object-cover border border-border" />
                    <div className="flex-1">
                      <div className="text-sm font-medium text-foreground">{m.is_team_leader && '👑 '}{m.name}</div>
                      <div className="text-xs text-muted-foreground">{m.team_name} · {m.registration_id}</div>
                    </div>
                    <span className={`text-xs px-2 py-1 rounded-full ${m.is_present ? 'bg-success/20 text-success' : 'bg-warning/20 text-warning'}`}>
                      {m.is_present ? `✅ ${new Date(m.checked_in_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}` : '⏳ Pending'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {selectedCount > 0 && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 px-6 py-3.5 rounded-2xl border border-primary/40"
          style={{
            background: 'rgba(18,18,32,0.9)',
            backdropFilter: 'blur(12px)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.5), 0 0 0 1px rgba(124,58,237,0.2)',
            animation: 'fadeSlideIn 0.3s ease-out',
          }}
        >
          <span className="text-sm text-foreground font-medium">
            ☑ {selectedCount} {search || filter !== 'all' ? 'filtered ' : ''}participant{selectedCount !== 1 ? 's' : ''} selected
          </span>
          <button
            onClick={deselectAll}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 rounded-lg border border-border/50 hover:border-border"
          >
            Deselect All
          </button>
          <button
            onClick={() => setShowDeleteModal(true)}
            className="flex items-center gap-2 text-sm font-medium text-destructive-foreground px-4 py-2 rounded-xl bg-destructive hover:bg-destructive/90 transition-all"
          >
            <Trash2 size={14} /> Delete Selected
          </button>
        </div>
      )}

      {/* Delete confirmation modal */}
      <AlertDialog open={showDeleteModal} onOpenChange={setShowDeleteModal}>
        <AlertDialogContent className="glass-bright border-primary/30">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-foreground flex items-center gap-2">
              ⚠️ Delete Participants
            </AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">
              You are about to delete <span className="text-foreground font-semibold">{selectedCount}</span> participants.
              This will also remove their team if all members are deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {deleting ? (
            <div className="py-4">
              <div className="h-2 rounded-full bg-muted overflow-hidden mb-2">
                <div
                  className="h-full rounded-full bg-destructive transition-all"
                  style={{ width: `${(deleteProgress.current / Math.max(deleteProgress.total, 1)) * 100}%` }}
                />
              </div>
              <p className="text-xs text-muted-foreground text-center">
                Deleting {deleteProgress.current} / {deleteProgress.total}...
              </p>
            </div>
          ) : (
            <div className="py-2">
              <label className="text-sm text-muted-foreground block mb-2">
                Type <span className="font-mono text-foreground font-bold">DELETE</span> to confirm
              </label>
              <input
                value={deleteConfirmText}
                onChange={e => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple transition-all text-sm font-mono"
                autoFocus
              />
            </div>
          )}

          <AlertDialogFooter>
            {!deleting && (
              <>
                <AlertDialogCancel
                  onClick={() => { setDeleteConfirmText(''); setShowDeleteModal(false); }}
                  className="border-border text-muted-foreground"
                >
                  Cancel
                </AlertDialogCancel>
                <button
                  onClick={handleBulkDelete}
                  disabled={deleteConfirmText !== 'DELETE'}
                  className="flex items-center gap-2 text-sm font-medium text-destructive-foreground px-4 py-2 rounded-xl bg-destructive hover:bg-destructive/90 transition-all disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Trash2 size={14} /> Confirm Delete
                </button>
              </>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Photo Upload Dialog */}
      <Dialog open={!!photoUploadTarget} onOpenChange={(open) => { if (!open) { setPhotoUploadTarget(null); setPhotoFile(null); setPhotoPreview(''); } }}>
        <DialogContent className="glass-bright border-primary/30 max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-foreground">
              📸 {photoUploadTarget?.photo_url && photoUploadTarget.photo_url !== '/placeholder.svg' ? 'Replace' : 'Upload'} Photo — {photoUploadTarget?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground">Team: {photoUploadTarget?.team_name} · {photoUploadTarget?.registration_id}</p>
            
            <div
              onClick={() => photoInputRef.current?.click()}
              className="border-2 border-dashed border-border rounded-xl p-6 text-center cursor-pointer hover:border-primary/50 transition-colors"
            >
              {photoPreview ? (
                <img src={photoPreview} className="w-24 h-24 rounded-full object-cover mx-auto mb-2 border-2 border-primary/40" />
              ) : (
                <div className="w-24 h-24 rounded-full bg-muted/30 flex items-center justify-center mx-auto mb-2">
                  <Camera size={24} className="text-muted-foreground" />
                </div>
              )}
              <p className="text-sm text-muted-foreground">{photoPreview ? 'Click to change' : 'Click to select photo'}</p>
              <p className="text-xs text-muted-foreground mt-1">Clear face, simple background, JPG/PNG under 5MB</p>
            </div>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 5 * 1024 * 1024) { toast.error('Photo must be under 5MB'); return; }
                setPhotoFile(file);
                setPhotoPreview(URL.createObjectURL(file));
              }}
            />
          </div>
          <DialogFooter>
            <button
              onClick={() => { setPhotoUploadTarget(null); setPhotoFile(null); setPhotoPreview(''); }}
              className="px-4 py-2 rounded-xl border border-border text-muted-foreground text-sm"
            >Cancel</button>
            <button
              onClick={handlePhotoUpload}
              disabled={!photoFile || uploading}
              className="px-4 py-2 rounded-xl gradient-purple-bg text-primary-foreground text-sm font-semibold btn-glow disabled:opacity-50"
            >
              {uploading ? '⏳ Uploading...' : '📸 Upload & Process Face'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Member to Team Dialog */}
      <Dialog open={showAddMember} onOpenChange={(open) => { if (!open) { setShowAddMember(false); setNewMember({ name: '', email: '', phone: '', college: '' }); setNewMemberPhoto(null); setNewMemberPhotoPreview(''); } }}>
        <DialogContent className="glass-bright border-primary/30 max-w-md">
          <DialogHeader>
            <DialogTitle className="text-foreground">👤 Add Member to Existing Team</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Select Team *</label>
              <select
                value={addMemberTeam}
                onChange={(e) => setAddMemberTeam(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple text-sm"
              >
                <option value="">Choose a team...</option>
                {teamNames.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Name *</label>
              <input value={newMember.name} onChange={(e) => setNewMember(p => ({ ...p, name: e.target.value }))} placeholder="Member name" className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Email</label>
                <input value={newMember.email} onChange={(e) => setNewMember(p => ({ ...p, email: e.target.value }))} placeholder="Email" className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple text-sm" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground block mb-1">Phone</label>
                <input value={newMember.phone} onChange={(e) => setNewMember(p => ({ ...p, phone: e.target.value }))} placeholder="Phone" className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple text-sm" />
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">College (leave blank to use team's college)</label>
              <input value={newMember.college} onChange={(e) => setNewMember(p => ({ ...p, college: e.target.value }))} placeholder="College name" className="w-full px-4 py-2.5 rounded-xl bg-background border border-border text-foreground focus-purple text-sm" />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Photo</label>
              <div
                onClick={() => newMemberPhotoRef.current?.click()}
                className="border-2 border-dashed border-border rounded-xl p-4 text-center cursor-pointer hover:border-primary/50 transition-colors"
              >
                {newMemberPhotoPreview ? (
                  <img src={newMemberPhotoPreview} className="w-16 h-16 rounded-full object-cover mx-auto mb-1 border-2 border-primary/40" />
                ) : (
                  <Camera size={20} className="text-muted-foreground mx-auto mb-1" />
                )}
                <p className="text-xs text-muted-foreground">{newMemberPhotoPreview ? 'Click to change' : 'Click to upload photo'}</p>
              </div>
              <input
                ref={newMemberPhotoRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > 5 * 1024 * 1024) { toast.error('Photo must be under 5MB'); return; }
                  setNewMemberPhoto(file);
                  setNewMemberPhotoPreview(URL.createObjectURL(file));
                }}
              />
            </div>
          </div>
          <DialogFooter>
            <button
              onClick={() => { setShowAddMember(false); setNewMember({ name: '', email: '', phone: '', college: '' }); setNewMemberPhoto(null); setNewMemberPhotoPreview(''); }}
              className="px-4 py-2 rounded-xl border border-border text-muted-foreground text-sm"
            >Cancel</button>
            <button
              onClick={handleAddMember}
              disabled={!addMemberTeam || !newMember.name.trim() || addingMember}
              className="px-4 py-2 rounded-xl gradient-purple-bg text-primary-foreground text-sm font-semibold btn-glow disabled:opacity-50"
            >
              {addingMember ? '⏳ Adding...' : '➕ Add Member'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminParticipants;
