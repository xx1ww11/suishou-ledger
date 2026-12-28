'use strict';
const $ = id => document.getElementById(id);
const defaultCategories = [
  ['餐饮','#e67550'],['交通','#438bd1'],['购物','#9866c5'],['居家','#36a07e'],
  ['娱乐','#d65b95'],['医疗','#319eae'],['学习','#b88b37'],['其他','#79838f']
];
const categoryList = () => data.categories || defaultCategories;
const kittyColors = ['#dc779c','#a78acb','#d65791','#e7a58e','#aa72ad','#85a3c4','#d4a64e','#a2959e'];
const themes = [
  ['黑白','#242424','#e8e8e8'],['青绿','#16765f','#e2f2ec'],['海蓝','#2863bd','#e4edff'],
  ['紫罗兰','#754bb9','#f0e8ff'],['暖橙','#bd571f','#ffebdc']
];
const appearances = [['light','白色'],['dark','黑色'],['system','跟随系统'],['kitty','粉色 Hello Kitty']];
const systemDark = matchMedia('(prefers-color-scheme: dark)');
function normalizeData(obj) {
  const legacy = !obj.appearance;
  return {...obj, appearance:obj.appearance || 'light',
    theme:legacy && obj.theme === '青绿' ? '黑白' : obj.theme, templates:obj.templates || [],
    categories:obj.categories || defaultCategories.map(c => [...c])};
}
const key = 'suishou-ledger-v1:' + new URL('.', location.href).pathname;
let data = {version:1, theme:'黑白', appearance:'light', expenses:[], templates:[]};
let writable = true, tab = 'ledger', period = 'month';
let anchor = new Date(), statMonth = new Date(), editing = null, chosen = null;
let quickCategory = null, editingTemplate = null;
const newId = () => crypto.randomUUID ? crypto.randomUUID() : Date.now()+'-'+Math.random().toString(36).slice(2);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
const dateKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function parseDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y,m,d] = s.split('-').map(Number);
  if (y < 1900 || y > 9998) return null;
  const result = new Date(y,m-1,d,12);
  return dateKey(result) === s ? result : null;
}
function startOf(d, p) {
  const x = new Date(d.getFullYear(),d.getMonth(),d.getDate(),12);
  if (p === 'week') x.setDate(x.getDate() - (x.getDay()+6)%7);
  if (p === 'month') x.setDate(1);
  if (p === 'year') { x.setMonth(0,1); }
  return x;
}
function shift(d,p,n) {
  const x = startOf(d,p);
  if (p === 'week') x.setDate(x.getDate()+7*n);
  if (p === 'month') x.setMonth(x.getMonth()+n);
  if (p === 'year') x.setFullYear(x.getFullYear()+n);
  return x;
}
function title(d,p) {
  const x = startOf(d,p);
  if (p === 'year') return `${x.getFullYear()}年`;
  if (p === 'month') return `${x.getFullYear()}年${x.getMonth()+1}月`;
  const end = shift(x,p,1); end.setDate(end.getDate()-1);
  const short = z => `${z.getMonth()+1}月${z.getDate()}日`;
  return `${short(x)} 至 ${short(end)}`;
}
const money = cents => '¥' + (cents/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const sum = items => items.reduce((n,e) => n+e.cents,0);
const color = name => {
  const list = categoryList(), index = list.findIndex(c => c[0] === name);
  return data.appearance === 'kitty' ? kittyColors[Math.max(0,index) % kittyColors.length] : (list[index]?.[1] || '#79838f');
};
function parseMoney(s) {
  s = s.trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(s)) return null;
  const [a,b=''] = s.split('.');
  const value = Number(a)*100 + Number(b.padEnd(2,'0'));
  return value > 0 ? value : null;
}
function validData(obj) {
  if (!obj || obj.version !== 1 || !themes.some(t => t[0] === obj.theme) || !Array.isArray(obj.expenses)) return false;
  if (obj.appearance !== undefined && !appearances.some(a => a[0] === obj.appearance)) return false;
  const categories = obj.categories === undefined ? defaultCategories : obj.categories;
  const names = new Set();
  if (!Array.isArray(categories) || !categories.length || !categories.every(c => {
    if (!Array.isArray(c) || c.length !== 2 || typeof c[0] !== 'string' || !c[0].trim() ||
        c[0] !== c[0].trim() || c[0].length > 16 || names.has(c[0]) ||
        typeof c[1] !== 'string' || !/^#[0-9a-f]{6}$/i.test(c[1])) return false;
    names.add(c[0]); return true;
  })) return false;
  const ids = new Set();
  const expensesValid = obj.expenses.every(e => {
    if (!e || typeof e.id !== 'string' || !e.id || ids.has(e.id) ||
        !Number.isSafeInteger(e.cents) || e.cents <= 0 || e.cents > 9999999999 ||
        !names.has(e.category) || typeof e.note !== 'string' || e.note.length > 500 || !parseDate(e.date)) return false;
    ids.add(e.id); return true;
  });
  if (!expensesValid || (obj.templates !== undefined && !Array.isArray(obj.templates))) return false;
  const templateIds = new Set();
  return (obj.templates || []).every(t => {
    if (!t || typeof t.id !== 'string' || !t.id || templateIds.has(t.id) ||
        typeof t.name !== 'string' || !t.name.trim() || t.name.length > 30 ||
        !Number.isSafeInteger(t.cents) || t.cents <= 0 || t.cents > 9999999999 ||
        !names.has(t.category) || typeof t.note !== 'string' || t.note.length > 500) return false;
    templateIds.add(t.id); return true;
  });
}
function error(message) { $('error').textContent = message; $('error').hidden = false; }
function commit(next) {
  if (!writable) { error('本地数据无法读取，已暂停写入。请先保留原网站数据。'); return false; }
  try {
    localStorage.setItem(key, JSON.stringify(next));
    data = next;
    if (!categoryList().some(c => c[0] === quickCategory)) quickCategory = null;
    $('error').hidden = true; render(); return true;
  } catch (_) { error('保存失败，请检查浏览器的本地存储空间。'); return false; }
}
try {
  const saved = localStorage.getItem(key);
  if (saved !== null) {
    const parsed = JSON.parse(saved);
    if (!validData(parsed)) throw new Error('invalid');
    data = normalizeData(parsed);
  }
} catch (_) { writable = false; error('无法读取本地账单，已暂停写入以保护原数据。'); }
function applyTheme() {
  const t = themes.find(x => x[0] === data.theme);
  const mode = data.appearance === 'system' ? (systemDark.matches ? 'dark' : 'light') : data.appearance;
  document.documentElement.dataset.mode = mode;
  document.documentElement.style.setProperty('--accent',t[1]);
  document.documentElement.style.setProperty('--soft',t[2]);
  document.querySelector('meta[name="theme-color"]').content = mode === 'dark' ? '#111111' : mode === 'kitty' ? '#fff3f8' : '#ffffff';
  document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]').content = mode === 'dark' ? 'black' : 'default';
}
systemDark.addEventListener('change',() => { if (data.appearance === 'system') applyTheme(); });
function inPeriod(d,p) {
  const lo = dateKey(startOf(d,p)), hi = dateKey(shift(d,p,1));
  return data.expenses.filter(e => e.date >= lo && e.date < hi);
}
function renderLedger() {
  const items = inPeriod(anchor,period);
  $('period-title').textContent = title(anchor,period);
  $('total').textContent = money(sum(items));
  $('count').textContent = `共 ${items.length} 笔`;
  document.querySelectorAll('[data-period]').forEach(b => b.setAttribute('aria-pressed',b.dataset.period === period));
  const groups = new Map();
  items.forEach(e => { if (!groups.has(e.date)) groups.set(e.date,[]); groups.get(e.date).push(e); });
  const out = $('days'); out.replaceChildren();
  if (!items.length) { out.append(el('p','empty','本期暂无账单。可以点击「补记」添加。')); return; }
  [...groups.keys()].sort().reverse().forEach(date => {
    const entries = groups.get(date), day = el('div','day'), head = el('div','day-head');
    const d = parseDate(date);
    head.append(el('strong','',d.toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'short',year:'numeric'})),el('span','',money(sum(entries))));
    day.append(head);
    entries.forEach(e => {
      const row = el('button','expense'), dot = el('span','badge'); dot.style.setProperty('--c',color(e.category));
      const desc = el('span','description'); desc.append(el('span','',e.category));
      if (e.note) desc.append(el('small','',e.note));
      row.append(dot,desc,el('span','value',money(e.cents)));
      row.addEventListener('click',() => openEditor(e));
      day.append(row);
    });
    out.append(day);
  });
}
function renderStats() {
  const items = inPeriod(statMonth,'month'), total = sum(items);
  $('stat-title').textContent = title(statMonth,'month'); $('stat-total').textContent = money(total);
  const area = $('chart-area'); area.replaceChildren();
  if (!total) { area.append(el('p','empty','本月暂无支出。')); return; }
  const totals = categoryList().map(([name]) => ({name,c:color(name),cents:sum(items.filter(e => e.category === name))}))
    .filter(x => x.cents > 0).sort((a,b) => b.cents-a.cents);
  let pos = 0;
  const parts = totals.map(x => { const from = pos; pos += x.cents/total*100; return `${x.c} ${from}% ${pos}%`; });
  const card = el('div','chart-card'), ring = el('div','ring');
  ring.style.background = `conic-gradient(${parts.join(',')})`;
  ring.setAttribute('role','img'); ring.setAttribute('aria-label','月度分类支出占比，详见下方明细');
  card.append(el('h2','','分类占比'),ring);
  totals.forEach(x => {
    const row = el('div','category-line'), dot = el('span','badge'); dot.style.setProperty('--c',x.c);
    const desc = el('span','description',x.name);
    row.append(dot,desc,el('small','',(x.cents/total*100).toFixed(1)+'%'),el('span','value',money(x.cents)));
    card.append(row);
  });
  area.append(card);
}
function renderSettings() {
  const modes = $('appearances'); modes.replaceChildren();
  $('theme-card').hidden = data.appearance === 'kitty';
  appearances.forEach(([id,name]) => {
    const b = el('button','',name); b.type = 'button';
    b.setAttribute('aria-pressed',data.appearance === id);
    b.onclick = () => commit({...data,appearance:id}); modes.append(b);
  });
  const area = $('themes'); area.replaceChildren();
  themes.forEach(([name,c]) => {
    const b = el('button','',name), dot = el('span','theme-dot'); dot.style.background = c;
    b.prepend(dot); b.setAttribute('aria-pressed',data.theme === name);
    b.addEventListener('click',() => commit({...data,theme:name})); area.append(b);
  });
  const categorySettings = $('manage-categories'); categorySettings.replaceChildren();
  categoryList().forEach(([name]) => {
    const b = el('button','expense'), dot = el('span','badge');
    b.type = 'button'; dot.style.setProperty('--c',color(name));
    b.append(dot,el('span','description',name),el('span','muted','编辑 ›'));
    b.onclick = () => openCategory(name); categorySettings.append(b);
  });
  const list = $('manage-templates'); list.replaceChildren();
  if (!data.templates.length) list.append(el('p','muted compact','还没有常用账单。'));
  data.templates.forEach(t => {
    const b = el('button','expense');
    b.append(el('span','description',t.name + ' · ' + t.category),el('span','value',money(t.cents)),el('span','muted','编辑 ›'));
    b.onclick = () => openTemplate(t);
    list.append(b);
  });
}
function recentEntries() {
  return data.expenses.map((e,i) => ({e,i})).sort((a,b) => b.e.date.localeCompare(a.e.date) || b.i-a.i).map(x => x.e);
}
function renderQuickCategories() {
  const box = $('quick-categories'); box.replaceChildren();
  categoryList().forEach(([name]) => {
    const b = el('button','',name); b.type = 'button';
    b.setAttribute('aria-pressed',quickCategory === name);
    b.onclick = () => { quickCategory = name; renderQuickCategories(); };
    box.append(b);
  });
}
function fillQuick(item) {
  $('quick-amount').value = (item.cents/100).toFixed(2);
  $('quick-note').value = item.note;
  $('quick-note-wrap').open = !!item.note;
  quickCategory = item.category; renderQuickCategories();
  $('quick-suggestions').hidden = true; $('quick-error').hidden = true;
  updateAdjust();
  $('quick-amount').focus(); $('quick-amount').select();
}
function renderQuickChoices() {
  const templates = $('quick-templates'); templates.replaceChildren();
  $('quick-templates-wrap').hidden = !data.templates.length;
  data.templates.forEach(t => {
    const b = el('button','chip',t.name + ' · ' + money(t.cents)); b.type = 'button';
    b.onclick = () => fillQuick(t); templates.append(b);
  });
  const recent = $('recent'); recent.replaceChildren();
  const seen = new Set();
  const items = recentEntries().filter(e => {
    const k = e.category + '\u0000' + e.note;
    if (seen.has(k)) return false;
    seen.add(k); return true;
  }).slice(0,3);
  $('recent-wrap').hidden = !items.length;
  items.forEach(e => {
    const b = el('button','chip',(e.note || e.category) + ' · ' + money(e.cents)); b.type = 'button';
    b.onclick = () => fillQuick(e); recent.append(b);
  });
}
function renderToday() {
  const now = new Date();
  const today = data.expenses.filter(e => e.date === dateKey(now));
  $('header-date').textContent = now.toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'short'});
  $('today-total').textContent = money(sum(today));
  $('today-count').textContent = '共 ' + today.length + ' 笔';
}
function wireSuggestions(inputId,boxId) {
  const input = $(inputId), box = $(boxId);
  function show() {
    const query = input.value.trim().toLocaleLowerCase();
    box.replaceChildren();
    if (!query) { box.hidden = true; return; }
    const seen = new Set();
    const notes = recentEntries().map(e => e.note).filter(n => {
      if (!n || n.toLocaleLowerCase() === query || !n.toLocaleLowerCase().includes(query) || seen.has(n)) return false;
      seen.add(n); return true;
    }).slice(0,5);
    notes.forEach(note => {
      const b = el('button','chip',note); b.type = 'button';
      b.onpointerdown = event => event.preventDefault();
      b.onclick = () => { input.value = note; box.hidden = true; input.blur(); };
      box.append(b);
    });
    box.hidden = !notes.length;
  }
  input.addEventListener('input',show); input.addEventListener('focus',show);
  input.addEventListener('blur',() => setTimeout(() => { box.hidden = true; },150));
}
function render() {
  applyTheme();
  const titles = {ledger:'账本',details:'明细',statistics:'统计',settings:'设置'};
  $('page-title').textContent = titles[tab];
  Object.keys(titles).forEach(t => { $(t).hidden = tab !== t; });
  document.querySelectorAll('[data-tab]').forEach(b => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
  });
  renderLedger(); renderStats(); renderSettings(); renderToday(); renderQuickCategories(); renderQuickChoices();
}
function renderCategories() {
  const box = $('categories'); box.replaceChildren();
  categoryList().forEach(([name]) => {
    const b = el('button','',name); b.type = 'button'; b.setAttribute('aria-pressed',chosen === name);
    b.addEventListener('click',() => { chosen = name; renderCategories(); }); box.append(b);
  });
}
function quickDraft() {
  $('quick-error').className = 'error';
  const cents = parseMoney($('quick-amount').value);
  if (!cents || !quickCategory) {
    $('quick-error').textContent = '请填写有效金额并选择分类。';
    $('quick-error').hidden = false; return null;
  }
  $('quick-error').hidden = true;
  return {cents, category:quickCategory, note:$('quick-note').value.trim()};
}
$('quick-form').addEventListener('submit',event => {
  event.preventDefault();
  const draft = quickDraft(); if (!draft) return;
  const today = dateKey(new Date());
  if (commit({...data,expenses:[...data.expenses,{...draft,id:newId(),date:today}]})) {
    $('quick-form').reset(); quickCategory = null; renderQuickCategories();
    $('quick-note-wrap').open = false;
    updateAdjust();
    $('quick-suggestions').hidden = true;
    anchor = parseDate(today); renderLedger();
    $('quick-error').textContent = '已保存今天的账单。';
    $('quick-error').className = 'saved'; $('quick-error').hidden = false;
    setTimeout(() => { if ($('quick-error').className === 'saved') $('quick-error').hidden = true; },2000);
  }
});
$('save-template').onclick = () => {
  const draft = quickDraft(); if (draft) openTemplate(null,draft);
};
let editingCategory = null;
function openCategory(name = null) {
  editingCategory = name;
  $('category-title').textContent = name ? '编辑分类' : '添加分类';
  $('category-name').value = name || '';
  $('category-error').hidden = true;
  $('category-delete').hidden = !name;
  $('category-delete-panel').hidden = true;
  $('category-editor').showModal();
}
function categoryError(message) {
  $('category-error').textContent = message; $('category-error').hidden = false;
}
$('new-category').onclick = () => openCategory();
$('category-cancel').onclick = () => $('category-editor').close();
$('category-form').addEventListener('submit',event => {
  event.preventDefault();
  const name = $('category-name').value.trim(), list = categoryList();
  if (!name || name.length > 16) { categoryError('请输入 1 至 16 个字符的分类名称。'); return; }
  if (list.some(c => c[0] === name && c[0] !== editingCategory)) {
    categoryError('这个分类名称已经存在。'); return;
  }
  const old = editingCategory, wasSelected = quickCategory === old;
  let categories, expenses = data.expenses, templates = data.templates;
  if (old) {
    categories = list.map(([n,c]) => [n === old ? name : n,c]);
    expenses = expenses.map(e => e.category === old ? {...e,category:name} : e);
    templates = templates.map(t => t.category === old ? {...t,category:name} : t);
  } else {
    const palette = defaultCategories.map(c => c[1]);
    const nextColor = palette.find(c => !list.some(item => item[1] === c)) || palette[list.length % palette.length];
    categories = [...list,[name,nextColor]];
  }
  if (commit({...data,categories,expenses,templates})) {
    if (old && wasSelected) { quickCategory = name; renderQuickCategories(); }
    $('category-editor').close();
  }
});
$('category-delete').onclick = () => {
  const list = categoryList();
  if (list.length <= 1) { categoryError('至少保留一个分类。'); return; }
  const count = data.expenses.filter(e => e.category === editingCategory).length;
  const templates = data.templates.filter(t => t.category === editingCategory).length;
  const used = count + templates > 0;
  $('category-error').hidden = true;
  $('category-delete-info').textContent = used
    ? `此分类用于 ${count} 笔账单和 ${templates} 条常用账单。请选择替代分类，删除后会一起修改。`
    : '此分类尚未使用，确定删除吗？';
  $('category-replace-wrap').hidden = !used;
  const select = $('category-replace'); select.replaceChildren();
  const placeholder = el('option','','请选择替代分类'); placeholder.value = ''; select.append(placeholder);
  list.filter(c => c[0] !== editingCategory).forEach(([name]) => {
    const opt = el('option','',name); opt.value = name; select.append(opt);
  });
  $('category-delete-panel').hidden = false;
};
$('category-keep').onclick = () => { $('category-delete-panel').hidden = true; $('category-error').hidden = true; };
$('category-confirm-delete').onclick = () => {
  const old = editingCategory, list = categoryList(), replacement = $('category-replace').value;
  if (!old || list.length <= 1 || !list.some(c => c[0] === old)) return;
  const used = data.expenses.some(e => e.category === old) || data.templates.some(t => t.category === old);
  if (used && (!replacement || replacement === old || !list.some(c => c[0] === replacement))) {
    categoryError('请选择替代分类。'); return;
  }
  const categories = list.filter(c => c[0] !== old);
  const expenses = data.expenses.map(e => e.category === old ? {...e,category:replacement} : e);
  const templates = data.templates.map(t => t.category === old ? {...t,category:replacement} : t);
  if (commit({...data,categories,expenses,templates})) $('category-editor').close();
};
function openTemplate(template = null,draft = null) {
  editingTemplate = template;
  const item = template || draft;
  $('template-name').value = template ? template.name : item ? (item.note || item.category).slice(0,30) : '';
  $('template-amount').value = item ? (item.cents/100).toFixed(2) : '';
  $('template-note').value = item ? item.note : '';
  const select = $('template-category'); select.replaceChildren();
  const placeholder = el('option','','请选择分类'); placeholder.value = ''; select.append(placeholder);
  categoryList().forEach(([name]) => { const opt = el('option','',name); opt.value = name; select.append(opt); });
  select.value = item ? item.category : '';
  $('template-delete').hidden = !template; $('template-error').hidden = true;
  $('template-editor').showModal();
}
$('new-template').onclick = () => openTemplate();
$('template-cancel').onclick = () => $('template-editor').close();
$('template-form').addEventListener('submit',event => {
  event.preventDefault();
  const name = $('template-name').value.trim(), cents = parseMoney($('template-amount').value);
  const category = $('template-category').value, note = $('template-note').value.trim();
  if (!name || !cents || !category) {
    $('template-error').textContent = '请填写名称、有效金额和分类。'; $('template-error').hidden = false; return;
  }
  const item = {id:editingTemplate ? editingTemplate.id : newId(),name,cents,category,note};
  const templates = editingTemplate ? data.templates.map(t => t.id === item.id ? item : t) : [...data.templates,item];
  if (commit({...data,templates})) $('template-editor').close();
});
$('template-delete').onclick = () => {
  if (editingTemplate && confirm('确定删除这条常用账单？')) {
    if (commit({...data,templates:data.templates.filter(t => t.id !== editingTemplate.id)})) $('template-editor').close();
  }
};
wireSuggestions('quick-note','quick-suggestions');
wireSuggestions('note','edit-suggestions');
function updateAdjust() {
  const cents = parseMoney($('quick-amount').value);
  $('amount-adjust').hidden = !cents;
  document.querySelectorAll('[data-delta]').forEach(b => {
    const next = cents + Number(b.dataset.delta);
    b.disabled = !cents || next <= 0 || next > 9999999999;
  });
}
$('quick-amount').addEventListener('input',updateAdjust);
document.querySelectorAll('[data-delta]').forEach(b => b.onclick = () => {
  const cents = parseMoney($('quick-amount').value);
  const next = cents + Number(b.dataset.delta);
  if (cents && next > 0 && next <= 9999999999) {
    $('quick-amount').value = (next/100).toFixed(2); updateAdjust();
  }
});
document.addEventListener('visibilitychange',() => { if (!document.hidden) renderToday(); });
function openEditor(expense = null) {
  editing = expense; chosen = expense ? expense.category : null;
  $('editor-title').textContent = expense ? '编辑账单' : '记一笔';
  $('amount').value = expense ? `${Math.floor(expense.cents/100)}.${String(expense.cents%100).padStart(2,'0')}` : '';
  $('note').value = expense ? expense.note : '';
  const defaultDay = dateKey(new Date()) >= dateKey(startOf(anchor,period)) && dateKey(new Date()) < dateKey(shift(anchor,period,1)) ? new Date() : startOf(anchor,period);
  $('date').value = expense ? expense.date : dateKey(defaultDay);
  $('date-label').textContent = $('date').value;
  $('editor').querySelector('details').open = false;
  $('form-error').hidden = true; $('delete').hidden = !expense;
  renderCategories(); $('editor').showModal();
}
$('expense-form').addEventListener('submit',event => {
  event.preventDefault();
  const cents = parseMoney($('amount').value), date = $('date').value;
  if (!cents || !chosen || !parseDate(date)) {
    $('form-error').textContent = '请填写有效金额、选择分类并确认日期。'; $('form-error').hidden = false; return;
  }
  const id = editing ? editing.id : newId();
  const item = {id,cents,category:chosen,note:$('note').value.trim(),date};
  const expenses = editing ? data.expenses.map(e => e.id === id ? item : e) : [...data.expenses,item];
  if (commit({...data,expenses})) { anchor = parseDate(date); renderLedger(); $('editor').close(); }
  else { $('form-error').textContent = '保存失败，请检查本地存储。'; $('form-error').hidden = false; }
});
$('delete').addEventListener('click',() => {
  if (editing && confirm('确定删除这笔账单？')) {
    if (commit({...data,expenses:data.expenses.filter(e => e.id !== editing.id)})) $('editor').close();
    else { $('form-error').textContent = '删除失败，请检查本地存储。'; $('form-error').hidden = false; }
  }
});
$('date').addEventListener('change',() => { $('date-label').textContent = $('date').value; });
$('cancel').addEventListener('click',() => $('editor').close());
$('add').addEventListener('click',() => openEditor());
document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click',() => { tab = b.dataset.tab; render(); window.scrollTo(0,0); }));
document.querySelectorAll('[data-period]').forEach(b => b.addEventListener('click',() => { period = b.dataset.period; renderLedger(); }));
$('prev').onclick = () => { anchor = shift(anchor,period,-1); renderLedger(); };
$('next').onclick = () => { anchor = shift(anchor,period,1); renderLedger(); };
$('today').onclick = () => { anchor = new Date(); renderLedger(); };
$('stat-prev').onclick = () => { statMonth = shift(statMonth,'month',-1); renderStats(); };
$('stat-next').onclick = () => { statMonth = shift(statMonth,'month',1); renderStats(); };
$('export').onclick = () => {
  if (!writable) { error('本地账单无法读取，无法导出。'); return; }
  const blob = new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url = URL.createObjectURL(blob), a = el('a'); a.href = url; a.download = `随手账备份-${dateKey(new Date())}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url),60000);
};
$('import').onclick = () => $('file').click();
$('file').addEventListener('change',async () => {
  const file = $('file').files[0]; $('file').value = ''; if (!file) return;
  try {
    const next = JSON.parse(await file.text());
    if (!validData(next)) throw new Error('invalid');
    if (confirm('恢复备份将替换当前账单、常用账单和外观设置。是否继续？')) commit(normalizeData(next));
  } catch (_) { error('备份格式不正确，请选择随手账导出的 JSON 文件。'); }
});
renderQuickCategories();
render();
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => { $('offline-status').textContent = '离线文件已缓存。'; })
    .catch(() => { $('offline-status').textContent = '离线功能暂未启用，请联网后重新打开。'; });
} else {
  $('offline-status').textContent = '离线功能需要通过 HTTPS 打开。';
}
