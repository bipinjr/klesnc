import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Landing from "./pages/Landing";
import HomeButton from "./components/HomeButton";
import AdminLogin from "./pages/AdminLogin";
import AdminLayout from "./components/AdminLayout";
import AdminDashboard from "./pages/AdminDashboard";
import AdminUpload from "./pages/AdminUpload";
import AdminParticipants from "./pages/AdminParticipants";
import AdminTeams from "./pages/AdminTeams";
import AdminReport from "./pages/AdminReport";
import AdminGroupReport from "./pages/AdminGroupReport";
import AdminSettings from "./pages/AdminSettings";
import AdminCheckIn from "./pages/AdminCheckIn";
import RegisterLanding from "./pages/RegisterLanding";
import RegisterForm from "./pages/RegisterForm";
import RegisterSuccess from "./pages/RegisterSuccess";
import RegisterTrack from "./pages/RegisterTrack";
import Arrivals from "./pages/Arrivals";
import BuiltBy from "./pages/BuiltBy";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: 'rgba(18, 18, 32, 0.95)',
            border: '1px solid rgba(124, 58, 237, 0.3)',
            color: '#f1f0ff',
          },
        }}
      />
      <BrowserRouter>
        <HomeButton />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/arrivals" element={<Arrivals />} />
          <Route path="/built-by" element={<BuiltBy />} />
          <Route path="/register" element={<RegisterLanding />} />
          <Route path="/register/form" element={<RegisterForm />} />
          <Route path="/register/success" element={<RegisterSuccess />} />
          <Route path="/register/track" element={<RegisterTrack />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="upload" element={<AdminUpload />} />
            <Route path="participants" element={<AdminParticipants />} />
            <Route path="teams" element={<AdminTeams />} />
            <Route path="report" element={<AdminReport />} />
            <Route path="group-report" element={<AdminGroupReport />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="checkin" element={<AdminCheckIn />} />
          </Route>
          <Route path="/checkin" element={<Navigate to="/admin/login" replace />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
