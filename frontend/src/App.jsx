import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from './store/authStore';
import { AuthPage } from './pages/AuthPage';
import { SudaPassVerifyPage } from './pages/SudaPassVerifyPage';
import { VerifyReceiptPage } from './pages/VerifyReceiptPage';
import { OfficerDashboard } from './pages/OfficerDashboard';
import { CitizenDashboard } from './pages/CitizenDashboard';
import { AdminDashboard } from './pages/AdminDashboard';

function ProtectedRoute({ allowedRole, children }) {
  const { token, user } = useAuthStore();
  if (!token || !user) {
    return <Navigate to="/" replace />;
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
        <Route path="/" element={<AuthPage />} />
        <Route path="/sudapass/3ds-verify" element={<SudaPassVerifyPage />} />
        <Route path="/verify" element={<VerifyReceiptPage />} />
        <Route path="/verify/:code" element={<VerifyReceiptPage />} />

        <Route
          path="/officer"
          element={
            <ProtectedRoute allowedRole="OFFICER">
              <OfficerDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/citizen"
          element={
            <ProtectedRoute allowedRole="USER">
              <CitizenDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRole="ADMIN">
              <AdminDashboard />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
