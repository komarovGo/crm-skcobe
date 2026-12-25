export function formatMoney(value) {
  if (value == null || value === '') return '';
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return '';
  const sign = n < 0 ? '−' : '';
  const body = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return sign + body + '\u00a0₽';
}

export function formatDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  return match ? `${match[3]}.${match[2]}.${match[1]}` : '';
}

export function formatWhen(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

export function todayISO() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function phoneProblem(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/[^\d\s+\-().]/.test(text)) return 'Телефон: уберите буквы или очистите поле.';
  let digits = text.replace(/\D/g, '');
  if (digits.length === 11 && digits.charAt(0) === '8') digits = '7' + digits.slice(1);
  else if (digits.length === 10) digits = '7' + digits;
  if (digits.length < 10 || digits.length > 15) return 'Телефон: укажите номер из 10–15 цифр или очистите поле.';
  return '';
}

export function shortPlace(raw) {
  const text = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const parts = text.split(',').map((part) => part.trim()).filter(Boolean);
  const skip = (part) => {
    if (/^(д\.|дом|стр\.|строение|корп\.|к\.|кв\.|кв|лит\.?)\s*\d/i.test(part)) return true;
    if (/^(ул\.|улица|пр-т|пр\.|проспект|пер\.|переулок|ш\.|шоссе|наб\.|набережная|б-р|бульвар|проезд|туп\.|тупик|ал\.|аллея)\b/i.test(part)) return true;
    if (/^(россия|рф)$/i.test(part)) return true;
    return /(область|край|республика|округ|район)$/i.test(part);
  };
  const rules = [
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
  let best = null;
  parts.forEach((part) => {
    if (skip(part)) return;
    rules.forEach((rule) => {
      const match = part.match(rule[0]);
      if (!match) return;
      const name = String(match[2] || match[1] || '').trim();
      if (!name || /^\d/.test(name)) return;
      if (!best || rule[2] > best.rank) best = { rank: rule[2], label: rule[1] + ' ' + name };
    });
  });
  if (best) return best.label;
  for (let i = 0; i < parts.length; i++) {
    if (!skip(parts[i])) return parts[i];
  }
  return parts[0] || '';
}

export function contourLabel(value) {
  if (value === 'cold') return 'Холодный контур';
  if (value === 'turnkey') return 'Под ключ';
  if (value === 'warm') return 'Тёплый контур';
  return '';
}

export function calcTariff(raw, freeKm, pricePerKm) {
  if (raw === '' || raw == null) return null;
  const km = Math.round(Number(String(raw).replace(',', '.').replace(/\s/g, '')));
  if (!Number.isFinite(km) || km < 0) return null;
  const extra = Math.max(0, km - freeKm);
  return { km, extra, price: extra * pricePerKm, free: km <= freeKm };
}

export function fileToDataUrl(file, maxW) {
  return createImageBitmap(file, { imageOrientation: 'from-image' }).then((bitmap) => bitmapToJpeg(bitmap, maxW)).catch(() => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const scale = Math.min(1, maxW / img.naturalWidth);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Не удалось прочитать изображение'));
      };
      img.src = url;
    });
  });
}

function bitmapToJpeg(bitmap, maxW) {
  const scale = Math.min(1, maxW / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (bitmap.close) bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.84);
}

export function readyImage(item, maxW) {
  if (!item) return Promise.resolve(null);
  if (item.dataUrl) return Promise.resolve(item.dataUrl);
  if (!item.file) return Promise.resolve(null);
  return fileToDataUrl(item.file, maxW);
}
