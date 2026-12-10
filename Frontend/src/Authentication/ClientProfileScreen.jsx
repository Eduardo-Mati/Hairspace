import { useEffect, useState } from 'react';
import { ArrowLeft, MapPin, Save, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useClientAuth } from './useClientAuth';
import { api } from '../lib/api';
import './ClientProfileScreen.css';

export function ClientProfileScreen() {
  const { session, updateUser } = useClientAuth();
  const [user, setUser] = useState(session?.user || null);
  const [name, setName] = useState(session?.user?.name || '');
  const [address, setAddress] = useState(session?.user?.address || '');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    api.getCurrentUser()
      .then((currentUser) => {
        if (!active) return;
        setUser(currentUser);
        setName(currentUser.name || '');
        setAddress(currentUser.address || '');
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, []);

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const updatedUser = await api.updateClientProfile({
        name: name.trim(),
        address: address.trim(),
      });
      setUser(updatedUser);
      setName(updatedUser.name || '');
      setAddress(updatedUser.address || '');
      updateUser(updatedUser);
      setMessage('Perfil atualizado.');
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="client-profile">
      <header className="client-profile__header">
        <Link to="/client/bookings"><ArrowLeft size={17} /> Meus agendamentos</Link>
        <Link to="/" className="client-profile__map-link"><MapPin size={16} /> Mapa</Link>
      </header>

      <section className="client-profile__card">
        <div className="client-profile__intro">
          <span className="client-profile__icon" aria-hidden="true"><UserRound size={22} /></span>
          <div>
            <p className="client-profile__eyebrow">Sua conta</p>
            <h1>Meu perfil</h1>
            <p>Atualize seu nome e endereço. Telefone e e-mail não podem ser alterados aqui.</p>
          </div>
        </div>

        {error && <p className="client-profile__error" role="alert">{error}</p>}
        {message && <p className="client-profile__message" role="status">{message}</p>}
        {loading ? (
          <p className="client-profile__state">Carregando perfil...</p>
        ) : (
          <form className="client-profile__form" onSubmit={saveProfile}>
            <label htmlFor="client-profile-name">Nome</label>
            <input
              id="client-profile-name"
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
              autoComplete="name"
              required
            />

            <label htmlFor="client-profile-address">Endereço</label>
            <textarea
              id="client-profile-address"
              name="address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              maxLength={500}
              autoComplete="street-address"
              rows={3}
            />

            <label htmlFor="client-profile-phone">Telefone</label>
            <input id="client-profile-phone" value={user?.phone || 'Não informado'} readOnly />

            <label htmlFor="client-profile-email">E-mail</label>
            <input id="client-profile-email" value={user?.email || 'Não informado'} readOnly />

            <button type="submit" disabled={saving}>
              <Save size={16} aria-hidden="true" />
              {saving ? 'Salvando...' : 'Salvar alterações'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
