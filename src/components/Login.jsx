import { useState } from 'react';
import { login } from '../lib/api.js';

export default function Login({ onSuccess }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(password);
      onSuccess();
    } catch (err) {
      setError(err.message || 'Не удалось войти.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gate">
      <form className="gate__card" onSubmit={onSubmit} autoComplete="off">
        <img src="/assets/img/logo.svg" alt="СК КУБ" width="220" />
        <h1>CRM СК КУБ</h1>
        <p>Введите пароль. На этом компьютере он запоминается на 3 дня.</p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
          autoFocus
        />
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'Входим…' : 'Войти'}
        </button>
        {error ? <p className="error">{error}</p> : null}
      </form>
    </div>
  );
}
