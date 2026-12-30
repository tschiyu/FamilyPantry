'use strict';
const P = Pantry,
  $ = (s) => document.querySelector(s),
  app = $('#app'),
  sheet = $('#sheet');
const icons = {
  home: 'M3 10 12 3l9 7M5 9v12h5v-7h4v7h5V9',
  sun: 'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0',
  moon: 'M20 16a9 9 0 0 1-12-12 9 9 0 1 0 12 12z',
  pot: 'M2 9h20M4 9v7q0 4 4 4h8q4 0 4-4V9M5 6q7-3 14 0M11 3h2M10 13l2 2 2-2',
  search: 'M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  user: 'M20 21v-2a8 6 0 0 0-16 0v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  fridge: 'M5 5q0-3 3-3h8q3 0 3 3v14q0 3-3 3H8q-3 0-3-3zM5 10h14M9 6v1M9 13v3',
  basket: 'M2 9h20l-3 12H5zM6 9l5-7M18 9l-5-7M9 13v4M15 13v4',
  plus: 'M4 12h16M12 4v16',
  book: 'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15',
  knife: 'M15 6 3 18l-1 4q7-1 12-6l4-5-4-4M16 5l3-3q3-1 3 3l-4 4',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  close: 'M6 6l12 12M18 6 6 18',
  minus: 'M5 12h14',
  sort: 'M4 6h16M4 12h11M4 18h6',
  snow: 'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4M18 19l-1-4 4-1M6 19l1-4-4-1M21 10l-4-1 1-4',
  box: 'M3 7l9-4 9 4v11l-9 4-9-4zM3 7l9 4 9-4M12 11v11',
  drop: 'M12 2Q5 11 5 15a7 7 0 1 0 14 0Q19 11 12 2z',
  copy: 'M9 9h12v13H9zM15 5V2H3v14h2',
  down: 'M7 10l5 5 5-5',
};
const I = (k) => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>`;
const E = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const btn = (a, t, c = '', label = '') =>
  `<button type="button" data-a="${E(a)}" class="${c}" ${label ? `aria-label="${E(label)}"` : ''}>${t}</button>`;
const primary = (a, t) => btn(a, t, 'primary'),
  submit = (t) => `<button class="primary" type="submit">${t}</button>`;
const field = (label, name, value = '', opts = '') =>
  `<label>${label}<input name="${name}" value="${E(value)}" ${opts}></label>`;
const num = (label, n, v, min = 0, max = 999999) =>
  field(label, n, v, `required type="number" inputmode="numeric" min="${min}" max="${max}"`);
const category = (v = 0) =>
  `<label>存放分類<select name="cat">${P.cats.map((c, i) => `<option value="${i}" ${v === i ? 'selected' : ''}>${c}</option>`).join('')}</select></label>`;
const exp = (v) => field('有效日期（選填）', 'expiry', v, 'type="date"');
const nameInput = (v) => field('品名', 'name', v, 'required maxlength="60" placeholder="例如：雞胸肉"');

// Only the local demo uses this store. Do not cache family records across sign-outs.
let memoryOnly = false;
const store = (() => {
  try {
    localStorage.setItem('pantry-test', '1');
    localStorage.removeItem('pantry-test');
    return localStorage;
  } catch {
    memoryOnly = true;
    const values = new Map();
    return { getItem: (k) => values.get(k), setItem: (k, v) => values.set(k, v) };
  }
})();
const localKey = 'daily-pantry.v1',
  client = CONFIG.url
    ? supabase.createClient(CONFIG.url, CONFIG.key, {
        auth: { storageKey: `pantry-${CONFIG.url.split('.')[0].slice(8)}` },
      })
    : null;
let doc,
  home,
  user,
  busy = false,
  checking = false,
  stamp = 0,
  noticeTimer,
  renderedDay = null,
  tab = 5,
  cat = -1,
  query = '',
  search = false,
  soon = false,
  byDate = false,
  mergeStock = true,
  locationFilter = '',
  failed = false,
  formHandler,
  actions = {},
  recent = {},
  filters = defaults();
const goTop = () => scrollTo(0, 0);
function toast(t) {
  if (sheet.open) {
    let hint = sheet.querySelector('.error');
    if (hint) {
      hint.textContent = t;
      return;
    }
  }
  const n = $('#toast');
  n.textContent = t;
  n.classList.add('show');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => n.classList.remove('show'), 3400);
}
function close() {
  sheet.close();
  sheet.innerHTML = '';
  formHandler = null;
  actions = {};
}
function modal(title, html, onSubmit, links = {}) {
  actions = links;
  formHandler = onSubmit;
  sheet.innerHTML = `<div class="top"><h2 id="sheetTitle">${E(title)}</h2>${btn('close', I('close'), 'round', '關閉')}</div>${onSubmit ? `<form>${html}</form>` : html}<div role="alert" class="error"></div>`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
function ask(title, text, fn) {
  modal(title, `<p>${E(text)}</p>${primary('confirm', '確定')}${btn('close', '取消', 'wide')}`, null, {
    confirm: fn,
  });
}
function showError(err) {
  let s = err.message || String(err);
  const map = {
    stale_revision: '家人剛更新了資料，本次操作未儲存。已重新讀取，請再試一次。',
    invalid_invite: '邀請碼無效、已用過或已逾時。',
    owner_only: '僅限家庭管理員。',
    no_family: '已離開家庭，請重新加入。',
    'Invalid login credentials': '信箱或密碼錯誤。',
    'Email not confirmed': '請先點選信箱中的驗證連結。',
    'Failed to fetch': '連線失敗，請確認網路並重新整理。',
    'Email rate limit exceeded': '寄信次數超過限制，請稍後再試。',
    invalid_data: '資料格式有誤或容量超出上限。',
  };
  let msg = map[s] || s;
  if (sheet.open && sheet.querySelector('.error')) sheet.querySelector('.error').textContent = msg;
  else toast(msg);
}
async function run(fn) {
  if (busy) return;
  busy = true;
  document.body.classList.add('busy');
  try {
    await fn();
  } catch (e) {
    if (['stale_revision', 'no_family'].includes(e.message)) {
      close();
      try {
        await sync(true);
      } catch {
        failed = true;
        render();
      }
    }
    showError(e);
  } finally {
    busy = false;
    document.body.classList.remove('busy');
  }
}
function local() {
  recent = {};
  home = null;
  user = null;
  const raw = store.getItem(localKey);
  doc = raw ? JSON.parse(raw) : P.demo();
  if (!P.valid(doc)) throw Error('本機資料格式有誤，請確認備份。');
  store.setItem(localKey, JSON.stringify(doc));
  tab = 5;
  filters = { ...defaults(), ...P.kitchen(doc).defaults };
  app.innerHTML = '';
  render();
  if (memoryOnly) toast('此環境只能暫存，請在關閉前匯出。');
}
function accept(h) {
  if (h.home && !P.valid(h.doc)) throw Error('家庭資料格式不相容，請重新載入最新版。');
  if (
    home?.home !== h.home ||
    JSON.stringify(doc?.kitchen?.defaults) !== JSON.stringify(h.doc?.kitchen?.defaults)
  ) {
    if (home?.home !== h.home) { recent = {}; tab = 5; reset(); }
    filters = { ...defaults(), ...P.kitchen(h.doc).defaults };
    app.innerHTML = '';
  }
  home = h;
  doc = h.doc;
  failed = false;
  stamp++;
  render();
}
async function rpc(action, p = {}) {
  const { data, error } = await client.rpc('pantry', {
    action,
    payload: { home: home?.home, rev: home?.rev, ...p },
  });
  if (error) throw error;
  return data;
}
async function sync(force = false) {
  if (
    !user ||
    (!force &&
      (busy ||
        checking ||
        sheet.open ||
        document.hidden ||
        $('#pack') ||
        $('#query') === document.activeElement))
  )
    return;
  const before = stamp;
  checking = true;
  try {
    let h = await rpc('read', force ? { rev: null } : {});
    if (before !== stamp || !user || (!force && (busy || sheet.open))) return;
    if (!h.same) {
      if (h.home || home?.home || force) accept(h);
    } else if (failed) {
      failed = false;
      render();
    }
  } catch (e) {
    if (!failed) {
      failed = true;
      render();
    }
    if (force) throw e;
  } finally {
    checking = false;
  }
}
async function change(action, p, msg) {
  const actor = user?.id;
  const h = await rpc(action, p);
  if (!user || user.id !== actor) return;
  close();
  accept(h);
  if (msg) toast(msg);
}
async function save(label, fn, undo = false) {
  const next = structuredClone(doc);
  fn(next);
  if (undo) delete next.undoStock;
  else P.prepareUndo(doc, next, label);
  const author = home?.members?.find((x) => x.uid === user?.id)?.nick || '本機';
  next.log = [
    `${new Date().toLocaleString('zh-TW', { hour12: false })} · ${author}　${label}`,
    ...next.log,
  ].slice(0, 30);
  if (!P.valid(next)) throw Error('請檢查品名、數量或備份內容。');
  if (user) await change('save', { doc: next });
  else {
    if (JSON.stringify(doc) !== store.getItem(localKey)) {
      close();
      local();
      throw Error('另一個分頁已更新，請重新操作。');
    }
    store.setItem(localKey, JSON.stringify(next));
    if (JSON.stringify(doc?.kitchen?.defaults) !== JSON.stringify(next.kitchen?.defaults)) {
      filters = { ...defaults(), ...P.kitchen(next).defaults };
      app.innerHTML = '';
    }
    doc = next;
    close();
    render();
  }
  toast(label);
}
const total = (x) => {
  if (x.packSize) return x.qty * x.packSize + ' ' + x.packUnit;
  const n = x.grams * x.qty;
  return n ? `約 ${n >= 1000 ? +(n / 1000).toFixed(3) + ' 公斤' : n + ' 克'}` : '';
};
function picture(x) {
  const image = doc && P.customImage(doc, x.name);
  if (image) return `<img class="food customFood" alt="" src="${E(image)}">`;
  let i = P.photo(x.name);
  return i < 0
    ? `<span class="food fallback">${I(['snow', 'fridge', 'box', 'drop', 'basket'][x.cat])}</span>`
    : `<span class="food" style="background-position:${((i % 4) * 100) / 3}% ${(Math.floor(i / 4) * 100) / 3}%"></span>`;
}
function row(x) {
  let n = P.left(x),
    warn = x.qty && n <= doc.days,
    when = n < 0 ? '已過期' : n === 0 ? '今天到期' : n === 1 ? '明天到期' : `${n} 天後到期`;
  let info =
    [total(x), x.location, x.qty && x.opened, x.note, x.expiry ? x.expiry : '']
      .filter(Boolean)
      .join(' · ') || P.cats[x.cat];
  return `<div class="row">${btn('edit:' + x.id, `${picture(x)}<span><strong>${E(x.name)}</strong><small>${E(info)}</small>${reservedLabel(x)}${warn ? `<em class="${n < 0 ? 'red' : ''}">${when}</em>` : ''}${x.qty <= x.low ? `<em>${x.qty ? '快用完' : '已用完'}</em>` : ''}</span>`, 'item')}
 ${x.toggle ? btn('toggle:' + x.id, x.qty ? '有' : '沒有', 'pill') : `<div class="count">${btn('minus:' + x.id, I('minus'), 'round', '減少' + x.name)}<b>${x.qty} ${E(x.unit)}</b>${btn('plus:' + x.id, I('plus'), 'round', '增加' + x.name)}</div>`}</div>`;
}
const due = (x) => x.qty > 0 && P.left(x) <= doc.days;
function statusSelect(v = '') {
  return (
    '<label>開封狀態<select name="opened"><option value="">未記錄</option>' +
    P.openStates
      .map((t) => '<option ' + (v === t ? 'selected' : '') + '>' + E(t) + '</option>')
      .join('') +
    '</select></label>'
  );
}
function locationField(v = '') {
  const values = [...new Set(doc.items.map((x) => x.location).filter(Boolean))].sort();
  return (
    field(
      '儲存位置（選填）',
      'location',
      v,
      'maxlength="60" list="locations" placeholder="例如 冷凍庫上層"',
    ) +
    '<datalist id="locations">' +
    values.map((t) => '<option value="' + E(t) + '">').join('') +
    '</datalist>'
  );
}
function stockFields(x) {
  const common = P.stockInfo(doc).common.some((t) => P.stockGroup(t) === P.stockGroup(x)),
    image = P.customImage(doc, x.name);
  return (
    '<div class="stockMeta">' +
    locationField(x.location || '') +
    statusSelect(x.opened || '') +
    '</div>' +
    '<label class="check"><input type="checkbox" name="common" ' +
    (common ? 'checked' : '') +
    '>加入常用食材</label>' +
    '<details class="advanced"><summary>食材照片' +
    (image ? ' · 已設定' : '') +
    '</summary>' +
    (image
      ? '<img class="photoPreview" alt="自訂照片" src="' +
        E(image) +
        '"><label class="check"><input name="removePhoto" type="checkbox">移除同名食材的自訂照片</label>'
      : '') +
    '<label>從手機相簿選擇<input id="foodPhoto" type="file" accept="image/jpeg,image/png,image/webp"></label><small>自動縮小後全家共用，同名食材使用同一張照片。最多 30 張。</small></details>'
  );
}
async function shrinkPhoto(file) {
  if (!file || file.size > 15000000 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw Error('請選擇 15 MB 以內的 JPG、PNG 或 WebP 圖片。');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    for (const n of [192, 160, 128, 96, 64]) {
      const r = Math.min(1, n / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * r));
      canvas.height = Math.max(1, Math.round(img.height * r));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const q of [0.75, 0.55, 0.4]) {
        const data = canvas.toDataURL('image/jpeg', q);
        if (data.length <= 16000) return data;
      }
    }
    throw Error('圖片太大，請改選其他照片。');
  } finally {
    URL.revokeObjectURL(url);
  }
}
function batchEntry(initial = { text: '', cat: Math.max(cat, 0), location: '', expiry: '' }) {
  modal(
    '批次新增庫存',
    `<p>一行一樣，品名後可加數量和單位。</p>
    <label>貼上食材<textarea required name="text" rows="7" maxlength="7000" placeholder="鮭魚 2 塊&#10;雞蛋 1 盒&#10;青蔥&#10;牛奶 1 瓶">${E(initial.text)}</textarea></label>
    <small>未填數量時，預設記成「有」。此處每行建立獨立批次。</small>
    ${category(+initial.cat)}${locationField(initial.location)}${exp(initial.expiry)}
    ${submit('預覽新增內容')}`,
    (v) => {
      const items = P.parseBatch(v.text, +v.cat, v.location);
      items.forEach((x) => (x.expiry = v.expiry));
      batchPreview(items, v);
    },
  );
}
function batchPreview(items, input) {
  modal(
    '確認新增 ' + items.length + ' 項',
    `<p>每筆都可選擇自己的分類。效期與位置沿用上一步設定，之後可分批編輯。</p>
    ${items
      .map(
        (
          x,
          i,
        ) => `<div class="batchLine"><span><strong>${E(x.name)}</strong><small>${x.toggle ? '有' : x.qty + ' ' + E(x.unit)}${x.expiry ? ' · ' + E(x.expiry) : ''}</small></span>
      <select aria-label="${E(x.name)} 分類" name="cat${i}">${P.cats.map((c, j) => `<option value="${j}" ${j === x.cat ? 'selected' : ''}>${c}</option>`).join('')}</select></div>`,
      )
      .join('')}
    ${submit('確認全部入庫')}${btn('batchBack', '返回修改', 'wide')}`,
    (v) =>
      save('批次新增 ' + items.length + ' 項庫存', (d) => {
        items.forEach((x, i) => (x.cat = +v['cat' + i]));
        d.items.unshift(...items);
        reset();
        tab = 0;
      }),
    { batchBack: () => batchEntry(input) },
  );
}
function commonFoods() {
  const list = P.stockInfo(doc).common,
    links = {};
  list.forEach((x, i) => {
    links['useCommon' + i] = () => edit(null, false, x);
    links['dropCommon' + i] = () =>
      ask('移除常用食材', '移除「' + x.name + '」的常用捷徑？庫存不會刪除。', async () => {
        await save('移除常用 ' + x.name, (d) => P.setCommon(d, x, false));
        commonFoods();
      });
  });
  modal(
    '常用食材',
    `<p>在新增或編輯庫存時勾選「加入常用食材」。下次直接選擇即可新增。</p>
    ${list.map((x, i) => `<div class="batchLine">${btn('useCommon' + i, `${picture(x)}<span><strong>${E(x.name)}</strong><small>${P.cats[x.cat]}${x.location ? ' · ' + E(x.location) : ''}</small></span>`, 'item')}${btn('dropCommon' + i, '移除', 'link')}</div>`).join('') || '<div class="lightNote">目前沒有常用食材。</div>'}
    ${primary('add', '＋ 新增食材')}`,
    null,
    links,
  );
}
function photosList() {
  const photos = P.stockInfo(doc).photos,
    links = {};
  photos.forEach(([key, image], i) => {
    links['removeImg' + i] = () =>
      ask('移除照片', '確定移除「' + key + '」的同名食材照片？', async () => {
        await save('移除照片 ' + key, (d) => P.setImage(d, key, ''));
        photosList();
      });
  });
  modal(
    '食材照片',
    `<p>已使用 ${photos.length} / 30 張。從庫存編輯頁替食材設定新照片。</p>
 ${photos.map(([key, image], i) => `<div class="batchLine"><div class="item"><img class="food customFood" alt="" src="${E(image)}"><span><strong>${E(doc.items.find((t) => P.normalize(t.name) === key)?.name || key)}</strong></span></div>${btn('removeImg' + i, '移除', 'danger')}</div>`).join('') || '<p>尚未設定自訂照片。</p>'}`,
    null,
    links,
  );
}
function visibleStock() {
  return doc.items.filter(
    (x) =>
      (cat < 0 || x.cat === cat) &&
      (!soon || due(x)) &&
      (!locationFilter || x.location === locationFilter) &&
      (x.name + ' ' + x.note + ' ' + (x.location || '') + ' ' + P.cats[x.cat])
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
}
function batchGroup(id) {
  const x = doc.items.find((t) => t.id === id);
  if (!x) return toast('該批次已不存在。');
  const all = P.groupStock(doc.items).find((g) => P.stockGroup(g[0]) === P.stockGroup(x));
  modal(
    x.name,
    `<div class="lightNote"><b>${all.length} 批 · ${E(P.groupAmounts(all))}</b><small>下方逐批調整。數量包含已過期庫存，過期批次不參與配菜。</small></div>
    ${all.map(row).join('')}${primary('addSame', '＋ 新增同名批次')}`,
    null,
    { addSame: () => edit(null, false, { name: x.name, cat: x.cat, location: x.location || '' }) },
  );
}
function groupRow(batches) {
  if (batches.length === 1) return row(batches[0]);
  const x = batches[0],
    active = batches.filter((t) => t.qty),
    expired = active.filter((t) => P.left(t) < 0).length;
  const locations = [...new Set(batches.map((t) => t.location).filter(Boolean))];
  const next = active.filter((t) => P.left(t) >= 0 && t.expiry).sort((a, b) => P.left(a) - P.left(b))[0];
  return `<div class="row groupRow">${btn('group:' + x.id, `${picture(x)}<span><strong>${E(x.name)}</strong><small>${batches.length} 批${locations.length ? ' · ' + E(locations.join('、')) : ''}${next ? ' · ' + E(next.expiry) : ''}</small>${expired ? '<em class="red">' + expired + ' 批已過期</em>' : ''}${batches.some((t) => scheduleView().reserved.has(t.id) || scheduleView().unknown.has(t.id)) ? '<em class="reservation">部分庫存已預留</em>' : ''}</span><span class="groupAmount"><b>${E(P.groupAmounts(batches))}</b>${I('down')}</span>`, 'item')}</div>`;
}
function stockHistory() {
  modal(
    '庫存異動紀錄',
    `${doc.undoStock ? `<div class="lightNote"><b>可復原最近一次操作</b><p>${E(doc.undoStock.label)}</p>${primary('undoStock', '復原這次操作')}</div>` : '<small>目前沒有可復原的操作。每次新的儲存會更新可復原項目。</small>'}
    <h3>最近 30 筆異動</h3>${doc.log.map((l) => '<div class="historyLine">' + E(l) + '</div>').join('') || '<p>還沒有紀錄。</p>'}`,
    null,
  );
}

function inventory() {
  let items = visibleStock();
  let html = (byDate || soon ? ['依到期日排序'] : P.cats)
    .map((c, i) => {
      let group =
        byDate || soon ? items.sort((a, b) => P.left(a) - P.left(b)) : items.filter((x) => x.cat === i);
      return group.length
        ? `<section><h3>${I(byDate || soon ? 'clock' : ['snow', 'fridge', 'box', 'drop', 'basket'][i])}${c}<span>· ${group.length}</span></h3>${mergeStock ? P.groupStock(group).map(groupRow).join('') : group.map(row).join('')}</section>`
        : '';
    })
    .join('');
  return (
    html ||
    `<div class="empty">${I('box')}<p>${doc.items.length ? '沒有符合條件的品項' : '從家裡第一樣食材開始吧'}</p>${btn(doc.items.length ? 'reset' : 'add', doc.items.length ? '清除篩選' : '＋ 新增庫存', 'pill')}</div>`
  );
}
function stock() {
  return `<div class="top"><h1>${soon ? '效期提醒' : '我家食材庫'}</h1>${btn(soon ? 'reset' : 'sort', soon ? '看全部' : I('sort') + (byDate ? '依分類' : '依效期'), 'link')}</div>
 ${search ? `<div class="search">${I('search')}<input id="query" placeholder="搜尋食材、備註或分類" value="${E(query)}">${btn('reset', I('close'), '', '清除搜尋')}</div>` : ''}
 <div class="chips">${['全部', ...P.cats].map((c, i) => btn('cat:' + (i - 1), c, cat === i - 1 ? 'on' : '')).join('')}</div>
 <div class="stockActions">${btn('batch', I('plus') + '批次新增', 'shelfLink')}${btn('common', '常用食材', 'shelfLink')}${btn('history', '異動紀錄', 'shelfLink')}</div>
 <div class="stockFilters"><label class="check"><input id="mergeStock" type="checkbox" ${mergeStock ? 'checked' : ''}>合併同名</label><select id="locationFilter" aria-label="儲存位置"><option value="">全部位置</option>${[
   ...new Set(doc.items.map((x) => x.location).filter(Boolean)),
 ]
   .sort()
   .map((t) => `<option ${locationFilter === t ? 'selected' : ''} value="${E(t)}">${E(t)}</option>`)
   .join('')}</select></div>
 <div id="rows">${inventory()}</div>`;
}
function shop() {
  const { low, extra } = P.lists(doc);
  const card = (x, custom) =>
    `<div class="card top">${btn((custom ? 'extra:' : 'edit:') + x.id, `<strong>${E(x.name)}</strong><small>${P.cats[x.cat]} · ${x.toggle ? '已用完' : (custom ? '買 ' : '剩 ') + x.qty + ' ' + E(x.unit)}</small>`, 'left')}${btn('buy:' + x.id, '買好了', 'solid')}</div>`;
  return `<h1>採買清單</h1>${btn('weekShopping', I('clock') + ' 整週菜單採買', 'dashed')}<h3>家裡沒有或快沒了</h3>${low.map((x) => card(x, false)).join('') || '<p>庫存充足，暫時不用補貨。</p>'}
 <h3>另外要買</h3>${extra.map((x) => card(x, true)).join('')}${btn('extra', '＋ 加一樣要買的', 'dashed')}
 ${primary('copy', I('copy') + '複製清單給家人')}<p>會附上「家裡已經有，不用買」，避免重複採買。</p>`;
}
function defaults() {
  return {
    adult: 2,
    kids: 2,
    time: 40,
    wish: '',
    paste: '',
    source: 'stock',
    meal: '晚餐',
    mains: 3,
    soups: 1,
  };
}
let calDay = P.date(),
  calCache = null;
function scheduleView() {
  if (!calCache || calCache.doc !== doc || calCache.day !== P.date())
    calCache = { doc, day: P.date(), schedule: P.scheduled(doc) };
  return calCache.schedule;
}
function freeDoc(id = null, day = P.date()) {
  return P.available(doc, id, day, scheduleView());
}
function mealBudget(rows, id = null, day = P.date()) {
  return P.budget(doc, rows, { day, reserved: P.reservedExcept(scheduleView(), id) });
}
function reservedLabel(x) {
  const s = scheduleView(),
    r = s.reserved.get(x.id);
  return (
    (r ? '<em class="reservation">菜單預留 ' + r.amount + ' ' + E(r.unit) + '</em>' : '') +
    (s.unknown.has(x.id) ? '<em class="reservation">菜單用量待確認</em>' : '')
  );
}
function openCalendar(day = P.date()) {
  calDay = day;
  const start = P.weekStart(day),
    end = P.dayAdd(start, 6),
    entries = P.calendar(doc).entries,
    week = P.weeklyBudget(doc, start, scheduleView()),
    links = {};
  const daily = entries.filter((e) => e.day === day);
  const records = P.kitchen(doc).history.filter((r) => r.day === day);
  const slots = P.mealTypes
    .map((meal, i) => {
      const entry = daily.find((e) => e.meal === meal);
      const report = entry && scheduleView().plans.find((p) => p.entry.id === entry.id);
      links['slot' + i] = () => (entry ? planDetails(entry.id) : planEditor(day, meal));
      const label = entry
        ? entry.done
          ? '已煮過'
          : entry.day < P.date()
            ? '待補記'
            : report?.unresolved.length
              ? '食譜待核對'
              : report?.toBuy.length
                ? '缺 ' + report.toBuy.length + ' 種'
                : report?.pending.length
                  ? '份量待確認'
                  : '已預留'
        : '尚未安排';
      return btn(
        'slot' + i,
        `<span class="slotMeal">${meal}<small>${label}</small></span><span class="slotNames">${entry ? E(entry.names.join('、')) : '＋ 安排菜單'}</span>${I('arrow')}`,
        'calendarSlot',
      );
    })
    .join('');
  const days = Array.from({ length: 7 }, (_, i) => {
    const key = P.dayAdd(start, i),
      n = entries.filter((e) => e.day === key).length;
    links['day' + i] = () => openCalendar(key);
    return btn(
      'day' + i,
      `<small>${['一', '二', '三', '四', '五', '六', '日'][i]}</small><b>${+key.slice(8)}</b><span>${n ? n + ' 餐' : '·'}</span>`,
      key === day ? 'selectedDay' : '',
    );
  }).join('');
  modal(
    '每週菜單',
    `<div class="weekBar">${btn('prevWeek', '‹', 'round', '上一週')}<b>${start.slice(0, 4)} / ${start.slice(5).replace('-', '/')} – ${end.slice(5).replace('-', '/')}</b>${btn('nextWeek', '›', 'round', '下一週')}</div>
 <div class="calendarDays">${days}</div><div class="calendarSummary">${btn('today', '回到今天', 'link')}${btn('weeklyShop', '整週採買 · ' + week.toBuy.length + ' 種缺料', 'pill')}</div>
 <h3 class="selectedDate">${E(day)} ${day === P.date() ? '・今天' : ''}</h3>${slots}
 <div class="top"><h3>當日料理紀錄</h3>${day <= P.date() ? btn('logCooking', '＋ 補記料理', 'link') : ''}</div>${
   records
     .map((r, i) => {
       links['record' + i] = () => ratingPanel(r.names, () => openCalendar(day));
       return `<div class="savedCard"><small>${E(r.meal || '未分類')} ${r.author ? ' · ' + E(r.author) : ''} ${r.adult ? ' · ' + r.adult + ' 大 ' + r.kids + ' 小' : ''}</small><b>${E(r.names.join('、'))}</b>${btn('record' + i, '料理評分', 'link')}</div>`;
     })
     .join('') || '<p class="mutedLine">當日尚未記錄料理。</p>'
 }
 <small>尚未煮的今日及未來菜單依日期預留食材。過去未完成的餐點不再占用庫存。</small>`,
    null,
    {
      ...links,
      prevWeek: () => openCalendar(P.dayAdd(day, -7)),
      nextWeek: () => openCalendar(P.dayAdd(day, 7)),
      today: () => openCalendar(P.date()),
      weeklyShop: () => weekShopping(start),
      logCooking: () => manualRecord(day),
    },
  );
}
function manualRecord(day) {
  const f = P.kitchen(doc).defaults || filters;
  modal(
    '補記當日料理',
    `<small>${E(day)} · 只記錄料理，食材數量不會扣除。</small>${mealSelect('晚餐')}<div class="grid">${num('大人', 'adult', +f.adult || 2, 1, 12)}${num('小孩', 'kids', +f.kids || 0, 0, 12)}</div>
 <label>菜色或湯品<textarea required name="names" rows="4" maxlength="600" placeholder="例如：香煎鮭魚、炒青菜、味噌湯"></textarea></label>${submit('儲存料理紀錄')}${btn('backCal', '返回週菜單', 'wide')}`,
    async (v) => {
      const names = [
        ...new Set(
          v.names
            .split(/[、,，；;\n]+/)
            .map((t) => t.trim())
            .filter(Boolean),
        ),
      ];
      if (!names.length || names.length > 9 || names.some((t) => t.length > 90))
        throw Error('請輸入 1～9 道料理，每道最多 90 字。');
      const author = home?.members?.find((x) => x.uid === user?.id)?.nick || '本機';
      await save(day + ' ' + v.meal + ' 已補記料理', (d) =>
        P.recordCooking(
          d,
          names.map((name) => ({ name })),
          { day, meal: v.meal, adult: +v.adult, kids: +v.kids, author },
        ),
      );
      openCalendar(day);
    },
    { backCal: () => openCalendar(day) },
  );
}
function mealSelect(meal) {
  return (
    '<label>餐別<select name="meal">' +
    P.mealTypes
      .map((t) => '<option ' + (t === meal ? 'selected' : '') + '>' + E(t) + '</option>')
      .join('') +
    '</select></label>'
  );
}
function planEditor(day, meal, existing = null) {
  const pref = P.kitchen(doc).defaults || filters;
  const selected = new Set(existing?.names || []);
  const pool = P.recipes(doc, 2, 120, '', 'restore').filter((r) => !r.excluded || selected.has(r.name));
  const map = new Map(pool.map((r) => [r.name, r]));
  const links = {};
  function list() {
    const term = $('#planSearch').value.trim().toLowerCase();
    const available = pool.filter(
      (r) =>
        !selected.has(r.name) &&
        (!term || [r.name, ...r.parts.map((p) => p.name)].join(' ').toLowerCase().includes(term)),
    );
    const favorites = P.kitchen(doc).stars;
    available.sort(
      (a, b) =>
        Number(favorites.includes(b.name)) - Number(favorites.includes(a.name)) || b.score - a.score,
    );
    $('#planSelected').innerHTML =
      [...selected].map((n, i) => btn('removePick' + i, E(n) + ' ×', 'mixTag')).join('') ||
      '<small>尚未選料理。</small>';
    [...selected].forEach(
      (n, i) =>
        (actions['removePick' + i] = () => {
          selected.delete(n);
          list();
        }),
    );
    $('#planResults').innerHTML =
      available
        .slice(0, 32)
        .map(
          (r, i) =>
            `<div class="planPick"><span><b>${E(r.name)}</b><small>${r.soup ? '湯品' : r.category} · ${r.min} 分鐘</small></span>${btn('pickRecipe' + i, '＋ 選取', 'pill')}</div>`,
        )
        .join('') || '<p>找不到其他料理。</p>';
    available.slice(0, 32).forEach(
      (r, i) =>
        (actions['pickRecipe' + i] = () => {
          const chosen = [...selected].map((n) => map.get(n)).filter(Boolean);
          if (
            r.soup ? chosen.filter((x) => x.soup).length >= 3 : chosen.filter((x) => !x.soup).length >= 6
          )
            return toast('每餐最多 6 菜 3 湯。');
          selected.add(r.name);
          list();
        }),
    );
    $('#planHits').textContent =
      available.length > 32 ? '顯示前 32 道，請搜尋縮小範圍。' : available.length + ' 道可選';
  }
  if (!existing && day < P.date()) return toast('過去日期不可新增菜單，可查看當日料理紀錄。');
  const initial = existing || { day, meal, adult: +pref.adult || 2, kids: +pref.kids || 0 };
  modal(
    existing ? '編輯每週菜單' : '安排' + meal,
    `<div class="grid">${field('日期', 'day', initial.day < P.date() ? P.date() : initial.day, 'type="date" required min="' + P.date() + '" max="' + P.date(180) + '"')}${mealSelect(meal)}</div>
 <div class="grid">${num('大人', 'adult', initial.adult, 1, 12)}${num('小孩', 'kids', initial.kids, 0, 12)}</div>
 <details class="advanced"><summary>自動配菜</summary><div class="grid">${num('菜', 'mains', meal === '早餐' || meal === '宵夜' ? 1 : +pref.mains || 2, 0, 6)}${num('湯', 'soups', meal === '早餐' || meal === '宵夜' ? 0 : +pref.soups || 0, 0, 3)}</div>
 <label>配菜方式<select name="source"><option value="shop">可補買食材</option><option value="stock">只用未預留庫存</option></select></label>${btn('autoPlan', '自動選料理', 'dashed')}</details>
 <h3>已選料理</h3><div id="planSelected" class="mixChips"></div>
 <div class="search"><input id="planSearch" type="search" placeholder="搜尋菜名或食材"></div><small id="planHits"></small><div id="planResults" class="planResults"></div>
 ${submit('儲存這餐')}${btn('backCal', '返回週菜單', 'wide')}`,
    async (v) => {
      if (!selected.size) throw Error('請至少選一道料理。');
      const other = P.calendar(doc).entries.find(
        (e) => e.day === v.day && e.meal === v.meal && e.id !== existing?.id,
      );
      if (other) throw Error('目標餐別已有菜單，請先選擇其他時間或編輯原菜單。');
      const next = { day: v.day, meal: v.meal, adult: +v.adult, kids: +v.kids, names: [...selected] };
      await save(v.day + ' ' + v.meal + ' 已安排菜單', (d) => {
        if (existing && (existing.day !== v.day || existing.meal !== v.meal))
          P.removePlan(d, existing.id);
        else if (existing) next.id = existing.id;
        P.setPlan(d, next);
      });
      openCalendar(v.day);
    },
    {
      backCal: () => openCalendar(day),
      autoPlan: () => {
        const form = sheet.querySelector('form');
        if (!form.reportValidity()) return;
        const v = Object.fromEntries(new FormData(form));
        const f = {
          ...v,
          time: 120,
          wish: '',
          strict: false,
          shuffle: true,
          includeMix: v.source === 'stock',
        };
        const view = freeDoc(existing?.id, v.day);
        view.planFor = { id: existing?.id, day: v.day };
        const sets = P.menus(view, f);
        if (!sets.length) return toast('目前無法湊齊，請減少道數或選「可補買食材」。');
        selected.clear();
        sets[0].forEach((r) => selected.add(r.name));
        list();
        $('#planSelected').scrollIntoView({ block: 'nearest' });
      },
    },
  );
  $('#planSearch').oninput = list;
  list();
}
function arrangeMeal(f, rows) {
  modal(
    '排入每週菜單',
    `<div class="lightNote">${E(rows.map((r) => r.name).join('、'))}<small>${+f.adult} 大 ${+f.kids} 小</small></div>${field('日期', 'day', P.date(), 'type="date" required min="' + P.date() + '" max="' + P.date(180) + '"')}${mealSelect(f.meal)}${submit('儲存菜單')}`,
    async (v) => {
      if (P.calendar(doc).entries.some((e) => e.day === v.day && e.meal === v.meal))
        throw Error('該餐已有安排，請選其他日期或餐別。');
      await save(v.day + ' ' + v.meal + ' 已安排菜單', (d) =>
        P.setPlan(d, { ...v, adult: +f.adult, kids: +f.kids, names: rows.map((r) => r.name) }),
      );
      openCalendar(v.day);
    },
  );
}
function planDetails(id) {
  const e = P.calendar(doc).entries.find((t) => t.id === id);
  if (!e) return openCalendar(calDay);
  const rows = P.resolvePlan(doc, e),
    report = scheduleView().plans.find((x) => x.entry.id === id),
    unknown = e.names.filter((n) => !rows.some((r) => r.name === n));
  const blocked = rows.some((r) => r.excluded);
  const status = e.done
    ? '已於 ' + e.cookedDay + ' 記錄烹調'
    : e.day < P.date()
      ? '已過安排日期，可補記或改期。'
      : '尚未煮 · ' +
        (report?.toBuy.length
          ? '缺 ' + report.toBuy.length + ' 種食材'
          : report?.pending.length
            ? '用量待確認'
            : '已預留可核算食材');
  modal(
    e.day + ' · ' + e.meal,
    `<div class="lightNote"><b>${E(status)}</b><small>${e.adult} 大 ${e.kids} 小</small></div>
 ${rows.map((r) => `<div class="savedCard"><details><summary><b>${E(r.name)}</b><small>${r.min} 分鐘 · ${P.rating(doc, r.name).count ? '★ ' + P.rating(doc, r.name).average.toFixed(1) : '尚無評分'}</small></summary><p>${r.parts.map((p) => E(p.name) + ' ' + p.qty + ' ' + E(p.unit)).join('、')}</p><ol>${r.steps.map((t) => '<li>' + E(t) + '</li>').join('')}</ol>${recipeRef(r)}</details></div>`).join('')}
 ${blocked ? '<p class="danger">此餐含目前家庭偏好排除的料理，請先核對。</p>' : ''}
    ${unknown.length ? '<p class="danger">找不到食譜：' + E(unknown.join('、')) + '，請編輯菜單。</p>' : ''}
 ${report ? `<h3>此餐預留與缺料</h3>${report.items.map((p) => `<div class="line">${E(p.name)} ${p.qty} ${E(p.unit)}<small>${p.qty - p.missing} 已預留${p.missing ? ' · ' + (p.unknown ? '待確認 ' : '缺 ') + p.missing : ''}</small></div>`).join('')}` : ''}
 ${!e.done && !unknown.length ? primary('cookPlan', '今天煮這餐／核對庫存') : ''}
 ${!e.done ? btn('editPlan', '編輯／改期', 'dashed') : ''}${btn('ratePlan', '料理評分', 'dashed')}${btn('deletePlan', e.done ? '移除行事曆項目' : '取消這餐', 'danger wide')}${btn('backCal', '返回週菜單', 'wide')}`,
    null,
    {
      cookPlan: () => {
        const soups = rows.filter((r) => r.soup).length;
        showMenu(
          {
            meal: e.meal,
            adult: e.adult,
            kids: e.kids,
            mains: rows.length - soups,
            soups,
            time: 120,
            source: 'shop',
            planId: e.id,
            planDay: e.day,
          },
          [rows],
          0,
          true,
          () => planDetails(id),
          { locked: e.names, seen: [] },
        );
      },
      editPlan: () => planEditor(e.day, e.meal, e),
      ratePlan: () => ratingPanel(e.names, () => planDetails(id)),
      deletePlan: () =>
        ask(
          '移除菜單',
          e.done ? '只移除行事曆上的這餐，烹調紀錄與已扣庫存保留。' : '取消安排並釋放此餐的預留食材？',
          async () => {
            await save(e.day + ' ' + e.meal + ' 已移除菜單', (d) => P.removePlan(d, id));
            openCalendar(e.day);
          },
        ),
      backCal: () => openCalendar(e.day),
    },
  );
}
function weekShopping(start) {
  const week = P.weeklyBudget(doc, start, scheduleView()),
    end = P.dayAdd(start, 6);
  const fmt = (p) => E(p.name) + ' ' + p.qty + ' ' + E(p.unit),
    gap = (p) => E(p.name) + ' ' + p.missing + ' ' + E(p.unit);
  const unknown = week.plans.flatMap((p) => p.unresolved);
  const shopping = week.toBuy.map((p) => {
    const matching = doc.shopping.filter((x) => P.food(doc, x.name) === p.key && x.cat !== 4);
    const unknown = matching.some((x) => !P.factor(x, p.unit, p.key));
    const queued = matching.reduce((sum, x) => sum + x.qty * (P.factor(x, p.unit, p.key) || 0), 0);
    return { ...p, queued, unknownOrder: unknown };
  });
  modal(
    '整週採買',
    `<div class="lightNote"><b>${start} ～ ${end}</b><small>${week.plans.length} 餐未煮 · 依食用日期與效期分配，不重複計入同一批庫存</small></div>
 ${unknown.length ? '<p class="danger">以下食譜需重新選擇：' + E(unknown.join('、')) + '</p>' : ''}
 <h3>確定缺少</h3>${shopping.map((p) => `<div class="line"><span><b>${gap(p)}</b><small>${p.unknownOrder ? '採買清單已有不同包裝，請核對' : p.queued ? '清單已列 ' + p.queued + ' ' + E(p.unit) : '尚未加入採買'}</small></span></div>`).join('') || '<p>沒有確定缺少的食材。</p>'}
 ${shopping.length ? primary('buyWeek', '加入整週採買清單') : ''}
 <h3>用量待確認</h3>${week.pending.map((p) => `<div class="line">${E(p.name)}<small>待確認 ${p.pending} ${E(p.unit)}</small></div>`).join('') || '<small>沒有未換算的食材。</small>'}
 <h3>整週食材總用量</h3>${week.items.map((p) => `<div class="line">${fmt(p)}<small>已預留 ${p.reserved} ${E(p.unit)}</small></div>`).join('') || '<p>本週沒有未完成的菜單。</p>'}
 <small>已安排更早日期的菜單會優先預留。採買清單的品項尚未入庫前，不會被視為庫存。取消菜單後請核對已加入的採買項目。</small>
 ${btn('copyWeek', '複製缺料給家人', 'dashed')}${btn('backWeek', '返回週菜單', 'wide')}`,
    null,
    {
      buyWeek: async () => {
        await save('已整合 ' + start + ' 整週缺料', (d) => P.addMissing(d, week.toBuy));
        weekShopping(start);
      },
      copyWeek: () =>
        copyText(
          start +
            '～' +
            end +
            ' 採買需求\n' +
            week.toBuy.map((p) => p.name + ' ' + p.missing + ' ' + p.unit).join('\n') +
            '\n待確認：' +
            week.pending.map((p) => p.name + ' ' + p.pending + ' ' + p.unit).join('、'),
        ),
      backWeek: () => openCalendar(calDay),
    },
  );
}
function ratingPanel(names, back) {
  const by = user?.id || 'local',
    rating = P.calendar(doc).ratings;
  modal(
    '料理喜好評分',
    `<p>每位家人可以各自評分，平均星等會影響配菜排序。</p>${names
      .map((n, i) => {
        const r = P.rating(doc, n),
          mine = rating.find((x) => x.name === n && x.by === by)?.score || 0;
        return `<div class="savedCard"><b>${E(n)}</b><small>${r.count ? '全家平均 ' + r.average.toFixed(1) + ' / 5 · ' + r.count + ' 人' : '尚無評分'}</small><label>我的評分<select name="r${i}">${[0, 1, 2, 3, 4, 5].map((x) => `<option value="${x}" ${mine === x ? 'selected' : ''}>${x ? '★'.repeat(x) + ' ' + x + ' 星' : '未評分'}</option>`).join('')}</select></label></div>`;
      })
      .join('')}${submit('儲存我的評分')}${btn('ratingBack', '返回', 'wide')}`,
    async (v) => {
      await save('已更新料理評分', (d) => names.forEach((n, i) => P.rate(d, n, by, +v['r' + i])));
      back();
    },
    { ratingBack: back },
  );
}

function kitchenButtons() {
  const k = P.kitchen(doc);
  return `<div class="calendarEntry">${btn('calendar', I('clock') + '<b>每週菜單與採買規劃</b>' + I('arrow'), 'shelfLink')}</div><div class="kTools">
    ${btn('savedMeals', '♡ 我的收藏 · ' + (k.saved.length + k.stars.length))}
    ${btn('preferences', '家庭偏好 ' + I('arrow'))}
    </div>`;
}
function preferences() {
  if (!$('#recipe').reportValidity()) return;
  remember();
  const k = P.kitchen(doc),
    f = filters;
  modal(
    '家庭偏好',
    `
   <div class="lightNote"><b>將目前設定存為常用</b><br>${f.meal} · ${f.adult} 大 ${f.kids} 小 · ${f.mains} 菜 ${f.soups} 湯<br>${f.time} 分鐘內 · ${f.source === 'shop' ? '可補買食材' : f.strict ? '只選確定足量' : '只用現有庫存'}</div>
   <small>想調整人數或道數，請先回到食譜頁修改。家人共用這些設定。</small>
   <label>不吃的食材或料理<textarea rows="2" name="avoid" maxlength="250" placeholder="例如 苦瓜、牛肉、香菇雞湯">${E(k.avoid)}</textarea></label>
   <small>用頓號或逗號分隔。依食譜品名比對，複合食品請另看成分。</small>
   <label>減少重複推薦<select name="repeat">${[0, 3, 7, 14, 30].map((n) => `<option value="${n}" ${n === k.repeat ? 'selected' : ''}>${n ? '最近 ' + n + ' 天煮過的菜' : '不限制'}</option>`).join('')}</select></label>
   <label class="check"><input type="checkbox" name="soon" ${k.soon ? 'checked' : ''}>優先用快到期的食材</label>
   <small>套用目前的 ${doc.days} 天提醒範圍。過期食材一律排除。</small>
   ${submit('儲存家庭偏好')}${btn('factoryPrefs', '恢復預設偏好', 'wide')}`,
    async (v) => {
      await save('已儲存家庭偏好', (d) => {
        d.kitchen = {
          ...P.kitchen(d),
          avoid: v.avoid.trim(),
          repeat: +v.repeat,
          soon: !!v.soon,
          defaults: {
            meal: f.meal,
            mains: +f.mains,
            soups: +f.soups,
            adult: +f.adult,
            kids: +f.kids,
            time: +f.time,
            source: f.source,
            strict: !!f.strict,
          },
        };
      });
    },
    {
      factoryPrefs: async () => {
        await save('已恢復配菜偏好', (d) => {
          d.kitchen = { ...P.kitchen(d), defaults: null, avoid: '', repeat: 7, soon: true };
        });
        filters = defaults();
        app.innerHTML = '';
        render();
      },
    },
  );
}
function recipeMapping(x) {
  return `<details class="mapBox"><summary>食譜辨識 <b id="mapSummary"></b></summary>
   <label>同名品項以這種食材配菜<select name="foodKey"><option value="auto">自動辨識</option>
   <option value="">不參與配菜</option>${P.foods()
     .map(([key, name]) => `<option value="${E(key)}">${E(name)}</option>`)
     .join('')}</select></label>
   <small>同一家庭下次輸入相同品名時會沿用。原品名不變。</small></details>`;
}
function applyMapping(form, x, refresh) {
  const f = form.elements,
    picker = f.foodKey;
  if (!picker) return;
  function describe() {
    const key = picker.value === 'auto' ? P.ingredient(f.namedItem('name').value) : picker.value;
    $('#mapSummary').textContent =
      picker.value === '' ? '不參與' : P.foods().find((a) => a[0] === key)?.[1] || '可自行指定';
    refresh();
  }
  function lookup() {
    picker.value =
      P.kitchen(doc).aliases.find((a) => a[0] === P.normalize(f.namedItem('name').value))?.[1] ?? 'auto';
    describe();
  }
  f.namedItem('name').addEventListener('input', lookup);
  picker.onchange = describe;
  lookup();
}
async function favorite(rows, meal, whole, after) {
  const names = rows.map((r) => r.name);
  const same = (s) => s.meal === meal && s.names.join('|') === names.join('|');
  const k = P.kitchen(doc),
    has = whole ? k.saved.some(same) : k.stars.includes(names[0]);
  if (whole && !has && k.saved.length >= 60) throw Error('已收藏 60 份菜單，請先移除一份。');
  const actor = user?.id,
    house = home?.home;
  await save((has ? '移除收藏 · ' : '加入收藏 · ') + (whole ? meal + '菜單' : names[0]), (d) => {
    const data = P.kitchen(d);
    if (whole) data.saved = has ? data.saved.filter((s) => !same(s)) : [{ meal, names }, ...data.saved];
    else data.stars = has ? data.stars.filter((n) => n !== names[0]) : [names[0], ...data.stars];
    d.kitchen = data;
  });
  if (actor === user?.id && house === home?.home && doc) after();
}
function savedMeals() {
  if (!$('#recipe').reportValidity()) return;
  remember();
  const k = P.kitchen(doc);
  const book = P.recipes(freeDoc(), +filters.adult + +filters.kids / 2, 120, '', 'restore');
  const links = {};
  let seq = 0;
  function card(names, meal, kind, day) {
    const i = seq++,
      rows = names.map((n) => book.find((r) => r.name === n));
    if (rows.some((r) => !r)) return '';
    const plan = mealBudget(rows),
      blocked = rows.some((r) => r.excluded);
    const note = blocked
      ? '含已排除品項'
      : plan.toBuy.length
        ? '缺 ' + plan.toBuy.length + ' 種'
        : plan.pending.length
          ? '有食材'
          : '足量';
    links['openSaved' + i] = () => {
      const soups = rows.filter((r) => r.soup).length;
      showMenu(
        {
          ...filters,
          meal,
          soups,
          mains: rows.length - soups,
          time: 120,
          strict: false,
          source: plan.toBuy.length ? 'shop' : 'stock',
        },
        [rows],
        0,
        true,
        () => savedMeals(),
      );
    };
    links['dropSaved' + i] = () => favorite(rows, meal, kind === 'meal', savedMeals);
    return `<div class="savedCard"><small>${day ? E(day) : kind === 'meal' ? meal : '單道食譜'} · ${note}</small><b>${E(names.join('、'))}</b>
      <div>${blocked ? '' : btn('openSaved' + i, '查看用量', 'link')}${day ? '' : btn('dropSaved' + i, '移除收藏', 'link')}</div></div>`;
  }
  const saved = k.saved.map((s) => card(s.names, s.meal, 'meal')).join('');
  const favorites = k.stars.map((n) => card([n], filters.meal, 'recipe')).join('');
  const history = k.history
    .slice(0, 12)
    .map((s) => card(s.names, s.meal || filters.meal, 'cooked', s.day))
    .join('');
  modal(
    '我的收藏',
    `<small>依目前 ${filters.adult} 大 ${filters.kids} 小和最新庫存重新計算。</small>
    <h3>整份菜單</h3>${saved || '<small>配菜後點「收藏整餐」，下次就能再用。</small>'}
    <h3>收藏食譜</h3>${favorites || '<small>展開食譜，點「收藏這道」。</small>'}
    <h3>最近煮過</h3>${history || '<small>確認烹調後才會記錄。</small>'}`,
    null,
    links,
  );
}
function pinLabel(on) {
  return on ? '已鎖定' : '鎖定';
}
function dishTools(r, i, state, starred) {
  const locked = state.locked.includes(r.name);
  return `<div class="dishTools">
   ${r.urgent.length ? '<small>先用 ' + E(r.urgent.join('、')) + '</small>' : r.recent ? '<small>近期煮過</small>' : '<small>' + r.category + '</small>'}
   ${btn('starDish' + i, starred ? '♥ 已收藏' : '♡ 收藏', 'like')}
   ${btn('pinDish' + i, pinLabel(locked), locked ? 'pinned' : '')}
   ${locked ? '' : btn('swapDish' + i, '換一道', 'replace')}</div>`;
}

function recipes() {
  const f = filters;
  const choices = (name, pairs) =>
    '<div class="choices">' +
    pairs
      .map(
        ([k, label]) =>
          `<label><input type="radio" name="${name}" value="${k}" ${String(f[name]) === String(k) ? 'checked' : ''}><span>${label}</span></label>`,
      )
      .join('') +
    '</div>';
  const count = (
    name,
    label,
    max,
    min = 0,
  ) => `<div class="portions"><label for="c-${name}">${label}</label>
    <div>${btn('less:' + name, I('minus'), '', '減少' + label)}
    <input id="c-${name}" aria-label="${label}" name="${name}" type="number" inputmode="numeric" required min="${min}" max="${max}" value="${E(f[name])}">
    ${btn('more:' + name, I('plus'), '', '增加' + label)}</div></div>`;
  return `<form id="recipe"><div class="top mealhead"><h1>這餐煮什麼</h1>${choices(
    'meal',
    P.mealTypes.map((t) => [t, t]),
  )}</div>
  <div class="recipeLinks">${btn('stockKitchen', I('fridge') + '<b>用庫存組菜</b>' + I('arrow'), 'shelfLink kitchenLink')}
  ${btn('catalogue', I('book') + '<b>食譜庫</b><span>300 道</span>' + I('arrow'), 'shelfLink')}</div>
  ${kitchenButtons()}<div class="modepick">${choices('source', [
    ['stock', '只用現有庫存'],
    ['shop', '可補買食材'],
  ])}
  <div class="only precision"><label class="check"><input type="checkbox" name="strict" ${f.strict ? 'checked' : ''}>只選確定足量</label><small>${f.strict ? '依整餐用量計算' : '有食材就能配，不必換算'}</small></div><small class="allow">有的先用，確定缺少的才列入採買。</small></div>
  <div class="tray"><div class="grid">${count('mains', '菜', 6)}${count('soups', '湯', 3)}</div>
  <div class="grid">${count('adult', '大人', 12, 1)}${count('kids', '小孩', 12)}</div>
  <small>最多 6 菜 3 湯，小孩以半份估算。</small></div>
  ${field('想吃什麼？（選填）', 'wish', f.wish, 'placeholder="例如：鮭魚、番茄" maxlength="80"')}
  <fieldset><legend>每道料理的時間上限</legend>${choices('time', [
    [20, '20 分鐘'],
    [40, '40 分鐘'],
    [120, '2 小時'],
  ])}</fieldset>
  ${submit('幫我配菜')}<small class="pantry-note">水、油、鹽、胡椒視為常備，不列入庫存檢查。</small></form>
  ${Object.values(recent)
    .map((m) =>
      btn(
        'recall:' + m.f.meal,
        '查看上次' + m.f.meal + ' · ' + m.f.mains + ' 菜 ' + m.f.soups + ' 湯',
        'dashed',
      ),
    )
    .join('')}
  <details class="manual"><summary>自己煮的菜，也可以扣庫存</summary>
  <textarea id="paste" rows="3" placeholder="用逗號或換行分隔，例如：雞蛋 2 顆、鮭魚 1 片">${E(f.paste)}</textarea>${btn('usage', '核對並扣庫存', 'dashed')}</details>`;
}
function mealLabel() {
  const form = $('#recipe');
  if (!form) return;
  const v = Object.fromEntries(new FormData(form));
  form.querySelector('button[type=submit]').textContent =
    `幫我配${v.meal}　${+v.mains} 菜 ${+v.soups} 湯`;
  for (const field of form.querySelectorAll('.portions input')) {
    field.previousElementSibling.disabled = +field.value <= +field.min;
    field.nextElementSibling.disabled = +field.value >= +field.max;
  }
}
function packing() {
  return `<div class="top"><h1>分肉小幫手</h1>${btn('tab:0', '返回庫存', 'link')}</div><p>換算分裝數量，再一起存進冷凍庫。</p><form id="pack">${nameInput('')}<div class="grid">${num('總重量（克）', 'total', 1500, 1)}${num('每包（克）', 'each', 250, 1)}</div>
 <div class="calc" id="calc"></div>${exp('')}${submit('確認分裝並入庫')}</form><h3>已分裝的冷凍品</h3>${
   doc.items
     .filter((x) => !x.cat && x.grams && x.qty)
     .map(row)
     .join('') || '<p>尚未登記分裝重量。</p>'
 }`;
}
function calc() {
  const form = $('#pack');
  if (!form) return;
  try {
    let { bags, rest } = P.split(+form.total.value, +form.each.value);
    $('#calc').textContent =
      `${bags} 包 × ${form.each.value} 克${rest ? '，另有 ' + rest + ' 克 1 包' : '，剛好分完'}`;
  } catch {
    $('#calc').textContent = '請輸入有效重量';
  }
}
function remember() {
  if ($('#recipe')) {
    let v = Object.fromEntries(new FormData($('#recipe')));
    filters = { ...v, time: +v.time, paste: $('#paste').value };
  }
}
function quickSettings(meal) {
  return { ...defaults(), ...P.kitchen(doc).defaults, wish: '', paste: '', meal };
}
function quickMeal(meal) {
  if (!['午餐', '晚餐'].includes(meal)) return;
  close();
  filters = quickSettings(meal);
  navigate(3);
  const form = $('#recipe');
  if (form.reportValidity()) suggest(Object.fromEntries(new FormData(form)));
}
function homeDashboard(d) {
  const q = quickSettings('晚餐');
  const weekday = new Date(d.today + 'T12:00:00').toLocaleDateString('zh-TW', { weekday: 'long' });
  const mode = q.source === 'shop' ? '可補買食材' : q.strict ? '只選確定足量' : '只用現有庫存';
  const metric = (a, icon, label, count, unit, kind, sub) =>
    btn(a, `<span class="metricIcon">${I(icon)}</span><span class="metricLabel">${label}</span><span class="metricNumber">${count}<small>${unit}</small></span>${sub ? '<small class="metricSub">' + E(sub) + '</small>' : ''}`, 'dashMetric ' + kind);
  const heading = (name, action, label) => `<div class="dashHeading"><h2>${name}</h2>${btn(action, label + I('arrow'), 'dashLink')}</div>`;
  const slots = P.mealTypes.map((meal) => {
    const e = d.entries.find((x) => x.meal === meal);
    const record = d.todayRecords.filter((r) => r.meal === meal);
    const report = e && scheduleView().plans.find((x) => x.entry.id === e.id);
    const names = e ? e.names.join('、') : record.flatMap((r) => r.names).filter((x,i,a) => a.indexOf(x) === i).join('、');
    const status = e ? e.done ? '已煮過' : report?.unresolved.length ? '待核對' : report?.toBuy.length ? '缺 ' + report.toBuy.length + ' 種' : report?.pending.length ? '份量待確認' : '已安排' : record.length ? '已記錄' : '未安排';
    return btn(e ? 'todayPlan:' + e.id : record.length ? 'calendar' : 'todaySlot:' + meal,
      `<span class="dashMealName">${meal}<small>${status}</small></span><span class="dashNames">${names ? E(names) : '＋ 安排菜單'}</span>${I('arrow')}`, 'dashSlot' + (names ? ' hasMeal' : ''));
  }).join('');
  const expiring = d.alerts.slice(0, 3).map((x) => {
    const days = P.left(x);
    return btn('edit:' + x.id, `${picture(x)}<span class="dashItemText"><b>${E(x.name)}</b><small>${E(P.cats[x.cat])} · ${E(x.expiry)}</small></span><span class="expiryTag ${days < 0 ? 'expired' : ''}">${days < 0 ? '已過期' : days === 0 ? '今日到期' : days + ' 天'}</span>`, 'dashExpiry');
  }).join('');
  const freq = d.frequent.slice(0, 4).map((r, i) => {
    const rate = P.rating(doc, r.name);
    return btn('freq:' + i, `<span class="dishDot">${I('book')}</span><span class="dashItemText"><b>${E(r.name)}</b><small>${rate.count ? '★ ' + rate.average.toFixed(1) + ' · ' : ''}上次 ${E(r.last.slice(5).replace('-', '/'))}</small></span><span class="freqCount">${r.count} 次</span>`, 'dashFrequent');
  }).join('');
  return `<div class="dashboard">
    <section class="dashIntro">
      <div class="dashGreeting"><small>${E(d.today.replaceAll('-', '/'))}　${E(weekday)}</small><h1>今天吃什麼？</h1><p>${E(home?.title || '我家')}的日常料理與食材</p>
        ${btn('settings', '<i></i>' + E(failed ? '同步失敗' : home ? '家庭共用' : memoryOnly ? '暫存體驗' : '本機體驗') + I('down'), 'dashFamily' + (failed ? ' failed' : ''))}</div>
    </section>
    <section class="dashQuick"><div class="dashQuickTop"><span>一鍵推薦</span>${btn('tab:3', '調整配菜條件 ' + I('arrow'), 'dashLink')}</div>
      <div class="dashMeals">
        ${btn('quickMeal:午餐', I('sun')+'<span><b>午餐</b><small>幫我配菜</small></span>'+I('arrow'), 'mealQuick lunch')}
        ${btn('quickMeal:晚餐', I('moon')+'<span><b>晚餐</b><small>幫我配菜</small></span>'+I('arrow'), 'mealQuick dinner')}
      </div><small class="quickInfo">${q.adult} 大 ${q.kids} 小 · ${q.mains} 菜 ${q.soups} 湯 · ${mode}</small>
    </section>
    <section class="dashMetrics" aria-label="庫存摘要">
      ${metric('tab:0','fridge','現有庫存',d.stockCount,'項','stockMetric','')}${metric('due','clock','效期提醒',d.alerts.length,'批','dueMetric',d.expired ? d.expired + ' 批已過期' : '')}${metric('tab:1','basket','待採買',d.shoppingCount,'項','shopMetric','')}
    </section>
    <section class="dashCard todayCard">${heading('今日菜單','calendar','每週菜單')}${slots}</section>
    <section class="dashCard expiryCard">${heading('即將到期','due','查看全部')}${expiring || '<p class="dashEmpty">提醒範圍內沒有到期食材。</p>'}<small class="dashFoot">依效期優先排序 · 提前 ${doc.days} 天提醒</small></section>
    <section class="dashCard frequentCard">${heading('常吃料理','homeSaved','收藏與紀錄')}${freq || '<p class="dashEmpty">記錄煮過的料理後，這裡會依次數整理常吃的菜。</p>'}</section>
    <section class="dashCard recentCard">${heading('最近異動','history','完整紀錄')}${d.logs.map((l) => '<p class="dashLog">'+E(l)+'</p>').join('') || '<p class="dashEmpty">目前沒有異動紀錄。</p>'}</section>
  </div>`;
}
function frequentDish(i) {
  const r = P.dashboard(doc).frequent[+i];
  if (!r) return;
  const f = quickSettings('晚餐');
  const dish = P.recipes(freeDoc(), +f.adult + +f.kids / 2, 120, '', 'restore').find((x) => x.name === r.name);
  if (!dish) return ratingPanel([r.name], close);
  const plan = mealBudget([dish]);
  showMenu({ ...f, mains: dish.soup ? 0 : 1, soups: dish.soup ? 1 : 0, time: 120, strict: false, source: plan.toBuy.length ? 'shop' : 'stock' }, [[dish]], 0, true, close);
}
function addChooser() {
  const option = (action, icon, name, desc) => btn(action, `<span class="addSymbol">${I(icon)}</span><span><b>${name}</b><small>${desc}</small></span>${I('arrow')}`, 'addChoice');
  modal('新增', `<div class="addChoices">
    ${option('addSingle','fridge','新增庫存','新增一樣食材或日用品')}
    ${option('batch','plus','批次新增','一次登記多樣品項')}
    ${option('common','box','常用食材','快速加入常用清單')}
    ${option('addPacking','knife','分肉／分裝','按總重量及每包重量計算')}
    ${option('extra','basket','新增採買','加入要購買的品項')}
  </div>`);
}
function render() {
  if (user && !home?.home) return onboarding();
  if (!doc) return login();
  remember();
  const d = P.dashboard(doc), pending = d.shoppingCount;
  renderedDay = d.today;
  const nav = [[5, 'home', '首頁'], [0, 'fridge', '庫存'], [2, 'plus', ''], [3, 'book', '食譜'], [1, 'basket', '採買']];
  const active = tab === 4 ? 0 : tab;
  app.innerHTML = `<header>${btn('tab:5', I('pot') + '日常食庫', 'brand')}<div class="tools">${btn('search', I('search'), 'icon', '搜尋')}${btn('settings', I('user'), 'icon', '家庭與設定')}</div></header>
  <div class="layout ${tab === 5 ? 'homeLayout' : 'workspaceLayout'}">${tab === 5 ? '<main>' + homeDashboard(d) + '</main>' : `<aside class="workspaceSide"><div class="workspaceFamily"><h2>${E(home?.title || '我家食庫')}</h2><small>${E(failed ? '同步失敗' : home ? '家庭共用' : '本機體驗')}</small></div>
    ${btn('tab:5', I('home')+'<span>回到首頁</span>'+I('arrow'),'workspaceLink')}${btn('due', I('clock')+'<span>效期提醒</span><b>'+d.alerts.length+'</b>','workspaceLink')}${btn('calendar',I('book')+'<span>每週菜單</span>'+I('arrow'),'workspaceLink')}${btn('add',I('plus')+'<span>新增與分裝</span>'+I('arrow'),'workspaceLink')}</aside><main>${[stock, shop, null, recipes, packing][tab]()}</main>`}</div>
  <nav aria-label="主要導覽">${nav.map(([i,k,label]) => `<button type="button" data-a="${i === 2 ? 'add' : 'tab:' + i}" class="${i === 2 ? 'fab' : active === i ? 'active' : ''}" ${i === 2 ? 'aria-label="新增"' : active === i ? 'aria-current="page"' : ''}>${I(k)}${label}${i === 1 && pending ? '<sup>'+pending+'</sup>' : ''}</button>`).join('')}</nav>`;
  calc();
  mealLabel();
}
// Inventory, shopping, and cooking dialogs.
function switcher(name, options, active) {
  return (
    '<div class="choices setting">' +
    options
      .map(
        ([id, text]) =>
          `<label><input type="radio" name="${name}" value="${id}" ${String(active) === id ? 'checked' : ''}><span>${text}</span></label>`,
      )
      .join('') +
    '</div>'
  );
}
function measureFields(x, extra) {
  return `<div class="grid">${num('數量', 'qty', x.qty, extra ? 1 : 0)}${field('單位（選填）', 'unit', x.unit, 'placeholder="自訂或留白" maxlength="8"')}</div>
  <div class="unitRow"></div>
  ${extra ? '' : '<div id="packPanel"><label><span id="packText"></span><input name="piece" type="number" min="0" max="999999" inputmode="numeric" placeholder="不知道也能配菜"></label></div>'}`;
}
function measureEvents(x, extra) {
  const form = sheet.querySelector('form'),
    f = form.elements,
    row = form.querySelector('.unitRow');
  let target = '',
    savedKey = '',
    typed = false;
  function refresh() {
    const simple = f.record?.value === 'simple';
    if (f.record) {
      $('#countFields').hidden = simple;
      $('#presenceFields').hidden = !simple;
      f.qty.disabled = simple;
      f.unit.disabled = simple;
      f.low.disabled = simple;
      $('#lowField').hidden = simple;
      $('#recordHint').textContent = simple
        ? '有就能配菜。煮完只要選「還有」或「用完」。'
        : '照家裡的習慣記就好。可直接點選或自訂單位。';
    }
    const name = f.namedItem('name')?.value ?? x.name;
    const alias = f.foodKey && f.foodKey.value !== 'auto' ? f.foodKey.value : P.ingredient(name);
    const base = P.recipeUnit(name, doc, alias);
    const u = f.unit.value.trim() || '份';
    const presets = [
      ...new Set([base, '包', '盒', '顆', '塊', '片', '袋', '瓶', '克', '份'].filter(Boolean)),
    ];
    row.innerHTML = presets.map((k, i) => btn('setUnit' + i, k, k === u ? 'on' : '')).join('');
    presets.forEach(
      (k, i) =>
        (actions['setUnit' + i] = () => {
          if (f.buying && u !== k) f.qty.value = k === x.unit ? f.buying.value : 1;
          f.unit.value = k;
          refresh();
        }),
    );
    if (extra) return;
    target = base || '克';
    const signature = u + '|' + target;
    if (savedKey !== signature) {
      f.piece.value =
        u === x.unit && x.packUnit === target
          ? x.packSize
          : u === x.unit && target === '克' && x.grams
            ? x.grams
            : '';
      savedKey = signature;
    }
    const direct = P.factor({ unit: u, name, grams: 0 }, target, alias);
    $('#packPanel').hidden = !!direct || simple;
    f.piece.disabled = !!direct || simple;
    $('#packText').textContent = '每' + u + '幾' + target + '？（選填）';
  }
  f.record?.forEach((el) => (el.onchange = refresh));
  f.namedItem('name')?.addEventListener('input', refresh);
  f.unit.oninput = () => {
    if (f.buying && !typed) {
      f.qty.value = 1;
      typed = true;
    }
    refresh();
  };
  refresh();
  applyMapping(form, x, refresh);
  return () => target;
}
function edit(id, extra = false, preset = null) {
  const key = extra ? 'shopping' : 'items',
    x = doc[key].find((t) => t.id === id) || { ...P.item('', Math.max(cat, 0), 1, '', 0), ...preset };
  const record = !id || x.toggle ? 'simple' : 'count';
  let target;
  modal(
    `${id ? '編輯' : '新增'}${extra ? '採買' : '庫存'}`,
    `${nameInput(x.name)}${extra ? '' : recipeMapping(x)}${category(x.cat)}
 ${!extra && (scheduleView().reserved.has(x.id) || scheduleView().unknown.has(x.id)) ? '<div class="lightNote">這批已安排在菜單內，修改後會重新計算預留與缺料。</div>' : ''}
 ${
   extra
     ? measureFields(x, true)
     : `
 <div class="recordTitle">怎麼記？</div>${switcher(
   'record',
   [
     ['simple', '只記有沒有'],
     ['count', '記數量'],
   ],
   record,
 )}
 <small id="recordHint"></small>
 <div id="presenceFields">${switcher(
   'present',
   [
     ['1', '有'],
     ['0', '用完'],
   ],
   x.qty ? '1' : '0',
 )}</div>
 <div id="countFields">${measureFields(x, false)}</div>
 ${exp(x.expiry)}
 ${stockFields(x)}
 <details class="advanced" ${x.note || x.low ? 'open' : ''}><summary>備註與補貨提醒</summary><div id="lowField">${num('剩多少要補貨', 'low', x.low)}</div>
 ${field('備註', 'note', x.note, 'maxlength="160" placeholder="例如：下層左邊"')}</details>`
 }
 ${submit('儲存')}${id ? btn('delete', '刪除品項', 'danger wide') : ''}`,
    async (v) => {
      const file = !extra && $('#foodPhoto')?.files[0];
      const image = file ? await shrinkPhoto(file) : null;
      const simple = v.record === 'simple',
        name = v.name.trim();
      if (!name) throw Error('請填寫品名。');
      let z = {
        id: x.id,
        name,
        cat: +v.cat,
        unit: (simple ? x.unit : v.unit.trim()) || '份',
        qty: simple ? +v.present : +v.qty,
      };
      if (!extra) {
        Object.assign(z, {
          toggle: simple,
          low: simple ? 0 : +v.low,
          expiry: v.expiry,
          note: v.note.trim(),
          location: v.location.trim(),
          opened: v.opened,
          grams: 0,
        });
        if (simple && x.toggle && name === x.name) z.grams = x.grams;
        if (!simple) {
          if (z.unit === x.unit && name === x.name && (target() !== '克' || v.piece === undefined))
            z.grams = x.grams;
          if (+v.piece > 0) {
            if (target() === '克') z.grams = +v.piece;
            else {
              z.packUnit = target();
              z.packSize = +v.piece;
            }
          }
        }
      }
      return save((id ? '更新' : '新增') + z.name, (d) => {
        if (
          !extra &&
          z.cat !== 4 &&
          (v.foodKey !== 'auto' || P.kitchen(d).aliases.some((a) => a[0] === P.normalize(z.name)))
        )
          P.mapFood(d, z.name, v.foodKey);
        if (!extra) {
          const had = P.stockInfo(d).common.some((t) => P.stockGroup(t) === P.stockGroup(z));
          if (v.common || had) P.setCommon(d, z, !!v.common);
          if (image || v.removePhoto) P.setImage(d, z.name, image || '');
        }
        if (id) d[key][d[key].findIndex((t) => t.id === id)] = z;
        else d[key].unshift(z);
        if (!extra && !id) {
          reset();
          tab = 0;
        }
      });
    },
    {
      delete: () =>
        ask('刪除品項', `確定刪除「${x.name}」？`, () =>
          save('刪除' + x.name, (d) => (d[key] = d[key].filter((t) => t.id !== id))),
        ),
    },
  );
  target = measureEvents(x, extra);
}
function purchased(id) {
  const x = [...P.lists(doc).low, ...doc.shopping].find((t) => t.id === id);
  const same = doc.items.find((t) => t.id === id);
  const qty = same ? Math.max(1, x.low + 1 - x.qty) : x.qty;
  modal(
    '買好了 · ' + x.name,
    `${
      x.toggle
        ? '<p>確認後將這項食材記成「有」。</p>'
        : `
 <input type="hidden" name="buying" value="${qty}"><small>原清單為 ${qty} ${E(x.unit)}，可直接改成實際買回的包裝。</small>
 ${measureFields({ ...x, qty }, true)}`
    }
 ${exp(x.qty && P.left(x) >= 0 ? x.expiry : '')}${submit('確認入庫')}`,
    (v) =>
      save(x.name + ' 已入庫', (d) => {
        const unit = x.toggle ? x.unit : v.unit.trim() || '份';
        const source =
          unit === x.unit
            ? x
            : {
                id: same ? P.id() : x.id,
                cat: x.cat,
                name: x.name,
                unit,
                location: same?.location || '',
              };
        P.buy(d, source, x.toggle ? 1 : +v.qty, v.expiry);
      }),
  );
  if (!x.toggle) measureEvents(x, true);
}
async function copyText(t) {
  try {
    await navigator.clipboard.writeText(t);
    close();
    toast('已複製，可以貼給家人了');
  } catch {
    modal('長按複製', `<textarea readonly rows="9">${E(t)}</textarea>`);
    sheet.querySelector('textarea').select();
  }
}
function share() {
  const { low, extra, have } = P.lists(doc);
  return copyText(
    '🛒 請幫忙買\n' +
      ([
        ...low.map((x) => `・${x.name}（剩 ${x.qty} ${x.unit}）`),
        ...extra.map((x) => `・${x.name} ${x.qty} ${x.unit}`),
      ].join('\n') || '目前沒有') +
      '\n\n🏠 家裡已經有，不用買\n' +
      (have.map((x) => x.name).join('、') || '無'),
  );
}
function recipeRef(r) {
  return r.url
    ? `<a class="recipeRef" href="${E(r.url)}" rel="noreferrer noopener" target="_blank">料理靈感 · ${E(r.source)} ↗</a>`
    : '';
}
function stockLabel(x) {
  if (x.toggle) return x.grams ? '有 · ' + x.grams + ' 克' : '有';
  return (
    x.qty +
    ' ' +
    x.unit +
    (x.packSize ? ' × ' + x.packSize + ' ' + x.packUnit : x.grams ? ' × ' + x.grams + ' 克' : '')
  );
}
function partNote(p) {
  const amount = p.name + ' ' + p.qty + ' ' + p.unit;
  const note = p.have < p.qty ? '缺 ' + (p.qty - p.have) + ' ' + p.unit : '足夠';
  const detail = p.stock.map((x) => stockLabel(x)).join('＋');
  const rule =
    p.unit === '片' && p.stock.some((x) => x.unit.trim() === '塊' && !x.toggle) ? ' · 1 塊算 1 片' : '';
  if (p.unknown)
    return (
      p.name +
      ' · 家裡' +
      (detail === '有' ? '有' : '有 ' + E(detail)) +
      '（建議 ' +
      p.qty +
      ' ' +
      p.unit +
      '）'
    );
  return amount + (detail ? '（庫存 ' + E(detail) + '，' + note + '）' : '（' + note + '）') + rule;
}
function stockKitchen(state) {
  if (!state) {
    if (!$('#recipe').reportValidity()) return;
    remember();
    state = {
      focus: new Set(),
      all: false,
      ready: !!filters.strict && filters.source === 'stock',
      chosen: new Map(),
    };
  }
  const { focus, chosen } = state;
  const people = +filters.adult + +filters.kids / 2;
  const batches = new Map();
  for (const x of P.fresh(freeDoc())) {
    const k = P.food(doc, x.name);
    if (!k) continue;
    if (!batches.has(k)) batches.set(k, []);
    batches.get(k).push(x);
  }
  const keys = [...batches.keys()];
  const meal = filters.meal;
  const rows = () => [...chosen.values()];
  const counts = () => ({
    mains: rows().filter((r) => !r.soup).length,
    soups: rows().filter((r) => r.soup).length,
  });
  function preview() {
    if (!chosen.size || mealBudget(rows()).toBuy.length) return;
    showMenu(
      { ...filters, ...counts(), source: 'stock', time: 120, strict: state.ready, mix: true },
      [rows()],
      0,
      false,
      () => stockKitchen(state),
    );
  }
  modal(
    '用庫存組菜',
    `<div class="mealmeta">${meal} · ${filters.adult} 大 ${filters.kids} 小　依目前人數估算</div>
  <div class="mixHead"><b>想用哪些食材？</b>${btn('clearFocus', '清除篩選', 'link')}</div>
  <div class="mixChips">${
    keys
      .map((k, i) => {
        const list = batches.get(k),
          label = list[0].name;
        return `<button type="button" aria-pressed="${focus.has(k)}" data-a="mixKey${i}">${E(label)} <small>${E(list.map((x) => (x.toggle ? '有' : x.qty + x.unit)).join('＋'))}</small></button>`;
      })
      .join('') || '<small>目前沒有可搭配的食材。請先登記庫存，或檢查品名和效期。</small>'
  }</div>
  <div class="mixChecks"><label class="check"><input type="checkbox" id="mixAll" ${state.all ? 'checked' : ''}>同一道用齊所選</label>
  <label class="check"><input type="checkbox" id="mixReady" ${state.ready ? 'checked' : ''}>只看足量</label></div>
  <small class="mixHelp">未選時列出所有能搭配的料理。只記「有」也能選，食譜用量可自行調整。</small>
  <div id="mixCount" aria-live="polite"></div><div id="mixResults"></div>
  <div class="mixBar"><div id="mixSelection"></div>${primary('mixReview', '查看整餐')}</div>`,
    null,
    {
      clearFocus: () => {
        focus.clear();
        refresh();
      },
      mixReview: preview,
    },
  );
  keys.forEach((k, i) => {
    actions['mixKey' + i] = () => {
      if (focus.has(k)) focus.delete(k);
      else focus.add(k);
      refresh();
    };
  });
  $('#mixAll').onchange = (e) => {
    state.all = e.target.checked;
    refresh();
  };
  $('#mixReady').onchange = (e) => {
    state.ready = e.target.checked;
    refresh();
  };
  function update() {
    const { mains, soups } = counts(),
      plan = mealBudget(rows());
    const review = $('[data-a="mixReview"]');
    review.disabled = !chosen.size;
    review.textContent = chosen.size
      ? '查看' + meal + ' · ' + mains + ' 菜 ' + soups + ' 湯'
      : '請先選一道料理';
    $('#mixSelection').innerHTML =
      rows()
        .map((r, i) => btn('dropMix' + i, r.name + ' ×', 'mixTag', '移除' + r.name))
        .join('') +
      (plan.pending.length
        ? '<small>建議用量 · ' +
          plan.pending.map((p) => p.name + ' ' + p.qty + ' ' + p.unit).join('、') +
          '</small>'
        : '');
    rows().forEach(
      (r, i) =>
        (actions['dropMix' + i] = () => {
          chosen.delete(r.name);
          update();
        }),
    );
    $('#mixResults')
      .querySelectorAll('button')
      .forEach((b, i) => {
        const r = list[i],
          selected = chosen.has(r.name);
        const gap = r.parts
          .map((p) => ({
            ...p,
            missing: p.qty + (plan.items.find((x) => x.key === p.key)?.qty || 0) - p.have,
          }))
          .filter((p) => p.missing > 0 && (!p.unmeasured || state.ready));
        const full = r.soup ? soups >= 3 : mains >= 6;
        b.disabled = !selected && (full || gap.length > 0);
        b.setAttribute('aria-pressed', String(selected));
        b.textContent = selected ? '已選 ✓' : full ? '已達上限' : gap.length ? '共用不足' : '＋ 選取';
        b.setAttribute('aria-label', r.name + ' ' + b.textContent);
        b.parentElement.querySelector('.mixReason').textContent =
          !selected && gap.length
            ? '整餐還差 ' + gap.map((p) => p.name + ' ' + p.missing + ' ' + p.unit).join('、')
            : '';
      });
  }
  let list = [];
  function refresh() {
    keys.forEach((k, i) =>
      $('[data-a="mixKey' + i + '"]').setAttribute('aria-pressed', String(focus.has(k))),
    );
    list = P.combinations(freeDoc(), people, [...focus], state.all).filter(
      (r) => !state.ready || !r.parts.some((p) => p.unknown),
    );
    const n = list.filter((r) => r.soup).length;
    $('#mixCount').textContent = '可搭配 ' + (list.length - n) + ' 道菜、' + n + ' 道湯';
    $('#mixResults').innerHTML =
      list
        .map((r, i) => {
          const pending = r.parts.some((p) => p.unknown);
          return `<div class="mixDish"><details><summary><strong>${r.name}</strong> ${I('down')}<small>${r.min} 分鐘 · ${r.soup ? '湯品' : '菜色'} · <em class="${pending ? '' : 'ok'}">${pending ? '有食材' : '足量'}</em></small></summary>
      <div class="mixParts">${r.parts.map(partNote).join('<br>')}</div>
      <ol>${r.steps.map((s) => '<li>' + s + '</li>').join('')}</ol>${recipeRef(r)}</details>
      ${btn('mixDish' + i, '＋ 選取', 'mixAdd')}<small class="mixReason"></small></div>`;
        })
        .join('') || '<p>沒有符合條件的組合。可以減少勾選的食材、調整人數，或回庫存補上數量。</p>';
    list.forEach(
      (r, i) =>
        (actions['mixDish' + i] = () => {
          if (chosen.has(r.name)) chosen.delete(r.name);
          else chosen.set(r.name, r);
          update();
        }),
    );
    update();
  }
  refresh();
}
function catalogue(prev = null) {
  if (!$('#recipe').reportValidity()) return;
  remember();
  const servings = Math.max(1, +filters.adult || 1) + (+filters.kids || 0) / 2;
  const library = P.recipes(freeDoc(), servings, 120, '').map((r) => ({
    ...r,
    short: r.parts.filter((p) => p.have < p.qty && !p.unknown).length,
    pending: r.parts.some((p) => p.unknown),
  }));
  library.sort(
    (a, b) =>
      a.short - b.short ||
      Number(a.pending) - Number(b.pending) ||
      a.min - b.min ||
      a.name.localeCompare(b.name, 'zh-TW'),
  );
  const saved = P.kitchen(doc).stars;
  const groups = ['全部', '菜色', '湯品', '肉類', '海鮮', '蔬菜', '蛋豆', '主食'];
  let group = prev?.group || '全部';
  let searchTerm = '',
    keepReady = false,
    keepExact = false;
  function results() {
    searchTerm = $('#bookSearch').value;
    keepReady = $('#bookReady').checked;
    keepExact = $('#bookExact').checked;
    const term = $('#bookSearch')
      .value.trim()
      .replaceAll('蕃', '番')
      .replaceAll('蛤蠣', '蛤蜊')
      .replaceAll('胡蘿蔔', '紅蘿蔔');
    const key = P.food(doc, term);
    const visible = library.filter(
      (r) =>
        !r.excluded &&
        (group === '全部' || (group === '菜色' && !r.soup) || group === r.category) &&
        (!$('#bookReady').checked || (!r.short && (!$('#bookExact').checked || !r.pending))) &&
        (r.name.includes(term) ||
          r.parts.some((p) => p.key === key || p.name.includes(term) || p.x?.name.includes(term))),
    );
    $('#bookTotal').textContent =
      `${visible.length} 道 · ${filters.adult || 1} 大 ${filters.kids || 0} 小份量`;
    $('#bookList').innerHTML =
      visible
        .map(
          (r) => `<details class="course bookRow"><summary>
      <span class="genre g${groups.indexOf(r.category)}">${r.category}</span>
      <span><strong>${r.name}</strong><small>${r.min} 分鐘　<em class="${!r.short ? 'ready' : ''}">${r.short ? '缺 ' + r.short + ' 種' : r.pending ? '有食材' : '庫存足夠'}</em></small></span>${I('down')}</summary>
      <p>${r.parts.map(partNote).join('<br>')}</p>
      <ol>${r.steps.map((step) => '<li>' + step + '</li>').join('')}</ol>
      ${recipeRef(r)}<div class="bookOpts">${btn('favoriteBook' + library.indexOf(r), saved.includes(r.name) ? '♥ 取消收藏' : '♡ 收藏這道')}${btn('startBook' + library.indexOf(r), '指定這道配餐')}</div>${btn('bookPick' + library.indexOf(r), r.short ? '查看缺料與採買' : r.pending ? '查看食譜與用量' : '查看用量與扣庫存', 'dashed')}</details>`,
        )
        .join('') || '<p>找不到符合的料理。請檢查家庭偏好、食材名稱或庫存篩選。</p>';
  }
  modal(
    '食譜庫',
    `<div class="shelf">
    <div class="search">${I('search')}<input id="bookSearch" type="search" maxlength="60" placeholder="搜菜名或食材，例如排骨" aria-label="搜尋食譜"></div>
    <div class="cookfilters">${groups.map((g, i) => btn('bookGroup' + i, g, g === group ? 'on' : '')).join('')}</div>
    <div class="top"><label class="check"><input id="bookReady" type="checkbox">家裡有食材</label><label class="check"><input id="bookExact" type="checkbox">確定足量</label><small id="bookTotal" aria-live="polite"></small></div>
    </div><div id="bookList"></div><small>份量與步驟為家常版估算。新增食譜的參考連結需連網開啟。</small>`,
    null,
  );
  if (prev) $('#bookSearch').value = prev.term;
  $('#bookSearch').oninput = results;
  $('#bookReady').onchange = () => {
    if (!$('#bookReady').checked) $('#bookExact').checked = false;
    results();
  };
  $('#bookExact').onchange = () => {
    if ($('#bookExact').checked) $('#bookReady').checked = true;
    results();
  };
  if (filters.strict && filters.source === 'stock')
    $('#bookReady').checked = $('#bookExact').checked = true;
  document.querySelectorAll('.cookfilters button').forEach((b, i) => {
    actions['bookGroup' + i] = () => {
      group = groups[i];
      document
        .querySelectorAll('.cookfilters button')
        .forEach((el) => el.classList.toggle('on', el === b));
      results();
      sheet.scrollTop = 0;
    };
  });
  library.forEach((r, i) => {
    actions['favoriteBook' + i] = () =>
      favorite([r], filters.meal, false, () =>
        catalogue({
          group,
          term: $('#bookSearch')?.value || searchTerm,
          open: r.name,
          ready: keepReady,
          exact: keepExact,
        }),
      );
    actions['startBook' + i] = () => {
      const v = { ...filters, required: r.name, time: Math.max(filters.time, r.min) };
      if (r.soup) v.soups = Math.max(1, +v.soups);
      else v.mains = Math.max(1, +v.mains);
      if (v.time !== filters.time || +v.mains !== +filters.mains || +v.soups !== +filters.soups)
        return ask(
          '調整這一餐',
          r.name +
            ' 需要 ' +
            r.min +
            ' 分鐘。這次使用 ' +
            v.mains +
            ' 菜 ' +
            v.soups +
            ' 湯、每道最多 ' +
            v.time +
            ' 分鐘。',
          () => suggest(v),
        );
      suggest(v);
    };
    actions['bookPick' + i] = () =>
      showMenu(
        {
          ...filters,
          adult: filters.adult || 1,
          kids: filters.kids || 0,
          mains: +!r.soup,
          soups: +r.soup,
          source: r.short ? 'shop' : 'stock',
        },
        [[r]],
        0,
        true,
      );
  });
  if (prev) {
    $('#bookReady').checked = prev.ready;
    $('#bookExact').checked = prev.exact;
  }
  results();
  if (prev?.open) {
    const row = [...document.querySelectorAll('.bookRow')].find(
      (e) => e.querySelector('strong').textContent === prev.open,
    );
    if (row) {
      row.open = true;
      row.scrollIntoView({ block: 'center' });
    }
  }
}

function suggest(v) {
  const sets = P.menus(freeDoc(), { ...v, shuffle: true, includeMix: v.source === 'stock' });
  if (!sets.length)
    return modal(
      '目前條件湊不齊這一餐',
      `<p>找不到符合 ${+v.mains} 菜 ${+v.soups} 湯的組合。請檢查家庭偏好與食材，或減少道數、放寬時間。</p>
    ${v.strict ? '<p>目前只選確定足量的料理。可以放寬條件，讓只記「有」的食材也能配菜。</p>' + primary('loosen', '有食材就配') : '<p>有食材就能配。過期、已用完或確定不夠的食材不列入。</p>'}
    ${primary('mixInstead', '用庫存組菜，自己挑選')}${btn('relax', '改用可補買食材', 'wide')}${btn('close', '調整條件', 'wide')}`,
      null,
      {
        loosen: () => {
          $('#recipe').elements.strict.checked = false;
          $('.precision small').textContent = '有食材就能配，不必換算';
          remember();
          suggest({ ...v, strict: false });
        },
        mixInstead: () => stockKitchen(),
        relax: () => {
          $('#recipe').elements.source.value = 'shop';
          remember();
          suggest({ ...v, source: 'shop' });
        },
      },
    );
  showMenu({ ...v }, sets, 0, false, null, { locked: v.required ? [v.required] : [], seen: [] });
}
function showMenu(f, sets, index, fromBook = false, backMix = null, state = { locked: [], seen: [] }) {
  const rows = sets[index],
    plan = mealBudget(rows, f.planId),
    { toBuy: missing, pending, items, uses, manual } = plan;
  const canUse = uses.length || manual.length;
  const author = home?.members?.find((x) => x.uid === user?.id)?.nick || '本機';
  const finish = (d) =>
    P.completePlan(d, f.planId, rows, { meal: f.meal, adult: +f.adult, kids: +f.kids, author });
  const afterCook = () => {
    if (f.planId) openCalendar(P.date());
  };
  const k = P.kitchen(doc),
    names = rows.map((r) => r.name);
  const favoriteMeal = k.saved.some((s) => s.meal === f.meal && s.names.join('|') === names.join('|'));
  const draw = (next = rows) => showMenu(f, [next], 0, fromBook, backMix, state);
  const editLinks = {};
  function replace(only = -1) {
    const changed = P.rotate(freeDoc(f.planId), f, rows, state.locked, only, state.seen);
    if (changed.every((r, i) => r.name === rows[i].name))
      return toast(
        state.locked.length === rows.length
          ? '全部已鎖定，先解鎖一道再換。'
          : '目前沒有其他符合條件的搭配。',
      );
    state.seen = [...new Set([...state.seen, ...names])].slice(-60);
    draw(changed);
  }
  rows.forEach((r, i) => {
    editLinks['pinDish' + i] = () => {
      state.locked = state.locked.includes(r.name)
        ? state.locked.filter((n) => n !== r.name)
        : [...state.locked, r.name];
      draw();
    };
    editLinks['swapDish' + i] = () => replace(i);
    editLinks['starDish' + i] = () => favorite([r], f.meal, false, () => draw());
  });
  const title = `${f.meal} · ${f.mains} 菜 ${f.soups} 湯`;
  const changed = missing.length && f.source === 'stock';
  const fmt = (p) => `${p.name} ${p.qty} ${p.unit}`;
  const gap = (p) => `${p.name} ${p.missing} ${p.unit}`;
  const summary = rows.map((r) => `${r.soup ? '湯' : '菜'}｜${r.name}（${r.min} 分鐘）`);
  if (!fromBook && !f.planId) recent[f.meal] = { f, rows, state };
  if (!fromBook && $('#recipe')) render();
  const text = [
    title + '　' + f.adult + ' 大 ' + f.kids + ' 小',
    ...summary,
    '',
    '整餐用量',
    items.map(fmt).join('、'),
    missing.length ? '還要買：' + missing.map(gap).join('、') : pending.length ? '' : '庫存足夠',
    ...(pending.length ? ['依手邊份量調整：' + pending.map(fmt).join('、')] : []),
  ].join('\n');
  modal(
    title,
    `<div class="mealmeta">${f.adult} 大 ${f.kids} 小　·　${f.mix ? '用庫存組菜' : f.source === 'stock' ? '只用現有庫存' : '可補買食材'}　·　${rows.length} 道料理</div>
    <div class="mealstatus ${missing.length ? 'shortage' : ''}">${missing.length ? (changed ? '庫存有變動 · ' : '') + '還缺 ' + missing.length + ' 種食材' : pending.length ? '食材齊全，份量可調整' : '整餐庫存足夠'}
    ${missing.length ? '<small>' + missing.map(gap).join('、') + '</small>' : ''}
    ${pending.length ? '<small>' + pending.map((p) => p.name).join('、') + ' 已有，用量可依手邊份量調整。</small>' : ''}</div>
    <div class="menubar">${f.planId ? '' : btn('next', '換一組', 'link')}${btn('starMeal', favoriteMeal ? '♥ 已收藏整餐' : '♡ 收藏整餐', 'link')}${btn('shareMeal', I('copy') + '複製', 'link')}</div>
    <div class="planMealTools">${f.planId ? '' : btn('arrangeMeal', '＋ 排入週菜單', 'dashed')}${btn('rateMeal', '料理評分', 'dashed')}</div>
    ${rows
      .map(
        (
          r,
          i,
        ) => `<div class="dishLine ${state.locked.includes(r.name) ? 'frozen' : ''}"><details class="course" ${rows.length === 1 ? 'open' : ''}><summary>${picture({ name: r.parts[0].name, cat: 1 })}<span><strong>${r.name}</strong><small>${r.soup ? '湯品' : '菜色'} · ${r.min} 分鐘　看食譜</small></span>${I('down')}</summary>
      <p>${r.parts.map(fmt).join('、')}</p><ol>${r.steps.map((s) => '<li>' + s + '</li>').join('')}</ol>${recipeRef(r)}</details>
      ${f.planId ? '' : dishTools(r, i, state, k.stars.includes(r.name))}</div>`,
      )
      .join('')}
    <h3>整餐用量</h3>
    ${items.map((p) => `<div class="line">${fmt(p)}<small class="${p.missing && !p.unknown ? 'danger' : ''}">${p.missing && p.unknown ? (p.stock.every((x) => x.toggle && !x.grams) ? '家裡有' : '庫存 ' + E(p.stock.map(stockLabel).join('＋'))) : p.missing ? '有 ' + (p.qty - p.missing) + '，補 ' + p.missing + ' ' + p.unit : '足夠'}</small></div>`).join('')}
    ${missing.length ? primary('need', I('basket') + '把缺料加入採買') : canUse ? primary('use', '煮好了，更新庫存') : ''}
    ${missing.length && canUse ? btn('use', '只核對已有的食材', 'wide') : ''}
    ${!canUse ? btn('recordOnly', '只記錄已煮過', 'wide') : ''}
    ${scheduleView().reserved.size ? ' <small>整餐庫存已扣除其他已安排菜單的預留量。</small>' : ''}
    ${backMix ? btn('backMix', f.planId ? '返回週菜單' : fromBook ? '返回收藏' : '返回組菜', 'wide') : fromBook ? btn('catalogue', '返回食譜庫', 'wide') : btn('close', '返回調整', 'wide')}`,
    null,
    {
      backMix,
      ...editLinks,
      next: () => replace(),
      starMeal: () => favorite(rows, f.meal, true, () => draw()),
      shareMeal: () => copyText(text),
      arrangeMeal: () => arrangeMeal(f, rows),
      rateMeal: () => ratingPanel(names, () => draw()),
      recordOnly: () =>
        ask('記錄已煮過', '只新增今天的料理紀錄，不扣庫存。確定？', async () => {
          await save(title + ' 已記錄烹調', finish);
          if (!fromBook) delete recent[f.meal];
          render();
          afterCook();
        }),
      need: () => {
        const check = structuredClone(doc);
        P.addMissing(check, missing);
        if (JSON.stringify(check.shopping) === JSON.stringify(doc.shopping))
          return toast('採買清單已有這些食材，請核對包裝數量。');
        return save(f.meal + '缺料已整合到採買清單', (d) => P.addMissing(d, missing));
      },
      use: () =>
        modal(
          '更新這餐的庫存',
          `<div class="mealmeta">${title} · 確認後記錄已煮，供下次減少重複</div>
        ${
          manual.length
            ? `<div class="lightNote">不用換算食譜單位。還有就保留，用完再標記。</div>
        ${manual
          .map(
            (u) => `<div class="quickUse">
          <b>${E(u.name)}</b><small>${u.toggle ? '有' : u.max + ' ' + E(u.unit)}${u.expiry ? ' · ' + E(u.expiry) + ' 到期' : ''}</small>
          ${
            u.toggle || u.max === 1
              ? switcher(
                  u.id,
                  [
                    ['0', '還有'],
                    ['1', '用完'],
                  ],
                  '0',
                )
              : `
          <div class="usedPacks"><label>用掉幾${E(u.unit)}？<input required name="${u.id}" type="number" inputmode="numeric" min="0" max="${u.max}" value="0"></label>
          ${btn('all' + u.id, '全用完', 'pill')}</div>`
          }
        </div>`,
          )
          .join('')}`
            : ''
        }
        ${uses.length ? '<h3>核對扣除量</h3><small>已依食譜預填，優先扣除快到期的批次，可直接修改。</small>' : ''}
        ${uses
          .map(
            (
              u,
            ) => `<label class="line"><span>${E(u.name)}（${E(u.unit)}）<small>可用 ${u.max} ${E(u.unit)} · ${E(u.expiry || '無效期')}</small></span>
          <input required name="${u.id}" type="number" inputmode="numeric" min="0" max="${u.max}" value="${u.amount}"></label>`,
          )
          .join('')}
        ${submit('確認煮過並更新庫存')}${btn('backMenu', '返回菜單', 'wide')}`,
          async (values) => {
            await save(title + ' 已記錄烹調', (d) => {
              P.consume(d, [...uses, ...manual], values);
              finish(d);
            });
            if (!fromBook) delete recent[f.meal];
            render();
            afterCook();
          },
          {
            ...Object.fromEntries(
              manual.map((u) => [
                'all' + u.id,
                () => {
                  sheet.querySelector('form').elements[u.id].value = u.max;
                },
              ]),
            ),
            backMenu: () => draw(),
          },
        ),
    },
  );
}
function deduct(out, unknown) {
  const list = P.fresh(doc).sort((a, b) => Number(b.id in out) - Number(a.id in out));
  modal(
    '核對用量',
    `<p>輸入要扣除的庫存數量。無法直接換算時會保留原有數量，可手動調整。</p>${unknown.length ? `<p class="danger">未能辨識或有多批同名品項：${E(unknown.join('、'))}</p>` : ''}
 ${list.map((x) => `<label class="line"><span>${E(x.name)}<small>剩 ${x.qty} ${E(x.unit)} ${E(x.expiry)}</small>${reservedLabel(x)}</span><input name="${x.id}" type="number" min="0" max="${x.qty}" value="${out[x.id] || 0}" required></label>`).join('')}
 ${list.length ? submit('確認扣庫存') : '<p>沒有可扣除的食材。</p>'}`,
    (v) => {
      if (!Object.values(v).some((n) => +n)) throw Error('請填入使用數量。');
      const apply = () =>
        save('已扣除食材', (d) => {
          for (const x of d.items) if (+v[x.id]) x.qty -= +v[x.id];
          if ($('#paste')) $('#paste').value = '';
        });
      if (
        list.some(
          (x) =>
            +v[x.id] &&
            (scheduleView().unknown.has(x.id) ||
              (scheduleView().reserved.has(x.id) &&
                (x.qty - +v[x.id]) * scheduleView().reserved.get(x.id).scale <
                  scheduleView().reserved.get(x.id).amount)),
        )
      )
        return ask('核對已預留庫存', '扣除後可能會造成已安排的菜單缺料。仍要更新實際庫存嗎？', apply);
      return apply();
    },
  );
}
// Household membership and snapshot management.
function settings() {
  const line = (a, t) => btn(a, t + I('arrow'), 'line wide');
  modal(
    '家庭與設定',
    `<strong>${E(home?.title || (memoryOnly ? '暫存體驗' : '本機體驗'))}</strong><p>${user ? E(user.email) + ' · ' + (failed ? '同步失敗' : '已連結雲端') : memoryOnly ? '此環境關閉後即清除資料，請先匯出。' : '資料只保存在目前的瀏覽器。'}</p>
 ${user ? line('family', '成員與邀請') + line('sync', '立即同步') + line('password', '更改密碼') : client ? line('login', '登入或註冊') : '<p>部署並連結 Supabase 後即可與家人共用。</p>'}
 ${line('days', '提前 ' + doc.days + ' 天提醒')}${line('history', '最近異動')}${line('photosList', '管理食材照片')}${home?.owner ? line('backups', '雲端備份與還原') : ''}
 ${line('export', '匯出 JSON 備份')}${!user || home.owner ? line('import', '匯入備份') : ''}
 ${line('help', '使用說明')}${user ? line('logout', '登出') : line('clear', '清空本機資料') + line('demo', '重新載入範例')}
 <small>日常食庫 V${E(CONFIG.version)}</small>`,
  );
}
function family() {
  modal(
    '家庭成員',
    `<h3>${E(home.title)}</h3>${home.members.map((m) => `<div class="line">${E(m.nick)} ${m.uid === user.id ? '（我）' : ''}${m.owner ? '<small>管理員</small>' : home.owner ? btn('remove:' + m.uid, '移除', 'danger') : ''}</div>`).join('')}
 ${
   home.owner
     ? `${btn('rename', '更改家庭名稱', 'wide')}<p>邀請碼有效 24 小時，限一人使用。重新產生後，舊碼就會失效。</p>
 ${home.invite && Date.parse(home.expires) > Date.now() ? `<textarea readonly rows="2">${E(home.invite)}</textarea>${primary('inviteCopy', '複製邀請碼')}${btn('revoke', '撤銷邀請', 'wide')}` : ''}${primary('invite', '產生新邀請碼')}`
     : btn('leave', '退出家庭', 'danger wide')
 }`,
  );
}
async function backups() {
  const { copies } = await rpc('backups');
  modal(
    '雲端備份與還原',
    `<p>保留最近 20 次變更前的資料，以及 5 份手動備份。還原不影響帳號與成員。</p>${primary('backup', '立即備份')}
 ${copies.map((c) => `<div class="line"><span>${new Date(c.created).toLocaleString('zh-TW', { hour12: false })}<small>${c.manual ? '手動' : '自動'} · ${c.count} 項庫存</small></span>${btn('restore:' + c.id, '還原', 'pill')}</div>`).join('')}`,
  );
}
function download() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }));
  a.download = `Pantry-${P.date()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function upload() {
  modal(
    '匯入備份',
    '<input id="file" type="file" required accept=".json,application/json">' + submit('檢查備份'),
    async () => {
      let file = $('#file').files[0];
      if (!file || file.size > 2000000) throw Error('檔案超過 2 MB。');
      const d = JSON.parse(await file.text());
      if (!P.valid(d)) throw Error('無效的日常食庫備份。');
      ask(
        '確認覆蓋',
        `將以 ${d.items.length} 項庫存、${d.shopping.length} 項額外採買取代目前${user ? '全家' : '本機'}資料。`,
        () =>
          save('已匯入備份', (next) => {
            delete next.kitchen;
            delete next.stockInfo;
            delete next.planner;
            delete next.undoStock;
            Object.assign(next, d);
          }),
      );
    },
  );
}
function help() {
  modal(
    '使用說明',
    `<h3>今日首頁</h3><p>午餐／晚餐一鍵推薦採用已儲存的家庭偏好。庫存、到期批次、採買數及今日菜單可直接點開；常吃料理依實際烹調紀錄統計。底部中央＋可選新增庫存、批次新增、常用食材、分肉／分裝及新增採買。</p><h3>庫存</h3><p>批次新增支援每行一樣食材，沒填數量就記成有。新增或編輯時可記位置、開封狀態、常用食材與照片。同名庫存可合併查看，點開逐批調整。從異動紀錄復原最近一次庫存操作。按 ＋ 新增。預設只記有沒有，填品名即可。也能選「記數量」，單位可自訂或留白。知道每包有多少時，可填換算值。提醒只在 App 內顯示。</p><h3>採買</h3><p>數量小於或等於補貨門檻時，會自動出現在採買清單。點「買好了」即可入庫。</p><h3>食譜與分肉</h3><p>「每週菜單」支援四餐、預留食材、整週採買和家庭評分；「用庫存組菜」可篩選食材，挑選多道菜與湯。鮭魚、比目魚與鯖魚按 1 塊等於 1 片估算。只記「有」或單位不同也可配菜，打開「只選確定足量」才要求數量可計算。家庭偏好可儲存人數、道數、時間及不吃的食材。確認煮過後會減少近期重複推薦。點食譜庫可瀏覽 210 道菜、90 道湯，用菜名或食材搜尋，展開可看做法及參考連結。自動配菜時，選午餐或晚餐，再選只用現有庫存或可補買食材。可安排 0～6 菜與 0～3 湯，至少一道。小孩按半份估算。點菜名看做法，整餐合併缺料與用量。每個餐別暫存最近一組，重新載入後清除。分肉適用於新購入的食材，餘量另存一包。</p><h3>家庭共用</h3><p>管理員產生邀請碼後交給家人。每人用自己的信箱註冊，登入後選加入家庭。每 15 秒檢查更新，編輯時暫停。請定期匯出 JSON 到其他位置。</p><h3>加入主畫面</h3><p>部署後用 Safari 分享選單或 Chrome 選單選「加入主畫面」。</p>`,
  );
}
const site = location.origin + location.pathname,
  pass = (name = 'password', label = '密碼') =>
    field(
      label,
      name,
      '',
      `type="password" minlength="8" required autocomplete="${name === 'password' ? 'current-password' : 'new-password'}" placeholder="至少 8 個字元"`,
    );
// Supabase email authentication and first-time onboarding.
function gate(html) {
  app.innerHTML = `<div class="gate"><h1 class="brand">${I('pot')}日常食庫</h1><img class="banner" alt="陽光廚房" src="./assets/kitchen.webp">${html}</div>`;
}
function login(mode = 'login') {
  app.innerHTML = '';
  failed = false;
  filters = defaults();
  recent = {};
  close();
  home = doc = user = null;
  stamp++;
  tab = 5;
  reset();
  const sign = mode === 'register',
    forgot = mode === 'forgot';
  gate(`<h2>${forgot ? '忘記密碼' : sign ? '註冊家庭帳號' : '歡迎回家'}</h2><form id="${mode}">
 ${field('電子信箱', 'email', '', 'type="email" required autocomplete="email"')}${forgot ? '' : sign ? pass('newpw', '設定密碼') + pass('confirm', '確認密碼') : pass()}
 ${submit(forgot ? '寄送重設連結' : sign ? '註冊' : '登入')}</form><div class="top">${btn(sign || forgot ? 'login' : 'register', sign || forgot ? '返回登入' : '建立帳號', 'link')}${!forgot ? btn('forgot', '忘記密碼', 'link') : ''}</div>${btn('local', '先用本機體驗', 'wide')}`);
}
function onboarding() {
  if (failed)
    return gate(
      `<h2>無法讀取家庭</h2><p>請確認網路與資料庫設定。</p>${primary('sync', '重試')}${btn('logout', '登出', 'wide')}`,
    );
  gate(`<h2>設定我的家庭</h2><p>${E(user.email)}</p><form id="onboard">
 ${field('我的暱稱', 'nick', '', 'maxlength="24" required')}
 <div class="choices"><label><input type="radio" value="create" name="mode" checked><span>建立家庭</span></label><label><input type="radio" value="join" name="mode"><span>加入家庭</span></label></div>
 <div id="joinField">${field('家庭名稱', 'title', '', 'required maxlength="32" placeholder="例如：我們家"')}</div>
 ${submit('開始使用')}</form>${btn('logout', '登出', 'wide')}`);
}
function password() {
  modal(
    '設定新密碼',
    pass('newpw', '新密碼') + pass('confirm', '再次輸入') + submit('更新密碼'),
    async (v) => {
      if (v.newpw !== v.confirm) throw Error('兩次密碼不相同');
      const { error } = await client.auth.updateUser({ password: v.newpw });
      if (error) throw error;
      close();
      toast('密碼已更新');
    },
  );
}
async function auth(mode, v) {
  let data, error;
  if (mode === 'forgot') {
    ({ error } = await client.auth.resetPasswordForEmail(v.email, { redirectTo: site }));
    if (error) throw error;
    login();
    return toast('若帳號存在，請至信箱查看重設連結。');
  }
  if (mode === 'register') {
    if (v.newpw !== v.confirm) throw Error('兩次密碼不相同');
    ({ data, error } = await client.auth.signUp({
      email: v.email,
      password: v.newpw,
      options: { emailRedirectTo: site },
    }));
  } else
    ({ data, error } = await client.auth.signInWithPassword({ email: v.email, password: v.password }));
  if (error) throw error;
  if (!data.session) {
    login();
    return toast('請收取驗證信，已註冊者請直接登入。');
  }
  user = data.user;
  await sync(true);
}
// Navigation, delegated controls, and form submission.
function reset() {
  cat = -1;
  query = '';
  soon = search = byDate = false;
  locationFilter = '';
}
function navigate(i) {
  reset();
  tab = i;
  render();
  goTop();
}
async function command(a, id) {
  if (actions[a]) return actions[a]();
  const x = doc?.items.find((x) => x.id === id);
  switch (a) {
    case 'close':
      return close();
    case 'tab':
      return navigate(+id);
    case 'reset':
      return navigate(0);
    case 'search':
      reset();
      tab = 0;
      search = true;
      render();
      goTop();
      return $('#query').focus();
    case 'cat':
      cat = +id;
      return render();
    case 'sort':
      byDate = !byDate;
      return render();
    case 'due':
      reset();
      tab = 0;
      soon = true;
      render();
      return goTop();
    case 'more':
    case 'less': {
      const field = $('#recipe').elements[id];
      if (a === 'more') field.stepUp();
      else field.stepDown();
      return mealLabel();
    }
    case 'recall': {
      const m = recent[id];
      if (m) showMenu(m.f, [m.rows], 0, false, null, m.state);
      return;
    }
    case 'calendar':
      return openCalendar(P.date());
    case 'weekShopping':
      return weekShopping(P.weekStart(P.date()));
    case 'preferences':
      return preferences();
    case 'savedMeals':
      return savedMeals();
    case 'stockKitchen':
      return stockKitchen();
    case 'catalogue':
      return catalogue();
    case 'quick':
      navigate(3);
      return;
    case 'quickMeal':
      return quickMeal(id);
    case 'todaySlot':
      return planEditor(P.date(), id);
    case 'todayPlan':
      return planDetails(id);
    case 'freq':
      return frequentDish(id);
    case 'homeSaved':
      navigate(3);
      return savedMeals();
    case 'add':
      return addChooser();
    case 'addSingle':
      close();
      return edit();
    case 'addPacking':
      close();
      return navigate(4);
    case 'batch':
      return batchEntry();
    case 'common':
      return commonFoods();
    case 'group':
      return batchGroup(id);
    case 'undoStock': {
      const label = doc.undoStock?.label;
      if (!label) return stockHistory();
      return ask('確認復原', '復原「' + label + '」？會還原這次異動前的庫存及相關資料。', async () => {
        await save('已復原 ' + label, (d) => P.restoreStock(d), true);
        stockHistory();
      });
    }
    case 'edit':
      return edit(id);
    case 'extra':
      return edit(id, true);
    case 'minus':
    case 'plus':
    case 'toggle': {
      if (a === 'minus' && !x.qty) return toast('已經用完了');
      let n = a === 'toggle' ? +!x.qty : x.qty + (a === 'minus' ? -1 : 1);
      const apply = () =>
        save(x.toggle ? x.name + (n ? ' 已有' : ' 已用完') : `${x.name} 剩 ${n} ${x.unit}`, (d) => {
          const t = d.items.find((t) => t.id === id);
          if (!t.qty && n && t.opened) t.opened = '';
          t.qty = n;
        });
      const reservation = scheduleView().reserved.get(id);
      if (
        n < x.qty &&
        ((reservation && n * reservation.scale < reservation.amount) || scheduleView().unknown.has(id))
      )
        return ask('庫存已安排菜單', '本次扣除可能造成已安排的菜單缺料。仍要更新實際庫存嗎？', apply);
      return apply();
    }
    case 'buy':
      return purchased(id);
    case 'copy':
      return share();
    case 'usage': {
      const { out, unknown } = P.parseUsage(doc, $('#paste').value);
      return deduct(out, unknown);
    }
    case 'settings':
      return settings();
    case 'family':
      return family();
    case 'days':
      return modal('效期提醒', num('提前幾天提醒', 'days', doc.days, 0, 90) + submit('儲存'), (v) =>
        save('已更新提醒', (d) => (d.days = +v.days)),
      );
    case 'history':
      return stockHistory();
    case 'photosList':
      return photosList();
    case 'help':
      return help();
    case 'export':
      return download();
    case 'import':
      return upload();
    case 'clear':
    case 'demo':
      return ask('確認取代資料', '目前本機資料將被取代，請先匯出需要的備份。', () => {
        store.setItem(localKey, JSON.stringify(a === 'demo' ? P.demo() : P.empty()));
        close();
        reset();
        local();
      });
    case 'local':
      return local();
    case 'sync':
      close();
      await sync(true);
      return toast('已同步');
    case 'login':
    case 'register':
    case 'forgot':
      return login(a);
    case 'logout': {
      let { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw error;
      return login();
    }
    case 'password':
      return password();
    case 'invite':
    case 'revoke':
      await change(a);
      return family();
    case 'inviteCopy':
      return copyText(home.invite);
    case 'rename':
      return modal(
        '更改家庭名稱',
        field('名稱', 'title', home.title, 'required maxlength="32"') + submit('儲存'),
        (v) => change('rename', { title: v.title.trim() }),
      );
    case 'remove':
    case 'leave':
      return ask(
        a === 'leave' ? '退出家庭' : '移除成員',
        `確定讓 ${a === 'leave' ? '自己' : home.members.find((m) => m.uid === id).nick} 離開家庭？需要新邀請碼才能再加入。`,
        () => change(a, { uid: id }),
      );
    case 'backups':
      return backups();
    case 'backup':
      await change('backup', {}, '已建立備份');
      return backups();
    case 'restore':
      return ask('還原家庭資料', '本次操作將取代全家的庫存、採買及提醒設定。系統會先備份目前資料。', () =>
        change('restore', { id }, '已完成還原'),
      );
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (b) run(() => command(...b.dataset.a.split(':')));
});
sheet.addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!busy) close();
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'mergeStock') {
    mergeStock = e.target.checked;
    $('#rows').innerHTML = inventory();
  }
  if (e.target.id === 'locationFilter') {
    locationFilter = e.target.value;
    $('#rows').innerHTML = inventory();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'query') {
    query = e.target.value;
    $('#rows').innerHTML = inventory();
  }
  if (e.target.closest('#pack')) calc();
  if (e.target.name === 'strict')
    $('.precision small').textContent = e.target.checked ? '依整餐用量計算' : '有食材就能配，不必換算';
  if (e.target.closest('#recipe')) mealLabel();
  if (e.target.name === 'mode')
    $('#joinField').innerHTML =
      e.target.value === 'create'
        ? field('家庭名稱', 'title', '', 'required maxlength="32"')
        : field('一次性邀請碼', 'code', '', 'required placeholder="貼上家人提供的邀請碼"');
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const v = Object.fromEntries(new FormData(e.target));
  run(async () => {
    switch (e.target.id) {
      case 'register':
      case 'login':
      case 'forgot':
        return auth(e.target.id, v);
      case 'onboard':
        if (v.mode === 'join' && !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v.code.trim()))
          throw Error('請填寫完整邀請碼。');
        return change(v.mode, { nick: v.nick.trim(), code: v.code?.trim(), title: v.title?.trim() });
      case 'recipe':
        remember();
        return suggest(v);
      case 'pack': {
        const { bags, rest } = P.split(+v.total, +v.each);
        return ask(
          '分裝入庫',
          `${v.name} 共 ${bags} 包${rest ? '，另有 ' + rest + ' 克 1 包' : ''}。確定新增這批庫存？`,
          async () => {
            await save('分裝入庫 · ' + v.name, (d) => {
              for (let [qty, g] of [
                [bags, +v.each],
                [rest ? 1 : 0, rest],
              ])
                if (qty)
                  d.items.unshift({
                    ...P.item(v.name.trim(), 0, qty, '包', g),
                    expiry: v.expiry,
                    note: g + ' 克／包',
                  });
            });
            navigate(0);
          },
        );
      }
      default:
        if (formHandler) return formHandler(v);
    }
  });
});
async function checkVersion() {
  if (!CONFIG.build || location.protocol === 'file:' || document.hidden || $('#upgrade')) return;
  try {
    const r = await fetch('./version.json', { cache: 'no-store' });
    const v = await r.json();
    if (v.build && v.build !== CONFIG.build) {
      const b = document.createElement('button');
      b.id = 'upgrade';
      b.textContent = '有新版本，點此重新載入';
      b.onclick = () => {
        if (!busy && confirm('將捨棄未儲存的輸入並更新，確定繼續？'))
          location.replace(site + '?v=' + encodeURIComponent(v.build));
      };
      document.body.append(b);
    }
  } catch {}
}
setInterval(checkVersion, 300000);
window.addEventListener('pageshow', checkVersion);
async function init() {
  if (!client) return local();
  gate('<p>正在讀取家庭資料…</p>');
  let recovery = location.hash.includes('type=recovery'),
    errLink = location.hash.includes('error=');
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') recovery = true;
    if (event === 'SIGNED_OUT' && user) login();
    if (event === 'SIGNED_IN' && user && session?.user.id !== user.id) location.reload();
  });
  const { data, error } = await client.auth.getSession();
  if (!data.session) {
    login();
    if (error || errLink) toast('連結可能已失效，請重新申請。');
    return;
  }
  user = data.session.user;
  await sync(true);
  if (recovery) password();
}
run(init);
setInterval(() => {
  refreshDashboardDate();
  if (tab !== 4 || !$('#pack input[name=name]')?.value) sync();
}, 15000);
function refreshDashboardDate() {
  if (doc && tab === 5 && !sheet.open && !busy && !document.hidden && renderedDay !== P.date()) render();
}
window.addEventListener('online', () => sync());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { refreshDashboardDate(); sync(); }
});
