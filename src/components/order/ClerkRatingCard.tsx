import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Star } from 'lucide-react';
import { toast } from 'sonner';
import { backend } from '@/integrations/firebase/backend';

const RATEABLE = ['work_completed', 'under_review', 'order_closed', 'completed', 'payment_received', 'payment_initiated'];

interface ClerkRatingCardProps {
  orderId: string;
  advocateId: string;
  clerkId: string | null;
  status: string;
}

export function ClerkRatingCard({ orderId, advocateId, clerkId, status }: ClerkRatingCardProps) {
  const queryClient = useQueryClient();
  const [stars, setStars] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);

  const visible = !!clerkId && RATEABLE.includes(status);

  const { data: existing, isLoading } = useQuery({
    queryKey: ['order-rating', orderId],
    queryFn: async () => {
      const { data, error } = await backend.from('order_ratings').select('*').eq('order_id', orderId).maybeSingle();
      if (error) throw error;
      return data as { rating: number; feedback: string | null } | null;
    },
    enabled: visible,
  });

  if (!visible || isLoading) return null;

  const submit = async () => {
    if (stars < 1 || saving) return;
    setSaving(true);
    try {
      const { error } = await backend.from('order_ratings').insert({
        id: orderId, // one rating per order
        order_id: orderId,
        advocate_id: advocateId,
        clerk_id: clerkId,
        rating: stars,
        feedback: feedback.trim() || null,
        created_at: new Date().toISOString(),
      });
      if (error) throw error;
      toast.success('Thank you for your feedback');
      await queryClient.invalidateQueries({ queryKey: ['order-rating', orderId] });
    } catch {
      toast.error('Could not save your rating. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (existing) {
    return (
      <Card>
        <CardContent className="py-4 flex items-center justify-between">
          <p className="text-sm font-medium">Your rating for the clerk</p>
          <div className="flex gap-0.5" aria-label={`${existing.rating} out of 5 stars`}>
            {[1, 2, 3, 4, 5].map(n => (
              <Star key={n} className={`w-4 h-4 ${n <= existing.rating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40'}`} />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">How was the clerk's work?</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} type="button" aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setStars(n)} className="p-1">
              <Star className={`w-7 h-7 ${n <= stars ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40'}`} />
            </button>
          ))}
        </div>
        <Textarea
          id="clerk-feedback"
          placeholder="Anything to add? (optional)"
          value={feedback}
          maxLength={500}
          onChange={(e) => setFeedback(e.target.value)}
          rows={2}
        />
        <Button className="w-full" onClick={submit} disabled={stars < 1 || saving}>
          {saving && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
          Submit rating
        </Button>
      </CardContent>
    </Card>
  );
}
