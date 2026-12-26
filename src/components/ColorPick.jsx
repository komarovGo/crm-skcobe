const TONES = [
  { id: '', label: 'Без цвета' },
  { id: 'red', label: 'Красный' },
  { id: 'yellow', label: 'Жёлтый' },
  { id: 'orange', label: 'Оранжевый' },
  { id: 'green', label: 'Зелёный' },
  { id: 'blue', label: 'Синий' },
];

export default function ColorPick({ value, onChange }) {
  return (
    <div className="color-pick">
      {TONES.map((tone) => (
        <button
          key={tone.id || 'none'}
          type="button"
          className={'swatch' + (tone.id ? ' swatch-' + tone.id : ' swatch-none') + ((value || '') === tone.id ? ' is-on' : '')}
          title={tone.label}
          aria-label={tone.label}
          onClick={() => onChange(tone.id)}
        />
      ))}
    </div>
  );
}
