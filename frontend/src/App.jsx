import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';

import { Web3Provider, useWeb3 } from './contexts/Web3Context';
import { Web3AuthProvider, useWeb3Auth } from './contexts/Web3AuthContext';
import { ROLES } from './utils/constants';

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
import RoomsDashboard from './pages/admin/RoomsDashboard';
import RoomDetails from './pages/admin/RoomDetails';
import AddDevice from './pages/admin/AddDevice';
import RoomsDevices from './pages/hospital/RoomsDevices';


/* ---------------------------
   Protected Route (FIXED)
----------------------------*/
const ProtectedRoute = ({ children, requiredRole }) => {
  const { account, userRole, authState } = useWeb3();
  const { isAuthenticated } = useWeb3Auth();

  // ⛔ WAIT until auth system is ready
  if (authState === 'initializing') return null;

  // ⛔ still syncing Web3Auth
  if (!isAuthenticated || !account) return <Navigate to="/" replace />;

  // ⛔ role check
  if (
    requiredRole !== undefined &&
    userRole !== requiredRole
  ) {
    return <Navigate to="/pending-approval" replace />;
  }

  return children;
};

/* ---------------------------
   Routes
----------------------------*/
function AppRoutes() {
  return (
    <Routes>

      {/* Public */}
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Home />} />
      <Route path="/claim" element={<ClaimAccount />} />
      <Route path="/pending-approval" element={<PendingApproval />} />

      {/* Layout Protected */}
      <Route element={<MainLayout />}>

        {/* Admin */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute requiredRole={ROLES.SUPER_ADMIN}>
              <SuperAdminDashboard />
            </ProtectedRoute>
          }
        />

        {/* Hospital */}
        <Route
          path="/hospital"
          element={
            <ProtectedRoute requiredRole={ROLES.HOSPITAL_ADMIN}>
              <HospitalAdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/hospital/rooms"
          element={
            <ProtectedRoute requiredRole={ROLES.HOSPITAL_ADMIN}>
              <RoomsDevices />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/rooms/:roomId"
          element={
            <ProtectedRoute requiredRole={ROLES.HOSPITAL_ADMIN}>
              <RoomDetails />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/rooms/:roomId/devices/add"
          element={
            <ProtectedRoute requiredRole={ROLES.HOSPITAL_ADMIN}>
              <AddDevice />
            </ProtectedRoute>
          }
        />

        {/* Doctor (FIXED: no nested <Routes>) */}
        <Route
          path="/doctor"
          element={
            <ProtectedRoute requiredRole={ROLES.DOCTOR}>
              <DoctorDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor/patients"
          element={
            <ProtectedRoute requiredRole={ROLES.DOCTOR}>
              <DoctorPatients />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor/appointments"
          element={
            <ProtectedRoute requiredRole={ROLES.DOCTOR}>
              <DoctorAppointments />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor/consultation/:appointmentId"
          element={
            <ProtectedRoute requiredRole={ROLES.DOCTOR}>
              <ConsultationPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/doctor/records"
          element={
            <ProtectedRoute requiredRole={ROLES.DOCTOR}>
              <MedicalRecords />
            </ProtectedRoute>
          }
        />

        {/* Patient (layout preserved) */}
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
              <AssistantDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assistant/tasks"
          element={
            <ProtectedRoute requiredRole={ROLES.ASSISTANT}>
              <AssistantTasks />
            </ProtectedRoute>
          }
        />
        <Route
          path="/assistant/calendar"
          element={
            <ProtectedRoute requiredRole={ROLES.ASSISTANT}>
              <AssistantCalendar />
            </ProtectedRoute>
          }
        />

        {/* IoT */}
        <Route path="/iot" element={<IoTDashboard />} />

      </Route>

      {/* fallback */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

/* ---------------------------
   Web3Auth Config
----------------------------*/
import { Web3AuthProvider as OfficialWeb3AuthProvider } from '@web3auth/modal/react';
import { WEB3AUTH_NETWORK, CHAIN_NAMESPACES } from '@web3auth/modal';

// ─── Phase 2: Fail-Fast Guard ─────────────────────────────────────────────────
const _clientId = import.meta.env.VITE_WEB3AUTH_CLIENT_ID;
if (!_clientId || _clientId === 'YOUR_CLIENT_ID' || _clientId.trim() === '') {
  throw new Error(
    '[WEB3AUTH CONFIG] VITE_WEB3AUTH_CLIENT_ID is missing or still a placeholder.\n' +
    'Action required:\n' +
    '  1. Go to https://dashboard.web3auth.io/\n' +
    '  2. Create / open your MediChain project (Sapphire Devnet)\n' +
    '  3. Copy the Client ID (starts with "B…")\n' +
    '  4. Add it to frontend/.env as VITE_WEB3AUTH_CLIENT_ID=<your_id>\n' +
    '  5. Restart the dev server'
  );
}
// ─────────────────────────────────────────────────────────────────────────────

const chainConfig = {
  chainNamespace: CHAIN_NAMESPACES.EIP155,
  chainId: import.meta.env.VITE_CHAIN_ID || "0x7a69",
  // IMPORTANT: Web3Auth runs in an iframe at https://wallet.web3auth.io
  // It CANNOT reach localhost:8545 directly due to browser isolation.
  // Use the backend RPC proxy (CORS-enabled) for Web3Auth's chain interactions.
  rpcTarget: import.meta.env.VITE_WEB3AUTH_RPC_URL || import.meta.env.VITE_RPC_URL || "http://127.0.0.1:3000/rpc-proxy",
  displayName: import.meta.env.VITE_CHAIN_NAME || "Hardhat Localhost",
  ticker: import.meta.env.VITE_CHAIN_TICKER || "ETH",
  tickerName: import.meta.env.VITE_CHAIN_TICKER_NAME || "Ethereum",
};
const _network = import.meta.env.VITE_WEB3AUTH_NETWORK || WEB3AUTH_NETWORK.SAPPHIRE_DEVNET;

// ─── Phase 2: Config Diagnostics ─────────────────────────────────────────────
console.log('[WEB3AUTH CONFIG]', {
  clientIdPresent: true,
  clientIdLength: _clientId.length,
  network: _network,
  envMode: import.meta.env.MODE,
});

// ─── Phase 4: Chain Config Diagnostics ───────────────────────────────────────
console.log('[CHAIN CONFIG]', {
  chainId: chainConfig.chainId,
  rpcTarget: chainConfig.rpcTarget,
  network: _network,
  displayName: chainConfig.displayName,
});
// ─────────────────────────────────────────────────────────────────────────────

const config = {
  web3AuthOptions: {
    clientId: _clientId,
    web3AuthNetwork: _network,
    chainConfig,
    uiConfig: {
      uxMode: 'redirect',
      appName: 'MediChain',
      theme: 'dark',
    },
  },
};

/* ---------------------------
   App Root
----------------------------*/
function App() {
  return (
    <Router>
      <OfficialWeb3AuthProvider config={config}>
        <Web3AuthProvider>
          <Web3Provider>
            <AppRoutes />
          </Web3Provider>
        </Web3AuthProvider>
      </OfficialWeb3AuthProvider>
    </Router>
  );
}

export default App;