import { useMemo, useState } from 'react';
import { saveTagOrder } from '../lib/api.js';
import { formatMoney, formatWhen, shortPlace } from '../lib/format.js';
import { clientTags, matchesTag, normalizeTagOrder, tagClass, tagMeta } from '../lib/tags.js';

function ClientCard({ item, stages, tag, onOpen, onPickTag }) {
  return (
    <article className={'client-card' + (item.color ? ' tone-' + item.color : '')} onClick={() => onOpen(item.id)}>
      <header>
        <strong>{item.name || 'Без имени'}</strong>
        <span className="pills">
          {clientTags(item, stages).map((pill) => (
            <button
              key={pill.id}
              className={tagClass(pill.kind) + (tag === pill.id ? ' is-on' : '')}
              type="button"
              onClick={(e) => onPickTag(pill.id, e)}
            >
              {pill.label}
            </button>
          ))}
        </span>
      </header>
      {item.status ? <p className="status-line">{item.status}</p> : null}
      <p>{item.phone || 'Телефон не указан'}</p>
      <p className="muted">{shortPlace(item.place) || 'Адрес не указан'} · {item.proposalCount || 0} КП</p>
      <footer>
        <span>{item.manager || 'Без менеджера'}</span>
        <b>{formatMoney(item.total) || formatWhen(item.updatedAt)}</b>
      </footer>
    </article>
  );
}

export default function Clients({ clients, stages, tagOrder, onOpen, onCreate, onTagOrder, onError }) {
  const [query, setQuery] = useState('');
  const [archive, setArchive] = useState(false);
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState('tag');
  const [moving, setMoving] = useState('');

  const order = useMemo(() => normalizeTagOrder(tagOrder, stages), [tagOrder, stages]);
  const filters = useMemo(() => order.map((id) => tagMeta(id, stages)), [order, stages]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = clients.filter((item) => {
      if (!!item.archived !== archive) return false;
      if (!matchesTag(item, tag)) return false;
      if (!q) return true;
      return [item.name, item.phone, item.email, item.place, item.manager, item.comment, item.projectName, item.status]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
    const next = list.slice();
    if (sort === 'name') {
      next.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ru'));
    } else if (sort !== 'tag') {
      next.sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
    } else {
      next.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ru'));
    }
    return next;
  }, [clients, query, archive, tag, sort]);

  const groups = useMemo(() => {
    if (sort !== 'tag') return [];
    return filters
      .filter((item) => !tag || item.id === tag)
      .map((item) => ({
        ...item,
        items: shown.filter((client) => matchesTag(client, item.id)),
      }))
      .filter((item) => item.items.length || (!tag && !query.trim()));
  }, [filters, shown, sort, tag, query]);

  function pickTag(next, event) {
    event?.stopPropagation();
    setTag((current) => (current === next ? '' : next));
  }

  async function moveTag(id, dir) {
    const index = order.indexOf(id);
    const target = index + dir;
    if (index < 0 || target < 0 || target >= order.length) return;
    const next = order.slice();
    const swap = next[index];
    next[index] = next[target];
    next[target] = swap;
    setMoving(id);
    try {
      const data = await saveTagOrder(next);
      onTagOrder(data.tagOrder || next);
    } catch (err) {
      onError?.(err.message || 'Не удалось сохранить порядок тегов.');
    } finally {
      setMoving('');
    }
  }

  return (
    <div>
      <div className="toolbar">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск: имя, телефон, город, статус, комментарий" />
        <label className="sort-field">
          Сортировка
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="tag">По тегам</option>
            <option value="updated">По обновлению</option>
            <option value="name">По имени</option>
          </select>
        </label>
        <button className={'btn' + (archive ? ' is-on' : '')} type="button" onClick={() => setArchive((v) => !v)}>
          {archive ? 'К активным' : 'Архив'}
        </button>
        <button className="btn btn-primary" type="button" onClick={onCreate}>Новый клиент</button>
      </div>
      <div className="tag-filters">
        <button className={'pill' + (!tag ? ' is-on' : '')} type="button" onClick={() => setTag('')}>Все</button>
        {filters.map((item) => (
          <button
            key={item.id}
            className={tagClass(item.kind) + (tag === item.id ? ' is-on' : '')}
            type="button"
            onClick={() => pickTag(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {shown.length === 0 ? <p className="help pad">Клиентов пока нет.</p> : sort === 'tag' ? (
        <div className="client-groups">
          {groups.map((group) => {
            const pos = order.indexOf(group.id);
            return (
            <section className="client-group" key={group.id}>
              <header className="client-group__head">
                <span className={tagClass(group.kind)}>{group.label}</span>
                <span className="muted">{group.items.length}</span>
                <div className="client-group__move">
                  <button className="btn" type="button" disabled={pos <= 0 || !!moving} onClick={() => moveTag(group.id, -1)}>Выше</button>
                  <button className="btn" type="button" disabled={pos < 0 || pos >= order.length - 1 || !!moving} onClick={() => moveTag(group.id, 1)}>Ниже</button>
                </div>
              </header>
              {group.items.length ? (
                <div className="client-grid">
                  {group.items.map((item) => (
                    <ClientCard
                      key={group.id + '-' + item.id}
                      item={item}
                      stages={stages}
                      tag={tag}
                      onOpen={onOpen}
                      onPickTag={pickTag}
                    />
                  ))}
                </div>
              ) : <p className="help pad">В этом теге пока никого нет.</p>}
            </section>
            );
          })}
        </div>
      ) : (
        <div className="client-grid">
          {shown.map((item) => (
            <ClientCard
              key={item.id}
              item={item}
              stages={stages}
              tag={tag}
              onOpen={onOpen}
              onPickTag={pickTag}
            />
          ))}
        </div>
      )}
    </div>
  );
}
