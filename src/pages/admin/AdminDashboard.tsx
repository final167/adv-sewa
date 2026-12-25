import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Shield, LogOut, RefreshCw, Smartphone, Monitor } from 'lucide-react';
import { backend } from '@/integrations/firebase/backend';
import { AdminStats } from './components/AdminStats';
import { UserVerification } from './components/UserVerification';
import { OrdersManagement } from './components/OrdersManagement';
import { WorkTypeManagement } from './components/WorkTypeManagement';
import { PaymentSettings } from './components/PaymentSettings';
import { CourtManagement, type Court } from './components/CourtManagement';
import { OrderDesk } from './components/OrderDesk';
import { ClerkPayouts } from './components/ClerkPayouts';
import { ActivityLog } from './components/ActivityLog';
import { FreshStart } from './components/FreshStart';
import { ReferralCodes } from './components/ReferralCodes';
import { lockAdminEdits } from '@/components/admin/AdminPasswordGate';
import {
  AWAITING_PAYMENT_CHECK, AWAITING_CLERK, IN_PROGRESS, WORK_DONE_REVIEW, CLOSED, PAYOUT_READY, PAID_BY_ADVOCATE, clerkPayout,
} from '@/lib/orderMoney';
import { NativeHeader } from '@/components/layout/NativeHeader';
import { ensureSeedData } from '@/integrations/firebase/seed';
import type { Database } from '@/integrations/firebase/types';

type OrderStatus = Database['public']['Enums']['order_status'];

interface Profile {
  id: string; user_id: string; full_name: string | null; phone_number: string; email: string | null;
  avatar_url: string | null; enrollment_number: string | null; clerk_id_url: string | null; verification_status: string | null;
}
interface Order {
  id: string; order_number: string; description: string | null; status: OrderStatus; is_urgent: boolean;
  price: number; platform_fee: number; total_amount: number; created_at: string; advocate_id: string; clerk_id: string | null; clerk_payment_received: boolean;
  admin_payment_proof_url: string | null; completed_at?: string | null; updated_at?: string | null; court: { name: string } | null; work_type: { name: string } | null;
  advocate_name?: string; advocate_phone?: string; clerk_name?: string; clerk_phone?: string;
}
interface WorkType {
  id: string; name: string; description: string | null; normal_price: number; urgent_price: number; is_active: boolean;
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [loading, setLoading] = useState(true);
  const [advocates, setAdvocates] = useState<Profile[]>([]);
  const [clerks, setClerks] = useState<Profile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [workTypes, setWorkTypes] = useState<WorkType[]>([]);
  const [courts, setCourts] = useState<Court[]>([]);
  const [tab, setTab] = useState('overview');
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lookups = useRef<{ courts: Court[]; workTypes: WorkType[]; people: Profile[] }>({ courts: [], workTypes: [], people: [] });
  const [viewMode, setViewMode] = useState<'mobile' | 'desktop'>(() => {
    if (typeof window === 'undefined') return 'mobile';
    return (localStorage.getItem('admin_view_mode') as 'mobile' | 'desktop') || (window.innerWidth >= 1024 ? 'desktop' : 'mobile');
  });

  useEffect(() => {
    localStorage.setItem('admin_view_mode', viewMode);
  }, [viewMode]);

  lookups.current = { courts, workTypes, people: [...advocates, ...clerks] };

  const isDesktop = viewMode === 'desktop';
  const containerCls = isDesktop ? 'max-w-7xl mx-auto px-6 py-6' : 'max-w-[420px] mx-auto px-4 py-4';


  // silent = refresh in the background without the spinner
  const fetchData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data: roles } = await backend.from('user_roles').select('user_id, role');
      const advocateIds = roles?.filter(r => r.role === 'advocate').map(r => r.user_id) || [];
      const clerkIds = roles?.filter(r => r.role === 'clerk').map(r => r.user_id) || [];
      const { data: profiles } = await backend.from('profiles').select('*');
      if (profiles) {
        setAdvocates(profiles.filter(p => advocateIds.includes(p.user_id)));
        setClerks(profiles.filter(p => clerkIds.includes(p.user_id)));
      }
      const { data: ordersData } = await backend.from('orders').select(`*, court:courts(name), work_type:work_types(name)`).order('created_at', { ascending: false });
      if (ordersData && profiles) {
        // Enrich orders with advocate/clerk names and phones
        const enrichedOrders = (ordersData as unknown as Order[]).map(order => {
          const advocateProfile = profiles.find(p => p.user_id === order.advocate_id);
          const clerkProfile = order.clerk_id ? profiles.find(p => p.user_id === order.clerk_id) : null;
          return {
            ...order,
            advocate_name: advocateProfile?.full_name || 'Unknown',
            advocate_phone: advocateProfile?.phone_number || '',
            clerk_name: clerkProfile?.full_name || undefined,
            clerk_phone: clerkProfile?.phone_number || undefined,
          };
        });
        setOrders(enrichedOrders);
      }
      const { data: workTypesData } = await backend.from('work_types').select('*').order('name');
      if (workTypesData) setWorkTypes(workTypesData);
      const { data: courtsData } = await backend.from('courts').select('*').order('name');
      if (courtsData) setCourts(courtsData as unknown as Court[]);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  // Real-time subscription for orders and payment proofs
  // Add starter courts / work types / settings the first time an admin opens the panel.
  useEffect(() => {
    ensureSeedData().catch(() => undefined).finally(() => fetchData());
  }, []);

  // Adds names / court / work type to an order row that arrived from a live update
  const enrichOrder = (row: Record<string, unknown>): Order => {
    const o = row as unknown as Order;
    const { courts: cs, workTypes: ws, people } = lookups.current;
    const adv = people.find(p => p.user_id === o.advocate_id);
    const clerk = o.clerk_id ? people.find(p => p.user_id === o.clerk_id) : null;
    const court = cs.find(c => c.id === row.court_id);
    const wt = ws.find(w => w.id === row.work_type_id);
    return {
      ...o,
      court: court ? { name: court.name } : null,
      work_type: wt ? { name: wt.name } : null,
      advocate_name: adv?.full_name || 'Unknown',
      advocate_phone: adv?.phone_number || '',
      clerk_name: clerk?.full_name || undefined,
      clerk_phone: clerk?.phone_number || undefined,
    };
  };

  // Live updates. An order change updates just that one order on screen (no full re-read),
  // which keeps Firestore reads low. Rare changes (users, courts, work types) reload their own list.
  useEffect(() => {
    const scheduleReload = (which: 'all' | 'courts' | 'workTypes') => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(async () => {
        if (which === 'courts') {
          const { data } = await backend.from('courts').select('*').order('name');
          if (data) setCourts(data as unknown as Court[]);
        } else if (which === 'workTypes') {
          const { data } = await backend.from('work_types').select('*').order('name');
          if (data) setWorkTypes(data);
        } else {
          fetchData(true);
        }
      }, 800);
    };
    type Change = { eventType: string; new: Record<string, unknown>; old: Record<string, unknown> };
    const channel = backend
      .channel('admin-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (change: Change) => {
        if (change.eventType === 'DELETE') {
          setOrders(prev => prev.filter(o => o.id !== change.old.id));
          return;
        }
        const row = enrichOrder(change.new);
        setOrders(prev => {
          const i = prev.findIndex(o => o.id === row.id);
          if (i === -1) return [row, ...prev].sort((x, y) => (y.created_at || '').localeCompare(x.created_at || ''));
          const next = [...prev];
          next[i] = { ...prev[i], ...row };
          return next;
        });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => scheduleReload('all'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'courts' }, () => scheduleReload('courts'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'work_types' }, () => scheduleReload('workTypes'))
      .subscribe();
    return () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      backend.removeChannel(channel);
    };
  }, []);

  const inGroup = (o: Order, group: string[]) => group.includes(o.status);
  const dueOrders = orders.filter(o => inGroup(o, PAYOUT_READY) && !!o.clerk_id && !o.clerk_payment_received);
  const paidOrders = orders.filter(o => inGroup(o, PAID_BY_ADVOCATE));
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const isToday = (iso?: string | null) => !!iso && new Date(iso) >= todayStart;
  const todayList = orders.filter(o => isToday(o.created_at));
  const stats = {
    totalAdvocates: advocates.length,
    totalClerks: clerks.length,
    pendingVerifications: [...advocates, ...clerks].filter(u => u.verification_status === 'pending').length,
    quoteNeeded: orders.filter(o => o.status === 'payment_pending' && !(Number(o.price) > 0)).length,
    toVerifyPayments: orders.filter(o => inGroup(o, AWAITING_PAYMENT_CHECK)).length,
    awaitingClerk: orders.filter(o => inGroup(o, AWAITING_CLERK)).length,
    inProgress: orders.filter(o => inGroup(o, IN_PROGRESS)).length,
    toReview: orders.filter(o => inGroup(o, WORK_DONE_REVIEW)).length,
    payoutsDueCount: dueOrders.length,
    payoutsDueAmount: dueOrders.reduce((sum, o) => sum + clerkPayout(o), 0),
    completedOrders: orders.filter(o => inGroup(o, CLOSED)).length,
    totalOrders: orders.length,
    revenue: paidOrders.reduce((sum, o) => sum + Number(o.price || 0), 0),
    platformFee: paidOrders.reduce((sum, o) => sum + Number(o.platform_fee || 0), 0),
    todayOrders: todayList.length,
    todayValue: todayList.reduce((sum, o) => sum + Number(o.price || 0), 0),
    todayCompleted: orders.filter(o => inGroup(o, [...WORK_DONE_REVIEW, ...CLOSED]) && isToday(o.completed_at ?? o.updated_at)).length,
  };

  return (
    <div className="min-h-screen min-h-[100dvh]">
      <NativeHeader 
        title="Admin Panel"
        subtitle={isDesktop ? 'Desktop View' : 'Adv Sewa'}
        wide={isDesktop}
        leftAction={<Shield className="w-5 h-5 text-primary-foreground" />}

        rightAction={
          <>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setViewMode(isDesktop ? 'mobile' : 'desktop')}
              title={isDesktop ? 'Switch to Mobile View' : 'Switch to Desktop View'}
              className="text-primary-foreground hover:bg-primary-foreground/10"
            >
              {isDesktop ? <Smartphone className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={() => fetchData()} disabled={loading} className="text-primary-foreground hover:bg-primary-foreground/10">
              <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <Button variant="ghost" size="icon" onClick={async () => { lockAdminEdits(); await signOut(); navigate('/login', { replace: true }); }} className="text-primary-foreground hover:bg-primary-foreground/10">
              <LogOut className="w-5 h-5" />
            </Button>
          </>
        }
      />

      <div className={containerCls}>

        <Tabs value={tab} onValueChange={setTab} className="w-full">
          <TabsList className="grid w-full grid-cols-6 mb-4 h-10 rounded-2xl">
            <TabsTrigger value="overview" className="text-xs px-1 rounded-xl">Home</TabsTrigger>
            <TabsTrigger value="desk" className="text-xs px-1 rounded-xl">Desk</TabsTrigger>
            <TabsTrigger value="orders" className="text-xs px-1 rounded-xl">Orders</TabsTrigger>
            <TabsTrigger value="payouts" className="text-xs px-1 rounded-xl">Payouts</TabsTrigger>
            <TabsTrigger value="users" className="text-xs px-1 rounded-xl">Users</TabsTrigger>
            <TabsTrigger value="setup" className="text-xs px-1 rounded-xl">Setup</TabsTrigger>
          </TabsList>

          <TabsContent value="overview"><AdminStats stats={stats} onNavigate={setTab} /></TabsContent>
          <TabsContent value="desk"><OrderDesk orders={orders} onRefresh={() => fetchData(true)} /></TabsContent>
          <TabsContent value="orders"><OrdersManagement orders={orders} clerks={clerks} onRefresh={() => fetchData(true)} /></TabsContent>
          <TabsContent value="payouts"><ClerkPayouts clerks={clerks} orders={orders} onRefresh={() => fetchData(true)} /></TabsContent>
          <TabsContent value="users"><UserVerification advocates={advocates} clerks={clerks} onRefresh={() => fetchData(true)} /></TabsContent>
          <TabsContent value="setup">
            <Tabs defaultValue="prices" className="w-full">
              <TabsList className="grid w-full grid-cols-3 sm:grid-cols-6 mb-4 h-auto rounded-2xl">
                <TabsTrigger value="prices" className="text-xs px-1 rounded-xl">Prices</TabsTrigger>
                <TabsTrigger value="courts" className="text-xs px-1 rounded-xl">Courts</TabsTrigger>
                <TabsTrigger value="payment" className="text-xs px-1 rounded-xl">My payment</TabsTrigger>
                <TabsTrigger value="invites" className="text-xs px-1 rounded-xl">Invites</TabsTrigger>
                <TabsTrigger value="log" className="text-xs px-1 rounded-xl">Log</TabsTrigger>
                <TabsTrigger value="reset" className="text-xs px-1 rounded-xl">Reset</TabsTrigger>
              </TabsList>
              <TabsContent value="prices"><WorkTypeManagement workTypes={workTypes} onRefresh={() => fetchData(true)} /></TabsContent>
              <TabsContent value="courts"><CourtManagement courts={courts} workTypes={workTypes} onRefresh={() => fetchData(true)} /></TabsContent>
              <TabsContent value="payment"><PaymentSettings onRefresh={() => fetchData(true)} /></TabsContent>
              <TabsContent value="invites"><ReferralCodes /></TabsContent>
              <TabsContent value="log"><ActivityLog /></TabsContent>
              <TabsContent value="reset"><FreshStart onRefresh={() => fetchData(true)} /></TabsContent>
            </Tabs>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}