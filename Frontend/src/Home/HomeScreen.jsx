import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Search, Scissors } from 'lucide-react';
import L from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { getBarbershopTheme } from '../lib/barbershopTheme';
import { useClientAuth } from '../Authentication/useClientAuth';
import 'leaflet/dist/leaflet.css';
import './HomeScreen.css';

const DEFAULT_CENTER = [-25.43, -49.27];

function normalizeSearch(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
}

function getBusinessTypeLabel(barbershop) {
  return barbershop.business_type === 'salon' ? 'Salão' : 'Barbearia';
}

function createBarbershopIcon(barbershop, selected) {
  const theme = getBarbershopTheme(barbershop);
  const primary = theme['--color-gold'];

  return L.divIcon({
    className: `barbershop-marker${selected ? ' barbershop-marker--selected' : ''}`,
    html: `<span class="barbershop-marker__pin" style="--marker-primary:${primary}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.12 8.12 12 12m0 0 8 8m-8-8 8-8m-8 8-3.88 3.88"/></svg></span>`,
    iconSize: [44, 52],
    iconAnchor: [22, 50],
    popupAnchor: [0, -46],
  });
}

function FitBarbershops({ barbershops }) {
  const map = useMap();

  useEffect(() => {
    if (barbershops.length === 0) return;

    const bounds = L.latLngBounds(
      barbershops.map((shop) => [Number(shop.latitude), Number(shop.longitude)])
    );
    if (barbershops.length === 1) {
      map.setView(bounds.getCenter(), 14);
    } else {
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 14 });
    }
  }, [barbershops, map]);

  return null;
}

function FocusBarbershop({ barbershop }) {
  const map = useMap();

  useEffect(() => {
    if (!barbershop) return;
    map.flyTo(
      [Number(barbershop.latitude), Number(barbershop.longitude)],
      Math.max(map.getZoom(), 13),
      { duration: 0.45 }
    );
  }, [barbershop, map]);

  return null;
}

export function HomeScreen() {
  const navigate = useNavigate();
  const { session: clientSession } = useClientAuth();
  const [barbershops, setBarbershops] = useState([]);
  const [services, setServices] = useState([]);
  const [query, setQuery] = useState('');
  const [businessType, setBusinessType] = useState('all');
  const [selectedBarbershopId, setSelectedBarbershopId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [error, setError] = useState('');
  const [servicesError, setServicesError] = useState('');
  const cardRefs = useRef(new Map());

  useEffect(() => {
    let active = true;
    api.getBarbershops()
      .then((data) => {
        if (active) setBarbershops(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    api.getServices()
      .then((data) => {
        if (active) setServices(data);
      })
      .catch((err) => {
        if (active) setServicesError(err.message);
      })
      .finally(() => {
        if (active) setServicesLoading(false);
      });

    return () => { active = false; };
  }, []);

  const filteredBarbershops = useMemo(() => {
    const normalizedQuery = normalizeSearch(query.trim());
    return barbershops.filter((shop) => {
      if (businessType !== 'all' && shop.business_type !== businessType) return false;
      if (!normalizedQuery) return true;

      const nameMatches = normalizeSearch(shop.name).includes(normalizedQuery);
      const serviceMatches = services.some((service) => (
        service.barbershop_id === shop.id
        && normalizeSearch(service.name).includes(normalizedQuery)
      ));
      return nameMatches || serviceMatches;
    });
  }, [barbershops, businessType, query, services]);

  const selectedBarbershop = filteredBarbershops.find(
    (shop) => shop.id === selectedBarbershopId
  ) || null;

  useEffect(() => {
    if (selectedBarbershopId && !selectedBarbershop) {
      setSelectedBarbershopId(null);
    }
  }, [selectedBarbershop, selectedBarbershopId]);

  const selectFromMap = (barbershopId) => {
    setSelectedBarbershopId(barbershopId);
    cardRefs.current.get(barbershopId)?.scrollIntoView({
      block: 'nearest',
      behavior: 'smooth',
    });
  };

  return (
    <main className="home map-screen">
      <header className="home__header map-screen__header">
        <div className="home__logo">
          <span className="home__logo-icon" aria-hidden="true"><Scissors size={18} /></span>
          <span className="home__logo-text">Hairspace</span>
        </div>
        <nav className="map-screen__nav" aria-label="Navegação principal">
          <button type="button" onClick={() => navigate('/portfolio')}>Inspirações</button>
          <button
            type="button"
            onClick={() => navigate(clientSession ? '/client/bookings' : '/client/login')}
          >
            {clientSession ? 'Meus agendamentos' : 'Entrar como cliente'}
          </button>
          <button type="button" onClick={() => navigate('/professional/login')}>
            Entrar como profissional
          </button>
          <button type="button" onClick={() => navigate('/login')}>Administração</button>
        </nav>
      </header>

      <section className="map-screen__content" aria-label="Mapa de barbearias">
        <div className="map-screen__map">
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={12}
            scrollWheelZoom
            className="map-screen__leaflet"
            aria-label="Mapa interativo de barbearias e salões"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitBarbershops barbershops={filteredBarbershops} />
            <FocusBarbershop barbershop={selectedBarbershop} />
            {filteredBarbershops.map((shop) => (
              <Marker
                key={shop.id}
                position={[Number(shop.latitude), Number(shop.longitude)]}
                icon={createBarbershopIcon(shop, shop.id === selectedBarbershopId)}
                title={shop.name}
                eventHandlers={{
                  click: () => selectFromMap(shop.id),
                }}
              >
                <Popup>
                  <div className="map-screen__popup">
                    <strong>{shop.name}</strong>
                    <button
                      type="button"
                      onClick={() => navigate(`/barbershops/${shop.id}`)}
                    >
                      Ver barbearia
                    </button>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>

        <aside className="map-screen__sidebar" aria-label="Locais disponíveis">
          <div className="map-screen__heading">
            <p className="map-screen__eyebrow">Seu próximo estilo começa aqui</p>
            <h1>Encontre seu local</h1>
            <p className="map-screen__description">
              Explore os locais disponíveis e escolha onde quer cuidar do visual.
            </p>
          </div>

          <label className="map-screen__search">
            <Search size={18} aria-hidden="true" />
            <span className="sr-only">Buscar por nome ou serviço</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por nome ou serviço"
              autoComplete="off"
            />
          </label>

          <label className="map-screen__type-filter">
            <span>Tipo de local</span>
            <select
              value={businessType}
              onChange={(event) => setBusinessType(event.target.value)}
            >
              <option value="all">Todos</option>
              <option value="barbershop">Barbearias</option>
              <option value="salon">Salões</option>
            </select>
          </label>
          {servicesError && (
            <p className="map-screen__filter-error" role="status">
              Não foi possível carregar a busca por serviço: {servicesError}
            </p>
          )}

          <div className="map-screen__results-heading">
            <h2>Locais disponíveis</h2>
            {!loading && !error && (
              <span>{filteredBarbershops.length}</span>
            )}
          </div>

          <div className="map-screen__shop-list" aria-live="polite">
            {loading && <p className="map-screen__list-state">Carregando locais...</p>}
            {!loading && error && (
              <p className="map-screen__list-state map-screen__list-state--error" role="alert">
                {error}
              </p>
            )}
            {!loading && !error && filteredBarbershops.map((shop) => (
              <article
                className={`map-shop-card${shop.id === selectedBarbershopId ? ' map-shop-card--selected' : ''}`}
                key={shop.id}
                style={getBarbershopTheme(shop)}
                ref={(element) => {
                  if (element) cardRefs.current.set(shop.id, element);
                  else cardRefs.current.delete(shop.id);
                }}
              >
                <button
                  type="button"
                  className="map-shop-card__select"
                  aria-pressed={shop.id === selectedBarbershopId}
                  onClick={() => setSelectedBarbershopId(shop.id)}
                >
                  <span className="map-shop-card__mark" aria-hidden="true">
                    <Scissors size={18} />
                  </span>
                  <span className="map-shop-card__copy">
                    <span className="map-shop-card__eyebrow">{getBusinessTypeLabel(shop)}</span>
                    <strong>{shop.name}</strong>
                    <span className="map-shop-card__hint">
                      {shop.id === selectedBarbershopId ? 'Local selecionado no mapa' : 'Toque para localizar no mapa'}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  className="map-shop-card__open"
                  aria-label={`Ver serviços de ${shop.name}`}
                  onClick={() => navigate(`/barbershops/${shop.id}`)}
                >
                  <ArrowUpRight size={17} aria-hidden="true" />
                </button>
              </article>
            ))}
            {!loading && !error && filteredBarbershops.length === 0 && (
              <p className="map-screen__list-state">
                {servicesLoading && query.trim()
                  ? 'Carregando serviços...'
                  : query
                    ? 'Tente outra busca.'
                    : 'Novos locais serão exibidos aqui quando estiverem disponíveis.'}
              </p>
            )}
          </div>
        </aside>
      </section>
    </main>
  );
}
