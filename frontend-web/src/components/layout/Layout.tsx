import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, FileText, LogOut, Zap } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => { logout(); navigate('/login'); };

  return (
    <div className="min-h-screen flex bg-gray-50">
      {/* Sidebar */}
      <aside className="w-64 bg-white shadow-lg flex flex-col">
        {/* Logo */}
        <div className="p-6 bg-green-700">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-lg p-2">
              <Zap className="w-6 h-6 text-green-700" />
            </div>
            <div>
              <p className="text-white font-bold text-sm leading-tight">HIPERDINÂMICA</p>
              <p className="text-green-200 text-xs">Solar Engineering</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-1">
          <NavLink to="/" end className={({ isActive }) =>
            `flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
              isActive ? 'bg-green-50 text-green-700' : 'text-gray-600 hover:bg-gray-50'
            }`
          }>
            <LayoutDashboard className="w-5 h-5" /> Dashboard
          </NavLink>
          <NavLink to="/solicitacoes" className={({ isActive }) =>
            `flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
              isActive ? 'bg-green-50 text-green-700' : 'text-gray-600 hover:bg-gray-50'
            }`
          }>
            <FileText className="w-5 h-5" /> Vistorias
          </NavLink>
        </nav>

        {/* User */}
        <div className="p-4 border-t">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 bg-green-100 rounded-full flex items-center justify-center">
              <span className="text-green-700 font-bold text-sm">{user?.nome?.[0]?.toUpperCase()}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-800 truncate">{user?.nome}</p>
              <p className="text-xs text-gray-500 capitalize">{user?.tipo}</p>
            </div>
          </div>
          <button onClick={handleLogout}
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-red-600 transition-colors w-full px-2 py-1">
            <LogOut className="w-4 h-4" /> Sair
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
