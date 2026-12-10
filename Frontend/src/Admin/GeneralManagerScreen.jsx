import { useCallback, useEffect, useState } from 'react';
import { LogOut, Plus, Save } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../Authentication/useAdminAuth';
import { api } from '../lib/api';
import './GeneralManagerScreen.css';

const EMPTY_DRAFT = {
  name: '',
  address: '',
  business_type: 'barbershop',
  logo_url: '',
  latitude: '',
  longitude: '',
  primary_color: '#292929',
  accent_color: '#C9A84C',
  owner_id: '',
  active: true,
};

function toDraft(shop) {
  return {
    name: shop.name,
    address: shop.address,
    business_type: shop.business_type,
    logo_url: shop.logo_url || '',
    latitude: String(shop.latitude),
    longitude: String(shop.longitude),
    primary_color: shop.primary_color,
    accent_color: shop.accent_color,
    owner_id: shop.owner_id ? String(shop.owner_id) : '',
    active: shop.active,
  };
}

export function GeneralManagerScreen() {
  const navigate = useNavigate();
  const { session, logout } = useAdminAuth();
  const [shops, setShops] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadShops = useCallback(async () => {
    setError('');
    try {
      const shopData = await api.getGeneralManagerBarbershops();
      setShops(shopData);
    } catch (loadError) {
      if (loadError.status === 401) {
        logout();
        navigate('/login', { replace: true });
        return;
      }
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [logout, navigate]);

  useEffect(() => {
    loadShops();
  }, [loadShops]);

  useEffect(() => {
    let active = true;
    api.getGeneralManagerAdminCandidates(selectedId || undefined)
      .then((data) => { if (active) setAdmins(data); })
      .catch((loadError) => { if (active) setError(loadError.message); });
    return () => { active = false; };
  }, [selectedId]);

  const selectShop = (shop) => {
    setSelectedId(shop.id);
    setDraft(toDraft(shop));
    setError('');
    setMessage('');
  };

  const startNew = () => {
    setSelectedId(null);
    setDraft(EMPTY_DRAFT);
    setError('');
    setMessage('');
  };

  const updateField = (field, value) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setError('');
    setMessage('');
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    const payload = {
      ...draft,
      logo_url: draft.logo_url.trim() || null,
      latitude: Number(draft.latitude),
      longitude: Number(draft.longitude),
      owner_id: draft.owner_id ? Number(draft.owner_id) : null,
    };
    try {
      if (selectedId) await api.updateGeneralManagerBarbershop(selectedId, payload);
      else await api.createGeneralManagerBarbershop(payload);
      await loadShops();
      if (!selectedId) {
        setSelectedId(null);
        setDraft(EMPTY_DRAFT);
      }
      else {
        const updated = (await api.getGeneralManagerBarbershops())
          .find((shop) => shop.id === selectedId);
        if (updated) setDraft(toDraft(updated));
      }
      setMessage(selectedId ? 'Unidade atualizada.' : 'Unidade criada.');
    } catch (saveError) {
      if (saveError.status === 401) {
        logout();
        navigate('/login', { replace: true });
      } else {
        setError(saveError.message);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <main className="manager-screen">
      <header className="manager-header">
        <Link to="/" className="manager-header__brand">Hairspace <span>/ Gerência geral</span></Link>
        <div>
          <span>{session?.user?.name}</span>
          <button type="button" onClick={handleLogout}><LogOut size={15} /> Sair</button>
        </div>
      </header>

      <section className="manager-content">
        <div className="manager-heading">
          <div>
            <p>Administração de unidades</p>
            <h1>Gerência geral</h1>
            <span>Gerencie unidades e vínculos de admins. Reservas e dados de clientes não são exibidos aqui.</span>
          </div>
          <button type="button" className="manager-new" onClick={startNew}>
            <Plus size={16} /> Nova unidade
          </button>
        </div>

        {error && <p className="manager-feedback is-error" role="alert">{error}</p>}
        {message && <p className="manager-feedback is-success" role="status">{message}</p>}
        {loading && <p className="manager-feedback">Carregando unidades...</p>}

        {!loading && (
          <div className="manager-layout">
            <section className="manager-list" aria-label="Unidades cadastradas">
              <h2>Unidades ({shops.length})</h2>
              {shops.length === 0 && <p className="manager-feedback">Nenhuma unidade cadastrada.</p>}
              {shops.map((shop) => (
                <button
                  type="button"
                  key={shop.id}
                  className={`manager-unit${selectedId === shop.id ? ' is-selected' : ''}`}
                  onClick={() => selectShop(shop)}
                >
                  <span className="manager-unit__title">
                    <strong>{shop.name}</strong>
                    <small className={shop.active ? 'is-active' : 'is-inactive'}>
                      {shop.active ? 'Ativa' : 'Inativa'}
                    </small>
                  </span>
                  <span>{shop.address}</span>
                  <span>
                    {shop.owner_id ? `Admin associado: conta #${shop.owner_id}` : 'Admin não atribuído'}
                  </span>
                </button>
              ))}
            </section>

            <form className="manager-form" onSubmit={save}>
              <h2>{selectedId ? 'Editar unidade' : 'Cadastrar unidade'}</h2>
              <label>
                Nome da unidade
                <input value={draft.name} onChange={(event) => updateField('name', event.target.value)} maxLength={120} required />
              </label>
              <label>
                Endereço
                <input value={draft.address} onChange={(event) => updateField('address', event.target.value)} maxLength={500} required />
              </label>
              <label>
                Tipo
                <select value={draft.business_type} onChange={(event) => updateField('business_type', event.target.value)}>
                  <option value="barbershop">Barbearia</option>
                  <option value="salon">Salão</option>
                </select>
              </label>
              <label>
                Logo (URL opcional)
                <input type="url" value={draft.logo_url} onChange={(event) => updateField('logo_url', event.target.value)} />
              </label>
              <div className="manager-form__coordinates">
                <label>
                  Latitude
                  <input type="number" min="-90" max="90" step="0.000001" value={draft.latitude} onChange={(event) => updateField('latitude', event.target.value)} required />
                </label>
                <label>
                  Longitude
                  <input type="number" min="-180" max="180" step="0.000001" value={draft.longitude} onChange={(event) => updateField('longitude', event.target.value)} required />
                </label>
              </div>
              <div className="manager-form__colors">
                <label>
                  Cor principal
                  <input type="color" value={draft.primary_color} onChange={(event) => updateField('primary_color', event.target.value)} />
                </label>
                <label>
                  Cor de destaque
                  <input type="color" value={draft.accent_color} onChange={(event) => updateField('accent_color', event.target.value)} />
                </label>
              </div>
              <label>
                Admin responsável
                <select value={draft.owner_id} onChange={(event) => updateField('owner_id', event.target.value)}>
                  <option value="">Sem admin atribuído</option>
                  {admins.map((admin) => (
                    <option key={admin.id} value={admin.id}>
                      Conta administrativa #{admin.id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="manager-form__checkbox">
                <input type="checkbox" checked={draft.active} onChange={(event) => updateField('active', event.target.checked)} />
                Unidade ativa
              </label>
              <p className="manager-form__hint">
                Para aparecer no catálogo público, a unidade precisa estar ativa e ter um admin associado.
              </p>
              <button type="submit" disabled={saving}>
                <Save size={15} /> {saving ? 'Salvando...' : 'Salvar unidade'}
              </button>
            </form>
          </div>
        )}
      </section>
    </main>
  );
}
