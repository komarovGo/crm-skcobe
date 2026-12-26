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
  return api('/api/clients.php?action=trash&id=' + encodeURIComponent(id), { method: 'POST' });
}

export function listTrash() {
  return api('/api/clients.php?action=trash');
}

export function restoreClient(id) {
  return api('/api/clients.php?action=restore&id=' + encodeURIComponent(id), { method: 'POST' });
}

export function purgeClient(id) {
  return api('/api/clients.php?action=purge&id=' + encodeURIComponent(id), { method: 'POST' });
}

export function setClientStage(id, stage) {
  return api('/api/clients.php?action=stage&id=' + encodeURIComponent(id), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stage }),
  });
}

export function setClientColor(id, color) {
  return api('/api/clients.php?action=color&id=' + encodeURIComponent(id), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ color }),
  });
}

export function saveDone(id, payload) {
  return api('/api/clients.php?action=done&id=' + encodeURIComponent(id), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function saveFunnelOrder(stage, ids) {
  return api('/api/clients.php?action=order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stage, ids }),
  });
}

export function saveBuild(id, payload) {
  return api('/api/clients.php?action=build&id=' + encodeURIComponent(id), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function getStages() {
  return api('/api/settings.php');
}

export function saveStages(stages) {
  return api('/api/settings.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ stages }),
  });
}

export function saveTagOrder(tagOrder) {
  return api('/api/settings.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tagOrder }),
  });
}

export function listBrigades() {
  return api('/api/brigades.php');
}

export function saveBrigade(payload, id) {
  const url = id ? '/api/brigades.php?id=' + encodeURIComponent(id) : '/api/brigades.php';
  return api(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteBrigade(id) {
  return api('/api/brigades.php?action=delete&id=' + encodeURIComponent(id), { method: 'POST' });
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
