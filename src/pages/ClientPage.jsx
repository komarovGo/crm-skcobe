import { useEffect, useState } from 'react';
import ClientForm from '../components/ClientForm.jsx';
import { PageSkeleton } from '../components/Skeleton.jsx';
import { copyClient, copyProposal, createProposal, deleteClient, deleteProposal, getClient, saveClient } from '../lib/api.js';
import { contourLabel, formatDate, formatMoney, shortPlace } from '../lib/format.js';

export default function ClientPage({ id, onBack, onOpenProposal, onError, onChanged }) {
  const [client, setClient] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  async function load() {
    const data = await getClient(id);
    setClient(data.item);
  }

  useEffect(() => {
    setClient(null);
    load().catch((err) => setError(err.message || 'Не удалось открыть клиента.'));
  }, [id]);

  async function run(label, fn) {
    setBusy(label);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.message || 'Не удалось выполнить действие.');
      onError?.(err.message);
    } finally {
      setBusy('');
    }
  }

  if (!client && !error) return <PageSkeleton />;
  if (!client) return <p className="error">{error}</p>;

  return (
    <div className="client-page">
      <div className="page-head">
        <button className="btn" type="button" onClick={onBack}>Назад</button>
        <div>
          <h1>{client.name}</h1>
          <p className="muted">{client.phone || 'Телефон не указан'} · {shortPlace(client.place) || 'Адрес не указан'}</p>
        </div>
        <div className="row-actions">
          <button className="btn" type="button" disabled={!!busy} onClick={() => run('copy', async () => {
            const data = await copyClient(id);
            onChanged();
            onOpenProposal(null, data.item.id);
          })}>Копировать клиента</button>
          <button className="btn" type="button" disabled={!!busy} onClick={() => run('archive', async () => {
            await saveClient({ ...client, archived: !client.archived }, id);
            await load();
            onChanged();
          })}>{client.archived ? 'Вернуть из архива' : 'В архив'}</button>
          <button className="btn btn-danger" type="button" disabled={!!busy} onClick={() => {
            if (!confirm('Удалить клиента и все его КП?')) return;
            run('delete', async () => {
              await deleteClient(id);
              onChanged();
              onBack();
            });
          }}>Удалить</button>
        </div>
      </div>

      {error ? <p className="error">{error}</p> : null}

      <section className="card">
        <h2>Карточка клиента</h2>
        <p className="help">Эта информация общая для всех КП. Телефон в PDF не печатается.</p>
        <ClientForm
          initial={client}
          submitLabel="Сохранить клиента"
          onSubmit={async (form) => {
            await saveClient({ ...client, ...form }, id);
            await load();
            onChanged();
          }}
        />
      </section>

      <section className="card">
        <div className="page-head tight">
          <div>
            <h2>Коммерческие предложения</h2>
            <p className="help">У одного клиента может быть несколько КП с разными домами. Данные клиента подставятся сами.</p>
          </div>
          <button className="btn btn-primary" type="button" disabled={!!busy} onClick={() => run('kp', async () => {
            const data = await createProposal(id);
            onChanged();
            onOpenProposal(data.item.id);
          })}>Создать КП</button>
        </div>
        {(client.proposals || []).length === 0 ? <p className="help">КП ещё нет. Нажмите «Создать КП».</p> : (
          <div className="proposal-list">
            {client.proposals.map((item) => (
              <article key={item.id} className="proposal-row">
                <button type="button" className="proposal-row__open" onClick={() => onOpenProposal(item.id)}>
                  <strong>{item.projectName || 'Без названия'}</strong>
                  <span>{contourLabel(item.contour)} · {shortPlace(item.place) || 'адрес не указан'} · {formatDate(item.date)}</span>
                </button>
                <b>{formatMoney(item.total) || '—'}</b>
                <button className="btn" type="button" onClick={() => run('copykp', async () => {
                  const data = await copyProposal(item.id);
                  await load();
                  onChanged();
                  onOpenProposal(data.item.id);
                })}>Копия</button>
                <button className="btn" type="button" onClick={() => {
                  if (!confirm('Удалить это КП?')) return;
                  run('delkp', async () => {
                    await deleteProposal(item.id);
                    await load();
                    onChanged();
                  });
                }}>Удалить</button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
