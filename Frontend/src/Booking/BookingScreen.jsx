import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  MapPin,
  UserRound,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useClientAuth } from '../Authentication/useClientAuth';
import { PrimaryButton } from '../components/PrimaryButton';
import { TimeChip } from '../components/TimeChip';
import { api } from '../lib/api';
import { formatPrice } from '../lib/format';
import { getBarbershopTheme } from '../lib/barbershopTheme';
import './BookingScreen.css';

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];
const DAY_NAMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function MiniCalendar({ selected, onSelect }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  const changeMonth = (change) => {
    const next = new Date(viewYear, viewMonth + change, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  return (
    <div className="mini-cal">
      <div className="mini-cal__nav">
        <button
          type="button"
          className="mini-cal__nav-btn"
          aria-label="Mês anterior"
          onClick={() => changeMonth(-1)}
        >
          <ChevronLeft size={18} />
        </button>
        <span className="mini-cal__month">{MONTH_NAMES[viewMonth]} {viewYear}</span>
        <button
          type="button"
          className="mini-cal__nav-btn"
          aria-label="Próximo mês"
          onClick={() => changeMonth(1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="mini-cal__days-header">
        {DAY_NAMES.map((day) => <div key={day} className="mini-cal__day-name">{day}</div>)}
      </div>
      <div className="mini-cal__grid">
        {cells.map((day, index) => {
          if (!day) return <div key={`empty-${index}`} />;
          const date = new Date(viewYear, viewMonth, day);
          const key = [
            viewYear,
            String(viewMonth + 1).padStart(2, '0'),
            String(day).padStart(2, '0'),
          ].join('-');
          const disabled = date < today;
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(key)}
              className={`mini-cal__day${key === selected
                ? ' mini-cal__day--selected'
                : disabled ? ' mini-cal__day--disabled' : ''}`}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function formatDate(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

export function BookingScreen() {
  const navigate = useNavigate();
  const { session } = useClientAuth();
  const { barbershopId, serviceId } = useParams();
  const [barbershop, setBarbershop] = useState(null);
  const [professionals, setProfessionals] = useState([]);
  const [professionalId, setProfessionalId] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [location, setLocation] = useState('barbershop');
  const [homeAddress, setHomeAddress] = useState(session?.user?.address || '');
  const [estimate, setEstimate] = useState(null);
  const [estimateAddress, setEstimateAddress] = useState('');
  const [slots, setSlots] = useState([]);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [professionalsLoading, setProfessionalsLoading] = useState(false);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [estimateLoading, setEstimateLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [slotsError, setSlotsError] = useState('');

  const service = barbershop?.services?.find((item) => String(item.id) === serviceId);
  const professional = professionals.find((item) => String(item.id) === professionalId);
  const theme = getBarbershopTheme(barbershop);
  const estimateIsCurrent = location === 'home'
    && estimate
    && estimateAddress === homeAddress.trim();
  const valid = Boolean(
    barbershop
    && service
    && professional
    && date
    && time
    && availableSlots.includes(time)
    && (location !== 'home' || (homeAddress.trim() && estimateIsCurrent)),
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.getBarbershop(barbershopId)
      .then((data) => {
        if (active) setBarbershop(data);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [barbershopId]);

  useEffect(() => {
    if (!barbershop || !service) return undefined;
    let active = true;
    setProfessionalsLoading(true);
    setProfessionals([]);
    setProfessionalId('');
    api.getBarbershopProfessionals(barbershop.id, service.id)
      .then((data) => {
        if (!active) return;
        setProfessionals(data);
        if (data.length === 1) setProfessionalId(String(data[0].id));
      })
      .catch((loadError) => {
        if (active) setError(loadError.message);
      })
      .finally(() => { if (active) setProfessionalsLoading(false); });
    return () => { active = false; };
  }, [barbershop, service]);

  useEffect(() => {
    if (!date || !professionalId || !service || !barbershop) {
      setSlots([]);
      setAvailableSlots([]);
      setTime('');
      return undefined;
    }

    let active = true;
    setSlotsLoading(true);
    setSlotsError('');
    setSlots([]);
    setAvailableSlots([]);
    api.getAvailableSlots(barbershop.id, service.id, professionalId, date)
      .then((result) => {
        if (!active) return;
        setSlots(result.slots);
        setAvailableSlots(result.available);
        setTime((current) => (result.available.includes(current) ? current : ''));
      })
      .catch((loadError) => {
        if (active) setSlotsError(loadError.message);
      })
      .finally(() => { if (active) setSlotsLoading(false); });
    return () => { active = false; };
  }, [barbershop, date, professionalId, service]);

  const handleEstimate = async () => {
    setEstimateLoading(true);
    setEstimate(null);
    setEstimateAddress('');
    setError('');
    try {
      const result = await api.estimateHomeService(barbershop.id, homeAddress.trim());
      setEstimate(result);
      setEstimateAddress(homeAddress.trim());
    } catch (estimateError) {
      setError(estimateError.message);
    } finally {
      setEstimateLoading(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!valid || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const booking = await api.createBooking({
        date,
        time,
        location,
        barbershop_id: barbershop.id,
        service_id: service.id,
        professional_id: professional.id,
        ...(location === 'home' ? { home_address: homeAddress.trim() } : {}),
      });
      navigate(`/confirmation/${booking.id}?code=${encodeURIComponent(booking.confirmation_code)}`, {
        state: { bookingId: booking.id, confirmationCode: booking.confirmation_code },
      });
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="booking barbershop-theme" style={theme}>
      <header className="screen-header">
        <button
          className="booking__back"
          type="button"
          aria-label="Voltar à barbearia"
          onClick={() => navigate(`/barbershops/${barbershopId}`)}
        >
          <ArrowLeft size={18} aria-hidden="true" />
          <span>Voltar</span>
        </button>
        <Link className="booking__account" to="/client/bookings">Meus agendamentos</Link>
      </header>

      {loading && <p className="screen-state">Carregando barbearia...</p>}
      {!loading && error && <p className="screen-state screen-state--error">{error}</p>}
      {!loading && !error && !service && (
        <div className="booking__invalid">
          <p className="screen-state screen-state--error">Serviço não encontrado nesta barbearia.</p>
        </div>
      )}

      {!loading && !error && service && (
        <>
          <div className="booking__context">
            <p className="booking__context-shop">{barbershop.name}</p>
            <h2>{service.name}</h2>
            <p>{formatPrice(service.price_cents)} · {service.duration_minutes} min</p>
          </div>
          <form className="booking__form" onSubmit={handleSubmit}>
            <div className="booking__field">
              <label className="booking__label" htmlFor="booking-professional">
                <UserRound size={14} /> Profissional
              </label>
              <select
                className="booking__input"
                id="booking-professional"
                value={professionalId}
                onChange={(event) => {
                  setProfessionalId(event.target.value);
                  setTime('');
                }}
                disabled={professionalsLoading || professionals.length === 0}
                required
              >
                <option value="">
                  {professionalsLoading ? 'Carregando...' : 'Selecione um profissional'}
                </option>
                {professionals.map((person) => (
                  <option key={person.id} value={person.id}>{person.name}</option>
                ))}
              </select>
              {!professionalsLoading && professionals.length === 0 && (
                <p className="booking__hint">Este serviço ainda não tem profissional disponível.</p>
              )}
            </div>

            <div className="booking__field">
              <label className="booking__label"><MapPin size={14} /> Local do atendimento</label>
              <div className="booking__location-toggle">
                <button
                  type="button"
                  className={`booking__location-opt${location === 'barbershop' ? ' booking__location-opt--selected' : ''}`}
                  onClick={() => {
                    setLocation('barbershop');
                    setEstimate(null);
                    setEstimateAddress('');
                  }}
                >
                  <span className="loc-icon">💈</span>
                  <span className="loc-label">Na barbearia</span>
                  <span className="loc-sub">{barbershop.address}</span>
                </button>
                <button
                  type="button"
                  className={`booking__location-opt${location === 'home' ? ' booking__location-opt--selected' : ''}`}
                  onClick={() => setLocation('home')}
                >
                  <span className="loc-icon">🏠</span>
                  <span className="loc-label">A domicílio</span>
                  <span className="loc-sub">Consulte a taxa de deslocamento</span>
                </button>
              </div>
              {location === 'home' && (
                <div className="booking__home-address">
                  <label className="booking__label" htmlFor="home-address">Endereço do atendimento</label>
                  <input
                    className="booking__input"
                    id="home-address"
                    type="text"
                    autoComplete="street-address"
                    maxLength={500}
                    value={homeAddress}
                    onChange={(event) => {
                      setHomeAddress(event.target.value);
                      setEstimate(null);
                      setEstimateAddress('');
                    }}
                    required
                  />
                  <p className="booking__privacy-note">
                    Para calcular a rota, o endereço será enviado ao OpenRouteService.
                  </p>
                  <button
                    type="button"
                    className="booking__estimate"
                    onClick={handleEstimate}
                    disabled={!homeAddress.trim() || estimateLoading}
                  >
                    {estimateLoading ? 'Calculando...' : 'Calcular deslocamento'}
                  </button>
                  {estimateIsCurrent && (
                    <p className="booking__estimate-result" role="status">
                      Rota aproximada: {(estimate.distance_meters / 1000).toFixed(1)} km ·
                      {' '}{formatPrice(estimate.home_fee_cents)}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="booking__field">
              <label className="booking__label">
                <Calendar size={14} /> Data
                {date && <span className="booking__label-date-val">— {formatDate(date)}</span>}
              </label>
              <MiniCalendar selected={date} onSelect={(value) => {
                setDate(value);
                setTime('');
              }} />
            </div>

            <div className="booking__field">
              <label className="booking__label">Horário</label>
              <div className="booking__chips">
                {slotsLoading && <p className="screen-state">Verificando horários...</p>}
                {(!professionalId || !date) && (
                  <p className="booking__hint">Selecione profissional e data para consultar horários.</p>
                )}
                {!slotsLoading && slotsError && (
                  <p className="screen-state screen-state--error">{slotsError}</p>
                )}
                {!slotsLoading && !slotsError && slots.map((slot) => (
                  <TimeChip
                    key={slot}
                    time={slot}
                    selected={time === slot}
                    disabled={!availableSlots.includes(slot)}
                    onSelect={setTime}
                  />
                ))}
                {!slotsLoading && date && professionalId && slots.length === 0 && (
                  <p className="booking__hint">Não há expediente cadastrado para esta data.</p>
                )}
                {!slotsLoading && slots.length > 0 && availableSlots.length === 0 && (
                  <p className="booking__hint">Não há horários livres nesta data.</p>
                )}
              </div>
            </div>

            {error && <p className="screen-state screen-state--error" role="alert">{error}</p>}
            <p className="booking__signed-in">Agendando como {session?.user?.name}</p>
            <div className="screen-cta">
              <PrimaryButton
                type="submit"
                fullWidth
                disabled={!valid || submitting || slotsLoading || estimateLoading}
              >
                {submitting ? 'Enviando...' : 'Solicitar reserva'}
              </PrimaryButton>
            </div>
          </form>
        </>
      )}
    </div>
  );
}
