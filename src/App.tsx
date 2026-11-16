import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { FirebaseAuthProvider } from "@/integrations/firebase/useFirebaseAuth";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import Index from "./pages/Index";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import NotificationsPage from "./pages/Notifications";

// Advocate pages
import AdvocateHome from "./pages/advocate/AdvocateHome";
import AdvocateOrders from "./pages/advocate/AdvocateOrders";
import AdvocateOrderDetails from "./pages/advocate/AdvocateOrderDetails";
import AdvocatePayments from "./pages/advocate/AdvocatePayments";
import AdvocateProfile from "./pages/advocate/AdvocateProfile";

// Clerk pages
import ClerkHome from "./pages/clerk/ClerkHome";
import ClerkTasks from "./pages/clerk/ClerkTasks";
import ClerkProfile from "./pages/clerk/ClerkProfile";

// Admin pages
import AdminDashboard from "./pages/admin/AdminDashboard";
import TestingDashboard from "./pages/admin/TestingDashboard";
import TermsAndConditions from "./pages/TermsAndConditions";

// Firebase (parallel) auth pages
import FirebaseLogin from "./pages/firebase/FirebaseLogin";
import FirebaseSignup from "./pages/firebase/FirebaseSignup";
import ResetPassword from "./pages/ResetPassword";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <FirebaseAuthProvider>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<Index />} />
              {/* Email login screen retired — mobile-number login is the only user-facing auth UI. */}
              <Route path="/login" element={<Navigate to="/firebase-login" replace />} />
              <Route path="/firebase-login" element={<FirebaseLogin />} />
              <Route path="/firebase-signup" element={<FirebaseSignup />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/terms" element={<TermsAndConditions />} />
              <Route path="/notifications" element={<NotificationsPage />} />

              
              {/* Advocate Routes */}
              <Route path="/advocate" element={<AdvocateHome />} />
              <Route path="/advocate/orders" element={<AdvocateOrders />} />
              <Route path="/advocate/orders/:orderId" element={<AdvocateOrderDetails />} />
              <Route path="/advocate/payments" element={<AdvocatePayments />} />
              <Route path="/advocate/profile" element={<AdvocateProfile />} />
              
              {/* Clerk Routes */}
              <Route path="/clerk" element={<ClerkHome />} />
              <Route path="/clerk/tasks" element={<ClerkTasks />} />
              <Route path="/clerk/profile" element={<ClerkProfile />} />
              
              {/* Admin Routes */}
              <Route path="/admin" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard /></ProtectedRoute>} />
              <Route path="/admin/testing" element={<ProtectedRoute allowedRoles={["admin"]}><TestingDashboard /></ProtectedRoute>} />
              
              {/* Catch-all */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </AuthProvider>
        </FirebaseAuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
