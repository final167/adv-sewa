import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { 
  CheckCircle2, XCircle, Loader2, Play, RefreshCw, 
  User, Briefcase, Shield, FileText, CreditCard, 
  Database, Trash2, ArrowLeft
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface TestResult {
  name: string;
  status: 'pass' | 'fail' | 'pending' | 'running';
  message?: string;
}

export default function TestingDashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [testResults, setTestResults] = useState<TestResult[]>([]);
  const [running, setRunning] = useState(false);

  // Fetch counts for data overview
  const { data: counts, refetch: refetchCounts } = useQuery({
    queryKey: ['test-data-counts'],
    queryFn: async () => {
      const [profiles, orders, workTypes, courts, paymentSettings] = await Promise.all([
        supabase.from('profiles').select('id, verification_status', { count: 'exact' }),
        supabase.from('orders').select('id, status', { count: 'exact' }),
        supabase.from('work_types').select('id, is_active', { count: 'exact' }),
        supabase.from('courts').select('id, is_active', { count: 'exact' }),
        supabase.from('payment_settings').select('id', { count: 'exact' }),
      ]);

      return {
        profiles: profiles.count ?? 0,
        verifiedProfiles: profiles.data?.filter(p => p.verification_status === 'verified').length ?? 0,
        orders: orders.count ?? 0,
        pendingOrders: orders.data?.filter(o => o.status === 'pending').length ?? 0,
        completedOrders: orders.data?.filter(o => o.status === 'completed' || o.status === 'payment_received').length ?? 0,
        workTypes: workTypes.count ?? 0,
        activeWorkTypes: workTypes.data?.filter(w => w.is_active).length ?? 0,
        courts: courts.count ?? 0,
        activeCourts: courts.data?.filter(c => c.is_active).length ?? 0,
        paymentSettings: paymentSettings.count ?? 0,
      };
    },
  });

  // Test: Database Connection
  const testDatabaseConnection = async (): Promise<TestResult> => {
    try {
      const { error } = await supabase.from('profiles').select('id').limit(1);
      if (error) throw error;
      return { name: 'Database Connection', status: 'pass', message: 'Connected successfully' };
    } catch (error) {
      return { name: 'Database Connection', status: 'fail', message: String(error) };
    }
  };

  // Test: Work Types Exist
  const testWorkTypesExist = async (): Promise<TestResult> => {
    try {
      const { data, error } = await supabase.from('work_types').select('id').eq('is_active', true);
      if (error) throw error;
      if (!data?.length) {
        return { name: 'Work Types', status: 'fail', message: 'No active work types found' };
      }
      return { name: 'Work Types', status: 'pass', message: `${data.length} active work types` };
    } catch (error) {
      return { name: 'Work Types', status: 'fail', message: String(error) };
    }
  };

  // Test: Courts Exist
  const testCourtsExist = async (): Promise<TestResult> => {
    try {
      const { data, error } = await supabase.from('courts').select('id').eq('is_active', true);
      if (error) throw error;
      if (!data?.length) {
        return { name: 'Courts', status: 'fail', message: 'No active courts found' };
      }
      return { name: 'Courts', status: 'pass', message: `${data.length} active courts` };
    } catch (error) {
      return { name: 'Courts', status: 'fail', message: String(error) };
    }
  };

  // Test: Payment Settings
  const testPaymentSettings = async (): Promise<TestResult> => {
    try {
      const { data, error } = await supabase.from('payment_settings').select('setting_key');
      if (error) throw error;
      
      const requiredSettings = ['upi_id', 'commission_percent'];
      const existingKeys = data?.map(s => s.setting_key) ?? [];
      const missing = requiredSettings.filter(s => !existingKeys.includes(s));
      
      if (missing.length > 0) {
        return { name: 'Payment Settings', status: 'fail', message: `Missing: ${missing.join(', ')}` };
      }
      return { name: 'Payment Settings', status: 'pass', message: 'All settings configured' };
    } catch (error) {
      return { name: 'Payment Settings', status: 'fail', message: String(error) };
    }
  };

  // Test: OTP Edge Function
  const testOtpFunction = async (): Promise<TestResult> => {
    try {
      const response = await supabase.functions.invoke('send-otp', {
        body: { phone: '9999999999', action: 'send', role: 'advocate' }
      });
      
      if (response.error) throw response.error;
      if (!response.data?.demo_otp) {
        return { name: 'OTP Function', status: 'fail', message: 'No demo OTP returned' };
      }
      return { name: 'OTP Function', status: 'pass', message: 'OTP sent successfully' };
    } catch (error) {
      return { name: 'OTP Function', status: 'fail', message: String(error) };
    }
  };

  // Test: User Roles Table
  const testUserRolesTable = async (): Promise<TestResult> => {
    try {
      const { data, error } = await supabase.from('user_roles').select('role', { count: 'exact' });
      if (error) throw error;
      
      const advocateCount = data?.filter(r => r.role === 'advocate').length ?? 0;
      const clerkCount = data?.filter(r => r.role === 'clerk').length ?? 0;
      
      return { 
        name: 'User Roles', 
        status: 'pass', 
        message: `${advocateCount} advocates, ${clerkCount} clerks` 
      };
    } catch (error) {
      return { name: 'User Roles', status: 'fail', message: String(error) };
    }
  };

  // Run all tests
  const runAllTests = async () => {
    setRunning(true);
    setTestResults([
      { name: 'Database Connection', status: 'running' },
      { name: 'Work Types', status: 'pending' },
      { name: 'Courts', status: 'pending' },
      { name: 'Payment Settings', status: 'pending' },
      { name: 'OTP Function', status: 'pending' },
      { name: 'User Roles', status: 'pending' },
    ]);

    const tests = [
      testDatabaseConnection,
      testWorkTypesExist,
      testCourtsExist,
      testPaymentSettings,
      testOtpFunction,
      testUserRolesTable,
    ];

    const results: TestResult[] = [];
    for (let i = 0; i < tests.length; i++) {
      setTestResults(prev => prev.map((t, idx) => 
        idx === i ? { ...t, status: 'running' } : t
      ));
      
      const result = await tests[i]();
      results.push(result);
      
      setTestResults(prev => prev.map((t, idx) => 
        idx === i ? result : t
      ));
      
      // Small delay for visual feedback
      await new Promise(r => setTimeout(r, 300));
    }

    setRunning(false);
    
    const passed = results.filter(r => r.status === 'pass').length;
    const failed = results.filter(r => r.status === 'fail').length;
    
    if (failed === 0) {
      toast.success(`All ${passed} tests passed!`);
    } else {
      toast.error(`${failed} test(s) failed, ${passed} passed`);
    }
  };

  // Seed demo data
  const seedDemoData = useMutation({
    mutationFn: async () => {
      // Seed work types if none exist
      const { data: existingWorkTypes } = await supabase.from('work_types').select('id').limit(1);
      if (!existingWorkTypes?.length) {
        await supabase.from('work_types').insert([
          { name: 'Certified Copy', description: 'Get certified copies of documents', normal_price: 500, urgent_price: 800, is_active: true },
          { name: 'Filing', description: 'File documents in court', normal_price: 300, urgent_price: 500, is_active: true },
          { name: 'Caveat', description: 'File caveat petition', normal_price: 1000, urgent_price: 1500, is_active: true },
          { name: 'Date Enquiry', description: 'Check case date', normal_price: 200, urgent_price: 350, is_active: true },
        ]);
      }

      // Seed courts if none exist
      const { data: existingCourts } = await supabase.from('courts').select('id').limit(1);
      if (!existingCourts?.length) {
        await supabase.from('courts').insert([
          { name: 'Delhi High Court', code: 'DHC', court_type: 'high_court', is_active: true },
          { name: 'Saket District Court', code: 'SDC', court_type: 'district', is_active: true },
          { name: 'Tis Hazari Courts', code: 'THC', court_type: 'district', is_active: true },
          { name: 'Karkardooma Courts', code: 'KKD', court_type: 'district', is_active: true },
          { name: 'Dwarka Courts', code: 'DWK', court_type: 'district', is_active: true },
          { name: 'Patiala House Courts', code: 'PHC', court_type: 'district', is_active: true },
        ]);
      }

      // Seed payment settings if none exist
      const { data: existingSettings } = await supabase.from('payment_settings').select('id').limit(1);
      if (!existingSettings?.length) {
        await supabase.from('payment_settings').insert([
          { setting_key: 'upi_id', setting_value: 'advsewa@upi' },
          { setting_key: 'bank_name', setting_value: 'State Bank of India' },
          { setting_key: 'account_number', setting_value: '1234567890' },
          { setting_key: 'ifsc_code', setting_value: 'SBIN0001234' },
          { setting_key: 'account_holder', setting_value: 'Adv Sewa Services' },
          { setting_key: 'commission_percent', setting_value: '18' },
        ]);
      }
    },
    onSuccess: () => {
      toast.success('Demo data seeded successfully!');
      refetchCounts();
      queryClient.invalidateQueries();
    },
    onError: (error: Error) => {
      toast.error(`Failed to seed data: ${error.message}`);
    },
  });

  const getStatusIcon = (status: TestResult['status']) => {
    switch (status) {
      case 'pass':
        return <CheckCircle2 className="w-5 h-5 text-green-500" />;
      case 'fail':
        return <XCircle className="w-5 h-5 text-red-500" />;
      case 'running':
        return <Loader2 className="w-5 h-5 text-primary animate-spin" />;
      default:
        return <div className="w-5 h-5 rounded-full border-2 border-muted-foreground" />;
    }
  };

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}>
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold">Testing Dashboard</h1>
              <p className="text-muted-foreground text-sm">Phase 5: End-to-end testing & validation</p>
            </div>
          </div>
          <Badge variant="outline" className="text-sm">
            Admin Only
          </Badge>
        </div>

        <Tabs defaultValue="tests" className="space-y-4">
          <TabsList className="grid grid-cols-3 w-full max-w-md">
            <TabsTrigger value="tests">System Tests</TabsTrigger>
            <TabsTrigger value="data">Data Overview</TabsTrigger>
            <TabsTrigger value="checklist">Test Checklist</TabsTrigger>
          </TabsList>

          {/* System Tests */}
          <TabsContent value="tests" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span>Automated System Tests</span>
                  <Button onClick={runAllTests} disabled={running}>
                    {running ? (
                      <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Running...</>
                    ) : (
                      <><Play className="w-4 h-4 mr-2" />Run All Tests</>
                    )}
                  </Button>
                </CardTitle>
                <CardDescription>
                  Verify database connections, configurations, and edge functions
                </CardDescription>
              </CardHeader>
              <CardContent>
                {testResults.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Click "Run All Tests" to start automated testing
                  </div>
                ) : (
                  <div className="space-y-3">
                    {testResults.map((test, idx) => (
                      <div 
                        key={idx}
                        className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                      >
                        <div className="flex items-center gap-3">
                          {getStatusIcon(test.status)}
                          <span className="font-medium">{test.name}</span>
                        </div>
                        {test.message && (
                          <span className={`text-sm ${
                            test.status === 'pass' ? 'text-green-600' : 
                            test.status === 'fail' ? 'text-red-600' : 'text-muted-foreground'
                          }`}>
                            {test.message}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Demo Data Seeding</CardTitle>
                <CardDescription>
                  Seed initial data for testing (work types, courts, payment settings)
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button 
                  onClick={() => seedDemoData.mutate()}
                  disabled={seedDemoData.isPending}
                >
                  {seedDemoData.isPending ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Seeding...</>
                  ) : (
                    <><Database className="w-4 h-4 mr-2" />Seed Demo Data</>
                  )}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Data Overview */}
          <TabsContent value="data" className="space-y-4">
            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={() => refetchCounts()}>
                <RefreshCw className="w-4 h-4 mr-2" />
                Refresh
              </Button>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center gap-3">
                    <User className="w-8 h-8 text-primary" />
                    <div>
                      <p className="text-2xl font-bold">{counts?.profiles ?? 0}</p>
                      <p className="text-sm text-muted-foreground">Profiles</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {counts?.verifiedProfiles ?? 0} verified
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center gap-3">
                    <FileText className="w-8 h-8 text-blue-500" />
                    <div>
                      <p className="text-2xl font-bold">{counts?.orders ?? 0}</p>
                      <p className="text-sm text-muted-foreground">Orders</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {counts?.pendingOrders ?? 0} pending, {counts?.completedOrders ?? 0} completed
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center gap-3">
                    <Briefcase className="w-8 h-8 text-purple-500" />
                    <div>
                      <p className="text-2xl font-bold">{counts?.workTypes ?? 0}</p>
                      <p className="text-sm text-muted-foreground">Work Types</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {counts?.activeWorkTypes ?? 0} active
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center gap-3">
                    <Shield className="w-8 h-8 text-green-500" />
                    <div>
                      <p className="text-2xl font-bold">{counts?.courts ?? 0}</p>
                      <p className="text-sm text-muted-foreground">Courts</p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {counts?.activeCourts ?? 0} active
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center gap-3">
                    <CreditCard className="w-8 h-8 text-orange-500" />
                    <div>
                      <p className="text-2xl font-bold">{counts?.paymentSettings ?? 0}</p>
                      <p className="text-sm text-muted-foreground">Payment Settings</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Manual Test Checklist */}
          <TabsContent value="checklist" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Manual Testing Checklist</CardTitle>
                <CardDescription>
                  Complete these tests manually to ensure all flows work correctly
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Login Flow */}
                <div>
                  <h3 className="font-semibold flex items-center gap-2 mb-3">
                    <User className="w-4 h-4" />
                    Login Flow Tests
                  </h3>
                  <div className="space-y-2 ml-6">
                    <ChecklistItem text="Role selection screen shows Advocate and Clerk options" />
                    <ChecklistItem text="Mobile number validation (10 digits)" />
                    <ChecklistItem text="OTP is sent and displayed (demo mode)" />
                    <ChecklistItem text="OTP verification works correctly" />
                    <ChecklistItem text="Advocate redirects to /advocate after login" />
                    <ChecklistItem text="Clerk redirects to /clerk after login" />
                    <ChecklistItem text="Admin login via 3-taps on logo works" />
                    <ChecklistItem text="Current password for the authorized admin account is accepted" />
                  </div>
                </div>

                {/* Advocate Flow */}
                <div>
                  <h3 className="font-semibold flex items-center gap-2 mb-3">
                    <Briefcase className="w-4 h-4" />
                    Advocate Flow Tests
                  </h3>
                  <div className="space-y-2 ml-6">
                    <ChecklistItem text="Home shows court selection" />
                    <ChecklistItem text="Work type selection with pricing" />
                    <ChecklistItem text="Normal vs Urgent pricing toggle" />
                    <ChecklistItem text="Order creation saves to database" />
                    <ChecklistItem text="Orders page shows all advocate orders" />
                    <ChecklistItem text="Payment details visible in Payments tab" />
                    <ChecklistItem text="Profile update works (name, email)" />
                    <ChecklistItem text="20% discount shown for verified advocates" />
                  </div>
                </div>

                {/* Clerk Flow */}
                <div>
                  <h3 className="font-semibold flex items-center gap-2 mb-3">
                    <FileText className="w-4 h-4" />
                    Clerk Flow Tests
                  </h3>
                  <div className="space-y-2 ml-6">
                    <ChecklistItem text="Tasks page shows assigned tasks" />
                    <ChecklistItem text="Start Work updates status to 'in_process'" />
                    <ChecklistItem text="Proof upload works correctly" />
                    <ChecklistItem text="Task status updates to 'proof_uploaded'" />
                    <ChecklistItem text="Clerk ID upload for verification" />
                    <ChecklistItem text="Verification status displayed" />
                  </div>
                </div>

                {/* Admin Flow */}
                <div>
                  <h3 className="font-semibold flex items-center gap-2 mb-3">
                    <Shield className="w-4 h-4" />
                    Admin Flow Tests
                  </h3>
                  <div className="space-y-2 ml-6">
                    <ChecklistItem text="Dashboard shows correct stats" />
                    <ChecklistItem text="User verification (approve/reject)" />
                    <ChecklistItem text="Order assignment to verified clerks" />
                    <ChecklistItem text="Order status updates work" />
                    <ChecklistItem text="Work type creation and editing" />
                    <ChecklistItem text="Work type pricing (normal/urgent)" />
                    <ChecklistItem text="Payment settings update" />
                    <ChecklistItem text="Commission percent configuration" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function ChecklistItem({ text }: { text: string }) {
  const [checked, setChecked] = useState(false);
  
  return (
    <label className="flex items-center gap-3 cursor-pointer hover:bg-muted/50 p-2 rounded-lg -ml-2">
      <input 
        type="checkbox" 
        checked={checked} 
        onChange={(e) => setChecked(e.target.checked)}
        className="w-4 h-4 rounded border-muted-foreground"
      />
      <span className={checked ? 'line-through text-muted-foreground' : ''}>
        {text}
      </span>
    </label>
  );
}
