import { useEffect, useState } from 'react';
import { PageSkeleton } from '../components/Skeleton.jsx';
import { getClient, listBrigades, saveBuild, saveDone } from '../lib/api.js';
import { formatDate, shortPlace } from '../lib/format.js';

export default function Build({ clients, id, savedId, onOpen, onBack, onSaved, onDone, onChanged, onError }) {
  const [brigades, setBrigades] = useState([]);
  const [client, setClient] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ constructionStart: '', brigadeId: '', diskLinks: [] });

  useEffect(() => {
    listBrigades().then((data) => setBrigades(data.items || [])).catch((err) => onError?.(err.message));
  }, []);

  useEffect(() => {
    if (!id) {
      setClient(null);
      return;
    }
    setClient(null);
    getClient(id).then((data) => {
      setClient(data.item);
      setForm({
        constructionStart: data.item.constructionStart || '',
        brigadeId: data.item.brigadeId || '',
        diskLinks: data.item.diskLinks && data.item.diskLinks.length ? data.item.diskLinks : [{ title: 'Документы и фото', url: '' }],
      });
    }).catch((err) => setError(err.message || 'Не удалось открыть стройку.'));
  }, [id]);

  const shown = clients.filter((item) => item.inBuild && !item.inDone && !item.archived);
  const brigadeName = (brigadeId) => (brigades.find((item) => item.id === brigadeId) || {}).name || 'Бригада не выбрана';

  if (!id) {
    return (
      <div className="client-page">
        <p className="help pad">Сюда попадают клиенты после подписания. Откройте карточку, чтобы поставить дату начала, ссылки на Яндекс Диск и бригаду.</p>
        {shown.length === 0 ? <p className="help pad">Пока нет объектов в стройке.</p> : (
          <div className="client-grid">
            {shown.map((item) => (
              <article key={item.id} className={'client-card' + (item.color ? ' tone-' + item.color : '') + (savedId === item.id ? ' is-saved' : '')} onClick={() => onOpen(item.id)}>
                <header>
                  <strong>{item.name || 'Без имени'}</strong>
                  <span className="pills">
                    {savedId === item.id ? <span className="pill pill-done">Сохранено</span> : null}
                    <span className="pill pill-build">{item.constructionStart ? formatDate(item.constructionStart) : 'Дата не указана'}</span>
                  </span>
                </header>
                <p>{shortPlace(item.place) || 'Адрес не указан'}</p>
                <p className="muted">{brigadeName(item.brigadeId)}</p>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (!client && !error) return <PageSkeleton />;
  if (!client) return <p className="error pad">{error}</p>;

  function setLink(index, key, value) {
    setForm((prev) => ({
      ...prev,
      diskLinks: prev.diskLinks.map((link, i) => i === index ? { ...link, [key]: value } : link),
    }));
  }

  return (
    <div className="client-page">
      <div className="page-head">
        <button className="btn" type="button" onClick={onBack}>К списку строек</button>
        <div>
          <h1>{client.name}</h1>
          <p className="muted">{client.phone || 'Телефон не указан'} · {shortPlace(client.place) || 'Адрес не указан'}</p>
        </div>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <section className="card">
        <h2>Стройка</h2>
        <p className="help">Ссылки на Яндекс Диск открываются в новой вкладке: документы, фото проекта и всё, что нужно бригаде.</p>
        <div className="grid-2">
          <label>Начало стройки
            <input type="date" value={form.constructionStart} onChange={(e) => setForm({ ...form, constructionStart: e.target.value })} />
          </label>
          <label>Бригада
            <select value={form.brigadeId} onChange={(e) => setForm({ ...form, brigadeId: e.target.value })}>
              <option value="">Не выбрана</option>
              {brigades.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        </div>
        {form.diskLinks.map((link, index) => (
          <div className="link-row" key={index}>
            <input value={link.title} onChange={(e) => setLink(index, 'title', e.target.value)} placeholder="Документы, фото проекта" />
            <input value={link.url} onChange={(e) => setLink(index, 'url', e.target.value)} placeholder="https://disk.yandex.ru/..." />
            {link.url ? <a className="btn" href={link.url} target="_blank" rel="noreferrer">Открыть</a> : <span />}
            <button className="btn" type="button" onClick={() => setForm({ ...form, diskLinks: form.diskLinks.filter((_, i) => i !== index) })}>Убрать</button>
          </div>
        ))}
        <div className="row-actions">
          <button className="btn" type="button" onClick={() => setForm({ ...form, diskLinks: form.diskLinks.concat([{ title: '', url: '' }]) })}>Добавить ссылку</button>
          <button className="btn btn-primary" type="button" disabled={busy} onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await saveBuild(id, {
                inBuild: true,
                constructionStart: form.constructionStart,
                brigadeId: form.brigadeId,
                diskLinks: form.diskLinks.map((link) => ({
                ...link,
                url: /^https?:\/\//i.test(link.url.trim()) || !link.url.trim() ? link.url.trim() : 'https://' + link.url.trim(),
              })),
              });
              await onChanged();
              onSaved?.(id);
            } catch (err) {
              setError(err.message || 'Не удалось сохранить стройку.');
            } finally {
              setBusy(false);
            }
          }}>{busy ? 'Сохраняем…' : 'Сохранить стройку'}</button>
          <button className="btn" type="button" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              await saveDone(id, {
                inDone: true,
                diskLinks: form.diskLinks.map((link) => ({
                  ...link,
                  url: /^https?:\/\//i.test(link.url.trim()) || !link.url.trim() ? link.url.trim() : 'https://' + link.url.trim(),
                })),
              });
              onChanged();
              onDone(id);
            } catch (err) {
              setError(err.message || 'Не удалось перенести дом в готовые.');
            } finally {
              setBusy(false);
            }
          }}>Дом построен</button>
          <button className="btn" type="button" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              await saveBuild(id, { inBuild: false });
              onChanged();
              onBack();
            } catch (err) {
              setError(err.message || 'Не удалось вернуть клиента в воронку.');
            } finally {
              setBusy(false);
            }
          }}>Вернуть в воронку</button>
        </div>
      </section>
    </div>
  );
}
