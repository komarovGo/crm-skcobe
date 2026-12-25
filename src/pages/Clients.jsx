import { useMemo, useState } from 'react';
import config from '../lib/config.js';
import { formatMoney, formatWhen, shortPlace } from '../lib/format.js';

export default function Clients({ clients, onOpen, onCreate }) {
  const [query, setQuery] = useState('');
  const [archive, setArchive] = useState(false);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients.filter((item) => {
      if (!!item.archived !== archive) return false;
      if (!q) return true;
      return [item.name, item.phone, item.email, item.place, item.manager, item.comment, item.projectName]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [clients, query, archive]);

  const stageLabel = (id) => (config.stages.find((s) => s.id === id) || {}).label || id;

  return (
    <div>
      <div className="toolbar">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск: имя, телефон, город, комментарий" />
        <button className={'btn' + (archive ? ' is-on' : '')} type="button" onClick={() => setArchive((v) => !v)}>
          {archive ? 'К активным' : 'Архив'}
        </button>
        <button className="btn btn-primary" type="button" onClick={onCreate}>Новый клиент</button>
      </div>
      {shown.length === 0 ? <p className="help">Клиентов пока нет.</p> : (
        <div className="client-grid">
          {shown.map((item) => (
            <article key={item.id} className={'client-card' + (item.color ? ' tone-' + item.color : '')} onClick={() => onOpen(item.id)}>
              <header>
                <strong>{item.name || 'Без имени'}</strong>
                <span className="pill">{stageLabel(item.stage)}</span>
              </header>
              <p>{item.phone || 'Телефон не указан'}</p>
              <p className="muted">{shortPlace(item.place) || 'Адрес не указан'} · {item.proposalCount || 0} КП</p>
              <footer>
                <span>{item.manager || 'Без менеджера'}</span>
                <b>{formatMoney(item.total) || formatWhen(item.updatedAt)}</b>
              </footer>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
