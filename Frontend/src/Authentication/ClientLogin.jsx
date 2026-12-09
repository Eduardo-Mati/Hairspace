import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useClientAuth } from './useClientAuth';
import './Login.css';

export function ClientLoginScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useClientAuth();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async (event) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await api.login({ phone, password });
      login(data);
      navigate(location.state?.from?.pathname || '/client/bookings', { replace: true });
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-screen">
      <section className="login-card" aria-labelledby="client-login-title">
        <div className="login-card__brand">Hairspace</div>
        <p className="login-card__eyebrow">Área do cliente</p>
        <h1 id="client-login-title">Entre na sua conta</h1>
        <p className="login-card__description">
          Acesse para solicitar e acompanhar seus agendamentos.
        </p>
        <form className="login-form" onSubmit={handleLogin}>
          <label htmlFor="client-phone">Telefone</label>
          <input
            id="client-phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 11))}
            maxLength={11}
            required
          />

          <label htmlFor="client-password">Senha</label>
          <input
            id="client-password"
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
        <p className="login-card__description">
          Ainda não tem conta?
          {' '}<Link to="/client/register" state={location.state}>Criar conta</Link>
        </p>
        <Link className="login-card__back" to="/">Voltar ao mapa</Link>
      </section>
    </main>
  );
}
