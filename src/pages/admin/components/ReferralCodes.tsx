import { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlertTriangle, Copy, Loader2, RefreshCw } from 'lucide-react';
import { db } from '@/integrations/firebase/config';
import { normalizeReferralCode } from '@/lib/referral';
import { PAID_BY_ADVOCATE, inr } from '@/lib/orderMoney';
import { notifyUser } from '@/integrations/firebase/backend';
import { logActivity } from '@/lib/activityLog';

interface UserDoc { fullName?: string; mobileNumber?: string; contactNumber?: string; role?: string; referralCode?: string; referredBy?: string; createdAt?: { toDate?: () => Date } }
interface Person { uid: string; name: string; phone: string; role: string; code: string }
interface Reward { reward_type: string; amount: number; paid_at?: string; note?: string }
interface Row {
  invitee: Person;
  inviter: Person | null;
  code: string;
  state: 'no_order' | 'in_progress' | 'eligible' | 'rewarded' | 'not_advocate';
  sameContact: boolean;
  reward?: Reward;
  joined: number;
}

// Reward becomes due once the invited advocate's payment is verified (statuses after verification).
const VERIFIED = PAID_BY_ADVOCATE.filter((x) => x !== 'payment_initiated');

const STATE_TEXT: Record<Row['state'], { label: string; cls: string }> = {
  no_order: { label: 'No order yet', cls: 'text-muted-foreground' },
  in_progress: { label: 'Order placed, payment not verified yet', cls: 'text-amber-600' },
  eligible: { label: 'Payment verified: reward due', cls: 'text-green-600 font-medium' },
  rewarded: { label: 'Reward given', cls: 'text-primary' },
  not_advocate: { label: 'Clerk (no order rule): check manually', cls: 'text-muted-foreground' },
};

const toPerson = (uid: string, u: UserDoc): Person => ({
  uid,
  name: u.fullName || 'Unnamed',
  phone: (u.mobileNumber || u.contactNumber || '').trim(),
  role: u.role || '',
  code: u.referralCode || '',
});

export function ReferralCodes() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [rewardType, setRewardType] = useState<Record<string, 'upi' | 'free_order'>>({});
  const [amount, setAmount] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!db) return;
    setLoading(true);
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      const users = new Map<string, UserDoc>();
      usersSnap.docs.forEach((d) => users.set(d.id, d.data() as UserDoc));

      const byCode = new Map<string, string>();
      users.forEach((u, uid) => { if (u.referralCode) byCode.set(u.referralCode, uid); });

      const invited = [...users.entries()].filter(([, u]) => !!u.referredBy);

      const rewardsSnap = await getDocs(collection(db, 'referral_rewards'));
      const rewards = new Map<string, Reward>();
      rewardsSnap.docs.forEach((d) => rewards.set(d.id, d.data() as Reward));

      // Orders of invited advocates (Firestore "in" takes up to 30 ids per query)
      const advocateIds = invited.filter(([, u]) => u.role === 'advocate').map(([uid]) => uid);
      const orderStatus = new Map<string, string[]>();
      for (let i = 0; i < advocateIds.length; i += 30) {
        const snap = await getDocs(query(collection(db, 'orders'), where('advocate_id', 'in', advocateIds.slice(i, i + 30))));
        snap.docs.forEach((d) => {
          const o = d.data() as { advocate_id: string; status: string };
          orderStatus.set(o.advocate_id, [...(orderStatus.get(o.advocate_id) ?? []), o.status]);
        });
      }

      const out: Row[] = invited.map(([uid, u]) => {
        const inviterUid = byCode.get(u.referredBy as string);
        const inviter = inviterUid ? toPerson(inviterUid, users.get(inviterUid)!) : null;
        const invitee = toPerson(uid, u);
        const statuses = orderStatus.get(uid) ?? [];
        const reward = rewards.get(uid);
        let state: Row['state'];
        if (reward) state = 'rewarded';
        else if (u.role !== 'advocate') state = 'not_advocate';
        else if (statuses.some((s) => VERIFIED.includes(s))) state = 'eligible';
        else if (statuses.length > 0) state = 'in_progress';
        else state = 'no_order';
        return {
          invitee, inviter, code: u.referredBy as string, state, reward,
          sameContact: !!inviter && !!invitee.phone && inviter.phone === invitee.phone,
          joined: u.createdAt?.toDate?.().getTime() ?? 0,
        };
      });
      out.sort((a, b) => b.joined - a.joined);
      setRows(out);
    } catch (e) {
      toast.error('Could not load invites: ' + (e instanceof Error ? e.message : 'unknown error'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qc = normalizeReferralCode(search);
    if (!q) return rows;
    return rows.filter((r) =>
      r.code === qc ||
      r.invitee.name.toLowerCase().includes(q) || r.invitee.phone.includes(q) ||
      (r.inviter?.name.toLowerCase().includes(q) ?? false) || (r.inviter?.phone.includes(q) ?? false));
  }, [rows, search]);

  const dueCount = rows.filter((r) => r.state === 'eligible').length;

  const giveReward = async (r: Row) => {
    if (!db || !r.inviter) return;
    const type = rewardType[r.invitee.uid] ?? 'upi';
    const amt = Number(amount[r.invitee.uid] ?? 100);
    if (!Number.isFinite(amt) || amt <= 0) return toast.error('Enter a valid amount');
    setSavingId(r.invitee.uid);
    try {
      // Document id = invited user id, so one invited user can never be rewarded twice
      await setDoc(doc(db, 'referral_rewards', r.invitee.uid), {
        invitee_id: r.invitee.uid,
        inviter_id: r.inviter.uid,
        code: r.code,
        reward_type: type,
        amount: amt,
        paid_at: new Date().toISOString(),
        created_at: serverTimestamp(),
      });
      void logActivity('referral_reward', `Reward ${inr(amt)} (${type === 'upi' ? 'UPI' : 'free order'}) for ${r.inviter.name}, code ${r.code}`, { type: 'user', id: r.inviter.uid });
      void notifyUser(
        r.inviter.uid, 'referral_reward', 'Invite reward sent',
        `Your reward of ${inr(amt)} (${type === 'upi' ? 'UPI' : 'free order'}) for inviting ${r.invitee.name} has been marked as given. Thank you!`,
        { code: r.code },
      );
      toast.success('Marked as given');
      await load();
    } catch (e) {
      toast.error('Could not save: ' + (e instanceof Error ? e.message : 'unknown error') + ' (publish the latest Firestore rules)');
    } finally {
      setSavingId(null);
    }
  };

  const copyPhone = (p: string) => { void navigator.clipboard?.writeText(p); toast.success('Number copied'); };

  return (
    <div className="space-y-3">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm">Invites and rewards {dueCount > 0 && <span className="ml-1 text-green-600">({dueCount} due)</span>}</CardTitle>
            <Button size="sm" variant="ghost" onClick={load} disabled={loading}><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /></Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <p className="text-muted-foreground">
            Type an invite code, a name or a phone number to check it. A reward is due once the invited advocate's order payment is verified.
            Pay the reward by UPI to the inviter, then press "Mark given". One invited user can be rewarded only once.
          </p>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Code (ADV1A2B3), name or phone" className="h-9" />

          {loading ? (
            <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin" /></div>
          ) : shown.length === 0 ? (
            <p className="text-center text-muted-foreground py-4">No invites found.</p>
          ) : shown.map((r) => {
            const st = STATE_TEXT[r.state];
            const type = rewardType[r.invitee.uid] ?? 'upi';
            return (
              <div key={r.invitee.uid} className="rounded-lg border p-3 space-y-2">
                <div className="flex justify-between gap-2">
                  <div>
                    <p className="font-medium">{r.invitee.name} <span className="text-muted-foreground font-normal">({r.invitee.role})</span></p>
                    <p className="text-muted-foreground">{r.invitee.phone || 'no phone'}</p>
                  </div>
                  <span className="font-mono text-[11px] bg-muted rounded px-2 py-1 h-fit">{r.code}</span>
                </div>
                <p>
                  Invited by{' '}
                  {r.inviter ? <b>{r.inviter.name}</b> : <b className="text-destructive">unknown code</b>}
                  {r.inviter?.phone && (
                    <button className="ml-2 inline-flex items-center gap-1 text-primary" onClick={() => copyPhone(r.inviter!.phone)}>
                      {r.inviter.phone} <Copy className="w-3 h-3" />
                    </button>
                  )}
                </p>
                {r.sameContact && (
                  <p className="flex items-center gap-1 text-destructive"><AlertTriangle className="w-3 h-3" /> Same phone number as the inviter. Possible self-invite.</p>
                )}
                <p className={st.cls}>{st.label}{r.reward ? `: ${inr(r.reward.amount)} (${r.reward.reward_type === 'upi' ? 'UPI' : 'free order'})` : ''}</p>

                {r.state === 'eligible' && r.inviter && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select
                      className="h-8 rounded-md border bg-background px-2 text-xs"
                      value={type}
                      onChange={(e) => setRewardType((p) => ({ ...p, [r.invitee.uid]: e.target.value as 'upi' | 'free_order' }))}
                    >
                      <option value="upi">₹100 by UPI</option>
                      <option value="free_order">Free order (pay order amount)</option>
                    </select>
                    <Input
                      className="h-8 w-24"
                      inputMode="numeric"
                      value={amount[r.invitee.uid] ?? '100'}
                      onChange={(e) => setAmount((p) => ({ ...p, [r.invitee.uid]: e.target.value.replace(/[^0-9.]/g, '') }))}
                    />
                    <Button size="sm" disabled={savingId === r.invitee.uid} onClick={() => giveReward(r)}>
                      {savingId === r.invitee.uid ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Mark given'}
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
