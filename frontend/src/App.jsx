import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { Web3Provider, useWeb3 } from './contexts/Web3Context';
import { Web3AuthProvider, useWeb3Auth } from './contexts/Web3AuthContext';
import { ROLES } from './utils/constants';

// --- Debug Component ---
const ExportKeyButton = () => {
  const { getPrivateKey, loggedIn } = useWeb3Auth();

  if (!loggedIn) return null;

  const handleExportKey = async () => {
    try {
      const key = await getPrivateKey();
      console.log("🔐 PRIVATE KEY:", key);
      alert(`Your Private Key (Check Console for full copy):\n${key}`);
    } catch (err) {
      console.error("Export failed:", err);
    }
  };

  return (
    <button
      onClick={handleExportKey}
      className="fixed bottom-4 right-4 bg-red-600 text-white px-4 py-2 rounded shadow-lg hover:bg-red-700 z-[9999] flex items-center gap-2 font-bold transition-all transform hover:scale-105"
    >
      🔑 Export Private Key
    </button>
  );
};

// Pages
import Home from './pages/Home';
import SuperAdminDashboard from './pages/SuperAdminDashboard';
import HospitalAdminDashboard from './pages/HospitalAdminDashboard';
import DoctorDashboard from './pages/DoctorDashboard';
import DoctorPatients from './pages/doctor/DoctorPatients';
import DoctorAppointments from './pages/doctor/DoctorAppointments';
import PatientDashboard from './pages/PatientDashboard';
import PatientProfile from './pages/patient/PatientProfile';
import PatientAppointments from './pages/patient/PatientAppointments';
import MedicalRecords from './pages/patient/MedicalRecords';
import AssistantDashboard from './pages/assistant/AssistantDashboard';
import AssistantTasks from './pages/assistant/AssistantTasks';
import AssistantCalendar from './pages/assistant/AssistantCalendar';
import ClaimAccount from './pages/ClaimAccount';
import IoTDashboard from './pages/IoTDashboard';
import MainLayout from './components/Layout/MainLayout';
import PatientLayout from './components/Layout/PatientLayout';
import PendingApproval from './pages/PendingApproval';
import ConsultationPage from './pages/ConsultationPage';

// Loading & Error Components
import { Loader2, AlertCircle, ShieldCheck } from 'lucide-react';
import './i18n'; // Initialize i18n

// --- Component: Global Loading Screen (Hard Block) ---
const LoadingSpinner = ({ text = "Synchronizing Secure Identity...", error = null, onReset = null }) => (
  <div className="fixed inset-0 z-[10000] bg-slate-900 flex flex-col items-center justify-center text-white px-6">
    <div className="relative mb-8">
      {/* Outer Glow */}
      <div className="absolute inset-0 bg-indigo-500/20 blur-3xl rounded-full"></div>

      {/* Animated Rings */}
      <div className="w-24 h-24 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin"></div>
      <div className="absolute inset-2 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin-reverse"></div>

      {/* Central Icon */}
      <div className="absolute inset-0 flex items-center justify-center">
        {error ? (
          <AlertCircle className="w-10 h-10 text-red-400" />
        ) : (
          <ShieldCheck className="w-10 h-10 text-indigo-400" />
        )}
      </div>
    </div>

    <h2 className={`text-2xl font-bold bg-clip-text text-transparent animate-pulse ${error ? 'from-red-400 to-orange-400' : 'from-indigo-400 to-emerald-400'}`}>
      {error ? "Security Initialization Blocked" : text}
    </h2>

    <p className="mt-2 text-slate-400 text-sm font-mono text-center max-w-md">
      {error ? error.message : "Extracting Wallet & Encryption Keys..."}
    </p>

    {error ? (
      <div className="mt-10 flex flex-col items-center gap-4">
        <button
          onClick={onReset}
          className="px-8 py-4 bg-red-600 hover:bg-red-700 text-white rounded-2xl font-black text-sm uppercase tracking-widest shadow-2xl shadow-red-900/40 transition-all active:scale-95 border border-red-500/30"
        >
          Generate New Keys (Warning: Old encrypted data will be unreadable)
        </button>
        <p className="text-[10px] text-slate-500 font-bold uppercase tracking-tighter">
          This will override the public key on the server for your {error.role} profile
        </p>
        <button
          onClick={() => window.location.reload()}
          className="text-slate-500 text-xs hover:underline mt-2"
        >
          Try Refreshing Page First
        </button>
      </div>
    ) : (
      <div className="mt-8 flex gap-2">
        <div className="w-3 h-3 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
        <div className="w-3 h-3 bg-emerald-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
        <div className="w-3 h-3 bg-indigo-500 rounded-full animate-bounce"></div>
      </div>
    )}
  </div>
);

// --- Component: Protective Route Wrapper ---
const ProtectedRoute = ({ children, requiredRole }) => {
  const { account, userRole, isLoading } = useWeb3();

  // Fallback check from localStorage if context is still syncing
  const storageRoleStr = localStorage.getItem('userRole');
  const storageRole = storageRoleStr ? (isNaN(storageRoleStr) ? ROLES[storageRoleStr] : parseInt(storageRoleStr)) : null;
  const effectiveRole = userRole !== ROLES.NONE ? userRole : (storageRole || ROLES.GUEST);

  console.log('🛡️ [ProtectedRoute] Check:', {
    requiredRole,
    contextRole: userRole,
    storageRole,
    effectiveRole,
    account: !!account
  });

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-indigo-600 bg-slate-50">
        <Loader2 className="w-10 h-10 animate-spin" />
      </div>
    );
  }

  if (!account) {
    return <Navigate to="/" replace />;
  }

  // Handle Guest / Pending Approval
  if (effectiveRole === ROLES.GUEST || effectiveRole === ROLES.NONE) {
    // If they are specifically trying to access a page requiring a role, but are a guest
    if (requiredRole && requiredRole !== ROLES.GUEST) {
      return <Navigate to="/pending-approval" replace />;
    }
  }

  if (requiredRole && effectiveRole !== requiredRole) {
    return (
      <div className="min-h-screen pt-32 text-center px-4">
        <div className="max-w-md mx-auto p-8 card-premium border-red-100">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-slate-900 mb-2">Access Denied</h2>
          <p className="text-slate-600">You do not have permission to view this page. (Your role: {effectiveRole})</p>
        </div>
      </div>
    );
  }

  return children;
};

// --- Component: App Routes Configuration ---
function AppRoutes() {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<Home />} />
      <Route path="/claim" element={<ClaimAccount />} />
      <Route path="/pending-approval" element={<PendingApproval />} />

      {/* Protected Layout Routes */}
      <Route element={<MainLayout />}>

        {/* Super Admin */}
        <Route
          path="/admin/*"
          element={
            <ProtectedRoute requiredRole={ROLES.SUPER_ADMIN}>
              <SuperAdminDashboard />
            </ProtectedRoute>
          }
        />

        {/* Hospital Admin */}
        <Route
          path="/hospital/*"
          element={
            <ProtectedRoute requiredRole={ROLES.HOSPITAL_ADMIN}>
              <HospitalAdminDashboard />
            </ProtectedRoute>
          }
        />

        {/* Doctor */}
        <Route
          path="/doctor/*"
          element={
            <ProtectedRoute requiredRole={ROLES.DOCTOR}>
              <Routes>
                <Route index element={<DoctorDashboard />} />
                <Route path="consultation/:appointmentId" element={<ConsultationPage />} />
                <Route path="patients" element={<DoctorPatients />} />
                <Route path="appointments" element={<DoctorAppointments />} />
                <Route path="records" element={<MedicalRecords />} />
              </Routes>
            </ProtectedRoute>
          }
        />

        {/* Patient */}
        <Route
          path="/patient"
          element={
            <ProtectedRoute requiredRole={ROLES.PATIENT}>
              <PatientLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<PatientDashboard />} />
          <Route path="profile" element={<PatientProfile />} />
          <Route path="appointments" element={<PatientAppointments />} />
          <Route path="records" element={<MedicalRecords />} />
        </Route>

        {/* Assistant */}
        <Route
          path="/assistant"
          element={
            <ProtectedRoute requiredRole={ROLES.ASSISTANT}>
              <Outlet />
            </ProtectedRoute>
          }
        >
          <Route index element={<AssistantDashboard />} />
          <Route path="tasks" element={<AssistantTasks />} />
          <Route path="calendar" element={<AssistantCalendar />} />
        </Route>

        {/* IoT Dashboard (Public for Demo) */}
        <Route path="/iot" element={<IoTDashboard />} />
      </Route>

      {/* Fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

// --- Main App Entry ---
function App() {
  return (
    <Web3AuthProvider>
      <AppContent />
    </Web3AuthProvider>
  );
}

// --- Hard Block Guard ---
// If isInitializing → show loading spinner (always).
// If user is loggedIn but user.address or user.privateKey is MISSING → show loading spinner.
// Otherwise → render the app normally.
function AppContent() {
  const { isInitializing, loggedIn, user, loadingStage, authError, resetIdentity } = useWeb3Auth();

  // Gate 1: If we have a critical auth error (like missing keys), block with Reset option
  if (authError) {
    return <LoadingSpinner error={authError} onReset={resetIdentity} />;
  }

  // Gate 2: Still initializing Web3Auth SDK
  if (isInitializing) {
    return <LoadingSpinner text={loadingStage || "Initializing Secure Wallet..."} />;
  }

  // Gate 3: User IS logged in, but wallet data is incomplete — hard block
  if (loggedIn && (!user?.address || !user?.privateKey)) {
    return <LoadingSpinner text="Extracting Wallet Credentials..." />;
  }

  // All clear — render the app
  return (
    <Web3Provider>
      <Router>
        <AppRoutes />
        <ExportKeyButton />
      </Router>
    </Web3Provider>
  );
}

export default App;
