import config from './config.js';

let loading = null;

export function loadYmaps() {
  if (window.ymaps) {
    return new Promise((resolve) => window.ymaps.ready(() => resolve(window.ymaps)));
  }
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const key = config.yandexMapsKey;
      script.src = 'https://api-maps.yandex.ru/2.1/?lang=ru_RU' + (key ? '&apikey=' + encodeURIComponent(key) : '');
      script.async = true;
      script.onload = () => {
        if (!window.ymaps) {
          reject(new Error('Карта не загрузилась'));
          return;
        }
        window.ymaps.ready(() => resolve(window.ymaps));
      };
      script.onerror = () => reject(new Error('Карта не загрузилась'));
      document.head.appendChild(script);
    });
  }
  return loading;
}
