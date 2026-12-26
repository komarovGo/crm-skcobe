import { useEffect, useMemo, useState } from 'react';
import Login from './components/Login.jsx';
import Splash from './components/Splash.jsx';
import ClientForm from './components/ClientForm.jsx';
import { FunnelSkeleton, ListSkeleton } from './components/Skeleton.jsx';
import Funnel from './pages/Funnel.jsx';
import Clients from './pages/Clients.jsx';
import ClientPage from './pages/ClientPage.jsx';
import ProposalEditor from './pages/ProposalEditor.jsx';
import Build from './pages/Build.jsx';
import Done from './pages/Done.jsx';
import Brigades from './pages/Brigades.jsx';
import Trash from './pages/Trash.jsx';
import config from './lib/config.js';
import { getSession, listClients, logout, saveClient } from './lib/api.js';

function parseHash() {
  const raw = (location.hash || '#/').replace(/^#/, '');
  const parts = raw.split('/').filter(Boolean);
  if (parts[0] === 'clients' && parts[1]) return { page: 'client', id: parts[1] };
  if (parts[0] === 'clients') return { page: 'clients' };
  if (parts[0] === 'proposals' && parts[1]) return { page: 'proposal', id: parts[1] };
  if (parts[0] === 'build' && parts[1]) return { page: 'build', id: parts[1] };
  if (parts[0] === 'build') return { page: 'build' };
  if (parts[0] === 'done' && parts[1]) return { page: 'done', id: parts[1] };
  if (parts[0] === 'done') return { page: 'done' };
  if (parts[0] === 'brigades') return { page: 'brigades' };
  if (parts[0] === 'trash') return { page: 'trash' };
  return { page: 'funnel' };
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [splashOut, setSplashOut] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [route, setRoute] = useState(parseHash);
  const [clients, setClients] = useState([]);
  const [stages, setStages] = useState(config.stages);
  const [tagOrder, setTagOrder] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const [savedId, setSavedId] = useState('');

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
      if (data.stages && data.stages.length) setStages(data.stages);
      if (data.tagOrder) setTagOrder(data.tagOrder);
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
    if (route.page === 'build') return 'Стройка';
    if (route.page === 'done') return 'Готовые дома';
    if (route.page === 'brigades') return 'Бригады';
    if (route.page === 'trash') return 'Корзина';
    return 'Воронка';
  }, [route.page]);

  function go(hash) {
    location.hash = hash;
  }

  function flashSaved(text, id, hash) {
    setNotice(text);
    setSavedId(id || '');
    go(hash);
  }

  if (booting) return <Splash fading={splashOut} />;
  if (!authed) return <Login onSuccess={() => setAuthed(true)} />;

  return (
    <div className="shell">
      <aside className="nav">
        <img src="/assets/img/logo.svg" alt="СК КУБ" />
        <p>CRM СК КУБ</p>
        <button className={'nav-funnel' + (route.page === 'funnel' ? ' is-on' : '')} type="button" onClick={() => go('#/')}>Воронка</button>
        <button className={'nav-clients' + (route.page === 'clients' || route.page === 'client' ? ' is-on' : '')} type="button" onClick={() => go('#/clients')}>Клиенты</button>
        <button className={'nav-build' + (route.page === 'build' ? ' is-on' : '')} type="button" onClick={() => go('#/build')}>Стройка</button>
        <button className={'nav-done' + (route.page === 'done' ? ' is-on' : '')} type="button" onClick={() => go('#/done')}>Готовые дома</button>
        <button className={'nav-brigades' + (route.page === 'brigades' ? ' is-on' : '')} type="button" onClick={() => go('#/brigades')}>Бригады</button>
        <button className="btn btn-new" type="button" onClick={() => setCreating(true)}>Новый клиент</button>
        <div className="nav__bottom">
          <button className={'nav-trash' + (route.page === 'trash' ? ' is-on' : '')} type="button" onClick={() => go('#/trash')}>Корзина</button>
          <button className="nav__exit" type="button" onClick={async () => { await logout(); setAuthed(false); }}>Выйти</button>
        </div>
      </aside>
      <main>
        <header className="top">
          <div>
            <h1>{title}</h1>
            <p>Клиенты, этапы сделки, КП и стройка в одном месте.</p>
          </div>
        </header>
        {error ? <p className="error pad">{error}</p> : null}
        {notice ? <p className="save-ok pad">{notice}</p> : null}
        {route.page === 'funnel' ? (
          loading && !clients.length ? <FunnelSkeleton /> : (
            <Funnel
              clients={clients}
              stages={stages}
              onOpen={(id) => go('#/clients/' + id)}
              onChanged={refresh}
              onStages={setStages}
              onError={setError}
            />
          )
        ) : null}
        {route.page === 'clients' ? (
          loading && !clients.length ? <ListSkeleton /> : (
            <Clients
              clients={clients}
              stages={stages}
              tagOrder={tagOrder}
              onOpen={(id) => go('#/clients/' + id)}
              onCreate={() => setCreating(true)}
              onTagOrder={setTagOrder}
              onError={setError}
            />
          )
        ) : null}
        {route.page === 'client' ? (
          <ClientPage
            id={route.id}
            stages={stages}
            onBack={() => go('#/clients')}
            onOpenProposal={(proposalId, clientId) => {
              if (clientId) go('#/clients/' + clientId);
              else go('#/proposals/' + proposalId);
            }}
            onOpenBuild={(id) => go('#/build/' + id)}
            onOpenDone={(id) => go('#/done/' + id)}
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
        {route.page === 'build' ? (
          <Build
            clients={clients}
            id={route.id}
            savedId={savedId}
            onOpen={(id) => { setNotice(''); setSavedId(''); go('#/build/' + id); }}
            onBack={() => go('#/build')}
            onSaved={(id) => flashSaved('Стройка сохранена. Ниже все объекты в стройке.', id, '#/build')}
            onDone={(id) => go('#/done/' + id)}
            onChanged={refresh}
            onError={setError}
          />
        ) : null}
        {route.page === 'done' ? (
          <Done
            clients={clients}
            id={route.id}
            savedId={savedId}
            onOpen={(id) => { setNotice(''); setSavedId(''); go('#/done/' + id); }}
            onBack={() => go('#/done')}
            onSaved={(id) => flashSaved('Готовый дом сохранён. Ниже все готовые объекты.', id, '#/done')}
            onChanged={refresh}
            onError={setError}
          />
        ) : null}
        {route.page === 'brigades' ? <Brigades onError={setError} /> : null}
        {route.page === 'trash' ? <Trash onChanged={refresh} onError={setError} /> : null}
      </main>

      {creating ? (
        <div className="modal" onClick={() => setCreating(false)}>
          <div className="modal__card" onClick={(e) => e.stopPropagation()}>
            <h2>Новый клиент</h2>
            <ClientForm
              stages={stages}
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
