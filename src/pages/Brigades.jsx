import { useEffect, useState } from 'react';
import { deleteBrigade, listBrigades, saveBrigade } from '../lib/api.js';

const empty = { name: '', phone: '', note: '' };

export default function Brigades({ onError }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    const data = await listBrigades();
    setItems(data.items || []);
  }

  useEffect(() => {
    load().catch((err) => {
      setError(err.message || 'Не удалось загрузить бригады.');
      onError?.(err.message);
    });
  }, []);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await saveBrigade(form, editId);
      setItems(data.items || []);
      setForm(empty);
      setEditId('');
    } catch (err) {
      setError(err.message || 'Не удалось сохранить бригаду.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="client-page">
      <section className="card">
        <h2>{editId ? 'Изменить бригаду' : 'Новая бригада'}</h2>
        <p className="help">Бригады хранятся отдельно. На объекте потом выбирается, кто строит дом.</p>
        <form className="stack" onSubmit={submit}>
          <div className="grid-2">
            <label>Название
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Бригада Иванова" required />
            </label>
            <label>Телефон
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+7 911 000-00-00" />
            </label>
          </div>
          <label>Заметка
            <textarea rows="3" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Состав, район, комментарий" />
          </label>
          {error ? <p className="error">{error}</p> : null}
          <div className="row-actions">
            {editId ? <button className="btn" type="button" onClick={() => { setEditId(''); setForm(empty); }}>Отмена</button> : null}
            <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Сохраняем…' : (editId ? 'Сохранить' : 'Добавить бригаду')}</button>
          </div>
        </form>
      </section>
      <section className="card">
        <h2>Список бригад</h2>
        {items.length === 0 ? <p className="help">Бригад пока нет.</p> : items.map((item) => (
          <article className="proposal-row" key={item.id}>
            <div className="proposal-row__open">
              <strong>{item.name}</strong>
              <span>{item.phone || 'Телефон не указан'}{item.note ? ' · ' + item.note : ''}</span>
            </div>
            <button className="btn" type="button" onClick={() => { setEditId(item.id); setForm({ name: item.name, phone: item.phone, note: item.note }); }}>Изменить</button>
            <button className="btn btn-danger" type="button" onClick={async () => {
              if (!confirm('Удалить бригаду? На объектах выбор сбросится.')) return;
              try {
                const data = await deleteBrigade(item.id);
                setItems(data.items || []);
              } catch (err) {
                setError(err.message || 'Не удалось удалить бригаду.');
              }
            }}>Удалить</button>
          </article>
        ))}
      </section>
    </div>
  );
}
