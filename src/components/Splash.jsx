export default function Splash({ fading }) {
  return (
    <div className={'splash' + (fading ? ' is-fading' : '')}>
      <div className="splash__mark">
        <img src="/assets/img/logo.png" alt="СК КУБ" />
        <span className="splash__ring" />
      </div>
      <p>Загружаем CRM</p>
    </div>
  );
}
