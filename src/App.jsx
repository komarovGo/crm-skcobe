import { useEffect, useMemo, useState } from 'react';
import Login from './components/Login.jsx';
import Splash from './components/Splash.jsx';
import ClientForm from './components/ClientForm.jsx';
import { FunnelSkeleton, ListSkeleton } from './components/Skeleton.jsx';
import Funnel from './pages/Funnel.jsx';
import Clients from './pages/Clients.jsx';
import ClientPage from './pages/ClientPage.jsx';
import ProposalEditor from './pages/ProposalEditor.jsx';
import { getSession, listClients, logout, saveClient } from './lib/api.js';

function parseHash() {
  const raw = (location.hash || '#/').replace(/^#/, '');
  const parts = raw.split('/').filter(Boolean);
  if (parts[0] === 'clients' && parts[1]) return { page: 'client', id: parts[1] };
  if (parts[0] === 'clients') return { page: 'clients' };
  if (parts[0] === 'proposals' && parts[1]) return { page: 'proposal', id: parts[1] };
  return { page: 'funnel' };
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [splashOut, setSplashOut] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [route, setRoute] = useState(parseHash);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const started = Date.now();
    getSession().then((data) => {
      setAuthed(!!data.authed);
    }).catch(() => setAuthed(false)).finally(() => {
      const wait = Math.max(0, 700 - (Date.now() - started));
      setTimeout(() => {
        setSplashOut(true);
        setTimeout(() => setBooting(false), 380);
      }, wait);
    });
  }, []);

  async function refresh() {
    setLoading(true);
    try {
      const data = await listClients();
      setClients(data.items || []);
      setError('');
    } catch (err) {
      if (err.code === 401) setAuthed(false);
      else setError(err.message || 'Не удалось загрузить клиентов.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (authed) refresh();
  }, [authed]);

  const title = useMemo(() => {
    if (route.page === 'clients') return 'Клиенты';
    if (route.page === 'client') return 'Карточка клиента';
    if (route.page === 'proposal') return 'Коммерческое предложение';
    return 'Воронка';
  }, [route.page]);

  function go(hash) {
    location.hash = hash;
  }

  if (booting) return <Splash fading={splashOut} />;
  if (!authed) return <Login onSuccess={() => setAuthed(true)} />;

  return (
    <div className="shell">
      <aside className="nav">
        <img src="/assets/img/logo.png" alt="СК КУБ" />
        <p>CRM СК КУБ</p>
        <button className={route.page === 'funnel' ? 'is-on' : ''} type="button" onClick={() => go('#/')}>Воронка</button>
        <button className={route.page === 'clients' || route.page === 'client' ? 'is-on' : ''} type="button" onClick={() => go('#/clients')}>Клиенты</button>
        <button className="btn" type="button" onClick={() => setCreating(true)}>Новый клиент</button>
        <button className="nav__exit" type="button" onClick={async () => { await logout(); setAuthed(false); }}>Выйти</button>
      </aside>
      <main>
        <header className="top">
          <div>
            <h1>{title}</h1>
            <p>Клиенты, этапы сделки и КП в одном месте.</p>
          </div>
        </header>
        {error ? <p className="error pad">{error}</p> : null}
        {route.page === 'funnel' ? (
          loading && !clients.length ? <FunnelSkeleton /> : <Funnel clients={clients} onOpen={(id) => go('#/clients/' + id)} onChanged={refresh} onError={setError} />
        ) : null}
        {route.page === 'clients' ? (
          loading && !clients.length ? <ListSkeleton /> : <Clients clients={clients} onOpen={(id) => go('#/clients/' + id)} onCreate={() => setCreating(true)} />
        ) : null}
        {route.page === 'client' ? (
          <ClientPage
            id={route.id}
            onBack={() => go('#/clients')}
            onOpenProposal={(proposalId, clientId) => {
              if (clientId) go('#/clients/' + clientId);
              else go('#/proposals/' + proposalId);
            }}
            onChanged={refresh}
            onError={setError}
          />
        ) : null}
        {route.page === 'proposal' ? (
          <ProposalEditor
            id={route.id}
            onBack={(clientId) => go(clientId ? '#/clients/' + clientId : '#/clients')}
            onSaved={refresh}
          />
        ) : null}
      </main>

      {creating ? (
        <div className="modal" onClick={() => setCreating(false)}>
          <div className="modal__card" onClick={(e) => e.stopPropagation()}>
            <h2>Новый клиент</h2>
            <ClientForm
              submitLabel="Создать клиента"
              onCancel={() => setCreating(false)}
              onSubmit={async (form) => {
                const data = await saveClient(form);
                setCreating(false);
                await refresh();
                go('#/clients/' + data.item.id);
              }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
