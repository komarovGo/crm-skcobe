import { useState } from 'react';
import config from '../lib/config.js';
import { phoneProblem } from '../lib/format.js';

const empty = {
  name: '',
  phone: '',
  email: '',
  manager: config.managers[0] || '',
  sourceUrl: '',
  comment: '',
  place: '',
  stage: 'new',
};

export default function ClientForm({ initial, submitLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState({ ...empty, ...(initial || {}) });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function set(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handle(event) {
    event.preventDefault();
    if (!form.name.trim()) {
      setError('Укажите имя клиента.');
      return;
    }
    const phoneMsg = phoneProblem(form.phone);
    if (phoneMsg) {
      setError(phoneMsg);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSubmit(form);
    } catch (err) {
      setError(err.message || 'Не удалось сохранить клиента.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={handle}>
      <div className="grid-2">
        <label>Имя клиента
          <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Светлана" required />
        </label>
        <label>Телефон
          <input value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+7 911 000-00-00" />
        </label>
      </div>
      <div className="grid-2">
        <label>Почта
          <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="client@mail.ru" />
        </label>
        <label>Менеджер
          <select value={form.manager} onChange={(e) => set('manager', e.target.value)}>
            {config.managers.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      </div>
      <div className="grid-2">
        <label>Этап воронки
          <select value={form.stage} onChange={(e) => set('stage', e.target.value)}>
            {config.stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}
          </select>
        </label>
        <label>Город / участок
          <input value={form.place} onChange={(e) => set('place', e.target.value)} placeholder="Великий Новгород" />
        </label>
      </div>
      <label>Источник
        <input value={form.sourceUrl} onChange={(e) => set('sourceUrl', e.target.value)} placeholder="https://" />
      </label>
      <label>Комментарий
        <textarea rows="4" value={form.comment} onChange={(e) => set('comment', e.target.value)} placeholder="Откуда пришёл, что хочет, когда перезвонить" />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <div className="row-actions">
        {onCancel ? <button className="btn" type="button" onClick={onCancel}>Отмена</button> : null}
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Сохраняем…' : submitLabel}</button>
      </div>
    </form>
  );
}
