import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Plus, Edit, IndianRupee } from 'lucide-react';
import { backend } from '@/integrations/firebase/backend';
import { toast } from 'sonner';
import { useAdminGate } from '@/components/admin/AdminPasswordGate';
import { logActivity } from '@/lib/activityLog';
import { useCourtTypes, courtTypeLabel } from '@/lib/courtTypes';

interface WorkType {
  id: string;
  name: string;
  description: string | null;
  normal_price: number;
  urgent_price: number;
  is_active: boolean;
  court_types?: string[] | null;
}

interface WorkTypeManagementProps {
  workTypes: WorkType[];
  onRefresh: () => void;
}

export function WorkTypeManagement({ workTypes, onRefresh }: WorkTypeManagementProps) {
  const [loading, setLoading] = useState(false);
  const { confirmAdmin, gateDialog } = useAdminGate();
  const { data: courtTypes } = useCourtTypes(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingType, setEditingType] = useState<WorkType | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    normal_price: '',
    urgent_price: '',
    is_active: true,
    court_types: [] as string[]
  });

  const resetForm = () => {
    setFormData({
      name: '',
      description: '',
      normal_price: '',
      urgent_price: '',
      is_active: true,
      court_types: []
    });
    setEditingType(null);
  };

  const openEditDialog = (workType: WorkType) => {
    setEditingType(workType);
    setFormData({
      name: workType.name,
      description: workType.description || '',
      normal_price: workType.normal_price.toString(),
      urgent_price: workType.urgent_price.toString(),
      is_active: workType.is_active,
      court_types: workType.court_types ?? []
    });
    setDialogOpen(true);
  };

  const handleSubmit = async () => {
    if (!formData.name.trim()) {
      toast.error('Name is required');
      return;
    }
    if (!(await confirmAdmin())) return;

    setLoading(true);
    try {
      const data = {
        name: formData.name.trim(),
        description: formData.description.trim() || null,
        normal_price: parseFloat(formData.normal_price) || 0,
        urgent_price: parseFloat(formData.urgent_price) || 0,
        is_active: formData.is_active,
        court_types: formData.court_types
      };

      if (editingType) {
        const { error } = await backend
          .from('work_types')
          .update(data)
          .eq('id', editingType.id);

        if (error) throw error;
        void logActivity('work_type_updated', `Work type "${formData.name.trim()}" updated`, { type: 'work_type', id: editingType.id });
        toast.success('Work type updated');
      } else {
        const { error } = await backend
          .from('work_types')
          .insert([data]);

        if (error) throw error;
        void logActivity('work_type_added', `Work type "${formData.name.trim()}" added`, { type: 'work_type' });
        toast.success('Work type created');
      }

      setDialogOpen(false);
      resetForm();
      onRefresh();
    } catch (error) {
      toast.error('Failed to save work type');
    } finally {
      setLoading(false);
    }
  };

  const toggleActive = async (workType: WorkType) => {
    if (!(await confirmAdmin())) return;
    try {
      const { error } = await backend
        .from('work_types')
        .update({ is_active: !workType.is_active })
        .eq('id', workType.id);

      if (error) throw error;
      void logActivity('work_type_toggled', `Work type "${workType.name}" ${workType.is_active ? 'disabled' : 'enabled'}`, { type: 'work_type', id: workType.id });
      toast.success(`Work type ${workType.is_active ? 'disabled' : 'enabled'}`);
      onRefresh();
    } catch (error) {
      toast.error('Failed to update status');
    }
  };

  return (
    <div className="space-y-4">
      {gateDialog}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-lg">Work Types & Pricing</CardTitle>
          <Dialog open={dialogOpen} onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open) resetForm();
          }}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="w-4 h-4 mr-1" />
                Add
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {editingType ? 'Edit Work Type' : 'Add Work Type'}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div>
                  <Label htmlFor="name">Name *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Case Filing"
                  />
                </div>

                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Brief description of this work type"
                    rows={2}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="normal_price">Normal Price (₹)</Label>
                    <Input
                      id="normal_price"
                      type="number"
                      value={formData.normal_price}
                      onChange={(e) => setFormData(prev => ({ ...prev, normal_price: e.target.value }))}
                      placeholder="0"
                    />
                  </div>
                  <div>
                    <Label htmlFor="urgent_price">Urgent Price (₹)</Label>
                    <Input
                      id="urgent_price"
                      type="number"
                      value={formData.urgent_price}
                      onChange={(e) => setFormData(prev => ({ ...prev, urgent_price: e.target.value }))}
                      placeholder="0"
                    />
                  </div>
                </div>

                <div>
                  <Label>Shown for these court types</Label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {courtTypes?.map(t => {
                      const on = formData.court_types.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setFormData(prev => ({
                            ...prev,
                            court_types: on ? prev.court_types.filter(x => x !== t.id) : [...prev.court_types, t.id],
                          }))}
                          className={`px-3 py-1 rounded-full border text-sm ${on ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-foreground'}`}
                        >
                          {t.name}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Tap to choose. If none is chosen, this work shows for every court type.
                  </p>
                </div>

                <div className="flex items-center justify-between">
                  <Label htmlFor="is_active">Active</Label>
                  <Switch
                    id="is_active"
                    checked={formData.is_active}
                    onCheckedChange={(checked) => setFormData(prev => ({ ...prev, is_active: checked }))}
                  />
                </div>

                <Button
                  className="w-full"
                  onClick={handleSubmit}
                  disabled={loading}
                >
                  {editingType ? 'Update' : 'Create'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          {workTypes.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">
              No work types configured
            </p>
          ) : (
            <div className="space-y-3">
              {workTypes.map(workType => (
                <div
                  key={workType.id}
                  className={`p-3 rounded-lg border ${
                    workType.is_active ? 'bg-card' : 'bg-muted/50 opacity-60'
                  }`}
                >
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h4 className="font-medium">{workType.name}</h4>
                      {workType.description && (
                        <p className="text-sm text-muted-foreground">
                          {workType.description}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        For: {workType.court_types?.length ? workType.court_types.map(k => courtTypeLabel(courtTypes, k)).join(', ') : 'All court types'}
                      </p>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => openEditDialog(workType)}
                    >
                      <Edit className="w-4 h-4" />
                    </Button>
                  </div>

                  <div className="flex items-center justify-between">
                    <div className="flex gap-4 text-sm">
                      <span className="flex items-center gap-1">
                        <IndianRupee className="w-3 h-3" />
                        Normal: ₹{workType.normal_price}
                      </span>
                      <span className="flex items-center gap-1 text-destructive">
                        <IndianRupee className="w-3 h-3" />
                        Urgent: ₹{workType.urgent_price}
                      </span>
                    </div>
                    <Switch
                      checked={workType.is_active}
                      onCheckedChange={() => toggleActive(workType)}
                    />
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
