import { useEffect, useState } from 'react';
import { ListSkeleton } from '../components/Skeleton.jsx';
import { listTrash, purgeClient, restoreClient } from '../lib/api.js';
import { formatWhen, shortPlace } from '../lib/format.js';

export default function Trash({ onChanged, onError }) {
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState('');

  async function load() {
    const data = await listTrash();
    setItems(data.items || []);
  }

  useEffect(() => {
    load().catch((err) => {
      setItems([]);
      onError?.(err.message || 'Не удалось открыть корзину.');
    });
  }, []);

  async function run(id, fn) {
    setBusy(id);
    try {
      await fn();
      await load();
      onChanged?.();
    } catch (err) {
      onError?.(err.message || 'Не удалось выполнить действие.');
    } finally {
      setBusy('');
    }
  }

  if (!items) return <ListSkeleton />;

  return (
    <div className="client-page">
      <p className="help pad">Сюда попадают удалённые клиенты. Через 3 месяца они удаляются сами. Можно вернуть клиента или удалить навсегда.</p>
      {items.length === 0 ? <p className="help pad">Корзина пуста.</p> : (
        <div className="client-grid">
          {items.map((item) => (
            <article key={item.id} className="client-card trash-card">
              <header>
                <strong>{item.name || 'Без имени'}</strong>
                <span className="pill pill-lost">В корзине</span>
              </header>
              <p>{item.phone || 'Телефон не указан'}</p>
              <p className="muted">{shortPlace(item.place) || 'Адрес не указан'} · {item.proposalCount || 0} КП</p>
              <p className="muted">Удалён {formatWhen(item.trashedAt) || '—'} · хранится до {formatWhen(item.purgeAt) || '—'}</p>
              <div className="row-actions">
                <button className="btn" type="button" disabled={busy === item.id} onClick={() => run(item.id, () => restoreClient(item.id))}>Вернуть</button>
                <button className="btn btn-danger" type="button" disabled={busy === item.id} onClick={() => {
                  if (!confirm('Удалить клиента навсегда? Это нельзя отменить.')) return;
                  run(item.id, () => purgeClient(item.id));
                }}>Удалить навсегда</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
