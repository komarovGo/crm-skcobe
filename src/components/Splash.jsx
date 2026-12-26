export default function Splash({ fading }) {
  return (
    <div className={'splash' + (fading ? ' is-fading' : '')}>
      <div className="splash__mark">
        <span className="splash__ring" />
        <img src="/assets/img/logo.svg" alt="СК КУБ" />
      </div>
      <p>Загружаем CRM</p>
    </div>
  );
}
