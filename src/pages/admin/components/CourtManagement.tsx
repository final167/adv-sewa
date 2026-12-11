import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Plus, Edit, Building2 } from 'lucide-react';
import { backend } from '@/integrations/firebase/backend';
import { toast } from 'sonner';
import { useAdminGate } from '@/components/admin/AdminPasswordGate';
import { useQueryClient } from '@tanstack/react-query';
import { useCourtTypes, courtTypeLabel, slugifyCourtType, COURT_TYPES_KEY } from '@/lib/courtTypes';
import { logActivity } from '@/lib/activityLog';

export interface Court {
  id: string;
  name: string;
  code: string | null;
  court_type: string | null;
  address: string | null;
  is_active: boolean;
  work_type_ids?: string[] | null;
}

interface CourtManagementProps {
  courts: Court[];
  workTypes: { id: string; name: string; is_active: boolean }[];
  onRefresh: () => void;
}

const emptyForm = { name: '', code: '', court_type: 'district_court', address: '', is_active: true, work_type_ids: [] as string[] };

export function CourtManagement({ courts, workTypes, onRefresh }: CourtManagementProps) {
  const { confirmAdmin, gateDialog } = useAdminGate();
  const queryClient = useQueryClient();
  const { data: courtTypes } = useCourtTypes(true);
  const [typeDialogOpen, setTypeDialogOpen] = useState(false);
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);
  const [typeName, setTypeName] = useState('');
  const [typeSaving, setTypeSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Court | null>(null);
  const [formData, setFormData] = useState(emptyForm);

  const resetForm = () => { setFormData(emptyForm); setEditing(null); };

  const openEdit = (court: Court) => {
    setEditing(court);
    setFormData({
      name: court.name,
      code: court.code || '',
      court_type: court.court_type || 'district_court',
      address: court.address || '',
      is_active: court.is_active,
      work_type_ids: court.work_type_ids ?? [],
    });
    setDialogOpen(true);
  };

  const saveType = async () => {
    const name = typeName.trim();
    if (!name) { toast.error('Type name is required'); return; }
    if (!(await confirmAdmin())) return;
    setTypeSaving(true);
    try {
      if (editingTypeId) {
        const { error } = await backend.from('court_types').update({ name }).eq('id', editingTypeId);
        if (error) throw error;
        void logActivity('court_type_renamed', `Court type renamed to "${name}"`, { type: 'court_type', id: editingTypeId });
      } else {
        const id = slugifyCourtType(name);
        if (!id) { toast.error('Please use letters or numbers in the name'); return; }
        if (courtTypes?.some(t => t.id === id)) { toast.error('This court type already exists'); return; }
        const { error } = await backend.from('court_types').insert({
          id, name, is_active: true, sort_order: (courtTypes?.length ?? 0) + 1,
        });
        if (error) throw error;
        void logActivity('court_type_added', `Court type "${name}" added`, { type: 'court_type', id });
      }
      toast.success('Court type saved');
      setTypeDialogOpen(false);
      setEditingTypeId(null);
      setTypeName('');
      await queryClient.invalidateQueries({ queryKey: COURT_TYPES_KEY });
    } catch {
      toast.error('Could not save court type');
    } finally {
      setTypeSaving(false);
    }
  };

  const toggleType = async (id: string, name: string, active: boolean) => {
    if (!(await confirmAdmin())) return;
    try {
      const { error } = await backend.from('court_types').update({ is_active: !active }).eq('id', id);
      if (error) throw error;
      void logActivity('court_type_toggled', `Court type "${name}" ${active ? 'disabled' : 'enabled'}`, { type: 'court_type', id });
      await queryClient.invalidateQueries({ queryKey: COURT_TYPES_KEY });
    } catch {
      toast.error('Could not update court type');
    }
  };

  const handleSubmit = async () => {
    if (!formData.name.trim()) { toast.error('Court name is required'); return; }
    if (!(await confirmAdmin())) return;
    setLoading(true);
    try {
      const data = {
        name: formData.name.trim(),
        code: formData.code.trim() || null,
        court_type: formData.court_type,
        address: formData.address.trim() || null,
        is_active: formData.is_active,
        work_type_ids: formData.work_type_ids,
      };
      if (editing) {
        const { error } = await backend.from('courts').update(data).eq('id', editing.id);
        if (error) throw error;
        void logActivity('court_updated', `Court "${formData.name.trim()}" updated`, { type: 'court', id: editing.id });
        toast.success('Court updated');
      } else {
        const { error } = await backend.from('courts').insert([data]);
        if (error) throw error;
        void logActivity('court_added', `Court "${formData.name.trim()}" added`, { type: 'court' });
        toast.success('Court added');
      }
      setDialogOpen(false);
      resetForm();
      onRefresh();
    } catch {
      toast.error('Failed to save court');
    } finally {
      setLoading(false);
    }
  };

  const toggleActive = async (court: Court) => {
    if (!(await confirmAdmin())) return;
    try {
      const { error } = await backend.from('courts').update({ is_active: !court.is_active }).eq('id', court.id);
      if (error) throw error;
      void logActivity('court_toggled', `Court "${court.name}" ${court.is_active ? 'disabled' : 'enabled'}`, { type: 'court', id: court.id });
      toast.success(`Court ${court.is_active ? 'disabled' : 'enabled'}`);
      onRefresh();
    } catch {
      toast.error('Failed to update court');
    }
  };

  return (
    <div className="space-y-4">
      {gateDialog}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg">Court types</CardTitle>
          <Button size="sm" onClick={() => { setEditingTypeId(null); setTypeName(''); setTypeDialogOpen(true); }}>
            <Plus className="w-4 h-4 mr-1" />Add
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Advocates first pick a court type (for example Supreme Court, High Court, District Court, NCLT), then a court of that type.
          </p>
          {courtTypes?.map(t => (
            <div key={t.id} className={`flex items-center justify-between p-2 rounded-lg border ${t.is_active === false ? 'opacity-60' : ''}`}>
              <span className="font-medium text-sm">{t.name}</span>
              <div className="flex items-center gap-1">
                <Button size="icon" variant="ghost" onClick={() => { setEditingTypeId(t.id); setTypeName(t.name); setTypeDialogOpen(true); }}>
                  <Edit className="w-4 h-4" />
                </Button>
                <Switch checked={t.is_active !== false} onCheckedChange={() => toggleType(t.id, t.name, t.is_active !== false)} />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={typeDialogOpen} onOpenChange={setTypeDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingTypeId ? 'Rename court type' : 'Add court type'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div>
              <Label htmlFor="court_type_name">Name</Label>
              <Input id="court_type_name" value={typeName} onChange={(e) => setTypeName(e.target.value)} placeholder="e.g. Tribunal" />
            </div>
            <Button className="w-full" onClick={saveType} disabled={typeSaving}>Save</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg">Courts</CardTitle>
          <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetForm(); }}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="w-4 h-4 mr-1" />Add</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editing ? 'Edit Court' : 'Add Court'}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <Label htmlFor="court_name">Name *</Label>
                  <Input id="court_name" value={formData.name}
                    onChange={(e) => setFormData(p => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Saket District Court" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="court_code">Short code</Label>
                    <Input id="court_code" value={formData.code}
                      onChange={(e) => setFormData(p => ({ ...p, code: e.target.value }))}
                      placeholder="e.g. SDC" />
                  </div>
                  <div>
                    <Label>Type</Label>
                    <Select value={formData.court_type} onValueChange={(v) => setFormData(p => ({ ...p, court_type: v }))}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {courtTypes?.filter(t => t.is_active !== false || t.id === formData.court_type).map(t => (
                          <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label htmlFor="court_address">Address</Label>
                  <Input id="court_address" value={formData.address}
                    onChange={(e) => setFormData(p => ({ ...p, address: e.target.value }))}
                    placeholder="Area, city" />
                </div>
                <div>
                  <Label>Work types offered at this court</Label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {workTypes.filter(w => w.is_active).map(w => {
                      const on = formData.work_type_ids.includes(w.id);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setFormData(p => ({
                            ...p,
                            work_type_ids: on ? p.work_type_ids.filter(x => x !== w.id) : [...p.work_type_ids, w.id],
                          }))}
                          className={`px-3 py-1 rounded-full border text-sm ${on ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-foreground'}`}
                        >
                          {w.name}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Tap to choose. If none is chosen, this court shows the work types set for its court type.
                  </p>
                </div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="court_active">Active (advocates can pick it)</Label>
                  <Switch id="court_active" checked={formData.is_active}
                    onCheckedChange={(checked) => setFormData(p => ({ ...p, is_active: checked }))} />
                </div>
                <Button className="w-full" onClick={handleSubmit} disabled={loading}>
                  {editing ? 'Update' : 'Add court'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          {courts.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No courts yet. Tap Add.</p>
          ) : (
            <div className="space-y-3">
              {courts.map(court => (
                <div key={court.id}
                  className={`p-3 rounded-lg border ${court.is_active ? 'bg-card' : 'bg-muted/50 opacity-60'}`}>
                  <div className="flex justify-between items-start">
                    <div className="min-w-0">
                      <h4 className="font-medium flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-muted-foreground shrink-0" />
                        <span className="truncate">{court.name}</span>
                        {court.code && <span className="text-xs text-muted-foreground">({court.code})</span>}
                      </h4>
                      <p className="text-sm text-muted-foreground">
                        {courtTypeLabel(courtTypes, court.court_type)}
                        {court.address ? ` • ${court.address}` : ''}
                        {court.work_type_ids?.length ? ` • ${court.work_type_ids.length} work types` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="icon" variant="ghost" onClick={() => openEdit(court)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Switch checked={court.is_active} onCheckedChange={() => toggleActive(court)} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
