(function () {
  var deliveryTouched = false;
  var logoData = null;
  var media = { hero: null, plans: [], photos: [] };

  function $(id) { return document.getElementById(id); }

  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function showError(text) {
    var el = $('form-error');
    el.hidden = !text;
    el.textContent = text || '';
  }

  function calcTariff(raw) {
    if (raw === '' || raw == null) return null;
    var km = Math.round(Number(String(raw).replace(',', '.').replace(/\s/g, '')));
    if (!isFinite(km) || km < 0) return null;
    var freeKm = KP_CONFIG.freeKm;
    var extra = Math.max(0, km - freeKm);
    return {
      km: km,
      extra: extra,
      price: extra * KP_CONFIG.pricePerKm,
      free: km <= freeKm,
    };
  }

  function renderBreakdown(tariff) {
    var box = $('delivery-box');
    if (!tariff) {
      box.innerHTML = 'Укажите адрес на карте или впишите километраж';
      return;
    }
    var money = KP.formatMoney(tariff.price);
    if (tariff.free) {
      box.innerHTML =
        '<strong>Бесплатно</strong>' +
        '<ul><li><span>Расстояние</span><b>' + tariff.km + ' км</b></li>' +
        '<li><span>Лимит</span><b>' + KP_CONFIG.freeKm + ' км</b></li></ul>' +
        '<p class="ok">Объект в зоне бесплатной доставки от Пестово.</p>';
      return;
    }
    box.innerHTML =
      '<strong>' + money + '</strong>' +
      '<ul><li><span>Расстояние</span><b>' + tariff.km + ' км</b></li>' +
      '<li><span>Оплачивается</span><b>' + tariff.km + ' − ' + KP_CONFIG.freeKm + ' = ' + tariff.extra + ' км</b></li>' +
      '<li><span>Ставка</span><b>' + KP_CONFIG.pricePerKm + ' ₽/км</b></li></ul>';
  }

  function applyTariff(force) {
    var tariff = calcTariff($('km').value.trim());
    renderBreakdown(tariff);
    if (!tariff) return;
    if (force || !deliveryTouched) {
      $('delivery-sum').value = String(tariff.price);
      if (force) deliveryTouched = false;
    }
  }

  function readInput(images) {
    var contour = document.querySelector('input[name="contour"]:checked');
    var deliveryRaw = $('delivery-sum').value.trim();
    var deliveryAmount = null;
    if (deliveryRaw !== '') {
      var parsed = Number(deliveryRaw.replace(/\s/g, '').replace(',', '.'));
      deliveryAmount = isFinite(parsed) ? Math.round(parsed) : null;
    }
    return {
      manager: $('manager').value,
      client: $('client').value.trim(),
      phone: $('client-phone').value.trim(),
      date: $('date').value,
      place: $('place').value.trim(),
      deliveryAmount: deliveryAmount,
      projectName: $('project-name').value,
      projectUrl: $('project-url').value,
      projectPrice: $('project-price').value,
      extraDiscount: $('extra-discount').value,
      priceNote: $('price-note').value,
      contour: contour ? contour.value : 'warm',
      area: $('area').value,
      floors: $('floors').value,
      length: $('length').value,
      width: $('width').value,
      turnkey: readRows($('turnkey-list')),
      extras: readRows($('extras-list')),
      cabin: {
        enabled: $('cabin-on').checked,
        price: $('cabin-price').value,
      },
      hero: images ? images.hero : null,
      plans: images ? images.plans : [],
      photos: images ? images.photos : [],
    };
  }

  function readRows(list) {
    return Array.prototype.map.call(list.querySelectorAll('.line'), function (row) {
      var included = row.querySelector('[data-field="included"]');
      var discount = row.querySelector('[data-field="discount"]');
      return {
        name: row.querySelector('[data-field="name"]').value,
        price: row.querySelector('[data-field="price"]').value,
        discount: discount ? discount.value : '',
        included: included ? included.checked : true,
      };
    });
  }

  function phoneProblem(value) {
    var text = String(value || '').trim();
    if (!text) return '';
    if (/[^\d\s+\-().]/.test(text)) return 'Телефон: уберите буквы или очистите поле.';
    var digits = text.replace(/\D/g, '');
    if (digits.length === 11 && digits.charAt(0) === '8') digits = '7' + digits.slice(1);
    else if (digits.length === 10) digits = '7' + digits;
    if (digits.length < 10 || digits.length > 15) return 'Телефон: укажите номер из 10–15 цифр или очистите поле.';
    return '';
  }

  function shortPlace(raw) {
    var text = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!text) return '';
    var parts = text.split(',').map(function (part) { return part.trim(); }).filter(Boolean);
    function skip(part) {
      if (/^(д\.|дом|стр\.|строение|корп\.|к\.|кв\.|кв|лит\.?)\s*\d/i.test(part)) return true;
      if (/^(ул\.|улица|пр-т|пр\.|проспект|пер\.|переулок|ш\.|шоссе|наб\.|набережная|б-р|бульвар|проезд|туп\.|тупик|ал\.|аллея)\b/i.test(part)) return true;
      if (/^(россия|рф)$/i.test(part)) return true;
      return /(область|край|республика|округ|район)$/i.test(part);
    }
    var rules = [
      [/^(деревня|дер\.)\s+(.+)$/i, 'д.', 5],
      [/^д\.\s+([^\d].+)$/i, 'д.', 5],
      [/^(село)\s+(.+)$/i, 'с.', 5],
      [/^с\.\s+(.+)$/i, 'с.', 5],
      [/^(хутор|х\.)\s+(.+)$/i, 'х.', 4],
      [/^(станица|ст-ца)\s+(.+)$/i, 'ст-ца', 4],
      [/^(пгт)\s+(.+)$/i, 'пгт', 4],
      [/^(рп)\s+(.+)$/i, 'рп', 4],
      [/^(посёлок|поселок|пос\.)\s+(.+)$/i, 'п.', 4],
      [/^п\.\s+([^\d].+)$/i, 'п.', 3],
      [/^(город)\s+(.+)$/i, 'г.', 2],
      [/^г\.\s+(.+)$/i, 'г.', 2],
    ];
    var best = null;
    parts.forEach(function (part) {
      if (skip(part)) return;
      rules.forEach(function (rule) {
        var match = part.match(rule[0]);
        if (!match) return;
        var name = String(match[2] || match[1] || '').trim();
        if (!name || /^\d/.test(name)) return;
        if (!best || rule[2] > best.rank) best = { rank: rule[2], label: rule[1] + ' ' + name };
      });
    });
    if (best) return best.label;
    for (var i = 0; i < parts.length; i++) {
      if (!skip(parts[i])) return parts[i];
    }
    return parts[0] || '';
  }

  function setHeading(info) {
    var title = $('doc-title');
    var note = $('doc-note');
    if (!title || !note) return;
    note.innerHTML = '';
    if (!info) {
      title.textContent = 'Коммерческое предложение';
      note.textContent = 'Форма для менеджера. PDF собирается в браузере и скачивается на компьютер.';
      return;
    }
    var who = info.client || 'Без имени';
    var place = shortPlace(info.place);
    title.textContent = place ? who + ' · ' + place : who;
    var link = null;
    if (info.sourceUrl) {
      try {
        var parsed = new URL(info.sourceUrl);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') link = parsed;
      } catch (e) {}
    }
    if (link) {
      note.appendChild(document.createTextNode('Откуда: '));
      var anchor = document.createElement('a');
      anchor.href = link.href;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.textContent = link.host.replace(/^www\./, '');
      note.appendChild(anchor);
    } else if (info.kind === 'history') {
      note.textContent = 'Из истории. В сохранённые ещё не добавлено.';
    } else {
      note.textContent = 'Открыто из сохранённых.';
    }
  }

  function refreshSummary() {
    var input = readInput(null);
    var quote = KP.computeQuote(input);
    var placeEl = $('summary-place');
    var where = shortPlace($('place').value);
    placeEl.hidden = !where;
    placeEl.textContent = where ? ('Строительство: ' + where) : '';
    var dl = $('summary-lines');
    dl.innerHTML = '';
    var discount = KP.extraDiscount(quote, input.extraDiscount);
    var lines = quote.lines.slice();
    if (discount) {
      lines.splice(1, 0, {
        label: discount.label,
        display: discount.display,
        discount: true,
      });
    }
    lines.forEach(function (line) {
      var dt = document.createElement('dt');
      dt.textContent = line.label;
      var dd = document.createElement('dd');
      if (line.discount) dd.className = 'is-discount';
      dd.textContent = line.display;
      dl.appendChild(dt);
      dl.appendChild(dd);
    });
    $('summary-total').textContent = discount ? discount.totalDisplay : quote.totalDisplay;
  }

  function syncRowResult(row) {
    var out = row.querySelector('.line__result');
    if (!out) return;
    var price = row.querySelector('[data-field="price"]');
    var discount = row.querySelector('[data-field="discount"]');
    var parsed = KP.parseAmount(price ? price.value : '');
    var cut = KP.lineDiscount(parsed.amount, discount ? discount.value : '');
    out.textContent = cut ? cut.display : '';
  }

  function bindLineDrag(row) {
    var handle = row.querySelector('.line__handle');
    if (!handle) return;
    handle.addEventListener('pointerdown', function (event) {
      if (event.button !== 0) return;
      event.preventDefault();
      var list = row.parentNode;
      var startY = event.clientY;
      var originTop = 0;
      var dragging = false;
      var placeholder = null;
      var pointerId = event.pointerId;

      function lift() {
        var rect = row.getBoundingClientRect();
        placeholder = document.createElement('div');
        placeholder.className = 'line__placeholder';
        placeholder.style.height = row.offsetHeight + 'px';
        list.insertBefore(placeholder, row);
        originTop = rect.top;
        row.classList.add('is-dragging');
        row.style.position = 'fixed';
        row.style.zIndex = '20';
        row.style.left = rect.left + 'px';
        row.style.top = rect.top + 'px';
        row.style.width = rect.width + 'px';
        row.style.margin = '0';
        row.style.pointerEvents = 'none';
      }

      function place(y) {
        var rows = list.querySelectorAll('.line:not(.is-dragging)');
        var next = null;
        for (var i = 0; i < rows.length; i++) {
          var rect = rows[i].getBoundingClientRect();
          if (y < rect.top + rect.height / 2) {
            next = rows[i];
            break;
          }
        }
        if (next) list.insertBefore(placeholder, next);
        else list.appendChild(placeholder);
      }

      function move(e) {
        if (e.pointerId !== pointerId) return;
        if (!dragging) {
          if (Math.abs(e.clientY - startY) < 4) return;
          dragging = true;
          lift();
        }
        e.preventDefault();
        row.style.top = (originTop + e.clientY - startY) + 'px';
        place(e.clientY);
      }

      function up(e) {
        if (e.pointerId !== pointerId) return;
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        if (!dragging) return;
        list.insertBefore(row, placeholder);
        placeholder.remove();
        row.classList.remove('is-dragging');
        row.style.position = '';
        row.style.zIndex = '';
        row.style.left = '';
        row.style.top = '';
        row.style.width = '';
        row.style.margin = '';
        row.style.pointerEvents = '';
        refreshSummary();
      }

      document.addEventListener('pointermove', move, { passive: false });
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
    });
  }

  function addRow(list, item, options) {
    options = options || {};
    var withCheck = !!options.check;
    var withDiscount = !!options.discount;
    var withDrag = !!options.drag;
    var row = document.createElement('div');
    row.className = 'line' + (withDrag ? ' line--extra' : '');
    var main = row;
    if (withDrag) {
      var handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'line__handle';
      handle.tabIndex = -1;
      handle.setAttribute('aria-label', 'Переместить');
      handle.title = 'Перетащить';
      handle.textContent = '⋮⋮';
      row.appendChild(handle);
      main = document.createElement('div');
      main.className = 'line__main';
      row.appendChild(main);
    }
    var name = document.createElement('input');
    name.dataset.field = 'name';
    name.placeholder = 'Название';
    name.value = item && item.name ? item.name : '';
    var price = document.createElement('input');
    price.dataset.field = 'price';
    price.placeholder = (item && item.pricePlaceholder) || 'Стоимость или Подарок';
    price.value = item && item.price ? item.price : '';
    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn';
    del.textContent = 'Удалить';
    del.addEventListener('click', function () {
      row.remove();
      refreshSummary();
    });
    name.addEventListener('input', refreshSummary);
    price.addEventListener('input', function () {
      syncRowResult(row);
      refreshSummary();
    });

    var priceRow = null;
    if (withDrag) {
      main.appendChild(name);
      priceRow = document.createElement('div');
      priceRow.className = 'line__price';
      main.appendChild(priceRow);
    }

    if (withCheck) {
      var label = document.createElement('label');
      label.className = 'checkline';
      var box = document.createElement('input');
      box.type = 'checkbox';
      box.dataset.field = 'included';
      box.checked = !!(item && item.included);
      var caption = document.createElement('span');
      caption.textContent = 'В итог';
      label.appendChild(box);
      label.appendChild(caption);
      (priceRow || row).appendChild(label);
      box.addEventListener('change', refreshSummary);
    }

    (priceRow || row).appendChild(price);

    if (withDiscount) {
      var discountWrap = document.createElement('span');
      discountWrap.className = 'line__discount';
      var discount = document.createElement('input');
      discount.dataset.field = 'discount';
      discount.inputMode = 'decimal';
      discount.placeholder = '5';
      discount.title = 'Скидка, %';
      discount.setAttribute('aria-label', 'Скидка, %');
      discount.value = item && item.discount ? item.discount : '';
      var mark = document.createElement('span');
      mark.textContent = '%';
      discountWrap.appendChild(discount);
      discountWrap.appendChild(mark);
      var result = document.createElement('output');
      result.className = 'line__result';
      discount.addEventListener('input', function () {
        syncRowResult(row);
        refreshSummary();
      });
      (priceRow || row).appendChild(discountWrap);
      (priceRow || row).appendChild(result);
    }

    (priceRow || row).appendChild(del);
    if (!withDrag) row.insertBefore(name, price);
    list.appendChild(row);
    if (withDrag) bindLineDrag(row);
    syncRowResult(row);
  }

  function thumb(url, onRemove) {
    var fig = document.createElement('figure');
    var img = document.createElement('img');
    img.src = url;
    img.alt = '';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = 'Убрать';
    btn.addEventListener('click', onRemove);
    fig.appendChild(img);
    fig.appendChild(btn);
    return fig;
  }

  function renderMedia() {
    var heroBox = $('hero-preview');
    heroBox.innerHTML = '';
    if (media.hero) {
      heroBox.appendChild(thumb(media.hero.url, function () {
        URL.revokeObjectURL(media.hero.url);
        media.hero = null;
        renderMedia();
      }));
    }
    renderList($('plans-preview'), media.plans);
    renderList($('photos-preview'), media.photos);
  }

  function renderList(box, items) {
    box.innerHTML = '';
    items.forEach(function (item, index) {
      box.appendChild(thumb(item.url, function () {
        URL.revokeObjectURL(item.url);
        items.splice(index, 1);
        renderMedia();
      }));
    });
  }

  function takeFiles(fileList, bucket, limit) {
    Array.prototype.forEach.call(fileList, function (file) {
      if (!file.type || file.type.indexOf('image/') !== 0) return;
      if (bucket.length >= limit) return;
      bucket.push({ file: file, url: URL.createObjectURL(file) });
    });
    renderMedia();
  }

  function fileToDataUrl(file, maxW) {
    return createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bitmap) {
      return bitmapToJpeg(bitmap, maxW);
    }).catch(function () {
      return new Promise(function (resolve, reject) {
        var img = new Image();
        var url = URL.createObjectURL(file);
        img.onload = function () {
          var scale = Math.min(1, maxW / img.naturalWidth);
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL('image/jpeg', 0.84));
        };
        img.onerror = function () {
          URL.revokeObjectURL(url);
          reject(new Error('Не удалось прочитать изображение'));
        };
        img.src = url;
      });
    });
  }

  function readyImage(item, maxW) {
    if (!item) return Promise.resolve(null);
    if (item.dataUrl) return Promise.resolve(item.dataUrl);
    if (!item.file) return Promise.resolve(null);
    return fileToDataUrl(item.file, maxW);
  }

  function bitmapToJpeg(bitmap, maxW) {
    var scale = Math.min(1, maxW / bitmap.width);
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (bitmap.close) bitmap.close();
    return canvas.toDataURL('image/jpeg', 0.84);
  }

  function loadLogo() {
    if (logoData) return Promise.resolve(logoData);
    return fetch('assets/img/logo.png').then(function (res) {
      if (!res.ok) throw new Error('logo');
      return res.blob();
    }).then(function (blob) {
      return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () {
          logoData = reader.result;
          resolve(logoData);
        };
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    }).catch(function () {
      return null;
    });
  }

  function hideSuggest() {
    var list = $('suggest');
    list.hidden = true;
    list.innerHTML = '';
  }

  function initMap() {
    if (!window.ymaps) return;
    var from = [KP_CONFIG.from.lat, KP_CONFIG.from.lng];
    var fromLabel = KP_CONFIG.from.label;
    ymaps.ready(function () {
      var mapEl = $('map');
      var map = new ymaps.Map(mapEl, {
        center: from,
        zoom: 6,
        controls: ['zoomControl'],
      });
      map.behaviors.disable('scrollZoom');
      map.container.getElement().style.cursor = 'pointer';
      map.container.fitToViewport();
      map.geoObjects.add(new ymaps.Placemark(from, {
        hintContent: fromLabel,
        balloonContent: 'Производственная база СК КУБ',
      }, { preset: 'islands#greenHomeIcon' }));

      var multiRoute = null;
      var place = $('place');

      document.addEventListener('kp-form-reset', function () {
        if (multiRoute) {
          map.geoObjects.remove(multiRoute);
          multiRoute = null;
        }
        map.setCenter(from, 6);
        hideSuggest();
      });

      function setDestination(coords, addressText) {
        if (!coords) return;
        $('map-hint').textContent = 'Считаем маршрут по дорогам…';
        if (addressText) place.value = addressText;
        else {
          ymaps.geocode(coords).then(function (res) {
            var obj = res.geoObjects.get(0);
            if (obj) place.value = obj.getAddressLine();
            refreshSummary();
          });
        }
        if (multiRoute) {
          map.geoObjects.remove(multiRoute);
          multiRoute = null;
        }
        multiRoute = new ymaps.multiRouter.MultiRoute({
          referencePoints: [from, coords],
          params: { routingMode: 'auto' },
        }, {
          boundsAutoApply: true,
          wayPointStartVisible: false,
          routeActiveStrokeWidth: 5,
          routeActiveStrokeColor: '#1A3D28',
        });
        multiRoute.model.events.add('requestsuccess', function () {
          var active = multiRoute.getActiveRoute();
          if (!active) {
            $('map-hint').textContent = 'Не удалось построить маршрут. Впишите километраж вручную.';
            return;
          }
          var meters = active.properties.get('distance').value;
          $('km').value = String(Math.round(meters / 1000));
          $('map-hint').textContent = '';
          applyTariff(false);
          refreshSummary();
        });
        multiRoute.model.events.add('requestfail', function () {
          $('map-hint').textContent = 'Маршрут не построен. Укажите расстояние вручную.';
        });
        map.geoObjects.add(multiRoute);
        multiRoute.events.add('click', pickOnMap);
      }

      function pickOnMap(e) {
        var coords = e.get('coords');
        if (coords) setDestination(coords);
      }

      map.events.add('click', pickOnMap);
      setTimeout(function () { map.container.fitToViewport(); }, 400);

      function geocodeQuery(query) {
        var value = (query || '').trim();
        if (!value) return;
        hideSuggest();
        $('map-hint').textContent = 'Ищем адрес…';
        ymaps.geocode(value, { results: 1 }).then(function (res) {
          var obj = res.geoObjects.get(0);
          if (!obj) {
            $('map-hint').textContent = 'Адрес не найден. Уточните запрос или поставьте точку на карте.';
            return;
          }
          setDestination(obj.geometry.getCoordinates(), obj.getAddressLine());
        }, function () {
          $('map-hint').textContent = 'Не удалось найти адрес.';
        });
      }

      var timer = null;
      place.addEventListener('input', function () {
        clearTimeout(timer);
        refreshSummary();
        timer = setTimeout(function () {
          var value = place.value.trim();
          if (value.length < 3) {
            hideSuggest();
            return;
          }
          ymaps.geocode(value, { results: 5 }).then(function (res) {
            if (place.value.trim() !== value) return;
            var items = [];
            res.geoObjects.each(function (obj) {
              items.push({ text: obj.getAddressLine(), coords: obj.geometry.getCoordinates() });
            });
            var list = $('suggest');
            list.innerHTML = '';
            if (!items.length) {
              list.hidden = true;
              return;
            }
            items.forEach(function (item) {
              var li = document.createElement('li');
              var btn = document.createElement('button');
              btn.type = 'button';
              btn.textContent = item.text;
              btn.addEventListener('click', function () {
                hideSuggest();
                setDestination(item.coords, item.text);
              });
              li.appendChild(btn);
              list.appendChild(li);
            });
            list.hidden = false;
          });
        }, 350);
      });

      place.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          clearTimeout(timer);
          geocodeQuery(place.value);
        }
        if (e.key === 'Escape') hideSuggest();
      });

      $('place-search').addEventListener('click', function () {
        clearTimeout(timer);
        geocodeQuery(place.value);
      });

      document.addEventListener('click', function (e) {
        if (!e.target.closest('.search-wrap')) hideSuggest();
      });
      mapEl.dataset.ready = '1';
    });
  }

  function loadMaps() {
    var key = KP_CONFIG.yandexMapsKey;
    var script = document.createElement('script');
    script.src = 'https://api-maps.yandex.ru/2.1/?lang=ru_RU' + (key ? '&apikey=' + encodeURIComponent(key) : '');
    script.async = true;
    script.onload = function () {
      if (window.ymaps) initMap();
    };
    script.onerror = function () {
      $('map-hint').textContent = 'Карта не загрузилась. Впишите километраж и сумму вручную.';
    };
    document.head.appendChild(script);
  }

  function syncCabin() {
    var on = $('cabin-on').checked;
    $('cabin-edit').disabled = !on;
    $('cabin-price').disabled = true;
  }

  function start() {
    var manager = $('manager');
    KP_CONFIG.managers.forEach(function (name, index) {
      var option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      if (index === 0) option.selected = true;
      manager.appendChild(option);
    });
    $('date').value = todayISO();
    $('from').value = KP_CONFIG.from.label;
    $('cabin-price').value = String(KP_CONFIG.cabinDefault);

    KP_CONFIG.defaultExtras.forEach(function (item) {
      addRow($('extras-list'), item, { check: true, discount: true, drag: true });
    });

    document.querySelectorAll('input[name="contour"]').forEach(function (input) {
      input.addEventListener('change', function () {
        var turnkey = document.querySelector('input[name="contour"]:checked').value === 'turnkey';
        $('turnkey-block').hidden = !turnkey;
        if (turnkey && !$('turnkey-list').children.length) {
          KP_CONFIG.turnkeyPresets.forEach(function (item) {
            addRow($('turnkey-list'), item);
          });
        }
        refreshSummary();
      });
    });

    $('add-turnkey').addEventListener('click', function () {
      addRow($('turnkey-list'), { name: '', price: '', pricePlaceholder: '150000' });
    });
    $('add-extra').addEventListener('click', function () {
      addRow($('extras-list'), { name: '', price: '' }, { check: true, discount: true, drag: true });
    });

    $('cabin-on').addEventListener('change', function () {
      syncCabin();
      refreshSummary();
    });
    $('cabin-edit').addEventListener('click', function () {
      if (!$('cabin-on').checked) return;
      $('cabin-price').disabled = false;
      $('cabin-price').focus();
      $('cabin-price').select();
    });
    $('cabin-price').addEventListener('input', refreshSummary);

    $('km').addEventListener('input', function () {
      applyTariff(false);
      refreshSummary();
    });
    $('delivery-sum').addEventListener('input', function () {
      deliveryTouched = true;
      refreshSummary();
    });
    $('delivery-reset').addEventListener('click', function () {
      applyTariff(true);
      refreshSummary();
    });

    ['client', 'place', 'project-name', 'project-url', 'project-price', 'extra-discount', 'price-note', 'area', 'floors', 'length', 'width', 'manager', 'date'].forEach(function (id) {
      $(id).addEventListener('input', refreshSummary);
      $(id).addEventListener('change', refreshSummary);
    });

    $('hero-btn').addEventListener('click', function () { $('hero-input').click(); });
    $('plans-btn').addEventListener('click', function () { $('plans-input').click(); });
    $('photos-btn').addEventListener('click', function () { $('photos-input').click(); });
    $('hero-input').addEventListener('change', function () {
      var file = this.files && this.files[0];
      this.value = '';
      if (!file) return;
      if (media.hero) URL.revokeObjectURL(media.hero.url);
      media.hero = { file: file, url: URL.createObjectURL(file) };
      renderMedia();
    });
    $('plans-input').addEventListener('change', function () {
      takeFiles(this.files, media.plans, 6);
      this.value = '';
    });
    $('photos-input').addEventListener('change', function () {
      takeFiles(this.files, media.photos, 12);
      this.value = '';
    });

    $('kp-form').addEventListener('submit', onSubmit);
    refreshSummary();
    loadMaps();
  }

  function onSubmit(event) {
    event.preventDefault();
    showError('');
    var client = $('client').value.trim();
    if (!$('manager').value) {
      showError('Выберите менеджера.');
      $('manager').focus();
      return;
    }
    if (!client) {
      showError('Укажите имя клиента.');
      $('client').focus();
      return;
    }
    var phoneMsg = phoneProblem($('client-phone').value);
    if (phoneMsg) {
      showError(phoneMsg);
      $('client-phone').focus();
      return;
    }
    var button = $('submit');
    button.disabled = true;
    button.textContent = 'Собираем PDF…';

    var images = Promise.all([
      readyImage(media.hero, 1400),
      Promise.all(media.plans.map(function (item) { return readyImage(item, 2000); })),
      Promise.all(media.photos.map(function (item) { return readyImage(item, 1400); })),
      loadLogo(),
    ]);

    images.then(function (result) {
      var input = readInput({ hero: result[0], plans: result[1], photos: result[2] });
      var quote = KP.forPdf(KP.computeQuote(input), input.extraDiscount);
      var doc = KP.buildDoc(quote, { logo: result[3] });
      pdfMake.createPdf(doc).download(KP.fileName(quote));
      if (window.KPSaved && KPSaved.isOpen()) return null;
      if (!window.KPHistory) return null;
      return KPHistory.noteCreated().catch(function (err) {
        showError(err && err.message ? ('PDF скачан. ' + err.message) : 'PDF скачан, но в историю записать не удалось.');
      });
    }).catch(function (err) {
      showError(err && err.message ? err.message : 'Не удалось собрать PDF.');
    }).then(function () {
      button.disabled = false;
      button.textContent = 'Сформировать PDF';
    });
  }

  function replaceMedia(images) {
    function drop(item) {
      if (item && item.url && String(item.url).indexOf('blob:') === 0) URL.revokeObjectURL(item.url);
    }
    drop(media.hero);
    media.plans.forEach(drop);
    media.photos.forEach(drop);
    images = images || {};
    media.hero = images.hero ? { file: null, url: images.hero, dataUrl: images.hero } : null;
    media.plans = (images.plans || []).filter(Boolean).map(function (url) {
      return { file: null, url: url, dataUrl: url };
    });
    media.photos = (images.photos || []).filter(Boolean).map(function (url) {
      return { file: null, url: url, dataUrl: url };
    });
    renderMedia();
  }

  function ensureManager(name) {
    var select = $('manager');
    if (!name) return;
    var found = Array.prototype.some.call(select.options, function (opt) { return opt.value === name; });
    if (!found) {
      var option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      select.appendChild(option);
    }
    select.value = name;
  }

  function captureState() {
    var form = readInput(null);
    form.km = $('km').value.trim();
    form.deliveryTouched = deliveryTouched;
    return Promise.all([
      readyImage(media.hero, 1400),
      Promise.all(media.plans.map(function (item) { return readyImage(item, 2000); })),
      Promise.all(media.photos.map(function (item) { return readyImage(item, 1400); })),
    ]).then(function (images) {
      return {
        form: form,
        images: { hero: images[0], plans: images[1], photos: images[2] },
      };
    });
  }

  function applyState(saved) {
    var data = saved && saved.form ? saved.form : {};
    ensureManager(data.manager || '');
    $('date').value = data.date || todayISO();
    $('client').value = data.client || '';
    $('client-phone').value = data.phone || '';
    $('place').value = data.place || '';
    $('km').value = data.km || '';
    $('project-name').value = data.projectName || '';
    $('project-url').value = data.projectUrl || '';
    $('project-price').value = data.projectPrice || '';
    $('extra-discount').value = data.extraDiscount || '';
    $('price-note').value = data.priceNote || '';
    $('area').value = data.area || '';
    $('floors').value = data.floors || '';
    $('length').value = data.length || '';
    $('width').value = data.width || '';
    var contour = data.contour === 'cold' || data.contour === 'turnkey' ? data.contour : 'warm';
    var radio = document.querySelector('input[name="contour"][value="' + contour + '"]');
    if (radio) radio.checked = true;
    $('turnkey-block').hidden = contour !== 'turnkey';
    $('turnkey-list').innerHTML = '';
    (data.turnkey || []).forEach(function (item) { addRow($('turnkey-list'), item); });
    $('extras-list').innerHTML = '';
    (data.extras || []).forEach(function (item) {
      addRow($('extras-list'), item, { check: true, discount: true, drag: true });
    });
    var cabin = data.cabin || {};
    $('cabin-on').checked = !!cabin.enabled;
    $('cabin-price').value = cabin.price != null && String(cabin.price) !== '' ? cabin.price : String(KP_CONFIG.cabinDefault);
    syncCabin();
    $('delivery-sum').value = data.deliveryAmount == null || data.deliveryAmount === '' ? '' : String(data.deliveryAmount);
    deliveryTouched = !!data.deliveryTouched;
    applyTariff(false);
    replaceMedia(saved.images);
    refreshSummary();
    if ($('place').value.trim()) {
      $('map-hint').textContent = 'Адрес и километраж восстановлены. Нажмите «Найти», чтобы заново построить маршрут.';
    } else {
      $('map-hint').textContent = '';
    }
    showError('');
  }

  function resetState() {
    var manager = $('manager');
    var first = KP_CONFIG.managers[0] || '';
    Array.prototype.filter.call(manager.options, function (option) {
      return KP_CONFIG.managers.indexOf(option.value) === -1;
    }).forEach(function (option) { option.remove(); });
    applyState({
      form: {
        manager: first,
        date: todayISO(),
        client: '',
        phone: '',
        place: '',
        km: '',
        deliveryAmount: null,
        deliveryTouched: false,
        projectName: '',
        projectUrl: '',
        projectPrice: '',
        extraDiscount: '',
        priceNote: '',
        contour: 'warm',
        area: '',
        floors: '',
        length: '',
        width: '',
        turnkey: [],
        extras: KP_CONFIG.defaultExtras,
        cabin: { enabled: false, price: String(KP_CONFIG.cabinDefault) },
      },
      images: {},
    });
    document.dispatchEvent(new Event('kp-form-reset'));
  }

  window.KPForm = {
    capture: captureState,
    apply: applyState,
    reset: resetState,
    shortPlace: shortPlace,
    heading: setHeading,
    phoneProblem: phoneProblem,
  };

  function boot() {
    start();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
