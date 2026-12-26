export function stageLabel(item, stages) {
  return (stages.find((s) => s.id === item.stage) || {}).label || item.stage;
}

export function clientTags(item, stages) {
  const tags = [{ id: 'stage:' + item.stage, kind: item.stage || 'new', label: stageLabel(item, stages) }];
  if (item.inBuild) tags.push({ id: 'build', kind: 'build', label: 'Стройка' });
  if (item.inDone) tags.push({ id: 'done', kind: 'done', label: 'Готово' });
  return tags;
}

export function tagClass(kind) {
  return 'pill pill-' + (kind || 'new');
}

export function matchesTag(item, tagId) {
  if (!tagId) return true;
  if (tagId === 'build') return !!item.inBuild;
  if (tagId === 'done') return !!item.inDone;
  if (tagId.indexOf('stage:') === 0) return item.stage === tagId.slice(6);
  return true;
}

export function defaultTagOrder(stages) {
  return stages.map((stage) => 'stage:' + stage.id).concat(['build', 'done']);
}

export function normalizeTagOrder(order, stages) {
  const allowed = defaultTagOrder(stages);
  const known = new Set(allowed);
  const next = [];
  (Array.isArray(order) ? order : []).forEach((id) => {
    if (known.has(id) && !next.includes(id)) next.push(id);
  });
  allowed.forEach((id) => {
    if (!next.includes(id)) next.push(id);
  });
  return next;
}

export function tagMeta(id, stages) {
  if (id === 'build') return { id, kind: 'build', label: 'Стройка' };
  if (id === 'done') return { id, kind: 'done', label: 'Готово' };
  const stageId = id.indexOf('stage:') === 0 ? id.slice(6) : id;
  const stage = stages.find((item) => item.id === stageId);
  return { id: 'stage:' + stageId, kind: stageId, label: (stage && stage.label) || stageId };
}
