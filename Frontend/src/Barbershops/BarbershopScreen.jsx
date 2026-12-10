import { useEffect, useState } from 'react';
import { ArrowLeft, Image, MapPin, PackageOpen, Scissors } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { PrimaryButton } from '../components/PrimaryButton';
import { api } from '../lib/api';
import { formatPrice } from '../lib/format';
import { getBarbershopTheme } from '../lib/barbershopTheme';
import './BarbershopScreen.css';

export function BarbershopScreen() {
  const navigate = useNavigate();
  const { barbershopId } = useParams();
  const [barbershop, setBarbershop] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api.getBarbershop(barbershopId)
      .then((data) => {
        if (active) setBarbershop(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [barbershopId]);

  const theme = getBarbershopTheme(barbershop);

  return (
    <main className="barbershop-screen" style={theme}>
      <header className="screen-header">
        <button
          className="barbershop-screen__back"
          type="button"
          aria-label="Voltar ao mapa"
          onClick={() => navigate('/')}
        >
          <ArrowLeft size={18} aria-hidden="true" />
          <span>Voltar</span>
        </button>
      </header>

      <div className="barbershop-screen__body">
        {loading && <p className="screen-state">Carregando barbearia...</p>}
        {!loading && error && (
          <p className="screen-state screen-state--error">{error}</p>
        )}
        {!loading && !error && barbershop && (
          <>
            <div className="barbershop-screen__intro">
              <div className="barbershop-screen__intro-copy">
                <span className="barbershop-screen__eyebrow">
                  {barbershop.business_type === 'salon' ? 'Salão' : 'Barbearia'}
                </span>
                <h1>{barbershop.name}</h1>
                <p><MapPin size={16} aria-hidden="true" />{barbershop.address}</p>
              </div>
              <div className="barbershop-screen__actions">
                <button
                  className="barbershop-screen__products"
                  type="button"
                  onClick={() => navigate(`/barbershops/${barbershop.id}/products`)}
                >
                  <PackageOpen size={17} aria-hidden="true" />
                  Ver produtos
                </button>
                <button
                  className="barbershop-screen__products"
                  type="button"
                  onClick={() => navigate(`/portfolio?barbershop_id=${barbershop.id}`)}
                >
                  <Image size={17} aria-hidden="true" />
                  Ver portfólio
                </button>
              </div>
            </div>

            <section
              className="barbershop-screen__service-section"
              aria-labelledby="barbershop-services-title"
            >
              <div className="barbershop-screen__section-heading">
                <div>
                  <span className="barbershop-screen__eyebrow">Escolha o que combina com você</span>
                  <h2 id="barbershop-services-title">Serviços</h2>
                </div>
                {barbershop.services.length > 0 && (
                  <span className="barbershop-screen__service-count">
                    {barbershop.services.length}
                  </span>
                )}
              </div>
              <div className="barbershop-screen__services">
                {barbershop.services.map((service) => (
                  <article className="barbershop-service" key={service.id}>
                    <div className="barbershop-service__main">
                      <span className="barbershop-service__icon" aria-hidden="true">
                        <Scissors size={19} />
                      </span>
                      <div className="barbershop-service__details">
                        <div className="barbershop-service__heading">
                          <h3>{service.name}</h3>
                          <span>{formatPrice(service.price_cents)}</span>
                        </div>
                        {service.description && <p>{service.description}</p>}
                        <small>{service.duration_minutes} min</small>
                      </div>
                    </div>
                    <button
                      className="barbershop-service__choose"
                      type="button"
                      aria-label={`Agendar ${service.name}`}
                      onClick={() => navigate(
                        `/barbershops/${barbershop.id}/services/${service.id}/booking`
                      )}
                    >
                      Agendar
                    </button>
                  </article>
                ))}
                {barbershop.services.length === 0 && (
                  <p className="screen-state">Esta barbearia ainda não tem serviços disponíveis.</p>
                )}
              </div>
            </section>
          </>
        )}
      </div>

      {!loading && error && (
        <div className="barbershop-screen__footer">
          <PrimaryButton fullWidth onClick={() => navigate('/')}>Voltar ao mapa</PrimaryButton>
        </div>
      )}
    </main>
  );
}
