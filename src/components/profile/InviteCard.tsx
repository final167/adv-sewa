import { useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Copy, Share2 } from 'lucide-react';
import { db } from '@/integrations/firebase/config';
import { backend } from '@/integrations/firebase/backend';
import { useAuth } from '@/hooks/useAuth';
import { inviteLink, inviteMessage, makeReferralCode } from '@/lib/referral';

/** "Invite a colleague": shows the user's own invite code and a WhatsApp share button. */
export function InviteCard() {
  const { user } = useAuth();
  const [code, setCode] = useState('');
  // First-order discount = the platform commission %, so the message always matches the app
  const [percent, setPercent] = useState(20);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await backend.from('payment_settings').select('setting_value').eq('setting_key', 'commission_percent').maybeSingle();
        const n = Math.round(parseFloat(data?.setting_value ?? ''));
        if (Number.isFinite(n) && n > 0) setPercent(n);
      } catch { /* keep default */ }
    })();
  }, []);

  useEffect(() => {
    if (!user?.id || !db) return;
    let cancelled = false;
    (async () => {
      try {
        const ref = doc(db!, 'users', user.id);
        const snap = await getDoc(ref);
        let c = (snap.data()?.referralCode as string | undefined) || '';
        if (!c) {
          // Accounts created before invite codes existed get one the first time they open this card
          c = makeReferralCode(user.id);
          await setDoc(ref, { referralCode: c }, { merge: true });
        }
        if (!cancelled) setCode(c);
      } catch {
        if (!cancelled) setCode(makeReferralCode(user.id));
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id]);

  if (!code) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteMessage(code, percent));
      toast.success('Invite message copied');
    } catch {
      toast.error('Could not copy. Please share the code manually.');
    }
  };
  const whatsapp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(inviteMessage(code, percent))}`, '_blank', 'noopener');
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Invite a colleague</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="text-xs text-muted-foreground space-y-1.5">
          <p><span className="font-medium text-foreground">How it works</span></p>
          <p>1. Share your code or link. Your colleague signs up with it.</p>
          <p>2. They get {percent}% off their first order (after their profile is verified).</p>
          <p>3. When their first order payment is verified by Adv Sewa, you get a notification.</p>
          <p>4. Your reward: ₹100 by UPI, or a free order. The Adv Sewa team will choose and contact you on your registered number to send it.</p>
          <p>One reward per invited person. Rewards are given only after the payment is verified.</p>
        </div>
        <div className="rounded-xl border bg-muted/40 px-3 py-2 flex items-center justify-between">
          <span className="font-mono font-semibold tracking-wider text-lg">{code}</span>
          <span className="text-[11px] text-muted-foreground truncate max-w-[55%]">{inviteLink(code)}</span>
        </div>
        <div className="flex gap-2">
          <Button size="sm" className="flex-1" onClick={whatsapp}><Share2 className="w-4 h-4 mr-1" /> WhatsApp</Button>
          <Button size="sm" variant="outline" className="flex-1" onClick={copy}><Copy className="w-4 h-4 mr-1" /> Copy</Button>
        </div>
      </CardContent>
    </Card>
  );
}
