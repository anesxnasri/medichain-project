import React from 'react';
import { Outlet } from 'react-router-dom';

const PatientLayout = () => {
  return (
    <div className="patient-layout fade-in">
      {/* 
          MainLayout provides: Sidebar, Header, Global Padding.
          PatientLayout acts as the route container for nested patient pages.
      */}
      <Outlet />
    </div>
  );
};

export default PatientLayout;
