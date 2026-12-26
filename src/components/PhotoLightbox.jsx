import { useEffect, useState } from 'react';

export default function PhotoLightbox({ title, photos, onClose }) {
  const list = photos || [];
  const [index, setIndex] = useState(0);
  const current = list[index] || '';

  useEffect(() => {
    setIndex(0);
  }, [photos]);

  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') setIndex((value) => (list.length ? (value + 1) % list.length : 0));
      if (event.key === 'ArrowLeft') setIndex((value) => (list.length ? (value - 1 + list.length) % list.length : 0));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [list.length, onClose]);

  if (!list.length) return null;

  return (
    <div className="modal lightbox" onClick={onClose}>
      <div className="lightbox__card" onClick={(e) => e.stopPropagation()}>
        <div className="lightbox__head">
          <strong>{title || 'Фотографии'}</strong>
          <button className="btn" type="button" onClick={onClose}>Закрыть</button>
        </div>
        <img src={current} alt={title || 'Фото'} />
        {list.length > 1 ? (
          <div className="lightbox__nav">
            <button className="btn" type="button" onClick={() => setIndex((value) => (value - 1 + list.length) % list.length)}>Назад</button>
            <span>{index + 1} / {list.length}</span>
            <button className="btn" type="button" onClick={() => setIndex((value) => (value + 1) % list.length)}>Дальше</button>
          </div>
        ) : null}
        {list.length > 1 ? (
          <div className="lightbox__thumbs">
            {list.map((src, i) => (
              <button key={src} type="button" className={i === index ? 'is-on' : ''} onClick={() => setIndex(i)}>
                <img src={src} alt="" />
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
