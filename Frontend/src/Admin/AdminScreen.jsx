import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CalendarDays,
  Check,
  LogOut,
  Palette,
  Scissors,
  Users,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../Authentication/useAdminAuth';
import { api } from '../lib/api';
import { formatPrice } from '../lib/format';
import { AdminProfessionalsPanel } from './AdminProfessionalsPanel';
import { AdminCatalogPanel } from './AdminCatalogPanel';
import './AdminScreen.css';

const STATUS_LABELS = {
  pending: 'Aguardando',
  confirmed: 'Confirmado',
  rejected: 'Recusado',
  reschedule_proposed: 'Remarcação proposta',
  cancelled: 'Cancelado',
  completed: 'Concluído',
};

const LOCATION_LABELS = {
  barbershop: 'Na barbearia',
  home: 'A domicílio',
};

function getToday() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toCustomizationDraft(barbershop) {
  return {
    name: barbershop.name,
    primary_color: barbershop.primary_color,
    accent_color: barbershop.accent_color,
    home_rate_cents_per_km: barbershop.home_rate_cents_per_km,
    home_min_fee_cents: barbershop.home_min_fee_cents,
    home_max_distance_meters: barbershop.home_max_distance_meters,
  };
}

function AdminBookingCalendar({ date, bookings, onSelect }) {
  const [year, monthNumber] = date.split('-').map(Number);
  const month = monthNumber - 1;
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const datesWithBookings = new Set();
  for (const booking of bookings) {
    if (booking.booking_date?.startsWith(date.slice(0, 7))) {
      datesWithBookings.add(booking.booking_date);
    }
    if (booking.proposed_booking_date?.startsWith(date.slice(0, 7))) {
      datesWithBookings.add(booking.proposed_booking_date);
    }
  }
  const cells = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  const changeMonth = (delta) => {
    const next = new Date(year, month + delta, 1);
    const key = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
    onSelect(key);
  };

  return (
    <div className="admin-calendar">
      <div className="admin-calendar__nav">
        <button type="button" onClick={() => changeMonth(-1)} aria-label="Mês anterior">‹</button>
        <strong>{MONTH_NAMES[month]} {year}</strong>
        <button type="button" onClick={() => changeMonth(1)} aria-label="Próximo mês">›</button>
      </div>
      <div className="admin-calendar__grid">
        {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((day, index) => (
          <span key={`${day}-${index}`}>{day}</span>
        ))}
        {cells.map((day, index) => {
          if (!day) return <i key={`empty-${index}`} />;
          const key = `${date.slice(0, 7)}-${String(day).padStart(2, '0')}`;
          const hasBookings = datesWithBookings.has(key);
          return (
            <button
              type="button"
              key={key}
              className={`${key === date ? 'is-selected' : ''}${hasBookings ? ' has-bookings' : ''}`}
              aria-label={`${day}${hasBookings ? ', há agendamentos' : ''}`}
              aria-pressed={key === date}
              onClick={() => onSelect(key)}
            >
              {day}{hasBookings && <span aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <p className="admin-calendar__legend"><span /> Dias com reservas</p>
    </div>
  );
}

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export function AdminScreen() {
  const navigate = useNavigate();
  const { session, logout } = useAdminAuth();
  const [barbershop, setBarbershop] = useState(null);
  const [draft, setDraft] = useState(null);
  const [activeTab, setActiveTab] = useState('bookings');
  const [date, setDate] = useState(getToday);
  const selectedMonth = date.slice(0, 7);
  const [bookings, setBookings] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [earnings, setEarnings] = useState(null);
  const [proposalDrafts, setProposalDrafts] = useState({});
  const [shopLoading, setShopLoading] = useState(true);
  const [shopError, setShopError] = useState('');
  const [dayLoading, setDayLoading] = useState(false);
  const [dayError, setDayError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [notificationError, setNotificationError] = useState('');
  const [updatingBooking, setUpdatingBooking] = useState(false);
  const [savingCustomization, setSavingCustomization] = useState(false);
  const [customizationError, setCustomizationError] = useState('');
  const [customizationMessage, setCustomizationMessage] = useState('');

  const handleAdminError = useCallback((err, setError) => {
    if (err.status === 401) {
      logout();
      return;
    }
    setError(err.message);
  }, [logout]);

  const loadNotifications = useCallback(async () => {
    try {
      setNotifications(await api.getNotifications('admin'));
      setNotificationError('');
    } catch (err) {
      handleAdminError(err, setNotificationError);
    } finally {
      setNotificationsLoading(false);
    }
  }, [handleAdminError]);

  useEffect(() => {
    loadNotifications();
    const intervalId = window.setInterval(loadNotifications, 30000);
    return () => window.clearInterval(intervalId);
  }, [loadNotifications]);

  const markNotificationRead = async (notification) => {
    try {
      await api.markNotificationRead(notification.id, 'admin');
      setNotifications((current) => current.map((item) => (
        item.id === notification.id
          ? { ...item, read_at: item.read_at || new Date().toISOString() }
          : item
      )));
    } catch (err) {
      handleAdminError(err, setNotificationError);
    }
  };

  useEffect(() => {
    let active = true;
    api.getAdminBarbershop()
      .then((data) => {
        if (!active) return;
        setBarbershop(data);
        setDraft(toCustomizationDraft(data));
      })
      .catch((err) => {
        if (active) handleAdminError(err, setShopError);
      })
      .finally(() => {
        if (active) setShopLoading(false);
      });

    return () => { active = false; };
  }, [handleAdminError]);

  useEffect(() => {
    if (!barbershop?.id || !selectedMonth) {
      setBookings([]);
      setEarnings(null);
      setDayLoading(false);
      setDayError('');
      setStatusError('');
      return undefined;
    }

    let active = true;
    setDayLoading(true);
    setDayError('');
    setStatusError('');
    setBookings([]);

    const loadMonth = () => Promise.all([
      api.getAdminBookingsForMonth(selectedMonth),
      api.getAdminEarnings(selectedMonth),
    ])
      .then(([monthBookings, monthlyEarnings]) => {
        if (!active) return;
        setDayError('');
        setBookings(monthBookings);
        setEarnings(monthlyEarnings);
      })
      .catch((err) => {
        if (active) handleAdminError(err, setDayError);
      })
      .finally(() => {
        if (active) setDayLoading(false);
      });

    loadMonth();
    const intervalId = window.setInterval(loadMonth, 30000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [barbershop?.id, handleAdminError, selectedMonth]);

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  const handleStatusChange = async (booking, status, proposal = {}) => {
    setUpdatingBooking(true);
    setStatusError('');
    setStatusMessage('');
    try {
      const requestProposal = status === 'reschedule_proposed'
        ? {
          proposed_date: proposal.proposed_date || proposal.date,
          proposed_time: proposal.proposed_time || proposal.time,
        }
        : {};
      const updated = await api.updateAdminBookingStatus(
        booking.id,
        status,
        requestProposal,
      );
      setBookings((current) => current.map((item) => (
        item.id === updated.id ? updated : item
      )));
      setStatusMessage('Agenda atualizada.');
    } catch (err) {
      handleAdminError(err, setStatusError);
    } finally {
      setUpdatingBooking(false);
    }
  };

  const selectedBookings = bookings.filter((booking) => (
    booking.booking_date === date || booking.proposed_booking_date === date
  ));

  const updateDraft = (field, value) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setCustomizationError('');
    setCustomizationMessage('');
  };

  const handleCustomizationSave = async (event) => {
    event.preventDefault();
    setSavingCustomization(true);
    setCustomizationError('');
    setCustomizationMessage('');

    try {
      const updated = await api.updateAdminBarbershop({
        name: draft.name.trim(),
        primary_color: draft.primary_color,
        accent_color: draft.accent_color,
        home_rate_cents_per_km: Number(draft.home_rate_cents_per_km),
        home_min_fee_cents: Number(draft.home_min_fee_cents),
        home_max_distance_meters: Number(draft.home_max_distance_meters),
      });
      setBarbershop(updated);
      setDraft(toCustomizationDraft(updated));
      setCustomizationMessage('Personalização salva.');
    } catch (err) {
      handleAdminError(err, setCustomizationError);
    } finally {
      setSavingCustomization(false);
    }
  };

  const previewStyle = draft ? {
    '--color-gold': draft.primary_color,
    '--color-gold-h': draft.accent_color,
  } : undefined;

  return (
    <main className="admin-screen">
      <header className="admin-header">
        <div>
          <span className="admin-header__brand">Hairspace</span>
          <span className="admin-header__divider">/</span>
          <span className="admin-header__label">Painel administrativo</span>
        </div>
        <div className="admin-header__account">
          <span>{session?.user?.name}</span>
          <button type="button" onClick={handleLogout} aria-label="Sair">
            <LogOut size={16} />
            Sair
          </button>
        </div>
      </header>

      <section className="admin-content">
        <div className="admin-title">
          <p>Área administrativa</p>
          <h1>{barbershop?.name || 'Sua barbearia'}</h1>
          {barbershop?.address && <span>{barbershop.address}</span>}
        </div>

        <section className="admin-notifications" aria-label="Notificações da unidade">
          <div className="admin-notifications__heading">
            <h2>
              <Bell size={17} aria-hidden="true" />
              Notificações
              {notifications.some((item) => !item.read_at) && (
                <span>{notifications.filter((item) => !item.read_at).length}</span>
              )}
            </h2>
            <button type="button" onClick={loadNotifications}>Atualizar</button>
          </div>
          {notificationError && (
            <p className="admin-notifications__error" role="alert">{notificationError}</p>
          )}
          {notificationsLoading && (
            <p className="admin-notifications__empty">Carregando notificações...</p>
          )}
          {!notificationsLoading && !notificationError && notifications.length === 0 && (
            <p className="admin-notifications__empty">Nenhuma notificação no momento.</p>
          )}
          {!notificationError && notifications.slice(0, 5).map((notification) => (
            <button
              key={notification.id}
              type="button"
              className={`admin-notifications__item${notification.read_at ? '' : ' is-unread'}`}
              aria-label={`Marcar como lida: ${notification.title}`}
              onClick={() => markNotificationRead(notification)}
            >
              <strong>{notification.title}</strong>
              <span>{notification.body}</span>
            </button>
          ))}
        </section>

        <nav className="admin-tabs" aria-label="Seções administrativas">
          <button
            type="button"
            className={activeTab === 'bookings' ? 'admin-tabs__tab is-active' : 'admin-tabs__tab'}
            aria-pressed={activeTab === 'bookings'}
            onClick={() => setActiveTab('bookings')}
          >
            <CalendarDays size={16} />
            Reservas
            {bookings.some((booking) => booking.status === 'pending') && (
              <span className="admin-tabs__badge">
                {bookings.filter((booking) => booking.status === 'pending').length}
              </span>
            )}
          </button>
          <button
            type="button"
            className={activeTab === 'customize' ? 'admin-tabs__tab is-active' : 'admin-tabs__tab'}
            aria-pressed={activeTab === 'customize'}
            onClick={() => setActiveTab('customize')}
          >
            <Palette size={16} />
            Personalização
          </button>
          <button
            type="button"
            className={activeTab === 'professionals' ? 'admin-tabs__tab is-active' : 'admin-tabs__tab'}
            aria-pressed={activeTab === 'professionals'}
            onClick={() => setActiveTab('professionals')}
          >
            <Users size={16} />
            Profissionais
          </button>
          <button
            type="button"
            className={activeTab === 'catalog' ? 'admin-tabs__tab is-active' : 'admin-tabs__tab'}
            aria-pressed={activeTab === 'catalog'}
            onClick={() => setActiveTab('catalog')}
          >
            <Scissors size={16} />
            Catálogos
          </button>
        </nav>

        {shopLoading && <p className="admin-state">Carregando sua barbearia...</p>}
        {!shopLoading && shopError && (
          <p className="admin-state admin-state--error" role="alert">{shopError}</p>
        )}

        {!shopLoading && !shopError && activeTab === 'bookings' && (
          <section className="admin-panel" aria-labelledby="bookings-title">
            <div className="admin-panel__heading">
              <div>
                <h2 id="bookings-title">Agenda mensal</h2>
                <p>Os dias destacados têm reservas. Selecione uma data para ver os detalhes.</p>
              </div>
            </div>

            <div className="admin-earnings">
              <span>Serviços concluídos no mês</span>
              <strong>{formatPrice(earnings?.total_cents || 0)}</strong>
              <small>
                {earnings?.completed_count || 0} atendimentos · taxa de deslocamento excluída
              </small>
            </div>

            {statusError && <p className="admin-state admin-state--error" role="alert">{statusError}</p>}
            {statusMessage && <p className="admin-state admin-state--success" role="status">{statusMessage}</p>}
            {dayLoading && <p className="admin-state">Carregando agenda e ganhos...</p>}
            {!dayLoading && dayError && (
              <p className="admin-state admin-state--error" role="alert">{dayError}</p>
            )}
            {!dayLoading && !dayError && (
              <div className="admin-calendar-layout">
                <AdminBookingCalendar
                  date={date}
                  bookings={bookings}
                  onSelect={setDate}
                />
                <section className="admin-date-bookings" aria-labelledby="selected-date-title">
                  <h3 id="selected-date-title">Reservas de {date}</h3>
                  {selectedBookings.length === 0 && (
                    <p className="admin-state">Nenhuma reserva nesta data.</p>
                  )}
                  {selectedBookings.map((booking) => (
                    <article className="admin-slot" key={booking.id}>
                      <div className="admin-slot__heading">
                        <time>
                          {booking.proposed_booking_date === date
                            ? booking.proposed_booking_time
                            : booking.booking_time}
                        </time>
                        <span className={`admin-status admin-status--${booking.status}`}>
                          {STATUS_LABELS[booking.status] || booking.status}
                        </span>
                      </div>
                      <dl className="admin-booking-details">
                        <div><dt>Cliente</dt><dd>{booking.client_name}</dd></div>
                        <div><dt>Telefone</dt><dd>{booking.client_phone}</dd></div>
                        <div><dt>Serviço</dt><dd>{booking.service_name}</dd></div>
                        <div><dt>Profissional</dt><dd>{booking.professional_name || 'Legado'}</dd></div>
                        <div><dt>Local</dt><dd>{LOCATION_LABELS[booking.location] || booking.location}</dd></div>
                        {booking.home_address && (
                          <div><dt>Endereço</dt><dd>{booking.home_address}</dd></div>
                        )}
                        {booking.home_fee_cents > 0 && (
                          <div><dt>Deslocamento</dt><dd>{formatPrice(booking.home_fee_cents)}</dd></div>
                        )}
                        {booking.proposed_booking_date && (
                          <div><dt>Proposta</dt><dd>
                            {booking.proposed_booking_date} às {booking.proposed_booking_time}
                          </dd></div>
                        )}
                      </dl>
                      {['pending', 'confirmed'].includes(booking.status) && (
                        <div className="admin-slot__actions">
                          {booking.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                className="admin-action admin-action--confirm"
                                disabled={updatingBooking}
                                onClick={() => handleStatusChange(booking, 'confirmed')}
                              >
                                <Check size={14} /> Confirmar
                              </button>
                              <button
                                type="button"
                                className="admin-action admin-action--reject"
                                disabled={updatingBooking}
                                onClick={() => handleStatusChange(booking, 'rejected')}
                              >
                                <X size={14} /> Recusar
                              </button>
                            </>
                          )}
                          <label className="admin-proposal-field">
                            Nova data
                            <input
                              type="date"
                              min={getToday()}
                              value={proposalDrafts[booking.id]?.date || date}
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
                          <label className="admin-proposal-field">
                            Horário
                            <input
                              type="time"
                              step="1800"
                              value={proposalDrafts[booking.id]?.time || '10:00'}
                              onChange={(event) => setProposalDrafts((current) => ({
                                ...current,
                                [booking.id]: {
                                  ...current[booking.id],
                                  date: current[booking.id]?.date || date,
                                  time: event.target.value,
                                },
                              }))}
                            />
                          </label>
                          <button
                            type="button"
                            className="admin-action admin-action--proposal"
                            disabled={updatingBooking}
                            onClick={() => handleStatusChange(
                              booking,
                              'reschedule_proposed',
                              proposalDrafts[booking.id] || { date, time: '10:00' },
                            )}
                          >
                            Propor remarcação
                          </button>
                        </div>
                      )}
                      {booking.status === 'confirmed' && (
                        <button
                          type="button"
                          className="admin-action admin-action--complete"
                          disabled={updatingBooking}
                          onClick={() => handleStatusChange(booking, 'completed')}
                        >
                          Marcar concluído
                        </button>
                      )}
                      {booking.events?.length > 0 && (
                        <p className="admin-booking-notice">
                          Última atualização: {STATUS_LABELS[booking.events.at(-1).to_status]
                            || booking.events.at(-1).to_status}
                        </p>
                      )}
                    </article>
                  ))}
                </section>
              </div>
            )}
          </section>
        )}

        {!shopLoading && !shopError && activeTab === 'professionals' && barbershop && (
          <AdminProfessionalsPanel barbershop={barbershop} onError={handleAdminError} />
        )}

        {!shopLoading && !shopError && activeTab === 'catalog' && (
          <AdminCatalogPanel onError={handleAdminError} />
        )}

        {!shopLoading && !shopError && activeTab === 'customize' && draft && (
          <section className="admin-panel admin-customization" aria-labelledby="customize-title">
            <div className="admin-panel__heading">
              <div>
                <h2 id="customize-title">Personalize sua barbearia</h2>
                <p>O nome e as cores aparecem no mapa e nas telas de reserva.</p>
              </div>
            </div>

            <div className="admin-customization__layout">
              <form className="admin-customization__form" onSubmit={handleCustomizationSave}>
                <label htmlFor="barbershop-name">Nome da barbearia</label>
                <input
                  id="barbershop-name"
                  type="text"
                  maxLength={120}
                  value={draft.name}
                  onChange={(event) => updateDraft('name', event.target.value)}
                  required
                />

                <label htmlFor="primary-color">Cor principal</label>
                <div className="admin-color-field">
                  <input
                    id="primary-color"
                    type="color"
                    value={draft.primary_color}
                    onChange={(event) => updateDraft('primary_color', event.target.value)}
                  />
                  <span>{draft.primary_color}</span>
                </div>

                <label htmlFor="accent-color">Cor de destaque</label>
                <div className="admin-color-field">
                  <input
                    id="accent-color"
                    type="color"
                    value={draft.accent_color}
                    onChange={(event) => updateDraft('accent_color', event.target.value)}
                  />
                  <span>{draft.accent_color}</span>
                </div>

                <label htmlFor="home-rate">Deslocamento por km (centavos)</label>
                <input
                  id="home-rate"
                  type="number"
                  min="0"
                  max="100000"
                  step="1"
                  value={draft.home_rate_cents_per_km}
                  onChange={(event) => updateDraft(
                    'home_rate_cents_per_km',
                    event.target.value,
                  )}
                  required
                />

                <label htmlFor="home-minimum">Taxa mínima domiciliar (centavos)</label>
                <input
                  id="home-minimum"
                  type="number"
                  min="0"
                  max="1000000"
                  step="1"
                  value={draft.home_min_fee_cents}
                  onChange={(event) => updateDraft('home_min_fee_cents', event.target.value)}
                  required
                />

                <label htmlFor="home-max-distance">Distância máxima da rota (metros)</label>
                <input
                  id="home-max-distance"
                  type="number"
                  min="1"
                  max="100000"
                  step="1"
                  value={draft.home_max_distance_meters}
                  onChange={(event) => updateDraft(
                    'home_max_distance_meters',
                    event.target.value,
                  )}
                  required
                />
                <p className="admin-rate-hint">
                  A taxa de deslocamento é calculada separadamente e não entra nos ganhos do profissional.
                </p>

                {customizationError && (
                  <p className="admin-state admin-state--error" role="alert">{customizationError}</p>
                )}
                {customizationMessage && (
                  <p className="admin-state admin-state--success" role="status">{customizationMessage}</p>
                )}
                <button className="admin-save" type="submit" disabled={savingCustomization}>
                  {savingCustomization ? 'Salvando...' : 'Salvar alterações'}
                </button>
              </form>

              <div className="admin-preview" style={previewStyle}>
                <p>Prévia</p>
                <article>
                  <span>Hairspace</span>
                  <h3>{draft.name || 'Sua barbearia'}</h3>
                  <button type="button">Agendar horário</button>
                </article>
              </div>
            </div>
          </section>
        )}
      </section>
    </main>
  );
}
