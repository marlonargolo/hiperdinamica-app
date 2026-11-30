import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useAuth } from './hooks/useAuth';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import NovaVistoriaPage from './pages/NovaVistoriaPage';
import DetalhePage from './pages/DetalhePage';

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

export default function App() {
  const { loadFromStorage } = useAuth();
  useEffect(() => { loadFromStorage(); }, []);

  return (
    <BrowserRouter basename="/cliente">
      <Toaster position="top-center" toastOptions={{ duration: 3000 }} />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<PrivateRoute><HomePage /></PrivateRoute>} />
        <Route path="/nova-vistoria" element={<PrivateRoute><NovaVistoriaPage /></PrivateRoute>} />
        <Route path="/vistoria/:id" element={<PrivateRoute><DetalhePage /></PrivateRoute>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
