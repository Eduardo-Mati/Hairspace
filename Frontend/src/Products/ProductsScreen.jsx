import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard';
import { PrimaryButton } from '../components/PrimaryButton';
import { api } from '../lib/api';
import { formatPrice } from '../lib/format';
import { getBarbershopTheme } from '../lib/barbershopTheme';
import './ProductsScreen.css';

export function ProductsScreen() {
  const navigate = useNavigate();
  const { barbershopId } = useParams();
  const [products, setProducts] = useState([]);
  const [barbershop, setBarbershop] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setProducts([]);
    setBarbershop(null);
    Promise.all([
      api.getBarbershop(barbershopId),
      api.getProducts(barbershopId),
    ])
      .then(([shop, data]) => {
        if (!active) return;
        setBarbershop(shop);
        setProducts(data);
      })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [barbershopId]);

  const theme = getBarbershopTheme(barbershop);

  return (
    <div className="products barbershop-theme" style={theme}>
      <header className="screen-header">
        <button
          className="products__back"
          type="button"
          aria-label="Voltar à barbearia"
          onClick={() => navigate(`/barbershops/${barbershopId}`)}
        >
          <ArrowLeft size={18} aria-hidden="true" />
          <span>Voltar</span>
        </button>
        <h1 className="screen-header__title">Produtos</h1>
      </header>

      <div className="products__intro">
        <p>Produtos selecionados para você manter o estilo em casa. Disponíveis na barbearia.</p>
      </div>

      <div className="products__grid-wrap">
        {loading && <p className="screen-state">Carregando produtos...</p>}
        {!loading && error && <p className="screen-state screen-state--error">{error}</p>}
        {!loading && !error && (
          products.length === 0
            ? <p className="screen-state">Esta barbearia não possui produtos disponíveis.</p>
            : (
              <div className="products__grid">
                {products.map((p) => (
                  <ProductCard
                    key={p.id}
                    image={p.image_url}
                    name={p.name}
                    brand={p.brand}
                    price={formatPrice(p.price_cents)}
                  />
                ))}
              </div>
            )
        )}
        <div className="products__notice">
          <p>Vendas realizadas exclusivamente de forma presencial na barbearia. Sem carrinho ou checkout online.</p>
        </div>
      </div>

      <div className="screen-cta">
        <PrimaryButton fullWidth onClick={() => navigate(`/barbershops/${barbershopId}`)}>
          Ver serviços
        </PrimaryButton>
      </div>
    </div>
  );
}
