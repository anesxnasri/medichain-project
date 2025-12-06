import { useState } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Web3Provider, useWeb3 } from './contexts/Web3Context';
import { ROLES } from './utils/constants';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import SuperAdminDashboard from './pages/SuperAdminDashboard';
import HospitalAdminDashboard from './pages/HospitalAdminDashboard';
import DoctorDashboard from './pages/DoctorDashboard';
import PatientDashboard from './pages/PatientDashboard';
import AssistantDashboard from './pages/AssistantDashboard';


function DashboardRouter() {
  const { account, userRole, isLoading } = useWeb3();


  if (!account) {
    return <Home />;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-purple-50">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-16 w-16 border-b-4 border-blue-600 mb-4"></div>
          <p className="text-gray-600 text-lg">Loading...</p>
        </div>
      </div>
    );
  }

  // Route based on user role
  switch (userRole) {
    case ROLES.SUPER_ADMIN:
      return <SuperAdminDashboard />;
    case ROLES.HOSPITAL_ADMIN:
      return <HospitalAdminDashboard />;
    case ROLES.DOCTOR:
      return <DoctorDashboard />;
    case ROLES.PATIENT:
      return <PatientDashboard />;
    case ROLES.ASSISTANT:
      return <AssistantDashboard />;
    default:
      return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-purple-50 py-12 px-4 sm:px-6 lg:px-8">
          <div className="max-w-md w-full space-y-8 bg-white p-10 rounded-xl shadow-2xl text-center">
            <svg className="mx-auto h-16 w-16 text-yellow-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <h2 className="mt-6 text-3xl font-extrabold text-gray-900">
              Account Not Registered
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Your wallet address is not registered in the system.
            </p>
            <div className="mt-8 bg-blue-50 p-4 rounded-lg">
              <p className="text-blue-800 font-medium mb-2">How to join?</p>
              <p className="text-sm text-blue-600">
                Please contact your <strong>Hospital Administrator</strong> to create an account for you. They will need your wallet address below:
              </p>
              <div className="mt-3 p-2 bg-white border border-blue-200 rounded font-mono text-xs break-all select-all">
                {account}
              </div>
            </div>
          </div>
        </div>
      );
  }
}

function App() {
  return (
    <Web3Provider>
      <Router>
        <div className="min-h-screen bg-gray-50">
          <Navbar />
          <Routes>
            <Route path="/*" element={<DashboardRouter />} />
          </Routes>
        </div>
      </Router>
    </Web3Provider>
  );
}

export default App;
