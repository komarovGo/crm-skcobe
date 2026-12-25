async function parse(res) {
  if (res.status === 401) {
    const err = new Error('Сессия истекла');
    err.code = 401;
    throw err;
  }
  const data = await res.json().catch(() => {
    throw new Error('Сервер не ответил. Нужен PHP, а папка data должна быть доступна для записи.');
  });
  if (!res.ok || !data || data.ok === false) {
    throw new Error((data && data.error) || 'Не удалось выполнить запрос.');
  }
  return data;
}

export function api(url, options = {}) {
  return fetch(url, { credentials: 'same-origin', ...options }).then(parse);
}

export function getSession() {
  return api('/api/session.php');
}

export function login(password) {
  return api('/api/login.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
}

export function logout() {
  return api('/api/logout.php', { method: 'POST' });
}

export function listClients() {
  return api('/api/clients.php');
}

export function getClient(id) {
  return api('/api/clients.php?id=' + encodeURIComponent(id));
}

export function saveClient(payload, id) {
  const url = id ? '/api/clients.php?id=' + encodeURIComponent(id) : '/api/clients.php';
  return api(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function copyClient(id) {
  return api('/api/clients.php?action=copy&id=' + encodeURIComponent(id), { method: 'POST' });
}

export function deleteClient(id) {
  return api('/api/clients.php?action=delete&id=' + encodeURIComponent(id), { method: 'POST' });
}

export function setClientStage(id, stage) {
  return api('/api/clients.php?action=stage&id=' + encodeURIComponent(id), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stage }),
  });
}

export function getProposal(id) {
  return api('/api/proposals.php?id=' + encodeURIComponent(id));
}

export function createProposal(clientId, payload) {
  return api('/api/proposals.php?clientId=' + encodeURIComponent(clientId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
}

export function saveProposal(id, payload) {
  return api('/api/proposals.php?id=' + encodeURIComponent(id), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function copyProposal(id) {
  return api('/api/proposals.php?action=copy&id=' + encodeURIComponent(id), { method: 'POST' });
}

export function deleteProposal(id) {
  return api('/api/proposals.php?action=delete&id=' + encodeURIComponent(id), { method: 'POST' });
}
