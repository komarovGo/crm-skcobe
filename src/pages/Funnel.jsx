import { useMemo, useState } from 'react';
import config from '../lib/config.js';
import { formatMoney, shortPlace } from '../lib/format.js';
import { setClientStage } from '../lib/api.js';

export default function Funnel({ clients, onOpen, onChanged, onError }) {
  const [dragId, setDragId] = useState('');
  const grouped = useMemo(() => {
    const map = {};
    config.stages.forEach((stage) => { map[stage.id] = []; });
    clients.filter((item) => !item.archived).forEach((item) => {
      const stage = map[item.stage] ? item.stage : 'new';
      map[stage].push(item);
    });
    return map;
  }, [clients]);

  async function drop(stage) {
    if (!dragId) return;
    const current = clients.find((item) => item.id === dragId);
    setDragId('');
    if (!current || current.stage === stage) return;
    try {
      await setClientStage(dragId, stage);
      onChanged();
    } catch (err) {
      onError(err.message || 'Не удалось перенести клиента.');
    }
  }

  return (
    <div className="funnel">
      {config.stages.map((stage) => (
        <section
          key={stage.id}
          className={'funnel__col' + (dragId ? ' is-drop' : '')}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => drop(stage.id)}
        >
          <header>
            <h2>{stage.label}</h2>
            <span>{grouped[stage.id].length}</span>
          </header>
          {grouped[stage.id].map((item) => (
            <article
              key={item.id}
              className={'deal-card' + (item.color ? ' tone-' + item.color : '')}
              draggable
              onDragStart={() => setDragId(item.id)}
              onDragEnd={() => setDragId('')}
              onClick={() => onOpen(item.id)}
            >
              <strong>{item.name || 'Без имени'}</strong>
              <p>{item.projectName || 'КП ещё нет'}</p>
              <footer>
                <span>{shortPlace(item.place) || item.manager || '—'}</span>
                <b>{formatMoney(item.total) || '—'}</b>
              </footer>
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}
