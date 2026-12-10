import { useEffect, useState } from 'react';
import { ArrowLeft, Image, MapPin, X } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { getBarbershopTheme } from '../lib/barbershopTheme';
import './PortfolioScreen.css';

export function PortfolioScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const barbershopId = searchParams.get('barbershop_id');
  const [barbershop, setBarbershop] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const portfolioRequest = api.getPortfolio(barbershopId);
    const barbershopRequest = barbershopId
      ? api.getBarbershop(barbershopId)
      : Promise.resolve(null);

    Promise.all([portfolioRequest, barbershopRequest])
      .then(([portfolio, shop]) => {
        if (!active) return;
        setPhotos(portfolio);
        setBarbershop(shop);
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
    if (!selected) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selected]);

  const theme = getBarbershopTheme(barbershop);
  const returnTo = barbershopId ? `/barbershops/${barbershopId}` : '/';

  return (
    <main className="portfolio barbershop-theme" style={theme}>
      <header className="screen-header">
        <button
          className="screen-back-btn"
          type="button"
          aria-label={barbershop ? `Voltar para ${barbershop.name}` : 'Voltar ao mapa'}
          onClick={() => navigate(returnTo)}
        >
          <ArrowLeft size={22} />
        </button>
        <div>
          <h1 className="screen-header__title">Portfólio</h1>
          <p className="screen-header__sub">
            {barbershop?.name || 'Inspirações da Hairspace'}
          </p>
        </div>
      </header>

      <div className="portfolio__grid-wrap">
        {loading && <p className="screen-state">Carregando portfólio...</p>}
        {!loading && error && (
          <p className="screen-state screen-state--error" role="alert">{error}</p>
        )}
        {!loading && !error && photos.length > 0 && (
          <div className="portfolio__grid">
            {photos.map((photo) => (
              <button
                key={photo.id}
                type="button"
                className="portfolio__photo-btn"
                aria-label={`Ampliar foto: ${photo.label}`}
                onClick={() => setSelected(photo)}
              >
                <img
                  src={photo.image_url}
                  alt={photo.label}
                  className="portfolio__photo-img"
                  loading="lazy"
                />
                <span className="portfolio__photo-hover" aria-hidden="true" />
                <span className="portfolio__photo-label"><span>{photo.label}</span></span>
              </button>
            ))}
          </div>
        )}
        {!loading && !error && photos.length === 0 && (
          <div className="portfolio__empty">
            <Image size={24} aria-hidden="true" />
            <p>
              {barbershop
                ? 'Esta unidade ainda não adicionou fotos ao portfólio.'
                : 'Ainda não há fotos de inspiração disponíveis.'}
            </p>
          </div>
        )}
      </div>

      {selected && (
        <div
          className="lightbox"
          role="presentation"
          onClick={() => setSelected(null)}
        >
          <section
            className="lightbox__dialog"
            role="dialog"
            aria-modal="true"
            aria-label={selected.label}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="lightbox__header">
              <p className="lightbox__label">{selected.label}</p>
              <button
                className="lightbox__close"
                type="button"
                aria-label="Fechar foto ampliada"
                onClick={() => setSelected(null)}
              >
                <X size={22} />
              </button>
            </header>
            <div className="lightbox__img-wrap">
              <img src={selected.image_url} alt={selected.label} className="lightbox__img" />
            </div>
            <footer className="lightbox__actions">
              <button
                type="button"
                className="portfolio__action"
                onClick={() => { setSelected(null); navigate(returnTo); }}
              >
                <MapPin size={17} aria-hidden="true" />
                {barbershop ? 'Ver unidade e serviços' : 'Encontrar um local'}
              </button>
            </footer>
          </section>
        </div>
      )}

      {!selected && (
        <div className="portfolio__cta">
          <button type="button" onClick={() => navigate(returnTo)}>
            {barbershop ? 'Ver unidade e agendar' : 'Encontrar um local para agendar'}
          </button>
        </div>
      )}
    </main>
  );
}
