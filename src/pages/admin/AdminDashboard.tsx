import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Shield, LogOut, Users, FileText, Settings, RefreshCw, CreditCard, MessageSquare, Smartphone, Monitor } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { AdminStats } from './components/AdminStats';
import { UserVerification } from './components/UserVerification';
import { OrdersManagement } from './components/OrdersManagement';
import { WorkTypeManagement } from './components/WorkTypeManagement';
import { PaymentSettings } from './components/PaymentSettings';
import { AdminRefundRequests } from './components/AdminRefundRequests';
import { AdminSupportTickets } from '@/components/admin/AdminSupportTickets';
import { NativeHeader } from '@/components/layout/NativeHeader';
import type { Database } from '@/integrations/supabase/types';

type OrderStatus = Database['public']['Enums']['order_status'];

interface Profile {
  id: string; user_id: string; full_name: string | null; phone_number: string; email: string | null;
  avatar_url: string | null; enrollment_number: string | null; clerk_id_url: string | null; verification_status: string | null;
}
interface Order {
  id: string; order_number: string; description: string | null; status: OrderStatus; is_urgent: boolean;
  price: number; platform_fee: number; total_amount: number; created_at: string; advocate_id: string; clerk_id: string | null; clerk_payment_received: boolean;
  admin_payment_proof_url: string | null; court: { name: string } | null; work_type: { name: string } | null;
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
  const [viewMode, setViewMode] = useState<'mobile' | 'desktop'>(() => {
    if (typeof window === 'undefined') return 'mobile';
    return (localStorage.getItem('admin_view_mode') as 'mobile' | 'desktop') || 'mobile';
  });

  useEffect(() => {
    localStorage.setItem('admin_view_mode', viewMode);
  }, [viewMode]);

  const isDesktop = viewMode === 'desktop';
  const containerCls = isDesktop ? 'max-w-7xl mx-auto px-6 py-6' : 'max-w-[420px] mx-auto px-4 py-4';


  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: roles } = await supabase.from('user_roles').select('user_id, role');
      const advocateIds = roles?.filter(r => r.role === 'advocate').map(r => r.user_id) || [];
      const clerkIds = roles?.filter(r => r.role === 'clerk').map(r => r.user_id) || [];
      const { data: profiles } = await supabase.from('profiles').select('*');
      if (profiles) {
        setAdvocates(profiles.filter(p => advocateIds.includes(p.user_id)));
        setClerks(profiles.filter(p => clerkIds.includes(p.user_id)));
      }
      const { data: ordersData } = await supabase.from('orders').select(`*, court:courts(name), work_type:work_types(name)`).order('created_at', { ascending: false });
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
      const { data: workTypesData } = await supabase.from('work_types').select('*').order('name');
      if (workTypesData) setWorkTypes(workTypesData);
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  // Real-time subscription for orders and payment proofs
  useEffect(() => {
    const ordersChannel = supabase
      .channel('admin-orders-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => {
        fetchData();
      })
      .subscribe();
    const proofsChannel = supabase
      .channel('admin-proofs-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'advocate_payment_proofs' }, () => {
        fetchData();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ordersChannel);
      supabase.removeChannel(proofsChannel);
    };
  }, []);

  const stats = {
    totalAdvocates: advocates.length, totalClerks: clerks.length,
    pendingVerifications: [...advocates, ...clerks].filter(u => u.verification_status === 'pending').length,
    pendingOrders: orders.filter(o => o.status === 'pending').length,
    completedOrders: orders.filter(o => ['completed', 'payment_initiated', 'payment_received'].includes(o.status)).length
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
            <Button variant="ghost" size="icon" onClick={fetchData} disabled={loading} className="text-primary-foreground hover:bg-primary-foreground/10">
              <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <Button variant="ghost" size="icon" onClick={async () => { await signOut(); navigate('/login', { replace: true }); }} className="text-primary-foreground hover:bg-primary-foreground/10">
              <LogOut className="w-5 h-5" />
            </Button>
          </>
        }
      />

      <div className={containerCls}>

        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="grid w-full grid-cols-7 mb-4 h-10 rounded-2xl">
            <TabsTrigger value="overview" className="text-[10px] px-1 rounded-xl">Home</TabsTrigger>
            <TabsTrigger value="users" className="text-[10px] px-1 rounded-xl"><Users className="w-3 h-3 mr-0.5" />Users</TabsTrigger>
            <TabsTrigger value="orders" className="text-[10px] px-1 rounded-xl"><FileText className="w-3 h-3 mr-0.5" />Orders</TabsTrigger>
            <TabsTrigger value="refunds" className="text-[10px] px-1 rounded-xl"><RefreshCw className="w-3 h-3 mr-0.5" />Refund</TabsTrigger>
            <TabsTrigger value="settings" className="text-[10px] px-1 rounded-xl"><Settings className="w-3 h-3 mr-0.5" />Cfg</TabsTrigger>
            <TabsTrigger value="payments" className="text-[10px] px-1 rounded-xl"><CreditCard className="w-3 h-3 mr-0.5" />Pay</TabsTrigger>
            <TabsTrigger value="support" className="text-[10px] px-1 rounded-xl"><MessageSquare className="w-3 h-3 mr-0.5" />Help</TabsTrigger>
          </TabsList>

          <TabsContent value="overview"><AdminStats stats={stats} /></TabsContent>
          <TabsContent value="users"><UserVerification advocates={advocates} clerks={clerks} onRefresh={fetchData} /></TabsContent>
          <TabsContent value="orders"><OrdersManagement orders={orders} clerks={clerks} onRefresh={fetchData} /></TabsContent>
          <TabsContent value="refunds"><AdminRefundRequests /></TabsContent>
          <TabsContent value="settings"><WorkTypeManagement workTypes={workTypes} onRefresh={fetchData} /></TabsContent>
          <TabsContent value="payments"><PaymentSettings onRefresh={fetchData} /></TabsContent>
          <TabsContent value="support"><AdminSupportTickets /></TabsContent>
        </Tabs>
      </div>
    </div>
  );
}