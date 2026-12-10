import { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatPrice } from '../lib/format';
import './AdminCatalogPanel.css';

const EMPTY_SERVICE = {
  icon: '',
  name: '',
  description: '',
  price_cents: '',
  duration_minutes: '30',
};
const EMPTY_PRODUCT = {
  image_url: '',
  name: '',
  brand: '',
  price_cents: '',
};
const EMPTY_PHOTO = {
  image_url: '',
  label: '',
  sort_order: '0',
  professional_id: '',
};

export function AdminCatalogPanel({ onError }) {
  const [section, setSection] = useState('services');
  const [services, setServices] = useState([]);
  const [products, setProducts] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [professionals, setProfessionals] = useState([]);
  const [serviceDraft, setServiceDraft] = useState(EMPTY_SERVICE);
  const [productDraft, setProductDraft] = useState(EMPTY_PRODUCT);
  const [photoDraft, setPhotoDraft] = useState(EMPTY_PHOTO);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadCatalog = useCallback(async () => {
    try {
      const [serviceData, productData, photoData, professionalData] = await Promise.all([
        api.getAdminServices(),
        api.getAdminProducts(),
        api.getAdminPortfolio(),
        api.getAdminPortfolioProfessionals(),
      ]);
      setServices(serviceData);
      setProducts(productData);
      setPhotos(photoData);
      setProfessionals(professionalData);
    } catch (loadError) {
      setError(loadError.message);
      onError(loadError);
      throw loadError;
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    loadCatalog().catch(() => undefined);
  }, [loadCatalog]);

  const resetEditor = () => {
    setEditing(null);
    setServiceDraft(EMPTY_SERVICE);
    setProductDraft(EMPTY_PRODUCT);
    setPhotoDraft(EMPTY_PHOTO);
    setError('');
    setMessage('');
  };

  const updateService = (field, value) => {
    setServiceDraft((current) => ({ ...current, [field]: value }));
    setError('');
  };
  const updateProduct = (field, value) => {
    setProductDraft((current) => ({ ...current, [field]: value }));
    setError('');
  };
  const updatePhoto = (field, value) => {
    setPhotoDraft((current) => ({ ...current, [field]: value }));
    setError('');
  };

  const editService = (service) => {
    setSection('services');
    setEditing({ type: 'service', id: service.id });
    setServiceDraft({
      icon: service.icon || '',
      name: service.name,
      description: service.description || '',
      price_cents: String(service.price_cents),
      duration_minutes: String(service.duration_minutes),
    });
  };

  const editProduct = (product) => {
    setSection('products');
    setEditing({ type: 'product', id: product.id });
    setProductDraft({
      image_url: product.image_url,
      name: product.name,
      brand: product.brand || '',
      price_cents: String(product.price_cents),
    });
  };

  const editPhoto = (photo) => {
    setSection('portfolio');
    setEditing({ type: 'photo', id: photo.id });
    setPhotoDraft({
      image_url: photo.image_url,
      label: photo.label,
      sort_order: String(photo.sort_order),
      professional_id: photo.professional_id ? String(photo.professional_id) : '',
    });
  };

  const submitService = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    const body = {
      ...serviceDraft,
      icon: serviceDraft.icon.trim() || null,
      description: serviceDraft.description.trim() || null,
      price_cents: Number(serviceDraft.price_cents),
      duration_minutes: Number(serviceDraft.duration_minutes),
    };
    try {
      if (editing?.type === 'service') await api.updateAdminService(editing.id, body);
      else await api.createAdminService(body);
      await loadCatalog();
      resetEditor();
      setMessage(editing ? 'Serviço atualizado.' : 'Serviço cadastrado.');
    } catch (saveError) {
      setError(saveError.message);
      onError(saveError);
    } finally {
      setSaving(false);
    }
  };

  const submitProduct = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    const body = {
      ...productDraft,
      image_url: productDraft.image_url.trim(),
      name: productDraft.name.trim(),
      brand: productDraft.brand.trim() || null,
      price_cents: Number(productDraft.price_cents),
    };
    try {
      if (editing?.type === 'product') await api.updateAdminProduct(editing.id, body);
      else await api.createAdminProduct(body);
      await loadCatalog();
      resetEditor();
      setMessage(editing ? 'Produto atualizado.' : 'Produto cadastrado.');
    } catch (saveError) {
      setError(saveError.message);
      onError(saveError);
    } finally {
      setSaving(false);
    }
  };

  const submitPhoto = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    const body = {
      ...photoDraft,
      image_url: photoDraft.image_url.trim(),
      label: photoDraft.label.trim(),
      sort_order: Number(photoDraft.sort_order),
      professional_id: Number(photoDraft.professional_id),
    };
    try {
      if (editing?.type === 'photo') await api.updateAdminPortfolioPhoto(editing.id, body);
      else await api.createAdminPortfolioPhoto(body);
      await loadCatalog();
      resetEditor();
      setMessage(editing ? 'Foto atualizada.' : 'Foto vinculada ao portfólio.');
    } catch (saveError) {
      setError(saveError.message);
      onError(saveError);
    } finally {
      setSaving(false);
    }
  };

  const toggleService = async (service) => {
    try {
      const updated = await api.updateAdminService(service.id, { active: !service.active });
      setServices((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (toggleError) {
      setError(toggleError.message);
      onError(toggleError);
    }
  };

  const toggleProduct = async (product) => {
    try {
      const updated = await api.updateAdminProduct(product.id, { active: !product.active });
      setProducts((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (toggleError) {
      setError(toggleError.message);
      onError(toggleError);
    }
  };

  const deletePhoto = async (photo) => {
    if (!window.confirm(`Remover a foto "${photo.label}" do portfólio?`)) return;
    try {
      await api.deleteAdminPortfolioPhoto(photo.id);
      setPhotos((current) => current.filter((item) => item.id !== photo.id));
      setMessage('Foto removida.');
    } catch (deleteError) {
      setError(deleteError.message);
      onError(deleteError);
    }
  };

  if (loading) return <p className="admin-state">Carregando catálogos...</p>;

  return (
    <section className="admin-panel admin-catalog" aria-label="Gestão dos catálogos">
      <div className="admin-panel__heading">
        <div>
          <h2>Serviços, produtos e portfólio</h2>
          <p>As alterações ficam limitadas à sua unidade; fotos são cadastradas por URL.</p>
        </div>
      </div>
      <div className="admin-tabs admin-catalog__tabs" aria-label="Catálogos">
        {[
          ['services', 'Serviços'],
          ['products', 'Produtos'],
          ['portfolio', 'Portfólio'],
        ].map(([value, label]) => (
          <button
            type="button"
            className={`admin-tabs__tab${section === value ? ' is-active' : ''}`}
            aria-pressed={section === value}
            key={value}
            onClick={() => { setSection(value); resetEditor(); }}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p className="admin-state admin-state--error" role="alert">{error}</p>}
      {message && <p className="admin-state admin-state--success" role="status">{message}</p>}

      {section === 'services' && (
        <div className="admin-catalog__layout">
          <form className="admin-catalog__form" onSubmit={submitService}>
            <h3>{editing?.type === 'service' ? 'Editar serviço' : 'Novo serviço'}</h3>
            <label>Nome<input value={serviceDraft.name} maxLength={120} onChange={(event) => updateService('name', event.target.value)} required /></label>
            <label>Ícone (opcional)<input value={serviceDraft.icon} maxLength={10} onChange={(event) => updateService('icon', event.target.value)} /></label>
            <label>Descrição<textarea value={serviceDraft.description} maxLength={1000} onChange={(event) => updateService('description', event.target.value)} /></label>
            <label>Preço em centavos<input type="number" min="0" max="100000000" value={serviceDraft.price_cents} onChange={(event) => updateService('price_cents', event.target.value)} required /></label>
            <label>Duração (minutos)<input type="number" min="5" max="600" value={serviceDraft.duration_minutes} onChange={(event) => updateService('duration_minutes', event.target.value)} required /></label>
            <button type="submit" disabled={saving}><Plus size={14} /> {saving ? 'Salvando...' : editing ? 'Salvar serviço' : 'Cadastrar serviço'}</button>
            {editing && <button type="button" className="admin-catalog__cancel" onClick={resetEditor}>Cancelar edição</button>}
          </form>
          <div className="admin-catalog__list">
            {services.map((service) => (
              <article key={service.id}>
                <div><strong>{service.icon} {service.name}</strong><span>{formatPrice(service.price_cents)} · {service.duration_minutes} min · {service.active ? 'Ativo' : 'Inativo'}</span></div>
                <div className="admin-catalog__actions">
                  <button type="button" onClick={() => editService(service)} aria-label={`Editar ${service.name}`}><Edit3 size={15} /></button>
                  <button type="button" onClick={() => toggleService(service)}>{service.active ? 'Desativar' : 'Ativar'}</button>
                </div>
              </article>
            ))}
            {services.length === 0 && <p className="admin-state">Nenhum serviço cadastrado.</p>}
          </div>
        </div>
      )}

      {section === 'products' && (
        <div className="admin-catalog__layout">
          <form className="admin-catalog__form" onSubmit={submitProduct}>
            <h3>{editing?.type === 'product' ? 'Editar produto' : 'Novo produto'}</h3>
            <label>Nome<input value={productDraft.name} maxLength={120} onChange={(event) => updateProduct('name', event.target.value)} required /></label>
            <label>Marca<input value={productDraft.brand} maxLength={80} onChange={(event) => updateProduct('brand', event.target.value)} /></label>
            <label>URL da imagem<input type="url" value={productDraft.image_url} onChange={(event) => updateProduct('image_url', event.target.value)} required /></label>
            <label>Preço em centavos<input type="number" min="0" max="100000000" value={productDraft.price_cents} onChange={(event) => updateProduct('price_cents', event.target.value)} required /></label>
            <button type="submit" disabled={saving}><Plus size={14} /> {saving ? 'Salvando...' : editing ? 'Salvar produto' : 'Cadastrar produto'}</button>
            {editing && <button type="button" className="admin-catalog__cancel" onClick={resetEditor}>Cancelar edição</button>}
          </form>
          <div className="admin-catalog__list">
            {products.map((product) => (
              <article key={product.id}>
                <div><strong>{product.name}</strong><span>{product.brand || 'Sem marca'} · {formatPrice(product.price_cents)} · {product.active ? 'Ativo' : 'Inativo'}</span></div>
                <div className="admin-catalog__actions">
                  <button type="button" onClick={() => editProduct(product)} aria-label={`Editar ${product.name}`}><Edit3 size={15} /></button>
                  <button type="button" onClick={() => toggleProduct(product)}>{product.active ? 'Desativar' : 'Ativar'}</button>
                </div>
              </article>
            ))}
            {products.length === 0 && <p className="admin-state">Nenhum produto cadastrado.</p>}
          </div>
        </div>
      )}

      {section === 'portfolio' && (
        <div className="admin-catalog__layout">
          <form className="admin-catalog__form" onSubmit={submitPhoto}>
            <h3>{editing?.type === 'photo' ? 'Editar foto' : 'Nova foto'}</h3>
            <label>URL da imagem<input type="url" value={photoDraft.image_url} onChange={(event) => updatePhoto('image_url', event.target.value)} required /></label>
            <label>Descrição<input value={photoDraft.label} maxLength={120} onChange={(event) => updatePhoto('label', event.target.value)} required /></label>
            <label>Profissional
              <select value={photoDraft.professional_id} onChange={(event) => updatePhoto('professional_id', event.target.value)} required>
                <option value="">Selecione</option>
                {professionals.map((person) => <option value={person.id} key={person.id}>{person.name}</option>)}
              </select>
            </label>
            <label>Ordem<input type="number" min="0" max="100000" value={photoDraft.sort_order} onChange={(event) => updatePhoto('sort_order', event.target.value)} /></label>
            <button type="submit" disabled={saving || professionals.length === 0}><Plus size={14} /> {saving ? 'Salvando...' : editing ? 'Salvar foto' : 'Adicionar ao portfólio'}</button>
            {editing && <button type="button" className="admin-catalog__cancel" onClick={resetEditor}>Cancelar edição</button>}
          </form>
          <div className="admin-catalog__list">
            {photos.map((photo) => (
              <article key={photo.id}>
                <div><strong>{photo.label}</strong><span>{photo.professional_name || 'Foto ainda sem profissional'}</span></div>
                <div className="admin-catalog__actions">
                  <button type="button" onClick={() => editPhoto(photo)} aria-label={`Editar ${photo.label}`}><Edit3 size={15} /></button>
                  {photo.professional_id && (
                    <button type="button" onClick={() => deletePhoto(photo)} aria-label={`Remover ${photo.label}`}><Trash2 size={15} /></button>
                  )}
                </div>
              </article>
            ))}
            {photos.length === 0 && <p className="admin-state">Nenhuma foto disponível para esta unidade.</p>}
          </div>
        </div>
      )}
    </section>
  );
}
