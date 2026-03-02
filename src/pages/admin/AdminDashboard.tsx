import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
 import { Shield, LogOut, Users, FileText, Settings, RefreshCw, CreditCard, MessageSquare } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { AdminStats } from './components/AdminStats';
import { UserVerification } from './components/UserVerification';
import { OrdersManagement } from './components/OrdersManagement';
import { WorkTypeManagement } from './components/WorkTypeManagement';
import { PaymentSettings } from './components/PaymentSettings';
 import { AdminSupportTickets } from '@/components/admin/AdminSupportTickets';
import type { Database } from '@/integrations/supabase/types';

type OrderStatus = Database['public']['Enums']['order_status'];

interface Profile {
  id: string;
  user_id: string;
  full_name: string | null;
  phone_number: string;
  email: string | null;
  avatar_url: string | null;
  enrollment_number: string | null;
  clerk_id_url: string | null;
  verification_status: string | null;
}

interface Order {
  id: string;
  order_number: string;
  description: string | null;
  status: OrderStatus;
  is_urgent: boolean;
  price: number;
  created_at: string;
  advocate_id: string;
  clerk_id: string | null;
  clerk_payment_received: boolean;
  admin_payment_proof_url: string | null;
  court: { name: string } | null;
  work_type: { name: string } | null;
}

interface WorkType {
  id: string;
  name: string;
  description: string | null;
  normal_price: number;
  urgent_price: number;
  is_active: boolean;
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [loading, setLoading] = useState(true);
  const [advocates, setAdvocates] = useState<Profile[]>([]);
  const [clerks, setClerks] = useState<Profile[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [workTypes, setWorkTypes] = useState<WorkType[]>([]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch user roles to separate advocates and clerks
      const { data: roles } = await supabase
        .from('user_roles')
        .select('user_id, role');

      const advocateIds = roles?.filter(r => r.role === 'advocate').map(r => r.user_id) || [];
      const clerkIds = roles?.filter(r => r.role === 'clerk').map(r => r.user_id) || [];

      // Fetch profiles
      const { data: profiles } = await supabase
        .from('profiles')
        .select('*');

      if (profiles) {
        setAdvocates(profiles.filter(p => advocateIds.includes(p.user_id)));
        setClerks(profiles.filter(p => clerkIds.includes(p.user_id)));
      }

      // Fetch orders with relations
      const { data: ordersData } = await supabase
        .from('orders')
        .select(`
          *,
          court:courts(name),
          work_type:work_types(name)
        `)
        .order('created_at', { ascending: false });

      if (ordersData) {
        setOrders(ordersData as unknown as Order[]);
      }

      // Fetch work types (admin can see all, even inactive)
      const { data: workTypesData } = await supabase
        .from('work_types')
        .select('*')
        .order('name');

      if (workTypesData) {
        setWorkTypes(workTypesData);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const stats = {
    totalAdvocates: advocates.length,
    totalClerks: clerks.length,
    pendingVerifications: [...advocates, ...clerks].filter(u => u.verification_status === 'pending').length,
    pendingOrders: orders.filter(o => o.status === 'pending').length,
    completedOrders: orders.filter(o => ['completed', 'payment_initiated', 'payment_received'].includes(o.status)).length
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <div className="sticky top-0 bg-card/80 backdrop-blur-md border-b z-10">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-6 h-6 text-primary" />
            <div>
              <h1 className="text-lg font-bold">Admin Panel</h1>
              <p className="text-xs text-muted-foreground">Adv Sewa</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" onClick={fetchData} disabled={loading}>
              <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <Button variant="ghost" size="icon" onClick={async () => {
              await signOut();
              navigate('/login', { replace: true });
            }}>
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-2xl mx-auto px-4 py-4">
        <Tabs defaultValue="overview" className="w-full">
           <TabsList className="grid w-full grid-cols-6 mb-4">
            <TabsTrigger value="overview" className="text-xs px-1">
              Overview
            </TabsTrigger>
            <TabsTrigger value="users" className="text-xs px-1">
              <Users className="w-3 h-3 mr-1" />
              Users
            </TabsTrigger>
            <TabsTrigger value="orders" className="text-xs px-1">
              <FileText className="w-3 h-3 mr-1" />
              Orders
            </TabsTrigger>
            <TabsTrigger value="settings" className="text-xs px-1">
              <Settings className="w-3 h-3 mr-1" />
              Config
            </TabsTrigger>
            <TabsTrigger value="payments" className="text-xs px-1">
              <CreditCard className="w-3 h-3 mr-1" />
              Pay
            </TabsTrigger>
             <TabsTrigger value="support" className="text-xs px-1">
               <MessageSquare className="w-3 h-3 mr-1" />
               Help
             </TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            <AdminStats stats={stats} />
          </TabsContent>

          <TabsContent value="users">
            <UserVerification
              advocates={advocates}
              clerks={clerks}
              onRefresh={fetchData}
            />
          </TabsContent>

          <TabsContent value="orders">
            <OrdersManagement
              orders={orders}
              clerks={clerks}
              onRefresh={fetchData}
            />
          </TabsContent>

          <TabsContent value="settings">
            <WorkTypeManagement
              workTypes={workTypes}
              onRefresh={fetchData}
            />
          </TabsContent>

          <TabsContent value="payments">
            <PaymentSettings onRefresh={fetchData} />
          </TabsContent>

           <TabsContent value="support">
             <AdminSupportTickets />
           </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
