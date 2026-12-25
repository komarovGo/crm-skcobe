(function () {
  var active = null;
  var archiveView = false;
  var lastItems = [];

  function $(id) { return document.getElementById(id); }

  function pad(n) { return String(n).padStart(2, '0'); }

  function formatKpDate(iso) {
    var match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
    return match ? match[3] + '.' + match[2] + '.' + match[1] : '';
  }

  function formatSaved(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '';
    return pad(date.getDate()) + '.' + pad(date.getMonth() + 1) + '.' + date.getFullYear() +
      ', ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  function safeHttp(url) {
    try {
      var parsed = new URL(url);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed;
    } catch (e) {}
    return null;
  }

  function showListError(text) {
    var el = $('saved-error');
    el.hidden = !text;
    el.textContent = text || '';
  }

  function remember(item, comment, sourceUrl) {
    if (!item || !item.id) {
      active = null;
      renderBrief(null);
    } else {
      active = {
        id: item.id,
        comment: comment != null ? comment : (item.comment || ''),
        sourceUrl: sourceUrl != null ? sourceUrl : (item.sourceUrl || ''),
        client: item.client || '',
        projectName: item.projectName || '',
        place: item.place || (item.form && item.form.place) || '',
      };
    }
    syncChrome();
  }

  function formatMoney(value) {
    if (value == null || value === '') return '';
    var n = Math.round(Number(value));
    if (!isFinite(n)) return '';
    var sign = n < 0 ? '−' : '';
    var body = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
    return sign + body + '\u00a0₽';
  }

  function syncSaveButton() {
    var note = $('fav-current');
    var historyItem = window.KPHistory && KPHistory.isOpen() ? KPHistory.current() : null;
    if (!active) {
      $('save-fav').textContent = 'В сохранённые';
      if (historyItem) {
        var fromHistory = historyItem.client || 'Без имени';
        note.hidden = false;
        note.textContent = 'Открыто из истории: ' + fromHistory + '. «В сохранённые» перенесёт КП в список слева.';
      } else {
        note.hidden = true;
        note.textContent = '';
      }
      return;
    }
    $('save-fav').textContent = 'Сохранить';
    var who = active.client || 'Без имени';
    if (active.projectName) who += ' — ' + active.projectName;
    note.hidden = false;
    note.textContent = 'Открыто: ' + who + '. Сохранение запишет правки в эту карточку.';
  }

  function syncChrome() {
    syncSaveButton();
    var historyOpen = window.KPHistory && KPHistory.isOpen();
    $('new-kp').hidden = !active && !historyOpen;
    if (active) {
      KPForm.heading({
        client: active.client,
        place: active.place,
        sourceUrl: active.sourceUrl,
        kind: 'favorite',
      });
    } else if (!historyOpen) {
      KPForm.heading(null);
    }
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

  var colorPop = null;
  var cardMenu = null;
  var copying = false;

  function closeColorPop() {
    if (!colorPop) return;
    colorPop.remove();
    colorPop = null;
  }

  function closeCardMenu() {
    if (!cardMenu) return;
    var owner = document.querySelector('.saved__menu[aria-expanded="true"]');
    if (owner) owner.setAttribute('aria-expanded', 'false');
    cardMenu.remove();
    cardMenu = null;
  }

  function menuButton(item, label) {
    var more = document.createElement('button');
    more.type = 'button';
    more.className = 'saved__menu';
    more.title = 'Действия';
    more.setAttribute('aria-label', label);
    more.setAttribute('aria-haspopup', 'menu');
    more.setAttribute('aria-expanded', 'false');
    more.innerHTML = '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><circle cx="8" cy="3.2" r="1.35" fill="currentColor"/><circle cx="8" cy="8" r="1.35" fill="currentColor"/><circle cx="8" cy="12.8" r="1.35" fill="currentColor"/></svg>';
    more.addEventListener('click', function (event) {
      event.stopPropagation();
      if (cardMenu && cardMenu.dataset.for === item.id) closeCardMenu();
      else openCardMenu(item, more);
    });
    return more;
  }

  function itemArchived(item, anchor) {
    var brief = anchor && anchor.closest ? anchor.closest('#opened-brief') : null;
    if (brief && brief.dataset.archived) return brief.dataset.archived === '1';
    var card = anchor && anchor.closest ? anchor.closest('.saved__item') : null;
    if (card && card.dataset.archived) return card.dataset.archived === '1';
    return !!(item && item.archived);
  }

  function openCardMenu(item, anchor) {
    closeColorPop();
    closeCardMenu();
    var archived = itemArchived(item, anchor);
    var pop = document.createElement('div');
    pop.className = 'card-menu';
    pop.dataset.for = item.id;
    pop.setAttribute('role', 'menu');
    var copy = document.createElement('button');
    copy.type = 'button';
    copy.setAttribute('role', 'menuitem');
    copy.textContent = 'Копировать КП';
    copy.addEventListener('click', function (event) {
      event.stopPropagation();
      copyFavorite(item.id);
    });
    var archive = document.createElement('button');
    archive.type = 'button';
    archive.setAttribute('role', 'menuitem');
    archive.textContent = archived ? 'Вернуть из архива' : 'В архив';
    archive.addEventListener('click', function (event) {
      event.stopPropagation();
      setArchived(item, !archived);
    });
    pop.appendChild(copy);
    pop.appendChild(archive);
    document.body.appendChild(pop);
    var rect = anchor.getBoundingClientRect();
    var width = pop.offsetWidth;
    var height = pop.offsetHeight;
    var left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
    var top = rect.bottom + 6;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    anchor.setAttribute('aria-expanded', 'true');
    cardMenu = pop;
  }

  function openColorPop(item, anchor) {
    closeCardMenu();
    closeColorPop();
    var tones = [
      { id: 'red', label: 'Красный' },
      { id: 'yellow', label: 'Жёлтый' },
      { id: 'orange', label: 'Оранжевый' },
      { id: '', label: 'Без цвета' },
    ];
    var pop = document.createElement('div');
    pop.className = 'color-pop';
    pop.dataset.for = item.id;
    tones.forEach(function (tone) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'swatch' + (tone.id ? ' swatch-' + tone.id : ' swatch-none');
      if ((item.color || '') === tone.id) button.classList.add('is-on');
      button.title = tone.label;
      button.setAttribute('aria-label', tone.label);
      button.addEventListener('click', function (event) {
        event.stopPropagation();
        closeColorPop();
        if ((item.color || '') !== tone.id) paintFavorite(item, tone.id);
      });
      pop.appendChild(button);
    });
    document.body.appendChild(pop);
    var rect = anchor.getBoundingClientRect();
    var width = pop.offsetWidth;
    var height = pop.offsetHeight;
    var left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
    var top = rect.bottom + 6;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    colorPop = pop;
  }

  function node(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }

  function contourLabel(value) {
    if (value === 'cold') return 'Холодный контур';
    if (value === 'turnkey') return 'Под ключ';
    if (value === 'warm') return 'Тёплый контур';
    return '';
  }

  function fieldText(id) {
    var el = $(id);
    return el ? el.value.trim() : '';
  }

  function moneyLabel(raw) {
    var text = String(raw || '').trim();
    if (!text) return '';
    return /₽/.test(text) ? text : text + ' ₽';
  }

  function specLine() {
    var contour = document.querySelector('input[name="contour"]:checked');
    var bits = [];
    var kind = contourLabel(contour ? contour.value : '');
    if (kind) bits.push(kind);
    var area = fieldText('area');
    var floors = fieldText('floors');
    var length = fieldText('length');
    var width = fieldText('width');
    var price = moneyLabel(fieldText('project-price'));
    var note = fieldText('price-note');
    if (area) bits.push(area + ' м²');
    if (floors) bits.push(floors + ' эт.');
    if (length || width) bits.push((length || '—') + ' × ' + (width || '—') + ' м');
    if (price) bits.push(price);
    if (note) bits.push(note);
    return bits.join(' · ');
  }

  function appendFact(list, label, value, missing) {
    var wrap = node('div');
    wrap.appendChild(node('dt', '', label));
    var empty = !value;
    wrap.appendChild(node('dd', empty ? 'is-empty' : '', empty ? (missing || 'не указано') : value));
    list.appendChild(wrap);
  }

  function appendLabeled(list, label, value, missing) {
    var row = node('p', 'brief__link');
    row.appendChild(node('span', '', label));
    var empty = !value;
    row.appendChild(node('b', empty ? 'is-empty' : '', empty ? missing : value));
    list.appendChild(row);
  }

  function appendLink(list, label, raw) {
    var parsed = safeHttp(String(raw || '').trim());
    var row = node(parsed ? 'a' : 'p', 'brief__link');
    if (parsed) {
      row.href = parsed.href;
      row.target = '_blank';
      row.rel = 'noopener noreferrer';
    }
    row.appendChild(node('span', '', label));
    row.appendChild(node('b', parsed ? '' : 'is-empty', parsed ? parsed.href : 'не указана'));
    list.appendChild(row);
  }

  function renderBrief(item) {
    var box = $('opened-brief');
    if (!box) return;
    box.classList.remove('tone-red', 'tone-yellow', 'tone-orange');
    if (!item) {
      box.hidden = true;
      box.innerHTML = '';
      box.dataset.archived = '';
      return;
    }
    if (item.color) box.classList.add('tone-' + item.color);
    box.dataset.archived = item.archived ? '1' : '0';
    var client = fieldText('client') || item.client || 'Без имени';
    var project = fieldText('project-name') || item.projectName || '';
    var place = fieldText('place') || item.place || '';
    var sumText = $('summary-total') ? $('summary-total').textContent.trim() : '';
    if (!sumText || sumText === '—') sumText = formatMoney(item.total);
    var changed = item.updatedAt && item.updatedAt !== item.createdAt;
    var saved = formatSaved(changed ? item.updatedAt : (item.updatedAt || item.createdAt));
    var phone = fieldText('client-phone') || (item.form && item.form.phone) || '';
    var projectUrl = fieldText('project-url') || (item.form && item.form.projectUrl) || '';
    var specs = specLine();

    box.innerHTML = '';
    var head = node('div', 'brief__head');
    var titles = node('div');
    titles.appendChild(node('p', 'brief__kicker', item.archived ? 'Из архива' : 'Из сохранённых'));
    titles.appendChild(node('h2', '', client));
    if (project) titles.appendChild(node('p', 'brief__project', project));
    head.appendChild(titles);
    var side = node('div', 'brief__side');
    if (item.id) side.appendChild(menuButton(item, 'Действия: ' + client));
    if (sumText) side.appendChild(node('p', 'brief__sum', sumText));
    if (side.childElementCount) head.appendChild(side);
    box.appendChild(head);

    var facts = node('dl', 'brief__facts');
    appendFact(facts, 'Менеджер', fieldText('manager') || item.manager || '');
    appendFact(facts, 'Телефон', phone, 'не указан');
    appendFact(facts, 'Дата КП', formatKpDate(fieldText('date') || item.date));
    appendFact(facts, changed ? 'Изменено' : 'Сохранено', saved);
    box.appendChild(facts);

    var where = node('div', 'brief__place');
    appendLabeled(where, 'Адрес', place, 'не указан');
    box.appendChild(where);

    var links = node('div', 'brief__links');
    appendLink(links, 'Источник', item.sourceUrl);
    appendLink(links, 'Проект', projectUrl);
    box.appendChild(links);

    if (specs) box.appendChild(node('p', 'brief__specs', specs));

    var desc = node('div', 'brief__desc');
    desc.appendChild(node('span', '', 'Описание'));
    var comment = item.comment || '';
    desc.appendChild(node('p', comment ? '' : 'is-empty', comment || 'Описания нет'));
    box.appendChild(desc);
    box.hidden = false;
  }

  function renderList(items) {
    if (arguments.length) lastItems = items || [];
    var shown = lastItems.filter(function (item) {
      return archiveView ? !!item.archived : !item.archived;
    });
    var archivedCount = lastItems.filter(function (item) { return !!item.archived; }).length;
    var archiveBtn = $('open-archive');
    if (archiveBtn) {
      archiveBtn.textContent = 'Архив (' + archivedCount + ')';
      archiveBtn.classList.toggle('is-on', archiveView);
      archiveBtn.setAttribute('aria-pressed', archiveView ? 'true' : 'false');
    }
    var title = $('saved-title');
    if (title) title.textContent = archiveView ? 'Архив' : 'Сохранённые';
    var help = $('saved-help');
    if (help) {
      help.textContent = archiveView
        ? 'Проекты, убранные из общего списка. Нажмите «Архив» ещё раз, чтобы вернуться. Потяните карточку, чтобы поменять порядок.'
        : 'Имя, проект, сумма, город и откуда пришёл клиент. Нажмите карточку, чтобы открыть. Потяните, чтобы поменять порядок.';
    }
    var list = $('saved-list');
    closeColorPop();
    closeCardMenu();
    list.innerHTML = '';
    var empty = $('saved-empty');
    empty.hidden = shown.length > 0;
    empty.textContent = archiveView ? 'В архиве пока пусто.' : 'Пока ничего не сохранено.';
    shown.forEach(function (item) {
      var article = document.createElement('article');
      article.className = 'saved__item fav-card' + (active && item.id === active.id ? ' is-active' : '');
      if (item.color) article.classList.add('tone-' + item.color);
      article.dataset.id = item.id;
      article.dataset.archived = item.archived ? '1' : '0';

      var handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'saved__handle';
      handle.tabIndex = -1;
      handle.setAttribute('aria-label', 'Переместить');
      handle.textContent = '⋮⋮';

      var body = document.createElement('div');
      body.className = 'fav-card__body';

      var top = document.createElement('div');
      top.className = 'fav-card__top';

      var tools = document.createElement('div');
      tools.className = 'fav-card__tools';

      var who = item.client || 'Без имени';
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'saved__del';
      del.title = 'Удалить из сохранённых';
      del.setAttribute('aria-label', 'Удалить: ' + who);
      del.innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4L4 12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
      del.addEventListener('click', function (event) {
        event.stopPropagation();
        removeFavorite(item.id);
      });

      var more = menuButton(item, 'Действия: ' + who);

      var paint = document.createElement('button');
      paint.type = 'button';
      paint.className = 'saved__paint' + (item.color ? ' swatch-' + item.color : '');
      paint.setAttribute('aria-label', 'Цвет карточки');
      paint.title = 'Цвет';
      paint.addEventListener('click', function (event) {
        event.stopPropagation();
        if (colorPop && colorPop.dataset.for === item.id) closeColorPop();
        else openColorPop(item, paint);
      });

      tools.appendChild(del);
      tools.appendChild(more);
      tools.appendChild(paint);
      top.appendChild(tools);

      var money = formatMoney(item.total);
      if (money) {
        var price = document.createElement('b');
        price.className = 'fav-price';
        price.textContent = money;
        top.appendChild(price);
      }

      var open = document.createElement('button');
      open.type = 'button';
      open.className = 'saved__open';
      if (active && item.id === active.id) open.setAttribute('aria-current', 'true');
      open.setAttribute('aria-label', 'Открыть: ' + who);
      var titleEl = document.createElement('strong');
      titleEl.className = 'fav-name';
      titleEl.textContent = who;
      titleEl.title = who;
      var projectName = item.projectName || 'Без названия';
      var project = document.createElement('span');
      project.className = 'fav-project';
      project.textContent = projectName;
      project.title = projectName;
      open.appendChild(titleEl);
      open.appendChild(project);
      var comment = String(item.comment || '').replace(/\s+/g, ' ').trim();
      if (comment) {
        var note = document.createElement('span');
        note.className = 'fav-note';
        note.textContent = comment;
        note.title = comment;
        open.appendChild(note);
      }

      var foot = document.createElement('div');
      foot.className = 'fav-card__foot';
      var city = KPForm.shortPlace(item.place);
      if (city) {
        var spot = document.createElement('span');
        spot.className = 'fav-city';
        spot.textContent = city;
        spot.title = item.place || city;
        foot.appendChild(spot);
      }
      var when = formatKpDate(item.date);
      if (when) {
        var date = document.createElement('span');
        date.className = 'fav-date';
        date.textContent = when;
        foot.appendChild(date);
      }
      var link = safeHttp(item.sourceUrl);
      if (link) {
        var anchor = document.createElement('a');
        anchor.className = 'fav-source';
        anchor.href = link.href;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.textContent = link.host.replace(/^www\./, '');
        anchor.title = link.href;
        foot.appendChild(anchor);
      }

      body.appendChild(top);
      body.appendChild(open);
      if (foot.childElementCount) body.appendChild(foot);
      article.appendChild(handle);
      article.appendChild(body);
      bindDrag(article);
      list.appendChild(article);
    });
  }

  function bindDrag(article) {
    article.addEventListener('dragstart', function (event) { event.preventDefault(); });
    article.addEventListener('pointerdown', function (event) {
      if (event.button !== 0) return;
      if (event.target.closest('.saved__paint, .saved__del, .saved__menu, a, .color-pop, .card-menu')) return;
      event.preventDefault();
      var list = $('saved-list');
      var panel = article.closest('.saved');
      var startY = event.clientY;
      var originTop = 0;
      var dragging = false;
      var placeholder = null;
      var pointerId = event.pointerId;

      function lift() {
        var rect = article.getBoundingClientRect();
        placeholder = document.createElement('div');
        placeholder.className = 'saved__placeholder';
        placeholder.style.height = article.offsetHeight + 'px';
        list.insertBefore(placeholder, article);
        originTop = rect.top;
        article.classList.add('is-dragging');
        article.style.position = 'fixed';
        article.style.zIndex = '30';
        article.style.left = rect.left + 'px';
        article.style.top = rect.top + 'px';
        article.style.width = rect.width + 'px';
        article.style.margin = '0';
        article.style.pointerEvents = 'none';
        closeColorPop();
        closeCardMenu();
      }

      function place(x, y) {
        var hit = document.elementFromPoint(x, y);
        var target = hit && hit.closest ? hit.closest('.saved__item') : null;
        if (!target || target === article || !list.contains(target)) return;
        var rect = target.getBoundingClientRect();
        var next = y < rect.top + rect.height / 2 ? target : target.nextSibling;
        if (next !== placeholder) list.insertBefore(placeholder, next);
      }

      function move(e) {
        if (e.pointerId !== pointerId) return;
        if (!dragging) {
          if (Math.abs(e.clientY - startY) < 6) return;
          dragging = true;
          article.dataset.dragged = '1';
          lift();
        }
        e.preventDefault();
        article.style.top = (originTop + e.clientY - startY) + 'px';
        if (panel) {
          var box = panel.getBoundingClientRect();
          if (e.clientY < box.top + 36) panel.scrollTop -= 16;
          else if (e.clientY > box.bottom - 36) panel.scrollTop += 16;
        }
        place(e.clientX, e.clientY);
      }

      function up(e) {
        if (e.pointerId !== pointerId) return;
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        if (!dragging) {
          if (event.target.closest('.saved__paint, .saved__del, .saved__menu, a, .color-pop, .card-menu')) return;
          var opener = article.querySelector('.saved__open');
          if (opener) openFavorite(article.dataset.id, opener);
          return;
        }
        list.insertBefore(article, placeholder);
        placeholder.remove();
        article.classList.remove('is-dragging');
        article.style.position = '';
        article.style.zIndex = '';
        article.style.left = '';
        article.style.top = '';
        article.style.width = '';
        article.style.margin = '';
        article.style.pointerEvents = '';
        saveOrder();
        setTimeout(function () { article.dataset.dragged = ''; }, 0);
      }

      document.addEventListener('pointermove', move, { passive: false });
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
    });
  }

  function saveOrder() {
    var ids = Array.prototype.map.call($('saved-list').querySelectorAll('.saved__item'), function (card) {
      return card.dataset.id;
    });
    api('api/favorites.php?action=reorder', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: ids }),
    }).catch(function (err) {
      if (err && err.message === 'Сессия истекла') return;
      showListError(err && err.message ? err.message : 'Не удалось сохранить порядок.');
      loadList();
    });
  }

  function paintFavorite(item, tone) {
    var next = item.color === tone ? '' : tone;
    api('api/favorites.php?action=color&id=' + encodeURIComponent(item.id), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ color: next }),
    }).then(function () {
      return loadList();
    }).catch(function (err) {
      if (err && err.message === 'Сессия истекла') return;
      showListError(err && err.message ? err.message : 'Не удалось отметить цвет.');
    });
  }

  function loadList() {
    return api('api/favorites.php').then(function (data) {
      showListError('');
      renderList(data.items || []);
    }).catch(function (err) {
      if (err && err.message === 'Сессия истекла') return;
      showListError(err.message || 'Не удалось загрузить сохранённые.');
    });
  }

  function openFavorite(id, button) {
    button.disabled = true;
    api('api/favorites.php?id=' + encodeURIComponent(id)).then(function (data) {
      var item = data.item || {};
      if (window.KPHistory) KPHistory.detach();
      KPForm.apply(item);
      remember(item);
      renderBrief(item);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return loadList();
    }).catch(function (err) {
      if (!err || err.message !== 'Сессия истекла') {
        showListError(err && err.message ? err.message : 'Не удалось открыть КП.');
      }
    }).then(function () {
      if (button.isConnected) button.disabled = false;
    });
  }

  function copyFavorite(id) {
    if (copying) return;
    copying = true;
    closeCardMenu();
    api('api/favorites.php?action=copy&id=' + encodeURIComponent(id), { method: 'POST' }).then(function () {
      showListError('');
      archiveView = false;
      return loadList();
    }).then(function () {
      var panel = document.querySelector('.saved');
      if (panel) panel.scrollTop = 0;
    }).catch(function (err) {
      if (err && err.message === 'Сессия истекла') return;
      showListError(err && err.message ? err.message : 'Не удалось скопировать КП.');
    }).then(function () {
      copying = false;
    });
  }

  function removeFavorite(id) {
    if (!confirm('Удалить это КП из сохранённых?')) return;
    api('api/favorites.php?action=delete&id=' + encodeURIComponent(id), { method: 'POST' }).then(function () {
      if (active && active.id === id) remember(null);
      return loadList();
    }).catch(function (err) {
      if (err && err.message === 'Сессия истекла') return;
      showListError(err.message || 'Не удалось удалить КП.');
    });
  }

  function markArchived(id, archived) {
    var flag = archived ? '1' : '0';
    document.querySelectorAll('[data-id="' + id + '"]').forEach(function (el) {
      el.dataset.archived = flag;
    });
    var brief = $('opened-brief');
    if (!brief || !active || active.id !== id) return;
    brief.dataset.archived = flag;
    var kicker = brief.querySelector('.brief__kicker');
    if (kicker) kicker.textContent = archived ? 'Из архива' : 'Из сохранённых';
  }

  function setArchived(item, archived) {
    closeCardMenu();
    api('api/favorites.php?action=archive&id=' + encodeURIComponent(item.id), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived: !!archived }),
    }).then(function () {
      item.archived = !!archived;
      markArchived(item.id, !!archived);
      showListError('');
      return loadList();
    }).catch(function (err) {
      if (err && err.message === 'Сессия истекла') return;
      showListError(err && err.message ? err.message : 'Не удалось перенести КП.');
    });
  }

  function toggleArchive() {
    archiveView = !archiveView;
    renderList();
    var panel = document.querySelector('.saved');
    if (panel) panel.scrollTop = 0;
  }

  function openModal() {
    var editing = !!active;
    showModalError('');
    $('fav-title').textContent = editing ? 'Сохранить изменения' : 'Добавить в сохранённые';
    $('fav-help').textContent = editing
      ? 'Правки, картинки, комментарий и ссылка запишутся в эту же карточку.'
      : 'Сохранится текущая форма: поля и картинки. Комментарий и ссылки откроются над блоком «Клиент».';
    $('fav-submit').textContent = editing ? 'Сохранить сюда' : 'Сохранить';
    $('fav-copy').hidden = !editing;
    $('fav-comment').value = editing ? (active.comment || '') : '';
    $('fav-source').value = editing ? (active.sourceUrl || '') : '';
    $('fav-modal').hidden = false;
    document.body.classList.add('modal-open');
    $('fav-comment').focus();
  }

  function closeModal() {
    $('fav-modal').hidden = true;
    document.body.classList.remove('modal-open');
  }

  function showModalError(text) {
    var el = $('fav-error');
    el.hidden = !text;
    el.textContent = text || '';
  }

  function saveFavorite(event, asNew) {
    if (event) event.preventDefault();
    var source = $('fav-source').value.trim();
    if (source && !safeHttp(source)) {
      showModalError('Ссылка на источник должна начинаться с http:// или https://.');
      $('fav-source').focus();
      return;
    }
    var phoneField = document.getElementById('client-phone');
    var phoneMsg = KPForm.phoneProblem(phoneField ? phoneField.value : '');
    if (phoneMsg) {
      showModalError(phoneMsg);
      return;
    }
    var editing = !asNew && !!active;
    var submit = $('fav-submit');
    var copy = $('fav-copy');
    submit.disabled = true;
    copy.disabled = true;
    (asNew ? copy : submit).textContent = 'Сохраняем…';
    showModalError('');
    var comment = $('fav-comment').value.trim();
    KPForm.capture().then(function (snapshot) {
      var url = 'api/favorites.php';
      if (editing) url += '?id=' + encodeURIComponent(active.id);
      return api(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          comment: comment,
          sourceUrl: source,
          form: snapshot.form,
          images: snapshot.images,
        }),
      });
    }).then(function (data) {
      var moved = window.KPHistory && KPHistory.isOpen()
        ? KPHistory.consume().catch(function () {
          showListError('КП сохранено. Копия в истории осталась — её можно удалить там.');
        })
        : Promise.resolve();
      return moved.then(function () {
        remember(data.item, comment, source);
        renderBrief(data.item);
        closeModal();
        if (!data.item || !data.item.archived) archiveView = false;
        return loadList();
      });
    }).catch(function (err) {
      if (!err || err.message !== 'Сессия истекла') {
        showModalError(err && err.message ? err.message : 'Не удалось сохранить КП.');
      }
    }).then(function () {
      submit.disabled = false;
      copy.disabled = false;
      submit.textContent = active ? 'Сохранить сюда' : 'Сохранить';
      copy.textContent = 'Как новое';
    });
  }

  function startBlank() {
    if (!confirm('Открыть пустую форму для нового КП? Несохранённые правки на экране пропадут.')) return;
    if (window.KPHistory) KPHistory.detach();
    remember(null);
    KPForm.reset();
    loadList();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  var started = false;

  function init() {
    if (started) return;
    started = true;
    $('save-fav').addEventListener('click', openModal);
    $('open-archive').addEventListener('click', toggleArchive);
    $('new-kp').addEventListener('click', startBlank);
    $('fav-cancel').addEventListener('click', closeModal);
    $('fav-copy').addEventListener('click', function () { saveFavorite(null, true); });
    $('fav-form').addEventListener('submit', function (event) { saveFavorite(event, false); });
    $('fav-modal').addEventListener('click', function (event) {
      if (event.target === $('fav-modal')) closeModal();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      if (colorPop) closeColorPop();
      else if (cardMenu) closeCardMenu();
      else if (!$('fav-modal').hidden) closeModal();
    });
    document.addEventListener('click', function (event) {
      if (colorPop) {
        if (colorPop.contains(event.target)) return;
        if (event.target.closest && event.target.closest('.saved__paint')) return;
        closeColorPop();
      }
      if (!cardMenu) return;
      if (cardMenu.contains(event.target)) return;
      if (event.target.closest && event.target.closest('.saved__menu')) return;
      closeCardMenu();
    });
    window.addEventListener('scroll', function () {
      closeColorPop();
      closeCardMenu();
    }, true);
    loadList();
  }

  window.KPSaved = {
    isOpen: function () { return !!active; },
    detach: function () {
      var was = !!active;
      remember(null);
      if (was) loadList();
    },
    refresh: syncChrome,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
