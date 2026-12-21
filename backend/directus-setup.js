// Aadhiyon Directus schema + public access setup.
// Run in a browser console on the Directus origin with window.T set to an admin token.
// Idempotent enough for a fresh instance; it skips collections that already exist.
(async () => {
  const H = { Authorization: 'Bearer ' + window.T, 'Content-Type': 'application/json' };
  const api = async (method, path, body) => {
    const r = await fetch(path, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
    const t = await r.text();
    if (!r.ok) throw new Error(method + ' ' + path + ' ' + r.status + ' ' + t.slice(0, 300));
    return t ? JSON.parse(t).data : null;
  };
  const log = [];
  const pk = { field: 'id', type: 'integer', meta: { hidden: true, readonly: true }, schema: { is_primary_key: true, has_auto_increment: true } };
  const str = (field, extra = {}) => ({ field, type: 'string', meta: { interface: 'input', width: 'half', ...extra.meta }, schema: { is_nullable: true, ...extra.schema } });
  const txt = (field, note) => ({ field, type: 'text', meta: { interface: 'input-multiline', note }, schema: {} });
  const date = (field) => ({ field, type: 'date', meta: { interface: 'datetime', width: 'half' }, schema: {} });
  const choice = (field, values, def, note) => ({
    field, type: 'string',
    meta: { interface: 'select-dropdown', width: 'half', note, options: { choices: values.map(([value, text]) => ({ value, text })) }, display: 'labels' },
    schema: { default_value: def, is_nullable: false }
  });
  const m2o = (field, note) => ({ field, type: 'integer', meta: { interface: 'select-dropdown-m2o', width: 'half', note, special: ['m2o'] }, schema: {} });
  const file = (field, note) => ({ field, type: 'uuid', meta: { interface: 'file', width: 'half', note, special: ['file'] }, schema: {} });
  const sortf = { field: 'sort', type: 'integer', meta: { hidden: true }, schema: {} };
  const created = { field: 'date_created', type: 'timestamp', meta: { special: ['date-created'], readonly: true, hidden: true }, schema: {} };

  const existing = (await api('GET', '/collections')).map(c => c.collection);
  const mk = async (collection, icon, note, fields, extraMeta = {}) => {
    if (existing.includes(collection)) { log.push('skip ' + collection); return; }
    await api('POST', '/collections', { collection, meta: { icon, note, ...extraMeta }, schema: {}, fields });
    log.push('created ' + collection);
  };

  const pubStatus = [['published', 'Published'], ['draft', 'Draft'], ['archived', 'Archived']];
  await mk('brands', 'storefront', 'Client brands shown in the public directory', [
    pk, choice('status', pubStatus, 'draft', 'Only Published brands appear on the website'),
    str('name', { schema: { is_nullable: false } }), str('slug', { meta: { note: 'Used in links, e.g. 1947-origins' }, schema: { is_unique: true } }),
    str('tagline'), file('logo', 'Put public images in the "Public" folder'), sortf, created
  ], { sort_field: 'sort', archive_field: 'status', archive_value: 'archived', unarchive_value: 'draft', display_template: '{{name}}' });

  await mk('products', 'inventory_2', 'Products belong to a brand; batches belong to a product', [
    pk, m2o('brand'), str('name', { schema: { is_nullable: false } }), str('sku'), str('pack_size'), str('category'),
    file('image', 'Pack image (Public folder)'), txt('description'), created
  ], { display_template: '{{name}} · {{pack_size}}' });

  await mk('batches', 'qr_code_2', 'One record per batch code. Draft → Submitted → Approved → Published', [
    pk, choice('status', [['draft', 'Draft'], ['submitted', 'Submitted for review'], ['changes_requested', 'Changes requested'], ['approved', 'Approved'], ['published', 'Published'], ['withdrawn', 'Withdrawn']], 'draft', 'Only Published (or Withdrawn, with its notice) is visible to consumers'),
    m2o('product'), str('code', { meta: { note: 'Exactly as printed on the pack (letters, numbers, leading zeros)' }, schema: { is_nullable: false } }),
    str('public_id', { meta: { note: 'Link id for QR codes, e.g. 1947-smr-26001' }, schema: { is_unique: true } }),
    str('origin_country'), str('destination_market'), date('packed_on'), date('best_before'), date('last_published'),
    txt('notice', 'Recall / withdrawal / example notice shown above the record'), created
  ], { display_template: '{{code}}' });

  await mk('stages', 'route', 'Supply-chain stages of a batch, in order', [
    pk, m2o('batch'), sortf, str('label', { schema: { is_nullable: false } }),
    choice('stage_type', [['sourcing', 'Sourcing'], ['manufacturing', 'Manufacturing'], ['testing', 'Testing'], ['export', 'Export'], ['import', 'Import'], ['distribution', 'Distribution'], ['trading', 'Trading'], ['custom', 'Custom']], 'custom'),
    str('organisation'), str('facility'), str('activity_date', { meta: { note: 'e.g. 01 Oct 2026' } }), str('visit_ref'),
    choice('info_source', [['onsite', 'On-site recorded'], ['document', 'Document reviewed'], ['brand', 'Brand supplied'], ['pending', 'Review pending']], 'pending', 'How this information was obtained'),
    txt('description', 'Consumer-facing stage description')
  ], { sort_field: 'sort', display_template: '{{label}}' });

  await mk('evidence', 'photo_library', 'Photos, documents and videos linked to a stage. Originals stay private.', [
    pk, choice('status', [['private', 'Private (not reviewed)'], ['approved', 'Approved public copy']], 'private', 'Only approved items with a public file are shown'),
    m2o('stage'), str('title', { schema: { is_nullable: false } }),
    choice('kind', [['photo', 'Photo'], ['document', 'Document / PDF'], ['video', 'Video']], 'photo'),
    file('public_file', 'Approved public copy (Public folder)'), file('original_file', 'Private original (never published)'),
    txt('caption'), str('captured_on'), str('captured_by'), str('location'), str('location_source'),
    txt('review_scope'), date('reviewed_on'), created
  ], { display_template: '{{title}}' });

  await mk('enquiries', 'mail', 'Messages from the website contact form', [
    pk, str('reference'), str('topic'), str('name'), str('email'), str('company'), str('batch'), txt('message'),
    choice('state', [['new', 'New'], ['in_progress', 'In progress'], ['closed', 'Closed']], 'new'), created
  ], { display_template: '{{name}} · {{topic}}' });

  // relations
  const rels = (await api('GET', '/relations')).map(r => r.collection + '.' + r.field);
  const rel = async (collection, field, related_collection, one_field) => {
    if (rels.includes(collection + '.' + field)) return;
    await api('POST', '/relations', { collection, field, related_collection, meta: one_field ? { one_field, sort_field: collection === 'stages' ? 'sort' : null } : {}, schema: { on_delete: related_collection === 'directus_files' ? 'SET NULL' : 'CASCADE' } });
    log.push('rel ' + collection + '.' + field);
  };
  await rel('brands', 'logo', 'directus_files');
  await rel('products', 'image', 'directus_files');
  await rel('evidence', 'public_file', 'directus_files');
  await rel('evidence', 'original_file', 'directus_files');
  // o2m alias fields
  const aliasField = async (collection, field) => {
    const f = (await api('GET', '/fields/' + collection)).map(x => x.field);
    if (f.includes(field)) return;
    await api('POST', '/fields/' + collection, { field, type: 'alias', meta: { special: ['o2m'], interface: 'list-o2m' } });
  };
  await aliasField('brands', 'products'); await rel('products', 'brand', 'brands', 'products');
  await aliasField('products', 'batches'); await rel('batches', 'product', 'products', 'batches');
  await aliasField('batches', 'stages'); await rel('stages', 'batch', 'batches', 'stages');
  await aliasField('stages', 'evidence'); await rel('evidence', 'stage', 'stages', 'evidence');

  // public folder
  let folders = await api('GET', '/folders?filter[name][_eq]=Public');
  const folder = folders[0] || await api('POST', '/folders', { name: 'Public' });
  // public policy permissions
  const pol = (await api('GET', '/policies?filter[name][_eq]=$t:public_label'))[0].id;
  const old = await api('GET', '/permissions?filter[policy][_eq]=' + pol + '&limit=-1');
  if (old.length) await fetch('/permissions', { method: 'DELETE', headers: H, body: JSON.stringify(old.map(p => p.id)) });
  const live = { _in: ['published', 'withdrawn'] };
  await api('POST', '/permissions', [
    { policy: pol, collection: 'brands', action: 'read', fields: ['id', 'name', 'slug', 'tagline', 'logo', 'sort', 'status'], permissions: { status: { _eq: 'published' } } },
    { policy: pol, collection: 'products', action: 'read', fields: ['id', 'brand', 'name', 'sku', 'pack_size', 'category', 'image', 'description'], permissions: { brand: { status: { _eq: 'published' } } } },
    { policy: pol, collection: 'batches', action: 'read', fields: ['id', 'status', 'product', 'code', 'public_id', 'origin_country', 'destination_market', 'packed_on', 'best_before', 'last_published', 'notice', 'stages'], permissions: { status: live } },
    { policy: pol, collection: 'stages', action: 'read', fields: ['id', 'batch', 'sort', 'label', 'stage_type', 'organisation', 'facility', 'activity_date', 'visit_ref', 'info_source', 'description', 'evidence'], permissions: { batch: { status: live } } },
    { policy: pol, collection: 'evidence', action: 'read', fields: ['id', 'status', 'stage', 'title', 'kind', 'public_file', 'caption', 'captured_on', 'captured_by', 'location', 'location_source', 'review_scope', 'reviewed_on'], permissions: { _and: [{ status: { _eq: 'approved' } }, { stage: { batch: { status: live } } }] } },
    { policy: pol, collection: 'directus_files', action: 'read', fields: ['id', 'title', 'type', 'width', 'height', 'filename_download', 'description'], permissions: { folder: { _eq: folder.id } } },
    { policy: pol, collection: 'enquiries', action: 'create', fields: ['topic', 'name', 'email', 'company', 'batch', 'message', 'reference'], permissions: {}, validation: { _and: [{ name: { _nnull: true } }, { email: { _nnull: true } }, { message: { _nnull: true } }] } }
  ]);
  log.push('public permissions set; folder ' + folder.id);
  await api('PATCH', '/settings', { project_name: 'Aadhiyon', project_descriptor: 'Operations workspace', project_color: '#224F40', default_language: 'en-GB' });
  window.SETUP_LOG = log; console.log(log); return log;
})();
