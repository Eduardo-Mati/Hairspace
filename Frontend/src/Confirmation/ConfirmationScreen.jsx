import { useEffect, useState } from 'react';
import { Clock, CheckCircle2, AlertTriangle, Home } from 'lucide-react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PrimaryButton } from '../components/PrimaryButton';
import { api } from '../lib/api';
import { getBarbershopTheme } from '../lib/barbershopTheme';
import { formatPrice } from '../lib/format';
import './ConfirmationScreen.css';

const MONTH_NAMES_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function formatDate(d) {
  const [y, m, day] = d.split('-');
  return `${day} de ${MONTH_NAMES_SHORT[parseInt(m) - 1]} de ${y}`;
}

const LOCATION_LABELS = {
  barbershop: '💈 Na barbearia',
  home: '🏠 A domicílio',
};

export function ConfirmationScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { bookingId: routeBookingId } = useParams();
  const [searchParams] = useSearchParams();
  const bookingId = routeBookingId || location.state?.bookingId;
  const confirmationCode = searchParams.get('code') || location.state?.confirmationCode;

  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(Boolean(bookingId && confirmationCode));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!bookingId || !confirmationCode) {
      setLoading(false);
      return undefined;
    }

    let active = true;
    const loadBooking = () => api.getBooking(bookingId, confirmationCode)
      .then((data) => {
        if (active) {
          setBooking(data);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    setLoading(true);
    loadBooking();
    const intervalId = window.setInterval(loadBooking, 30000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [bookingId, confirmationCode]);

  if (loading) {
    return (
      <div className="confirmation">
        <div className="confirmation__body">
          <p style={{ color: 'var(--color-dim)', fontFamily: 'var(--font-sans)' }}>
            Carregando seu agendamento...
          </p>
        </div>
      </div>
    );
  }

  if (!bookingId || !confirmationCode || !booking) {
    return (
      <div className="confirmation">
        <div className="confirmation__body">
          <p style={{ color: 'var(--color-dim)', fontFamily: 'var(--font-sans)' }}>
            {error || 'Não foi possível localizar este agendamento.'}
          </p>
          <PrimaryButton onClick={() => navigate('/')}>Voltar para o início</PrimaryButton>
        </div>
      </div>
    );
  }

  // Status real, devolvido pelo backend: 'pending' | 'confirmed' | 'rejected'
  const status = booking.status;

  const isPending   = status === 'pending';
  const isConfirmed = status === 'confirmed';
  const isRejected  = status === 'rejected';
  const isRescheduleProposed = status === 'reschedule_proposed';
  const isCancelled = status === 'cancelled';
  const isCompleted = status === 'completed';
  const theme = getBarbershopTheme(booking);

  return (
    <div className="confirmation barbershop-theme" style={theme}>
      <div className="confirmation__body">
        {error && <p className="confirmation__error" role="alert">{error}</p>}
        {/* Ícone de status */}
        <div className={`confirmation__icon confirmation__icon--${status}`}>
          {(isPending || isRescheduleProposed) && <Clock size={36} />}
          {(isConfirmed || isCompleted) && <CheckCircle2 size={36} />}
          {(isRejected || isCancelled) && <AlertTriangle size={36} />}
        </div>

        {/* Título e subtítulo */}
        <div>
          {isPending && (
            <>
              <h2 className="confirmation__title">Solicitação enviada!</h2>
              <p className="confirmation__subtitle confirmation__subtitle--pending">
                O profissional vai confirmar seu horário em breve.
              </p>
            </>
          )}
          {isConfirmed && (
            <>
              <h2 className="confirmation__title">Reserva confirmada!</h2>
              <p className="confirmation__subtitle confirmation__subtitle--confirmed">
                Até lá, estamos te esperando.
              </p>
            </>
          )}
          {isRejected && (
            <>
              <h2 className="confirmation__title">Horário indisponível</h2>
              <p className="confirmation__subtitle confirmation__subtitle--rejected">
                Infelizmente esse horário não está disponível.
              </p>
            </>
          )}
          {isRescheduleProposed && (
            <>
              <h2 className="confirmation__title">Remarcação proposta</h2>
              <p className="confirmation__subtitle confirmation__subtitle--pending">
                Consulte seus agendamentos para responder à nova data e horário.
              </p>
            </>
          )}
          {isCancelled && (
            <>
              <h2 className="confirmation__title">Agendamento cancelado</h2>
              <p className="confirmation__subtitle confirmation__subtitle--rejected">
                O cancelamento foi registrado.
              </p>
            </>
          )}
          {isCompleted && (
            <>
              <h2 className="confirmation__title">Atendimento concluído</h2>
              <p className="confirmation__subtitle confirmation__subtitle--confirmed">
                Obrigado por escolher a Hairspace.
              </p>
            </>
          )}
        </div>

        {/* Card de resumo */}
        <div className="confirmation__card">
          <div className="confirmation__card-header">
            <span className="confirmation__card-title">Resumo</span>
            <span className={`status-badge status-badge--${status}`}>
              {({
                pending: 'Aguardando',
                confirmed: 'Confirmado',
                rejected: 'Recusado',
                reschedule_proposed: 'Remarcação proposta',
                cancelled: 'Cancelado',
                completed: 'Concluído',
              })[status] || status}
            </span>
          </div>
          <div className="confirmation__card-body">
            <Row label="Barbearia" value={booking.barbershop_name} />
            <Row label="Serviço"   value={booking.service_name} />
            <Row label="Profissional" value={booking.professional_name || 'A definir'} />
            <Row label="Nome"     value={booking.client_name} />
            <Row label="Data"     value={formatDate(booking.booking_date)} />
            <Row label="Horário"  value={booking.booking_time} />
            <Row label="Local"    value={LOCATION_LABELS[booking.location] || '—'} />
            <Row label="WhatsApp" value={booking.client_phone} />
            {booking.price_cents_snapshot !== null && (
              <Row label="Preço do serviço" value={formatPrice(booking.price_cents_snapshot)} />
            )}
            {booking.home_fee_cents > 0 && (
              <Row label="Deslocamento" value={formatPrice(booking.home_fee_cents)} />
            )}
            {isRescheduleProposed && (
              <Row
                label="Nova proposta"
                value={`${formatDate(booking.proposed_booking_date)} às ${booking.proposed_booking_time}`}
              />
            )}
          </div>
        </div>
      </div>

      <div className="confirmation__bottom">
        {booking.client_user_id ? (
          <PrimaryButton fullWidth onClick={() => navigate('/client/bookings')}>
            <Home size={16} />
            Ver meus agendamentos
          </PrimaryButton>
        ) : (
          <PrimaryButton fullWidth onClick={() => navigate('/')}>
            <Home size={16} />
            Voltar para o início
          </PrimaryButton>
        )}
      </div>
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="confirmation__row">
      <span className="confirmation__row-label">{label}</span>
      <span className="confirmation__row-value">{value}</span>
    </div>
  );
}
