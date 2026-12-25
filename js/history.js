(function () {
  var current = null;

  function $(id) { return document.getElementById(id); }

  function pad(n) { return String(n).padStart(2, '0'); }

  function formatDate(date) {
    if (!(date instanceof Date) || isNaN(date.getTime())) return '';
    return pad(date.getDate()) + '.' + pad(date.getMonth() + 1) + '.' + date.getFullYear();
  }

  function formatWhen(iso) {
    return formatDate(new Date(iso));
  }

  function formatMoney(value) {
    if (value == null || value === '') return '';
    var n = Math.round(Number(value));
    if (!isFinite(n)) return '';
    var sign = n < 0 ? '−' : '';
    var body = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
    return sign + body + '\u00a0₽';
  }

  function api(url, options) {
    options = options || {};
    options.credentials = 'same-origin';
    return fetch(url, options).then(function (res) {
      if (res.status === 401) {
        location.reload();
        throw new Error('Сессия истекла');
      }
      return res.json().catch(function () {
        throw new Error('Сервер не ответил. На хостинге должен работать PHP, а папка data — быть доступна для записи.');
      }).then(function (data) {
        if (!res.ok || !data || !data.ok) {
          throw new Error((data && data.error) || 'Не удалось выполнить запрос.');
        }
        return data;
      });
    });
  }

  function showError(text) {
    var el = $('history-error');
    el.hidden = !text;
    el.textContent = text || '';
  }

  function snapshot() {
    if (!current) return null;
    return {
      id: current.id,
      client: current.client,
      place: current.place,
      sourceUrl: current.sourceUrl,
    };
  }

  function attach(item) {
    current = {
      id: item.id,
      client: item.client || '',
      place: item.place || (item.form && item.form.place) || '',
      sourceUrl: item.sourceUrl || '',
    };
    KPForm.heading({
      client: current.client,
      place: current.place,
      sourceUrl: current.sourceUrl,
      kind: 'history',
    });
    if (window.KPSaved) KPSaved.refresh();
  }

  function detach() {
    current = null;
  }

  function render(items) {
    var list = $('history-list');
    list.innerHTML = '';
    $('history-empty').hidden = items.length > 0;
    items.forEach(function (item) {
      var article = document.createElement('article');
      article.className = 'saved__item history__item' + (current && item.id === current.id ? ' is-active' : '');

      var open = document.createElement('button');
      open.type = 'button';
      open.className = 'saved__open';

      var head = document.createElement('span');
      head.className = 'saved__head';
      var title = document.createElement('strong');
      title.textContent = item.client || 'Без имени';
      head.appendChild(title);
      var money = formatMoney(item.total);
      if (money) {
        var price = document.createElement('b');
        price.className = 'saved__price';
        price.textContent = money;
        head.appendChild(price);
      }

      var project = document.createElement('span');
      project.textContent = item.projectName || 'Без названия';
      var where = KPForm.shortPlace(item.place);
      var spot = document.createElement('span');
      spot.className = 'saved__spot';
      spot.textContent = where;

      var meta = document.createElement('span');
      meta.className = 'saved__meta';
      var bits = [];
      var created = formatWhen(item.createdAt);
      if (created) bits.push('создано ' + created);
      if (item.createdAt) {
        var until = new Date(item.createdAt);
        if (!isNaN(until.getTime())) {
          until.setDate(until.getDate() + 30);
          bits.push('хранится до ' + formatDate(until));
        }
      }
      meta.textContent = bits.join(' · ');

      open.appendChild(head);
      open.appendChild(project);
      if (where) open.appendChild(spot);
      open.appendChild(meta);
      open.addEventListener('click', function () { openItem(item.id, open); });

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn saved__del';
      del.textContent = 'Удалить';
      del.addEventListener('click', function () { removeItem(item.id); });

      var body = document.createElement('div');
      body.className = 'saved__body';
      body.appendChild(open);
      body.appendChild(del);
      article.appendChild(body);
      list.appendChild(article);
    });
  }

  function load() {
    return api('api/history.php').then(function (data) {
      showError('');
      render(data.items || []);
    }).catch(function (err) {
      if (err && err.message === 'Сессия истекла') return;
      showError(err.message || 'Не удалось загрузить историю.');
    });
  }

  function openModal() {
    $('history-modal').hidden = false;
    document.body.classList.add('modal-open');
    load();
  }

  function closeModal() {
    $('history-modal').hidden = true;
    if ($('fav-modal').hidden) document.body.classList.remove('modal-open');
  }

  function openItem(id, button) {
    button.disabled = true;
    api('api/history.php?id=' + encodeURIComponent(id)).then(function (data) {
      var item = data.item || {};
      if (window.KPSaved) KPSaved.detach();
      KPForm.apply(item);
      attach(item);
      closeModal();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return load();
    }).catch(function (err) {
      if (!err || err.message !== 'Сессия истекла') {
        showError(err && err.message ? err.message : 'Не удалось открыть КП.');
      }
    }).then(function () {
      if (button.isConnected) button.disabled = false;
    });
  }

  function removeItem(id) {
    if (!confirm('Удалить это КП из истории?')) return;
    api('api/history.php?action=delete&id=' + encodeURIComponent(id), { method: 'POST' }).then(function () {
      if (current && current.id === id) {
        detach();
        if (window.KPSaved) KPSaved.refresh();
      }
      return load();
    }).catch(function (err) {
      if (err && err.message === 'Сессия истекла') return;
      showError(err.message || 'Не удалось удалить КП.');
    });
  }

  function noteCreated() {
    var id = current ? current.id : '';
    var source = current ? current.sourceUrl : '';
    return KPForm.capture().then(function (snapshot) {
      var url = 'api/history.php';
      if (id) url += '?id=' + encodeURIComponent(id);
      return api(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          comment: '',
          sourceUrl: source,
          form: snapshot.form,
          images: snapshot.images,
        }),
      });
    }).then(function (data) {
      var item = data.item || {};
      if (!(window.KPSaved && KPSaved.isOpen())) attach(item);
      return item;
    });
  }

  function consume() {
    if (!current) return Promise.resolve();
    var id = current.id;
    return api('api/history.php?action=delete&id=' + encodeURIComponent(id), { method: 'POST' }).then(function () {
      if (current && current.id === id) detach();
    });
  }

  var started = false;

  function init() {
    if (started) return;
    started = true;
    $('open-history').addEventListener('click', openModal);
    $('history-close').addEventListener('click', closeModal);
    $('history-modal').addEventListener('click', function (event) {
      if (event.target === $('history-modal')) closeModal();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !$('history-modal').hidden) closeModal();
    });
  }

  window.KPHistory = {
    isOpen: function () { return !!current; },
    current: snapshot,
    detach: detach,
    noteCreated: noteCreated,
    consume: consume,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
