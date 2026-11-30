import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../hooks/useAuth';
import { login } from '../services/api';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { setAuth } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) { toast.error('Preencha e-mail e senha.'); return; }
    setLoading(true);
    try {
      const { data } = await login(email.trim(), password);
      setAuth(data.user, data.access, data.refresh);
      navigate('/');
    } catch {
      toast.error('E-mail ou senha inválidos.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-primary flex flex-col">
      {/* Header */}
      <div className="flex flex-col items-center pt-16 pb-10 px-6">
        <div className="w-20 h-20 bg-white rounded-2xl flex items-center justify-center shadow-lg mb-4">
          <span className="text-4xl">⚡</span>
        </div>
        <h1 className="text-2xl font-black text-white tracking-widest">HIPERDINÂMICA</h1>
        <p className="text-green-200 text-sm mt-1">Solar Engineering</p>
      </div>

      {/* Card */}
      <div className="flex-1 bg-gray-50 rounded-t-3xl px-6 pt-8 pb-10">
        <h2 className="text-xl font-bold text-gray-800 text-center mb-1">Bem-vindo!</h2>
        <p className="text-gray-500 text-sm text-center mb-7">Faça login para iniciar sua vistoria.</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Usuário</label>
            <input
              type="email" value={email} onChange={e => setEmail(e.target.value)}
              placeholder="seu@email.com" autoComplete="email"
              className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-sm bg-white focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Senha</label>
            <input
              type="password" value={password} onChange={e => setPassword(e.target.value)}
              placeholder="••••••••" autoComplete="current-password"
              className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-sm bg-white focus:outline-none focus:border-primary"
            />
          </div>
          <button
            type="submit" disabled={loading}
            className="w-full bg-primary text-white font-bold py-4 rounded-2xl mt-2 disabled:opacity-60 active:scale-95 transition-transform"
          >
            {loading ? 'Entrando...' : 'ENTRAR'}
          </button>
          <button type="button" className="w-full text-primary text-sm font-medium py-2">
            Esqueci minha senha
          </button>
        </form>

        {/* Tips */}
        <div className="mt-8 bg-primary-light rounded-2xl p-4 space-y-2">
          {[
            'Tire as fotos na horizontal (deitada).',
            'Prefira horários com boa luz natural.',
            'Mantenha a câmera limpa.',
            'Todas as fotos são obrigatórias!',
          ].map(tip => (
            <div key={tip} className="flex items-start gap-2">
              <span className="text-primary font-bold text-sm mt-0.5">✓</span>
              <span className="text-sm text-primary-dark">{tip}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
