// Nook app. Draws every screen from api.php into #app: sidebar | main | right panel.
// Routes (hash): #/home, #/everything, #/space/:id, #/list/:id/(list|gallery|kanban), #/task/:id,
// #/docs/:id, #/settings. Any route takes ?task=<id> to show that task in the right panel.
(() => {
'use strict';

// ---------------------------------------------------------------- basics
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const CSRF = $('meta[name="csrf"]').content;
const BASE = location.pathname.replace(/[^/]*$/, '');
const APP = $('#app');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const TZ = 'America/Chicago';

async function api(method, path, body, query) {
  const qs = new URLSearchParams({ route: path, ...(query || {}) });
  const opt = { method: method === 'GET' ? 'GET' : 'POST', headers: { 'X-CSRF': CSRF }, credentials: 'same-origin' };
  if (method !== 'GET' && method !== 'POST') opt.headers['X-HTTP-Method-Override'] = method;
  if (body instanceof FormData) opt.body = body;
  else if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
  const res = await fetch(BASE + 'api.php?' + qs, opt);
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (res.status === 401 || res.status === 403 && /session/i.test(data.error || '')) {
    toast(data.error || 'Your login ran out. Refresh the page to log in again.', true);
  }
  if (!res.ok) throw new Error(data.error || 'Something went wrong. Try again.');
  return data;
}

const circle = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const ICONS = {
  swap: 'M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  home: 'M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1H15v-6H9v6H4.5a1 1 0 0 1-1-1z',
  megaphone: 'M4 10v4a1 1 0 0 0 1 1h2.5l6.5 4V5L7.5 9H5a1 1 0 0 0-1 1zM17.5 9a4 4 0 0 1 0 6M8 15l1.3 4.5',
  people: circle(9, 8, 3.2) + 'M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6' + circle(17, 9, 2.4) + 'M16.5 14.2c2.6.3 4.5 2.6 4.5 5.3',
  briefcase: 'M4 7.5h16a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1zM9 7.5V5.5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5.5v2M3 13h18',
  globe: circle(12, 12, 9) + 'M3 12h18M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3z',
  inbox: 'M3.5 13.5h5l1.2 3h4.6l1.2-3h5M5.5 5h13l2 8.5V19a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1v-5.5z',
  book: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 7h6',
  search: circle(11, 11, 6.5) + 'M19.5 19.5l-3.8-3.8',
  sun: circle(12, 12, 3.5) + 'M12 2.5v2.5M12 19v2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M2.5 12H5M19 12h2.5M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8',
  bell: 'M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 1.5h-15zM10 20.5a2 2 0 0 0 4 0',
  plus: 'M12 5v14M5 12h14',
  heart: 'M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z',
  gift: 'M4 9.5h16v3H4zM5.5 12.5V20h13v-7.5M12 9.5V20M12 9.5S10.8 5 8.5 5a2 2 0 0 0 0 4.5M12 9.5S13.2 5 15.5 5a2 2 0 0 1 0 4.5',
  camera: 'M4 8h3.2L9 5.5h6L16.8 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z' + circle(12, 13, 3.4),
  chart: 'M4 20h16M7 16.5V11M12 16.5V6.5M17 16.5v-7',
  mail: 'M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM3.5 7l8.5 6.5L20.5 7',
  chat: 'M4.5 5h15a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1H10l-4.5 3.5v-3.5h-1a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  folder: 'M3.5 7V18a1 1 0 0 0 1 1h15a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1h-7.5L10 5.5H4.5a1 1 0 0 0-1 1z',
  cloud: 'M7 18.5h10a4 4 0 0 0 .6-8 5.5 5.5 0 0 0-10.6 1.2A3.4 3.4 0 0 0 7 18.5z',
  rain: 'M7 14.5h10a3.6 3.6 0 0 0 .5-7.2 5 5 0 0 0-9.6 1A3.1 3.1 0 0 0 7 14.5zM8.5 17.5l-1 2.5M12.5 17.5l-1 2.5M16.5 17.5l-1 2.5',
  snow: 'M7 14.5h10a3.6 3.6 0 0 0 .5-7.2 5 5 0 0 0-9.6 1A3.1 3.1 0 0 0 7 14.5zM8.5 18h.01M12 19.5h.01M15.5 18h.01',
  filter: 'M4 5h16l-6 7.5V19l-4 1.5v-8z',
  list: 'M5 7h14M5 12h14M5 17h14',
  grid: 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z',
  kanban: 'M4.5 4.5h4v15h-4zM10.5 4.5h4v10h-4zM16.5 4.5h4v6h-4z',
  chev: 'm7 10 5 5 5-5',
  down: 'M12 5v14M6.5 13.5 12 19l5.5-5.5',
  dblr: 'm6 6 6 6-6 6M13 6l6 6-6 6',
  dbll: 'm18 6-6 6 6 6M11 6l-6 6 6 6',
  x: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  expand: 'M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7',
  shrink: 'M4 14h6v6M10 14l-6.5 6.5M20 10h-6V4M14 10l6.5-6.5',
  more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  doc: 'M6.5 3h7.5l4.5 4.5V20a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v4.5h4.5M9 12.5h6M9 16h6',
  cal: 'M5 5.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1zM4 10h16M8.5 3v4M15.5 3v4',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  send: 'M20.5 3.5 10 14M20.5 3.5 14 20.5l-4-6.5-6.5-4z',
  pin: 'M9 3.5h6l-1 5.5 3.5 4H6.5L10 9zM12 13v7.5',
  trash: 'M4.5 7h15M10 11v6M14 11v6M6.5 7l1 13h9l1-13M9.5 7V4h5v3',
  image: 'M4.5 5h15a.5.5 0 0 1 .5.5v13a.5.5 0 0 1-.5.5h-15a.5.5 0 0 1-.5-.5v-13a.5.5 0 0 1 .5-.5zM4 16l5-5 4 4 2.5-2.5L20 17' + circle(15.5, 9, 1.5),
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  menu: 'M4 7h16M4 12h16M4 17h16',
  logout: 'M14.5 4H19a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4.5M10 8l-4 4 4 4M6 12h10',
  sub: 'M7 4v8a3 3 0 0 0 3 3h8.5M15.5 12l3 3-3 3',
  spark: 'M12 3.5l2 5.5 5.5 2-5.5 2-2 5.5-2-5.5-5.5-2 5.5-2z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  key: circle(8, 15, 4) + 'M11 12l9-9M16.5 6.5l2.5 2.5',
};
function icon(name, size = 20, sw = 2) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name === 'more' ? 3.2 : sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${ICONS[name] || ''}"/></svg>`;
}

// Gallery cover illustrations (the first three come from the design canvas).
const COVERS = {
  gift: ['#FEEBCB', '<rect x="70" y="82" width="66" height="62" rx="5" fill="#8E8F82"/><rect x="97" y="82" width="12" height="62" fill="#7C7D70"/><rect x="64" y="70" width="78" height="17" rx="4" fill="#7C7D70"/><rect x="146" y="60" width="84" height="84" rx="5" fill="#A55A6B"/><rect x="181" y="60" width="14" height="84" fill="#F3E1E5"/><rect x="139" y="46" width="98" height="20" rx="4" fill="#662A45"/><rect x="181" y="46" width="14" height="20" fill="#F3E1E5"/><path d="M188 46c-8-20-30-22-30-9 0 8 16 10 30 9zM188 46c8-20 30-22 30-9 0 8-16 10-30 9z" fill="none" stroke="#662A45" stroke-width="5" stroke-linejoin="round"/><rect x="50" y="144" width="200" height="4" rx="2" fill="#2E1A28"/>'],
  page: ['#FCE3D9', '<rect x="62" y="26" width="176" height="160" rx="10" fill="#FFFFFF"/><path d="M62 36a10 10 0 0 1 10-10h156a10 10 0 0 1 10 10v8H62z" fill="#2E1A28"/><circle cx="74" cy="35" r="2.6" fill="#F48E70"/><circle cx="83" cy="35" r="2.6" fill="#E0A97C"/><circle cx="92" cy="35" r="2.6" fill="#8E8F82"/><rect x="78" y="60" width="74" height="9" rx="4.5" fill="#2E1A28"/><rect x="78" y="75" width="58" height="9" rx="4.5" fill="#2E1A28"/><rect x="78" y="94" width="66" height="5" rx="2.5" fill="#CDBFC7"/><rect x="78" y="104" width="54" height="5" rx="2.5" fill="#CDBFC7"/><rect x="78" y="120" width="48" height="18" rx="9" fill="#F48E70"/><rect x="164" y="60" width="58" height="78" rx="8" fill="#FEEBCB"/><circle cx="193" cy="88" r="13" fill="#E0A97C"/><path d="M164 124l18-16 14 11 10-8 16 13v6a8 8 0 0 1-8 8h-42a8 8 0 0 1-8-8z" fill="#F48E70"/><rect x="78" y="154" width="144" height="5" rx="2.5" fill="#E4E0E3"/>'],
  envelope: ['#E6E7DF', '<path d="M84 74L150 30l66 44v60H84z" fill="#7C7D70"/><rect x="98" y="44" width="104" height="76" rx="6" fill="#FFFFFF"/><rect x="112" y="58" width="48" height="7" rx="3.5" fill="#2E1A28"/><rect x="112" y="73" width="76" height="5" rx="2.5" fill="#CDBFC7"/><rect x="112" y="84" width="62" height="5" rx="2.5" fill="#CDBFC7"/><path d="M84 76l66 42 66-42v58a6 6 0 0 1-6 6H90a6 6 0 0 1-6-6z" fill="#8E8F82"/><path d="M86 138l48-32M214 138l-48-32" fill="none" stroke="#7C7D70" stroke-width="2.5" stroke-linecap="round"/>'],
  camera: ['#F3E1E5', '<rect x="80" y="54" width="140" height="92" rx="14" fill="#662A45"/><rect x="104" y="42" width="44" height="18" rx="6" fill="#662A45"/><circle cx="150" cy="100" r="30" fill="#FDF5E9"/><circle cx="150" cy="100" r="19" fill="#A55A6B"/><circle cx="143" cy="93" r="6" fill="#F3E1E5"/><circle cx="200" cy="70" r="5" fill="#FDD9A0"/><rect x="50" y="150" width="200" height="4" rx="2" fill="#2E1A28"/>'],
  chart: ['#FEEBCB', '<rect x="70" y="34" width="160" height="112" rx="10" fill="#FFFFFF"/><rect x="92" y="96" width="20" height="34" rx="4" fill="#E0A97C"/><rect x="122" y="78" width="20" height="52" rx="4" fill="#F48E70"/><rect x="152" y="88" width="20" height="42" rx="4" fill="#A55A6B"/><rect x="182" y="60" width="20" height="70" rx="4" fill="#662A45"/><path d="M92 70l30-14 30 8 40-22" fill="none" stroke="#2E1A28" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'],
  calendar: ['#E6E7DF', '<rect x="84" y="40" width="132" height="110" rx="12" fill="#FFFFFF"/><path d="M84 52a12 12 0 0 1 12-12h108a12 12 0 0 1 12 12v14H84z" fill="#7C7D70"/><rect x="108" y="30" width="8" height="22" rx="4" fill="#2E1A28"/><rect x="184" y="30" width="8" height="22" rx="4" fill="#2E1A28"/><g fill="#E4E0E3"><rect x="102" y="80" width="18" height="14" rx="3"/><rect x="128" y="80" width="18" height="14" rx="3"/><rect x="180" y="80" width="18" height="14" rx="3"/><rect x="102" y="104" width="18" height="14" rx="3"/><rect x="154" y="104" width="18" height="14" rx="3"/><rect x="180" y="104" width="18" height="14" rx="3"/></g><rect x="154" y="80" width="18" height="14" rx="3" fill="#F48E70"/><rect x="128" y="104" width="18" height="14" rx="3" fill="#A55A6B"/>'],
  heart: ['#FCE3D9', '<path d="M150 140c-38-24-62-46-62-72 0-16 12-28 28-28 14 0 26 8 34 20 8-12 20-20 34-20 16 0 28 12 28 28 0 26-24 48-62 72z" fill="#A55A6B"/><path d="M118 62c-6 2-10 8-10 14" fill="none" stroke="#F3E1E5" stroke-width="5" stroke-linecap="round"/><rect x="50" y="150" width="200" height="4" rx="2" fill="#2E1A28"/>'],
  star: ['#FEEBCB', '<path d="M150 32l20 42 46 6-34 32 9 46-41-23-41 23 9-46-34-32 46-6z" fill="#E0A97C" stroke="#662A45" stroke-width="4" stroke-linejoin="round"/><circle cx="92" cy="54" r="5" fill="#F48E70"/><circle cx="214" cy="130" r="6" fill="#A55A6B"/><circle cx="222" cy="50" r="4" fill="#8E8F82"/>'],
};
const COVER_NAMES = { gift: 'Gift boxes', page: 'Web page', envelope: 'Envelope', camera: 'Camera', chart: 'Chart', calendar: 'Calendar', heart: 'Heart', star: 'Star' };

const STATUSES = [['todo', 'To do'], ['in_progress', 'In progress'], ['review', 'Review'], ['done', 'Done']];
const STATUS_NAME = Object.fromEntries(STATUSES);
const PRIOS = [['urgent', 'Urgent'], ['high', 'High'], ['', 'None']];
const PRIO_NAME = { urgent: 'Urgent', high: 'High', '': 'None' };
// Icons and colors a space can have (same lists as the server's NK_SPACE_ICONS and NK_SPACE_COLORS).
const SPACE_ICONS = ['megaphone', 'people', 'briefcase', 'globe', 'heart', 'star', 'book', 'cal', 'chart', 'gift', 'camera', 'mail', 'chat', 'home', 'spark', 'folder'];
const SPACE_COLORS = [['coral', 'Coral'], ['sage', 'Sage'], ['mauve', 'Mauve'], ['tan', 'Tan'], ['maroon', 'Maroon']];
const SPACE_ICON = Object.fromEntries(SPACE_ICONS.map((n) => [n, n]));
const PLATFORMS = ['Website', 'Instagram', 'Email', 'Shop', 'Kajabi', 'TikTok', 'YouTube', 'Podcast', 'Facebook'];
const DEFAULT_F = { q: '', who: '', space: '', status: 'open', due: '', priority: '', group: 'due' };

// ---------------------------------------------------------------- state
const S = {
  me: 'chachi', today: '', people: [], spaces: [], lists: [], folders: [], tasks: [], docs: [], views: [], widgets: [], seen: {},
  fields: [], fieldNames: {}, favorites: [],
  full: {}, docFull: {}, home: null, homeLoading: false, notes: null,
  ui: Object.assign({
    homeRange: '30', homeWho: 'me', filters: { ...DEFAULT_F }, sort: { key: 'due', dir: 1 }, activeView: null,
    filterOpen: false, panel: {}, evMode: 'list', lastList: '', sbOpen: {},
  }, JSON.parse(localStorage.getItem('nook-ui') || '{}')),
  draft: null, route: null, docFilter: '',
};
const saveUi = () => localStorage.setItem('nook-ui', JSON.stringify(S.ui));

function applyBoot(b) {
  Object.assign(S, { me: b.me, today: b.today, people: b.people, spaces: b.spaces, lists: b.lists, folders: b.folders || [], tasks: b.tasks, docs: b.docs, views: b.views, widgets: b.widgets, seen: b.seen_at || {},
    fields: b.fields || [], fieldNames: b.field_names || {}, favorites: b.favorites || [] });
}

// ---------------------------------------------------------------- lookups and formatting
const person = (id) => S.people.find((p) => p.id === id);
const space = (id) => S.spaces.find((s) => s.id === id);
const list = (id) => S.lists.find((l) => l.id === id);
const task = (id) => S.tasks.find((t) => t.id === id);
const doc = (id) => S.docs.find((d) => d.id === id);
const colorOf = (spaceId) => 'c-' + (space(spaceId)?.color || (spaceId === 'wiki' || spaceId == null ? 'maroon' : 'sage'));
const firstName = (id) => person(id)?.name || '';

function avatar(id, cls = '') {
  if (!id) return `<span class="av none ${cls}" title="Nobody yet" aria-label="Unassigned">–</span>`;
  const p = person(id);
  return `<span class="av ${esc(id)} ${cls}" title="${esc(p?.name)}" aria-label="${esc(p?.name)}">${esc(p?.initial)}</span>`;
}
const toUTC = (d) => { const [y, m, dd] = d.split('-').map(Number); return Date.UTC(y, m - 1, dd); };
const dayDiff = (d) => Math.round((toUTC(d) - toUTC(S.today)) / 86400000);
const addDays = (d, n) => new Date(toUTC(d) + n * 86400000).toISOString().slice(0, 10);
function fmtDate(d, opts = { month: 'short', day: 'numeric' }) { return new Date(toUTC(d)).toLocaleDateString('en-US', { ...opts, timeZone: 'UTC' }); }
function dueLabel(d) {
  if (!d) return '';
  const n = dayDiff(d);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return fmtDate(d, n > -7 && n < 7 && n > 0 ? { weekday: 'short', month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric' });
}
const isOver = (t) => t.due && t.status !== 'done' && dayDiff(t.due) < 0;
function ago(iso) {
  if (!iso) return '';
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) { const h = Math.floor(s / 3600); return h + (h === 1 ? ' hour ago' : ' hours ago'); }
  if (s < 172800) return 'Yesterday';
  if (s < 604800) return Math.floor(s / 86400) + ' days ago';
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: TZ });
}
const statusPill = (s, solid = false, attrs = '') => `<span class="pill ${solid ? 'solid ' : ''}${esc(s)}" ${attrs}>${esc(STATUS_NAME[s])}</span>`;
const prioPill = (p) => (p ? `<span class="pill ${esc(p)}">${esc(PRIO_NAME[p])}</span>` : '<span class="dash" aria-label="No priority">–</span>');
const tagPill = (t) => { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return `<span class="pill tag t${(h % 4) + 1}">${esc(t)}</span>`; };
const pathOf = (t) => [space(t.space_id)?.name, list(t.list_id)?.name || t.list].filter(Boolean).join(' › ');
function money(v, cur = 'USD') { try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(v); } catch { return '$' + Math.round(v).toLocaleString(); } }

// ---------------------------------------------------------------- fields: built-in and custom
// Every field a task has, for filtering, sorting, grouping and renaming. Custom fields use the key "cf:<id>".
const BUILTIN = [['title', 'Title', 'text'], ['status', 'Status', 'select'], ['priority', 'Priority', 'select'], ['assignee', 'Assignee', 'person'],
  ['due', 'Due date', 'date'], ['list', 'List', 'select'], ['space', 'Space', 'select'], ['folder', 'Folder', 'text'], ['platform', 'Platform', 'text'],
  ['est_hours', 'Est. hours', 'number'], ['tags', 'Tags', 'tags'], ['doc', 'Linked doc', 'select'], ['cover', 'Cover', 'text'], ['created_at', 'Created', 'date'], ['updated_at', 'Updated', 'date']];
const BUILTIN_NAME = Object.fromEntries(BUILTIN.map(([k, n]) => [k, n]));
const FIELD_TYPES = [['text', 'Text'], ['number', 'Number'], ['date', 'Date'], ['select', 'Dropdown'], ['checkbox', 'Checkbox']];
const label = (k) => (k.startsWith('cf:') ? S.fields.find((f) => 'cf:' + f.id === k)?.name : S.fieldNames[k] || BUILTIN_NAME[k]) || k;
function fieldDefs() {
  const get = {
    title: (t) => t.title, status: (t) => t.status, priority: (t) => t.priority, assignee: (t) => t.assignee, due: (t) => t.due || '',
    list: (t) => t.list_id, space: (t) => t.space_id, folder: (t) => list(t.list_id)?.folder || '', platform: (t) => t.platform,
    est_hours: (t) => (t.est_hours ?? ''), tags: (t) => t.tags, doc: (t) => t.doc_id || '', cover: (t) => (t.cover ? (COVER_NAMES[t.cover] || 'Picture') : ''),
    created_at: (t) => (t.created_at || '').slice(0, 10), updated_at: (t) => (t.updated_at || '').slice(0, 10),
  };
  const opts = {
    status: () => STATUSES, priority: () => PRIOS.filter(([k]) => k), assignee: () => S.people.map((p) => [p.id, p.name]),
    list: () => S.lists.map((l) => [l.id, l.name]), space: () => S.spaces.map((x) => [x.id, x.name]), doc: () => S.docs.map((d) => [d.id, d.title]),
  };
  return [
    ...BUILTIN.map(([key, , type]) => ({ key, type, label: label(key), get: get[key], opts: opts[key] })),
    ...S.fields.map((f) => ({ key: 'cf:' + f.id, type: f.type, label: f.name, custom: f, get: (t) => (t.custom || {})[f.id] ?? '', opts: f.type === 'select' ? () => f.options.map((o) => [o, o]) : null })),
  ];
}
const fieldDef = (k) => fieldDefs().find((d) => d.key === k);
// A field's value as text, for chips, rows and group names.
function showVal(d, v) {
  if (v === '' || v == null || (Array.isArray(v) && !v.length)) return '';
  if (d.type === 'checkbox') return v ? 'Yes' : '';
  if (d.type === 'date') return fmtDate(v);
  if (d.type === 'tags') return v.join(', ');
  if (d.opts) return (d.opts().find(([k]) => k === v) || [v, v])[1];
  return String(v);
}
const OPS = {
  text: [['contains', 'contains'], ['not_contains', 'does not contain'], ['is', 'is'], ['empty', 'is empty'], ['not_empty', 'is not empty']],
  tags: [['has', 'has'], ['empty', 'is empty'], ['not_empty', 'is not empty']],
  number: [['eq', '='], ['gt', '>'], ['lt', '<'], ['empty', 'is empty'], ['not_empty', 'is not empty']],
  date: [['is', 'is'], ['before', 'is before'], ['after', 'is after'], ['empty', 'is empty'], ['not_empty', 'is not empty']],
  select: [['is', 'is'], ['is_not', 'is not'], ['empty', 'is empty'], ['not_empty', 'is not empty']],
  person: [['is', 'is'], ['is_not', 'is not'], ['empty', 'is empty'], ['not_empty', 'is not empty']],
  checkbox: [['checked', 'is checked'], ['unchecked', 'is not checked']],
};
const noValue = (op) => ['empty', 'not_empty', 'checked', 'unchecked'].includes(op);
function ruleOk(t, r) {
  const d = fieldDef(r.f);
  if (!d) return true;
  let v = d.get(t);
  const empty = v === '' || v == null || (Array.isArray(v) && !v.length);
  const w = String(r.v ?? '').toLowerCase();
  switch (r.op) {
    case 'empty': case 'unchecked': return empty;
    case 'not_empty': case 'checked': return !empty;
    case 'contains': return String(v).toLowerCase().includes(w);
    case 'not_contains': return !String(v).toLowerCase().includes(w);
    case 'has': return (v || []).some((x) => x.toLowerCase() === w);
    case 'is': return String(v).toLowerCase() === w;
    case 'is_not': return String(v).toLowerCase() !== w;
    case 'eq': return !empty && +v === +r.v;
    case 'gt': return !empty && +v > +r.v;
    case 'lt': return !empty && +v < +r.v;
    case 'before': return !empty && v < r.v;
    case 'after': return !empty && v > r.v;
    default: return true;
  }
}
const ruleText = (r) => { const d = fieldDef(r.f); if (!d) return ''; const op = (OPS[d.type] || OPS.text).find(([k]) => k === r.op)?.[1] || r.op; return `${d.label} ${op}${noValue(r.op) ? '' : ' ' + (showVal(d, d.type === 'number' ? r.v : r.v) || '“”')}`; };

// ---------------------------------------------------------------- tasks: filter, sort, group
const STATUS_ORDER = { todo: 0, in_progress: 1, review: 2, done: 3 };
const PRIO_ORDER = { urgent: 0, high: 1, '': 2 };
function filterTasks(f, base = S.tasks) {
  const week = addDays(S.today, 7);
  return base.filter((t) => {
    if (f.status === 'open' && t.status === 'done') return false;
    if (f.status && f.status !== 'open' && f.status !== 'all' && t.status !== f.status) return false;
    const who = f.who === 'me' ? S.me : f.who;
    if (who && who !== 'anyone' && (who === 'none' ? t.assignee !== '' : t.assignee !== who)) return false;
    if (f.space && t.space_id !== f.space) return false;
    if (f.list && t.list_id !== f.list) return false;
    if (f.priority === 'urgent_high' && !['urgent', 'high'].includes(t.priority)) return false;
    if ((f.priority === 'urgent' || f.priority === 'high') && t.priority !== f.priority) return false;
    if (f.priority === 'none' && t.priority) return false;
    if (f.due === 'overdue' && !(t.due && t.due < S.today)) return false;
    if (f.due === 'today' && t.due !== S.today) return false;
    if (f.due === 'week' && !(t.due && t.due <= week)) return false;
    if (f.due === 'later' && !(t.due && t.due > week)) return false;
    if (f.due === 'none' && t.due) return false;
    if (f.q) { const q = f.q.toLowerCase(); if (!(t.title + ' ' + t.tags.join(' ') + ' ' + t.list).toLowerCase().includes(q)) return false; }
    if (f.rules?.length && !f.rules.every((r) => ruleOk(t, r))) return false;
    return true;
  });
}
function cmpDue(a, b) { return (a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : 0; }
function sortTasks(arr, { key, dir }) {
  const by = {
    status: (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status],
    priority: (a, b) => PRIO_ORDER[a.priority] - PRIO_ORDER[b.priority],
    assignee: (a, b) => (firstName(a.assignee) || '~').localeCompare(firstName(b.assignee) || '~'),
    due: cmpDue,
  }[key] || genericCmp(key);
  return [...arr].sort((a, b) => by(a, b) * dir || cmpDue(a, b) || a.title.localeCompare(b.title));
}
function genericCmp(key) {
  const d = fieldDef(key);
  if (!d) return cmpDue;
  const order = d.opts ? Object.fromEntries(d.opts().map(([k], i) => [k, i])) : null;
  return (a, b) => {
    let x = d.get(a), y = d.get(b);
    if (Array.isArray(x)) { x = x.join(', '); y = y.join(', '); }
    const ex = x === '' || x == null, ey = y === '' || y == null;
    if (ex || ey) return ex === ey ? 0 : ex ? 1 : -1;
    if (order) return (order[x] ?? 999) - (order[y] ?? 999);
    if (d.type === 'number') return +x - +y;
    return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' });
  };
}
function dueGroup(t) {
  if (!t.due) return 'none';
  const n = dayDiff(t.due);
  return n < 0 ? 'overdue' : n === 0 ? 'today' : n <= 7 ? 'week' : 'later';
}
function groupTasks(arr, by) {
  const G = {
    due: [['overdue', 'Overdue', 'c-mauve'], ['today', 'Today', 'c-coral'], ['week', 'Next 7 days', 'c-tan'], ['later', 'Later', 'c-sage'], ['none', 'No due date', 'c-sage']],
    status: STATUSES.map(([k, n], i) => [k, n, ['c-sage', 'c-coral', 'c-tan', 'c-maroon'][i]]),
    space: S.spaces.map((s) => [s.id, s.name, 'c-' + s.color]),
    assignee: [...S.people.map((p) => [p.id, p.name, { chachi: 'c-coral', emily: 'c-sage', bot: 'c-tan' }[p.id]]), ['', 'Unassigned', 'c-sage']],
    priority: PRIOS.map(([k, n], i) => [k, k ? n : 'No priority', ['c-mauve', 'c-coral', 'c-sage'][i]]),
  }[by];
  if (!G) return genericGroups(arr, by);
  const keyOf = { due: dueGroup, status: (t) => t.status, space: (t) => t.space_id, assignee: (t) => t.assignee, priority: (t) => t.priority }[by];
  let groups = G.map(([key, name, cls]) => ({ key, name, cls, tasks: arr.filter((t) => keyOf(t) === key) })).filter((g) => g.tasks.length);
  if (by === 'due' && S.ui.sort.key === 'due' && S.ui.sort.dir < 0) groups = groups.reverse();
  return groups;
}

const GROUP_CLS = ['c-coral', 'c-sage', 'c-tan', 'c-mauve', 'c-maroon'];
function genericGroups(arr, by) {
  const d = fieldDef(by);
  if (!d || by === 'none') return [{ key: 'all', name: '', cls: '', tasks: arr }];
  const none = { key: '', name: 'No ' + d.label.toLowerCase(), cls: 'c-sage', tasks: [] };
  const map = new Map();
  const bucket = (t) => {
    let v = d.get(t);
    if (Array.isArray(v)) v = v[0] || '';
    if (d.type === 'date' && v) { const n = dayDiff(v); return n < 0 ? 'past' : n === 0 ? 'today' : n <= 7 ? 'week' : 'later'; }
    return v === '' || v == null ? '' : String(v);
  };
  const DATE_G = { past: 'Before today', today: 'Today', week: 'Next 7 days', later: 'Later' };
  arr.forEach((t) => { const k = bucket(t); if (k === '') return none.tasks.push(t); if (!map.has(k)) map.set(k, []); map.get(k).push(t); });
  let keys = [...map.keys()];
  if (d.type === 'date') keys = Object.keys(DATE_G).filter((k) => map.has(k));
  else if (d.opts) { const o = d.opts().map(([k]) => k); keys.sort((a, b) => (o.indexOf(a) + 999) % 999 - (o.indexOf(b) + 999) % 999); }
  else keys.sort((a, b) => (d.type === 'number' ? +a - +b : a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })));
  const groups = keys.map((k, i) => ({ key: k, name: d.type === 'date' ? DATE_G[k] : d.type === 'checkbox' ? d.label : showVal(d, k), cls: GROUP_CLS[i % GROUP_CLS.length], tasks: map.get(k) }));
  if (none.tasks.length) groups.push(d.type === 'checkbox' ? { ...none, name: 'Not ' + d.label.toLowerCase() } : none);
  return groups;
}

// ---------------------------------------------------------------- routing
function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '') || 'home';
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  const q = Object.fromEntries(new URLSearchParams(qs || ''));
  return { name: parts[0] || 'home', id: parts[1] || '', view: parts[2] || '', q, path };
}
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
function withTask(id) {
  const r = S.route;
  const q = new URLSearchParams(r.q);
  if (id) q.set('task', id); else q.delete('task');
  const s = q.toString();
  return '#/' + r.path + (s ? '?' + s : '');
}
const panelKey = () => (S.route.name === 'list' ? 'list' : docRouteId() && !S.route.q.task ? 'doc' : S.route.name);
function panelOpen() {
  const k = panelKey();
  if (k in S.ui.panel) return S.ui.panel[k];
  return k !== 'list' && k !== 'doc';
}

// ---------------------------------------------------------------- toasts, menus, dialogs
let toastTimer;
function toast(msg, err = false, undo) {
  $('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast' + (err ? ' err' : '');
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(msg)}</span>` + (undo ? '<button type="button">Undo</button>' : '');
  if (undo) el.querySelector('button').onclick = () => { el.remove(); undo(); };
  document.body.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), undo ? 6000 : 3500);
}
const fail = (e) => toast(e.message || String(e), true);

let menuState = null;
function closeMenu() {
  if (!menuState) return;
  menuState.el.remove();
  const back = menuState.anchor;
  menuState = null;
  if (back && document.contains(back)) back.focus({ preventScroll: true });
}
// items: [{label, value, checked, icon (html), danger, header, sep, hint}]. opts: {search, keepFocus, onClose}
function openMenu(anchor, items, onPick, opts = {}) {
  closeMenu();
  const el = document.createElement('div');
  el.className = 'menu';
  el.setAttribute('role', 'menu');
  document.body.append(el);
  const draw = (q = '') => {
    const ql = q.toLowerCase();
    const shown = items.filter((i) => i.header || i.sep || !ql || (i.label + ' ' + (i.hint || '')).toLowerCase().includes(ql));
    el.innerHTML = (opts.search ? `<input class="msearch" placeholder="${esc(opts.search)}" aria-label="${esc(opts.search)}" value="${esc(q)}">` : '') +
      shown.map((i, n) => i.sep ? '<div class="sepl"></div>' : i.header ? `<div class="mh">${esc(i.header)}</div>` :
        `<button type="button" role="${i.checked !== undefined ? 'menuitemradio' : 'menuitem'}" ${i.checked !== undefined ? `aria-checked="${!!i.checked}"` : ''} data-i="${items.indexOf(i)}" class="${i.danger ? 'danger' : ''}">${i.icon || ''}<span>${esc(i.label)}${i.hint ? `<br><small class="muted">${esc(i.hint)}</small>` : ''}</span></button>`).join('') +
      (!shown.some((i) => !i.header && !i.sep) ? '<div class="mh">Nothing matches</div>' : '');
  };
  draw();
  const place = () => {
    const r = anchor.getBoundingClientRect();
    const w = el.offsetWidth, h = el.offsetHeight;
    let x = Math.min(r.left, innerWidth - w - 8), y = r.bottom + 6;
    if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 6);
    el.style.left = Math.max(8, x) + 'px';
    el.style.top = y + 'px';
  };
  place();
  menuState = { el, anchor: opts.keepFocus ? null : anchor, items, onPick, opts, active: -1 };
  const btns = () => $$('button[data-i]', el);
  const setActive = (n) => { const b = btns(); if (!b.length) return; menuState.active = (n + b.length) % b.length; b.forEach((x, i) => x.classList.toggle('active', i === menuState.active)); if (!opts.keepFocus) b[menuState.active].focus(); else b[menuState.active].scrollIntoView({ block: 'nearest' }); };
  menuState.setActive = setActive;
  menuState.pickActive = () => { const b = btns()[menuState.active]; if (b) b.click(); };
  menuState.btns = btns;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    const item = items[+b.dataset.i];
    const keep = opts.keepFocus;
    closeMenu();
    onPick(item.value, item);
    if (keep) opts.onClose?.();
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(menuState.active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(menuState.active - 1); }
    else if (e.key === 'Escape') { e.preventDefault(); closeMenu(); }
    else if (e.key === 'Enter' && e.target.classList.contains('msearch')) { e.preventDefault(); setActive(0); menuState.pickActive(); }
    else if (e.key === 'Tab') closeMenu();
  });
  if (opts.search) {
    const inp = $('.msearch', el);
    el.addEventListener('input', (e) => { if (e.target.classList.contains('msearch')) { const v = e.target.value; draw(v); const n = $('.msearch', el); n.focus(); n.setSelectionRange(v.length, v.length); } });
    inp.focus();
  } else if (!opts.keepFocus) {
    const i = items.findIndex((x) => x.checked);
    const b = btns();
    setActive(i >= 0 ? b.findIndex((x) => +x.dataset.i === i) : 0);
  }
  return menuState;
}
document.addEventListener('pointerdown', (e) => { if (menuState && !menuState.el.contains(e.target) && !menuState.anchor?.contains?.(e.target)) closeMenu(); }, true);
addEventListener('resize', closeMenu);

function dialog(html, { onMount, wide } = {}) {
  closeDialog();
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" ${wide ? 'style="width:min(720px,100%)"' : ''}>${html}</div>`;
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) closeDialog(); });
  ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeDialog(); } });
  document.body.append(ov);
  const d = $('.dialog', ov);
  d.prevFocus = document.activeElement;
  onMount?.(d);
  ($('[autofocus]', d) || $('input, button, select, textarea', d))?.focus();
  return d;
}
function closeDialog() {
  const ov = $('.overlay');
  if (!ov) return;
  const back = $('.dialog', ov).prevFocus;
  ov.remove();
  if (back && document.contains(back)) back.focus();
}
function ask(title, label, value = '', { placeholder = '', okLabel = 'Save', note = '' } = {}) {
  return new Promise((resolve) => {
    const d = dialog(`<form><h2>${esc(title)}</h2>${note ? `<p>${esc(note)}</p>` : ''}<label class="field"><span>${esc(label)}</span><input name="v" value="${esc(value)}" placeholder="${esc(placeholder)}" autofocus required maxlength="160"></label><div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">${esc(okLabel)}</button></div></form>`);
    $('form', d).onsubmit = (e) => { e.preventDefault(); const v = e.target.v.value.trim(); closeDialog(); resolve(v || null); };
    $('[data-x]', d).onclick = () => { closeDialog(); resolve(null); };
    $('input', d).select();
  });
}
function confirmBox(title, text, okLabel = 'Delete') {
  return new Promise((resolve) => {
    const d = dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button type="button" class="btn primary" data-ok autofocus>${esc(okLabel)}</button></div>`);
    $('[data-x]', d).onclick = () => { closeDialog(); resolve(false); };
    $('[data-ok]', d).onclick = () => { closeDialog(); resolve(true); };
  });
}

// ---------------------------------------------------------------- shell
function sidebar() {
  const r = S.route;
  const cur = (name, id) => {
    if (name === 'space') {
      const sid = r.name === 'space' ? r.id : r.name === 'list' ? list(r.id)?.space_id : r.name === 'task' ? task(r.id)?.space_id : null;
      return sid === id ? 'aria-current="page"' : '';
    }
    return r.name === name ? 'aria-current="page"' : '';
  };
  const me = person(S.me);
  return `<nav class="sidebar" aria-label="Main" id="sidebar">
    <a class="sb-logo" href="#/home"><img src="${BASE}img/logo.png" alt="Nook, by Emily Diaz, SLP"></a>
    <button type="button" class="ib sb-menu-btn" data-a="sb-menu" aria-label="Menu" aria-expanded="false" aria-controls="sidebar">${icon('menu', 22)}</button>
    <div class="sb-nav">
      <button type="button" class="sb-searchrow" data-a="search">${icon('search', 18)}<span>Search</span><kbd>${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd></button>
      <a class="sb-link" href="#/home" ${cur('home')}>${icon('home', 19, 2.1)}Home</a>
      <a class="sb-link" href="#/everything" ${cur('everything')}>${icon('inbox', 19, 2.1)}Everything</a>
      <a class="sb-link" href="#/docs" ${cur('docs')}>${icon('book', 19, 2.1)}Docs</a>
      ${sbFavorites()}
      <div class="sb-label"><span>Spaces</span><button type="button" class="sb-tool" data-a="new-space" aria-label="New space" data-tip="New space">${icon('plus', 16, 2.4)}</button></div>
      ${S.spaces.map((s) => sbSpace(s, cur('space', s.id) !== '')).join('')}
    </div>
    <div class="sb-foot">
      <span class="sb-avatar ${esc(S.me)}" aria-hidden="true">${esc(me?.initial)}</span>
      <span class="sb-who"><b>${esc(me?.name)}</b><small>${esc(S.me === 'chachi' ? 'Admin' : 'Owner')}</small></span>
      <button type="button" class="sb-tool" data-a="switch" aria-label="Switch account" data-tip="Switch account">${icon('swap', 18)}</button>
      <a class="sb-tool" href="#/settings" ${cur('settings')} aria-label="Settings &amp; API" data-tip="Settings &amp; API">${icon('sun', 18)}</a>
    </div>
  </nav>`;
}

// Favorite folders, lists and docs (each person has their own), above the spaces.
const isFav = (type, id) => S.favorites.some((f) => f.type === type && f.id === id);
function favTarget(f) {
  if (f.type === 'list') { const l = list(f.id); return l && { name: l.name, href: `#/list/${l.id}/list`, ic: 'list', cur: S.route.name === 'list' && S.route.id === l.id }; }
  if (f.type === 'doc') { const d = doc(f.id); return d && { name: d.title, href: `#/docs/${d.id}`, ic: 'doc', cur: docRouteId() === d.id }; }
  const fo = S.folders.find((x) => x.id === f.id);
  return fo && { name: fo.name, href: `#/space/${fo.space_id}`, ic: 'folder', folder: fo };
}
function sbFavorites() {
  const items = S.favorites.map((f) => [f, favTarget(f)]).filter(([, x]) => x);
  if (!items.length) return '';
  const unfav = (f, name) => `<button type="button" class="sb-tool sb-unfav" data-a="fav" data-type="${f.type}" data-id="${esc(f.id)}" aria-label="Remove ${esc(name)} from favorites" data-tip="Remove from favorites">${icon('x', 15, 2.4)}</button>`;
  return `<div class="sb-label"><span>Favorites</span></div>
    ${items.map(([f, x]) => `<div class="sb-row sb-fav"><a class="sb-link" href="${esc(x.href)}" ${x.cur ? 'aria-current="page"' : ''}>${icon(x.ic, 18, 2.1)}<span>${esc(x.name)}</span></a>${unfav(f, x.name)}</div>
      ${x.folder ? `<div class="sb-in">${S.lists.filter((l) => l.space_id === x.folder.space_id && l.folder === x.folder.name).map((l) => `<a class="sb-sub" href="#/list/${esc(l.id)}/list" ${S.route.name === 'list' && S.route.id === l.id ? 'aria-current="page"' : ''}>${esc(l.name)}</a>`).join('')}</div>` : ''}`).join('')}`;
}
async function toggleFav(type, id) {
  const on = isFav(type, id);
  const items = on ? S.favorites.filter((f) => !(f.type === type && f.id === id)) : [...S.favorites, { type, id }];
  const prev = S.favorites;
  S.favorites = items;
  render();
  try { S.favorites = (await api('PUT', 'favorites', { items })).favorites; toast(on ? 'Removed from favorites' : 'Added to favorites'); render(); } catch (e) { S.favorites = prev; render(); fail(e); }
}
const favBtn = (type, id) => `<button type="button" class="ib favb" data-a="fav" data-type="${type}" data-id="${esc(id)}" aria-pressed="${isFav(type, id)}" aria-label="${isFav(type, id) ? 'Remove from favorites' : 'Add to favorites'}" data-tip="${isFav(type, id) ? 'Remove from favorites' : 'Add to favorites'}">${icon('star', 19)}</button>`;

// One space in the sidebar: its link, hover tools (+ and …), and when open its folders and lists.
function sbSpace(s, current) {
  const r = S.route;
  const open = S.ui.sbOpen[s.id] ?? current;
  const tools = (add, more, label) => `<span class="sb-tools">
      <button type="button" class="sb-tool" data-a="${add[0]}" ${add[1]} aria-label="${esc(add[2])}" data-tip="${esc(add[2])}">${icon('plus', 16, 2.4)}</button>
      <button type="button" class="sb-tool" data-a="${more[0]}" ${more[1]} aria-label="${esc(label)} options" data-tip="Options">${icon('more', 16)}</button></span>`;
  const listLink = (l) => `<a class="sb-sub" href="#/list/${esc(l.id)}/list" ${r.name === 'list' && r.id === l.id ? 'aria-current="page"' : ''}>${esc(l.name)}</a>`;
  const lists = S.lists.filter((l) => l.space_id === s.id);
  const folders = S.folders.filter((f) => f.space_id === s.id);
  const tree = !open ? '' : `<div class="sb-tree" id="sbt-${esc(s.id)}">
      ${folders.map((f) => `<div class="sb-row sb-folder">${icon('folder', 16, 2)}<span class="sb-fname">${esc(f.name)}</span>
        ${tools(['folder-add', `data-id="${esc(f.id)}"`, 'Add a list to ' + f.name], ['folder-more', `data-id="${esc(f.id)}"`], f.name)}</div>
        <div class="sb-in">${lists.filter((l) => l.folder === f.name).map(listLink).join('') || '<span class="sb-none">No lists yet</span>'}</div>`).join('')}
      ${lists.filter((l) => !l.folder).map(listLink).join('')}
      ${!folders.length && !lists.length ? `<span class="sb-none">${s.kind === 'clients' ? 'No clients yet. Use + to add one.' : 'Empty. Use + to add a folder or list.'}</span>` : ''}
    </div>`;
  return `<div class="sb-space">
    <div class="sb-row">
      <a class="sb-link" href="#/space/${esc(s.id)}" ${current ? 'aria-current="page"' : ''}>${icon(SPACE_ICON[s.icon] || 'folder', 19, 2.1)}<span>${esc(s.name)}</span></a>
      ${tools(['space-add', `data-id="${esc(s.id)}"`, (s.kind === 'clients' ? 'Add a client to ' : 'Add a folder or list to ') + s.name], ['space-more', `data-id="${esc(s.id)}"`], s.name)}
      <button type="button" class="sb-tool sb-caret" data-a="sb-toggle" data-id="${esc(s.id)}" aria-expanded="${open}" aria-controls="sbt-${esc(s.id)}" aria-label="${open ? 'Hide' : 'Show'} folders and lists in ${esc(s.name)}">${icon('chev', 16, 2.4)}</button>
    </div>${tree}</div>`;
}
function newTaskBtn(extra = '') {
  return `<button type="button" class="ib new" data-a="new-task" ${extra} aria-label="New task" data-tip="New task" data-tip-left>${icon('plus', 20, 2.2)}</button>`;
}
function viewIcons(current, base) {
  return [['list', 'List view', 'list'], ['gallery', 'Gallery view', 'grid'], ['kanban', 'Kanban view', 'kanban']].map(([v, label, ic]) =>
    `<button type="button" class="ib" data-a="view" data-view="${v}" data-base="${esc(base)}" aria-label="${label}" data-tip="${label}" aria-pressed="${current === v}">${icon(ic, 20)}</button>`).join('');
}
function panelShell(title, body, { wide = false, key } = {}) {
  const open = panelOpen();
  return `<aside class="panel ${wide ? 'wide' : ''} ${open ? '' : 'collapsed'}" id="panel" aria-label="${esc(title)}">
    <div class="panel-top"><h2>${title}</h2><button type="button" class="ib" data-a="panel-toggle" aria-expanded="${open}" aria-label="${open ? 'Collapse panel' : 'Open panel'}" data-tip="${open ? 'Collapse panel' : 'Open panel'}" data-tip-left>${icon(open ? 'dblr' : 'dbll', 20)}</button></div>
    <div class="panel-body">${open ? body : ''}</div>
  </aside>`;
}

// ---------------------------------------------------------------- render
let focusKey = null;
function render() {
  S.route = parseRoute();
  closeMenu();
  const r = S.route;
  const screens = { home: screenHome, everything: screenEverything, space: screenSpace, list: screenList, task: screenTaskFull, docs: screenDocs, settings: screenSettings };
  const fn = screens[r.name] || screenHome;
  const active = document.activeElement;
  const fk = active?.dataset?.k;
  const sy = scrollY;
  const { main, panel, title } = fn(r);
  APP.innerHTML = `<div class="shell">${sidebar()}<main class="main" id="main" tabindex="-1">${main}</main>${panel ?? ''}</div>`;
  document.title = (title ? title + ' · ' : '') + 'Nook';
  if (S.route.name === r.name && S.prevPath === r.path) scrollTo(0, sy); else scrollTo(0, 0);
  S.prevPath = r.path;
  const want = focusKey || fk;
  focusKey = null;
  if (want) { const el = $(`[data-k="${CSS.escape(want)}"]`); if (el) { el.focus({ preventScroll: true }); if (el.setSelectionRange && el.value != null && el.type !== 'date' && el.type !== 'number') el.setSelectionRange(el.value.length, el.value.length); } }
  afterRender[r.name]?.();
  autosize();
}
function renderPanel() {
  const fn = { home: screenHome, everything: screenEverything, space: screenSpace, list: screenList, docs: screenDocs, settings: screenSettings }[S.route.name];
  const p = $('#panel');
  if (!fn || !p) return render();
  const fk = document.activeElement?.dataset?.k;
  const { panel } = fn(S.route, true);
  const tmp = document.createElement('div');
  tmp.innerHTML = panel || '';
  p.replaceWith(tmp.firstElementChild || document.createComment(''));
  if (fk) $(`[data-k="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
  autosize();
}
const afterRender = {};
function autosize() { $$('textarea.auto').forEach((t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }); }

// The right panel content when a task (or a new-task draft) is open; null otherwise.
function detailsPanel() {
  if (S.draft) return panelShell('Task details', taskDetails(S.draft, 'side', true), { wide: true });
  const id = S.route.q.task;
  if (!id) return null;
  const t = S.full[id] || task(id);
  if (!t) return null;
  if (!S.full[id]) loadTask(id);
  return panelShell('Task details', taskDetails(t, 'side'), { wide: true });
}
async function loadTask(id) {
  try {
    const { task: t } = await api('GET', 'tasks/' + id);
    S.full[id] = t;
    upsert(t);
    if (S.route.q.task === id || S.route.id === id) renderPanelOrAll();
  } catch (e) { fail(e); }
}
const renderPanelOrAll = () => (S.route.name === 'task' ? render() : renderPanel());

// ---------------------------------------------------------------- task mutations
function upsert(t) {
  const slim = { ...t };
  delete slim.activity;
  const i = S.tasks.findIndex((x) => x.id === t.id);
  if (i >= 0) S.tasks[i] = slim; else S.tasks.push(slim);
  if (t.activity) S.full[t.id] = t; else if (S.full[t.id]) S.full[t.id] = { ...S.full[t.id], ...slim };
}
async function patchTask(id, fields, { quiet = false } = {}) {
  const before = task(id) ? { ...task(id) } : null;
  if (before) {
    const local = { ...before, ...fields };
    if ('list_id' in fields) { const l = list(fields.list_id); local.space_id = l?.space_id; local.list = l?.name; }
    upsert(local);
    if (!quiet) render();
  }
  try {
    const { task: t } = await api('PATCH', 'tasks/' + id, fields);
    upsert(t);
    if (!quiet) render(); else if (S.route.q.task === id || S.route.name === 'task') renderPanelOrAll();
    return t;
  } catch (e) {
    if (before) upsert(before);
    render();
    fail(e);
  }
}
async function toggleDone(id) {
  const t = task(id);
  if (!t) return;
  const prev = t.status;
  const next = prev === 'done' ? 'todo' : 'done';
  await patchTask(id, { status: next });
  if (next === 'done') toast('Marked done: ' + t.title, false, () => patchTask(id, { status: prev }));
}
function newDraft(extra = {}) {
  const r = S.route;
  let listId = extra.list_id || (r.name === 'list' ? r.id : '') || (r.name === 'space' ? S.lists.find((l) => l.space_id === r.id)?.id : '') ||
    (r.q.task && task(r.q.task)?.list_id) || (list(S.ui.lastList) ? S.ui.lastList : '') || S.lists[0]?.id || '';
  S.draft = { id: '', title: '', description: '', status: 'todo', priority: '', assignee: r.name === 'home' && S.ui.homeWho === 'emily' ? 'emily' : S.me, due: null, platform: '', est_hours: null, tags: [], doc_id: null, cover: '', custom: {}, subtasks: [], ...extra, list_id: listId };
  S.ui.panel[panelKey()] = true;
  if (S.route.name === 'task') { go('#/list/' + listId + '/list'); }
  focusKey = 'td-title';
  render();
}
async function createDraft() {
  const d = S.draft;
  const title = ($('[data-k="td-title"]')?.value || d.title).trim();
  if (!title) { toast('Give the task a title first.', true); $('[data-k="td-title"]')?.focus(); return; }
  if (!d.list_id) { toast('Pick a list for the task.', true); return; }
  const body = { ...d, title, description: $('[data-k="td-desc"]')?.value ?? d.description };
  delete body.id; delete body.subtasks;
  try {
    const { task: t } = await api('POST', 'tasks', body);
    upsert(t);
    S.ui.lastList = t.list_id; saveUi();
    S.draft = null;
    toast('Task added to ' + t.list);
    go(withTask(t.id));
  } catch (e) { fail(e); }
}

// ---------------------------------------------------------------- global events
const actions = {};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el || el.closest('.menu')) return;
  const fn = actions[el.dataset.a];
  if (fn) { e.preventDefault(); fn(el, e); }
});
document.addEventListener('change', (e) => { const el = e.target.closest('[data-ch]'); if (el && changes[el.dataset.ch]) changes[el.dataset.ch](el, e); });
document.addEventListener('input', (e) => { const el = e.target.closest('[data-in]'); if (el && inputs[el.dataset.in]) inputs[el.dataset.in](el, e); if (e.target.matches?.('textarea.auto')) autosize(); });
document.addEventListener('keydown', (e) => {
  const el = e.target.closest?.('[data-key]');
  if (el && keys[el.dataset.key]) keys[el.dataset.key](el, e);
  if (e.defaultPrevented) return;
  const typing = e.target.matches?.('input, textarea, select, [contenteditable]');
  if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing && !$('.overlay'))) { e.preventDefault(); actions.search(); }
  if (e.key === 'Escape' && !typing && !$('.overlay') && !menuState && (S.route?.q.task || S.draft)) { S.draft = null; go(withTask(null)); }
  // Enter or Space on a clickable row or card opens it (rows are role="button").
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role="button"][data-a]')) { e.preventDefault(); e.target.click(); }
});
const changes = {};
const inputs = {};
const keys = {};

actions['sb-menu'] = (el) => { const sb = $('#sidebar'); sb.classList.toggle('open'); el.setAttribute('aria-expanded', sb.classList.contains('open')); };
actions['panel-toggle'] = () => { const k = panelKey(); S.ui.panel[k] = !panelOpen(); saveUi(); render(); };
actions['new-task'] = (el) => newDraft({ ...(el.dataset.list ? { list_id: el.dataset.list } : {}), ...(el.dataset.status ? { status: el.dataset.status } : {}), ...(el.dataset.due ? { due: el.dataset.due } : {}), ...(el.dataset.who ? { assignee: el.dataset.who } : {}) });
actions['open-task'] = (el, e) => {
  if (e.target.closest('.check, .kmenu, a[href]:not([data-a])')) return;
  S.draft = null;
  const id = el.dataset.id;
  if (S.route.name === 'task') return go('#/task/' + id);
  if (!panelOpen()) { S.ui.panel[panelKey()] = true; saveUi(); }
  go(withTask(id));
};
actions['check'] = (el) => toggleDone(el.dataset.id);
actions['view'] = (el) => {
  const v = el.dataset.view;
  if (el.dataset.base === 'everything') { S.ui.evMode = v; saveUi(); return render(); }
  const q = S.route.q.task ? '?task=' + S.route.q.task : '';
  go('#/list/' + el.dataset.base + '/' + v + q);
};
actions['switch'] = (el) => openMenu(el, S.people.filter((p) => !p.bot).map((p) => ({ label: p.name, value: p.id, checked: p.id === S.me })), setMe);
async function setMe(id) {
  try { await api('POST', 'me', { person: id }); S.me = id; S.home = null; render(); toast('Hi, ' + firstName(id) + '!'); } catch (e) { fail(e); }
}

// search (sidebar button, header button, "/" or Cmd/Ctrl+K)
actions.search = () => {
  const d = dialog(`<div class="big-search">${icon('search', 20)}<input type="search" placeholder="Search tasks, lists and docs" aria-label="Search tasks, lists and docs" autofocus></div><div class="sresults" role="listbox" aria-label="Results"></div>`, { wide: true });
  const inp = $('input', d), out = $('.sresults', d);
  let act = 0, results = [];
  const draw = () => {
    const q = inp.value.trim().toLowerCase();
    results = !q ? S.tasks.filter((t) => t.status !== 'done' && t.due && t.due <= S.today).slice(0, 8).map((t) => ({ kind: 'Task', t })) : [
      ...S.tasks.filter((t) => (t.title + ' ' + t.tags.join(' ')).toLowerCase().includes(q)).slice(0, 12).map((t) => ({ kind: 'Task', t })),
      ...S.lists.filter((l) => l.name.toLowerCase().includes(q)).slice(0, 5).map((l) => ({ kind: 'List', l })),
      ...S.docs.filter((x) => x.title.toLowerCase().includes(q)).slice(0, 6).map((x) => ({ kind: 'Doc', d: x })),
    ];
    act = 0;
    out.innerHTML = (!q ? '<div class="mh muted" style="padding:6px 10px">Due today and overdue</div>' : '') + (results.length ? results.map((r, i) => {
      if (r.t) return `<button type="button" role="option" data-i="${i}">${avatar(r.t.assignee, 'sm')}<span><b>${esc(r.t.title)}</b><small>${esc(pathOf(r.t))}${r.t.due ? ' · ' + esc(dueLabel(r.t.due)) : ''}</small></span><span class="kind">${r.t.status === 'done' ? 'Done' : 'Task'}</span></button>`;
      if (r.l) return `<button type="button" role="option" data-i="${i}">${icon('list', 18)}<span><b>${esc(r.l.name)}</b><small>${esc(space(r.l.space_id)?.name)}</small></span><span class="kind">List</span></button>`;
      return `<button type="button" role="option" data-i="${i}">${icon('doc', 18)}<span><b>${esc(r.d.title)}</b><small>${esc(r.d.space_id ? space(r.d.space_id)?.name : 'Team wiki')}</small></span><span class="kind">Doc</span></button>`;
    }).join('') : `<p class="muted" style="padding:10px">${q ? 'Nothing found.' : 'Nothing due today.'}</p>`);
    hl();
  };
  const hl = () => $$('button', out).forEach((b, i) => { b.classList.toggle('active', i === act); b.setAttribute('aria-selected', i === act); });
  const pick = (i) => {
    const r = results[i];
    if (!r) return;
    closeDialog();
    if (r.t) go('#/list/' + r.t.list_id + '/list?task=' + r.t.id);
    else if (r.l) go('#/list/' + r.l.id + '/list');
    else go('#/docs/' + r.d.id);
  };
  inp.addEventListener('input', draw);
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); act = Math.min(act + 1, results.length - 1); hl(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); act = Math.max(act - 1, 0); hl(); }
    if (e.key === 'Enter') { e.preventDefault(); pick(act); }
  });
  out.addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (b) pick(+b.dataset.i); });
  draw();
};

// notifications (the bell)
actions.bell = async (el) => {
  try {
    const { items } = await api('GET', 'notifications');
    const seen = S.seen[S.me] || '';
    const list = items.slice(0, 15).map((a) => ({
      label: `${firstName(a.person)} ${a.kind === 'comment' ? 'commented: “' + a.text.slice(0, 60) + (a.text.length > 60 ? '…' : '') + '”' : a.text}`,
      hint: (a.task_title || a.doc_title || '') + ' · ' + ago(a.created_at) + (a.created_at > seen ? ' · new' : ''),
      value: a,
    }));
    openMenu(el, list.length ? [{ header: 'What others did' }, ...list] : [{ header: 'Nothing new from Emily or Nook Bot yet.' }], (a) => {
      if (a.task_id) { const t = task(a.task_id); if (t) go('#/list/' + t.list_id + '/list?task=' + t.id); }
      else if (a.doc_id) go('#/docs/' + a.doc_id);
    });
    const r = await api('POST', 'seen');
    S.seen = r.seen_at;
    $('.ib .dot')?.remove();
  } catch (e) { fail(e); }
};
function hasUnread() {
  const seen = S.seen[S.me] || '';
  return S.notesLatest && S.notesLatest > seen;
}

// ---------------------------------------------------------------- boot + live refresh
async function boot() {
  try {
    applyBoot(await api('GET', 'boot'));
  } catch (e) {
    APP.innerHTML = `<p class="boot">${esc(e.message)} <a href="">Try again</a></p>`;
    return;
  }
  render();
  if (APP.dataset.picked === '0') pickPerson();
  refreshNotes();
}
function pickPerson() {
  const d = dialog(`<h2>Who's here?</h2><p>Nook shows your tasks first and signs your comments with your name. You can switch any time from the sidebar.</p><div class="who">${S.people.filter((p) => !p.bot).map((p) => `<button type="button" data-p="${p.id}">${avatar(p.id)}${esc(p.name)}</button>`).join('')}</div>`);
  d.addEventListener('click', async (e) => { const b = e.target.closest('[data-p]'); if (!b) return; closeDialog(); APP.dataset.picked = '1'; await setMe(b.dataset.p); });
}
async function refreshNotes() {
  try {
    const { items } = await api('GET', 'notifications');
    S.notesLatest = items[0]?.created_at || '';
    const bell = $('[data-a="bell"]');
    if (bell && hasUnread() && !$('.dot', bell)) bell.insertAdjacentHTML('beforeend', '<span class="dot" aria-label="New activity"></span>');
  } catch { /* quiet */ }
}
async function refresh() {
  if (document.hidden || $('.overlay') || menuState || S.draft) return;
  const a = document.activeElement;
  if (a && a.matches('input, textarea, select, [contenteditable]')) return;
  try {
    const b = await api('GET', 'boot');
    const before = JSON.stringify([S.tasks, S.lists, S.docs, S.views]);
    applyBoot(b);
    S.full = {};
    if (JSON.stringify([S.tasks, S.lists, S.docs, S.views]) !== before && S.route.name !== 'docs') render();
    refreshNotes();
  } catch { /* offline for a moment */ }
}
setInterval(refresh, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
addEventListener('hashchange', () => { if (S.draft && !location.hash.includes('task=')) { /* keep draft only on the same screen */ } S.draft = null; $('#sidebar')?.classList.remove('open'); render(); });
setInterval(() => { const c = $('#clock'); if (c) c.textContent = clockText(); }, 30000);
function clockText() {
  const d = new Date();
  return 'Today is ' + d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ }) + ' · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
}

// Screens and the doc editor are defined in the second half of this file.
// ======================================================================== SCREENS

// ---------------------------------------------------------------- shared pieces: rows, cards, board
function rowHtml(t, { path = true, home = false, who = false } = {}) {
  const sel = S.route.q.task === t.id ? ' sel' : '';
  const due = t.due ? `<span class="r-due${isOver(t) ? ' over' : ''}">${esc(dueLabel(t.due))}</span>` : '<span class="r-due none">No date</span>';
  const extras = [];
  if (path) extras.push(esc(home ? t.list : pathOf(t)));
  if (!path && t.tags.length) extras.push(t.tags.map(tagPill).join(' '));
  if (!path && t.est_hours) extras.push(esc(t.est_hours + (t.est_hours === 1 ? ' hr' : ' hrs')));
  if (!home) S.fields.forEach((f) => { const v = (t.custom || {})[f.id]; if (v) extras.push(esc(f.type === 'checkbox' ? f.name : f.name + ': ' + showVal({ type: f.type }, v))); });
  if (t.subtasks_total) extras.push(`<span class="subc">${icon('sub', 13)}${t.subtasks_done}/${t.subtasks_total}</span>`);
  return `<div class="trow${sel}${t.status === 'done' ? ' is-done' : ''}" role="button" tabindex="0" data-a="open-task" data-id="${esc(t.id)}" aria-label="${esc(t.title)}">
    <button type="button" class="check" role="checkbox" aria-checked="${t.status === 'done'}" data-a="check" data-id="${esc(t.id)}" aria-label="${t.status === 'done' ? 'Mark not done' : 'Mark done'}: ${esc(t.title)}"></button>
    <div class="r-main"><span class="r-title">${esc(t.title)}</span>${extras.length ? `<span class="r-path">${extras.join(' · ')}</span>` : ''}</div>
    ${home ? `<span class="c-one">${t.priority ? prioPill(t.priority) : t.status !== 'todo' ? statusPill(t.status) : ''}</span>${who ? `<span class="c-who">${avatar(t.assignee)}</span>` : ''}` : `<span class="c-status">${statusPill(t.status)}</span><span class="c-pri">${prioPill(t.priority)}</span><span class="c-who">${avatar(t.assignee)}</span>`}${due}
  </div>`;
}
const addTaskRow = (attrs = '') => `<button type="button" class="addtask" data-a="new-task" ${attrs}>${icon('plus', 18)}Add task</button>`;
const groupHead = (g) => `<div class="group-h"><span class="dotc ${g.cls}"></span>${esc(g.name)}<span class="count">${g.tasks.length}</span></div>`;
function rowHead() {
  const s = S.ui.sort;
  const b = (key, label, cls) => `<button type="button" class="sh ${cls} ${s.key === key ? 'on' : ''} ${s.key === key && s.dir < 0 ? 'rev' : ''}" data-a="sort" data-key="${key}" aria-label="Sort by ${label}${s.key === key ? (s.dir > 0 ? ', now ascending' : ', now descending') : ''}">${label}${icon('down', 13, 2.4)}</button>`;
  return `<div class="row-head"><span></span><span class="muted" style="font-size:12px;font-weight:600">${esc(label('title'))}</span>${b('status', label('status'), 'c-status')}${b('priority', label('priority'), 'c-pri')}${b('assignee', label('assignee'), 'c-who')}${b('due', label('due'), 'due')}</div>`;
}
actions.sort = (el) => {
  const k = el.dataset.key;
  S.ui.sort = S.ui.sort.key === k ? { key: k, dir: -S.ui.sort.dir } : { key: k, dir: 1 };
  saveUi();
  focusKey = null;
  render();
  $(`[data-a="sort"][data-key="${k}"]`)?.focus();
};
function coverHtml(t) {
  if (t.cover && t.cover.startsWith('uploads/')) return `<div class="cover"><img src="${BASE + esc(t.cover)}" alt="" loading="lazy"></div>`;
  const c = COVERS[t.cover];
  if (c) return `<div class="cover"><svg viewBox="0 0 300 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="background:${c[0]}">${c[1]}</svg></div>`;
  const sp = space(t.space_id);
  return `<div class="cover ${colorOf(t.space_id)}" style="background:var(--ct);display:grid;place-items:center;color:var(--c)">${icon(SPACE_ICON[sp?.icon] || 'doc', 56, 1.6)}</div>`;
}
function cardFoot(t) {
  return `<div class="cfoot">${t.priority ? prioPill(t.priority) : ''}${t.subtasks_total ? `<span class="subc">${icon('sub', 14)}${t.subtasks_done}/${t.subtasks_total}</span>` : ''}${t.due ? `<span class="due${isOver(t) ? ' over' : ''}">${esc(dueLabel(t.due))}</span>` : '<span class="due"></span>'}${avatar(t.assignee, 'sm')}</div>`;
}
function galleryHtml(tasks) {
  return `<div class="gallery">${tasks.map((t) => `<div class="gcard${S.route.q.task === t.id ? ' sel' : ''}" role="button" tabindex="0" data-a="open-task" data-id="${esc(t.id)}" aria-label="${esc(t.title)}">
    ${coverHtml(t)}<div class="gbody"><div>${statusPill(t.status, true)}</div><div class="gtitle">${esc(t.title)}</div>${t.tags.length ? `<div class="tags">${t.tags.map(tagPill).join('')}${t.est_hours ? tagPill(t.est_hours + ' hrs') : ''}</div>` : ''}${cardFoot(t)}</div></div>`).join('')}
    <button type="button" class="addtile" data-a="new-task">${icon('plus', 18)} Add task</button></div>`;
}
function boardHtml(tasks) {
  return `<div class="board-wrap"><div class="board">${STATUSES.map(([st, name]) => {
    const col = tasks.filter((t) => t.status === st);
    return `<section class="col ${st}" data-status="${st}" aria-label="${name}">
      <div class="col-h">${name}<span class="count">${col.length}</span><button type="button" class="ib" data-a="new-task" data-status="${st}" aria-label="Add a task to ${name}" data-tip="Add task" data-tip-left>${icon('plus', 16)}</button></div>
      ${col.map((t) => `<div class="kcard${S.route.q.task === t.id ? ' sel' : ''}" draggable="true" role="button" tabindex="0" data-a="open-task" data-id="${esc(t.id)}" aria-label="${esc(t.title)}">
        <button type="button" class="ib kmenu" data-a="status-menu" data-id="${esc(t.id)}" aria-label="Change status of ${esc(t.title)}" data-tip="Change status" data-tip-left>${icon('more', 18)}</button>
        ${t.tags.length || t.est_hours ? `<div class="tags">${t.tags.map(tagPill).join('')}${t.est_hours ? tagPill(t.est_hours + ' hrs') : ''}</div>` : ''}
        <div class="ktitle">${esc(t.title)}</div>${cardFoot(t)}</div>`).join('')}
      ${!col.length && st === 'done' ? '<div class="dropzone">Drag a card here</div>' : ''}
    </section>`;
  }).join('')}</div></div>`;
}
actions['status-menu'] = (el) => openMenu(el, [{ header: 'Move to' }, ...STATUSES.map(([v, l]) => ({ label: l, value: v, checked: task(el.dataset.id)?.status === v }))], (v) => patchTask(el.dataset.id, { status: v }));
// Kanban drag and drop
let dragId = null;
document.addEventListener('dragstart', (e) => { const c = e.target.closest?.('.kcard'); if (!c) return; dragId = c.dataset.id; e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); });
document.addEventListener('dragover', (e) => { const col = e.target.closest?.('.col'); if (!col || !dragId) return; e.preventDefault(); $$('.col.over').forEach((c) => c !== col && c.classList.remove('over')); col.classList.add('over'); });
document.addEventListener('drop', (e) => { const col = e.target.closest?.('.col'); if (!col || !dragId) return; e.preventDefault(); const id = dragId; dragId = null; col.classList.remove('over'); if (col.dataset.stage) { if (list(id)?.stage !== col.dataset.stage) saveClient(id, { stage: col.dataset.stage }); return; } if (task(id)?.status !== col.dataset.status) patchTask(id, { status: col.dataset.status }); });
document.addEventListener('dragend', () => { dragId = null; $$('.dragging, .col.over').forEach((x) => x.classList.remove('dragging', 'over')); });

// ---------------------------------------------------------------- Home
const RANGE_TITLE = { 7: 'This week', 30: 'This month', mtd: 'Month to date' };
async function loadHome(fresh = false) {
  if (S.homeLoading) return;
  S.homeLoading = true;
  const range = S.ui.homeRange;
  try {
    const res = await api('GET', 'home', undefined, fresh ? { range, fresh: 1 } : { range });
    S.home = { ...res, range };
  } catch (e) { S.home = { range, error: e.message, stats: {} }; }
  S.homeLoading = false;
  if (S.route.name === 'home' && !$('.overlay') && !menuState) render();
}
function spark(series) {
  if (!series || series.length < 2) return '<svg class="spark" aria-hidden="true"></svg>';
  const max = Math.max(...series), min = Math.min(...series), span = max - min || 1;
  const pts = series.map((v, i) => `${(i / (series.length - 1) * 200).toFixed(1)},${(34 - (v - min) / span * 28).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}
function statCard(id, cls, src, title) {
  const loading = !S.home || S.home.range !== S.ui.homeRange;
  const d = loading ? null : S.home.stats?.[id];
  let num = '…', body = '';
  if (d && !d.connected) { num = '—'; body = `<p class="connect">Connect ${esc(src)} in <a href="#/settings">Settings &amp; API</a> to see this.</p>`; }
  else if (d && d.error) { num = '—'; body = `<p class="detail">${esc(src)} said: ${esc(d.error)}</p>`; }
  else if (d) {
    num = d.format === 'money' ? money(d.value, d.currency) : (d.value >= 0 ? '+' : '') + Number(d.value).toLocaleString('en-US');
    body = spark(d.series) + `<p class="detail">${esc(d.detail)}</p>`;
    const tot = (t) => Object.entries(t).map(([c, v]) => money(v, c)).join(' + ');
    if (d.other_currencies) body += `<p class="detail">Also ${esc(tot(d.other_currencies))}</p>`;
    if (d.breakdown) body += `<ul class="split">${d.breakdown.map((b) => `<li><span>${esc(b.name)}</span><b>${esc(tot(b.totals))}</b></li>`).join('')}${(d.failed || []).map((f) => `<li class="bad"><span>${esc(f.name)}</span><b>Couldn’t load</b><small>${esc(f.error)}</small></li>`).join('')}</ul>`;
  } else if (S.home?.error) { num = '—'; body = `<p class="detail">${esc(S.home.error)}</p>`; }
  return `<article class="stat ${cls}${loading ? ' loading' : ''}" aria-busy="${loading}">
    <div class="stat-top"><h3>${esc(title)}</h3><span class="pill src">${esc(src)}</span><button type="button" class="ib" data-a="stat-more" aria-label="${esc(src)} options" data-tip="Options" data-tip-left>${icon('more', 18)}</button></div>
    <div class="num">${num}</div>${body}</article>`;
}
actions['stat-more'] = (el) => openMenu(el, [{ label: 'Refresh now', value: 'r' }, { label: 'Connections in Settings & API', value: 's' }], (v) => { if (v === 'r') { S.home = null; loadHome(true); render(); } else go('#/settings'); });
actions.range = (el) => { S.ui.homeRange = el.dataset.v; saveUi(); loadHome(); render(); };
actions.homewho = (el) => { S.ui.homeWho = el.dataset.v; saveUi(); render(); };

function screenHome(r) {
  if (!S.home || S.home.range !== S.ui.homeRange) loadHome();
  const me = person(S.me);
  const other = S.me === 'chachi' ? 'emily' : 'chachi';
  const who = S.ui.homeWho === 'everyone' ? '' : S.ui.homeWho === 'me' ? S.me : S.ui.homeWho;
  const todays = sortTasks(S.tasks.filter((t) => t.status !== 'done' && t.due && t.due <= S.today && (!who || t.assignee === who)), { key: 'priority', dir: 1 });
  const open = S.tasks.filter((t) => t.status !== 'done');
  const w = S.home?.weather, q = S.home?.quote;
  const mine = sortTasks(open.filter((t) => t.due && dayDiff(t.due) <= 7 && (!who || t.assignee === who)), { key: 'due', dir: 1 });
  const CAP = 8;
  const groups = [['overdue', 'Overdue', 'c-mauve'], ['today', 'Today', 'c-coral'], ['week', 'Next 7 days', 'c-tan']]
    .map(([key, name, cls]) => ({ key, name, cls, tasks: mine.filter((t) => dueGroup(t) === key) })).filter((g) => g.tasks.length || g.key === 'today');
  const dueF = { overdue: 'overdue', today: 'today', week: 'week' };
  const listHtml = groups.map((g) => `${groupHead(g)}${g.tasks.slice(0, CAP).map((t) => rowHtml(t, { home: true, who: !who })).join('')}
      ${g.tasks.length > CAP ? `<p class="more"><button type="button" class="linkbtn" data-a="apply-filters" data-f='${esc(JSON.stringify({ who: who || '', due: dueF[g.key] }))}'>See all ${g.tasks.length} in Everything</button></p>` : ''}
      ${g.key === 'today' ? addTaskRow(`data-due="${S.today}"${who ? ` data-who="${esc(who)}"` : ''}`) : ''}`).join('');
  const title = !who ? 'Everyone’s tasks' : who === S.me ? 'My tasks' : esc(firstName(who)) + '’s tasks';
  const main = `
    <header class="ph home"><div><h1>Hello, <em>${esc(me?.name)}</em></h1><p class="sub" id="clock">${esc(clockText())}</p></div>
      ${weatherWidget(w)}
      <div class="ph-actions">
        <button type="button" class="ib soft" data-a="bell" aria-label="Notifications" data-tip="Notifications">${icon('bell', 20)}${hasUnread() ? '<span class="dot" aria-label="New activity"></span>' : ''}</button>
        <span class="gap"></span>
        <button type="button" class="btn primary" data-a="new-task">${icon('plus', 18)} New task</button>
      </div></header>
    <section aria-labelledby="h-month">
      <div class="sec-head"><h2 class="sec" id="h-month">${RANGE_TITLE[S.ui.homeRange]}</h2>
        <div class="seg" role="group" aria-label="Time range">${[['7', '7 days'], ['30', '30 days'], ['mtd', 'Month to date']].map(([v, l]) => `<button type="button" data-a="range" data-v="${v}" aria-pressed="${S.ui.homeRange === v}">${l}</button>`).join('')}</div></div>
      <div class="stats">${statCard('stripe', '', 'Stripe', 'Revenue')}${statCard('flodesk', 'butter', 'Flodesk', 'New subscribers')}${statCard('instagram', 'mauve', 'Instagram', 'New followers')}</div>
    </section>
    <section aria-labelledby="h-today">
      <div class="sec-head"><h2 class="sec" id="h-today">${title}</h2>
        <div class="seg" role="group" aria-label="Whose tasks">${[['me', 'Me'], [other, firstName(other)], ['everyone', 'Everyone']].map(([v, l]) => `<button type="button" data-a="homewho" data-v="${v}" aria-pressed="${S.ui.homeWho === v}">${esc(l)}</button>`).join('')}</div></div>
      ${S.tasks.length ? `<div class="rows home${who ? '' : ' who'}">${listHtml}</div>${mine.length ? '' : '<p class="empty">Nothing due in the next week. Enjoy it.</p>'}` : '<p class="empty">No tasks yet. Add one with New task, or load sample data in Settings & API.</p>'}
    </section>`;
  const team = who ? comingUp(open.filter((t) => t.assignee !== who), 7, 1) : '';
  const pins = pinnedCards();
  const quote = q ? `<p class="quote-line">“${esc(q.text)}” ${esc(q.author)}${q.via ? ' <span>via <a href="https://zenquotes.io/" target="_blank" rel="noopener">ZenQuotes</a></span>' : ''}</p>` : '';
  const panel = detailsPanel() ?? panelShell(who ? 'Coming up' : 'Pinned views', team + (pins ? `<div class="pins">${pins}</div>` : who ? '' : '<p class="muted">Pin a saved view from Everything to see it here.</p>') + quote);
  return { main, panel, title: 'Home' };
}
// Small weather line in the Home header (Open-Meteo, New Braunfels).
function weatherWidget(w) {
  if (!w) return '<div class="wx" aria-busy="true"><span class="wx-i">' + icon('sun', 18) + '</span><span><b>…</b></span></div>';
  if (w.error) return `<div class="wx"><span class="wx-i">${icon('cloud', 18)}</span><span><b>Weather unavailable</b></span></div>`;
  const sky = (w.sky || '').toLowerCase();
  const ic = /snow/.test(sky) ? 'snow' : /rain|drizzle|shower|storm|thunder/.test(sky) ? 'rain' : /cloud|overcast|fog/.test(sky) ? 'cloud' : 'sun';
  return `<div class="wx" role="group" aria-label="Weather in ${esc(w.place)}: ${esc(w.sky)}, ${w.temp} degrees, high ${w.high}, low ${w.low}">
    <span class="wx-i">${icon(ic, 18)}</span><span><b>${w.temp}° ${esc(w.sky)}</b><small>H ${w.high}° L ${w.low}°</small></span></div>`;
}
function comingUp(tasks, days = 7, from = 0) {
  let html = '';
  for (let i = from; i < from + days; i++) {
    const d = addDays(S.today, i);
    const ts = sortTasks(tasks.filter((t) => t.due === d), { key: 'priority', dir: 1 });
    if (!ts.length) continue;
    html += `<div class="cu-day"><h3>${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : esc(fmtDate(d, { weekday: 'long', month: 'short', day: 'numeric' }))}</h3>${ts.map((t) =>
      `<button type="button" class="cu-item" data-a="open-task" data-id="${esc(t.id)}" title="${esc(pathOf(t))}">${avatar(t.assignee, 'sm')}<span class="cu-t">${esc(t.title)}</span></button>`).join('')}</div>`;
  }
  const overdue = from ? 0 : tasks.filter((t) => t.due && t.due < S.today).length;
  return (overdue ? `<p class="muted" style="margin:0 0 8px">${overdue} overdue. <button type="button" class="linkbtn" data-a="apply-filters" data-f='{"due":"overdue"}'>See them</button></p>` : '') +
    (html || `<p class="muted">Nothing ${from ? 'else ' : ''}due in the next week.</p>`);
}
function pinnedCards() {
  return S.views.filter((v) => v.pinned).map((v) =>
    `<a class="pin-row" href="#/everything" data-a="apply-view" data-id="${esc(v.id)}">${icon('pin', 16)}<span>${esc(v.name)}</span><small>${filterTasks({ ...DEFAULT_F, ...v.filters }, evTasks()).length}</small></a>`).join('');
}
actions['apply-filters'] = (el) => { S.ui.filters = { ...DEFAULT_F, ...JSON.parse(el.dataset.f || '{}') }; S.ui.activeView = null; saveUi(); go('#/everything'); };
actions['apply-view'] = (el) => {
  const v = S.views.find((x) => x.id === el.dataset.id);
  if (!v) return;
  const { sort, ...filters } = v.filters;
  S.ui.filters = { ...DEFAULT_F, ...filters };
  if (sort) S.ui.sort = sort;
  S.ui.activeView = v.id;
  saveUi();
  go('#/everything');
};

// ---------------------------------------------------------------- Everything
const DD = {
  who: [() => label('assignee'), [['', 'Anyone'], ['me', 'Me'], ['chachi', 'Chachi'], ['emily', 'Emily'], ['bot', 'Nook Bot'], ['none', 'Nobody']]],
  space: [() => label('space'), () => [['', 'All'], ...S.spaces.map((s) => [s.id, s.name])]],
  status: [() => label('status'), [['open', 'Not done'], ['todo', 'To do'], ['in_progress', 'In progress'], ['review', 'Review'], ['done', 'Done'], ['all', 'Any']]],
  due: [() => label('due'), [['', 'Any'], ['overdue', 'Overdue'], ['today', 'Today'], ['week', 'Next 7 days'], ['later', 'Later'], ['none', 'No date']]],
  priority: [() => label('priority'), [['', 'Any'], ['urgent_high', 'Urgent & high'], ['urgent', 'Urgent'], ['high', 'High'], ['none', 'None']]],
  group: ['Group', () => [...fieldDefs().filter((d) => d.key !== 'title' && d.key !== 'cover').map((d) => [d.key, d.label]), ['none', 'No groups']]],
};
const ddName = (k) => (typeof DD[k][0] === 'function' ? DD[k][0]() : DD[k][0]);
// Tasks Everything shows: all of them, minus the lists someone hid from Everything.
const evTasks = () => S.tasks.filter((t) => !list(t.list_id)?.hide_everything);
const ddOpts = (k) => (typeof DD[k][1] === 'function' ? DD[k][1]() : DD[k][1]);
const filterCount = (f) => Object.keys(DEFAULT_F).filter((k) => k !== 'group' && (f[k] || '') !== (DEFAULT_F[k] || '')).length + (f.rules?.length || 0);
function screenEverything() {
  const f = S.ui.filters;
  const mode = S.ui.evMode;
  const n = filterCount(f);
  const base = evTasks();
  const tasks = sortTasks(filterTasks(f, base), S.ui.sort);
  const hidden = S.lists.filter((l) => l.hide_everything);
  const sortDef = fieldDef(S.ui.sort.key);
  const addFor = (g) => (f.group === 'due' && g.key === 'today' ? addTaskRow(`data-due="${S.today}"`) : f.group === 'due' && g.key === 'week' ? addTaskRow(`data-due="${addDays(S.today, 1)}"`)
    : f.group === 'status' && g.key !== 'done' ? addTaskRow(`data-status="${esc(g.key)}"`) : f.group === 'assignee' && g.key ? addTaskRow(`data-who="${esc(g.key)}"`) : '');
  const open = base.filter((t) => t.status !== 'done');
  const active = S.views.find((v) => v.id === S.ui.activeView);
  const whoOn = (id) => f.who === id || (f.who === 'me' && id === S.me);
  let body;
  if (mode === 'gallery') body = tasks.length ? galleryHtml(tasks) : '';
  else if (mode === 'kanban') body = boardHtml(sortTasks(filterTasks({ ...f, status: f.status === 'open' ? 'all' : f.status }, base), S.ui.sort));
  else body = `<div class="rows">${rowHead()}${groupTasks(tasks, f.group).map((g) => `${g.name ? groupHead(g) : ''}${g.tasks.map((t) => rowHtml(t)).join('')}${addFor(g)}`).join('')}</div>`;
  if (!tasks.length && mode !== 'kanban') body = `<p class="empty">${S.tasks.length ? 'No tasks match these filters.' : 'No tasks yet. Add one with the plus button.'}</p>`;
  const main = `
    <header class="ph"><div><h1>Everything</h1><p class="sub">${open.length} open task${open.length === 1 ? '' : 's'} across ${S.spaces.length} space${S.spaces.length === 1 ? '' : 's'}${hidden.length ? ` · <button type="button" class="linkbtn subtle" data-a="hidden-lists" aria-haspopup="menu">${hidden.length} list${hidden.length === 1 ? '' : 's'} hidden</button>` : ''}</p></div>
      <div class="ph-actions">
        <span class="who-f" role="group" aria-label="Show one person’s tasks">${S.people.map((p) => `<button type="button" class="who-b" data-a="who-toggle" data-v="${esc(p.id)}" aria-pressed="${whoOn(p.id)}" aria-label="${esc(p.name)}’s tasks" data-tip="${esc(p.name)}">${avatar(p.id)}</button>`).join('')}</span>
        <span class="gap"></span><button type="button" class="btn primary" data-a="new-task">${icon('plus', 18)} New task</button>
      </div></header>
    <div class="tabs" role="tablist" aria-label="Saved views">
      ${S.views.map((v) => `<button type="button" class="tab" role="tab" aria-selected="${S.ui.activeView === v.id}" data-a="apply-view" data-id="${esc(v.id)}">${esc(v.name)}${v.pinned ? '<span class="pinned" title="Pinned to Home"></span>' : ''}</button>`).join('')}
      <div class="tab-tools">
        <button type="button" class="tool${n ? ' changed' : ''}" data-a="filters" aria-expanded="${S.ui.filterOpen}" aria-controls="filters">${icon('filter', 16)}Filter${n ? ` <b>${n}</b>` : ''}</button>
        <button type="button" class="tool" data-a="dd" data-f="group" aria-haspopup="menu">${icon('list', 16)}Group <b>${esc((ddOpts('group').find(([v]) => v === (f.group || 'due')) || ['', 'Due date'])[1])}</b></button>
        <button type="button" class="tool" data-a="sort-menu" aria-haspopup="menu">${icon('down', 16)}Sort <b>${esc(sortDef?.label || label('due'))}${S.ui.sort.dir < 0 ? ', reversed' : ''}</b></button>
        <button type="button" class="tool" data-a="fields">${icon('edit', 16)}Fields</button>
        ${viewIcons(mode, 'everything')}
        ${active ? `<button type="button" class="tool" data-a="pin-view" aria-pressed="${!!active.pinned}">${icon('pin', 16)}${active.pinned ? 'Unpin from Home' : 'Pin to Home'}</button><button type="button" class="ib" data-a="view-more" aria-label="Edit this view" data-tip="Edit view" data-tip-left>${icon('edit', 18)}</button>`
    : `<button type="button" class="tool${n ? ' save' : ''}" data-a="save-view">${icon(n ? 'check' : 'plus', 16)}Save view</button>`}
      </div>
    </div>
    <div class="filters" id="filters" ${S.ui.filterOpen ? '' : 'hidden'}>
      <label class="search-in">${icon('search', 16)}<input type="search" placeholder="Filter by name" aria-label="Filter by name" value="${esc(f.q)}" data-in="fq" data-k="fq"></label>
      ${Object.keys(DD).filter((k) => k !== 'group').map((k) => { const cur = ddOpts(k).find(([v]) => v === (f[k] || '')) || ddOpts(k)[0]; return `<button type="button" class="dd ${(f[k] || '') !== (DEFAULT_F[k] || '') ? 'changed' : ''}" data-a="dd" data-f="${k}" aria-haspopup="menu">${esc(ddName(k))} <b>${esc(cur[1])}</b>${icon('chev', 14)}</button>`; }).join('')}
      ${(f.rules || []).map((r, i) => `<span class="rule"><button type="button" class="dd changed" data-a="rule-edit" data-i="${i}">${esc(ruleText(r))}</button><button type="button" class="rule-x" data-a="rule-del" data-i="${i}" aria-label="Remove filter: ${esc(ruleText(r))}">${icon('x', 14, 2.4)}</button></span>`).join('')}
      <button type="button" class="dd" data-a="rule-edit" data-i="-1">${icon('plus', 14, 2.4)}Add filter</button>
      ${n ? '<button type="button" class="btn ghost" data-a="reset-filters">Reset</button>' : ''}
    </div>
    ${body}`;
  return { main, panel: detailsPanel() ?? '', title: 'Everything' };
}
actions['hidden-lists'] = (el) => openMenu(el, [{ header: 'Hidden from Everything. Pick one to show it again.' }, ...S.lists.filter((l) => l.hide_everything).map((l) => ({ label: l.name, value: l.id, hint: space(l.space_id)?.name }))], async (id) => {
  try { const { list: n } = await api('PATCH', 'lists/' + id, { hide_everything: false }); Object.assign(list(id), n); render(); toast('“' + n.name + '” shows in Everything again'); } catch (e) { fail(e); }
});
actions['sort-menu'] = (el) => {
  const s = S.ui.sort;
  openMenu(el, [...fieldDefs().map((d) => ({ label: d.label, value: d.key, checked: s.key === d.key })), { sep: true }, { label: 'Ascending', value: '@1', checked: s.dir > 0 }, { label: 'Descending', value: '@-1', checked: s.dir < 0 }], (v) => {
    S.ui.sort = v.startsWith('@') ? { ...s, dir: +v.slice(1) } : { key: v, dir: s.dir };
    saveUi(); render(); $('[data-a="sort-menu"]')?.focus();
  }, { search: 'Find a field' });
};
actions['rule-del'] = (el) => { const rules = [...(S.ui.filters.rules || [])]; rules.splice(+el.dataset.i, 1); S.ui.filters = { ...S.ui.filters, rules }; S.ui.activeView = null; saveUi(); render(); };
// Add or edit one filter rule: a field, how to compare, and a value.
actions['rule-edit'] = (el) => {
  const i = +el.dataset.i;
  const r = { ...(i >= 0 ? S.ui.filters.rules[i] : { f: 'platform', op: 'contains', v: '' }) };
  const defs = fieldDefs();
  const d0 = dialog('<form></form>');
  const form = $('form', d0);
  const draw = () => {
    const d = defs.find((x) => x.key === r.f) || defs[0];
    const ops = OPS[d.type] || OPS.text;
    if (!ops.some(([k]) => k === r.op)) r.op = ops[0][0];
    const val = noValue(r.op) ? '' : d.opts ? `<select name="v"><option value="">Pick one</option>${d.opts().map(([k, l]) => `<option value="${esc(k)}" ${r.v === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`
      : `<input name="v" type="${d.type === 'date' ? 'date' : d.type === 'number' ? 'number' : 'text'}" step="any" value="${esc(r.v)}" maxlength="80">`;
    form.innerHTML = `<h2>${i >= 0 ? 'Edit filter' : 'Add a filter'}</h2>
      <label class="field"><span>Field</span><select name="f">${defs.map((x) => `<option value="${esc(x.key)}" ${x.key === d.key ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
      <label class="field"><span>Show tasks where it</span><select name="op">${ops.map(([k, l]) => `<option value="${k}" ${k === r.op ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      ${val ? `<label class="field"><span>Value</span>${val}</label>` : ''}
      <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">${i >= 0 ? 'Save filter' : 'Add filter'}</button></div>`;
    $('[data-x]', form).onclick = closeDialog;
  };
  form.addEventListener('change', (e) => { if (e.target.name === 'f') { r.f = e.target.value; r.v = ''; draw(); form.f.focus(); } if (e.target.name === 'op') { r.op = e.target.value; draw(); form.op.focus(); } });
  form.onsubmit = (e) => {
    e.preventDefault();
    r.v = form.v ? form.v.value.trim() : '';
    if (!noValue(r.op) && r.v === '') return form.v.focus();
    const rules = [...(S.ui.filters.rules || [])];
    if (i >= 0) rules[i] = r; else rules.push(r);
    S.ui.filters = { ...S.ui.filters, rules };
    S.ui.activeView = null;
    S.ui.filterOpen = true;
    closeDialog(); saveUi(); render();
  };
  draw();
  form.f.focus();
};
actions.fields = () => fieldsManager();
actions['who-toggle'] = (el) => { const id = el.dataset.v; const on = S.ui.filters.who === id || (S.ui.filters.who === 'me' && id === S.me); S.ui.filters = { ...S.ui.filters, who: on ? '' : id }; S.ui.activeView = null; saveUi(); render(); $(`[data-a="who-toggle"][data-v="${id}"]`)?.focus(); };
actions.filters = () => { S.ui.filterOpen = !S.ui.filterOpen; saveUi(); render(); if (S.ui.filterOpen) $('[data-k="fq"]')?.focus(); };
actions['reset-filters'] = () => { S.ui.filters = { ...DEFAULT_F }; S.ui.activeView = null; saveUi(); render(); };
actions.dd = (el) => {
  const k = el.dataset.f;
  openMenu(el, ddOpts(k).map(([v, l]) => ({ label: l, value: v, checked: (S.ui.filters[k] || '') === v })), (v) => {
    S.ui.filters = { ...S.ui.filters, [k]: v };
    S.ui.activeView = null;
    saveUi();
    render();
    $(`[data-a="dd"][data-f="${k}"]`)?.focus();
  });
};
let fqTimer;
inputs.fq = (el) => { clearTimeout(fqTimer); fqTimer = setTimeout(() => { S.ui.filters = { ...S.ui.filters, q: el.value }; S.ui.activeView = null; saveUi(); render(); }, 200); };
const cleanFilters = (f) => {
  const o = Object.fromEntries(Object.entries(f).filter(([k, v]) => v && !(k === 'group' && v === 'due') && !(Array.isArray(v) && !v.length)));
  if (S.ui.sort.key !== 'due' || S.ui.sort.dir !== 1) o.sort = S.ui.sort;
  return o;
};
actions['save-view'] = async () => {
  const name = await ask('Save this view', 'Name', '', { placeholder: 'e.g. Launch week', note: 'Saves the filters you have now as a tab on Everything.' });
  if (!name) return;
  try { S.views = (await api('POST', 'views', { name, filters: cleanFilters(S.ui.filters) })).views; S.ui.activeView = S.views[S.views.length - 1].id; saveUi(); render(); toast('Saved “' + name + '”'); } catch (e) { fail(e); }
};
actions['pin-view'] = async () => {
  let v = S.views.find((x) => x.id === S.ui.activeView);
  try {
    if (!v) {
      const name = await ask('Pin to Home', 'Name this view', '', { okLabel: 'Save and pin' });
      if (!name) return;
      S.views = (await api('POST', 'views', { name, filters: cleanFilters(S.ui.filters), pinned: true })).views;
      S.ui.activeView = S.views[S.views.length - 1].id;
    } else S.views = (await api('POST', 'views', { id: v.id, pinned: !v.pinned })).views;
    saveUi(); render();
  } catch (e) { fail(e); }
};
actions['view-more'] = (el) => {
  const v = S.views.find((x) => x.id === S.ui.activeView);
  if (!v) return;
  openMenu(el, [{ label: 'Rename', value: 'rename' }, { label: 'Save current filters to this view', value: 'update' }, { label: 'Delete view', value: 'delete', danger: true }], async (a) => {
    try {
      if (a === 'rename') { const n = await ask('Rename view', 'Name', v.name); if (n) S.views = (await api('POST', 'views', { id: v.id, name: n })).views; }
      if (a === 'update') { S.views = (await api('POST', 'views', { id: v.id, filters: cleanFilters(S.ui.filters) })).views; toast('Updated “' + v.name + '”'); }
      if (a === 'delete' && await confirmBox('Delete “' + v.name + '”?', 'The tasks stay; only this saved tab goes away.')) { S.views = (await api('POST', 'views', { id: v.id, delete: true })).views; S.ui.activeView = null; S.widgets = S.widgets.filter((x) => x !== v.id); }
      saveUi(); render();
    } catch (e) { fail(e); }
  });
};

// ---------------------------------------------------------------- Space
function screenSpace(r) {
  const s = space(r.id);
  if (!s) return { main: '<p class="empty">That space doesn’t exist. <a href="#/home">Go home</a></p>', panel: null };
  if (s.kind === 'clients') return screenClients(s, r);
  const lists = S.lists.filter((l) => l.space_id === s.id);
  const tasks = S.tasks.filter((t) => t.space_id === s.id);
  const open = tasks.filter((t) => t.status !== 'done');
  const folders = S.folders.filter((f) => f.space_id === s.id);
  const card = (l) => {
    const ts = tasks.filter((t) => t.list_id === l.id), done = ts.filter((t) => t.status === 'done').length;
    const who = [...new Set(ts.filter((t) => t.status !== 'done').map((t) => t.assignee).filter(Boolean))];
    return `<a class="list-card c-${esc(s.color)}" href="#/list/${esc(l.id)}/list"><b>${esc(l.name)}</b>${l.note ? `<small>${esc(l.note)}</small>` : ''}
      <small>${ts.length - done} open · ${done} done</small><div class="progress"><i style="width:${ts.length ? done / ts.length * 100 : 0}%"></i></div>${who.length ? `<span class="avs">${who.map((p) => avatar(p, 'sm')).join('')}</span>` : ''}</a>`;
  };
  const docs = S.docs.filter((d) => d.space_id === s.id);
  const main = `
    <header class="ph"><div><h1>${esc(s.name)}</h1><p class="sub">${lists.length} list${lists.length === 1 ? '' : 's'} · ${open.length} open task${open.length === 1 ? '' : 's'}</p></div>
      <div class="ph-actions"><button type="button" class="btn" data-a="new-folder" data-space="${esc(s.id)}">${icon('folder', 16)} New folder</button><button type="button" class="btn" data-a="new-list" data-space="${esc(s.id)}">${icon('plus', 16)} New list</button><span class="gap"></span>${newTaskBtn()}</div></header>
    ${lists.some((l) => !l.folder) ? `<h2 class="folder-h">Lists</h2><div class="cards">${lists.filter((l) => !l.folder).map(card).join('')}</div>` : ''}
    ${folders.map((f) => `<div class="folder-row"><h2 class="folder-h">${icon('folder', 16)}${esc(f.name)}</h2>
      <button type="button" class="btn ghost small" data-a="new-list" data-space="${esc(s.id)}" data-folder="${esc(f.name)}">${icon('plus', 14)} Add list</button>
      <button type="button" class="ib" data-a="folder-more" data-id="${esc(f.id)}" aria-label="${esc(f.name)} options" data-tip="Folder options">${icon('more', 18)}</button></div>
      <div class="cards">${lists.filter((l) => l.folder === f.name).map(card).join('') || `<p class="muted" style="margin:0">No lists in this folder yet.</p>`}</div>`).join('')}
    ${!lists.length && !folders.length ? '<p class="empty">Nothing here yet. Add a folder or a list.</p>' : ''}
    <h2 class="folder-h">Docs</h2>
    <div class="chips" style="margin:0">${docs.map((d) => `<a class="chip" href="#/docs/${esc(d.id)}">${icon('doc', 16)}${esc(d.title)}</a>`).join('')}<button type="button" class="chip" data-a="new-doc" data-space="${esc(s.id)}" style="background:transparent;border:1px dashed var(--beige-line)">${icon('plus', 16)} New doc</button></div>`;
  const maxP = Math.max(1, ...S.people.map((p) => open.filter((t) => t.assignee === p.id).length));
  const panel = detailsPanel() ?? panelShell('Coming up', comingUp(open, 14) + `<div class="panel-section" style="margin-top:18px"><h2 class="sec" style="margin-bottom:12px">Who’s on what</h2>${S.people.map((p) => { const c = open.filter((t) => t.assignee === p.id).length; return `<div class="person-row c-${{ chachi: 'coral', emily: 'sage', bot: 'tan' }[p.id]}">${avatar(p.id, 'lg')}<span><span class="pr-name">${esc(p.name)}</span><small>${c} open here</small></span><span class="mini" style="width:${Math.max(6, c / maxP * 24)}px"></span></div>`; }).join('')}</div>`);
  return { main, panel, title: s.name };
}
function newListDialog(spaceId, folder) {
  const sp = space(spaceId);
  const folders = S.folders.filter((f) => f.space_id === spaceId);
  const d = dialog(`<form><h2>New list in ${esc(sp?.name || 'this space')}</h2><label class="field"><span>Name</span><input name="name" required maxlength="80" autofocus placeholder="e.g. Spring workshop"></label>
    <label class="field"><span>Folder</span><select name="folder"><option value="">No folder</option>${folders.map((f) => `<option ${f.name === folder ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></label>
    <label class="field"><span>Note <small>(optional)</small></span><input name="note" maxlength="160" placeholder="e.g. cart opens Mar 2, closes Mar 9"></label>
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Make list</button></div></form>`);
  $('[data-x]', d).onclick = closeDialog;
  $('form', d).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try { const { list: l } = await api('POST', 'lists', { space: spaceId, name: f.name.value, folder: f.folder.value, note: f.note.value }); S.lists.push(l); openSpace(spaceId); closeDialog(); go('#/list/' + l.id + '/list'); } catch (err) { fail(err); }
  };
}
actions['new-list'] = (el) => newListDialog(el.dataset.space, el.dataset.folder || '');
actions['new-folder'] = (el) => newFolder(el.dataset.space);

// ---------------------------------------------------------------- List (list, gallery, kanban)
function screenList(r) {
  const l = list(r.id);
  if (!l) return { main: '<p class="empty">That list doesn’t exist any more. <a href="#/home">Go home</a></p>', panel: null };
  if (S.ui.lastList !== l.id) { S.ui.lastList = l.id; saveUi(); }
  const view = ['list', 'gallery', 'kanban'].includes(r.view) ? r.view : 'list';
  const s = space(l.space_id);
  const all = S.tasks.filter((t) => t.list_id === l.id);
  const done = all.filter((t) => t.status === 'done').length;
  const sorted = sortTasks(all, S.ui.sort);
  const ordered = [...sorted.filter((t) => t.status !== 'done'), ...sorted.filter((t) => t.status === 'done')];
  const members = [...new Set(all.map((t) => t.assignee).filter(Boolean))];
  const ld = l.doc_id && doc(l.doc_id);
  const cs = s?.kind === 'clients' ? s : null;
  const stage = cs && (cs.board.stages.find((x) => x.id === l.stage) || cs.board.stages[0]);
  let body;
  if (view === 'gallery') body = galleryHtml(ordered);
  else if (view === 'kanban') body = boardHtml(sorted);
  else body = `<div class="rows">${rowHead()}${ordered.map((t) => rowHtml(t, { path: false })).join('')}
    <label class="addrow">${icon('plus', 18)}<span class="sr">Add a task to ${esc(l.name)}</span><input placeholder="Add task" data-key="addrow" data-k="addrow" maxlength="200"></label></div>`;
  const main = `
    <header class="ph"><div><h1>${esc(l.name)}</h1><p class="sub"><a href="#/space/${esc(s?.id)}" style="color:inherit;text-decoration:none">${esc(s?.name)}</a>${l.folder ? ' › ' + esc(l.folder) : ''}${l.note ? ' · ' + esc(l.note) : ''}</p></div>
      <div class="ph-actions">${cs ? `<button type="button" class="stage-btn ${stageCls(cs, stage.id)}" data-a="client-stage" aria-haspopup="menu" aria-label="Stage: ${esc(stage.name)}. Change stage">${esc(stage.name)}${icon('chev', 14)}</button>` : ''}${viewIcons(view, l.id)}${favBtn('list', l.id)}<button type="button" class="ib" data-a="list-more" aria-label="List options" data-tip="List options">${icon('more', 20)}</button><span class="gap"></span>${newTaskBtn()}</div></header>
    <div class="chips">${ld ? `<a class="chip" href="#/docs/${esc(ld.id)}">${icon('doc', 16)}${esc(ld.title)}</a>` : `<button type="button" class="chip" data-a="list-doc">${icon('link', 16)}Link a doc</button>`}
      <span class="chip">${all.length} task${all.length === 1 ? '' : 's'} · ${done} done</span>${l.hide_everything ? `<button type="button" class="chip" data-a="list-hide" data-tip="Show this list’s tasks in Everything again">Hidden from Everything</button>` : ''}${members.length ? `<span class="avs">${members.map((p) => avatar(p, 'lg')).join('')}</span>` : ''}</div>
    ${cs ? recordHtml(l, cs) + `<h2 class="sec ctasks-h">${esc(l.name)}’s tasks</h2>` : ''}
    ${body}`;
  const panel = detailsPanel() ?? panelShell('Task details', '<p class="muted">Pick a task to see its details here.</p>', { wide: false });
  return { main, panel, title: l.name };
}
keys.addrow = async (el, e) => {
  if (e.key !== 'Enter' || !el.value.trim()) return;
  e.preventDefault();
  const title = el.value.trim();
  el.value = '';
  try { const { task: t } = await api('POST', 'tasks', { title, list_id: S.route.id, assignee: S.me }); upsert(t); focusKey = 'addrow'; render(); } catch (err) { el.value = title; fail(err); }
};
actions['list-doc'] = (el) => pickDoc(el, list(S.route.id)?.doc_id, async (id) => { try { const { list: l } = await api('PATCH', 'lists/' + S.route.id, { doc_id: id }); Object.assign(list(l.id), l); render(); } catch (e) { fail(e); } });
actions['list-hide'] = async () => {
  const l = list(S.route.id);
  try { const { list: n } = await api('PATCH', 'lists/' + l.id, { hide_everything: !l.hide_everything }); Object.assign(l, n); render(); toast(n.hide_everything ? '“' + n.name + '” is hidden from Everything' : '“' + n.name + '” shows in Everything again'); } catch (e) { fail(e); }
};
function pickDoc(anchor, current, cb) {
  openMenu(anchor, [...(current ? [{ label: 'No linked doc', value: '' }, { sep: true }] : []), ...S.docs.map((d) => ({ label: d.title, value: d.id, hint: d.space_id ? space(d.space_id)?.name : 'Team wiki', checked: d.id === current }))], cb, { search: 'Find a doc' });
}
actions['list-more'] = (el) => {
  const l = list(S.route.id);
  openMenu(el, [{ label: 'Rename list', value: 'name' }, { label: l.note ? 'Edit note' : 'Add a note', value: 'note' }, { label: 'Move to a folder', value: 'folder' }, { label: l.doc_id ? 'Change linked doc' : 'Link a doc', value: 'doc' }, { label: 'Move to another space', value: 'move' }, { sep: true },
    { label: isFav('list', l.id) ? 'Remove from favorites' : 'Add to favorites', value: 'fav' },
    { label: l.hide_everything ? 'Show in Everything' : 'Hide from Everything', value: 'hide', hint: l.hide_everything ? '' : 'Its tasks stay here and on Home' }, { sep: true }, { label: 'Archive list', value: 'archive', danger: true }], async (a) => {
    const save = async (f) => { try { const { list: n } = await api('PATCH', 'lists/' + l.id, f); Object.assign(l, n); render(); } catch (e) { fail(e); } };
    if (a === 'name') { const v = await ask('Rename list', 'Name', l.name); if (v) save({ name: v }); }
    if (a === 'note') { const v = await ask('List note', 'Note', l.note, { placeholder: 'e.g. cart opens Dec 8, closes Dec 15' }); if (v !== null) save({ note: v }); }
    if (a === 'folder') openMenu($('[data-a="list-more"]'), [{ label: 'No folder', value: '', checked: !l.folder }, ...S.folders.filter((f) => f.space_id === l.space_id).map((f) => ({ label: f.name, value: f.name, checked: l.folder === f.name }))], (v) => save({ folder: v }));
    if (a === 'doc') actions['list-doc']($('[data-a="list-more"]'));
    if (a === 'fav') toggleFav('list', l.id);
    if (a === 'hide') actions['list-hide']();
    if (a === 'move') openMenu($('[data-a="list-more"]'), S.spaces.map((s) => ({ label: s.name, value: s.id, checked: s.id === l.space_id })), (sid) => save({ space_id: sid, folder: '' }).then(() => { S.tasks.forEach((t) => { if (t.list_id === l.id) t.space_id = sid; }); render(); }));
    if (a === 'archive' && await confirmBox('Archive “' + l.name + '”?', 'It disappears from the space and from Everything. Its tasks are kept, and the bot can still find it by id.', 'Archive')) {
      try { await api('PATCH', 'lists/' + l.id, { archived: true }); S.lists = S.lists.filter((x) => x.id !== l.id); S.tasks = S.tasks.filter((t) => t.list_id !== l.id); go('#/space/' + l.space_id); } catch (e) { fail(e); }
    }
  });
};

// ---------------------------------------------------------------- Client boards: a space whose lists are clients
const STAGE_COLORS = [['sage-tint', 'sage'], ['coral-tint', 'coral'], ['butter-tint', 'tan'], ['mauve-tint', 'mauve'], ['neutral', 'beige-line']];
const stageIdx = (sp, id) => Math.max(0, sp.board.stages.findIndex((x) => x.id === id));
const stageCls = (sp, id) => 'st-' + (stageIdx(sp, id) % STAGE_COLORS.length);
const stageOf = (l) => { const sp = space(l.space_id); return sp?.board?.stages.find((x) => x.id === l.stage) || sp?.board?.stages[0]; };
function clientCard(l, sp) {
  const rec = l.record || {};
  const ts = S.tasks.filter((t) => t.list_id === l.id && t.status !== 'done');
  const next = sortTasks(ts.filter((t) => t.due), { key: 'due', dir: 1 })[0];
  const fs = sp.board.fields.filter((f) => rec[f.id] && f.type !== 'note');
  const pills = fs.filter((f) => f.type === 'select').map((f) => `<span class="pill tag" title="${esc(f.name)}">${esc(rec[f.id])}</span>`).join('');
  const dates = fs.filter((f) => f.type === 'date').map((f) => esc(fmtDate(rec[f.id]))).join(' – ');
  const other = fs.filter((f) => !['select', 'date', 'checkbox'].includes(f.type)).slice(0, 2).map((f) => `<small>${esc(f.name)}: ${esc(rec[f.id])}</small>`).join('');
  return `<div class="kcard ccard" draggable="true" role="button" tabindex="0" data-a="open-client" data-id="${esc(l.id)}" aria-label="${esc(l.name)}">
    <button type="button" class="ib kmenu" data-a="client-move" data-id="${esc(l.id)}" aria-label="Move ${esc(l.name)} to another stage" data-tip="Move to stage" data-tip-left>${icon('more', 18)}</button>
    <div class="ktitle">${esc(l.name)}</div>
    ${pills ? `<div class="tags">${pills}</div>` : ''}${dates ? `<small class="cdates">${icon('cal', 14)}${dates}</small>` : ''}${other}
    <div class="cfoot"><span class="muted">${ts.length ? `${ts.length} open task${ts.length === 1 ? '' : 's'}` : 'No open tasks'}</span>${next ? `<span class="due${isOver(next) ? ' over' : ''}" title="Next: ${esc(next.title)}">${esc(dueLabel(next.due))}</span>` : ''}</div>
  </div>`;
}
function screenClients(s, r) {
  const tab = r.view === 'tasks' ? 'tasks' : 'board';
  const clients = S.lists.filter((l) => l.space_id === s.id);
  const stages = s.board.stages;
  const tasks = S.tasks.filter((t) => t.space_id === s.id);
  const open = tasks.filter((t) => t.status !== 'done');
  let body;
  if (tab === 'board') {
    body = `<div class="board-wrap"><div class="board" style="grid-template-columns:repeat(${stages.length}, minmax(250px, 1fr));min-width:${stages.length * 264}px">${stages.map((st, i) => {
      const col = clients.filter((l) => (l.stage || stages[0].id) === st.id || (i === 0 && !stages.some((x) => x.id === l.stage)));
      return `<section class="col ${stageCls(s, st.id)}" data-stage="${esc(st.id)}" aria-label="${esc(st.name)}">
        <div class="col-h">${esc(st.name)}<span class="count">${col.length}</span><button type="button" class="ib" data-a="new-client" data-space="${esc(s.id)}" data-stage="${esc(st.id)}" aria-label="Add a client to ${esc(st.name)}" data-tip="Add client" data-tip-left>${icon('plus', 16)}</button></div>
        ${col.map((l) => clientCard(l, s)).join('')}
        ${!col.length ? '<div class="dropzone">Drag a client here</div>' : ''}</section>`;
    }).join('')}</div></div>`;
  } else {
    const showDone = S.ui.clientDone;
    const order = [...clients].sort((a, b) => stageIdx(s, a.stage) - stageIdx(s, b.stage) || a.name.localeCompare(b.name));
    const groups = order.map((l, i) => ({ key: l.id, name: l.name, cls: GROUP_CLS[stageIdx(s, l.stage) % GROUP_CLS.length], l,
      tasks: sortTasks(tasks.filter((t) => t.list_id === l.id && (showDone || t.status !== 'done')), S.ui.sort) }));
    body = `<div class="ctools"><label class="switch"><input type="checkbox" data-ch="client-done" ${showDone ? 'checked' : ''}> Show done tasks</label></div>
      <div class="rows">${rowHead()}${groups.map((g) => `<div class="group-h"><span class="dotc ${g.cls}"></span><a href="#/list/${esc(g.key)}/list">${esc(g.name)}</a><span class="muted cstage">${esc(stageOf(g.l)?.name)}</span><span class="count">${g.tasks.length}</span></div>
        ${g.tasks.map((t) => rowHtml(t, { path: false })).join('')}${addTaskRow(`data-list="${esc(g.key)}"`)}`).join('')}</div>`;
  }
  if (!clients.length && tab === 'tasks') body = `<p class="empty">No clients yet. Add your first one with New client.</p>`;
  const main = `
    <header class="ph"><div><h1>${esc(s.name)}</h1><p class="sub">${clients.length} client${clients.length === 1 ? '' : 's'} · ${open.length} open task${open.length === 1 ? '' : 's'}</p></div>
      <div class="ph-actions">
        <div class="seg" role="group" aria-label="Show"><button type="button" data-a="go" data-href="#/space/${esc(s.id)}" aria-pressed="${tab === 'board'}">Board</button><button type="button" data-a="go" data-href="#/space/${esc(s.id)}/tasks" aria-pressed="${tab === 'tasks'}">All client tasks</button></div>
        <button type="button" class="btn" data-a="board-settings" data-space="${esc(s.id)}">${icon('edit', 16)} Stages &amp; fields</button>
        <span class="gap"></span><button type="button" class="btn primary" data-a="new-client" data-space="${esc(s.id)}">${icon('plus', 18)} New client</button></div></header>
    ${body}`;
  return { main, panel: detailsPanel() ?? '', title: s.name };
}
actions.go = (el) => go(el.dataset.href);
actions['open-client'] = (el, e) => { if (e.target.closest('.kmenu')) return; go('#/list/' + el.dataset.id + '/list'); };
changes['client-done'] = (el) => { S.ui.clientDone = el.checked; saveUi(); render(); };
async function saveClient(id, body) {
  const l = list(id);
  try { const { list: n } = await api('PATCH', 'lists/' + id, body); Object.assign(l, n); render(); } catch (e) { fail(e); render(); }
}
const pickStage = (anchor, l) => { const sp = space(l.space_id); openMenu(anchor, [{ header: 'Move to' }, ...sp.board.stages.map((st) => ({ label: st.name, value: st.id, checked: (l.stage || sp.board.stages[0].id) === st.id }))], (v) => saveClient(l.id, { stage: v })); };
actions['client-move'] = (el) => pickStage(el, list(el.dataset.id));
actions['client-stage'] = (el) => pickStage(el, list(S.route.id));
function newClientDialog(spaceId, stageId) {
  const sp = space(spaceId);
  const d = dialog(`<form><h2>New client in ${esc(sp.name)}</h2><label class="field"><span>Name</span><input name="name" required maxlength="80" autofocus placeholder="e.g. Bright Steps Therapy"></label>
    <label class="field"><span>Stage</span><select name="stage">${sp.board.stages.map((st) => `<option value="${esc(st.id)}" ${st.id === stageId ? 'selected' : ''}>${esc(st.name)}</option>`).join('')}</select></label>
    <p>You can fill in the package, dates and notes on the client’s page.</p>
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Add client</button></div></form>`);
  $('[data-x]', d).onclick = closeDialog;
  $('form', d).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try { const { list: l } = await api('POST', 'lists', { space: spaceId, name: f.name.value, stage: f.stage.value }); S.lists.push(l); openSpace(spaceId); closeDialog(); go('#/list/' + l.id + '/list'); } catch (err) { fail(err); }
  };
}
actions['new-client'] = (el) => newClientDialog(el.dataset.space, el.dataset.stage || '');
// A client's own fields, editable in place, at the top of its page.
function recordHtml(l, sp) {
  const rec = l.record || {};
  const fs = sp.board.fields;
  if (!fs.length) return `<section class="crec"><p class="muted" style="margin:0">No client fields yet. <button type="button" class="linkbtn" data-a="board-settings" data-space="${esc(sp.id)}">Add fields</button></p></section>`;
  return `<section class="crec" aria-label="Client details"><div class="crec-grid">${fs.map((f) => {
    const v = rec[f.id] ?? '', k = 'rec-' + f.id, lab = `<span class="fl" id="fl-${esc(k)}">${esc(f.name)}</span>`;
    if (f.type === 'note') return `<label class="crec-note"><span class="fl">${esc(f.name)}</span><textarea class="fin auto" rows="2" placeholder="Add ${esc(f.name.toLowerCase())}" data-ch="rec" data-id="${esc(f.id)}" data-k="${esc(k)}" maxlength="4000">${esc(v)}</textarea></label>`;
    if (f.type === 'select') return `<div>${lab}<button type="button" class="fbtn" data-a="rec-select" data-id="${esc(f.id)}" aria-labelledby="fl-${esc(k)}" aria-haspopup="menu"><span>${esc(v || 'Pick one')}</span>${icon('chev', 14)}</button></div>`;
    if (f.type === 'checkbox') return `<div>${lab}<button type="button" class="check sq" role="checkbox" aria-checked="${!!v}" data-a="rec-check" data-id="${esc(f.id)}" aria-labelledby="fl-${esc(k)}"></button></div>`;
    return `<label><span class="fl">${esc(f.name)}</span><input class="fin" type="${f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'}" step="any" value="${esc(v)}" placeholder="Add" data-ch="rec" data-id="${esc(f.id)}" data-k="${esc(k)}" maxlength="200"></label>`;
  }).join('')}</div></section>`;
}
const recSave = (fid, v) => saveClient(S.route.id, { record: { [fid]: v } });
changes.rec = (el) => { const l = list(S.route.id); if (((l.record || {})[el.dataset.id] ?? '') !== el.value.trim()) recSave(el.dataset.id, el.value.trim()); };
actions['rec-check'] = (el) => recSave(el.dataset.id, (list(S.route.id).record || {})[el.dataset.id] ? '' : '1');
actions['rec-select'] = (el) => {
  const l = list(S.route.id), sp = space(l.space_id), f = sp.board.fields.find((x) => x.id === el.dataset.id), v = (l.record || {})[f.id] || '';
  openMenu(el, [...f.options.map((o) => ({ label: o, value: o, checked: v === o })), { sep: true }, { label: 'New option…', value: '@new' }, ...(v ? [{ label: 'Clear', value: '' }] : [])], async (o) => {
    if (o === '@new') { o = await ask('New option for ' + f.name, 'Option', '', { placeholder: f.name === 'Package type' ? 'e.g. VIP day' : '', okLabel: 'Add' }); if (!o) return; if (!f.options.includes(o)) f.options.push(o); }
    recSave(f.id, o);
  });
};
// Stages and fields for one client board.
function boardSettings(sp) {
  const W = { stages: sp.board.stages.map((x) => ({ ...x })), fields: sp.board.fields.map((f) => ({ ...f, options: [...f.options] })) };
  const types = [...FIELD_TYPES, ['note', 'Long text']];
  const d = dialog('<form class="fm"></form>', { wide: true });
  const form = $('form', d);
  const draw = (focus) => {
    form.innerHTML = `<h2>${esc(sp.name)}: stages &amp; fields</h2><p>Stages are the columns on the board. Fields are what you track for each client.</p>
      <h3 class="fm-h">Stages</h3>
      ${W.stages.map((st, i) => `<div class="fm-row fm-stage"><input name="stage" data-i="${i}" value="${esc(st.name)}" maxlength="30" aria-label="Stage ${i + 1} name" placeholder="Stage name">
        <span class="fm-move"><button type="button" class="ib" data-up="${i}" ${i ? '' : 'disabled'} aria-label="Move ${esc(st.name)} left" data-tip="Move earlier">${icon('chev', 16, 2.4)}</button><button type="button" class="ib" data-down="${i}" ${i < W.stages.length - 1 ? '' : 'disabled'} aria-label="Move ${esc(st.name)} right" data-tip="Move later">${icon('chev', 16, 2.4)}</button></span>
        <button type="button" class="ib" data-sdel="${i}" ${W.stages.length > 1 ? '' : 'disabled'} aria-label="Remove stage ${esc(st.name)}" data-tip="Remove stage" data-tip-left>${icon('trash', 18)}</button></div>`).join('')}
      <button type="button" class="btn dashed" data-sadd>${icon('plus', 16)} Add a stage</button>
      <h3 class="fm-h">Client fields</h3>
      ${W.fields.map((f, i) => `<div class="fm-row"><input name="name" value="${esc(f.name)}" placeholder="Field name, e.g. Package type" aria-label="Field name" maxlength="40" data-i="${i}">
        <select name="type" aria-label="Type of ${esc(f.name || 'field')}" data-i="${i}">${types.map(([k, l]) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <button type="button" class="ib" data-del="${i}" aria-label="Remove ${esc(f.name || 'this field')}" data-tip="Remove field" data-tip-left>${icon('trash', 18)}</button>
        ${f.type === 'select' ? `<input name="options" class="fm-opts" value="${esc(f.options.join(', '))}" placeholder="Options, separated by commas" aria-label="Options for ${esc(f.name || 'this dropdown')}" data-i="${i}">` : ''}</div>`).join('') || '<p class="muted" style="margin:6px 0">No fields yet.</p>'}
      <button type="button" class="btn dashed" data-add>${icon('plus', 16)} Add a field</button>
      <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Save</button></div>`;
    $('[data-x]', form).onclick = closeDialog;
    if (focus) $(focus, form)?.focus();
  };
  form.addEventListener('input', (e) => {
    const t = e.target, i = +t.dataset.i;
    if (t.name === 'stage') W.stages[i].name = t.value;
    if (t.name === 'name') W.fields[i].name = t.value;
    if (t.name === 'options') W.fields[i].options = t.value.split(',').map((x) => x.trim()).filter(Boolean);
  });
  form.addEventListener('change', (e) => { if (e.target.name === 'type') { const i = +e.target.dataset.i; W.fields[i].type = e.target.value; draw(`select[data-i="${i}"]`); } });
  form.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const sw = (i, j) => { [W.stages[i], W.stages[j]] = [W.stages[j], W.stages[i]]; };
    if (b.dataset.sadd !== undefined) { W.stages.push({ id: '', name: '' }); draw(`input[name="stage"][data-i="${W.stages.length - 1}"]`); }
    if (b.dataset.up) { sw(+b.dataset.up, +b.dataset.up - 1); draw(`[data-up="${Math.max(1, b.dataset.up - 1)}"]`); }
    if (b.dataset.down) { sw(+b.dataset.down, +b.dataset.down + 1); draw(`[data-down="${Math.min(W.stages.length - 2, +b.dataset.down + 1)}"]`); }
    if (b.dataset.sdel) { W.stages.splice(+b.dataset.sdel, 1); draw('[data-sadd]'); }
    if (b.dataset.add !== undefined) { W.fields.push({ id: '', name: '', type: 'text', options: [] }); draw(`input[name="name"][data-i="${W.fields.length - 1}"]`); }
    if (b.dataset.del) { W.fields.splice(+b.dataset.del, 1); draw('[data-add]'); }
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const stages = W.stages.filter((x) => x.name.trim()), fields = W.fields.filter((f) => f.name.trim());
    const goneS = sp.board.stages.filter((x) => !stages.some((y) => y.id === x.id));
    const goneF = sp.board.fields.filter((x) => !fields.some((y) => y.id === x.id));
    const moved = S.lists.filter((l) => l.space_id === sp.id && goneS.some((x) => x.id === l.stage)).length;
    const warn = [moved ? `${moved} client${moved === 1 ? '' : 's'} in a removed stage move to “${stages[0]?.name}”.` : '', goneF.length ? 'Removing a field clears it on every client.' : ''].filter(Boolean).join(' ');
    if (warn && !await confirmBox('Save these changes?', warn, 'Save')) return boardSettings(sp);
    try {
      const { space: n } = await api('PATCH', 'spaces/' + sp.id, { board: { stages, fields } });
      Object.assign(space(sp.id), n);
      S.lists = (await api('GET', 'lists')).lists;
      closeDialog(); render(); toast('Saved');
    } catch (err) { fail(err); }
  };
  draw();
}
actions['board-settings'] = (el) => boardSettings(space(el.dataset.space || S.route.id));

// ---------------------------------------------------------------- Task details (side panel or full page)
function taskTop(t, mode, draft) {
  if (draft) return `<div class="td-top"><h2>New task</h2><button type="button" class="ib" data-a="td-close" aria-label="Cancel new task" data-tip="Cancel" data-tip-left>${icon('x', 20)}</button></div>`;
  return `<div class="td-top"><h2>Task details</h2>
    <button type="button" class="ib" data-a="${mode === 'full' ? 'td-side' : 'td-full'}" aria-label="${mode === 'full' ? 'Back to side panel' : 'Open as full page'}" data-tip="${mode === 'full' ? 'Back to side panel' : 'Open as full page'}" data-tip-left>${icon(mode === 'full' ? 'shrink' : 'expand', 19)}</button>
    <button type="button" class="ib" data-a="td-more" aria-label="More actions" data-tip="More actions" data-tip-left>${icon('more', 20)}</button>
    <button type="button" class="ib" data-a="td-close" aria-label="Close task" data-tip="Close" data-tip-left>${icon('x', 20)}</button>
    ${mode === 'side' ? `<button type="button" class="ib" data-a="panel-toggle" aria-expanded="true" aria-label="Collapse panel" data-tip="Collapse panel" data-tip-left>${icon('dblr', 20)}</button>` : ''}</div>`;
}
function taskFields(t) {
  const ld = t.doc_id && doc(t.doc_id);
  const cv = t.custom || {};
  const cf = (f) => {
    const v = cv[f.id] ?? '', k = 'cf-' + f.id, lab = `<span class="fl" id="fl-${esc(k)}">${esc(f.name)}</span>`;
    if (f.type === 'select') return lab + `<button type="button" class="fbtn" data-a="td-cf-select" data-id="${esc(f.id)}" aria-labelledby="fl-${esc(k)}" aria-haspopup="menu"><span>${esc(v || 'Pick one')}</span>${icon('chev', 14)}</button>`;
    if (f.type === 'checkbox') return lab + `<button type="button" class="check sq cf-check" role="checkbox" aria-checked="${!!v}" data-a="td-cf-check" data-id="${esc(f.id)}" aria-labelledby="fl-${esc(k)}"></button>`;
    return `<label for="${esc(k)}">${esc(f.name)}</label><input id="${esc(k)}" class="fin" type="${f.type === 'date' ? 'date' : f.type === 'number' ? 'number' : 'text'}" step="any" value="${esc(v)}" placeholder="Add" data-ch="td-cf" data-id="${esc(f.id)}" data-k="${esc(k)}" maxlength="200">`;
  };
  return `<div class="fields">
    <span class="fl" id="fl-who">${esc(label('assignee'))}</span><button type="button" class="fbtn" data-a="td-assignee" aria-labelledby="fl-who" aria-haspopup="menu">${avatar(t.assignee, 'sm')}<span>${esc(firstName(t.assignee) || 'Nobody')}</span>${icon('chev', 14)}</button>
    <label for="td-due">${esc(label('due'))}</label><input id="td-due" class="fin" type="date" value="${esc(t.due || '')}" data-ch="td-due" data-k="td-due">
    <span class="fl" id="fl-list">${esc(label('list'))}</span><button type="button" class="fbtn" data-a="td-list" aria-labelledby="fl-list" aria-haspopup="menu"><span>${esc(list(t.list_id)?.name || 'Pick a list')}</span>${icon('chev', 14)}</button>
    <label for="td-plat">${esc(label('platform'))}</label><input id="td-plat" class="fin" list="platforms" value="${esc(t.platform)}" placeholder="Add" data-ch="td-platform" data-k="td-plat" maxlength="40">
    <label for="td-hrs">${esc(label('est_hours'))}</label><input id="td-hrs" class="fin" type="number" min="0" step="0.25" value="${t.est_hours ?? ''}" placeholder="Add" data-ch="td-hours" data-k="td-hrs">
    <span class="fl">${esc(label('tags'))}</span><div class="tagbox">${t.tags.map((g) => `<span class="pill tag">${esc(g)}<button type="button" data-a="td-untag" data-tag="${esc(g)}" aria-label="Remove tag ${esc(g)}">×</button></span>`).join('')}<input placeholder="+ Add" aria-label="Add a tag" data-key="td-tag" data-k="td-tag" maxlength="30"></div>
    <span class="fl" id="fl-doc">${esc(label('doc'))}</span>${ld ? `<span style="display:flex;align-items:center;gap:4px"><a href="#/docs/${esc(ld.id)}" style="display:inline-flex;gap:6px;align-items:center;font-weight:700">${icon('doc', 16)}${esc(ld.title)}</a><button type="button" class="ib" data-a="td-doc" aria-label="Change linked doc" data-tip="Change linked doc" data-tip-left>${icon('edit', 15)}</button></span>` : `<button type="button" class="fbtn" data-a="td-doc" aria-labelledby="fl-doc"><span>Link a doc</span>${icon('chev', 14)}</button>`}
    <span class="fl" id="fl-cover">${esc(label('cover'))}</span><button type="button" class="fbtn" data-a="td-cover" aria-labelledby="fl-cover">${icon('image', 16)}<span>${esc(t.cover ? (COVER_NAMES[t.cover] || 'Your picture') : 'None')}</span>${icon('chev', 14)}</button>
    ${S.fields.map(cf).join('')}
  </div>
  <div class="td-fieldtools"><button type="button" class="btn dashed" data-a="td-custom-add">${icon('plus', 16)} Add custom field</button><button type="button" class="btn ghost small" data-a="fields">${icon('edit', 15)} Edit fields</button></div>
  <datalist id="platforms">${PLATFORMS.map((p) => `<option value="${p}">`).join('')}</datalist>`;
}
function taskDetails(t, mode, draft = false) {
  const pills = `<div class="td-pills"><button type="button" class="pill solid ${esc(t.status)}" data-a="td-status" aria-haspopup="menu" aria-label="${esc(label('status'))}: ${esc(STATUS_NAME[t.status])}">${esc(STATUS_NAME[t.status])}</button>
    <button type="button" class="pill ${t.priority ? esc(t.priority) : 'tag'}" data-a="td-prio" aria-haspopup="menu" aria-label="${esc(label('priority'))}: ${esc(PRIO_NAME[t.priority])}">${t.priority ? esc(PRIO_NAME[t.priority]) : '+ ' + esc(label('priority'))}</button></div>`;
  const head = `${pills}<textarea class="td-title auto" rows="1" placeholder="Task title" aria-label="Title" data-ch="td-title" data-key="td-title" data-k="td-title" maxlength="200">${esc(t.title)}</textarea>
    <textarea class="td-desc auto" rows="1" placeholder="Add a description" aria-label="Description" data-ch="td-desc" data-k="td-desc">${esc(t.description)}</textarea>`;
  if (draft) {
    return `<div class="td" data-id="">${head}${taskFields(t)}
      <p class="draft-note">Press Enter in the title, or Create task, to add it.</p>
      <div style="display:flex;gap:10px"><button type="button" class="btn primary" data-a="draft-create">Create task</button><button type="button" class="btn ghost" data-a="td-close">Cancel</button></div></div>`;
  }
  const subs = `<div class="td-h">Subtasks<small>${t.subtasks_done} of ${t.subtasks_total}</small></div>
    ${t.subtasks.map((s) => `<div class="sub${s.done ? ' done' : ''}"><button type="button" class="check" role="checkbox" aria-checked="${s.done}" data-a="sub-check" data-sid="${esc(s.id)}" aria-label="Done: ${esc(s.title)}"></button><input class="st" value="${esc(s.title)}" aria-label="Subtask" data-ch="sub-title" data-sid="${esc(s.id)}" data-k="sub-${esc(s.id)}" maxlength="200"><button type="button" class="ib del" data-a="sub-del" data-sid="${esc(s.id)}" aria-label="Delete subtask ${esc(s.title)}" data-tip="Delete" data-tip-left>${icon('x', 16)}</button></div>`).join('')}
    <label class="subadd">${icon('plus', 16)}<span class="sr">Add a subtask</span><input placeholder="Add a subtask" data-key="sub-add" data-k="sub-add" maxlength="200"></label>`;
  const acts = t.activity ? t.activity.map((a) => a.kind === 'comment'
    ? `<div class="act">${avatar(a.person, 'sm')}<div class="bubble ${esc(a.person)}"><b>${esc(firstName(a.person))}</b>${esc(a.text)}<time datetime="${esc(a.created_at)}">${esc(ago(a.created_at))}</time></div></div>`
    : `<div class="act">${avatar(a.person, 'sm')}<div class="ev"><b>${esc(firstName(a.person))}</b> ${esc(a.text)} · ${esc(ago(a.created_at))}</div></div>`).join('') : '<p class="muted">Loading activity…</p>';
  const activity = `<div class="td-h">Activity</div>${acts}
    <div class="comment-box"><textarea class="auto" rows="1" placeholder="Comment or @mention…" aria-label="Write a comment" data-key="comment" data-k="comment" maxlength="4000"></textarea><button type="button" class="ib" data-a="comment-send" aria-label="Send comment" data-tip="Send" data-tip-left>${icon('send', 18)}</button></div>`;
  if (mode === 'full') {
    return `<div class="td" data-id="${esc(t.id)}">${taskTop(t, 'full')}<div class="td-full" style="margin-top:12px"><div>${head}${subs}${activity}</div><div class="fieldbox">${taskFields(t)}</div></div></div>`;
  }
  return `<div class="td" data-id="${esc(t.id)}">${head}${taskFields(t)}${subs}${activity}</div>`;
}
// The details panel has its own top bar (title + buttons), so it bypasses panelShell's header.
const _panelShell = panelShell;
panelShell = function (title, body, opts = {}) { // eslint-disable-line no-func-assign
  if (title === 'Task details' && (S.draft || S.route.q.task) && panelOpen()) {
    const t = S.draft || S.full[S.route.q.task] || task(S.route.q.task);
    return `<aside class="panel wide" id="panel" aria-label="Task details">${taskTop(t, 'side', !!S.draft)}${body}</aside>`;
  }
  return _panelShell(title, body, opts);
};
function screenTaskFull(r) {
  const t = S.full[r.id] || task(r.id);
  if (!t) return { main: '<p class="empty">That task was deleted. <a href="#/everything">See everything</a></p>', panel: null };
  if (!S.full[r.id]) loadTask(r.id);
  return { main: taskDetails(t, 'full'), panel: null, title: t.title };
}

const tdId = (el) => el.closest('.td')?.dataset.id ?? (S.route.q.task || (S.route.name === 'task' ? S.route.id : '') || '');
function setField(el, fields, quiet = false) {
  if (S.draft && !tdId(el)) { Object.assign(S.draft, fields); return renderPanel(); }
  return patchTask(tdId(el), fields, { quiet });
}
const cur = (el) => (S.draft && !tdId(el) ? S.draft : S.full[tdId(el)] || task(tdId(el)));
actions['td-status'] = (el) => openMenu(el, STATUSES.map(([v, l]) => ({ label: l, value: v, checked: cur(el).status === v })), (v) => setField(el, { status: v }));
actions['td-prio'] = (el) => openMenu(el, PRIOS.map(([v, l]) => ({ label: l, value: v, checked: cur(el).priority === v })), (v) => setField(el, { priority: v }));
actions['td-assignee'] = (el) => openMenu(el, [...S.people.map((p) => ({ label: p.name, value: p.id, checked: cur(el).assignee === p.id, icon: avatar(p.id, 'sm') })), { label: 'Nobody', value: '', checked: !cur(el).assignee }], (v) => setField(el, { assignee: v }));
actions['td-list'] = (el) => openMenu(el, S.spaces.flatMap((s) => [{ header: s.name }, ...S.lists.filter((l) => l.space_id === s.id).map((l) => ({ label: l.name, value: l.id, hint: l.folder, checked: cur(el).list_id === l.id }))]), (v) => setField(el, { list_id: v }), { search: 'Find a list' });
actions['td-doc'] = (el) => pickDoc(el, cur(el).doc_id, (v) => setField(el, { doc_id: v || null }));
actions['td-cover'] = (el) => {
  const t = cur(el);
  openMenu(el, [...Object.keys(COVERS).map((k) => ({ label: COVER_NAMES[k], value: k, checked: t.cover === k })), { sep: true }, ...(t.id ? [{ label: 'Upload a picture…', value: '@upload' }] : []), { label: 'No cover', value: '', checked: !t.cover }], (v) => {
    if (v !== '@upload') return setField(el, { cover: v });
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/jpeg,image/png,image/webp,image/gif';
    inp.onchange = async () => {
      const fd = new FormData();
      fd.append('file', inp.files[0]);
      try { const { task: n } = await api('POST', 'tasks/' + t.id + '/cover', fd); upsert(n); render(); toast('Cover updated'); } catch (e) { fail(e); }
    };
    inp.click();
  });
};
actions['td-untag'] = (el) => setField(el, { tags: cur(el).tags.filter((x) => x !== el.dataset.tag) });
keys['td-tag'] = (el, e) => {
  if ((e.key === 'Enter' || e.key === ',') && el.value.trim()) {
    e.preventDefault();
    const tag = el.value.trim();
    focusKey = 'td-tag';
    if (!cur(el).tags.some((x) => x.toLowerCase() === tag.toLowerCase())) setField(el, { tags: [...cur(el).tags, tag] }); else el.value = '';
  }
};
actions['td-custom-add'] = () => fieldsManager({ add: true });
const setCustom = (el, v, quiet) => cur(el) && setField(el, { custom: { ...(cur(el).custom || {}), [el.dataset.id]: v } }, quiet);
changes['td-cf'] = (el) => setCustom(el, el.value.trim(), true);
actions['td-cf-check'] = (el) => { focusKey = null; setCustom(el, (cur(el).custom || {})[el.dataset.id] ? '' : '1'); };
actions['td-cf-select'] = (el) => {
  const f = S.fields.find((x) => x.id === el.dataset.id);
  const v = (cur(el).custom || {})[f.id] || '';
  openMenu(el, [...f.options.map((o) => ({ label: o, value: o, checked: v === o })), ...(v ? [{ sep: true }, { label: 'Clear', value: '' }] : [])], (o) => setCustom(el, o));
};
changes['td-title'] = (el) => { if (!cur(el)) return; if (S.draft && !tdId(el)) { S.draft.title = el.value; return; } if (el.value.trim() && el.value.trim() !== cur(el).title) setField(el, { title: el.value.trim() }); else el.value = cur(el).title; };
changes['td-desc'] = (el) => { if (!cur(el)) return; if (S.draft && !tdId(el)) { S.draft.description = el.value; return; } if (el.value !== cur(el).description) setField(el, { description: el.value }, true); };
changes['td-due'] = (el) => cur(el) && setField(el, { due: el.value || null });
changes['td-platform'] = (el) => cur(el) && setField(el, { platform: el.value.trim() }, true);
changes['td-hours'] = (el) => cur(el) && setField(el, { est_hours: el.value === '' ? null : Number(el.value) }, true);
keys['td-title'] = (el, e) => { if (e.key === 'Enter') { e.preventDefault(); if (S.draft && !tdId(el)) { S.draft.title = el.value; createDraft(); } else el.blur(); } };
actions['draft-create'] = () => { const d = $('[data-k="td-desc"]'); if (d) S.draft.description = d.value; createDraft(); };
actions['td-close'] = () => { const wasFull = S.route.name === 'task'; const t = task(S.route.id); S.draft = null; if (wasFull && t) return go('#/list/' + t.list_id + '/list'); go(withTask(null)); };
actions['td-full'] = (el) => { S.back = location.hash; go('#/task/' + tdId(el)); };
actions['td-side'] = (el) => { const t = task(tdId(el)); go(S.back && S.back.includes(t.id) ? S.back : '#/list/' + t.list_id + '/list?task=' + t.id); };
actions['td-more'] = (el) => {
  const t = cur(el);
  openMenu(el, [{ label: 'Copy link to this task', value: 'copy' }, { label: 'Open its list', value: 'list' }, { sep: true }, { label: 'Delete task', value: 'delete', danger: true }], async (a) => {
    if (a === 'copy') { await navigator.clipboard?.writeText(location.origin + BASE + '#/list/' + t.list_id + '/list?task=' + t.id); toast('Link copied'); }
    if (a === 'list') go('#/list/' + t.list_id + '/list?task=' + t.id);
    if (a === 'delete' && await confirmBox('Delete “' + t.title + '”?', 'Its subtasks and comments go too. This can’t be undone.')) {
      try { await api('DELETE', 'tasks/' + t.id); S.tasks = S.tasks.filter((x) => x.id !== t.id); delete S.full[t.id]; toast('Task deleted'); if (S.route.name === 'task') go('#/list/' + t.list_id + '/list'); else go(withTask(null)); } catch (e) { fail(e); }
    }
  });
};
async function subCall(method, path, body, keyAfter) {
  try { const { task: t } = await api(method, path, body); upsert(t); if (keyAfter) focusKey = keyAfter; S.route.name === 'task' ? render() : (renderPanel(), refreshRows()); } catch (e) { fail(e); }
}
// Update the subtask counts in rows and cards without redrawing the panel.
function refreshRows() { const k = document.activeElement?.dataset?.k; const sy = scrollY; const p = $('#panel'); render(); scrollTo(0, sy); if (k) $(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); void p; }
actions['sub-check'] = (el) => { const t = cur(el); const s = t.subtasks.find((x) => x.id === el.dataset.sid); subCall('PATCH', 'subtasks/' + s.id, { done: !s.done }); };
actions['sub-del'] = (el) => subCall('PATCH', 'subtasks/' + el.dataset.sid, { delete: true });
changes['sub-title'] = (el) => { if (el.value.trim()) subCall('PATCH', 'subtasks/' + el.dataset.sid, { title: el.value.trim() }); };
keys['sub-add'] = (el, e) => { if (e.key === 'Enter' && el.value.trim()) { e.preventDefault(); const v = el.value.trim(); el.value = ''; subCall('POST', 'tasks/' + tdId(el) + '/subtasks', { title: v }, 'sub-add'); } };
async function sendComment(box) {
  const v = box.value.trim();
  if (!v) return;
  box.value = '';
  await subCall('POST', 'tasks/' + tdId(box) + '/comments', { text: v }, 'comment');
}
keys.comment = (el, e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendComment(el); } };
actions['comment-send'] = (el) => sendComment($('[data-k="comment"]', el.closest('.td')));

// ---------------------------------------------------------------- Docs
let docSave = null;
const uid = () => Math.random().toString(36).slice(2, 12);
// Docs has three levels: #/docs (folders), #/docs/f/<space id or wiki> (one folder's docs), #/docs/<id> (one doc).
const docRouteId = () => (S.route.name === 'docs' && S.route.id && S.route.id !== 'f' ? S.route.id : null);
function curDoc() { return S.docFull[docRouteId()]; }
const DOC_WIKI = { id: 'wiki', name: 'Team wiki', color: 'maroon', icon: 'book' };
const docFolders = () => [DOC_WIKI, ...S.spaces];
const docFolderOf = (d) => (d.space_id && space(d.space_id) ? d.space_id : 'wiki');
const docFolder = (key) => docFolders().find((f) => f.id === key);
const docsIn = (key) => S.docs.filter((d) => docFolderOf(d) === key).sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));
function docRows(docs, showFolder) {
  return `<div class="docrows">${docs.map((d) => `<a class="docrow" href="#/docs/${esc(d.id)}">${icon('doc', 20)}<span class="dt"><b>${esc(d.title)}</b><small>${showFolder ? esc(docFolder(docFolderOf(d))?.name) + ' · ' : ''}edited ${esc(ago(d.updated_at))}${d.updated_by ? ' by ' + esc(firstName(d.updated_by)) : ''}</small></span>${icon('chev', 16)}</a>`).join('')}</div>`;
}
function docSearchResults() {
  const q = S.docFilter.trim().toLowerCase();
  if (!q) return '<p class="muted">Type to find a doc in any folder.</p>';
  const hits = S.docs.filter((d) => d.title.toLowerCase().includes(q));
  return hits.length ? docRows(hits, true) : '<p class="empty">No docs match.</p>';
}
function blockHtml(b) {
  const del = `<button type="button" class="ib bdel" data-a="blk-del" data-bid="${esc(b.id)}" aria-label="Delete this block" data-tip="Delete block" data-tip-left>${icon('trash', 16)}</button>`;
  if (b.type === 'divider') return `<div class="blk divider" data-bid="${esc(b.id)}" data-type="divider"><hr>${del}</div>`;
  if (b.type === 'task') {
    const t = task(b.task_id);
    return `<div class="blk task" data-bid="${esc(b.id)}" data-type="task">${t ? `<a class="taskchip ${colorOf(t.space_id)}" href="#/docs/${esc(S.route.id || curDoc()?.id)}?task=${esc(t.id)}">${esc(t.title)} ${statusPill(t.status)}</a>` : `<span class="taskchip">${esc(b.text || 'A task that was deleted')}</span>`}${del}</div>`;
  }
  const ph = { heading: 'Heading', bullet: 'List item', todo: 'To-do', callout: 'Callout', text: 'Type / for blocks' }[b.type];
  const label = { heading: 'Heading', bullet: 'Bulleted item', todo: 'To-do', callout: 'Callout', text: 'Text' }[b.type];
  return `<div class="blk ${b.type}${b.type === 'todo' && b.done ? ' done' : ''}" data-bid="${esc(b.id)}" data-type="${b.type}">
    ${b.type === 'todo' ? `<button type="button" class="check sq" role="checkbox" aria-checked="${!!b.done}" data-a="blk-check" data-bid="${esc(b.id)}" aria-label="Done"></button>` : ''}
    <div contenteditable="true" spellcheck="true" role="textbox" aria-label="${label}" data-ph="${ph}">${esc(b.text)}</div>${b.type !== 'text' ? del : ''}</div>`;
}
function renderEditor(focusId, offset) {
  const D = curDoc();
  const ed = $('#editor');
  if (!D || !ed) return;
  ed.innerHTML = D.blocks.map(blockHtml).join('') + '<button type="button" class="btn ghost addblock" data-a="blk-add">' + icon('plus', 16) + ' Add a block</button>';
  if (focusId) { const el = $(`.blk[data-bid="${CSS.escape(focusId)}"] [contenteditable]`, ed); if (el) setCaret(el, offset ?? el.textContent.length); }
}
function caretOffset(el) {
  const s = getSelection();
  if (!s.rangeCount || !el.contains(s.anchorNode)) return 0;
  const r = s.getRangeAt(0).cloneRange();
  r.selectNodeContents(el);
  r.setEnd(s.getRangeAt(0).startContainer, s.getRangeAt(0).startOffset);
  return r.toString().length;
}
function setCaret(el, off) {
  el.focus({ preventScroll: false });
  const s = getSelection(), r = document.createRange();
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let n = 0, node, placed = false;
  while ((node = w.nextNode())) { if (n + node.length >= off) { r.setStart(node, Math.max(0, off - n)); placed = true; break; } n += node.length; }
  if (!placed) { r.selectNodeContents(el); r.collapse(false); } else r.collapse(true);
  s.removeAllRanges();
  s.addRange(r);
}
function syncFromDom() {
  const D = curDoc();
  if (!D) return;
  $$('#editor .blk').forEach((el) => {
    const b = D.blocks.find((x) => x.id === el.dataset.bid);
    const ce = $('[contenteditable]', el);
    if (b && ce) b.text = ce.textContent.replace(/​/g, '');
  });
  const ti = $('[data-doc-title]');
  if (ti) D.title = ti.value.trim() || 'Untitled';
}
function scheduleSave() {
  const st = $('#docsave');
  if (st) st.textContent = 'Saving…';
  clearTimeout(docSave);
  const id = curDoc()?.id;
  docSave = setTimeout(() => saveDoc(id), 700);
}
async function saveDoc(id) {
  clearTimeout(docSave);
  docSave = null;
  const D = S.docFull[id];
  if (!D) return;
  if (docRouteId() === id) syncFromDom();
  try {
    const { doc: n } = await api('PATCH', 'docs/' + id, { title: D.title, blocks: D.blocks });
    Object.assign(D, { edits: n.edits, linked_tasks: n.linked_tasks, updated_at: n.updated_at, updated_by: n.updated_by });
    const d = doc(id);
    if (d) Object.assign(d, { title: n.title, updated_at: n.updated_at, updated_by: n.updated_by });
    if (S.route.name === 'docs') {
      const st = $('#docsave'); if (st) st.textContent = 'Saved';
      if (!S.route.q.task) renderPanel();
    }
  } catch (e) { const st = $('#docsave'); if (st) st.textContent = 'Not saved'; fail(e); }
}
function flushDocSave() { if (docSave) { const D = curDoc(); if (D) saveDoc(D.id); } }
addEventListener('hashchange', flushDocSave, true);
addEventListener('beforeunload', (e) => { if (docSave) { flushDocSave(); e.preventDefault(); } });
async function loadDoc(id) {
  try { const { doc: d } = await api('GET', 'docs/' + id); S.docFull[id] = d; if (S.route.name === 'docs') render(); } catch (e) { fail(e); }
}
function screenDocs(r, panelOnly) {
  const search = `<button type="button" class="ib soft" data-a="doc-search" aria-label="Find a doc" data-tip="Find a doc" aria-pressed="${!!S.docSearch}">${icon('search', 20)}</button>`;
  // 1. Folders
  if (!r.id) {
    const main = `
      <header class="ph"><div><h1>Docs</h1><p class="sub">Wikis, SOPs and plans, in a folder for each space</p></div>
        <div class="ph-actions">${search}<span class="gap"></span><button type="button" class="btn primary big" data-a="new-doc" data-space="">${icon('plus', 18)} New doc</button></div></header>
      ${S.docSearch ? `<label class="search-in docsearch">${icon('search', 16)}<input type="search" placeholder="Find a doc" aria-label="Find a doc" value="${esc(S.docFilter)}" data-in="docq" data-k="docq"></label><div id="docresults">${docSearchResults()}</div>`
        : `<div class="docfolders">${docFolders().map((f) => { const n = docsIn(f.id).length; return `<a class="docfolder c-${esc(f.color)}" href="#/docs/f/${esc(f.id)}"><span class="fi">${icon(f.id === 'wiki' ? 'book' : 'folder', 26, 2)}</span><b>${esc(f.name)}</b><small>${n} doc${n === 1 ? '' : 's'}</small></a>`; }).join('')}</div>`}`;
    return { main, panel: null, title: 'Docs' };
  }
  // 2. One folder's docs
  if (r.id === 'f') {
    const f = docFolder(r.view);
    if (!f) return { main: '<p class="empty">That folder doesn’t exist. <a href="#/docs">See all folders</a></p>', panel: null };
    const ds = docsIn(f.id);
    const main = `
      <header class="ph"><div><p class="crumbs"><a href="#/docs">Docs</a> ›</p><h1>${esc(f.name)}</h1><p class="sub">${ds.length} doc${ds.length === 1 ? '' : 's'}</p></div>
        <div class="ph-actions"><button type="button" class="btn primary big" data-a="new-doc" data-space="${f.id === 'wiki' ? '' : esc(f.id)}">${icon('plus', 18)} New doc</button></div></header>
      ${ds.length ? docRows(ds, false) : '<p class="empty">No docs in this folder yet. Make one with New doc.</p>'}`;
    return { main, panel: null, title: f.name };
  }
  // 3. One doc, on its own
  const id = r.id;
  const D = S.docFull[id];
  if (!D && !panelOnly) loadDoc(id);
  const fkey = D ? (D.space_id && space(D.space_id) ? D.space_id : 'wiki') : (doc(id) ? docFolderOf(doc(id)) : 'wiki');
  const meta = D ? `<div class="doc-meta"><span class="crumbs"><a href="#/docs">Docs</a> › <a href="#/docs/f/${esc(fkey)}">${esc(docFolder(fkey)?.name)}</a></span> · last edited by ${esc(firstName(D.updated_by) || 'someone')}, ${esc(ago(D.updated_at))} <span id="docsave" class="muted" aria-live="polite"></span><span style="margin-left:auto"></span>${favBtn('doc', D.id)}<button type="button" class="ib" data-a="doc-more" aria-label="Doc options" data-tip="Doc options">${icon('more', 18)}</button></div>` : '';
  const main = !doc(id) && !D ? '<p class="empty">That doc was deleted. <a href="#/docs">See all docs</a></p>'
    : !D ? '<p class="muted doc">Opening the doc…</p>'
    : `<article class="doc solo">${meta}
      <textarea class="doc-title auto" rows="1" data-doc-title aria-label="Doc title" maxlength="160">${esc(D.title)}</textarea>
      <div class="editor" id="editor" aria-label="Doc content">${D.blocks.map(blockHtml).join('')}<button type="button" class="btn ghost addblock" data-a="blk-add">${icon('plus', 16)} Add a block</button></div></article>`;
  let panel = detailsPanel();
  if (!panel) {
    const heads = D ? D.blocks.filter((b) => b.type === 'heading' && b.text.trim()) : [];
    const linked = D?.linked_tasks || [];
    panel = panelShell('In this doc', D ? `
      <nav class="toc panel-section" aria-label="Headings">${heads.length ? heads.map((b) => `<a href="#" data-a="toc" data-bid="${esc(b.id)}">${esc(b.text)}</a>`).join('') : '<p class="muted">Add a heading (type /) and it shows up here.</p>'}</nav>
      <div class="panel-section"><h2 class="sec" style="margin-bottom:14px">Linked tasks</h2>${linked.length ? linked.map((t) => { const lt = task(t.id) || t; return `<div class="ltask ${colorOf(lt.space_id)}" role="button" tabindex="0" data-a="open-task" data-id="${esc(lt.id)}"><div class="tt"><b>${esc(lt.title)}</b><small>${esc(STATUS_NAME[lt.status])}${lt.due ? ' · ' + esc(dueLabel(lt.due)) : ''}</small></div>${lt.priority ? prioPill(lt.priority) : ''}${avatar(lt.assignee, 'sm')}<button type="button" class="check" role="checkbox" aria-checked="${lt.status === 'done'}" data-a="check" data-id="${esc(lt.id)}" aria-label="Mark done: ${esc(lt.title)}"></button></div>`; }).join('') : '<p class="muted">Type / and pick “Link a task”, or link this doc from a task.</p>'}</div>
      <div class="panel-section"><h2 class="sec" style="margin-bottom:12px">Recent edits</h2>${(D.edits || []).slice(0, 6).map((a) => `<div class="edit-row">${avatar(a.person, 'sm')}<div><b>${esc(firstName(a.person))}</b> ${esc(a.text)}<small>${esc(ago(a.created_at))}</small></div></div>`).join('') || '<p class="muted">No edits yet.</p>'}</div>` : '<p class="muted">Opening the doc…</p>');
  }
  return { main, panel, title: D ? D.title : 'Docs' };
}
afterRender.docs = () => {
  const ed = $('#editor');
  const ti = $('[data-doc-title]');
  if (ti) {
    ti.addEventListener('input', () => { autosize(); scheduleSave(); });
    ti.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const f = $('#editor [contenteditable]'); f ? setCaret(f, 0) : actions['blk-add'](); } });
    if (S.focusDocTitle) { S.focusDocTitle = false; ti.focus(); ti.select(); }
  }
  if (!ed) return;
  ed.addEventListener('input', onEditorInput);
  ed.addEventListener('keydown', onEditorKey);
  ed.addEventListener('paste', onEditorPaste);
};
inputs.docq = (el) => { S.docFilter = el.value; const box = $('#docresults'); if (box) box.innerHTML = docSearchResults(); };
actions['doc-search'] = () => { S.docSearch = !S.docSearch; if (!S.docSearch) S.docFilter = ''; focusKey = S.docSearch ? 'docq' : null; render(); };
actions['new-doc'] = async (el) => {
  const sp = el.dataset.space ?? (curDoc()?.space_id || '');
  try {
    const { doc: d } = await api('POST', 'docs', { title: 'Untitled', space: sp || '', blocks: [{ type: 'text', text: '' }] });
    S.docs.push({ ...d, blocks: undefined });
    S.docFull[d.id] = d;
    S.focusDocTitle = true;
    go('#/docs/' + d.id);
  } catch (e) { fail(e); }
};
actions['doc-more'] = (el) => {
  const D = curDoc();
  openMenu(el, [{ header: 'Move to' }, { label: 'Team wiki', value: 'wiki', checked: !D.space_id }, ...S.spaces.map((s) => ({ label: s.name, value: s.id, checked: D.space_id === s.id })), { sep: true }, { label: 'Delete doc', value: '@delete', danger: true }], async (v) => {
    try {
      if (v === '@delete') {
        if (!await confirmBox('Delete “' + D.title + '”?', 'Tasks and lists linked to it stay, just without the link. This can’t be undone.')) return;
        await api('DELETE', 'docs/' + D.id);
        S.docs = S.docs.filter((d) => d.id !== D.id); delete S.docFull[D.id];
        S.tasks.forEach((t) => { if (t.doc_id === D.id) t.doc_id = null; });
        return go('#/docs/f/' + (D.space_id && space(D.space_id) ? D.space_id : 'wiki'));
      }
      const { doc: n } = await api('PATCH', 'docs/' + D.id, { space_id: v === 'wiki' ? '' : v });
      D.space_id = n.space_id; doc(D.id).space_id = n.space_id; render();
    } catch (e) { fail(e); }
  });
};
actions.toc = (el) => { const b = $(`.blk[data-bid="${CSS.escape(el.dataset.bid)}"]`); if (b) { b.scrollIntoView({ behavior: 'smooth', block: 'center' }); const c = $('[contenteditable]', b); if (c) setCaret(c, c.textContent.length); } };
actions['blk-check'] = (el) => { syncFromDom(); const b = curDoc().blocks.find((x) => x.id === el.dataset.bid); b.done = !b.done; renderEditor(); scheduleSave(); $(`[data-a="blk-check"][data-bid="${CSS.escape(b.id)}"]`)?.focus(); };
actions['blk-del'] = (el) => { syncFromDom(); const D = curDoc(); const i = D.blocks.findIndex((x) => x.id === el.dataset.bid); D.blocks.splice(i, 1); if (!D.blocks.length) D.blocks.push({ id: uid(), type: 'text', text: '' }); renderEditor(D.blocks[Math.max(0, i - 1)].id); scheduleSave(); };
actions['blk-add'] = () => { syncFromDom(); const D = curDoc(); const last = D.blocks[D.blocks.length - 1]; if (last && last.type === 'text' && !last.text) return renderEditor(last.id, 0); const b = { id: uid(), type: 'text', text: '' }; D.blocks.push(b); renderEditor(b.id, 0); scheduleSave(); };

const SLASH = [['heading', 'Heading', 'H'], ['todo', 'To-do', '✓'], ['bullet', 'Bulleted list', '•'], ['callout', 'Callout', '!'], ['divider', 'Divider', '—'], ['task', 'Link a task', '↗']];
const SLASH_BG = { heading: 'var(--coral-tint)', todo: 'var(--sage-tint)', bullet: 'var(--butter-tint)', callout: 'var(--mauve-tint)', divider: 'var(--neutral)', task: 'var(--sage-tint)' };
let slashFor = null;
function openSlash(blkEl, q) {
  const items = [{ header: 'Blocks' }, ...SLASH.filter(([, l]) => !q || l.toLowerCase().includes(q.toLowerCase())).map(([v, l, i]) => ({ label: l, value: v, icon: `<span class="ico" style="background:${SLASH_BG[v]}">${i}</span>` }))];
  if (items.length === 1) { closeMenu(); slashFor = null; return; }
  slashFor = blkEl.dataset.bid;
  const ms = openMenu(blkEl, items, (v) => pickSlash(slashFor, v), { keepFocus: true, onClose: () => { slashFor = null; } });
  ms.setActive(0);
}
function pickSlash(bid, type) {
  slashFor = null;
  syncFromDom();
  const D = curDoc();
  const i = D.blocks.findIndex((x) => x.id === bid);
  const b = D.blocks[i];
  if (!b) return;
  b.text = b.text.replace(/^\/\S*\s?/, '');
  if (type === 'divider') {
    b.type = 'divider'; delete b.text;
    const nb = { id: uid(), type: 'text', text: '' };
    D.blocks.splice(i + 1, 0, nb);
    renderEditor(nb.id, 0);
  } else if (type === 'task') {
    renderEditor(bid, 0);
    const anchor = $(`.blk[data-bid="${CSS.escape(bid)}"]`);
    openMenu(anchor, sortTasks(S.tasks, { key: 'due', dir: 1 }).map((t) => ({ label: t.title, value: t.id, hint: pathOf(t) + (t.status === 'done' ? ' · done' : '') })), (tid) => {
      const t = task(tid);
      Object.assign(b, { type: 'task', task_id: tid, text: t.title });
      const nb = { id: uid(), type: 'text', text: '' };
      D.blocks.splice(D.blocks.indexOf(b) + 1, 0, nb);
      renderEditor(nb.id, 0);
      scheduleSave();
    }, { search: 'Find a task' });
    return;
  } else {
    b.type = type;
    if (type === 'todo') b.done = false; else delete b.done;
    renderEditor(bid, b.text.length);
  }
  scheduleSave();
}
function onEditorInput(e) {
  const blkEl = e.target.closest('.blk');
  if (!blkEl) return;
  syncFromDom();
  const D = curDoc();
  const b = D.blocks.find((x) => x.id === blkEl.dataset.bid);
  if (b && b.type === 'text') {
    const shortcuts = [[/^#{1,3} /, 'heading'], [/^[-*] /, 'bullet'], [/^\[ ?\] /, 'todo'], [/^> /, 'callout']];
    for (const [re, type] of shortcuts) {
      if (re.test(b.text)) { b.text = b.text.replace(re, ''); b.type = type; if (type === 'todo') b.done = false; renderEditor(b.id, 0); scheduleSave(); return; }
    }
    if (b.text === '---') { b.type = 'divider'; delete b.text; const nb = { id: uid(), type: 'text', text: '' }; D.blocks.splice(D.blocks.indexOf(b) + 1, 0, nb); renderEditor(nb.id, 0); scheduleSave(); return; }
    if (/^\/\S*$/.test(b.text)) openSlash(blkEl, b.text.slice(1));
    else if (slashFor) { closeMenu(); slashFor = null; }
  } else if (slashFor) { closeMenu(); slashFor = null; }
  scheduleSave();
}
function onEditorKey(e) {
  const ce = e.target.closest('[contenteditable]');
  if (!ce) return;
  const blkEl = ce.closest('.blk');
  const D = curDoc();
  const i = D.blocks.findIndex((x) => x.id === blkEl.dataset.bid);
  const b = D.blocks[i];
  if (slashFor === b.id && menuState) {
    if (e.key === 'ArrowDown') { e.preventDefault(); return menuState.setActive(menuState.active + 1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); return menuState.setActive(menuState.active - 1); }
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); return menuState.pickActive(); }
    if (e.key === 'Escape') { e.preventDefault(); slashFor = null; return closeMenu(); }
  }
  const editables = () => $$('#editor [contenteditable]');
  const sel = getSelection();
  const collapsed = sel.isCollapsed;
  if (e.key === 'Enter') {
    e.preventDefault();
    syncFromDom();
    const off = caretOffset(ce);
    const text = b.text;
    if ((b.type === 'bullet' || b.type === 'todo') && !text) { b.type = 'text'; delete b.done; renderEditor(b.id, 0); return scheduleSave(); }
    b.text = text.slice(0, off);
    const nb = { id: uid(), type: ['bullet', 'todo'].includes(b.type) ? b.type : 'text', text: text.slice(off) };
    if (nb.type === 'todo') nb.done = false;
    D.blocks.splice(i + 1, 0, nb);
    renderEditor(nb.id, 0);
    return scheduleSave();
  }
  if (e.key === 'Backspace' && collapsed && caretOffset(ce) === 0) {
    syncFromDom();
    if (b.type !== 'text') { e.preventDefault(); b.type = 'text'; delete b.done; renderEditor(b.id, 0); return scheduleSave(); }
    if (i > 0) {
      e.preventDefault();
      const p = D.blocks[i - 1];
      if (p.type === 'divider' || p.type === 'task') { D.blocks.splice(i - 1, 1); renderEditor(b.id, 0); }
      else { const off = p.text.length; p.text += b.text; D.blocks.splice(i, 1); renderEditor(p.id, off); }
      return scheduleSave();
    }
  }
  if (e.key === 'ArrowUp' && collapsed && caretOffset(ce) === 0) { const all = editables(); const k = all.indexOf(ce); if (k > 0) { e.preventDefault(); setCaret(all[k - 1], all[k - 1].textContent.length); } else { e.preventDefault(); $('[data-doc-title]')?.focus(); } }
  if (e.key === 'ArrowDown' && collapsed && caretOffset(ce) === ce.textContent.length) { const all = editables(); const k = all.indexOf(ce); if (k < all.length - 1) { e.preventDefault(); setCaret(all[k + 1], 0); } }
}
function onEditorPaste(e) {
  const ce = e.target.closest('[contenteditable]');
  if (!ce) return;
  e.preventDefault();
  const text = (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\r/g, '');
  const lines = text.split('\n');
  document.execCommand('insertText', false, lines[0]);
  if (lines.length > 1) {
    syncFromDom();
    const D = curDoc();
    const i = D.blocks.findIndex((x) => x.id === ce.closest('.blk').dataset.bid);
    const add = lines.slice(1).filter((l) => l.trim()).map((l) => {
      const m = l.match(/^\s*(#{1,3} |[-*•] |\[( |x)\] |> )?(.*)$/);
      const kind = !m[1] ? 'text' : m[1].startsWith('#') ? 'heading' : m[1].startsWith('[') ? 'todo' : m[1].startsWith('>') ? 'callout' : 'bullet';
      return { id: uid(), type: kind, text: m[3], ...(kind === 'todo' ? { done: m[2] === 'x' } : {}) };
    });
    D.blocks.splice(i + 1, 0, ...add);
    renderEditor(add.length ? add[add.length - 1].id : null);
  }
  scheduleSave();
}

// ---------------------------------------------------------------- Settings & API
// ---------------------------------------------------------------- Fields: rename any field, add and edit custom ones
function fieldsManager({ add = false } = {}) {
  const W = { fields: S.fields.map((f) => ({ ...f, options: [...f.options] })), names: { ...S.fieldNames } };
  if (add) W.fields.push({ id: '', name: '', type: 'text', options: [] });
  const d = dialog('<form class="fm"></form>', { wide: true });
  const form = $('form', d);
  const draw = (focus) => {
    form.innerHTML = `<h2>Fields</h2><p>Rename any field, or add your own. Custom fields show on every task, and you can filter, sort and group by them in Everything.</p>
      <h3 class="fm-h">Custom fields</h3>
      ${W.fields.map((f, i) => `<div class="fm-row" data-i="${i}">
        <input name="name" value="${esc(f.name)}" placeholder="Field name, e.g. Price" aria-label="Field name" maxlength="40" data-i="${i}">
        <select name="type" aria-label="Type of ${esc(f.name || 'field')}" data-i="${i}">${FIELD_TYPES.map(([k, l]) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <button type="button" class="ib" data-del="${i}" aria-label="Remove ${esc(f.name || 'this field')}" data-tip="Remove field" data-tip-left>${icon('trash', 18)}</button>
        ${f.type === 'select' ? `<input name="options" class="fm-opts" value="${esc(f.options.join(', '))}" placeholder="Options, separated by commas" aria-label="Options for ${esc(f.name || 'this dropdown')}" data-i="${i}">` : ''}
      </div>`).join('') || '<p class="muted" style="margin:6px 0">No custom fields yet.</p>'}
      <button type="button" class="btn dashed" data-add>${icon('plus', 16)} Add a field</button>
      <h3 class="fm-h">Built-in fields</h3>
      <div class="fm-names">${BUILTIN.map(([k, n]) => `<label><span>${esc(n)}</span><input name="rename" data-k="${k}" value="${esc(W.names[k] || '')}" placeholder="${esc(n)}" maxlength="40" aria-label="New name for ${esc(n)}"></label>`).join('')}</div>
      <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Save fields</button></div>`;
    $('[data-x]', form).onclick = closeDialog;
    if (focus) $(focus, form)?.focus();
  };
  form.addEventListener('input', (e) => {
    const t = e.target, i = +t.dataset.i;
    if (t.name === 'name') W.fields[i].name = t.value;
    if (t.name === 'options') W.fields[i].options = t.value.split(',').map((x) => x.trim()).filter(Boolean);
    if (t.name === 'rename') W.names[t.dataset.k] = t.value.trim();
  });
  form.addEventListener('change', (e) => { if (e.target.name === 'type') { const i = +e.target.dataset.i; W.fields[i].type = e.target.value; draw(`select[data-i="${i}"]`); } });
  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-add]')) { W.fields.push({ id: '', name: '', type: 'text', options: [] }); draw(`input[name="name"][data-i="${W.fields.length - 1}"]`); }
    const del = e.target.closest('[data-del]');
    if (del) { W.fields.splice(+del.dataset.del, 1); draw('[data-add]'); }
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fields = W.fields.filter((f) => f.name.trim());
    const gone = S.fields.filter((f) => !fields.some((x) => x.id === f.id));
    if (gone.length && !await confirmBox('Remove ' + gone.map((f) => '“' + f.name + '”').join(', ') + '?', 'Removing a field clears its values on every task.', 'Remove and save')) return;
    try {
      const r = await api('PUT', 'fields', { fields, names: W.names });
      S.fields = r.fields; S.fieldNames = r.field_names || {};
      const tasks = (await api('GET', 'boot')).tasks; S.tasks = tasks; S.full = {};
      closeDialog(); render(); toast('Fields saved');
    } catch (err) { if (!$('.overlay')) fieldsManager(); fail(err); }
  };
  draw(add ? `input[name="name"][data-i="${W.fields.length - 1}"]` : null);
}

async function loadSettings() {
  try {
    const [k, i] = await Promise.all([api('GET', 'key'), api('GET', 'integrations')]);
    S.settings = { key: k, integrations: i.integrations };
  } catch (e) { S.settings = { error: e.message }; }
  if (S.route.name === 'settings') render();
}
function screenSettings() {
  if (!S.settings) loadSettings();
  const st = S.settings || {};
  const mcp = location.origin + BASE + 'mcp';
  const k = st.key;
  const main = `
    <header class="ph"><div><h1>Settings &amp; API</h1><p class="sub">Who you are, Nook Bot’s connection, and the accounts behind Home’s numbers</p></div></header>
    <div class="settings">
      <section class="card"><h3>You</h3><p>You’re using Nook as <b>${esc(firstName(S.me))}</b>. Your comments and changes are signed with this name.</p>
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center"><div class="seg" role="group" aria-label="Who's using Nook">${S.people.filter((p) => !p.bot).map((p) => `<button type="button" data-a="set-me" data-p="${p.id}" aria-pressed="${S.me === p.id}">${esc(p.name)}</button>`).join('')}</div>
        <button type="button" class="btn ghost" data-a="logout">${icon('logout', 16)} Log out of the lab</button></div></section>

      <section class="card"><h3>Nook Bot</h3><p>Connect your AI (Nova or any Claude chat) so it can read and update tasks and docs here. Everything it changes shows up as Nook Bot.</p>
        <p style="margin-bottom:6px;color:var(--ink);font-weight:700">MCP server URL</p><code class="codebox">${esc(mcp)}</code>
        <p style="margin:14px 0 6px;color:var(--ink);font-weight:700">Key</p>
        ${S.newKey ? `<code class="codebox">${esc(S.newKey)}</code><p style="margin-top:8px"><b>Copy it now.</b> For safety it won’t be shown again.</p>` : `<p>${k?.hint ? `Made ${esc(ago(k.created))} (${esc(k.hint)}).` : 'No key yet.'}</p>`}
        <button type="button" class="btn ${k?.hint ? '' : 'primary'}" data-a="make-key">${icon('key', 16)} ${k?.hint ? 'Make a new key' : 'Make a key'}</button>
        <ol class="steps"><li>In Claude: Customize → Connectors → + Add → Add custom connector.</li><li>Name it “Nook”, paste the URL above, choose “No sign in”, and add a request header <code>x-api-key</code> with your key.</li><li>Turn it on in a chat from + → Connectors, and ask: “What’s on my plate in Nook today?”</li></ol>
        <p style="margin-top:12px">Other tools can use the HTTP API at <code>${esc(location.origin + BASE)}api/…</code> with the same key (see the README in the repo).</p></section>

      <section class="card"><h3>Fields</h3><p>Rename any task field (even Status or Due date), and add your own: text, number, date, dropdown or checkbox.${S.fields.length ? ` You have ${S.fields.length} custom field${S.fields.length === 1 ? '' : 's'}.` : ''}</p><button type="button" class="btn" data-a="fields">${icon('edit', 16)} Edit fields</button></section>

      <section><h2 class="sec" style="margin:8px 0 14px">Connections for Home</h2>
        <div class="cards">${(st.integrations || []).map((i) => `<form class="card" data-int="${esc(i.id)}"><h3>${esc(i.name)}</h3><p>${i.connected ? '<span class="ok">Connected.</span> Paste a new value to replace it.' : 'Not connected yet. Home shows a link here until it is.'}</p>
          ${i.fields.map((f) => `<label class="field"><span>${esc(f.label)}</span><input name="${esc(f.key)}" type="${f.plain ? 'text' : 'password'}" autocomplete="off" placeholder="${esc(f.set ? f.hint + (f.optional ? ' (type - to clear)' : '') : f.optional ? 'Leave empty if not needed' : '')}"></label>`).join('')}
          <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn primary">Save</button>${i.connected ? `<button type="button" class="btn ghost danger" data-a="int-off" data-id="${esc(i.id)}">Disconnect</button>` : ''}</div></form>`).join('') || (st.error ? `<p class="empty">${esc(st.error)}</p>` : '<p class="muted">Loading…</p>')}</div>
        <p class="muted" style="margin-top:12px">Keys are saved on the lab server only and never sent back to this page. Weather (Open-Meteo) and the daily quote (ZenQuotes) need no key.</p></section>

      ${S.tasks.length ? '' : `<section class="card"><h3>Try it with sample data</h3><p>Adds the tasks and docs from the design (Holiday bundle and friends) so you can click around. Delete them whenever you like.</p><button type="button" class="btn" data-a="sample">Load sample data</button></section>`}
    </div>`;
  return { main, panel: null, title: 'Settings & API' };
}
actions['set-me'] = (el) => setMe(el.dataset.p);
actions.logout = () => $('#logout').submit();
actions['make-key'] = async () => {
  if (S.settings?.key?.hint && !await confirmBox('Make a new key?', 'The old key stops working right away, so update it wherever Nook Bot is connected.', 'Make a new key')) return;
  try { const r = await api('POST', 'key'); S.newKey = r.key; S.settings.key = r; render(); } catch (e) { fail(e); }
};
actions['int-off'] = async (el) => {
  if (!await confirmBox('Disconnect?', 'Nook forgets this key. You can add it again any time.', 'Disconnect')) return;
  try { S.settings.integrations = (await api('POST', 'integrations', { id: el.dataset.id, disconnect: true })).integrations; S.home = null; render(); } catch (e) { fail(e); }
};
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('form[data-int]');
  if (!f) return;
  e.preventDefault();
  const body = { id: f.dataset.int };
  new FormData(f).forEach((v, k) => { if (String(v).trim()) body[k] = String(v).trim(); });
  try { S.settings.integrations = (await api('POST', 'integrations', body)).integrations; S.home = null; render(); toast('Saved. Home will show the new numbers.'); } catch (err) { fail(err); }
});
actions.sample = async () => {
  try { const r = await api('POST', 'sample'); applyBoot(await api('GET', 'boot')); toast(`Added ${r.tasks} tasks and ${r.docs} docs`); go('#/home'); } catch (e) { fail(e); }
};

// ---------------------------------------------------------------- Sidebar: spaces, folders, lists
actions['sb-toggle'] = (el) => {
  const s = el.dataset.id;
  S.ui.sbOpen[s] = el.getAttribute('aria-expanded') !== 'true';
  saveUi();
  focusKey = null;
  render();
  $(`[data-a="sb-toggle"][data-id="${CSS.escape(s)}"]`)?.focus();
};
const openSpace = (id) => { S.ui.sbOpen[id] = true; saveUi(); };

// New or edited space: name, color and icon.
function spaceDialog(sp) {
  const d = dialog(`<form><h2>${sp ? 'Edit space' : 'New space'}</h2>
    <label class="field"><span>Name</span><input name="name" required maxlength="40" value="${esc(sp?.name || '')}" placeholder="e.g. Family & Home" autofocus></label>
    ${sp ? '' : `<fieldset class="field pick"><legend>Type</legend><div class="kinds"><label class="kind"><input type="radio" name="kind" value="tasks" checked><span><b>Tasks</b><small>Folders and lists of tasks</small></span></label><label class="kind"><input type="radio" name="kind" value="clients"><span><b>Client board</b><small>Clients move through stages, each with fields and tasks</small></span></label></div></fieldset>`}
    <fieldset class="field pick"><legend>Color</legend><div class="swatches">${SPACE_COLORS.map(([c, l], i) => `<label class="swatch c-${c}"><input type="radio" name="color" value="${c}" ${(sp ? sp.color === c : i === 1) ? 'checked' : ''}><span aria-hidden="true"></span><span class="sr">${l}</span></label>`).join('')}</div></fieldset>
    <fieldset class="field pick"><legend>Icon</legend><div class="icons">${SPACE_ICONS.map((n, i) => `<label class="iconpick"><input type="radio" name="icon" value="${n}" ${(sp ? sp.icon === n : i === SPACE_ICONS.length - 1) ? 'checked' : ''}><span>${icon(n, 20, 2)}</span><span class="sr">${n}</span></label>`).join('')}</div></fieldset>
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">${sp ? 'Save' : 'Make space'}</button></div></form>`);
  $('[data-x]', d).onclick = closeDialog;
  $('form', d).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const body = { name: f.name.value, color: f.color.value, icon: f.icon.value, ...(f.kind ? { kind: f.kind.value } : {}) };
    try {
      if (sp) { const { space: n } = await api('PATCH', 'spaces/' + sp.id, body); Object.assign(space(sp.id), n); closeDialog(); render(); }
      else { const { space: n } = await api('POST', 'spaces', body); S.spaces.push(n); openSpace(n.id); closeDialog(); go('#/space/' + n.id); }
    } catch (err) { fail(err); }
  };
}
actions['new-space'] = () => spaceDialog(null);
async function newFolder(spaceId) {
  const name = await ask('New folder', 'Folder name', '', { placeholder: 'e.g. Launches', okLabel: 'Make folder' });
  if (!name) return;
  try { const { folder } = await api('POST', 'folders', { space: spaceId, name }); S.folders.push(folder); openSpace(spaceId); render(); toast('Folder “' + name + '” added'); } catch (e) { fail(e); }
}
actions['space-add'] = (el) => space(el.dataset.id)?.kind === 'clients' ? newClientDialog(el.dataset.id, '') : openMenu(el, [{ label: 'New folder', value: 'folder', icon: icon('folder', 18) }, { label: 'New list', value: 'list', icon: icon('list', 18) }], (v) => {
  if (v === 'folder') newFolder(el.dataset.id); else newListDialog(el.dataset.id, '');
});
actions['folder-add'] = (el) => { const f = S.folders.find((x) => x.id === el.dataset.id); if (f) newListDialog(f.space_id, f.name); };
actions['space-more'] = (el) => {
  const sp = space(el.dataset.id);
  const cl = sp.kind === 'clients';
  openMenu(el, [{ label: 'Edit name, icon and color', value: 'edit' }, cl ? { label: 'Stages & fields', value: 'board' } : { label: 'New folder', value: 'folder' },
    ...(cl ? [] : [{ label: 'Turn into a client board', value: 'kind', hint: 'Its lists become clients' }]), { sep: true }, { label: 'Delete space', value: 'delete', danger: true }], async (a) => {
    if (a === 'edit') spaceDialog(sp);
    if (a === 'board') boardSettings(sp);
    if (a === 'kind' && await confirmBox('Turn ' + sp.name + ' into a client board?', 'Each list becomes a client at the first stage (Lead), with its tasks. You can rename stages and fields after.', 'Turn into a client board')) {
      try { const { space: n } = await api('PATCH', 'spaces/' + sp.id, { kind: 'clients' }); Object.assign(sp, n); S.lists = (await api('GET', 'lists')).lists; go('#/space/' + sp.id); } catch (e) { fail(e); }
    }
    if (a === 'folder') newFolder(sp.id);
    if (a === 'delete') {
      if (S.lists.some((l) => l.space_id === sp.id)) return toast('Move or archive the lists in ' + sp.name + ' first.', true);
      if (!await confirmBox('Delete “' + sp.name + '”?', 'Its docs move to the Team wiki. Archived lists in it are deleted with their tasks.', 'Delete space')) return;
      try {
        await api('DELETE', 'spaces/' + sp.id);
        S.spaces = S.spaces.filter((x) => x.id !== sp.id); S.folders = S.folders.filter((f) => f.space_id !== sp.id);
        S.docs.forEach((d) => { if (d.space_id === sp.id) d.space_id = null; });
        toast('Deleted ' + sp.name); go('#/home');
      } catch (e) { fail(e); }
    }
  });
};
actions['folder-more'] = (el) => {
  const f = S.folders.find((x) => x.id === el.dataset.id);
  openMenu(el, [{ label: 'New list in this folder', value: 'list' }, { label: 'Rename folder', value: 'rename' }, { label: isFav('folder', f.id) ? 'Remove from favorites' : 'Add to favorites', value: 'fav' }, { sep: true }, { label: 'Delete folder', value: 'delete', danger: true }], async (a) => {
    try {
      if (a === 'list') newListDialog(f.space_id, f.name);
      if (a === 'fav') toggleFav('folder', f.id);
      if (a === 'rename') {
        const n = await ask('Rename folder', 'Folder name', f.name);
        if (!n || n === f.name) return;
        const { folder } = await api('PATCH', 'folders/' + f.id, { name: n });
        S.lists.forEach((l) => { if (l.space_id === f.space_id && l.folder === f.name) l.folder = folder.name; });
        Object.assign(f, folder); render();
      }
      if (a === 'delete' && await confirmBox('Delete the folder “' + f.name + '”?', 'Its lists stay in ' + (space(f.space_id)?.name || 'the space') + ', just outside a folder.', 'Delete folder')) {
        await api('DELETE', 'folders/' + f.id);
        S.lists.forEach((l) => { if (l.space_id === f.space_id && l.folder === f.name) l.folder = ''; });
        S.folders = S.folders.filter((x) => x.id !== f.id); render();
      }
    } catch (e) { fail(e); }
  });
};


actions.fav = (el) => toggleFav(el.dataset.type, el.dataset.id);

boot();
})();
