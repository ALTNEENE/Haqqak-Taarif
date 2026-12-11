import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { AuthPage } from './pages/AuthPage';
import { StaffAuthPage } from './pages/StaffAuthPage';
import { SudaPassVerifyPage } from './pages/SudaPassVerifyPage';
import { VerifyReceiptPage } from './pages/VerifyReceiptPage';
import { OfficerDashboard } from './pages/OfficerDashboard';
import { CitizenDashboard } from './pages/CitizenDashboard';
import { AdminDashboard } from './pages/AdminDashboard';

function ProtectedRoute({ allowedRole, loginPath = '/', children }) {
  const { token, user } = useAuthStore();
  if (!token || !user) {
    return <Navigate to={loginPath} replace />;
  }
  if (allowedRole && user.role !== allowedRole) {
    if (user.role === 'ADMIN') return <Navigate to="/admin" replace />;
    if (user.role === 'OFFICER') return <Navigate to="/officer" replace />;
    return <Navigate to="/citizen" replace />;
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Citizen & Public Inquiry Home */}
        <Route path="/" element={<AuthPage />} />
        <Route path="/sudapass/3ds-verify" element={<SudaPassVerifyPage />} />
        <Route path="/verify" element={<VerifyReceiptPage />} />
        <Route path="/verify/:code" element={<VerifyReceiptPage />} />

        {/* Hidden Direct URLs for Officer & Admin Authentication */}
        <Route path="/staff/login" element={<StaffAuthPage initialTab="login" />} />
        <Route path="/officer/login" element={<StaffAuthPage initialTab="login" roleHint="OFFICER" />} />
        <Route path="/admin/login" element={<StaffAuthPage initialTab="login" roleHint="ADMIN" />} />
        <Route path="/officer/activate" element={<StaffAuthPage initialTab="activate" roleHint="OFFICER" />} />
        <Route path="/staff/activate" element={<StaffAuthPage initialTab="activate" roleHint="OFFICER" />} />

        <Route
          path="/officer"
          element={
            <ProtectedRoute allowedRole="OFFICER" loginPath="/officer/login">
              <OfficerDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/citizen"
          element={
            <ProtectedRoute allowedRole="USER" loginPath="/">
              <CitizenDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRole="ADMIN" loginPath="/admin/login">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
