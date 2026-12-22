import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastContainer } from './components/ToastContainer';
import { AdminProvider, useAdmin } from './context/AdminContext';
import { DashboardPage } from './pages/DashboardPage';
import { GisMapPage } from './pages/GisMapPage';
import { LoginPage } from './pages/LoginPage';
import { MenusPage } from './pages/MenusPage';
import { OrdersPage } from './pages/OrdersPage';
import { RestaurantsPage } from './pages/RestaurantsPage';

const ProtectedAdminRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { adminUser } = useAdmin();
  if (!adminUser) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

export const App: React.FC = () => {
  return (
    <AdminProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedAdminRoute>
                <DashboardPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/gis-map"
            element={
              <ProtectedAdminRoute>
                <GisMapPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/restaurants"
            element={
              <ProtectedAdminRoute>
                <RestaurantsPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/menus"
            element={
              <ProtectedAdminRoute>
                <MenusPage />
              </ProtectedAdminRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <ProtectedAdminRoute>
                <OrdersPage />
              </ProtectedAdminRoute>
            }
          />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
        <ToastContainer />
      </BrowserRouter>
    </AdminProvider>
  );
};

export default App;
