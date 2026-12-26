import { useEffect, useRef, useState } from 'react';
import { loadYmaps } from '../lib/maps.js';

export default function PlaceSuggest({ value, onChange, placeholder }) {
  const [items, setItems] = useState([]);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  function search(next) {
    onChange(next);
    clearTimeout(timer.current);
    if (next.trim().length < 2) {
      setItems([]);
      return;
    }
    timer.current = setTimeout(() => {
      loadYmaps().then((ymaps) => ymaps.geocode(next, { results: 6 })).then((res) => {
        const found = [];
        res.geoObjects.each((obj) => {
          found.push(obj.getAddressLine());
        });
        setItems(found);
      }).catch(() => setItems([]));
    }, 280);
  }

  return (
    <div className="search-wrap place-suggest">
      <input value={value} onChange={(e) => search(e.target.value)} placeholder={placeholder || 'Марево'} autoComplete="off" />
      {items.length ? (
        <ul className="suggest">
          {items.map((item) => (
            <li key={item}>
              <button type="button" onClick={() => { onChange(item); setItems([]); }}>{item}</button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
