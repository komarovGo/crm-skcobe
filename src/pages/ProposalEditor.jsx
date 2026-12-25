import { useEffect, useMemo, useState } from 'react';
import MapPicker from '../components/MapPicker.jsx';
import { PageSkeleton } from '../components/Skeleton.jsx';
import config from '../lib/config.js';
import { getProposal, saveProposal } from '../lib/api.js';
import { calcTariff, formatMoney, readyImage, todayISO } from '../lib/format.js';
import { downloadProposalPdf, KP } from '../lib/pdf.js';

function emptyForm(client) {
  return {
    manager: client?.manager || config.managers[0] || '',
    date: todayISO(),
    place: client?.place || '',
    km: '',
    deliveryAmount: '',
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
    extras: config.defaultExtras.map((item) => ({ ...item, discount: '', included: true })),
    cabin: { enabled: false, price: String(config.cabinDefault) },
  };
}

function fromSaved(form, client) {
  const base = emptyForm(client);
  return {
    ...base,
    ...form,
    extras: (Array.isArray(form.extras) ? form.extras : base.extras).map((item) => ({
      name: item.name || '',
      price: item.price || '',
      discount: item.discount || '',
      included: item.included !== false,
    })),
    turnkey: form.turnkey || [],
    cabin: {
      enabled: !!(form.cabin && form.cabin.enabled),
      price: form.cabin && form.cabin.price ? form.cabin.price : String(config.cabinDefault),
    },
    deliveryAmount: form.deliveryAmount == null ? '' : String(form.deliveryAmount),
  };
}

export default function ProposalEditor({ id, onBack, onSaved }) {
  const [proposal, setProposal] = useState(null);
  const [form, setForm] = useState(null);
  const [media, setMedia] = useState({ hero: null, plans: [], photos: [] });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [cabinEdit, setCabinEdit] = useState(false);

  useEffect(() => {
    setProposal(null);
    getProposal(id).then((data) => {
      const item = data.item;
      setProposal(item);
      setForm(fromSaved(item.form || {}, item.client));
      setMedia({
        hero: item.images?.hero ? { url: item.images.hero, dataUrl: item.images.hero } : null,
        plans: (item.images?.plans || []).map((url) => ({ url, dataUrl: url })),
        photos: (item.images?.photos || []).map((url) => ({ url, dataUrl: url })),
      });
    }).catch((err) => setError(err.message || 'Не удалось открыть КП.'));
  }, [id]);

  const quoteInput = useMemo(() => {
    if (!form || !proposal) return null;
    const deliveryRaw = String(form.deliveryAmount ?? '').trim();
    let deliveryAmount = null;
    if (deliveryRaw !== '') {
      const parsed = Number(deliveryRaw.replace(/\s/g, '').replace(',', '.'));
      deliveryAmount = Number.isFinite(parsed) ? Math.round(parsed) : null;
    }
    return {
      ...form,
      client: proposal.client?.name || '',
      phone: proposal.client?.phone || '',
      deliveryAmount,
    };
  }, [form, proposal]);

  const quote = quoteInput ? KP.computeQuote(quoteInput) : null;
  const discount = quote && form ? KP.extraDiscount(quote, form.extraDiscount) : null;
  const tariff = form ? calcTariff(form.km, config.freeKm, config.pricePerKm) : null;

  function patch(next) {
    setForm((prev) => ({ ...prev, ...next }));
  }

  function applyTariff(force) {
    if (!tariff) return;
    if (force || !form.deliveryTouched) {
      patch({ deliveryAmount: String(tariff.price), deliveryTouched: force ? false : form.deliveryTouched });
    }
  }

  async function snapshot() {
    const images = {
      hero: await readyImage(media.hero, 1400),
      plans: await Promise.all(media.plans.map((item) => readyImage(item, 2000))),
      photos: await Promise.all(media.photos.map((item) => readyImage(item, 1400))),
    };
    return {
      comment: proposal.comment || '',
      form: {
        ...form,
        client: proposal.client?.name || '',
        phone: proposal.client?.phone || '',
        deliveryAmount: quoteInput.deliveryAmount,
      },
      images,
    };
  }

  async function persist() {
    const payload = await snapshot();
    const data = await saveProposal(id, payload);
    setProposal((prev) => ({ ...prev, ...data.item, client: prev.client }));
    onSaved?.();
    return payload;
  }

  async function onSave() {
    setBusy('save');
    setError('');
    try {
      await persist();
    } catch (err) {
      setError(err.message || 'Не удалось сохранить КП.');
    } finally {
      setBusy('');
    }
  }

  async function onPdf() {
    if (!proposal?.client?.name) {
      setError('У клиента должно быть имя.');
      return;
    }
    setBusy('pdf');
    setError('');
    try {
      const payload = await persist();
      await downloadProposalPdf({
        ...payload.form,
        extraDiscount: form.extraDiscount,
        hero: payload.images.hero,
        plans: payload.images.plans,
        photos: payload.images.photos,
      });
    } catch (err) {
      setError(err.message || 'Не удалось собрать PDF.');
    } finally {
      setBusy('');
    }
  }

  function addFiles(fileList, key, limit) {
    const next = [...media[key]];
    Array.from(fileList || []).forEach((file) => {
      if (!file.type || file.type.indexOf('image/') !== 0) return;
      if (next.length >= limit) return;
      next.push({ file, url: URL.createObjectURL(file) });
    });
    setMedia((prev) => ({ ...prev, [key]: next }));
  }

  if (!form || !proposal) return error ? <p className="error">{error}</p> : <PageSkeleton />;

  const lines = quote.lines.slice();
  if (discount) {
    lines.splice(1, 0, { label: discount.label, display: discount.display, discount: true });
  }

  return (
    <div className="editor">
      <div className="page-head">
        <button className="btn" type="button" onClick={() => onBack(proposal.client?.id)}>К клиенту</button>
        <div>
          <h1>{proposal.client?.name || 'Клиент'}</h1>
          <p className="muted">КП для этого клиента. Имя и телефон берутся из карточки.</p>
        </div>
      </div>
      {error ? <p className="error">{error}</p> : null}

      <div className="editor__grid">
        <div>
          <section className="card">
            <h2>Клиент</h2>
            <div className="grid-2">
              <label>Менеджер
                <select value={form.manager} onChange={(e) => patch({ manager: e.target.value })}>
                  {config.managers.map((name) => <option key={name}>{name}</option>)}
                  {form.manager && !config.managers.includes(form.manager) ? <option>{form.manager}</option> : null}
                </select>
              </label>
              <label>Дата
                <input type="date" value={form.date} onChange={(e) => patch({ date: e.target.value })} />
              </label>
            </div>
            <p className="help">Клиент: <b>{proposal.client?.name}</b>{proposal.client?.phone ? ' · ' + proposal.client.phone : ''}. Чтобы изменить эти данные, откройте карточку клиента.</p>
          </section>

          <section className="card">
            <h2>Место строительства</h2>
            <p className="help">Считаем дорогу от Пестово. Первые {config.freeKm} км бесплатно, каждый следующий — {config.pricePerKm} ₽.</p>
            <MapPicker
              place={form.place}
              onPlace={(place) => patch({ place })}
              onKm={(km) => {
                const nextTariff = calcTariff(km, config.freeKm, config.pricePerKm);
                setForm((prev) => ({
                  ...prev,
                  km,
                  deliveryAmount: prev.deliveryTouched ? prev.deliveryAmount : String(nextTariff ? nextTariff.price : prev.deliveryAmount),
                }));
              }}
            />
            <div className="grid-2">
              <label>Расстояние, км
                <input value={form.km} onChange={(e) => {
                  const km = e.target.value;
                  const nextTariff = calcTariff(km, config.freeKm, config.pricePerKm);
                  setForm((prev) => ({
                    ...prev,
                    km,
                    deliveryAmount: prev.deliveryTouched ? prev.deliveryAmount : (nextTariff ? String(nextTariff.price) : prev.deliveryAmount),
                  }));
                }} />
              </label>
              <label>Сумма доставки в КП, ₽
                <input value={form.deliveryAmount} onChange={(e) => patch({ deliveryAmount: e.target.value, deliveryTouched: true })} />
              </label>
            </div>
            <div className="delivery-box">
              {!tariff ? 'Укажите адрес или километраж' : tariff.free
                ? <><strong>Бесплатно</strong><p>Объект в зоне бесплатной доставки от Пестово.</p></>
                : <><strong>{formatMoney(tariff.price)}</strong><p>{tariff.km} − {config.freeKm} = {tariff.extra} км × {config.pricePerKm} ₽</p></>}
            </div>
            <button className="btn" type="button" onClick={() => applyTariff(true)}>Подставить расчёт</button>
          </section>

          <section className="card">
            <h2>Параметры проекта</h2>
            <label>Название проекта
              <input value={form.projectName} onChange={(e) => patch({ projectName: e.target.value })} placeholder="Каркасный дом — «КД — 031»" />
            </label>
            <label>Ссылка на проект
              <input value={form.projectUrl} onChange={(e) => patch({ projectUrl: e.target.value })} placeholder="https://sk-cobe.ru/" />
            </label>
            <div className="grid-3">
              <label>Цена проекта, ₽
                <input value={form.projectPrice} onChange={(e) => patch({ projectPrice: e.target.value })} />
              </label>
              <label>Доп. скидка, %
                <input value={form.extraDiscount} onChange={(e) => patch({ extraDiscount: e.target.value })} />
              </label>
              <label>Комментарий к цене
                <input value={form.priceNote} onChange={(e) => patch({ priceNote: e.target.value })} />
              </label>
            </div>
            <div className="choices">
              {Object.entries(config.contours).map(([value, label]) => (
                <label key={value}>
                  <input type="radio" name="contour" checked={form.contour === value} onChange={() => {
                    const turnkey = value === 'turnkey' && !form.turnkey.length
                      ? config.turnkeyPresets.map((item) => ({ name: item.name, price: item.price, discount: '', included: true }))
                      : form.turnkey;
                    patch({ contour: value, turnkey });
                  }} />
                  {label}
                </label>
              ))}
            </div>
            {form.contour === 'turnkey' ? (
              <div>
                {form.turnkey.map((row, index) => (
                  <div className="line" key={index}>
                    <input value={row.name} onChange={(e) => {
                      const turnkey = form.turnkey.slice();
                      turnkey[index] = { ...row, name: e.target.value };
                      patch({ turnkey });
                    }} />
                    <input value={row.price} placeholder={config.turnkeyPresets[index]?.pricePlaceholder || 'Стоимость'} onChange={(e) => {
                      const turnkey = form.turnkey.slice();
                      turnkey[index] = { ...row, price: e.target.value };
                      patch({ turnkey });
                    }} />
                    <button className="btn" type="button" onClick={() => patch({ turnkey: form.turnkey.filter((_, i) => i !== index) })}>Удалить</button>
                  </div>
                ))}
                <button className="btn" type="button" onClick={() => patch({ turnkey: [...form.turnkey, { name: '', price: '', included: true }] })}>Добавить работу</button>
              </div>
            ) : null}
            <div className="grid-3">
              <label>Общая площадь
                <input value={form.area} onChange={(e) => patch({ area: e.target.value })} />
              </label>
              <label>Этажность
                <input value={form.floors} onChange={(e) => patch({ floors: e.target.value })} />
              </label>
              <label>Длина × ширина
                <span className="pair">
                  <input value={form.length} onChange={(e) => patch({ length: e.target.value })} />
                  <span>×</span>
                  <input value={form.width} onChange={(e) => patch({ width: e.target.value })} />
                </span>
              </label>
            </div>
          </section>

          <section className="card">
            <h2>Дополнительные работы</h2>
            {form.extras.map((row, index) => (
              <div className="line line--extra" key={index}>
                <input value={row.name} onChange={(e) => {
                  const extras = form.extras.slice();
                  extras[index] = { ...row, name: e.target.value };
                  patch({ extras });
                }} />
                <div className="line__price">
                  <label className="checkline">
                    <input type="checkbox" checked={!!row.included} onChange={(e) => {
                      const extras = form.extras.slice();
                      extras[index] = { ...row, included: e.target.checked };
                      patch({ extras });
                    }} />
                    В итог
                  </label>
                  <input value={row.price} onChange={(e) => {
                    const extras = form.extras.slice();
                    extras[index] = { ...row, price: e.target.value };
                    patch({ extras });
                  }} />
                  <input className="discount" value={row.discount} placeholder="%" onChange={(e) => {
                    const extras = form.extras.slice();
                    extras[index] = { ...row, discount: e.target.value };
                    patch({ extras });
                  }} />
                  <button className="btn" type="button" onClick={() => patch({ extras: form.extras.filter((_, i) => i !== index) })}>Удалить</button>
                </div>
              </div>
            ))}
            <button className="btn" type="button" onClick={() => patch({ extras: [...form.extras, { name: '', price: '', discount: '', included: true }] })}>Добавить позицию</button>
          </section>

          <section className="card">
            <h2>Бытовка для строителей</h2>
            <label className="checkline">
              <input type="checkbox" checked={!!form.cabin.enabled} onChange={(e) => patch({ cabin: { ...form.cabin, enabled: e.target.checked } })} />
              Нужна бытовка
            </label>
            <div className="cabin">
              <label>Стоимость, ₽
                <input value={form.cabin.price} disabled={!cabinEdit} onChange={(e) => patch({ cabin: { ...form.cabin, price: e.target.value } })} />
              </label>
              <button className="btn" type="button" disabled={!form.cabin.enabled} onClick={() => setCabinEdit(true)}>Изменить</button>
            </div>
          </section>

          <section className="card">
            <h2>Изображения</h2>
            <div className="upload">
              <div className="upload__head">
                <strong>Главная картинка проекта</strong>
                <label className="btn">Выбрать<input type="file" accept="image/*" hidden onChange={(e) => {
                  const file = e.target.files && e.target.files[0];
                  e.target.value = '';
                  if (!file) return;
                  setMedia((prev) => ({ ...prev, hero: { file, url: URL.createObjectURL(file) } }));
                }} /></label>
              </div>
              <div className="thumbs">{media.hero ? <figure><img src={media.hero.url} alt="" /><button className="btn" type="button" onClick={() => setMedia((prev) => ({ ...prev, hero: null }))}>Убрать</button></figure> : null}</div>
            </div>
            <div className="upload">
              <div className="upload__head">
                <strong>Планировка</strong>
                <label className="btn">Добавить<input type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files, 'plans', 6); e.target.value = ''; }} /></label>
              </div>
              <div className="thumbs">{media.plans.map((item, index) => (
                <figure key={item.url}><img src={item.url} alt="" /><button className="btn" type="button" onClick={() => setMedia((prev) => ({ ...prev, plans: prev.plans.filter((_, i) => i !== index) }))}>Убрать</button></figure>
              ))}</div>
            </div>
            <div className="upload">
              <div className="upload__head">
                <strong>Фотографии проекта</strong>
                <label className="btn">Добавить<input type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files, 'photos', 12); e.target.value = ''; }} /></label>
              </div>
              <div className="thumbs">{media.photos.map((item, index) => (
                <figure key={item.url}><img src={item.url} alt="" /><button className="btn" type="button" onClick={() => setMedia((prev) => ({ ...prev, photos: prev.photos.filter((_, i) => i !== index) }))}>Убрать</button></figure>
              ))}</div>
            </div>
          </section>
        </div>

        <aside className="summary">
          <h2>Смета</h2>
          <dl>
            {lines.map((line, index) => (
              <div key={index} className={line.discount ? 'is-discount' : ''}>
                <dt>{line.label}</dt>
                <dd>{line.display}</dd>
              </div>
            ))}
          </dl>
          <p className="summary__total"><span>Итого</span><strong>{discount ? discount.totalDisplay : quote.totalDisplay}</strong></p>
          <button className="btn btn-primary" type="button" disabled={!!busy} onClick={onPdf}>{busy === 'pdf' ? 'Собираем PDF…' : 'Сформировать PDF'}</button>
          <button className="btn" type="button" disabled={!!busy} onClick={onSave}>{busy === 'save' ? 'Сохраняем…' : 'Сохранить КП'}</button>
        </aside>
      </div>
    </div>
  );
}
