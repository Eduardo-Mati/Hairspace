import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Bell, LogOut, RefreshCw, Send } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useClientAuth } from '../Authentication/useClientAuth';
import { PrimaryButton } from '../components/PrimaryButton';
import { api } from '../lib/api';
import { formatPrice } from '../lib/format';
import './ClientBookingsScreen.css';

const STATUS_LABELS = {
  pending: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  rejected: 'Recusado',
  reschedule_proposed: 'Remarcação proposta',
  cancelled: 'Cancelado',
  completed: 'Concluído',
};

function formatDate(value) {
  if (!value) return '—';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

export function ClientBookingsScreen() {
  const navigate = useNavigate();
  const { session, logout } = useClientAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [notificationError, setNotificationError] = useState('');
  const [notificationLoading, setNotificationLoading] = useState(true);
  const [messages, setMessages] = useState({});
  const [messageDrafts, setMessageDrafts] = useState({});

  const loadBookings = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    setError('');
    try {
      setBookings(await api.getClientBookings());
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
    api.getNotifications('client')
      .then((data) => {
        setNotifications(data);
        setNotificationError('');
      })
      .catch((loadError) => setNotificationError(loadError.message))
      .finally(() => setNotificationLoading(false));
    const intervalId = window.setInterval(() => loadBookings(), 30000);
    return () => window.clearInterval(intervalId);
  }, [loadBookings]);

  const loadMessages = useCallback(async (bookingId) => {
    try {
      const data = await api.getClientBookingMessages(bookingId);
      setMessages((current) => ({
        ...current,
        [bookingId]: data,
      }));
    } catch (loadError) {
      setError(loadError.message);
    }
  }, []);

  const sendMessage = async (bookingId) => {
    const body = (messageDrafts[bookingId] || '').trim();
    if (!body) return;
    setError('');
    try {
      await api.postClientBookingMessage(bookingId, body);
      setMessageDrafts((current) => ({ ...current, [bookingId]: '' }));
      await loadMessages(bookingId);
    } catch (sendError) {
      setError(sendError.message);
    }
  };

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      api.getNotifications('client')
        .then((data) => {
          setNotifications(data);
          setNotificationError('');
        })
        .catch((loadError) => setNotificationError(loadError.message));
    }, 30000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const chatBookings = bookings.filter((booking) => (
      !['cancelled', 'completed', 'rejected'].includes(booking.status)
    ));
    if (chatBookings.length === 0) return undefined;
    const intervalId = window.setInterval(() => {
      chatBookings.forEach((booking) => loadMessages(booking.id));
    }, 5000);
    return () => window.clearInterval(intervalId);
  }, [bookings, loadMessages]);

  const updateBooking = async (booking, action, accept) => {
    setUpdatingId(booking.id);
    setError('');
    setMessage('');
    try {
      const updated = action === 'cancel'
        ? await api.cancelClientBooking(booking.id)
        : await api.respondToReschedule(booking.id, accept);
      setBookings((current) => current.map((item) => (
        item.id === updated.id ? updated : item
      )));
      setMessage('Agendamento atualizado.');
    } catch (updateError) {
      setError(updateError.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/client/login', { replace: true });
  };

  return (
    <main className="client-bookings">
      <header className="client-bookings__header">
        <Link to="/" aria-label="Voltar ao mapa"><ArrowLeft size={18} /> Mapa</Link>
        <div>
          <Link to="/client/profile">Meu perfil</Link>
          <span className="client-bookings__notifications" title="Notificações">
            <Bell size={16} />
            {notifications.filter((item) => !item.read_at).length > 0 && (
              <b>{notifications.filter((item) => !item.read_at).length}</b>
            )}
          </span>
          <span>{session?.user?.name}</span>
          <button type="button" onClick={handleLogout}><LogOut size={15} /> Sair</button>
        </div>
      </header>

      <section className="client-bookings__content">
        <div className="client-bookings__heading">
          <div>
            <p className="client-bookings__eyebrow">Sua conta</p>
            <h1>Meus agendamentos</h1>
            <p>Acompanhe confirmações, recusas e propostas de remarcação.</p>
          </div>
          <button
            type="button"
            className="client-bookings__refresh"
            onClick={() => loadBookings(true)}
            disabled={refreshing}
          >
            <RefreshCw size={15} />
            {refreshing ? 'Atualizando...' : 'Atualizar'}
          </button>
        </div>

        <section className="client-bookings__notifications-panel" aria-label="Notificações">
          <h2>Notificações</h2>
          {notificationError && (
            <p className="client-bookings__error" role="alert">{notificationError}</p>
          )}
          {notificationLoading && <p>Carregando notificações...</p>}
          {!notificationLoading && !notificationError && notifications.length === 0 && (
            <p>Você ainda não tem notificações.</p>
          )}
          {!notificationError && notifications.length > 0 && notifications.slice(0, 3).map((notification) => (
            <button
              key={notification.id}
              type="button"
              className={!notification.read_at ? 'is-unread' : ''}
              onClick={() => {
                api.markNotificationRead(notification.id, 'client')
                  .then(() => setNotifications((current) => current.map((item) => (
                    item.id === notification.id ? { ...item, read_at: new Date().toISOString() } : item
                  ))))
                  .catch((markError) => setNotificationError(markError.message));
              }}
            >
              <strong>{notification.title}</strong>
              <span>{notification.body}</span>
            </button>
          ))}
        </section>

        {message && <p className="client-bookings__message" role="status">{message}</p>}
        {error && <p className="client-bookings__error" role="alert">{error}</p>}
        {loading && <p className="client-bookings__empty">Carregando agendamentos...</p>}
        {!loading && !error && bookings.length === 0 && (
          <div className="client-bookings__empty">
            <p>Você ainda não tem agendamentos.</p>
            <PrimaryButton onClick={() => navigate('/')}>Encontrar uma barbearia</PrimaryButton>
          </div>
        )}

        <div className="client-bookings__list" aria-live="polite">
          {bookings.map((booking) => {
            const proposed = booking.status === 'reschedule_proposed';
            const cancellable = ['pending', 'confirmed', 'reschedule_proposed']
              .includes(booking.status);
            return (
              <article className="client-booking" key={booking.id}>
                <div className="client-booking__top">
                  <div>
                    <h2>{booking.barbershop_name}</h2>
                    <p>{booking.service_name} · {booking.professional_name || 'Profissional'}</p>
                  </div>
                  <span className={`client-booking__status client-booking__status--${booking.status}`}>
                    {STATUS_LABELS[booking.status] || booking.status}
                  </span>
                </div>
                <dl>
                  <div><dt>Data</dt><dd>{formatDate(booking.booking_date)}</dd></div>
                  <div><dt>Horário</dt><dd>{booking.booking_time}</dd></div>
                  <div>
                    <dt>Local</dt>
                    <dd>{booking.location === 'home' ? 'A domicílio' : 'Na barbearia'}</dd>
                  </div>
                  <div>
                    <dt>Serviço</dt>
                    <dd>{booking.price_cents_snapshot === null
                      ? '—'
                      : formatPrice(booking.price_cents_snapshot)}
                    </dd>
                  </div>
                  {booking.home_fee_cents > 0 && (
                    <div><dt>Deslocamento</dt><dd>{formatPrice(booking.home_fee_cents)}</dd></div>
                  )}
                  {proposed && (
                    <div className="client-booking__proposal">
                      <dt>Nova proposta</dt>
                      <dd>
                        {formatDate(booking.proposed_booking_date)} às {booking.proposed_booking_time}
                      </dd>
                    </div>
                  )}
                </dl>

                {proposed && (
                  <div className="client-booking__actions">
                    <button
                      type="button"
                      disabled={updatingId === booking.id}
                      onClick={() => updateBooking(booking, 'reschedule', true)}
                    >
                      Aceitar remarcação
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === booking.id}
                      onClick={() => updateBooking(booking, 'reschedule', false)}
                    >
                      Recusar proposta
                    </button>
                  </div>
                )}
                {cancellable && (
                  <button
                    type="button"
                    className="client-booking__cancel"
                    disabled={updatingId === booking.id}
                    onClick={() => updateBooking(booking, 'cancel')}
                  >
                    Cancelar agendamento
                  </button>
                )}
                {!['cancelled', 'completed', 'rejected'].includes(booking.status) && (
                  <details
                    className="client-booking__chat"
                    onToggle={(event) => {
                      if (event.currentTarget.open) loadMessages(booking.id);
                    }}
                  >
                    <summary>Conversar com o profissional</summary>
                    <div className="client-booking__chat-list">
                      {(messages[booking.id] || []).map((message) => (
                        <p
                          key={message.id}
                          className={message.sender_user_id === session?.user?.id ? 'mine' : ''}
                        >
                          <strong>{message.sender_name}</strong>
                          <span>{message.body}</span>
                        </p>
                      ))}
                    </div>
                    <form
                      onSubmit={(event) => {
                        event.preventDefault();
                        sendMessage(booking.id);
                      }}
                    >
                      <input
                        type="text"
                        maxLength={2000}
                        value={messageDrafts[booking.id] || ''}
                        onChange={(event) => setMessageDrafts((current) => ({
                          ...current,
                          [booking.id]: event.target.value,
                        }))}
                        placeholder="Escreva uma mensagem"
                      />
                      <button type="submit" aria-label="Enviar mensagem">
                        <Send size={15} />
                      </button>
                    </form>
                  </details>
                )}
                {booking.events?.length > 0 && (
                  <details className="client-booking__history">
                    <summary>Histórico de atualizações</summary>
                    <ul>
                      {booking.events.map((event) => (
                        <li key={event.id}>
                          {event.to_status
                            ? STATUS_LABELS[event.to_status] || event.to_status
                            : 'Solicitado'}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
