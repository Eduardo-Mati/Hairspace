import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import './AdminProfessionalsPanel.css';

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

function createWeek() {
  return WEEKDAYS.map((name, day_of_week) => ({
    name,
    day_of_week,
    active: false,
    start_time: '09:00',
    end_time: '17:00',
    break_start: '',
    break_end: '',
  }));
}

export function AdminProfessionalsPanel({ barbershop, onError }) {
  const [professionals, setProfessionals] = useState([]);
  const [services, setServices] = useState([]);
  const [week, setWeek] = useState(createWeek);
  const [form, setForm] = useState({ name: '', phone: '', password: '', service_ids: [] });
  const [editing, setEditing] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getAdminProfessionals(),
      api.getBarbershop(barbershop.id),
    ])
      .then(([professionalsData, shopData]) => {
        if (!active) return;
        setProfessionals(professionalsData);
        setServices(shopData.services);
      })
      .catch((loadError) => {
        if (active) {
          setError(loadError.message);
          onError(loadError);
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [barbershop.id, onError]);

  const updateForm = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setError('');
    setMessage('');
  };

  const toggleService = (serviceId) => {
    const selected = form.service_ids.includes(serviceId);
    updateForm(
      'service_ids',
      selected
        ? form.service_ids.filter((id) => id !== serviceId)
        : [...form.service_ids, serviceId],
    );
  };

  const updateDay = (dayIndex, field, value) => {
    setWeek((current) => current.map((day) => (
      day.day_of_week === dayIndex ? { ...day, [field]: value } : day
    )));
    setError('');
  };

  const beginEdit = (person) => {
    setEditing(person.id);
    setEditDraft({
      name: person.name,
      photo_url: person.photo_url || '',
      description: person.description || '',
      active: person.active,
      service_ids: person.services.map((service) => service.id),
      schedules: person.schedules.map((schedule) => ({
        day_of_week: schedule.day_of_week,
        start_time: schedule.start_time,
        end_time: schedule.end_time,
        breaks: schedule.breaks.map((pause) => ({ ...pause })),
      })),
    });
    setError('');
    setMessage('');
  };

  const updateEditDraft = (field, value) => {
    setEditDraft((current) => ({ ...current, [field]: value }));
    setError('');
    setMessage('');
  };

  const updateEditSchedule = (index, field, value) => {
    setEditDraft((current) => ({
      ...current,
      schedules: current.schedules.map((schedule, scheduleIndex) => (
        scheduleIndex === index ? { ...schedule, [field]: value } : schedule
      )),
    }));
    setError('');
  };

  const updateEditBreak = (scheduleIndex, breakIndex, field, value) => {
    setEditDraft((current) => ({
      ...current,
      schedules: current.schedules.map((schedule, index) => (
        index === scheduleIndex
          ? {
            ...schedule,
            breaks: schedule.breaks.map((pause, pauseIndex) => (
              pauseIndex === breakIndex ? { ...pause, [field]: value } : pause
            )),
          }
          : schedule
      )),
    }));
    setError('');
  };

  const toggleEditService = (serviceId) => {
    updateEditDraft(
      'service_ids',
      editDraft.service_ids.includes(serviceId)
        ? editDraft.service_ids.filter((id) => id !== serviceId)
        : [...editDraft.service_ids, serviceId],
    );
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    if (!editDraft || editDraft.service_ids.length === 0 || editDraft.schedules.length === 0) {
      setError('Selecione ao menos um serviço e um horário de atendimento.');
      return;
    }
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api.updateAdminProfessional(editing, {
        ...editDraft,
        photo_url: editDraft.photo_url.trim() || null,
        description: editDraft.description.trim() || null,
      });
      setProfessionals(await api.getAdminProfessionals());
      setEditing(null);
      setEditDraft(null);
      setMessage('Perfil e disponibilidade atualizados.');
    } catch (saveError) {
      setError(saveError.message);
      onError(saveError);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (week.some((day) => day.active && Boolean(day.break_start) !== Boolean(day.break_end))) {
      setError('Preencha início e fim da pausa, ou deixe ambos vazios.');
      return;
    }
    const schedules = week
      .filter((day) => day.active)
      .map((day) => ({
        day_of_week: day.day_of_week,
        start_time: day.start_time,
        end_time: day.end_time,
        breaks: day.break_start && day.break_end
          ? [{ start_time: day.break_start, end_time: day.break_end }]
          : [],
      }));
    if (schedules.length === 0 || form.service_ids.length === 0) {
      setError('Selecione ao menos um serviço e um dia de expediente.');
      return;
    }

    setSaving(true);
    setError('');
    setMessage('');
    try {
      const created = await api.createAdminProfessional({
        ...form,
        service_ids: form.service_ids,
        schedules,
      });
      setProfessionals((current) => [...current, {
        ...created,
        name: form.name.trim(),
        phone: form.phone,
        active: true,
        services: services
          .filter((service) => form.service_ids.includes(service.id))
          .map(({ id, name }) => ({ id, name })),
        schedules: schedules.map((schedule) => ({
          ...schedule,
          breaks: schedule.breaks,
        })),
      }]);
      setForm({ name: '', phone: '', password: '', service_ids: [] });
      setMessage('Profissional e expediente cadastrados.');
    } catch (saveError) {
      setError(saveError.message);
      onError(saveError);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="admin-state">Carregando profissionais...</p>;

  return (
    <section className="admin-panel admin-professionals" aria-labelledby="professionals-title">
      <div className="admin-panel__heading">
        <div>
          <h2 id="professionals-title">Profissionais e expedientes</h2>
          <p>Cadastre quem atende e associe serviços e horários à sua barbearia.</p>
        </div>
      </div>

      {error && <p className="admin-state admin-state--error" role="alert">{error}</p>}
      {message && <p className="admin-state admin-state--success" role="status">{message}</p>}

      <form className="professional-form" onSubmit={handleSubmit}>
        <label>
          Nome
          <input
            type="text"
            maxLength={120}
            value={form.name}
            onChange={(event) => updateForm('name', event.target.value)}
            required
          />
        </label>
        <label>
          Telefone de acesso
          <input
            type="tel"
            inputMode="numeric"
            maxLength={11}
            value={form.phone}
            onChange={(event) => updateForm(
              'phone',
              event.target.value.replace(/\D/g, '').slice(0, 11),
            )}
            required
          />
        </label>
        <label>
          Senha inicial
          <input
            type="password"
            minLength={8}
            value={form.password}
            onChange={(event) => updateForm('password', event.target.value)}
            required
          />
        </label>

        <fieldset className="professional-form__fieldset">
          <legend>Serviços atendidos</legend>
          {services.map((service) => (
            <label key={service.id}>
              <input
                type="checkbox"
                checked={form.service_ids.includes(service.id)}
                onChange={() => toggleService(service.id)}
              />
              {service.name}
            </label>
          ))}
        </fieldset>

        <fieldset className="professional-form__fieldset">
          <legend>Expediente semanal</legend>
          {week.map((day) => (
            <div className="professional-day" key={day.day_of_week}>
              <label className="professional-day__toggle">
                <input
                  type="checkbox"
                  checked={day.active}
                  onChange={(event) => updateDay(day.day_of_week, 'active', event.target.checked)}
                />
                {day.name}
              </label>
              {day.active && (
                <div className="professional-day__times">
                  <label>
                    Início
                    <input
                      type="time"
                      step="1800"
                      value={day.start_time}
                      onChange={(event) => updateDay(day.day_of_week, 'start_time', event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Fim
                    <input
                      type="time"
                      step="1800"
                      value={day.end_time}
                      onChange={(event) => updateDay(day.day_of_week, 'end_time', event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Início da pausa (opcional)
                    <input
                      type="time"
                      value={day.break_start}
                      onChange={(event) => updateDay(day.day_of_week, 'break_start', event.target.value)}
                    />
                  </label>
                  <label>
                    Fim da pausa
                    <input
                      type="time"
                      value={day.break_end}
                      onChange={(event) => updateDay(day.day_of_week, 'break_end', event.target.value)}
                    />
                  </label>
                </div>
              )}
            </div>
          ))}
          <p className="professional-form__hint">
            Expediente em intervalos de 30 minutos. Pausas devem ter início e fim.
          </p>
        </fieldset>

        <button className="admin-save" type="submit" disabled={saving}>
          {saving ? 'Salvando...' : 'Cadastrar profissional'}
        </button>
      </form>

      <div className="professional-list">
        <h3>Equipe cadastrada</h3>
        {professionals.length === 0 && (
          <p className="admin-state">Nenhum profissional cadastrado nesta barbearia.</p>
        )}
        {professionals.map((person) => (
          <article className="professional-list__item" key={person.id}>
            <div>
              <strong>{person.name}</strong>
              <span>{person.phone}</span>
              <p>{person.services.map((service) => service.name).join(' · ') || 'Sem serviços'}</p>
            </div>
            <div className="professional-list__schedule">
              <span>
                {person.schedules.map((schedule) => (
                  `${WEEKDAYS[schedule.day_of_week]} ${schedule.start_time}–${schedule.end_time}`
                )).join(' · ') || 'Sem expediente'}
              </span>
              <span className={person.active ? '' : 'is-inactive'}>
                {person.active ? 'Ativo' : 'Inativo'}
              </span>
              <button type="button" onClick={() => beginEdit(person)}>Editar perfil e horários</button>
            </div>
          </article>
        ))}
      </div>

      {editing && editDraft && (
        <form className="professional-edit-form" onSubmit={saveEdit}>
          <h3>Editar {editDraft.name}</h3>
          <label>
            Nome
            <input
              value={editDraft.name}
              maxLength={120}
              onChange={(event) => updateEditDraft('name', event.target.value)}
              required
            />
          </label>
          <label>
            Foto de perfil (URL opcional)
            <input
              type="url"
              value={editDraft.photo_url}
              onChange={(event) => updateEditDraft('photo_url', event.target.value)}
            />
          </label>
          <label>
            Descrição
            <textarea
              value={editDraft.description}
              maxLength={1000}
              onChange={(event) => updateEditDraft('description', event.target.value)}
            />
          </label>
          <label className="professional-edit-form__checkbox">
            <input
              type="checkbox"
              checked={editDraft.active}
              onChange={(event) => updateEditDraft('active', event.target.checked)}
            />
            Profissional ativo para novos agendamentos
          </label>
          <fieldset className="professional-form__fieldset">
            <legend>Serviços atendidos</legend>
            {services.map((service) => (
              <label key={service.id}>
                <input
                  type="checkbox"
                  checked={editDraft.service_ids.includes(service.id)}
                  onChange={() => toggleEditService(service.id)}
                />
                {service.name}
              </label>
            ))}
          </fieldset>
          <fieldset className="professional-form__fieldset">
            <legend>Expedientes</legend>
            {editDraft.schedules.map((schedule, scheduleIndex) => (
              <div className="professional-edit-schedule" key={`${schedule.day_of_week}-${scheduleIndex}`}>
                <select
                  aria-label="Dia da semana"
                  value={schedule.day_of_week}
                  onChange={(event) => updateEditSchedule(scheduleIndex, 'day_of_week', Number(event.target.value))}
                >
                  {WEEKDAYS.map((day, dayIndex) => <option value={dayIndex} key={day}>{day}</option>)}
                </select>
                <label>Início<input type="time" step="1800" value={schedule.start_time} onChange={(event) => updateEditSchedule(scheduleIndex, 'start_time', event.target.value)} required /></label>
                <label>Fim<input type="time" step="1800" value={schedule.end_time} onChange={(event) => updateEditSchedule(scheduleIndex, 'end_time', event.target.value)} required /></label>
                <button type="button" onClick={() => updateEditDraft(
                  'schedules',
                  editDraft.schedules.filter((_, index) => index !== scheduleIndex),
                )}>Remover expediente</button>
                {schedule.breaks.map((pause, breakIndex) => (
                  <div className="professional-edit-break" key={`${breakIndex}-${pause.start_time}`}>
                    <label>Pausa início<input type="time" value={pause.start_time} onChange={(event) => updateEditBreak(scheduleIndex, breakIndex, 'start_time', event.target.value)} required /></label>
                    <label>Pausa fim<input type="time" value={pause.end_time} onChange={(event) => updateEditBreak(scheduleIndex, breakIndex, 'end_time', event.target.value)} required /></label>
                    <button type="button" onClick={() => updateEditSchedule(
                      scheduleIndex,
                      'breaks',
                      schedule.breaks.filter((_, index) => index !== breakIndex),
                    )}>Remover pausa</button>
                  </div>
                ))}
                <button type="button" onClick={() => updateEditSchedule(
                  scheduleIndex,
                  'breaks',
                  [...schedule.breaks, { start_time: '12:00', end_time: '13:00' }],
                )}>Adicionar pausa</button>
              </div>
            ))}
            <button type="button" onClick={() => updateEditDraft(
              'schedules',
              [...editDraft.schedules, {
                day_of_week: 1,
                start_time: '09:00',
                end_time: '17:00',
                breaks: [],
              }],
            )}>Adicionar expediente</button>
          </fieldset>
          <div className="professional-edit-form__actions">
            <button type="submit" className="admin-save" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar perfil'}
            </button>
            <button type="button" onClick={() => { setEditing(null); setEditDraft(null); }}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
