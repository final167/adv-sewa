import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { CreditCard, Building2, QrCode, Percent, Save } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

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
  const [settings, setSettings] = useState<Record<string, string>>({
    upi_id: '',
    bank_name: '',
    account_number: '',
    ifsc_code: '',
    account_holder: '',
    qr_code_url: '',
    commission_percent: '18'
  });

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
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

  const handleSave = async () => {
    setSaving(true);
    try {
      // Update each setting
      for (const [key, value] of Object.entries(settings)) {
        const { error } = await supabase
          .from('payment_settings')
          .update({ setting_value: value })
          .eq('setting_key', key);

        if (error) throw error;
      }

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

      {/* UPI Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <CreditCard className="w-5 h-5" />
            UPI Payment
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="upi_id">UPI ID</Label>
            <Input
              id="upi_id"
              value={settings.upi_id}
              onChange={(e) => updateSetting('upi_id', e.target.value)}
              placeholder="example@upi"
            />
          </div>
          <div>
            <Label htmlFor="qr_code_url">QR Code URL</Label>
            <Input
              id="qr_code_url"
              value={settings.qr_code_url}
              onChange={(e) => updateSetting('qr_code_url', e.target.value)}
              placeholder="https://..."
            />
            <p className="text-xs text-muted-foreground mt-1">
              URL to your payment QR code image
            </p>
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
