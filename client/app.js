// Aadhiyon public site: path routing + published records from the admin API (Directus).
const API = (document.querySelector('meta[name="aadhiyon-api"]')?.content || '').replace(/\/$/, '');
const ADMIN_URL = API + '/admin/';
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (v) => String(v || '').trim().toUpperCase();
const asset = (id, w) => id ? `${API}/assets/${encodeURIComponent(id)}${w ? `?width=${w}` : ''}` : '';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : (d || ''); };
const SOURCE = { onsite: 'On-site recorded', document: 'Document reviewed', brand: 'Brand supplied', pending: 'Review pending' };
const KIND = { photo: 'Photo', document: 'Document', video: 'Video' };
const ICON_DOC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>';
const ICON_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5L20 7"/></svg>';

async function api(path) {
  const r = await fetch(API + path, { credentials: 'omit', headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('api ' + r.status);
  return (await r.json()).data;
}

// ---------- routing
const STATIC = { '/': 'home', '/how-we-verify/': 'how-we-verify', '/contact/': 'contact', '/legal/': 'legal', '/staff/': 'staff' };
const TITLES = { home: 'Aadhiyon · We follow the product. You see the proof.', about: 'About Aadhiyon · Closer to the source', 'how-we-verify': 'How we verify · Aadhiyon', contact: 'Contact Aadhiyon', legal: 'Privacy, terms and accessibility · Aadhiyon', staff: 'Staff access · Aadhiyon', notfound: 'Not found · Aadhiyon' };
// Links from the earlier hash-based preview (#batch-demo-26001 etc.)
const LEGACY = { home: '/', about: '/', 'how-we-verify': '/how-we-verify/', contact: '/contact/', legal: '/legal/', staff: '/staff/', 'brand-1947-origins': '/brands/1947-origins/', 'batch-demo-26001': '/batch/demo-26001/', 'evidence-ev-demo-014': '/evidence/2/' };

function legacyRedirect() {
  if (location.pathname !== '/' || !location.hash) return false;
  const [id, anchor] = decodeURIComponent(location.hash.slice(1)).split('--');
  if (id === 'home' && anchor) return false;
  const p = LEGACY[id];
  if (!p) return false;
  history.replaceState(null, '', p + (anchor && STATIC[p] ? `#${id}--${anchor}` : ''));
  return true;
}

function match(path) {
  if (!path.endsWith('/')) path += '/';
  if (STATIC[path]) return { route: STATIC[path] };
  let m;
  if ((m = /^\/brands\/([a-z0-9-]+)\/$/.exec(path))) return { route: 'brand', id: m[1] };
  if ((m = /^\/batch\/([A-Za-z0-9-]+)\/$/.exec(path))) return { route: 'batch', id: m[1] };
  if ((m = /^\/evidence\/(\d+)\/$/.exec(path))) return { route: 'evidence', id: m[1] };
  return { route: 'notfound' };
}

let token = 0;
async function show() {
  legacyRedirect();
  if (/^\/about\/?$/.test(location.pathname)) history.replaceState(null, '', '/'); // About page removed
  const { route, id } = match(location.pathname);
  const sec = $(`section[data-route="${route}"]`);
  $$('section[data-route]').forEach((s) => { s.hidden = s !== sec; });
  $$('nav.main a').forEach((a) => {
    const h = a.getAttribute('href') || '';
    const cur = (route === 'how-we-verify' && h === '/how-we-verify/') ||
      (['home', 'brand', 'batch', 'evidence'].includes(route) && h === '/#home--brands');
    cur ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  $('[data-nav]')?.classList.remove('open');
  $('.menu-btn')?.setAttribute('aria-expanded', 'false');
  document.title = TITLES[route] || 'Aadhiyon';
  const t = ++token;
  if (route === 'brand' || route === 'batch' || route === 'evidence') {
    const view = $('[data-view]', sec);
    view.innerHTML = '<div class="wrap" style="padding-block:60px"><p class="small" role="status">Loading the record…</p></div>';
    try {
      const out = await ({ brand: renderBrand, batch: renderBatch, evidence: renderEvidence })[route](id);
      if (t !== token) return;
      if (!out) return notFound();
      view.innerHTML = out.html;
      document.title = out.title;
      init(view);
    } catch (e) {
      if (t !== token) return;
      view.innerHTML = '<div class="wrap" style="padding-block:60px"><h1 style="font-size:36px">We could not load this record.</h1><p class="lead">Please check your connection and try again.</p><button class="btn" type="button" data-retry>Try again</button></div>';
      $('[data-retry]', view).addEventListener('click', show);
    }
  }
  if (route === 'contact') prefillContact();
  const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (target && !target.closest('[hidden]')) target.scrollIntoView(); else window.scrollTo(0, 0);
}

function notFound() {
  $$('section[data-route]').forEach((s) => { s.hidden = s.dataset.route !== 'notfound'; });
  document.title = TITLES.notfound;
}

export function go(url) {
  history.pushState(null, '', url);
  show();
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || /\.[a-z0-9]+$/i.test(url.pathname)) return;
  if (url.pathname === location.pathname && url.search === location.search && url.hash) return; // same-page anchor
  e.preventDefault();
  go(url.pathname + url.search + url.hash);
});
window.addEventListener('popstate', show);

// ---------- home: brand directory
async function loadBrands() {
  const list = $('[data-brandlist]');
  if (!list) return;
  try {
    const brands = await api('/items/brands?fields=name,slug,tagline,logo&sort=sort,name&limit=200');
    list.innerHTML = brands.map((b) => `<li data-name="${esc(b.name)}"><a href="/brands/${esc(b.slug)}/"><div class="logo-box">${b.logo ? `<img src="${asset(b.logo, 240)}" alt="${esc(b.name)} logo">` : `<b>${esc(b.name)}</b>`}</div><span><b>${esc(b.name)}</b><span>${esc(b.tagline)}</span></span><span class="go" aria-hidden="true">↗</span></a></li>`).join('')
      || '<li class="small">No participating brands are listed yet.</li>';
  } catch {
    list.innerHTML = '<li class="small">We could not load the brand list. Please refresh the page.</li>';
  }
  list.removeAttribute('aria-busy');
}

function brandSearch() {
  const input = $('[data-brand-search]');
  const empty = $('[data-brand-empty]');
  if (!input) return;
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    let n = 0;
    $$('[data-brandlist] li[data-name]').forEach((li) => { const ok = !q || li.dataset.name.toLowerCase().includes(q); li.hidden = !ok; if (ok) n++; });
    empty.hidden = n > 0;
  });
}

// ---------- brand page + batch lookup
async function renderBrand(slug) {
  const [b] = await api(`/items/brands?filter[slug][_eq]=${encodeURIComponent(slug)}&fields=id,name,slug,tagline,logo&limit=1`);
  if (!b) return null;
  const products = await api(`/items/products?filter[brand][_eq]=${b.id}&fields=image&limit=1`);
  const pack = products[0]?.image;
  const logo = b.logo ? `<img src="${asset(b.logo, 240)}" alt="${esc(b.name)} logo">` : `<b>${esc(b.name)}</b>`;
  const id = 'brand';
  return {
    title: `${b.name} · Trace your product · Aadhiyon`,
    html: `<div class="wrap crumbs"><a href="/">Home</a> / <a href="/#home--brands">Participating brands</a> / ${esc(b.name)}</div>
<section style="padding-top:28px" class="lookup"><div class="wrap"><div class="eyebrow">Trace your product</div><h1>Your pack has a story.</h1><p class="lead">Enter the batch number to explore its journey and supporting evidence.</p>
<div class="split" style="margin-top:28px; align-items:stretch"><div class="card"><div class="brandhead"><div class="logo-box">${logo}</div><div><b>${esc(b.name)}</b><span class="small">${esc(b.tagline)}</span></div></div>
<form class="lookup-form" data-brand="${esc(b.id)}" novalidate><label for="${id}--batch">Batch / lot number</label><input id="${id}--batch" name="batch" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" aria-describedby="${id}--batch-hint ${id}--batch-err" placeholder="As printed on your pack"><p class="hint" id="${id}--batch-hint">Enter the code exactly as it appears on your pack.</p><p class="err" id="${id}--batch-err" role="alert"></p><div class="choices"></div><button class="btn forest full" type="submit">Find my product’s journey</button></form>
<p class="small" style="margin-top:14px">Your batch number helps us find the right product and its specific supply-chain record.</p><hr style="border:0;border-top:1px solid var(--line);margin:22px 0"><div class="adion"><img src="/img/adion.png" alt="" width="333" height="348"><p><b>Hi, I’m Aadhiyon.</b><br>Look near “Batch”, “Lot” or the manufacturing date. Keep any letters and leading zeros.<br><a href="#brand--faq">Need help finding your batch?</a></p></div></div>
<div class="packcard">${pack ? `<img src="${asset(pack, 400)}" alt="${esc(b.name)} pack">` : ''}<div class="codelabel" aria-label="Example of where the batch code appears">BATCH / LOT: <mark>XXXXX</mark><br>PACKED: DD MMM YYYY<br>BEST BEFORE: DD MMM YYYY</div><p class="small" style="margin:0">Where to find the code on a pack</p></div></div></div></section>
<section id="brand--faq"><div class="wrap"><div class="head2"><h2>A little help<br>before you begin.</h2><p>Records are specific to the brand, product and batch you select.</p></div><details class="faq"><summary>Where can I find the batch number?</summary><p>Look for “Batch”, “Lot” or a similar code near the manufacturing or best-before date. Enter the letters, numbers and leading zeros exactly as printed.</p></details><details class="faq"><summary>What if my batch is not listed?</summary><p>Check that you selected the correct brand and entered the full code. If you still cannot find it, contact Aadhiyon with the brand, product and batch number.</p></details><details class="faq"><summary>Does a record mean every stage was inspected?</summary><p>Each stage shows how its information was obtained. “On-site recorded” indicates an Aadhiyon visit for the stated scope; other stages may rely on reviewed documents or brand-supplied information.</p></details></div></section>`,
  };
}

function lookupForm(root) {
  const form = $('form.lookup-form', root);
  if (!form) return;
  const input = $('input[name=batch]', form), err = $('.err', form), choices = $('.choices', form), btn = $('button', form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    choices.innerHTML = '';
    const code = norm(input.value);
    const fail = (msg) => { err.textContent = msg; input.setAttribute('aria-invalid', 'true'); input.focus(); };
    if (!code) return fail('Enter the batch number printed on your pack.');
    if (!/^[A-Z0-9][A-Z0-9 ./_-]*$/.test(code)) return fail('Use only the letters, numbers and dashes printed on your pack.');
    btn.disabled = true;
    try {
      const rows = await api(`/items/batches?filter[product][brand][_eq]=${encodeURIComponent(form.dataset.brand)}&filter[code][_icontains]=${encodeURIComponent(code)}&fields=code,public_id,status,product.name,product.pack_size&limit=50`);
      const hits = rows.filter((r) => norm(r.code) === code);
      if (!hits.length) return fail('We could not find a published record for this brand and batch. Check the code or contact support.');
      input.removeAttribute('aria-invalid');
      err.textContent = '';
      if (hits.length === 1) return go(`/batch/${hits[0].public_id}/`);
      err.textContent = 'This batch code appears on more than one product. Choose the product and pack size shown on your packaging.';
      choices.innerHTML = hits.map((h) => `<a href="/batch/${esc(h.public_id)}/"><span>${esc(h.product?.name)} · ${esc(h.product?.pack_size)}</span><span aria-hidden="true">→</span></a>`).join('');
    } catch {
      fail('We could not check this code right now. Please try again.');
    } finally {
      btn.disabled = false;
    }
  });
}

// ---------- batch record
const BATCH_FIELDS = 'code,public_id,status,origin_country,destination_market,packed_on,best_before,last_published,notice,product.name,product.pack_size,product.category,product.image,product.brand.name,product.brand.slug,stages.id,stages.sort,stages.label,stages.organisation,stages.facility,stages.activity_date,stages.visit_ref,stages.info_source,stages.description,stages.evidence.id,stages.evidence.title,stages.evidence.kind,stages.evidence.public_file,stages.evidence.caption,stages.evidence.captured_on,stages.evidence.captured_by';

function docItem(ev, prefix = '') {
  const inner = `${ICON_DOC}<div><b>${esc(ev.title)}</b><span>${esc([prefix, KIND[ev.kind], ev.caption].filter(Boolean).join(' · '))}</span></div>`;
  return ev.public_file ? `<a class="doc" href="${asset(ev.public_file)}" target="_blank" rel="noopener">${inner}</a>` : `<div class="doc">${inner}</div>`;
}

async function renderBatch(pid) {
  const [b] = await api(`/items/batches?filter[public_id][_eq]=${encodeURIComponent(pid)}&fields=${BATCH_FIELDS}&deep[stages][_sort]=sort&limit=1`);
  if (!b) return null;
  const p = b.product || {}, brand = p.brand || {};
  const stages = (b.stages || []).slice().sort((x, y) => (x.sort ?? 0) - (y.sort ?? 0));
  const onsite = stages.filter((s) => s.info_source === 'onsite').length;
  const pct = stages.length ? Math.round((onsite / stages.length) * 100) : 0;
  const withdrawn = b.status === 'withdrawn';
  const allDocs = [];
  const stageHtml = stages.map((s, i) => {
    const ev = s.evidence || [];
    const photos = ev.filter((e) => e.kind === 'photo' && e.public_file);
    const docs = ev.filter((e) => !(e.kind === 'photo' && e.public_file));
    docs.forEach((d) => allDocs.push([s.label, d]));
    const src = SOURCE[s.info_source] || SOURCE.pending;
    const media = photos.length ? `<div class="media"><figure><a href="/evidence/${photos[0].id}/" aria-label="Open the ${esc(photos[0].title)} evidence record"><img src="${asset(photos[0].public_file, 900)}" alt="${esc(photos[0].title)}" loading="lazy"></a><figcaption class="tag"><span>${esc([photos[0].title, photos[0].captured_on].filter(Boolean).join(' · '))}</span></figcaption></figure><div class="docs">${docs.map((d) => docItem(d)).join('')}</div></div>`
      : docs.length ? `<div class="docs">${docs.map((d) => docItem(d)).join('')}</div>` : '<p class="small">No supporting files are published for this stage.</p>';
    const foot = photos.length ? `<span>${esc(['Captured by: ' + (photos[0].captured_by || 'Aadhiyon executive'), s.visit_ref ? 'Visit ' + s.visit_ref : ''].filter(Boolean).join(' · '))}</span><a href="/evidence/${photos[0].id}/">View stage evidence ↗</a>` : `<span>Information source: ${esc(src)}</span>`;
    return `<details class="stage"><summary><span class="num">${String(i + 1).padStart(2, '0')}</span><span><b>${esc(s.label)}</b><small>${esc([s.organisation, s.facility].filter(Boolean).join(' · '))}</small></span><span class="pill ${esc(s.info_source || 'pending')}">${esc(src)}</span></summary><div class="stagebody">${s.description ? `<p>${esc(s.description)}</p>` : ''}${media}<div class="stagefoot">${foot}</div></div></details>`;
  }).join('');
  const t = (k) => `batch--${k}`;
  return {
    title: `${p.name || 'Batch'} · Batch ${b.code} · Aadhiyon`,
    html: `<div class="wrap crumbs"><a href="/">Home</a> / <a href="/brands/${esc(brand.slug)}/">${esc(brand.name)}</a> / ${esc(p.name)} / ${esc(b.code)}</div>
${b.notice ? `<div class="wrap"><p class="demo-note" role="${withdrawn ? 'alert' : 'note'}">${withdrawn ? '<b>This batch has been withdrawn.</b> ' : ''}${esc(b.notice)}</p></div>` : withdrawn ? '<div class="wrap"><p class="demo-note" role="alert"><b>This batch has been withdrawn.</b></p></div>' : ''}
<section style="padding-top:8px"><div class="wrap"><div class="batchhead"><div class="packcard">${p.image ? `<img src="${asset(p.image, 400)}" alt="${esc(brand.name)} ${esc(p.name)} pack">` : ''}</div><div><div class="row" style="justify-content:space-between"><div class="eyebrow" style="margin:0">${esc(brand.name)}</div><span class="pill ${withdrawn ? 'pending' : 'public'}">${withdrawn ? 'Withdrawn batch' : 'Public batch record'}</span></div><h1 style="font-size:clamp(32px,4vw,44px);margin-top:14px">${esc(p.name)}</h1><p style="font-size:20px;color:var(--muted)">${esc(p.pack_size)} · Batch <b style="color:var(--charcoal)">${esc(b.code)}</b></p>${b.origin_country && b.destination_market ? `<p style="color:var(--muted)">Follow this batch from its origin in ${esc(b.origin_country)} to its destination in ${esc(b.destination_market)}. Open a stage to see who was involved and what was recorded.</p>` : ''}<div class="facts"><div><span>Country of origin</span><b>${esc(b.origin_country || '—')}</b></div><div><span>Packed on</span><b>${esc(fmtDate(b.packed_on) || '—')}</b></div><div><span>Best before</span><b>${esc(fmtDate(b.best_before) || '—')}</b></div><div><span>Last published</span><b>${esc(fmtDate(b.last_published) || '—')}</b></div></div></div></div>
<div class="tabs" role="tablist" aria-label="Batch record"><button role="tab" id="${t('t-journey')}" aria-controls="${t('p-journey')}" aria-selected="true">Supply-chain journey</button><button role="tab" id="${t('t-details')}" aria-controls="${t('p-details')}" aria-selected="false" tabindex="-1">Product details</button><button role="tab" id="${t('t-docs')}" aria-controls="${t('p-docs')}" aria-selected="false" tabindex="-1">Documents &amp; media</button></div>
<div id="${t('p-journey')}" role="tabpanel" aria-labelledby="${t('t-journey')}"><div class="journey"><aside><div class="card coverage"><div class="eyebrow">Evidence coverage</div><p style="margin:0"><span class="big">${onsite} of ${stages.length}</span> stages</p><p class="small" style="margin:6px 0 0">have on-site inspection records.</p><div class="bar" role="img" aria-label="${onsite} of ${stages.length} stages on-site recorded"><i style="width:${pct}%"></i></div><p class="small">Other stages use reviewed documents or brand-supplied information, as labelled.</p><ul><li>${ICON_CHECK}Photos &amp; video linked to the visit</li><li>${ICON_CHECK}Location and capture details</li><li>${ICON_CHECK}Stage-specific supporting documents</li></ul><a href="/how-we-verify/#how-we-verify--labels" style="font-weight:700;font-size:14px">What these labels mean ↗</a></div><div class="guide adion"><img src="/img/adion.png" alt="" width="333" height="348"><p><b>Follow me through the journey.</b><br>Tap any stage to see the evidence behind it.</p></div></aside>
<div class="stages">${stageHtml || '<p class="small">No stages are published for this batch yet.</p>'}<p class="small">A batch record shows the evidence available and the scope of each review. It is not a blanket guarantee of authenticity, safety or sustainability.</p><div class="row" style="justify-content:space-between;margin-top:8px"><span style="color:var(--muted)">Something does not look right?</span><a class="btn" href="/contact/?topic=concern&amp;batch=${encodeURIComponent(b.code)}">Report a concern</a></div></div></div></div>
<div id="${t('p-details')}" role="tabpanel" aria-labelledby="${t('t-details')}" hidden><div class="card" style="max-width:640px"><dl class="kv"><dt>Product</dt><dd>${esc(p.name)}</dd><dt>Pack size</dt><dd>${esc(p.pack_size || '—')}</dd><dt>Category</dt><dd>${esc(p.category || '—')}</dd><dt>Country of origin</dt><dd>${esc(b.origin_country || '—')}</dd><dt>Destination market</dt><dd>${esc(b.destination_market || '—')}</dd></dl></div></div>
<div id="${t('p-docs')}" role="tabpanel" aria-labelledby="${t('t-docs')}" hidden>${allDocs.length ? `<div class="grid3">${allDocs.map(([label, d]) => docItem(d, label)).join('')}</div>` : '<p class="small">No documents are published for this batch yet.</p>'}<p class="small" style="margin-top:16px">Only approved public copies are shown. Original files stay private.</p></div></div></section>`,
  };
}

// ---------- evidence record
async function renderEvidence(id) {
  const ev = await api(`/items/evidence/${encodeURIComponent(id)}?fields=id,title,kind,public_file,caption,captured_on,captured_by,location,location_source,review_scope,reviewed_on,stage.label,stage.facility,stage.organisation,stage.info_source,stage.evidence.id,stage.evidence.title,stage.evidence.kind,stage.evidence.public_file,stage.evidence.caption,stage.batch.code,stage.batch.public_id,stage.batch.product.brand.name,stage.batch.product.brand.slug`).catch((e) => { if (/40[34]/.test(e.message)) return null; throw e; });
  if (!ev) return null;
  const st = ev.stage || {}, b = st.batch || {}, brand = b.product?.brand || {};
  const others = (st.evidence || []).filter((x) => x.id !== ev.id);
  const isPhoto = ev.kind === 'photo' && ev.public_file;
  const src = st.info_source === 'onsite' ? 'On-site captured' : SOURCE[st.info_source] || SOURCE.pending;
  const kv = [['Batch', b.code], ['Stage', st.label], ['Facility', [st.organisation, st.facility].filter(Boolean).join(' · ')], ['Captured by', ev.captured_by], ['Captured on', ev.captured_on], ['Location', ev.location], ['Location source', ev.location_source], ['Review scope', ev.review_scope], ['Reviewed on', fmtDate(ev.reviewed_on)], ['Visibility', 'Approved public copy']].filter(([, v]) => v);
  return {
    title: `${ev.title} · ${b.code} · Aadhiyon`,
    html: `<div class="wrap crumbs"><a href="/brands/${esc(brand.slug)}/">${esc(brand.name)}</a> / <a href="/batch/${esc(b.public_id)}/">${esc(b.code)}</a> / ${esc(st.label)} / Evidence</div>
<section style="padding-top:28px"><div class="wrap"><div class="eyebrow">${esc(src)} record</div><h1 style="font-size:clamp(34px,4.4vw,52px)">${esc(ev.title)}</h1>${ev.caption ? `<p class="lead">${esc(ev.caption)}</p>` : ''}
<div class="split ev" style="margin-top:24px"><div>${isPhoto ? `<figure><img src="${asset(ev.public_file, 1400)}" alt="${esc(ev.title)}"></figure>` : ev.public_file ? docItem(ev) : '<div class="describe"><b>No public file</b>A public copy of this record has not been published.</div>'}</div>
<aside class="card"><div class="eyebrow">Evidence / ${esc(String(ev.id).padStart(3, '0'))}</div><h2 style="font-size:26px">${esc(ev.title)}</h2><span class="pill ${esc(st.info_source || 'pending')}">${esc(src)}</span><dl class="kv" style="margin-top:14px">${kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl><p class="small" style="margin-top:14px">GPS metadata supports a record; it does not independently prove where or when an event occurred.</p><a class="btn" href="/batch/${esc(b.public_id)}/">Back to batch</a></aside></div></div></section>
${others.length ? `<section style="padding-top:0"><div class="wrap"><div class="head2"><h2>Related records.</h2><p>Linked to the same stage and facility.</p></div><div class="grid3">${others.map((o) => o.kind === 'photo' && o.public_file ? `<a class="doc" href="/evidence/${o.id}/">${ICON_DOC}<div><b>${esc(o.title)}</b><span>Photo</span></div></a>` : docItem(o)).join('')}</div></div></section>` : ''}`,
  };
}

// ---------- shared widgets
function tabs(root) {
  $$('[role=tablist]', root).forEach((list) => {
    const all = $$('[role=tab]', list);
    const select = (tab) => all.forEach((x) => { const on = x === tab; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute('aria-controls')).hidden = !on; });
    all.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const n = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
        n.focus(); select(n);
      });
    });
  });
  const firstPhoto = $('details.stage .media', root);
  if (firstPhoto) firstPhoto.closest('details').open = true;
}

function init(root) { lookupForm(root); tabs(root); }

function menu() {
  const btn = $('.menu-btn'), nav = $('[data-nav]');
  btn?.addEventListener('click', () => { const open = nav.classList.toggle('open'); btn.setAttribute('aria-expanded', String(open)); });
}

// ---------- contact form
function prefillContact() {
  const f = $('form.enquiry');
  const q = new URLSearchParams(location.search);
  if (q.get('topic') && [...f.topic.options].some((o) => o.value === q.get('topic'))) f.topic.value = q.get('topic');
  if (q.has('batch')) f.batch.value = q.get('batch');
}

function reference() {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const rnd = crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(6, '0').slice(-6);
  return `ENQ-${ymd}-${rnd}`;
}

function enquiry() {
  const f = $('form.enquiry');
  if (!f) return;
  const note = $('.notice', f), btn = $('button[type=submit]', f);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    let first = null;
    $$('[required]', f).forEach((el) => {
      const v = el.value.trim();
      const bad = !v || (el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v));
      el.setAttribute('aria-invalid', String(bad));
      const m = document.getElementById(el.getAttribute('aria-describedby'));
      if (m) m.textContent = bad ? (el.type === 'email' ? 'Enter a valid email address.' : 'This field is required.') : '';
      if (bad && !first) first = el;
    });
    if (first) return first.focus();
    const ref = reference();
    const body = Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v).trim()]));
    body.reference = ref;
    note.className = 'notice warn';
    note.textContent = 'Sending…';
    btn.disabled = true;
    try {
      const r = await fetch(`${API}/items/enquiries`, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(String(r.status));
      note.textContent = `Thank you. Your enquiry has been received. Your reference is ${ref}.`;
      f.reset();
    } catch {
      note.textContent = 'We could not send your enquiry. Please try again. Your entries have been kept.';
    } finally {
      btn.disabled = false;
    }
  });
}

// ---------- start
$$('[data-admin-link]').forEach((a) => { a.href = ADMIN_URL; });
$$('a[data-q]').forEach((a) => { a.href = a.getAttribute('href').split('?')[0] + a.dataset.q; a.removeAttribute('data-q'); });
menu();
brandSearch();
enquiry();
loadBrands();
show();
