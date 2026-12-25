(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.KP = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  var INK = '#1A3D28';
  var INK_SOFT = '#24543A';
  var TEXT = '#1C241F';
  var MUTED = '#5C6B62';
  var LINE = '#D5E3DA';
  var PAPER = '#F4FAF6';
  var LABEL_BG = '#E7F3EC';
  var GIFT = '#1A7A45';
  var DISCOUNT = '#8D2D2D';
  var INFO = '#A32020';
  var INFO_SOFT = '#F8E8E8';
  var INFO_LINE = '#D98A8A';
  var INFO_TEXT = '#6E1A1A';
  var CONTENT_W = 515;

  function getConfig() {
    if (rootConfig()) return rootConfig();
    return require('./config.js');
  }

  function rootConfig() {
    var g = typeof globalThis !== 'undefined' ? globalThis : null;
    return g && g.KP_CONFIG ? g.KP_CONFIG : null;
  }

  function formatMoney(value) {
    var n = Math.round(Number(value) || 0);
    var sign = n < 0 ? '−' : '';
    var body = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
    return sign + body + '\u00a0₽';
  }

  function formatDecimal(raw) {
    var text = String(raw == null ? '' : raw).trim().replace(/\s/g, '').replace(',', '.');
    if (!text) return '';
    var n = Number(text);
    if (!isFinite(n)) return String(raw).trim();
    var rounded = String(Math.round(n * 100) / 100);
    return rounded.replace('.', ',');
  }

  function formatDateRu(iso) {
    var months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    var date = iso ? new Date(iso + 'T12:00:00') : new Date();
    if (isNaN(date.getTime())) date = new Date();
    var day = String(date.getDate()).padStart(2, '0');
    return '«' + day + '» ' + months[date.getMonth()] + ' ' + date.getFullYear() + ' г.';
  }

  function safeUrl(raw) {
    var text = String(raw || '').trim();
    if (!text) return '';
    if (/^https?:\/\//i.test(text)) return text;
    if (/^\/\//.test(text)) return 'https:' + text;
    return 'https://' + text.replace(/^\/+/, '');
  }

  function parseAmount(raw) {
    var text = String(raw == null ? '' : raw).replace(/\u00a0/g, ' ').trim();
    if (!text) return { display: '', amount: null };
    var compact = text.replace(/\s/g, '').replace(/₽/g, '').replace(',', '.');
    if (/^\d+(\.\d+)?$/.test(compact)) {
      var amount = Math.round(Number(compact));
      return { display: formatMoney(amount), amount: amount };
    }
    var match = text.match(/=\s*([\d\s]+)\s*₽?\s*$/);
    if (match) {
      var parsed = parseInt(match[1].replace(/\s/g, ''), 10);
      if (!isNaN(parsed)) return { display: text, amount: parsed };
    }
    return { display: text, amount: null };
  }

  function isGift(display) {
    return /подарок|бесплатно/i.test(String(display || ''));
  }

  function lineDiscount(amount, raw) {
    var percent = parsePercent(raw);
    if (!percent || typeof amount !== 'number') return null;
    var cut = Math.round(amount * percent / 100);
    if (!cut) return null;
    return {
      percentLabel: percentLabel(percent),
      label: 'Скидка ' + percentLabel(percent) + '%',
      amount: cut,
      finalAmount: amount - cut,
      display: formatMoney(amount - cut),
    };
  }

  function cleanRows(rows, withIncluded) {
    return (rows || []).map(function (row) {
      var parsed = parseAmount(row.price);
      var discount = lineDiscount(parsed.amount, row && row.discount);
      return {
        name: String(row.name || '').trim(),
        display: parsed.display,
        amount: parsed.amount,
        finalDisplay: discount ? discount.display : parsed.display,
        included: withIncluded ? !!row.included : true,
        discount: discount,
      };
    }).filter(function (row) {
      return row.name || row.display;
    });
  }

  function formatSize(length, width) {
    var l = formatDecimal(length);
    var w = formatDecimal(width);
    if (l && w) return l + ' × ' + w + ' м';
    if (l || w) return (l || w) + ' м';
    return '—';
  }

  function computeQuote(input) {
    input = input || {};
    var cfg = getConfig();
    var contourKey = input.contour && cfg.contours[input.contour] ? input.contour : 'warm';
    var projectPrice = parseAmount(input.projectPrice);
    var lines = [];

    function pushLine(label, display, amount, gift) {
      lines.push({
        label: label,
        display: display || '—',
        amount: typeof amount === 'number' ? amount : null,
        gift: !!gift || isGift(display),
      });
    }

    pushLine('Стоимость проекта', projectPrice.display || '—', projectPrice.amount, false);

    var turnkey = contourKey === 'turnkey' ? cleanRows(input.turnkey, false) : [];
    turnkey.forEach(function (row) {
      if (!row.name) return;
      pushLine(row.name, row.display || '—', row.amount, isGift(row.display));
    });

    var extras = cleanRows(input.extras, true);
    var extrasInfo = extras.filter(function (row) { return !row.included && row.name; });
    var extrasIncluded = extras.filter(function (row) { return row.included && row.name; });
    extrasIncluded.forEach(function (row) {
      pushLine(row.name, row.display || '—', row.amount, isGift(row.display));
      if (row.discount) {
        lines.push({
          label: row.discount.label,
          display: formatMoney(-row.discount.amount),
          amount: -row.discount.amount,
          gift: false,
          discount: true,
        });
      }
    });

    if (input.cabin && input.cabin.enabled) {
      var cabinRaw = String(input.cabin.price == null ? '' : input.cabin.price).trim();
      var cabin = parseAmount(cabinRaw === '' ? cfg.cabinDefault : cabinRaw);
      if (cabin.amount === null) cabin = parseAmount(cfg.cabinDefault);
      pushLine('Бытовка для проживания строителей', cabin.display, cabin.amount, false);
    }

    if (input.deliveryAmount === null || input.deliveryAmount === undefined || input.deliveryAmount === '') {
      pushLine('Доставка', '—', null, false);
    } else {
      var delivery = Math.round(Number(input.deliveryAmount));
      if (!isFinite(delivery)) pushLine('Доставка', '—', null, false);
      else if (delivery === 0) pushLine('Доставка', 'Бесплатно', 0, true);
      else pushLine('Доставка', formatMoney(delivery), delivery, false);
    }

    var sum = 0;
    var hasNumber = false;
    lines.forEach(function (line) {
      if (typeof line.amount === 'number') {
        sum += line.amount;
        hasNumber = true;
      }
    });

    var projectName = String(input.projectName || '').trim();
    var projectUrl = safeUrl(input.projectUrl);

    return {
      manager: String(input.manager || cfg.managers[0] || '').trim(),
      client: String(input.client || '').trim(),
      dateIso: input.date || '',
      dateLabel: formatDateRu(input.date),
      place: String(input.place || '').trim(),
      contourLabel: cfg.contours[contourKey],
      priceNote: String(input.priceNote || '').trim(),
      projectName: projectName,
      projectUrl: projectUrl,
      areaLabel: formatDecimal(input.area) ? formatDecimal(input.area) + ' м²' : '—',
      floorsLabel: String(input.floors || '').trim() || '—',
      sizeLabel: formatSize(input.length, input.width),
      priceDisplay: projectPrice.display || '—',
      extrasInfo: extrasInfo,
      lines: lines,
      total: sum,
      totalDisplay: hasNumber ? formatMoney(sum) : '—',
      hero: input.hero || null,
      plans: input.plans || [],
      photos: input.photos || [],
    };
  }

  function parsePercent(raw) {
    var text = String(raw == null ? '' : raw).replace(/%/g, '').replace(/\s/g, '').replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(text)) return 0;
    var n = Math.round(Number(text) * 100) / 100;
    if (!isFinite(n) || n <= 0) return 0;
    return Math.min(100, n);
  }

  function percentLabel(n) {
    var text = String(n);
    if (text.indexOf('.') !== -1) text = text.replace(/0+$/, '').replace(/\.$/, '');
    return text.replace('.', ',');
  }

  function extraDiscount(quote, raw) {
    var percent = parsePercent(raw);
    var project = quote && quote.lines && quote.lines[0];
    if (!percent || !project || typeof project.amount !== 'number') return null;
    var amount = Math.round(project.amount * percent / 100);
    if (!amount) return null;
    var total = (typeof quote.total === 'number' ? quote.total : 0) - amount;
    return {
      label: 'Доп. скидка ' + percentLabel(percent) + '%',
      percentLabel: percentLabel(percent),
      amount: amount,
      display: formatMoney(-amount),
      totalDisplay: formatMoney(total),
    };
  }

  function forPdf(quote, raw) {
    var discount = extraDiscount(quote, raw);
    if (!discount) return Object.assign({}, quote, { discount: null });
    var lines = (quote.lines || []).slice();
    lines.splice(1, 0, {
      label: discount.label,
      display: discount.display,
      amount: -discount.amount,
      gift: false,
      discount: true,
    });
    var total = (typeof quote.total === 'number' ? quote.total : 0) - discount.amount;
    return Object.assign({}, quote, {
      discount: discount,
      lines: lines,
      total: total,
      totalDisplay: formatMoney(total),
    });
  }

  function fileName(quote) {
    var client = (quote.client || 'клиент').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
    var date = quote.dateIso || '';
    return 'КП ' + client + (date ? ' ' + date : '') + '.pdf';
  }

  function linkText(label, url, opts) {
    opts = opts || {};
    return {
      text: label,
      link: url,
      color: opts.color || INK,
      decoration: opts.underline ? 'underline' : undefined,
      fontSize: opts.fontSize,
      bold: opts.bold,
    };
  }

  function contactLines(alignRight) {
    var c = getConfig().company;
    var size = 8.5;
    function row(caption, label, url) {
      return {
        text: [
          { text: caption + '  ', color: MUTED },
          linkText(label, url, { fontSize: size, underline: true }),
        ],
        fontSize: size,
        alignment: alignRight ? 'right' : 'left',
        margin: [0, 1, 0, 0],
      };
    }
    return [
      {
        text: c.name,
        link: c.site,
        bold: true,
        fontSize: 12,
        color: INK,
        alignment: alignRight ? 'right' : 'left',
        margin: [0, 0, 0, 2],
      },
      row('Тел.', c.phoneLabel, c.phone),
      row('E-mail', c.email, 'mailto:' + c.email),
      row('Сайт', c.siteLabel, c.site),
      row('Макс', 'max.ru', c.max),
    ];
  }

  function letterheadRule() {
    return {
      margin: [0, 7, 0, 0],
      table: {
        widths: ['*'],
        body: [[{ text: '', fontSize: 1 }]],
      },
      layout: {
        hLineWidth: function (i) { return i === 1 ? 1.5 : 0; },
        vLineWidth: function () { return 0; },
        hLineColor: function () { return INK; },
        paddingLeft: function () { return 0; },
        paddingRight: function () { return 0; },
        paddingTop: function () { return 0; },
        paddingBottom: function () { return 0; },
      },
    };
  }

  function borderLayout(lineColor, lineWidth) {
    var color = lineColor || LINE;
    var width = lineWidth == null ? 0.4 : lineWidth;
    return {
      hLineWidth: function () { return width; },
      vLineWidth: function () { return width; },
      hLineColor: function () { return color; },
      vLineColor: function () { return color; },
      paddingLeft: function () { return 8; },
      paddingRight: function () { return 8; },
      paddingTop: function () { return 6; },
      paddingBottom: function () { return 6; },
    };
  }

  function heading(text, color) {
    var tone = color || INK;
    return {
      table: {
        widths: ['*'],
        body: [[{
          text: text,
          bold: true,
          fontSize: 12,
          color: tone,
          margin: [0, 0, 0, 1],
        }]],
      },
      layout: {
        hLineWidth: function (i) { return i === 1 ? 1.15 : 0; },
        vLineWidth: function () { return 0; },
        hLineColor: function () { return tone; },
        paddingLeft: function () { return 0; },
        paddingRight: function () { return 0; },
        paddingTop: function () { return 1; },
        paddingBottom: function () { return 3; },
      },
      margin: [0, 14, 0, 8],
    };
  }

  function valueNode(row) {
    if (row.stack) return { stack: row.stack, margin: [0, 0, 0, 0] };
    if (row.link && row.value && row.value !== '—') {
      return linkText(row.value, row.link, { fontSize: 10, underline: true });
    }
    var gift = isGift(row.value);
    return {
      text: row.value,
      fontSize: 10,
      bold: !!row.bold || gift,
      color: gift ? GIFT : TEXT,
    };
  }

  function kvTable(rows) {
    return {
      table: {
        widths: [168, '*'],
        dontBreakRows: true,
        body: rows.map(function (row, index) {
          var bg = index % 2 ? '#FFFFFF' : PAPER;
          return [
            { text: row.label, bold: true, color: INK, fontSize: 9.5, fillColor: bg },
            Object.assign(valueNode(row), { fillColor: bg }),
          ];
        }),
      },
      layout: borderLayout(),
    };
  }

  function priceTable(headers, dataRows, tone) {
    tone = tone || {};
    var headerFill = tone.fill || INK;
    var textColor = tone.text || TEXT;
    var paper = tone.paper || PAPER;
    var body = [
      headers.map(function (header, index) {
        return {
          text: header,
          bold: true,
          color: '#FFFFFF',
          fillColor: headerFill,
          fontSize: 9,
          alignment: index === headers.length - 1 ? 'right' : 'left',
        };
      }),
    ];
    dataRows.forEach(function (row, index) {
      var bg = index % 2 ? paper : (tone.fill ? '#FFF8F8' : '#FFFFFF');
      var raw = row[1];
      var valueCell;
      if (raw && typeof raw === 'object') {
        valueCell = Object.assign({ alignment: 'right', fillColor: bg }, raw);
      } else {
        var gift = isGift(raw);
        valueCell = {
          text: raw,
          fontSize: 9.5,
          bold: gift || !!tone.fill,
          color: gift ? GIFT : textColor,
          alignment: 'right',
          fillColor: bg,
        };
      }
      body.push([
        { text: row[0], fontSize: 9.5, color: textColor, fillColor: bg },
        valueCell,
      ]);
    });
    return {
      table: { widths: ['*', 168], headerRows: 1, dontBreakRows: true, body: body },
      layout: borderLayout(tone.line, tone.lineWidth),
    };
  }

  function totalsTable(quote) {
    var body = quote.lines.map(function (line, index) {
      var bg = index % 2 ? PAPER : '#FFFFFF';
      var tone = line.discount ? DISCOUNT : (line.gift ? GIFT : TEXT);
      return [
        { text: line.label, fontSize: 10, bold: !!line.discount, color: line.discount ? DISCOUNT : TEXT, fillColor: bg },
        {
          text: line.display,
          fontSize: 10,
          bold: !!line.gift || !!line.discount,
          color: tone,
          alignment: 'right',
          fillColor: bg,
        },
      ];
    });
    body.push([
      { text: 'Общая стоимость', bold: true, color: '#FFFFFF', fillColor: INK, fontSize: 11, margin: [0, 2, 0, 2] },
      { text: quote.totalDisplay, bold: true, color: '#FFFFFF', fillColor: INK, fontSize: 13, alignment: 'right', margin: [0, 2, 0, 2] },
    ]);
    return {
      table: { widths: ['*', 168], dontBreakRows: true, body: body },
      layout: borderLayout(),
    };
  }

  function specTables() {
    return getConfig().spec.map(function (section) {
      var body = [[
        {
          text: section.title,
          colSpan: 2,
          bold: true,
          color: '#FFFFFF',
          fillColor: INK,
          fontSize: 9.5,
          characterSpacing: 0.6,
          margin: [1, 2, 1, 2],
        },
        {},
      ]];
      section.rows.forEach(function (row) {
        body.push([
          { text: row[0], bold: true, color: INK, fillColor: LABEL_BG, fontSize: 8.5 },
          { text: row[1], color: TEXT, fillColor: '#FFFFFF', fontSize: 9, lineHeight: 1.28 },
        ]);
      });
      return {
        margin: [0, 0, 0, 8],
        table: { widths: [158, '*'], dontBreakRows: true, body: body },
        layout: borderLayout(),
      };
    });
  }

  function whyBlock(hero) {
    var copy = {
      stack: [
        { text: 'Почему выбирают нас', bold: true, color: INK, fontSize: 12, margin: [0, 0, 0, 6] },
        { ul: getConfig().whyUs, fontSize: 10, color: TEXT, markerColor: INK },
      ],
    };
    if (!hero) return Object.assign(copy, { margin: [0, 12, 0, 4] });
    return {
      margin: [0, 12, 0, 4],
      columnGap: 14,
      columns: [
        { image: hero, fit: [228, 162], width: 236 },
        Object.assign(copy, { width: '*' }),
      ],
    };
  }

  function legalBlock() {
    return getConfig().legal.map(function (paragraph, index) {
      return {
        text: paragraph,
        fontSize: 9.5,
        lineHeight: 1.32,
        color: index === 2 ? INK_SOFT : TEXT,
        bold: index === 2,
        margin: [0, 0, 0, 6],
      };
    });
  }

  function paymentBlock() {
    var terms = getConfig().payment;
    return [
      heading(terms.title),
      {
        ol: terms.items.map(function (item) {
          return { text: item, margin: [0, 0, 0, 3] };
        }),
        fontSize: 9.5,
        color: TEXT,
        lineHeight: 1.32,
        markerColor: INK,
      },
    ];
  }

  function photoGrid(urls) {
    var rows = [];
    for (var i = 0; i < urls.length; i += 2) {
      var right = urls[i + 1]
        ? { image: urls[i + 1], fit: [246, 168], alignment: 'center' }
        : { text: '' };
      rows.push([
        { image: urls[i], fit: [246, 168], alignment: 'center' },
        right,
      ]);
    }
    return {
      table: { widths: ['*', '*'], body: rows },
      layout: {
        hLineWidth: function () { return 0; },
        vLineWidth: function () { return 0; },
        paddingLeft: function () { return 3; },
        paddingRight: function () { return 3; },
        paddingTop: function () { return 4; },
        paddingBottom: function () { return 4; },
      },
    };
  }

  function contactCard() {
    var c = getConfig().company;
    function item(label, url) {
      return linkText(label, url, { fontSize: 9.5, underline: true });
    }
    return {
      margin: [0, 16, 0, 0],
      table: {
        widths: ['*'],
        body: [[{
          margin: [12, 10, 12, 12],
          stack: [
            { text: 'Контакты', bold: true, color: INK, fontSize: 12, margin: [0, 0, 0, 6] },
            {
              text: [
                item(c.phoneLabel, c.phone),
                { text: '   ·   ', color: MUTED },
                item(c.email, 'mailto:' + c.email),
                { text: '   ·   ', color: MUTED },
                item(c.siteLabel, c.site),
                { text: '   ·   ', color: MUTED },
                item(c.maxLabel, c.max),
                { text: '   ·   ', color: MUTED },
                item(c.vkLabel, c.vk),
              ],
              fontSize: 9.5,
              margin: [0, 0, 0, 8],
            },
            { text: c.legalName, fontSize: 9, color: TEXT },
            { text: 'ИНН ' + c.inn + '    ОГРНИП ' + c.ogrnip, fontSize: 9, color: MUTED, margin: [0, 2, 0, 2] },
            linkText(c.address, c.addressUrl, { fontSize: 9, underline: true }),
          ],
        }]],
      },
      layout: {
        hLineWidth: function () { return 1.1; },
        vLineWidth: function () { return 1.1; },
        hLineColor: function () { return INK; },
        vLineColor: function () { return INK; },
      },
    };
  }

  function footerBand(currentPage, pageCount) {
    var c = getConfig().company;
    return {
      margin: [40, 4, 40, 16],
      stack: [
        {
          canvas: [{ type: 'rect', x: 0, y: 0, w: CONTENT_W, h: 0.8, color: INK }],
        },
        {
          margin: [0, 6, 0, 0],
          columns: [
            {
              width: '*',
              fontSize: 8,
              text: [
                linkText(c.name, c.site, { fontSize: 8, bold: true }),
                { text: '   ·   ', color: MUTED },
                linkText(c.siteLabel, c.site, { fontSize: 8, underline: true }),
                { text: '   ·   ', color: MUTED },
                linkText(c.email, 'mailto:' + c.email, { fontSize: 8, underline: true }),
                { text: '   ·   ', color: MUTED },
                linkText(c.phoneLabel, c.phone, { fontSize: 8, underline: true }),
                { text: '   ·   ', color: MUTED },
                linkText(c.maxLabel, c.max, { fontSize: 8, underline: true }),
              ],
            },
            {
              width: 52,
              text: currentPage + ' / ' + pageCount,
              alignment: 'right',
              fontSize: 8,
              color: MUTED,
            },
          ],
        },
      ],
    };
  }

  function letterhead(logo) {
    var headerLogo = logo
      ? { image: logo, width: 132, link: getConfig().company.site }
      : { text: getConfig().company.name, bold: true, fontSize: 16, color: INK, link: getConfig().company.site, margin: [0, 10, 0, 0] };
    return {
      margin: [0, 0, 0, 4],
      stack: [
        {
          columns: [
            headerLogo,
            { width: '*', stack: contactLines(true) },
          ],
        },
        letterheadRule(),
      ],
    };
  }

  function buildDoc(quote, assets) {
    assets = assets || {};
    var content = [letterhead(assets.logo || null)];

    content.push({
      text: 'Коммерческое предложение',
      alignment: 'center',
      bold: true,
      fontSize: 18,
      color: INK,
      characterSpacing: 0.2,
      margin: [0, 2, 0, 2],
    });
    content.push({
      text: 'на строительство каркасного дома',
      alignment: 'center',
      fontSize: 9,
      color: MUTED,
      margin: [0, 0, 0, 12],
    });

    content.push(kvTable([
      { label: 'Клиент', value: quote.client || '—' },
      { label: 'Дата', value: quote.dateLabel },
      { label: 'Менеджер', value: quote.manager || '—' },
      { label: 'Место строительства', value: quote.place || '—' },
    ]));

    content.push(heading('Параметры проекта'));
    var priceStack = [{ text: quote.priceDisplay, bold: true, fontSize: 10.5, color: TEXT }];
    if (quote.discount) {
      priceStack.push({
        text: 'Скидка ' + quote.discount.percentLabel + '%',
        bold: true,
        fontSize: 8.5,
        color: DISCOUNT,
        margin: [0, 2, 0, 0],
      });
    }
    if (quote.priceNote) {
      priceStack.push({ text: quote.priceNote, fontSize: 8.5, color: MUTED, margin: [0, 2, 0, 0] });
    }
    content.push(kvTable([
      { label: 'Название проекта', value: quote.projectName || '—', link: quote.projectUrl },
      { label: 'Цена', stack: priceStack },
      { label: 'Комплектация', value: quote.contourLabel },
      { label: 'Площадь дома', value: quote.areaLabel },
      { label: 'Этажность', value: quote.floorsLabel },
      { label: 'Размер (длина × ширина)', value: quote.sizeLabel },
    ]));

    if (quote.extrasInfo.length) {
      content.push(heading('Дополнительные работы', INFO));
      content.push({
        text: 'На выбор, для ознакомления. Эти позиции не входят в общую стоимость.',
        fontSize: 9,
        bold: true,
        color: INFO,
        margin: [0, -2, 0, 6],
      });
      content.push(priceTable(
        ['Наименование', 'Стоимость'],
        quote.extrasInfo.map(function (row) {
          if (!row.discount) return [row.name, row.finalDisplay || row.display || '—'];
          var note = row.discount.label;
          if (row.display && String(row.display).length <= 32) note += ' · было ' + row.display;
          return [row.name, {
            stack: [
              { text: row.finalDisplay, bold: true, fontSize: 9.5, color: INFO_TEXT },
              { text: note, bold: true, fontSize: 8, color: DISCOUNT, margin: [0, 1, 0, 0] },
            ],
          }];
        }),
        { fill: INFO, paper: INFO_SOFT, text: INFO_TEXT, line: INFO_LINE, lineWidth: 0.9 }
      ));
    }

    content.push(heading('Итоговый расчёт'));
    content.push(totalsTable(quote));
    content.push(whyBlock(quote.hero));
    content.push({ text: '', margin: [0, 6, 0, 0] });
    legalBlock().forEach(function (paragraph) { content.push(paragraph); });
    paymentBlock().forEach(function (block) { content.push(block); });

    if (quote.plans && quote.plans.length) {
      content.push(Object.assign(heading('Планировка'), { pageBreak: 'before' }));
      var planStart = 0;
      while (planStart < quote.plans.length) {
        var planChunk = quote.plans.slice(planStart, planStart + 2);
        var planHeight = planChunk.length === 1 ? 600 : 285;
        if (planStart > 0) content.push({ text: '', pageBreak: 'before' });
        planChunk.forEach(function (url, index) {
          content.push({
            image: url,
            fit: [CONTENT_W, planHeight],
            alignment: 'center',
            margin: [0, 0, 0, index === planChunk.length - 1 ? 0 : 10],
          });
        });
        planStart += 2;
      }
    }

    if (quote.photos && quote.photos.length) {
      content.push(Object.assign(heading('Фотографии проекта'), { pageBreak: 'before' }));
      content.push(photoGrid(quote.photos));
    }

    content.push(Object.assign(heading('Комплектация дома'), { pageBreak: 'before' }));
    specTables().forEach(function (table) { content.push(table); });
    content.push(contactCard());

    return {
      pageSize: 'A4',
      pageMargins: [40, 36, 40, 48],
      info: {
        title: 'Коммерческое предложение' + (quote.client ? ' — ' + quote.client : ''),
        author: 'СК КУБ',
      },
      defaultStyle: {
        font: 'Manrope',
        fontSize: 10,
        color: TEXT,
        lineHeight: 1.25,
      },
      footer: function (currentPage, pageCount) {
        return footerBand(currentPage, pageCount);
      },
      content: content,
    };
  }

  return {
    formatMoney: formatMoney,
    formatDateRu: formatDateRu,
    parseAmount: parseAmount,
    lineDiscount: lineDiscount,
    computeQuote: computeQuote,
    extraDiscount: extraDiscount,
    forPdf: forPdf,
    buildDoc: buildDoc,
    fileName: fileName,
  };
});
