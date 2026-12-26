import { useEffect, useRef, useState } from 'react';
import ClientForm from '../components/ClientForm.jsx';
import ProposalPreview from '../components/ProposalPreview.jsx';
import { PageSkeleton } from '../components/Skeleton.jsx';
import { copyClient, copyProposal, createProposal, deleteClient, deleteProposal, getClient, getProposal, saveBuild, saveClient } from '../lib/api.js';
import { contourLabel, formatDate, formatMoney, shortPlace } from '../lib/format.js';

export default function ClientPage({ id, stages, onBack, onOpenProposal, onOpenBuild, onOpenDone, onError, onChanged }) {
  const [client, setClient] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [openId, setOpenId] = useState('');
  const [preview, setPreview] = useState(null);
  const [previewError, setPreviewError] = useState('');
  const openRef = useRef('');

  async function load() {
    const data = await getClient(id);
    setClient(data.item);
  }

  useEffect(() => {
    setClient(null);
    setOpenId('');
    openRef.current = '';
    setPreview(null);
    load().catch((err) => setError(err.message || 'Не удалось открыть клиента.'));
  }, [id]);

  async function togglePreview(proposalId) {
    if (openId === proposalId) {
      openRef.current = '';
      setOpenId('');
      setPreview(null);
      setPreviewError('');
      return;
    }
    openRef.current = proposalId;
    setOpenId(proposalId);
    setPreview(null);
    setPreviewError('');
    try {
      const data = await getProposal(proposalId);
      if (openRef.current === proposalId) setPreview(data.item);
    } catch (err) {
      if (openRef.current === proposalId) setPreviewError(err.message || 'Не удалось открыть КП.');
    }
  }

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
          {client.inDone ? (
            <button className="btn btn-primary" type="button" onClick={() => onOpenDone(id)}>Открыть готовый дом</button>
          ) : (
            <button className="btn btn-primary" type="button" disabled={!!busy} onClick={() => run('build', async () => {
              await saveBuild(id, { inBuild: true });
              onChanged();
              onOpenBuild(id);
            })}>{client.inBuild ? 'Открыть стройку' : 'В стройку'}</button>
          )}
          <button className="btn" type="button" disabled={!!busy} onClick={() => run('archive', async () => {
            await saveClient({ ...client, archived: !client.archived }, id);
            await load();
            onChanged();
          })}>{client.archived ? 'Вернуть из архива' : 'В архив'}</button>
          <button className="btn btn-danger" type="button" disabled={!!busy} onClick={() => {
            if (!confirm('Переместить клиента в корзину?')) return;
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
          stages={stages}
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
              <article key={item.id} className={'proposal-block' + (openId === item.id ? ' is-open' : '')}>
                <div className="proposal-row">
                  <button type="button" className="proposal-row__open" onClick={() => togglePreview(item.id)}>
                    <strong>{item.projectName || 'Без названия'}</strong>
                    <span>{contourLabel(item.contour)} · {shortPlace(item.place) || 'адрес не указан'} · {formatDate(item.date)}</span>
                  </button>
                  <b>{formatMoney(item.total) || '—'}</b>
                  <button className="btn" type="button" onClick={() => togglePreview(item.id)}>
                    {openId === item.id ? 'Свернуть' : 'Развернуть'}
                  </button>
                  <button className="btn" type="button" onClick={() => onOpenProposal(item.id)}>Изменить</button>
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
                      if (openId === item.id) {
                        openRef.current = '';
                        setOpenId('');
                        setPreview(null);
                      }
                      await load();
                      onChanged();
                    });
                  }}>Удалить</button>
                </div>
                {openId === item.id ? (
                  previewError ? <p className="error">{previewError}</p> : preview && preview.id === item.id ? (
                    <ProposalPreview proposal={preview} />
                  ) : <p className="help">Загружаем состав КП…</p>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
