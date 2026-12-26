import { contourLabel, formatDate, formatMoney, shortPlace } from '../lib/format.js';
import KP from '../lib/proposal.js';

function quoteFromProposal(proposal) {
  const form = proposal.form || {};
  const deliveryRaw = String(form.deliveryAmount ?? '').trim();
  let deliveryAmount = null;
  if (deliveryRaw !== '') {
    const parsed = Number(deliveryRaw.replace(/\s/g, '').replace(',', '.'));
    deliveryAmount = Number.isFinite(parsed) ? Math.round(parsed) : null;
  }
  const quote = KP.computeQuote({
    ...form,
    client: proposal.client?.name || form.client || '',
    deliveryAmount,
  });
  return KP.forPdf(quote, form.extraDiscount);
}

export default function ProposalPreview({ proposal }) {
  const form = proposal.form || {};
  const quote = quoteFromProposal(proposal);
  const extrasInfo = quote.extrasInfo || [];
  const photos = [
    proposal.images?.hero,
    ...(proposal.images?.plans || []),
    ...(proposal.images?.photos || []),
  ].filter(Boolean);

  return (
    <div className="proposal-preview">
      <dl className="proposal-preview__meta">
        <div><dt>Проект</dt><dd>{form.projectName || proposal.projectName || '—'}</dd></div>
        <div><dt>Дата</dt><dd>{formatDate(form.date || proposal.date) || '—'}</dd></div>
        <div><dt>Адрес</dt><dd>{shortPlace(form.place || proposal.place) || form.place || '—'}</dd></div>
        <div><dt>Комплектация</dt><dd>{contourLabel(form.contour || proposal.contour) || '—'}</dd></div>
        <div><dt>Площадь</dt><dd>{form.area ? form.area + ' м²' : '—'}</dd></div>
        <div><dt>Этажность</dt><dd>{form.floors || '—'}</dd></div>
        <div><dt>Размер</dt><dd>{form.length || form.width ? `${form.length || '—'} × ${form.width || '—'} м` : '—'}</dd></div>
        <div><dt>Менеджер</dt><dd>{form.manager || proposal.manager || '—'}</dd></div>
      </dl>

      {form.priceNote ? <p className="help">{form.priceNote}</p> : null}

      <h3>Состав и стоимость</h3>
      <div className="proposal-preview__lines">
        {(quote.lines || []).map((line, index) => (
          <div key={index} className={line.discount ? 'is-discount' : ''}>
            <span>{line.label}</span>
            <b>{line.display}</b>
          </div>
        ))}
        <div className="proposal-preview__total">
          <span>Итого</span>
          <b>{quote.totalDisplay || formatMoney(proposal.total) || '—'}</b>
        </div>
      </div>

      {extrasInfo.length ? (
        <>
          <h3>Дополнительно, не в итоге</h3>
          <div className="proposal-preview__lines">
            {extrasInfo.map((row, index) => (
              <div key={index}>
                <span>{row.name}</span>
                <b>{row.finalDisplay || row.display || '—'}</b>
              </div>
            ))}
          </div>
        </>
      ) : null}

      {photos.length ? (
        <>
          <h3>Фото и планировки</h3>
          <div className="proposal-preview__photos">
            {photos.map((src) => <img key={src} src={src} alt="" />)}
          </div>
        </>
      ) : null}
    </div>
  );
}
