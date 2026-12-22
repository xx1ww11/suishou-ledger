'use strict';
const $ = id => document.getElementById(id);
const categories = [
  ['餐饮','#e67550'],['交通','#438bd1'],['购物','#9866c5'],['居家','#36a07e'],
  ['娱乐','#d65b95'],['医疗','#319eae'],['学习','#b88b37'],['其他','#79838f']
];
const themes = [
  ['青绿','#16765f','#e2f2ec'],['海蓝','#2863bd','#e4edff'],
  ['紫罗兰','#754bb9','#f0e8ff'],['暖橙','#bd571f','#ffebdc']
];
const key = 'suishou-ledger-v1:' + new URL('.', location.href).pathname;
let data = {version:1, theme:'青绿', expenses:[]};
let writable = true, tab = 'ledger', period = 'month';
let anchor = new Date(), statMonth = new Date(), editing = null, chosen = '餐饮';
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
const color = name => categories.find(c => c[0] === name)[1];
function parseMoney(s) {
  s = s.trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(s)) return null;
  const [a,b=''] = s.split('.');
  const value = Number(a)*100 + Number(b.padEnd(2,'0'));
  return value > 0 ? value : null;
}
function validData(obj) {
  if (!obj || obj.version !== 1 || !themes.some(t => t[0] === obj.theme) || !Array.isArray(obj.expenses)) return false;
  const ids = new Set();
  return obj.expenses.every(e => {
    if (!e || typeof e.id !== 'string' || !e.id || ids.has(e.id) ||
        !Number.isSafeInteger(e.cents) || e.cents <= 0 || e.cents > 9999999999 ||
        !categories.some(c => c[0] === e.category) || typeof e.note !== 'string' || e.note.length > 500 || !parseDate(e.date)) return false;
    ids.add(e.id); return true;
  });
}
function error(message) { $('error').textContent = message; $('error').hidden = false; }
function commit(next) {
  if (!writable) { error('本地数据无法读取，已暂停写入。请先保留原网站数据。'); return false; }
  try {
    localStorage.setItem(key, JSON.stringify(next));
    data = next; $('error').hidden = true; render(); return true;
  } catch (_) { error('保存失败，请检查浏览器的本地存储空间。'); return false; }
}
try {
  const saved = localStorage.getItem(key);
  if (saved !== null) {
    const parsed = JSON.parse(saved);
    if (!validData(parsed)) throw new Error('invalid');
    data = parsed;
  }
} catch (_) { writable = false; error('无法读取本地账单，已暂停写入以保护原数据。'); }
function applyTheme() {
  const t = themes.find(x => x[0] === data.theme);
  document.documentElement.style.setProperty('--accent',t[1]);
  document.documentElement.style.setProperty('--soft',t[2]);
  document.querySelector('meta[name="theme-color"]').content = t[1];
}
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
  if (!items.length) { out.append(el('p','empty','暂无账单，点击右上角记一笔。')); return; }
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
  const totals = categories.map(([name,c]) => ({name,c,cents:sum(items.filter(e => e.category === name))}))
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
  const area = $('themes'); area.replaceChildren();
  themes.forEach(([name,c]) => {
    const b = el('button','',name), dot = el('span','theme-dot'); dot.style.background = c;
    b.prepend(dot); b.setAttribute('aria-pressed',data.theme === name);
    b.addEventListener('click',() => commit({...data,theme:name})); area.append(b);
  });
}
function render() {
  applyTheme();
  const titles = {ledger:'账本',statistics:'统计',settings:'设置'};
  $('page-title').textContent = titles[tab]; $('add').hidden = tab !== 'ledger';
  Object.keys(titles).forEach(t => { $(t).hidden = tab !== t; });
  document.querySelectorAll('[data-tab]').forEach(b => {
    if (b.dataset.tab === tab) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
  });
  renderLedger(); renderStats(); renderSettings();
}
function renderCategories() {
  const box = $('categories'); box.replaceChildren();
  categories.forEach(([name]) => {
    const b = el('button','',name); b.type = 'button'; b.setAttribute('aria-pressed',chosen === name);
    b.addEventListener('click',() => { chosen = name; renderCategories(); }); box.append(b);
  });
}
function openEditor(expense = null) {
  editing = expense; chosen = expense ? expense.category : '餐饮';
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
  if (!cents || !parseDate(date)) {
    $('form-error').textContent = '请输入大于 0、最多两位小数的金额和有效日期。'; $('form-error').hidden = false; return;
  }
  const id = editing ? editing.id : (crypto.randomUUID ? crypto.randomUUID() : Date.now()+'-'+Math.random().toString(36).slice(2));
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
    if (confirm('恢复备份将替换当前账单和主题。是否继续？')) commit(next);
  } catch (_) { error('备份格式不正确，请选择随手账导出的 JSON 文件。'); }
});
render();
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js')
    .then(() => navigator.serviceWorker.ready)
    .then(() => { $('offline-status').textContent = '离线文件已缓存。'; })
    .catch(() => { $('offline-status').textContent = '离线功能暂未启用，请联网后重新打开。'; });
} else {
  $('offline-status').textContent = '离线功能需要通过 HTTPS 打开。';
}
