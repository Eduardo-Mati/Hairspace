import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useClientAuth } from './useClientAuth';
import './Login.css';

export function ClientRegisterScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useClientAuth();
  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const data = await api.registerClient(form);
      login(data);
      navigate(location.state?.from?.pathname || '/client/bookings', { replace: true });
    } catch (registerError) {
      setError(registerError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="login-screen">
      <section className="login-card" aria-labelledby="client-register-title">
        <div className="login-card__brand">Hairspace</div>
        <p className="login-card__eyebrow">Nova conta</p>
        <h1 id="client-register-title">Cadastre-se</h1>
        <p className="login-card__description">
          Use seu telefone e senha para acompanhar seus agendamentos.
        </p>
        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="client-name">Nome</label>
          <input
            id="client-name"
            type="text"
            autoComplete="name"
            maxLength={120}
            value={form.name}
            onChange={(event) => update('name', event.target.value)}
            required
          />

          <label htmlFor="register-phone">Telefone</label>
          <input
            id="register-phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            maxLength={11}
            value={form.phone}
            onChange={(event) => update(
              'phone',
              event.target.value.replace(/\D/g, '').slice(0, 11),
            )}
            required
          />

          <label htmlFor="client-address">Endereço (opcional)</label>
          <input
            id="client-address"
            type="text"
            autoComplete="street-address"
            maxLength={500}
            value={form.address}
            onChange={(event) => update('address', event.target.value)}
          />

          <label htmlFor="register-password">Senha</label>
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={form.password}
            onChange={(event) => update('password', event.target.value)}
            required
          />
          {error && <p className="login-form__error" role="alert">{error}</p>}
          <button type="submit" disabled={submitting}>
            {submitting ? 'Criando conta...' : 'Criar conta'}
          </button>
        </form>
        <p className="login-card__description">
          Já tem conta? <Link to="/client/login">Entrar</Link>
        </p>
        <Link className="login-card__back" to="/">Voltar ao mapa</Link>
      </section>
    </main>
  );
}
