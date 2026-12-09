import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useProfessionalAuth } from './useProfessionalAuth';
import './Login.css';

export function ProfessionalLoginScreen() {
  const navigate = useNavigate();
  const { login } = useProfessionalAuth();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const data = await api.login({ phone, password });
      login(data);
      navigate('/professional', { replace: true });
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-screen">
      <section className="login-card" aria-labelledby="professional-login-title">
        <div className="login-card__brand">Hairspace</div>
        <p className="login-card__eyebrow">Área profissional</p>
        <h1 id="professional-login-title">Acesse sua agenda</h1>
        <p className="login-card__description">
          Entre com o telefone e a senha cadastrados pela administração.
        </p>
        <form className="login-form" onSubmit={handleLogin}>
          <label htmlFor="professional-phone">Telefone</label>
          <input
            id="professional-phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            maxLength={11}
            value={phone}
            onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 11))}
            required
          />
          <label htmlFor="professional-password">Senha</label>
          <input
            id="professional-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          {error && <p className="login-form__error" role="alert">{error}</p>}
          <button type="submit" disabled={submitting}>
            {submitting ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
        <Link className="login-card__back" to="/">Voltar ao mapa</Link>
      </section>
    </main>
  );
}
