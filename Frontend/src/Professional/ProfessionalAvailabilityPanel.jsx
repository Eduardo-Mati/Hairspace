import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import './ProfessionalAvailabilityPanel.css';

function getLocalDateTime(offsetMinutes = 0) {
  const date = new Date(Date.now() + offsetMinutes * 60 * 1000);
  date.setSeconds(0, 0);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000);
  return local.toISOString().slice(0, 16);
}

function formatLocal(value) {
  const [date, time] = value.split('T');
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year} às ${time}`;
}

export function ProfessionalAvailabilityPanel({ month }) {
  const [blocks, setBlocks] = useState([]);
  const [startsAt, setStartsAt] = useState(() => getLocalDateTime(24 * 60));
  const [endsAt, setEndsAt] = useState(() => getLocalDateTime(25 * 60));
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.getProfessionalUnavailability(month)
      .then((data) => { if (active) setBlocks(data); })
      .catch((loadError) => { if (active) setError(loadError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [month]);

  const addBlock = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const created = await api.createProfessionalUnavailability({
        starts_at: startsAt,
        ends_at: endsAt,
        reason: reason.trim() || null,
      });
      setBlocks((current) => [...current, created].sort((a, b) => a.starts_at.localeCompare(b.starts_at)));
      setMessage('Indisponibilidade registrada.');
      setReason('');
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  const removeBlock = async (block) => {
    setError('');
    setMessage('');
    try {
      await api.deleteProfessionalUnavailability(block.id);
      setBlocks((current) => current.filter((item) => item.id !== block.id));
      setMessage('Bloqueio removido.');
    } catch (deleteError) {
      setError(deleteError.message);
    }
  };

  return (
    <section className="professional-availability" aria-labelledby="availability-title">
      <div>
        <p>Minha disponibilidade</p>
        <h2 id="availability-title">Bloquear um período</h2>
        <span>Períodos com agendamentos ativos não podem ser bloqueados.</span>
      </div>
      {error && <p className="professional-availability__feedback is-error" role="alert">{error}</p>}
      {message && <p className="professional-availability__feedback is-success" role="status">{message}</p>}
      <form onSubmit={addBlock}>
        <label>
          Início
          <input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required />
        </label>
        <label>
          Fim
          <input type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} required />
        </label>
        <label className="professional-availability__reason">
          Motivo (opcional)
          <input maxLength={240} value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <button type="submit" disabled={saving}>{saving ? 'Salvando...' : 'Bloquear período'}</button>
      </form>
      <div className="professional-availability__list">
        <h3>Bloqueios em {month}</h3>
        {loading && <p>Carregando...</p>}
        {!loading && blocks.length === 0 && <p>Nenhum bloqueio neste mês.</p>}
        {blocks.map((block) => (
          <article key={block.id}>
            <div>
              <strong>{formatLocal(block.starts_at)} — {formatLocal(block.ends_at)}</strong>
              <span>{block.reason || 'Sem motivo informado'}</span>
            </div>
            <button type="button" onClick={() => removeBlock(block)} aria-label="Remover bloqueio">
              <Trash2 size={15} />
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
