import { useMemo, useState } from 'react';
import ColorPick from '../components/ColorPick.jsx';
import PhotoLightbox from '../components/PhotoLightbox.jsx';
import { formatMoney, shortPlace } from '../lib/format.js';
import { deleteClient, saveFunnelOrder, saveStages, setClientColor } from '../lib/api.js';

function PhotoIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="currentColor" d="M9 4.5 7.8 6H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-2.8L15 4.5H9Zm3 13.2A4.2 4.2 0 1 1 16.2 13.5 4.2 4.2 0 0 1 12 17.7Zm0-1.8A2.4 2.4 0 1 0 9.6 13.5 2.4 2.4 0 0 0 12 15.9Z" />
    </svg>
  );
}

function HousePhotos({ houses, onOpen }) {
  const list = (houses || []).filter((house) => (house.photos || []).length);
  if (!list.length) return null;
  return (
    <div className="house-photos">
      {list.map((house) => (
        <button
          key={house.id}
          className="photo-icon"
          type="button"
          title={house.projectName || 'Фото КП'}
          aria-label={'Открыть фото: ' + (house.projectName || 'КП')}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); onOpen(house); }}
        >
          <PhotoIcon />
        </button>
      ))}
    </div>
  );
}

export default function Funnel({ clients, stages, onOpen, onChanged, onStages, onError }) {
  const [dragId, setDragId] = useState('');
  const [overId, setOverId] = useState('');
  const [menuId, setMenuId] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(stages);
  const [busy, setBusy] = useState(false);
  const [gallery, setGallery] = useState(null);

  const grouped = useMemo(() => {
    const map = {};
    stages.forEach((stage) => { map[stage.id] = []; });
    const fallback = stages[0]?.id;
    clients.filter((item) => !item.archived && !item.inBuild && !item.inDone).forEach((item) => {
      const stage = map[item.stage] ? item.stage : fallback;
      if (stage) map[stage].push(item);
    });
    Object.keys(map).forEach((key) => {
      map[key].sort((a, b) => (a.funnelOrder || 0) - (b.funnelOrder || 0));
    });
    return map;
  }, [clients, stages]);

  function columnIds(stage, movingId, beforeId) {
    const ids = (grouped[stage] || []).map((item) => item.id).filter((id) => id !== movingId);
    if (beforeId && ids.includes(beforeId)) {
      ids.splice(ids.indexOf(beforeId), 0, movingId);
    } else {
      ids.push(movingId);
    }
    return ids;
  }

  async function drop(stage, beforeId) {
    if (!dragId || beforeId === dragId) {
      setDragId('');
      setOverId('');
      return;
    }
    const movingId = dragId;
    setDragId('');
    setOverId('');
    try {
      await saveFunnelOrder(stage, columnIds(stage, movingId, beforeId));
      onChanged();
    } catch (err) {
      onError(err.message || 'Не удалось переставить карточку.');
    }
  }

  async function shift(stage, id, dir) {
    const ids = (grouped[stage] || []).map((item) => item.id);
    const index = ids.indexOf(id);
    const target = index + dir;
    if (index < 0 || target < 0 || target >= ids.length) return;
    const next = ids.slice();
    const swap = next[index];
    next[index] = next[target];
    next[target] = swap;
    try {
      await saveFunnelOrder(stage, next);
      setMenuId('');
      onChanged();
    } catch (err) {
      onError(err.message || 'Не удалось переставить карточку.');
    }
  }

  async function paint(id, color) {
    try {
      await setClientColor(id, color);
      setMenuId('');
      onChanged();
    } catch (err) {
      onError(err.message || 'Не удалось покрасить карточку.');
    }
  }

  function openEditor() {
    setDraft(stages.map((stage) => ({ ...stage })));
    setEditing(true);
  }

  function move(index, dir) {
    const next = draft.slice();
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    const swap = next[index];
    next[index] = next[target];
    next[target] = swap;
    setDraft(next);
  }

  return (
    <div>
      <div className="toolbar">
        <p className="help" style={{ margin: 0, flex: 1 }}>Перетащите карточку выше, если человек горячее, или в другую колонку. Цвет открывается через три точки.</p>
        <button className="btn" type="button" onClick={openEditor}>Колонки воронки</button>
      </div>
      <div className="funnel" style={{ gridTemplateColumns: `repeat(${Math.max(stages.length, 1)}, minmax(210px, 1fr))` }}>
        {stages.map((stage) => (
          <section
            key={stage.id}
            className={'funnel__col' + (dragId ? ' is-drop' : '')}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => drop(stage.id)}
          >
            <header>
              <h2>{stage.label}</h2>
              <span>{(grouped[stage.id] || []).length}</span>
            </header>
            {(grouped[stage.id] || []).map((item) => (
              <article
                key={item.id}
                className={'deal-card' + (item.color ? ' tone-' + item.color : '') + (overId === item.id ? ' is-over' : '')}
                draggable
                onDragStart={() => setDragId(item.id)}
                onDragEnd={() => { setDragId(''); setOverId(''); }}
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setOverId(item.id); }}
                onDrop={(e) => { e.preventDefault(); e.stopPropagation(); drop(stage.id, item.id); }}
                onClick={() => onOpen(item.id)}
              >
                <div className="deal-card__top">
                  <strong>{item.name || 'Без имени'}</strong>
                  <button
                    className="dots"
                    type="button"
                    aria-label="Цвет карточки"
                    onClick={(e) => { e.stopPropagation(); setMenuId(menuId === item.id ? '' : item.id); }}
                  >⋯</button>
                </div>
                {menuId === item.id ? (
                  <div className="card-menu" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
                    <ColorPick value={item.color} onChange={(color) => paint(item.id, color)} />
                    <div className="row-actions">
                      <button className="btn" type="button" onClick={() => shift(stage.id, item.id, -1)}>Выше</button>
                      <button className="btn" type="button" onClick={() => shift(stage.id, item.id, 1)}>Ниже</button>
                      <button className="btn btn-danger" type="button" onClick={async () => {
                        if (!confirm('Переместить клиента в корзину?')) return;
                        try {
                          await deleteClient(item.id);
                          setMenuId('');
                          onChanged();
                        } catch (err) {
                          onError(err.message || 'Не удалось переместить клиента в корзину.');
                        }
                      }}>Удалить</button>
                    </div>
                  </div>
                ) : null}
                {item.status ? <span className="pill">{item.status}</span> : null}
                <HousePhotos houses={item.houses} onOpen={setGallery} />
                <p>{item.projectName || 'КП ещё нет'}</p>
                {item.sourceUrl ? (
                  <a className="source-link" href={item.sourceUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Источник</a>
                ) : null}
                <footer>
                  <span>{shortPlace(item.place) || item.manager || '—'}</span>
                  <b>{formatMoney(item.total) || '—'}</b>
                </footer>
              </article>
            ))}
          </section>
        ))}
      </div>

      {gallery ? (
        <PhotoLightbox
          title={gallery.projectName || 'Фото КП'}
          photos={gallery.photos}
          onClose={() => setGallery(null)}
        />
      ) : null}

      {editing ? (
        <div className="modal" onClick={() => setEditing(false)}>
          <div className="modal__card" onClick={(e) => e.stopPropagation()}>
            <h2>Колонки воронки</h2>
            <p className="help">Можно переименовать, добавить и убрать колонки. Если колонку удалить, клиенты из неё перейдут в первую.</p>
            {draft.map((stage, index) => (
              <div className="stage-row" key={stage.id || index}>
                <input
                  value={stage.label}
                  onChange={(e) => setDraft(draft.map((item, i) => i === index ? { ...item, label: e.target.value } : item))}
                />
                <button className="btn" type="button" onClick={() => move(index, -1)}>Вверх</button>
                <button className="btn" type="button" onClick={() => move(index, 1)}>Вниз</button>
                <button className="btn btn-danger" type="button" disabled={draft.length < 2} onClick={() => setDraft(draft.filter((_, i) => i !== index))}>Убрать</button>
              </div>
            ))}
            <div className="row-actions">
              <button className="btn" type="button" onClick={() => setDraft(draft.concat([{ id: '', label: 'Новая колонка' }]))}>Добавить колонку</button>
              <button className="btn" type="button" onClick={() => setEditing(false)}>Отмена</button>
              <button className="btn btn-primary" type="button" disabled={busy} onClick={async () => {
                setBusy(true);
                try {
                  const data = await saveStages(draft);
                  onStages(data.stages || []);
                  setEditing(false);
                  onChanged();
                } catch (err) {
                  onError(err.message || 'Не удалось сохранить колонки.');
                } finally {
                  setBusy(false);
                }
              }}>Сохранить</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
