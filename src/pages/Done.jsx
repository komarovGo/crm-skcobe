import { useEffect, useState } from 'react';
import { PageSkeleton } from '../components/Skeleton.jsx';
import { getClient, saveDone } from '../lib/api.js';
import { fileToDataUrl, shortPlace } from '../lib/format.js';

export default function Done({ clients, id, savedId, onOpen, onBack, onSaved, onChanged, onError }) {
  const [client, setClient] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ doneComment: '', diskLinks: [], photos: [] });

  useEffect(() => {
    if (!id) {
      setClient(null);
      return;
    }
    setClient(null);
    getClient(id).then((data) => {
      setClient(data.item);
      setForm({
        doneComment: data.item.doneComment || '',
        diskLinks: data.item.diskLinks && data.item.diskLinks.length ? data.item.diskLinks : [{ title: 'Документы и фото', url: '' }],
        photos: data.item.donePhotos || [],
      });
    }).catch((err) => setError(err.message || 'Не удалось открыть готовый объект.'));
  }, [id]);

  const shown = clients.filter((item) => item.inDone && !item.archived);

  if (!id) {
    return (
      <div className="client-page">
        <p className="help pad">Сюда попадают дома после стройки. Можно сохранить до трёх фото готового дома, ссылку на Яндекс Диск и комментарий.</p>
        {shown.length === 0 ? <p className="help pad">Готовых объектов пока нет.</p> : (
          <div className="client-grid">
            {shown.map((item) => (
              <article key={item.id} className={'client-card' + (item.color ? ' tone-' + item.color : '') + (savedId === item.id ? ' is-saved' : '')} onClick={() => onOpen(item.id)}>
                <header>
                  <strong>{item.name || 'Без имени'}</strong>
                  <span className="pills">
                    {savedId === item.id ? <span className="pill pill-done">Сохранено</span> : null}
                    <span className="pill pill-done">Готово</span>
                  </span>
                </header>
                {(item.donePhotos || [])[0] ? <img className="done-cover" src={item.donePhotos[0].url} alt="" /> : null}
                <p>{shortPlace(item.place) || 'Адрес не указан'}</p>
                <p className="muted">{item.doneComment || 'Комментарий не указан'}</p>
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

  async function addPhotos(files) {
    const next = form.photos.slice();
    for (const file of files) {
      if (next.length >= 3) break;
      const dataUrl = await fileToDataUrl(file, 1600);
      next.push({ dataUrl, url: dataUrl });
    }
    setForm({ ...form, photos: next });
  }

  return (
    <div className="client-page">
      <div className="page-head">
        <button className="btn" type="button" onClick={onBack}>К готовым объектам</button>
        <div>
          <h1>{client.name}</h1>
          <p className="muted">{client.phone || 'Телефон не указан'} · {shortPlace(client.place) || 'Адрес не указан'}</p>
        </div>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <section className="card">
        <h2>Готовый дом</h2>
        <p className="help">Ссылка на Яндекс Диск остаётся с этапа стройки и открывается в новой вкладке.</p>
        <div className="thumbs">
          {form.photos.map((photo, index) => (
            <figure key={photo.file || photo.url || index}>
              <img src={photo.url} alt="" />
              <button className="btn" type="button" onClick={() => setForm({ ...form, photos: form.photos.filter((_, i) => i !== index) })}>Убрать</button>
            </figure>
          ))}
        </div>
        {form.photos.length < 3 ? (
          <label>Фото готового дома, до 3
            <input type="file" accept="image/*" multiple onChange={(e) => addPhotos([...e.target.files]).catch((err) => setError(err.message))} />
          </label>
        ) : <p className="help">Уже добавлены 3 фото.</p>}
        {form.diskLinks.map((link, index) => (
          <div className="link-row" key={index}>
            <input value={link.title} onChange={(e) => setLink(index, 'title', e.target.value)} placeholder="Документы, фото проекта" />
            <input value={link.url} onChange={(e) => setLink(index, 'url', e.target.value)} placeholder="https://disk.yandex.ru/..." />
            {link.url ? <a className="btn" href={link.url} target="_blank" rel="noreferrer">Открыть</a> : <span />}
            <button className="btn" type="button" onClick={() => setForm({ ...form, diskLinks: form.diskLinks.filter((_, i) => i !== index) })}>Убрать</button>
          </div>
        ))}
        <button className="btn" type="button" onClick={() => setForm({ ...form, diskLinks: form.diskLinks.concat([{ title: '', url: '' }]) })}>Добавить ссылку</button>
        <label>Комментарий
          <textarea rows="4" value={form.doneComment} onChange={(e) => setForm({ ...form, doneComment: e.target.value })} placeholder="Как прошла сдача, что важно помнить" />
        </label>
        <div className="row-actions">
          <button className="btn btn-primary" type="button" disabled={busy} onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await saveDone(id, {
                inDone: true,
                doneComment: form.doneComment,
                diskLinks: form.diskLinks.map((link) => ({
                  ...link,
                  url: /^https?:\/\//i.test(link.url.trim()) || !link.url.trim() ? link.url.trim() : 'https://' + link.url.trim(),
                })),
                photos: form.photos.map((photo) => photo.file ? { file: photo.file } : { dataUrl: photo.dataUrl }),
              });
              await onChanged();
              onSaved?.(id);
            } catch (err) {
              setError(err.message || 'Не удалось сохранить готовый объект.');
            } finally {
              setBusy(false);
            }
          }}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
          <button className="btn" type="button" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              await saveDone(id, { inDone: false });
              onChanged();
              onBack();
            } catch (err) {
              setError(err.message || 'Не удалось вернуть объект.');
            } finally {
              setBusy(false);
            }
          }}>Вернуть в стройку</button>
        </div>
      </section>
    </div>
  );
}
