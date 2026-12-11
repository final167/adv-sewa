import { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CreditCard, Building2, QrCode, Percent, Save, Upload, Loader2, Trash2, Phone } from 'lucide-react';
import { backend } from '@/integrations/firebase/backend';
import { toast } from 'sonner';
import { useAdminGate } from '@/components/admin/AdminPasswordGate';
import { logActivity } from '@/lib/activityLog';

interface PaymentSetting {
  id: string;
  setting_key: string;
  setting_value: string;
}

interface PaymentSettingsProps {
  onRefresh: () => void;
}

export function PaymentSettings({ onRefresh }: PaymentSettingsProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const { confirmAdmin, gateDialog } = useAdminGate();
  const [uploadingQr, setUploadingQr] = useState(false);
  const [settings, setSettings] = useState<Record<string, string>>({
    upi_id: '',
    bank_name: '',
    account_number: '',
    ifsc_code: '',
    account_holder: '',
    qr_code_url: '',
    commission_percent: '18',
    customer_care_phone: ''
  });
  const qrInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const { data, error } = await backend
        .from('payment_settings')
        .select('*');

      if (error) throw error;

      if (data) {
        const settingsMap: Record<string, string> = {};
        data.forEach((s: PaymentSetting) => {
          settingsMap[s.setting_key] = s.setting_value;
        });
        setSettings(prev => ({ ...prev, ...settingsMap }));
      }
    } catch (error) {
      console.error('Error fetching settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('Please upload an image file');
      return;
    }
    if (!(await confirmAdmin())) return;

    setUploadingQr(true);
    try {
      // Delete existing QR if any
      if (settings.qr_code_url) {
        const existingPath = settings.qr_code_url.split('/admin-assets/')[1];
        if (existingPath) {
          await backend.storage.from('admin-assets').remove([existingPath]);
        }
      }

      // Upload new QR
      const fileExt = file.name.split('.').pop();
      const filePath = `qr-code.${fileExt}`;

      const { error: uploadError } = await backend.storage
        .from('admin-assets')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = backend.storage
        .from('admin-assets')
        .getPublicUrl(filePath);

      // Add cache buster to force reload
      // Images are stored inline (data URL), so no cache-buster suffix.
      const urlWithCacheBuster = publicUrl;

      // Update in payment_settings
      const { error: updateError } = await backend
        .from('payment_settings')
        .update({ setting_value: urlWithCacheBuster })
        .eq('setting_key', 'qr_code_url');

      if (updateError) throw updateError;

      setSettings(prev => ({ ...prev, qr_code_url: urlWithCacheBuster }));
      toast.success('QR Code uploaded successfully');
    } catch (error) {
      toast.error('Failed to upload QR code');
      console.error(error);
    } finally {
      setUploadingQr(false);
      if (qrInputRef.current) qrInputRef.current.value = '';
    }
  };

  const handleRemoveQr = async () => {
    if (!(await confirmAdmin())) return;
    setUploadingQr(true);
    try {
      // Remove from storage
      if (settings.qr_code_url) {
        const existingPath = settings.qr_code_url.split('/admin-assets/')[1]?.split('?')[0];
        if (existingPath) {
          await backend.storage.from('admin-assets').remove([existingPath]);
        }
      }

      // Update in payment_settings
      const { error } = await backend
        .from('payment_settings')
        .update({ setting_value: '' })
        .eq('setting_key', 'qr_code_url');

      if (error) throw error;

      setSettings(prev => ({ ...prev, qr_code_url: '' }));
      toast.success('QR Code removed');
    } catch (error) {
      toast.error('Failed to remove QR code');
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSave = async () => {
    if (!(await confirmAdmin())) return;
    setSaving(true);
    try {
      // Update each setting except qr_code_url (handled separately)
      for (const [key, value] of Object.entries(settings)) {
        if (key === 'qr_code_url') continue; // QR is handled via upload
        const { error } = await backend
          .from('payment_settings')
          .update({ setting_value: value })
          .eq('setting_key', key);

        if (error) throw error;
      }

      void logActivity('payment_settings_saved', 'Payment settings saved (UPI, bank, commission or phone)', { type: 'payment_settings' });
      toast.success('Payment settings saved');
      onRefresh();
    } catch (error) {
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const updateSetting = (key: string, value: string) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          Loading settings...
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {gateDialog}
      {/* Customer Care Phone */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Phone className="w-5 h-5" />
            Customer Care
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <Label htmlFor="customer_care_phone">Phone Number (10 digits)</Label>
            <Input
              id="customer_care_phone"
              type="tel"
              value={settings.customer_care_phone}
              onChange={(e) => updateSetting('customer_care_phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="9876543210"
              maxLength={10}
            />
            <p className="text-xs text-muted-foreground">
              This number will be shown to advocates and clerks for support
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Commission Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Percent className="w-5 h-5" />
            Commission Settings
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <Label htmlFor="commission">Platform Commission (%)</Label>
            <Input
              id="commission"
              type="number"
              min="0"
              max="100"
              value={settings.commission_percent}
              onChange={(e) => updateSetting('commission_percent', e.target.value)}
              placeholder="18"
            />
            <p className="text-xs text-muted-foreground">
              Commission deducted from each order payment
            </p>
          </div>
        </CardContent>
      </Card>

      {/* QR Code Upload */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <QrCode className="w-5 h-5" />
            Payment QR Code
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <input
            type="file"
            ref={qrInputRef}
            accept="image/*"
            onChange={handleQrUpload}
            className="hidden"
          />

          {settings.qr_code_url ? (
            <div className="space-y-3">
              <div className="flex justify-center">
                <img 
                  src={settings.qr_code_url} 
                  alt="Payment QR Code" 
                  className="w-48 h-48 object-contain rounded-lg border bg-white"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => qrInputRef.current?.click()}
                  disabled={uploadingQr}
                >
                  {uploadingQr ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4 mr-2" />
                  )}
                  Replace QR
                </Button>
                <Button
                  variant="destructive"
                  onClick={handleRemoveQr}
                  disabled={uploadingQr}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="text-center py-6 border-2 border-dashed rounded-lg">
              <QrCode className="w-10 h-10 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground mb-3">No QR code uploaded</p>
              <Button
                variant="outline"
                onClick={() => qrInputRef.current?.click()}
                disabled={uploadingQr}
              >
                {uploadingQr ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4 mr-2" />
                )}
                Upload QR Code
              </Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground text-center">
            This QR code will be shown to advocates for payment
          </p>
        </CardContent>
      </Card>

      {/* UPI Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <CreditCard className="w-5 h-5" />
            UPI Payment
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div>
            <Label htmlFor="upi_id">UPI ID</Label>
            <Input
              id="upi_id"
              value={settings.upi_id}
              onChange={(e) => updateSetting('upi_id', e.target.value)}
              placeholder="example@upi"
            />
          </div>
        </CardContent>
      </Card>

      {/* Bank Details */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Building2 className="w-5 h-5" />
            Bank Transfer
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="account_holder">Account Holder Name</Label>
            <Input
              id="account_holder"
              value={settings.account_holder}
              onChange={(e) => updateSetting('account_holder', e.target.value)}
              placeholder="Full name as per bank"
            />
          </div>
          <div>
            <Label htmlFor="bank_name">Bank Name</Label>
            <Input
              id="bank_name"
              value={settings.bank_name}
              onChange={(e) => updateSetting('bank_name', e.target.value)}
              placeholder="e.g. State Bank of India"
            />
          </div>
          <div>
            <Label htmlFor="account_number">Account Number</Label>
            <Input
              id="account_number"
              value={settings.account_number}
              onChange={(e) => updateSetting('account_number', e.target.value)}
              placeholder="Account number"
            />
          </div>
          <div>
            <Label htmlFor="ifsc_code">IFSC Code</Label>
            <Input
              id="ifsc_code"
              value={settings.ifsc_code}
              onChange={(e) => updateSetting('ifsc_code', e.target.value)}
              placeholder="e.g. SBIN0001234"
            />
          </div>
        </CardContent>
      </Card>

      <Button 
        className="w-full" 
        onClick={handleSave} 
        disabled={saving}
      >
        <Save className="w-4 h-4 mr-2" />
        {saving ? 'Saving...' : 'Save Payment Settings'}
      </Button>
    </div>
  );
}
