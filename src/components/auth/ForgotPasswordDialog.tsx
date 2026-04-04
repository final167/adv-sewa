import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { KeyRound, Phone, Headphones } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface ForgotPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ForgotPasswordDialog({
  open,
  onOpenChange,
}: ForgotPasswordDialogProps) {
  const { data: phoneNumber } = useQuery({
    queryKey: ['customer-care-phone'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('payment_settings')
        .select('setting_value')
        .eq('setting_key', 'customer_care_phone')
        .maybeSingle();
      if (error) throw error;
      return data?.setting_value || '';
    },
    enabled: open,
  });

  const handleCall = () => {
    if (phoneNumber) {
      window.location.href = `tel:+91${phoneNumber}`;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="w-5 h-5" />
            Reset Password
          </DialogTitle>
          <DialogDescription>
            Contact customer care for password assistance
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="text-center space-y-4">
            <div className="w-16 h-16 mx-auto bg-primary/10 rounded-full flex items-center justify-center">
              <Headphones className="w-8 h-8 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              If you have forgotten your password, please contact customer care for assistance.
            </p>
            {phoneNumber && (
              <p className="text-sm text-muted-foreground">
                Customer Care: <span className="font-medium">+91 {phoneNumber}</span>
              </p>
            )}
            <Button
              onClick={handleCall}
              disabled={!phoneNumber}
              className="w-full rounded-full h-12 text-base font-medium active:scale-[0.97] transition-transform"
            >
              <Phone className="w-4 h-4 mr-2" />
              Call Now
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
