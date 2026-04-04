import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Phone, AlertCircle } from 'lucide-react';

export function UrgentSupportMessage() {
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
  });

  const handleCall = () => {
    if (phoneNumber) {
      window.location.href = `tel:+91${phoneNumber}`;
    }
  };

  return (
    <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl space-y-2">
      <div className="flex items-start gap-2">
        <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
          If you have very urgent work, you can contact customer care for faster payment verification and quick order processing.
        </p>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="w-full border-amber-300 text-amber-700 hover:bg-amber-100 dark:border-amber-700 dark:text-amber-300"
        onClick={handleCall}
        disabled={!phoneNumber}
      >
        <Phone className="w-3.5 h-3.5 mr-1.5" />
        Call Now
      </Button>
    </div>
  );
}
