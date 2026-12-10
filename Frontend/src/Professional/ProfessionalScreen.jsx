import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Bell, CalendarDays, Check, LogOut, RefreshCw, Send, X } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useProfessionalAuth } from '../Authentication/useProfessionalAuth';
import { api } from '../lib/api';
import { formatPrice } from '../lib/format';
import { ProfessionalAvailabilityPanel } from './ProfessionalAvailabilityPanel';
import './ProfessionalScreen.css';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const STATUS_LABELS = {
  pending: 'Aguardando',
  confirmed: 'Confirmado',
  rejected: 'Recusado',
  reschedule_proposed: 'Remarcação proposta',
  cancelled: 'Cancelado',
  completed: 'Concluído',
};

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function dateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getToday() {
  const today = new Date();
  return dateKey(today.getFullYear(), today.getMonth(), today.getDate());
}

function formatDate(value) {
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

export function ProfessionalScreen() {
  const navigate = useNavigate();
  const { session, logout } = useProfessionalAuth();
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [selectedDate, setSelectedDate] = useState(getToday);
  const [bookings, setBookings] = useState([]);
  const [earnings, setEarnings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [proposalDrafts, setProposalDrafts] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [messages, setMessages] = useState({});
  const [messageDrafts, setMessageDrafts] = useState({});

  const loadData = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    setError('');
    try {
      const [bookingData, earningsData] = await Promise.all([
        api.getProfessionalBookings(month),
        api.getProfessionalEarnings(month),
      ]);
      setBookings(bookingData);
      setEarnings(earningsData);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [month]);

  useEffect(() => {
    loadData();
    const intervalId = window.setInterval(() => loadData(), 30000);
    return () => window.clearInterval(intervalId);
  }, [loadData]);

  useEffect(() => {
    api.getNotifications('professional')
      .then(setNotifications)
      .catch(() => setNotifications([]));
    const intervalId = window.setInterval(() => {
      api.getNotifications('professional')
        .then(setNotifications)
        .catch(() => undefined);
    }, 30000);
    return () => window.clearInterval(intervalId);
  }, []);

  const loadMessages = useCallback(async (bookingId) => {
    try {
      const data = await api.getProfessionalBookingMessages(bookingId);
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
      await api.postProfessionalBookingMessage(bookingId, body);
      setMessageDrafts((current) => ({ ...current, [bookingId]: '' }));
      await loadMessages(bookingId);
    } catch (sendError) {
      setError(sendError.message);
    }
  };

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

  const [yearValue, monthValue] = month.split('-').map(Number);
  const year = yearValue;
  const monthIndex = monthValue - 1;
  const calendarDays = useMemo(() => {
    const first = new Date(year, monthIndex, 1).getDay();
    const count = new Date(year, monthIndex + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)];
  }, [monthIndex, year]);

  const bookingDateSet = useMemo(() => {
    const days = new Set();
    for (const booking of bookings) {
      if (booking.booking_date.startsWith(month)) days.add(booking.booking_date);
      if (booking.proposed_booking_date?.startsWith(month)) {
        days.add(booking.proposed_booking_date);
      }
    }
    return days;
  }, [bookings, month]);

  const selectedBookings = useMemo(() => bookings.filter((booking) => (
    booking.booking_date === selectedDate
    || booking.proposed_booking_date === selectedDate
  )), [bookings, selectedDate]);

  const changeMonth = (delta) => {
    const next = new Date(year, monthIndex + delta, 1);
    const nextMonth = monthKey(next);
    setMonth(nextMonth);
    setSelectedDate(`${nextMonth}-01`);
  };

  const updateBooking = async (booking, status, proposal = {}) => {
    setUpdatingId(booking.id);
    setError('');
    setMessage('');
    try {
      const updated = await api.updateProfessionalBooking(booking.id, status, proposal);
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

  const submitProposal = (booking) => {
    const draft = proposalDrafts[booking.id] || { date: selectedDate, time: '10:00' };
    updateBooking(booking, 'reschedule_proposed', {
      proposed_date: draft.date,
      proposed_time: draft.time,
    });
  };

  const handleLogout = () => {
    logout();
    navigate('/professional/login', { replace: true });
  };

  return (
    <main className="professional-screen">
      <header className="professional-header">
        <Link to="/" aria-label="Voltar ao mapa"><ArrowLeft size={17} /> Hairspace</Link>
        <div>
          <span className="professional-notifications" title="Notificações">
            <Bell size={16} />
            {notifications.filter((item) => !item.read_at).length > 0 && (
              <b>{notifications.filter((item) => !item.read_at).length}</b>
            )}
          </span>
          <span>{session?.user?.name}</span>
          <button type="button" onClick={handleLogout}><LogOut size={15} /> Sair</button>
        </div>
      </header>

      <section className="professional-content">
        <div className="professional-heading">
          <div>
            <p>Área profissional</p>
            <h1>Minha agenda</h1>
          </div>
          <button
            type="button"
            className="professional-refresh"
            onClick={() => loadData(true)}
            disabled={refreshing}
          >
            <RefreshCw size={15} />
            {refreshing ? 'Atualizando...' : 'Atualizar'}
          </button>
        </div>

        {notifications.length > 0 && (
          <section className="professional-notifications-panel" aria-label="Notificações">
            {notifications.slice(0, 3).map((notification) => (
              <button
                key={notification.id}
                type="button"
                className={!notification.read_at ? 'is-unread' : ''}
                onClick={() => {
                  api.markNotificationRead(notification.id, 'professional')
                    .then(() => setNotifications((current) => current.map((item) => (
                      item.id === notification.id ? { ...item, read_at: new Date().toISOString() } : item
                    ))))
                    .catch(() => undefined);
                }}
              >
                <strong>{notification.title}</strong>
                <span>{notification.body}</span>
              </button>
            ))}
          </section>
        )}

        <section className="professional-earnings" aria-label="Ganhos do mês">
          <div>
            <span>Ganhos em {MONTHS[monthIndex]}</span>
            <strong>{formatPrice(earnings?.total_cents || 0)}</strong>
          </div>
          <p>
            {earnings?.completed_count || 0} atendimentos concluídos.
            {' '}Considera apenas o valor dos serviços, sem taxa de deslocamento.
          </p>
        </section>

        {error && <p className="professional-error" role="alert">{error}</p>}
        {message && <p className="professional-message" role="status">{message}</p>}

        <div className="professional-layout">
          <section className="professional-calendar" aria-labelledby="calendar-title">
            <div className="professional-calendar__nav">
              <button type="button" onClick={() => changeMonth(-1)} aria-label="Mês anterior">‹</button>
              <h2 id="calendar-title">{MONTHS[monthIndex]} {year}</h2>
              <button type="button" onClick={() => changeMonth(1)} aria-label="Próximo mês">›</button>
            </div>
            <div className="professional-calendar__grid">
              {WEEKDAYS.map((day) => (
                <span className="professional-calendar__weekday" key={day}>{day}</span>
              ))}
              {calendarDays.map((day, index) => {
                if (!day) return <span key={`empty-${index}`} />;
                const key = dateKey(year, monthIndex, day);
                const hasBookings = bookingDateSet.has(key);
                return (
                  <button
                    type="button"
                    key={key}
                    className={[
                      'professional-calendar__day',
                      key === selectedDate ? 'is-selected' : '',
                      hasBookings ? 'has-bookings' : '',
                    ].filter(Boolean).join(' ')}
                    aria-label={`${day}${hasBookings ? ', há agendamentos' : ''}`}
                    aria-pressed={key === selectedDate}
                    onClick={() => setSelectedDate(key)}
                  >
                    {day}
                    {hasBookings && <span aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
            <p className="professional-calendar__legend">
              <span /> Dias com agendamentos
            </p>
          </section>

          <section className="professional-day" aria-labelledby="day-title">
            <div className="professional-day__heading">
              <div>
                <p><CalendarDays size={14} /> Agenda do dia</p>
                <h2 id="day-title">{formatDate(selectedDate)}</h2>
              </div>
            </div>
            {loading && <p className="professional-empty">Carregando agenda...</p>}
            {!loading && selectedBookings.length === 0 && (
              <p className="professional-empty">Nenhum agendamento neste dia.</p>
            )}
            <div className="professional-bookings" aria-live="polite">
              {selectedBookings.map((booking) => {
                const isProposalDate = booking.proposed_booking_date === selectedDate;
                const time = isProposalDate
                  ? booking.proposed_booking_time
                  : booking.booking_time;
                return (
                  <article className="professional-booking" key={booking.id}>
                    <div className="professional-booking__heading">
                      <time>{time}</time>
                      <span className={`professional-status professional-status--${booking.status}`}>
                        {STATUS_LABELS[booking.status] || booking.status}
                      </span>
                    </div>
                    <dl>
                      <div><dt>Cliente</dt><dd>{booking.client_name} · {booking.client_phone}</dd></div>
                      <div><dt>Serviço</dt><dd>{booking.service_name}</dd></div>
                      <div><dt>Local</dt><dd>{booking.location === 'home'
                        ? `Domicílio: ${booking.home_address}`
                        : booking.barbershop_name}
                      </dd></div>
                      <div><dt>Valor do serviço</dt><dd>{booking.price_cents_snapshot === null
                        ? '—'
                        : formatPrice(booking.price_cents_snapshot)}
                      </dd></div>
                      {booking.home_fee_cents > 0 && (
                        <div><dt>Deslocamento</dt><dd>{formatPrice(booking.home_fee_cents)}</dd></div>
                      )}
                      {booking.proposed_booking_date && (
                        <div>
                          <dt>Proposta</dt>
                          <dd>{formatDate(booking.proposed_booking_date)} às {booking.proposed_booking_time}</dd>
                        </div>
                      )}
                    </dl>

                    {['pending', 'confirmed'].includes(booking.status) && (
                      <div className="professional-booking__actions">
                        {booking.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={updatingId === booking.id}
                              onClick={() => updateBooking(booking, 'confirmed')}
                            >
                              <Check size={14} /> Confirmar
                            </button>
                            <button
                              type="button"
                              className="is-danger"
                              disabled={updatingId === booking.id}
                              onClick={() => updateBooking(booking, 'rejected')}
                            >
                              <X size={14} /> Recusar
                            </button>
                          </>
                        )}
                        <div className="professional-proposal">
                          <label>
                            Nova data
                            <input
                              type="date"
                              min={getToday()}
                              value={proposalDrafts[booking.id]?.date || selectedDate}
                              onChange={(event) => setProposalDrafts((current) => ({
                                ...current,
                                [booking.id]: {
                                  ...current[booking.id],
                                  date: event.target.value,
                                  time: current[booking.id]?.time || '10:00',
                                },
                              }))}
                            />
                          </label>
                          <label>
                            Horário
                            <input
                              type="time"
                              step="1800"
                              value={proposalDrafts[booking.id]?.time || '10:00'}
                              onChange={(event) => setProposalDrafts((current) => ({
                                ...current,
                                [booking.id]: {
                                  ...current[booking.id],
                                  date: current[booking.id]?.date || selectedDate,
                                  time: event.target.value,
                                },
                              }))}
                            />
                          </label>
                          <button
                            type="button"
                            disabled={updatingId === booking.id}
                            onClick={() => submitProposal(booking)}
                          >
                            Propor remarcação
                          </button>
                        </div>
                      </div>
                    )}
                    {booking.status === 'confirmed' && (
                      <button
                        type="button"
                        className="professional-booking__complete"
                        disabled={updatingId === booking.id}
                        onClick={() => updateBooking(booking, 'completed')}
                      >
                        Marcar como concluído
                      </button>
                    )}
                    {!['cancelled', 'completed', 'rejected'].includes(booking.status) && (
                      <details
                        className="professional-booking__chat"
                        onToggle={(event) => {
                          if (event.currentTarget.open) loadMessages(booking.id);
                        }}
                      >
                        <summary>Conversar com o cliente</summary>
                        <div className="professional-booking__chat-list">
                          {(messages[booking.id] || []).map((chatMessage) => (
                            <p
                              key={chatMessage.id}
                              className={chatMessage.sender_user_id === session?.user?.id ? 'mine' : ''}
                            >
                              <strong>{chatMessage.sender_name}</strong>
                              <span>{chatMessage.body}</span>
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
                      <details className="professional-booking__history">
                        <summary>Histórico</summary>
                        <ul>
                          {booking.events.map((event) => (
                            <li key={event.id}>
                              {STATUS_LABELS[event.to_status] || event.to_status || 'Criado'}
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
        </div>
        <ProfessionalAvailabilityPanel month={month} />
      </section>
    </main>
  );
}
