import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Phone, Headphones } from 'lucide-react';

export function CustomerCarePhone() {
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

  if (!phoneNumber) return null;

  const handleCall = () => {
    window.location.href = `tel:+91${phoneNumber}`;
  };

  return (
    <Card className="border-primary/20 bg-primary/5">
      <CardContent className="py-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-primary/10 rounded-full">
              <Headphones className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="text-sm font-medium">Need Help?</p>
              <p className="text-xs text-muted-foreground">+91 {phoneNumber}</p>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={handleCall}>
            <Phone className="w-4 h-4 mr-1" />
            Call
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground mt-2">For assistance and coordination support only. Legal advice is not provided.</p>
      </CardContent>
    </Card>
  );
}
