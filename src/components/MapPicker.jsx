import { useEffect, useRef, useState } from 'react';
import config from '../lib/config.js';

export default function MapPicker({ place, onPlace, onKm }) {
  const mapRef = useRef(null);
  const apiRef = useRef(null);
  const [hint, setHint] = useState('');
  const [suggest, setSuggest] = useState([]);

  useEffect(() => {
    let cancelled = false;
    function start() {
      if (!window.ymaps || !mapRef.current) return;
      window.ymaps.ready(() => {
        if (cancelled || apiRef.current) return;
        const from = [config.from.lat, config.from.lng];
        const map = new window.ymaps.Map(mapRef.current, { center: from, zoom: 6, controls: ['zoomControl'] });
        map.behaviors.disable('scrollZoom');
        map.geoObjects.add(new window.ymaps.Placemark(from, {
          hintContent: config.from.label,
          balloonContent: 'Производственная база СК КУБ',
        }, { preset: 'islands#greenHomeIcon' }));
        const state = { map, multiRoute: null };
        apiRef.current = state;

        function setDestination(coords, addressText) {
          if (!coords) return;
          setHint('Считаем маршрут по дорогам…');
          if (addressText) onPlace(addressText);
          else {
            window.ymaps.geocode(coords).then((res) => {
              const obj = res.geoObjects.get(0);
              if (obj) onPlace(obj.getAddressLine());
            });
          }
          if (state.multiRoute) {
            map.geoObjects.remove(state.multiRoute);
            state.multiRoute = null;
          }
          state.multiRoute = new window.ymaps.multiRouter.MultiRoute({
            referencePoints: [from, coords],
            params: { routingMode: 'auto' },
          }, {
            boundsAutoApply: true,
            wayPointStartVisible: false,
            routeActiveStrokeWidth: 5,
            routeActiveStrokeColor: '#1A3D28',
          });
          state.multiRoute.model.events.add('requestsuccess', () => {
            const active = state.multiRoute.getActiveRoute();
            if (!active) {
              setHint('Не удалось построить маршрут. Впишите километраж вручную.');
              return;
            }
            onKm(String(Math.round(active.properties.get('distance').value / 1000)));
            setHint('');
          });
          state.multiRoute.model.events.add('requestfail', () => {
            setHint('Маршрут не построен. Укажите расстояние вручную.');
          });
          map.geoObjects.add(state.multiRoute);
        }

        map.events.add('click', (e) => setDestination(e.get('coords')));
        state.setDestination = setDestination;
        state.search = (query) => {
          const value = (query || '').trim();
          if (!value) return;
          setHint('Ищем адрес…');
          window.ymaps.geocode(value, { results: 1 }).then((res) => {
            const obj = res.geoObjects.get(0);
            if (!obj) {
              setHint('Адрес не найден. Уточните запрос или поставьте точку на карте.');
              return;
            }
            setDestination(obj.geometry.getCoordinates(), obj.getAddressLine());
          }, () => setHint('Не удалось найти адрес.'));
        };
        setTimeout(() => map.container.fitToViewport(), 400);
      });
    }

    if (window.ymaps) start();
    else {
      const script = document.createElement('script');
      const key = config.yandexMapsKey;
      script.src = 'https://api-maps.yandex.ru/2.1/?lang=ru_RU' + (key ? '&apikey=' + encodeURIComponent(key) : '');
      script.async = true;
      script.onload = start;
      script.onerror = () => setHint('Карта не загрузилась. Впишите километраж и сумму вручную.');
      document.head.appendChild(script);
    }
    return () => { cancelled = true; };
  }, []);

  function onInput(value) {
    onPlace(value);
    if (!window.ymaps || value.trim().length < 3) {
      setSuggest([]);
      return;
    }
    window.ymaps.geocode(value, { results: 5 }).then((res) => {
      const items = [];
      res.geoObjects.each((obj) => {
        items.push({ text: obj.getAddressLine(), coords: obj.geometry.getCoordinates() });
      });
      setSuggest(items);
    });
  }

  return (
    <div>
      <label>Откуда
        <input value={config.from.label} readOnly />
      </label>
      <div className="search-wrap">
        <label>Куда</label>
        <div className="search">
          <input value={place} onChange={(e) => onInput(e.target.value)} placeholder="Великий Новгород, д. Зарелье" />
          <button className="btn" type="button" onClick={() => apiRef.current?.search(place)}>Найти</button>
        </div>
        {suggest.length ? (
          <ul className="suggest">
            {suggest.map((item) => (
              <li key={item.text}>
                <button type="button" onClick={() => {
                  setSuggest([]);
                  apiRef.current?.setDestination(item.coords, item.text);
                }}>{item.text}</button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div ref={mapRef} className="map" />
      {hint ? <p className="help">{hint}</p> : null}
    </div>
  );
}
