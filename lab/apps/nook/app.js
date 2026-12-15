// Nook app. Draws every screen from api.php into #app: sidebar | main | right panel.
// Routes (hash): #/home, #/everything, #/space/:id, #/folder/:id, #/project/:id, #/list/:id (each takes /list, /gallery
// or /kanban; without one it opens the default view), #/task/:id,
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
  grip: circle(9, 6, 1.2) + circle(15, 6, 1.2) + circle(9, 12, 1.2) + circle(15, 12, 1.2) + circle(9, 18, 1.2) + circle(15, 18, 1.2),
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
  spark: 'M12 3.5l2 5.5 5.5 2-5.5 2-2 5.5-2-5.5-5.5-2 5.5-2z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  key: circle(8, 15, 4) + 'M11 12l9-9M16.5 6.5l2.5 2.5',
  layers: 'M12 3 3 7.5l9 4.5 9-4.5zM3 12l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5',
  branch: 'M6 3v12' + circle(6, 18, 3) + circle(18, 6, 3) + 'M18 9a9 9 0 0 1-9 9',
  lock: 'M6.5 11h11a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V12a1 1 0 0 1 1-1zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  up: 'M12 19V5M6.5 10.5 12 5l5.5 5.5',
  clip: 'M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.7 17.2a1.7 1.7 0 0 1-2.4-2.4L15 7',
  mappin: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z' + circle(12, 10, 2.3),
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  gear: 'M4 7h9M19 7h1M4 17h1M11 17h9' + circle(16, 7, 2.6) + circle(8, 17, 2.6),
  timer: circle(12, 13.5, 7.5) + 'M12 9.5v4l2.5 2M9.5 3h5M12 3v3',
  ring: circle(12, 12, 8.5) + 'M12 3.5a8.5 8.5 0 0 1 8.5 8.5M12 8v4l2.5 1.5',
  clock: circle(12, 12, 8.5) + 'M12 7.5V12l3 2',
  note: 'M5 4h14a1 1 0 0 1 1 1v9l-6 6H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM20 14h-5a1 1 0 0 0-1 1v5M8 9h8M8 12.5h4',
  thermo: 'M10 13.5V5a2 2 0 1 1 4 0v8.5a4 4 0 1 1-4 0zM12 9v7',
  flake: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5',
  drop: 'M12 3.5s6 6.3 6 10.5a6 6 0 0 1-12 0c0-4.2 6-10.5 6-10.5z',
  storm: 'M7 14.5h1.5M15.5 14.5H17a3.6 3.6 0 0 0 .5-7.2 5 5 0 0 0-9.6 1A3.1 3.1 0 0 0 7 14.5M12.5 11l-2.5 4.5h4L11.5 20',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z' + circle(12, 12, 3),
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

// Each list has its own statuses ({id, name, color}), in order, with "done" (the closed one) always last.
// Lists that never changed theirs use these. Views that mix lists match statuses by name.
const STATUS_DEF = [{ id: 'todo', name: 'To do', color: 'neutral' }, { id: 'in_progress', name: 'In progress', color: 'coral' }, { id: 'review', name: 'Review', color: 'butter' }, { id: 'done', name: 'Done', color: 'sage' }];
const ST_COLORS = [['neutral', 'Cream'], ['coral', 'Coral'], ['butter', 'Butter'], ['tan', 'Tan'], ['sage', 'Sage'], ['mauve', 'Mauve'], ['maroon', 'Maroon']];
const BUILT_ST = new Set(STATUS_DEF.map((x) => x.id));
const statusesOf = (listId) => { const l = S.lists.find((x) => x.id === listId); return l?.statuses?.length ? l.statuses : STATUS_DEF; };
const stOf = (t) => statusesOf(t.list_id).find((x) => x.id === t.status) || STATUS_DEF.find((x) => x.id === t.status) || { id: t.status, name: t.status || 'To do', color: 'neutral' };
const statusName = (t) => stOf(t).name;
const stKey = (x) => (BUILT_ST.has(x.id) ? x.id : 'n:' + x.name.toLowerCase());
const statusKeyOf = (t) => stKey(stOf(t));
const stIdx = (t) => (t.status === 'done' ? 99 : Math.max(0, statusesOf(t.list_id).findIndex((x) => x.id === t.status)));
const firstStatus = (listId) => statusesOf(listId)[0].id;
// The statuses of several lists, merged: same id or same name is one column. Done comes last.
function statusUnion(listIds) {
  const m = new Map();
  const ids = [...new Set(listIds.filter(Boolean))];
  (ids.length ? ids : ['']).forEach((id) => statusesOf(id).forEach((x) => {
    const k = stKey(x);
    if (!m.has(k)) m.set(k, { key: k, names: [x.name], color: x.color });
    else if (!m.get(k).names.includes(x.name)) m.get(k).names.push(x.name);
  }));
  const all = [...m.values()].map((u) => ({ ...u, name: u.names.join(' / ') }));
  return [...all.filter((u) => u.key !== 'done'), ...all.filter((u) => u.key === 'done')];
}
// A status key from a mixed view, as one of this list's status ids (or null when the list has no such status).
const resolveStatus = (listId, key) => statusesOf(listId).find((x) => x.id === key || stKey(x) === key)?.id || null;
const stColorCls = (c) => (isHex(c) ? '' : 'sc-' + (c || 'neutral'));
const stDot = (c) => `<span class="sdot ${stColorCls(c)}"${isHex(c) ? ` style="--sc:${c}"` : ''} aria-hidden="true"></span>`;
const STATUSES = STATUS_DEF.map((x) => [x.id, x.name]);
const PRIOS = [['urgent', 'Urgent'], ['high', 'High'], ['', 'None']];
const PRIO_NAME = { urgent: 'Urgent', high: 'High', '': 'None' };
// Icons and colors a space can have (same lists as the server's NK_SPACE_ICONS and NK_SPACE_COLORS).
const SPACE_ICONS = ['megaphone', 'people', 'briefcase', 'globe', 'heart', 'star', 'book', 'cal', 'chart', 'gift', 'camera', 'mail', 'chat', 'home', 'spark', 'folder'];
const SPACE_COLORS = [['coral', 'Coral'], ['butter', 'Butter'], ['tan', 'Tan'], ['sage', 'Sage'], ['mauve', 'Mauve'], ['maroon', 'Maroon']];
// A space color is a brand name (coral, sage…) or a custom #rrggbb. cn() gives its class name (c-<name>); custom
// colors get a class made on the fly (see colorCss).
const isHex = (c) => /^#[0-9a-f]{6}$/i.test(c || '');
const cn = (c) => (isHex(c) ? 'x' + c.slice(1).toLowerCase() : (c || 'sage'));
// The color of a space's icons in the sidebar (maroon would vanish on the maroon sidebar, so it shows as its tint).
const sbColor = (c) => (isHex(c) ? c : `var(--${c === 'maroon' ? 'mauve-tint' : c || 'sage'})`);
function colorCss() {
  const hexes = [...new Set(S.spaces.map((x) => x.color).filter(isHex))];
  return hexes.map((h) => `.c-${cn(h)}{--c:${h};--ct:color-mix(in srgb, ${h} 18%, var(--white))}`).join('');
}
const SPACE_ICON = Object.fromEntries(SPACE_ICONS.map((n) => [n, n]));
const PLATFORMS = ['Website', 'Instagram', 'Email', 'Shop', 'Kajabi', 'TikTok', 'YouTube', 'Podcast', 'Facebook'];
const DEFAULT_F = { q: '', who: '', space: '', status: 'open', due: '', priority: '', group: 'due' };

// ---------------------------------------------------------------- state
const S = {
  me: 'chachi', today: '', people: [], spaces: [], lists: [], folders: [], tasks: [], docs: [], views: [], widgets: [], dash: [], linkIcons: [], seen: {},
  fields: [], fieldNames: {}, favorites: [], projects: [], templates: [], openSubs: new Set(),
  full: {}, docFull: {}, home: null, homeLoading: false, notes: null,
  ui: Object.assign({
    homeRange: '30', homeWho: 'me', filters: { ...DEFAULT_F }, sort: { key: 'due', dir: 1 }, activeView: null,
    filterOpen: false, panel: {}, evMode: 'list', lastList: '', sbOpen: {}, sc: {}, evCols: null, evSubs: false,
  }, JSON.parse(localStorage.getItem('nook-ui') || '{}')),
  draft: null, route: null, docFilter: '',
};
const saveUi = () => localStorage.setItem('nook-ui', JSON.stringify(S.ui));
if (S.ui.theme === 'dark') document.documentElement.dataset.theme = 'dark';

/* Sidebar width: drag the edge (or use the arrow keys on it) between SB_MIN and most of the window. */
const SB_MIN = 200, SB_DEFAULT = 256;
const sbMax = () => Math.max(SB_MIN, innerWidth - 420);
const sbClamp = (w) => Math.round(Math.min(sbMax(), Math.max(SB_MIN, w)));
const sbWidth = () => sbClamp(+S.ui.sbw || SB_DEFAULT);
function sbSet(w, save) {
  w = sbClamp(w);
  const sh = document.querySelector('.shell'), h = document.querySelector('.sb-resize');
  if (sh) sh.style.setProperty('--sbw', w + 'px');
  if (h) { h.setAttribute('aria-valuenow', w); h.setAttribute('aria-valuemax', sbMax()); }
  if (save) { S.ui.sbw = w; saveUi(); }
}
document.addEventListener('pointerdown', (e) => {
  const h = e.target.closest?.('.sb-resize');
  if (!h || e.button !== 0) return;
  e.preventDefault();
  const x0 = e.clientX, w0 = sbWidth();
  h.setPointerCapture(e.pointerId);
  document.body.classList.add('sb-resizing');
  const move = (ev) => sbSet(w0 + ev.clientX - x0);
  const up = (ev) => {
    h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
    document.body.classList.remove('sb-resizing');
    sbSet(w0 + ev.clientX - x0, true);
  };
  h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
});
document.addEventListener('dblclick', (e) => { if (e.target.closest?.('.sb-resize')) sbSet(SB_DEFAULT, true); });
document.addEventListener('keydown', (e) => {
  if (!e.target.classList?.contains('sb-resize')) return;
  const step = e.shiftKey ? 64 : 16, w = sbWidth();
  const to = { ArrowLeft: w - step, ArrowRight: w + step, Home: SB_MIN, End: sbMax() }[e.key];
  if (to === undefined) return;
  e.preventDefault(); sbSet(to, true);
});
addEventListener('resize', () => { if (document.querySelector('.shell')) sbSet(sbWidth()); });

function applyBoot(b) {
  Object.assign(S, { me: b.me, today: b.today, people: b.people, spaces: b.spaces, lists: b.lists, folders: b.folders || [], tasks: b.tasks, docs: b.docs, views: b.views, widgets: b.widgets, dash: b.dash || [], linkIcons: b.link_icons || [], seen: b.seen_at || {},
    fields: b.fields || [], fieldNames: b.field_names || {}, favorites: b.favorites || [], projects: b.projects || [], templates: b.field_templates || [], subs: b.subtasks || [] });
}

// ---------------------------------------------------------------- lookups and formatting
const person = (id) => S.people.find((p) => p.id === id);
const space = (id) => S.spaces.find((s) => s.id === id);
const list = (id) => S.lists.find((l) => l.id === id);
const task = (id) => S.tasks.find((t) => t.id === id) || (S.subs || []).find((t) => t.id === id);
const doc = (id) => S.docs.find((d) => d.id === id);
const project = (id) => S.projects.find((p) => p.id === id);
const folder = (id) => S.folders.find((f) => f.id === id);
const folderOfList = (l) => S.folders.find((f) => f.space_id === l.space_id && f.name === l.folder);
const colorOf = (spaceId) => 'c-' + cn(space(spaceId)?.color || (spaceId === 'wiki' || spaceId == null ? 'maroon' : 'sage'));
const firstName = (id) => person(id)?.name || '';

function avatar(id, cls = '') {
  if (!id) return `<span class="av none ${cls}" title="Nobody yet" aria-label="Unassigned">–</span>`;
  const p = person(id);
  if (p?.photo) return `<span class="av pic ${esc(id)} ${cls}" title="${esc(p.name)}" role="img" aria-label="${esc(p.name)}"><img src="${BASE + esc(p.photo)}" alt=""></span>`;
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
function statusPill(t, solid = false, attrs = '') {
  const x = typeof t === 'string' ? (STATUS_DEF.find((y) => y.id === t) || { id: t, name: t, color: 'neutral' }) : stOf(t);
  return `<span class="pill st ${solid ? 'solid ' : ''}${stColorCls(x.color)}"${isHex(x.color) ? ` style="--sc:${x.color}"` : ''} ${attrs}>${esc(x.name)}</span>`;
}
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
const FIELD_TYPES = [['text', 'Text'], ['paragraph', 'Paragraph'], ['number', 'Number'], ['money', 'Money'], ['url', 'URL'], ['email', 'Email'], ['select', 'Dropdown'],
  ['labels', 'Labels (pick several)'], ['person', 'Person'], ['date', 'Date'], ['file', 'File upload'], ['location', 'Location'], ['checkbox', 'Checkbox']];
const FIELD_TYPE_NAME = Object.fromEntries(FIELD_TYPES);
// The built-in fields a list can show or remove (the server's NK_LAYOUT_DEFAULT). Title and List always show.
const LAYOUT_KEYS = ['status', 'priority', 'assignee', 'due', 'platform', 'est_hours', 'tags', 'doc', 'cover'];
// How each custom field type filters and sorts.
const OP_TYPE = { paragraph: 'text', url: 'text', email: 'text', location: 'text', money: 'number', labels: 'tags', file: 'tags' };
const layoutOf = (l) => (l?.fields || LAYOUT_KEYS).filter((k) => LAYOUT_KEYS.includes(k) || S.fields.some((f) => 'cf:' + f.id === k));
const label = (k) => (k.startsWith('cf:') ? S.fields.find((f) => 'cf:' + f.id === k)?.name : S.fieldNames[k] || BUILTIN_NAME[k]) || k;
function fieldDefs() {
  const get = {
    title: (t) => t.title, status: (t) => t.status, priority: (t) => t.priority, assignee: (t) => t.assignee, due: (t) => t.due || '',
    list: (t) => t.list_id, space: (t) => t.space_id, folder: (t) => list(t.list_id)?.folder || '', platform: (t) => t.platform,
    est_hours: (t) => (t.est_hours ?? ''), tags: (t) => t.tags, doc: (t) => t.doc_id || '', cover: (t) => (t.cover ? (COVER_NAMES[t.cover] || 'Picture') : ''),
    created_at: (t) => (t.created_at || '').slice(0, 10), updated_at: (t) => (t.updated_at || '').slice(0, 10),
  };
  const opts = {
    status: () => statusUnion(S.lists.map((l) => l.id)).flatMap((u) => S.lists.flatMap((l) => statusesOf(l.id).filter((x) => stKey(x) === u.key).map((x) => [x.id, x.name]))).filter((p, i, a) => a.findIndex((q) => q[0] === p[0]) === i), priority: () => PRIOS.filter(([k]) => k), assignee: () => S.people.map((p) => [p.id, p.name]),
    list: () => S.lists.map((l) => [l.id, l.name]), space: () => S.spaces.map((x) => [x.id, x.name]), doc: () => S.docs.map((d) => [d.id, d.title]),
  };
  return [
    ...BUILTIN.map(([key, , type]) => ({ key, type, label: label(key), get: get[key], opts: opts[key] })),
    ...S.fields.map((f) => ({ key: 'cf:' + f.id, type: OP_TYPE[f.type] || f.type, ctype: f.type, label: f.name, custom: f,
      get: f.type === 'file' ? (t) => ((t.custom || {})[f.id] || []).map((x) => x.name) : (t) => (t.custom || {})[f.id] ?? (f.type === 'labels' ? [] : ''),
      opts: f.type === 'select' ? () => f.options.map((o) => [o, o]) : f.type === 'person' ? () => S.people.map((p) => [p.id, p.name]) : null })),
  ];
}
const fieldDef = (k) => fieldDefs().find((d) => d.key === k);
// A field's value as text, for chips, rows and group names.
function showVal(d, v) {
  if (v === '' || v == null || (Array.isArray(v) && !v.length)) return '';
  if (d.type === 'checkbox') return v ? 'Yes' : '';
  if (d.type === 'date') return fmtDate(v);
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? x.name : x)).join(', ');
  if (d.ctype === 'money' && v !== '') return '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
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
    case 'has': return (v || []).some((x) => String(x).toLowerCase() === w);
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
const PRIO_ORDER = { urgent: 0, high: 1, '': 2 };
function filterTasks(f, base = S.tasks) {
  const week = addDays(S.today, 7);
  return base.filter((t) => {
    if (f.status === 'open' && t.status === 'done') return false;
    if (f.status && f.status !== 'open' && f.status !== 'all' && t.status !== f.status && statusKeyOf(t) !== f.status) return false;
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
    status: (a, b) => stIdx(a) - stIdx(b),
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
    status: statusUnion(arr.map((t) => t.list_id)).map((u) => [u.key, u.name, 'c-' + ({ neutral: 'sage', butter: 'tan' }[u.color] || (isHex(u.color) ? 'sage' : u.color))]),
    space: S.spaces.map((s) => [s.id, s.name, 'c-' + cn(s.color)]),
    assignee: [...S.people.map((p) => [p.id, p.name, { chachi: 'c-coral', emily: 'c-sage', bot: 'c-tan' }[p.id]]), ['', 'Unassigned', 'c-sage']],
    priority: PRIOS.map(([k, n], i) => [k, k ? n : 'No priority', ['c-mauve', 'c-coral', 'c-sage'][i]]),
  }[by];
  if (!G) return genericGroups(arr, by);
  const keyOf = { due: dueGroup, status: statusKeyOf, space: (t) => t.space_id, assignee: (t) => t.assignee, priority: (t) => t.priority }[by];
  let groups = G.map(([key, name, cls]) => ({ key, name, cls, tasks: arr.filter((t) => keyOf(t) === key) })).filter((g) => g.tasks.length);
  if (by === 'due' && sc().sort.key === 'due' && sc().sort.dir < 0) groups = groups.reverse();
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
      const sid = r.name === 'space' ? r.id : r.name === 'list' ? list(r.id)?.space_id : r.name === 'task' ? task(r.id)?.space_id
        : r.name === 'folder' ? folder(r.id)?.space_id : r.name === 'project' ? project(r.id)?.space_id : null;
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
      <button type="button" class="sb-me" data-a="profile" aria-label="${esc(me?.name)}: profile photo and account" data-tip="Profile photo and account">
        <span class="sb-avatar ${esc(S.me)}${me?.photo ? ' pic' : ''}" aria-hidden="true">${me?.photo ? `<img src="${BASE + esc(me.photo)}" alt="">` : esc(me?.initial)}</span>
        <span class="sb-who"><b>${esc(me?.name)}</b><small>${esc(S.me === 'chachi' ? 'Admin' : 'Owner')}</small></span></button>
      <button type="button" class="sb-tool" data-a="theme" aria-pressed="${isDark()}" aria-label="Dark mode" data-tip="${isDark() ? 'Light mode' : 'Dark mode'}">${icon(isDark() ? 'sun' : 'moon', 18)}</button>
      <a class="sb-tool" href="#/settings" ${cur('settings')} aria-label="Settings &amp; API" data-tip="Settings &amp; API">${icon('gear', 18)}</a>
    </div>
  </nav>`;
}

// Favorite folders, lists and docs (each person has their own), above the spaces.
const isFav = (type, id) => S.favorites.some((f) => f.type === type && f.id === id);
function favTarget(f) {
  if (f.type === 'list') { const l = list(f.id); return l && { name: l.name, href: `#/list/${l.id}`, ic: 'list', cur: S.route.name === 'list' && S.route.id === l.id }; }
  if (f.type === 'project') { const p = project(f.id); return p && { name: p.name, href: `#/project/${p.id}`, ic: 'layers', cur: S.route.name === 'project' && S.route.id === p.id, project: p }; }
  if (f.type === 'doc') { const d = doc(f.id); return d && { name: d.title, href: `#/docs/${d.id}`, ic: 'doc', cur: docRouteId() === d.id }; }
  const fo = S.folders.find((x) => x.id === f.id);
  return fo && { name: fo.name, href: `#/folder/${fo.id}`, ic: 'folder', folder: fo, cur: S.route.name === 'folder' && S.route.id === fo.id };
}
function sbFavorites() {
  const items = S.favorites.map((f) => [f, favTarget(f)]).filter(([, x]) => x);
  if (!items.length) return '';
  const unfav = (f, name) => `<button type="button" class="sb-tool sb-unfav" data-a="fav" data-type="${f.type}" data-id="${esc(f.id)}" aria-label="Remove ${esc(name)} from favorites" data-tip="Remove from favorites">${icon('x', 15, 2.4)}</button>`;
  return `<div class="sb-label"><span>Favorites</span></div>
    ${items.map(([f, x]) => `<div class="sb-row sb-fav"><a class="sb-link" href="${esc(x.href)}" ${x.cur ? 'aria-current="page"' : ''}>${icon(x.ic, 18, 2.1)}<span>${esc(x.name)}</span></a>${unfav(f, x.name)}</div>
      ${x.folder ? `<div class="sb-in">${projectsOfFolder(x.folder).map((p) => sbLink(`#/project/${p.id}`, p.name, S.route.name === 'project' && S.route.id === p.id, 'layers')).join('')}${listsOfFolder(x.folder).map(sbListLink).join('')}</div>`
    : x.project ? `<div class="sb-in">${listsOfProject(x.project).map(sbListLink).join('')}</div>` : ''}`).join('')}`;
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

// What sits where. A list can be in a project, in a folder, or straight in its space; a project in a folder or its space.
const inProject = (l) => !!(l.project_id && project(l.project_id));
const projectsOfFolder = (f) => S.projects.filter((p) => p.folder_id === f.id);
const listsOfFolder = (f) => S.lists.filter((l) => l.space_id === f.space_id && l.folder === f.name && !inProject(l));
const listsOfProject = (p) => S.lists.filter((l) => l.project_id === p.id);
const inProj = (d) => !!(d.project_id && project(d.project_id));
const docsOfFolder = (f) => S.docs.filter((d) => d.folder_id === f.id && !inProj(d));
const docsOfProject = (p) => S.docs.filter((d) => d.project_id === p.id);
const rootProjects = (sid) => S.projects.filter((p) => p.space_id === sid && !(p.folder_id && folder(p.folder_id)));
const rootLists = (sid) => S.lists.filter((l) => l.space_id === sid && !l.folder && !inProject(l));
const rootDocs = (sid) => S.docs.filter((d) => d.space_id === sid && !d.list_id && !inProj(d) && !(d.folder_id && folder(d.folder_id)));
const tasksOfFolder = (f) => S.tasks.filter((t) => { const l = list(t.list_id); return l && l.space_id === f.space_id && l.folder === f.name; });
const tasksOfProject = (p) => S.tasks.filter((t) => list(t.list_id)?.project_id === p.id);
const sbDocLink = (d) => sbLink(`#/docs/${esc(d.id)}`, d.title, docRouteId() === d.id, 'doc');
const sbLink = (href, name, on, ic) => `<a class="sb-sub${ic ? ' sb-ico' : ''}" href="${href}" ${on ? 'aria-current="page"' : ''}>${ic ? icon(ic, 15, 2.1) : ''}<span>${esc(name)}</span></a>`;
const sbListLink = (l) => sbLink(`#/list/${esc(l.id)}`, l.name, S.route.name === 'list' && S.route.id === l.id);
function sbTools(add, more, label) {
  return `<span class="sb-tools">
      <button type="button" class="sb-tool" data-a="${add[0]}" ${add[1]} aria-label="${esc(add[2])}" data-tip="${esc(add[2])}">${icon('plus', 16, 2.4)}</button>
      <button type="button" class="sb-tool" data-a="${more[0]}" ${more[1]} aria-label="${esc(label)} options" data-tip="Options">${icon('more', 16)}</button></span>`;
}
// A folder or project row: its icon opens and closes it, its name opens its page.
function sbNode(kind, x, inner, branch = false) {
  const key = (kind === 'folder' ? 'f:' : 'p:') + x.id;
  const open = S.ui.sbOpen[key] ?? true;
  const on = S.route.name === kind && S.route.id === x.id;
  const ic = branch ? 'branch' : kind === 'folder' ? 'folder' : 'layers';
  if (branch) {
    return `<div class="sb-row sb-folder">
      <button type="button" class="sb-ic" data-a="sb-toggle" data-id="${esc(key)}" aria-expanded="${open}" aria-label="${open ? 'Hide' : 'Show'} the clients in ${esc(x.name)}">${icon(ic, 16, 2)}</button>
      <a class="sb-fname" href="#/folder/${esc(x.id)}" ${on ? 'aria-current="page"' : ''}>${esc(x.name)}</a>
      ${sbTools(['branch-add', `data-id="${esc(x.id)}"`, 'Add a client to ' + x.name], ['folder-more', `data-id="${esc(x.id)}"`], x.name)}</div>
    ${open ? `<div class="sb-in">${inner || '<span class="sb-none">No clients yet</span>'}</div>` : ''}`;
  }
  return `<div class="sb-row sb-folder${kind === 'project' ? ' sb-proj' : ''}">
      <button type="button" class="sb-ic" data-a="sb-toggle" data-id="${esc(key)}" aria-expanded="${open}" aria-label="${open ? 'Hide' : 'Show'} what’s in ${esc(x.name)}">${icon(ic, 16, 2)}</button>
      <a class="sb-fname" href="#/${kind}/${esc(x.id)}" ${on ? 'aria-current="page"' : ''}>${esc(x.name)}</a>
      ${sbTools([kind + '-add', `data-id="${esc(x.id)}"`, 'Add to ' + x.name], [kind + '-more', `data-id="${esc(x.id)}"`], x.name)}</div>
    ${open ? `<div class="sb-in">${inner || '<span class="sb-none">Empty</span>'}</div>` : ''}`;
}
function sbProject(p) { return sbNode('project', p, listsOfProject(p).map(sbListLink).join('') + docsOfProject(p).map(sbDocLink).join('')); }
// One space in the sidebar: its link, hover tools (+ and …), and when open its folders, projects, lists and folder docs.
function sbSpace(s, current) {
  const open = S.ui.sbOpen[s.id] ?? current;
  const folders = S.folders.filter((f) => f.space_id === s.id);
  const projects = rootProjects(s.id), lists = rootLists(s.id);
  const tree = !open ? '' : s.kind === 'clients' ? `<div class="sb-tree" id="sbt-${esc(s.id)}">
      ${folders.map((f) => sbNode('folder', f, clientsOf(f).map(sbListLink).join(''), true)).join('') || '<span class="sb-none">No branches yet. Use + to add one.</span>'}</div>`
    : `<div class="sb-tree" id="sbt-${esc(s.id)}">
      ${folders.map((f) => sbNode('folder', f, projectsOfFolder(f).map(sbProject).join('') + listsOfFolder(f).map(sbListLink).join('')
        + docsOfFolder(f).map((d) => sbLink(`#/docs/${esc(d.id)}`, d.title, docRouteId() === d.id, 'doc')).join(''))).join('')}
      ${projects.map(sbProject).join('')}
      ${lists.map(sbListLink).join('')}
      ${!folders.length && !projects.length && !lists.length ? '<span class="sb-none">Empty. Use + to add a folder, project or list.</span>' : ''}
    </div>`;
  return `<div class="sb-space" style="--sbc:${esc(sbColor(s.color))}">
    <div class="sb-row">
      <a class="sb-link" href="#/space/${esc(s.id)}" ${current ? 'aria-current="page"' : ''}>${icon(SPACE_ICON[s.icon] || 'folder', 19, 2.1)}<span>${esc(s.name)}</span></a>
      ${sbTools(['space-add', `data-id="${esc(s.id)}"`, (s.kind === 'clients' ? 'Add a branch or client to ' : 'Add to ') + s.name], ['space-more', `data-id="${esc(s.id)}"`], s.name)}
      <button type="button" class="sb-tool sb-caret" data-a="sb-toggle" data-id="${esc(s.id)}" aria-expanded="${open}" aria-controls="sbt-${esc(s.id)}" aria-label="${open ? 'Hide' : 'Show'} what’s in ${esc(s.name)}">${icon('chev', 16, 2.4)}</button>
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
  edSyncAll();
  const ec = edCapture();
  S.route = parseRoute();
  closeMenu();
  const r = S.route;
  const screens = { home: screenHome, everything: screenEverything, space: screenSpace, folder: screenFolder, project: screenProject, list: screenList, task: screenTaskFull, docs: screenDocs, settings: screenSettings };
  const fn = screens[r.name] || screenHome;
  const active = document.activeElement;
  const fk = active?.dataset?.k;
  const sy = scrollY;
  const { main, panel, title } = fn(r);
  const cc = colorCss(), st = $('#nk-colors') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'nk-colors' }));
  if (st.textContent !== cc) st.textContent = cc;
  APP.innerHTML = `<div class="shell" style="--sbw:${sbWidth()}px">${sidebar()}<div class="sb-resize" role="separator" aria-orientation="vertical" aria-label="Sidebar width" aria-valuemin="${SB_MIN}" aria-valuemax="${sbMax()}" aria-valuenow="${sbWidth()}" tabindex="0" title="Drag to resize. Double-click to reset."></div><main class="main" id="main" tabindex="-1">${main}</main>${panel ?? ''}</div>`;
  document.title = (title ? title + ' · ' : '') + 'Nook';
  if (S.route.name === r.name && S.prevPath === r.path) scrollTo(0, sy); else scrollTo(0, 0);
  S.prevPath = r.path;
  const want = focusKey || fk;
  focusKey = null;
  if (want) { const el = $(`[data-k="${CSS.escape(want)}"]`); if (el) { el.focus({ preventScroll: true }); if (el.setSelectionRange && el.value != null && el.type !== 'date' && el.type !== 'number') el.setSelectionRange(el.value.length, el.value.length); } }
  else if (ec) edRestore(ec);
  afterRender[r.name]?.();
  autosize();
}
function renderPanel() {
  const fn = { home: screenHome, everything: screenEverything, space: screenSpace, folder: screenFolder, project: screenProject, list: screenList, docs: screenDocs, settings: screenSettings }[S.route.name];
  const p = $('#panel');
  if (!fn || !p) return render();
  const fk = document.activeElement?.dataset?.k;
  edSyncAll();
  const ec = edCapture();
  const { panel } = fn(S.route, true);
  const tmp = document.createElement('div');
  tmp.innerHTML = panel || '';
  p.replaceWith(tmp.firstElementChild || document.createComment(''));
  if (fk) $(`[data-k="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
  else if (ec) edRestore(ec);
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
// Top-level tasks live in S.tasks, subtasks in S.subs. A parent carries short briefs of its subtasks.
const subBrief = (t) => ({ id: t.id, title: t.title, done: t.status === 'done', status: t.status, assignee: t.assignee, due: t.due, priority: t.priority });
function upsert(t) {
  const slim = { ...t };
  delete slim.activity;
  const arr = t.parent_id ? S.subs : S.tasks;
  const i = arr.findIndex((x) => x.id === t.id);
  if (i >= 0) arr[i] = { ...arr[i], ...slim }; else arr.push(slim);
  const typing = descTimers[t.id] && S.full[t.id]?.desc_blocks; // keep what's being typed in the description
  if (t.activity) S.full[t.id] = t; else if (S.full[t.id]) S.full[t.id] = { ...S.full[t.id], ...slim };
  if (typing && S.full[t.id]) S.full[t.id].desc_blocks = typing;
  if (t.parent_id) {
    [S.tasks.find((x) => x.id === t.parent_id), S.full[t.parent_id]].forEach((p) => {
      if (!p?.subtasks) return;
      const j = p.subtasks.findIndex((x) => x.id === t.id);
      if (j >= 0) p.subtasks[j] = subBrief(t); else p.subtasks.push(subBrief(t));
      p.subtasks_total = p.subtasks.length;
      p.subtasks_done = p.subtasks.filter((x) => x.done).length;
    });
  } else if (Array.isArray(t.subtasks)) {
    const ids = new Set(t.subtasks.map((x) => x.id));
    S.subs = S.subs.filter((x) => x.parent_id !== t.id || ids.has(x.id));
    t.subtasks.forEach((b) => {
      const ex = S.subs.find((x) => x.id === b.id);
      const { done, ...rest } = b; // eslint-disable-line no-unused-vars
      if (ex) Object.assign(ex, rest);
      else S.subs.push({ tags: [], custom: {}, platform: '', est_hours: null, cover: '', ...rest, list_id: t.list_id, space_id: t.space_id, list: t.list, parent_id: t.id });
      if (S.full[b.id]) Object.assign(S.full[b.id], rest);
    });
  }
}
// Forget a deleted task (and its subtasks), and drop it from its parent's list.
function dropTask(t) {
  S.tasks = S.tasks.filter((x) => x.id !== t.id);
  S.subs = S.subs.filter((x) => x.id !== t.id && x.parent_id !== t.id);
  delete S.full[t.id];
  if (t.parent_id) [S.tasks.find((x) => x.id === t.parent_id), S.full[t.parent_id]].forEach((p) => {
    if (!p?.subtasks) return;
    p.subtasks = p.subtasks.filter((x) => x.id !== t.id);
    p.subtasks_total = p.subtasks.length;
    p.subtasks_done = p.subtasks.filter((x) => x.done).length;
  });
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
  const next = prev === 'done' ? firstStatus(t.list_id) : 'done';
  await patchTask(id, { status: next });
  if (next === 'done') toast('Marked done: ' + t.title, false, () => patchTask(id, { status: prev }));
}
function newDraft(extra = {}) {
  const r = S.route;
  let listId = extra.list_id || (r.name === 'list' ? r.id : '') || (r.name === 'space' ? S.lists.find((l) => l.space_id === r.id)?.id : '') ||
    (r.name === 'project' && project(r.id) ? listsOfProject(project(r.id))[0]?.id : '') || (r.name === 'folder' && folder(r.id) ? (tasksOfFolder(folder(r.id))[0]?.list_id || listsOfFolder(folder(r.id))[0]?.id) : '') ||
    (r.q.task && task(r.q.task)?.list_id) || (list(S.ui.lastList) ? S.ui.lastList : '') || S.lists[0]?.id || '';
  const st = (extra.status && resolveStatus(listId, extra.status)) || firstStatus(listId);
  S.draft = { id: '', title: '', description: '', desc_blocks: [], priority: '', assignee: r.name === 'home' && S.ui.homeWho === 'emily' ? 'emily' : S.me, due: null, platform: '', est_hours: null, tags: [], doc_id: null, cover: '', custom: {}, subtasks: [], ...extra, list_id: listId, status: st };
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
  edSyncAll();
  const body = { ...d, title };
  delete body.id; delete body.subtasks; delete body.description;
  if (!(d.desc_blocks || []).some((b) => b.text || b.html || !['text', 'heading', 'bullet', 'number', 'todo', 'toggle', 'callout', 'banner', 'quote', 'pullquote', 'code'].includes(b.type))) delete body.desc_blocks;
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
  if (e.target.closest('.check, .kmenu, .rsub, a[href]:not([data-a])')) return;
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
  const [kind, id] = el.dataset.base.includes(':') ? el.dataset.base.split(':') : ['list', el.dataset.base];
  go('#/' + kind + '/' + id + '/' + v + q);
};
actions['switch'] = (el) => openMenu(el, S.people.filter((p) => !p.bot).map((p) => ({ label: p.name, value: p.id, checked: p.id === S.me })), setMe);
async function setMe(id) {
  try {
    await api('POST', 'me', { person: id }); S.me = id; S.home = null;
    // Favorites and private views belong to each person.
    try { applyBoot(await api('GET', 'boot')); S.full = {}; } catch { /* keep what we have */ }
    Object.keys(S.ui.sc).forEach((k) => { if (S.ui.sc[k].view && !S.views.some((v) => v.id === S.ui.sc[k].view)) S.ui.sc[k].view = null; });
    if (S.ui.activeView && !S.views.some((v) => v.id === S.ui.activeView)) S.ui.activeView = null;
    saveUi(); render(); toast('Hi, ' + firstName(id) + '!');
  } catch (e) { fail(e); }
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
// Filters, sort, columns, subtasks and saved view for one place: Everything (key '') or a list (key 'list:<id>').
const LIST_F = { ...DEFAULT_F, status: 'all', group: 'none' };
const DEF_COLS = ['status', 'priority', 'assignee', 'due'];
const scopeKey = () => (S.route?.name === 'list' ? 'list:' + S.route.id : '');
function sc(key = scopeKey()) {
  if (!key) return { filters: S.ui.filters, sort: S.ui.sort, view: S.ui.activeView, cols: S.ui.evCols, subs: S.ui.evSubs, base: DEFAULT_F, key };
  const o = (S.ui.sc[key] ||= { filters: { ...LIST_F }, sort: { key: 'due', dir: 1 }, view: null, cols: null, subs: false });
  return { ...o, base: LIST_F, key };
}
function setSc(patch, key = scopeKey()) {
  if (!key) { const m = { filters: 'filters', sort: 'sort', view: 'activeView', cols: 'evCols', subs: 'evSubs' }; for (const k in patch) S.ui[m[k]] = patch[k]; }
  else { sc(key); Object.assign(S.ui.sc[key], patch); }
  saveUi();
}
// The columns a place can show, and the ones it shows now.
function colChoices() {
  if (S.route.name === 'list') return layoutOf(list(S.route.id));
  return fieldDefs().map((d) => d.key).filter((k) => k !== 'title' && k !== 'cover');
}
function colsNow() {
  const ok = colChoices();
  return (sc().cols || DEF_COLS).filter((k) => ok.includes(k) && fieldDef(k));
}
const COL_W = { status: '100px', priority: '80px', assignee: '64px', due: '96px', list: '140px', space: '130px', est_hours: '70px', tags: '150px' };
const colW = (k) => COL_W[k] || ({ number: '90px', checkbox: '64px', date: '96px', person: '64px', tags: '150px' }[fieldDef(k)?.type] || '140px');
const dash = '<span class="dash" aria-label="Empty">–</span>';
function cellHtml(t, k) {
  if (k === 'status') return `<span class="cx c-status">${statusPill(t)}</span>`;
  if (k === 'priority') return `<span class="cx c-pri">${prioPill(t.priority)}</span>`;
  if (k === 'assignee') return `<span class="cx c-who">${avatar(t.assignee)}</span>`;
  if (k === 'due') return t.due ? `<span class="cx r-due${isOver(t) ? ' over' : ''}">${esc(dueLabel(t.due))}</span>` : '<span class="cx r-due none">No date</span>';
  const d = fieldDef(k);
  if (!d) return '<span class="cx"></span>';
  const v = d.get(t);
  if (d.type === 'person') return `<span class="cx c-who">${v ? avatar(v) : dash}</span>`;
  if (d.type === 'checkbox') return `<span class="cx c-chk">${v ? icon('check', 17, 2.6) + '<span class="sr">Yes</span>' : dash}</span>`;
  if (d.type === 'tags' && d.ctype !== 'file') return `<span class="cx c-tags">${(v || []).length ? v.map(tagPill).join('') : dash}</span>`;
  const txt = showVal(d, v);
  return `<span class="cx c-txt${d.type === 'number' ? ' num' : ''}" title="${esc(txt)}">${txt ? esc(txt) : dash}</span>`;
}
// One task row. With cols, it shows those columns; without (Home), a short fixed set.
function rowHtml(t, { path = true, home = false, who = false, cols = null } = {}) {
  const sel = S.route.q.task === t.id ? ' sel' : '';
  const due = t.due ? `<span class="r-due${isOver(t) ? ' over' : ''}">${esc(dueLabel(t.due))}</span>` : '<span class="r-due none">No date</span>';
  const extras = [];
  if (path) extras.push(esc(home ? t.list : pathOf(t)));
  if (!path && t.tags.length && !(cols || []).includes('tags')) extras.push(t.tags.map(tagPill).join(' '));
  if (!path && t.est_hours && !(cols || []).includes('est_hours')) extras.push(esc(t.est_hours + (t.est_hours === 1 ? ' hr' : ' hrs')));
  const open = S.openSubs.has(t.id) || (cols && sc().subs);
  if (t.subtasks_total) {
    extras.push(cols ? `<button type="button" class="subc rsub" data-a="row-subs" data-id="${esc(t.id)}" aria-expanded="${!!open}" aria-label="${open ? 'Hide' : 'Show'} subtasks of ${esc(t.title)}">${icon('chev', 13, 2.6)}${icon('sub', 13)}${t.subtasks_done}/${t.subtasks_total}</button>`
      : `<span class="subc">${icon('sub', 13)}${t.subtasks_done}/${t.subtasks_total}</span>`);
  }
  const row = `<div class="trow${sel}${t.status === 'done' ? ' is-done' : ''}" role="button" tabindex="0" data-a="open-task" data-id="${esc(t.id)}" aria-label="${esc(t.title)}">
    <button type="button" class="check" role="checkbox" aria-checked="${t.status === 'done'}" data-a="check" data-id="${esc(t.id)}" aria-label="${t.status === 'done' ? 'Mark not done' : 'Mark done'}: ${esc(t.title)}"></button>
    <div class="r-main"><span class="r-title">${esc(t.title)}</span>${extras.length ? `<span class="r-path">${extras.join(' · ')}</span>` : ''}</div>
    ${cols ? cols.map((k) => cellHtml(t, k)).join('') : home ? `<span class="c-one">${t.priority ? prioPill(t.priority) : t.status !== firstStatus(t.list_id) ? statusPill(t) : ''}</span>${who ? `<span class="c-who">${avatar(t.assignee)}</span>` : ''}${due}` : `<span class="c-status">${statusPill(t)}</span><span class="c-pri">${prioPill(t.priority)}</span><span class="c-who">${avatar(t.assignee)}</span>${due}`}
  </div>`;
  if (!cols || !open || !t.subtasks?.length) return row;
  return row + t.subtasks.map((x) => `<div class="trow srow${x.done ? ' is-done' : ''}${S.route.q.task === x.id ? ' sel' : ''}" role="button" tabindex="0" data-a="open-task" data-id="${esc(x.id)}" aria-label="Subtask of ${esc(t.title)}: ${esc(x.title)}">
    <span></span><div class="r-main"><button type="button" class="check sm" role="checkbox" aria-checked="${x.done}" data-a="row-sub-check" data-id="${esc(t.id)}" data-sid="${esc(x.id)}" aria-label="Done: ${esc(x.title)}"></button><span class="r-title">${esc(x.title)}</span>${x.status !== 'done' && x.status !== firstStatus(t.list_id) ? statusPill({ ...x, list_id: t.list_id }) : ''}${x.assignee ? avatar(x.assignee, 'sm') : ''}${x.due ? `<span class="r-due${x.due < S.today && !x.done ? ' over' : ''}">${esc(dueLabel(x.due))}</span>` : ''}</div></div>`).join('');
}
const addTaskRow = (attrs = '') => `<button type="button" class="addtask" data-a="new-task" ${attrs}>${icon('plus', 18)}Add task</button>`;
const groupHead = (g) => `<div class="group-h"><span class="dotc ${g.cls}"></span>${esc(g.name)}<span class="count">${g.tasks.length}</span></div>`;
function rowHead(cols = DEF_COLS) {
  const s = sc().sort;
  const b = (key) => { const lb = label(key); return `<button type="button" class="sh cx ${key === 'due' ? 'due' : ''} ${s.key === key ? 'on' : ''} ${s.key === key && s.dir < 0 ? 'rev' : ''}" data-a="sort" data-key="${esc(key)}" aria-label="Sort by ${esc(lb)}${s.key === key ? (s.dir > 0 ? ', now ascending' : ', now descending') : ''}"><span>${esc(lb)}</span>${icon('down', 13, 2.4)}</button>`; };
  return `<div class="row-head"><span></span><span class="muted" style="font-size:12px;font-weight:600">${esc(label('title'))}</span>${cols.map(b).join('')}</div>`;
}
const rowsOpen = (cols, extraCls = '') => `<div class="rows dyn ${extraCls}" style="--cols-d: 40px minmax(0, 1fr) ${cols.map(colW).join(' ')}">`;
actions.sort = (el) => {
  const k = el.dataset.key;
  const s = sc().sort;
  setSc({ sort: s.key === k ? { key: k, dir: -s.dir } : { key: k, dir: 1 }, view: sc().view });
  focusKey = null;
  render();
  $(`[data-a="sort"][data-key="${CSS.escape(k)}"]`)?.focus();
};
actions['row-subs'] = (el) => { const id = el.dataset.id; if (S.openSubs.has(id) || sc().subs) { S.openSubs.delete(id); if (sc().subs) setSc({ subs: false }); } else S.openSubs.add(id); render(); $(`[data-a="row-subs"][data-id="${CSS.escape(id)}"]`)?.focus(); };
actions['row-sub-check'] = async (el) => {
  const t = task(el.dataset.id), x = t?.subtasks.find((y) => y.id === el.dataset.sid);
  if (!x) return;
  try { const { task: n } = await api('PATCH', 'subtasks/' + x.id, { done: !x.done }); upsert(n); render(); $(`[data-a="row-sub-check"][data-sid="${CSS.escape(x.id)}"]`)?.focus(); } catch (e) { fail(e); }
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
    ${coverHtml(t)}<div class="gbody"><div>${statusPill(t, true)}</div><div class="gtitle">${esc(t.title)}</div>${t.tags.length ? `<div class="tags">${t.tags.map(tagPill).join('')}${t.est_hours ? tagPill(t.est_hours + ' hrs') : ''}</div>` : ''}${cardFoot(t)}</div></div>`).join('')}
    <button type="button" class="addtile" data-a="new-task">${icon('plus', 18)} Add task</button></div>`;
}
function boardHtml(tasks) {
  const lids = tasks.map((t) => t.list_id);
  if (S.route.name === 'list') lids.unshift(S.route.id);
  const one = S.route.name === 'list' ? S.route.id : '';
  return `<div class="board-wrap"><div class="board">${statusUnion(lids).map((u) => {
    const col = tasks.filter((t) => statusKeyOf(t) === u.key);
    return `<section class="col ${stColorCls(u.color)}" data-status="${esc(u.key)}" aria-label="${esc(u.name)}">
      <div class="col-h">${stDot(u.color)}${esc(u.name)}<span class="count">${col.length}</span><button type="button" class="ib" data-a="new-task" data-status="${esc(u.key)}" aria-label="Add a task to ${esc(u.name)}" data-tip="Add task" data-tip-left>${icon('plus', 16)}</button></div>
      ${col.map((t) => `<div class="kcard${S.route.q.task === t.id ? ' sel' : ''}" draggable="true" role="button" tabindex="0" data-a="open-task" data-id="${esc(t.id)}" aria-label="${esc(t.title)}">
        <button type="button" class="ib kmenu" data-a="status-menu" data-id="${esc(t.id)}" aria-label="Change status of ${esc(t.title)}" data-tip="Change status" data-tip-left>${icon('more', 18)}</button>
        ${t.tags.length || t.est_hours ? `<div class="tags">${t.tags.map(tagPill).join('')}${t.est_hours ? tagPill(t.est_hours + ' hrs') : ''}</div>` : ''}
        <div class="ktitle">${esc(t.title)}</div>${cardFoot(t)}</div>`).join('')}
      ${!col.length && u.key === 'done' ? '<div class="dropzone">Drag a card here</div>' : ''}
    </section>`;
  }).join('')}${one ? `<button type="button" class="col-edit" data-a="edit-statuses" data-list="${esc(one)}">${icon('edit', 16)} Edit statuses</button>` : ''}</div></div>`;
}
const statusItems = (listId, curSt) => [...statusesOf(listId).map((x) => ({ label: x.name, value: x.id, checked: curSt === x.id, icon: stDot(x.color) })), { sep: true }, { label: 'Edit statuses…', value: '@edit', icon: icon('edit', 16) }];
actions['status-menu'] = (el) => {
  const t = task(el.dataset.id);
  if (!t) return;
  openMenu(el, [{ header: 'Move to' }, ...statusItems(t.list_id, t.status)], (v) => (v === '@edit' ? editStatuses(t.list_id) : patchTask(t.id, { status: v })));
};
actions['edit-statuses'] = (el) => editStatuses(el.dataset.list || S.route.id);
// Edit a list's statuses: rename, recolor, reorder, add, delete. Done stays last (it's what closes a task).
function editStatuses(listId) {
  const l = list(listId);
  if (!l) return;
  const rows = statusesOf(listId).map((x) => ({ ...x }));
  const d = dialog(`<form class="stedit"><h2>Statuses in ${esc(l.name)}</h2>
    <p>Tasks move through these in order. The last one closes a task: rename it if you like, but it stays last.</p>
    <div class="st-rows"></div>
    <button type="button" class="btn dashed" data-add>${icon('plus', 16)} Add a status</button>
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Save statuses</button></div></form>`);
  const form = $('form', d), box = $('.st-rows', d);
  const draw = (focusSel) => {
    box.innerHTML = rows.map((x, i) => `<div class="st-row" data-i="${i}">
      <button type="button" class="st-sw" data-sw aria-label="Color of ${esc(x.name || 'this status')}: ${esc(ST_COLORS.find(([c]) => c === x.color)?.[1] || 'custom')}" aria-haspopup="menu">${stDot(x.color)}</button>
      <input value="${esc(x.name)}" maxlength="40" required aria-label="Status name" data-name placeholder="Status name">
      ${x.id === 'done' ? '<span class="st-lock">Closes the task</span>' : `<span class="st-tools"><button type="button" class="ib" data-up aria-label="Move ${esc(x.name)} up" ${i === 0 ? 'disabled' : ''}>${icon('up', 16)}</button><button type="button" class="ib" data-down aria-label="Move ${esc(x.name)} down" ${i >= rows.length - 2 ? 'disabled' : ''}>${icon('down', 16)}</button><button type="button" class="ib" data-del aria-label="Delete ${esc(x.name || 'this status')}">${icon('trash', 16)}</button></span>`}</div>`).join('');
    if (focusSel) $(focusSel, box)?.focus();
  };
  draw();
  box.addEventListener('input', (e) => { const r = e.target.closest('.st-row'); if (r && e.target.matches('[data-name]')) rows[+r.dataset.i].name = e.target.value; });
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const i = +b.closest('.st-row').dataset.i;
    if (b.matches('[data-sw]')) return openMenu(b, ST_COLORS.map(([v, n]) => ({ label: n, value: v, checked: rows[i].color === v, icon: stDot(v) })), (v) => { rows[i].color = v; draw(`.st-row[data-i="${i}"] [data-sw]`); });
    if (b.matches('[data-up]') && i > 0) { [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]]; return draw(`.st-row[data-i="${i - 1}"] [data-up]`); }
    if (b.matches('[data-down]') && i < rows.length - 2) { [rows[i + 1], rows[i]] = [rows[i], rows[i + 1]]; return draw(`.st-row[data-i="${i + 1}"] [data-down]`); }
    if (b.matches('[data-del]')) {
      if (rows.filter((x) => x.id !== 'done').length < 2) return toast('Keep at least one status besides ' + rows[rows.length - 1].name + '.', true);
      rows.splice(i, 1);
      return draw(`.st-row[data-i="${Math.max(0, i - 1)}"] [data-name]`);
    }
  });
  $('[data-add]', d).onclick = () => { if (rows.length >= 20) return toast('A list can have up to 20 statuses.', true); rows.splice(rows.length - 1, 0, { id: '', name: '', color: 'tan' }); draw(`.st-row[data-i="${rows.length - 2}"] [data-name]`); };
  $('[data-x]', d).onclick = closeDialog;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const keep = new Set(rows.map((x) => x.id).filter(Boolean));
    const moving = [...S.tasks, ...S.subs].filter((t) => t.list_id === l.id && !keep.has(t.status)).length;
    const names = rows.map((x) => x.name.trim().toLowerCase());
    if (names.some((n, i) => names.indexOf(n) !== i)) return toast('Two statuses have the same name.', true);
    try {
      await api('PATCH', 'lists/' + l.id, { statuses: rows.map((x) => ({ ...(x.id ? { id: x.id } : {}), name: x.name.trim(), color: x.color })) });
      closeDialog();
      await reload();
      toast(moving ? `Statuses saved. ${moving} task${moving === 1 ? '' : 's'} moved to ${statusesOf(l.id)[0].name}.` : 'Statuses saved');
    } catch (err) { fail(err); }
  };
}
// Kanban drag and drop
let dragId = null;
document.addEventListener('dragstart', (e) => { const c = e.target.closest?.('.kcard'); if (!c) return; dragId = c.dataset.id; e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); });
document.addEventListener('dragover', (e) => { const col = e.target.closest?.('.col'); if (!col || !dragId) return; e.preventDefault(); $$('.col.over').forEach((c) => c !== col && c.classList.remove('over')); col.classList.add('over'); });
document.addEventListener('drop', (e) => { const col = e.target.closest?.('.col'); if (!col || !dragId) return; e.preventDefault(); const id = dragId; dragId = null; col.classList.remove('over'); if (col.dataset.stage) { if (list(id)?.stage !== col.dataset.stage) saveClient(id, { stage: col.dataset.stage }); return; } const t = task(id); if (!t) return; const st = resolveStatus(t.list_id, col.dataset.status); if (!st) return toast(list(t.list_id)?.name + ' has no ' + (col.getAttribute('aria-label') || 'such') + ' status.', true); if (st !== t.status) patchTask(id, { status: st }); });
document.addEventListener('dragend', () => { dragId = null; $$('.dragging, .col.over').forEach((x) => x.classList.remove('dragging', 'over')); });

// ---------------------------------------------------------------- Home widgets
// Each person arranges their own widgets on a four-column grid. A widget covers w columns and h rows.
const DASH_TYPES = [
  ['countdown', 'Event countdown', 'timer', 'Count down to a date, with your own icon or photo.'],
  ['pomodoro', 'Pomodoro timer', 'ring', 'Focus and break timer with a ring that runs down.'],
  ['calendar', 'Calendar', 'cal', 'Your Google Calendar by day, week or month.'],
  ['notes', 'Quick note', 'note', 'A sticky note that saves as you type.'],
  ['quicklink', 'App or link', 'link', 'A big button to one of your apps or a website.'],
  ['bigdate', 'Large date', 'clock', 'The day, date and time, nice and big.'],
  ['weather', 'Weather', 'sun', 'Today in New Braunfels, with a watercolor of the sky.'],
];
const DASH_NAME = Object.fromEntries(DASH_TYPES.map((t) => [t[0], t[1]]));
const DASH_SIZES = [[1, 1, 'Small'], [2, 1, 'Wide'], [1, 2, 'Tall'], [2, 2, 'Large'], [3, 1, 'Extra wide'], [3, 2, 'Extra large'], [4, 1, 'Full width'], [4, 2, 'Full width, tall']];
const NOTE_COLORS = [['butter', 'Butter'], ['coral', 'Coral'], ['sage', 'Sage'], ['mauve', 'Mauve'], ['tan', 'Tan'], ['neutral', 'Paper']];
const LAB_APPS = [['Deadline timers', '/apps/deadlines/'], ['Links', '/apps/links/'], ['Lab dashboard', '/admin/']];
const WX_ICONS = { sunny: ['sun'], hot_sunny: ['thermo', 'sun'], cold_sunny: ['flake', 'sun'], overcast: ['cloud'], cold_overcast: ['flake', 'cloud'], humid: ['drop', 'sun'], raining: ['rain'], storm: ['storm'], snow: ['snow'], cold: ['flake'] };
const dashW = (id) => S.dash.find((w) => w.id === id);
const pad2 = (n) => String(n).padStart(2, '0');
const localDay = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: TZ });

function dashSection() {
  const cells = S.dash.map(dashCard).join('');
  return `<section class="dash-sec" aria-labelledby="h-dash">
    <div class="sec-head"><h2 class="sec" id="h-dash">My widgets</h2>
      <button type="button" class="btn small" data-a="dash-add">${icon('plus', 16)} Add widget</button></div>
    ${S.dash.length ? `<div class="dash" id="dash">${cells}</div>` : `<button type="button" class="dash-empty" data-a="dash-add">${icon('grid', 20)}<span><b>Add your first widget</b><small>Countdowns, a Pomodoro timer, your calendar, notes, app links, the date and the weather.</small></span></button>`}
  </section>`;
}
function dashCard(w) {
  const name = w.title || DASH_NAME[w.type];
  const tone = w.type === 'notes' ? ' note n-' + esc(w.config.color || 'butter') : '';
  return `<article class="dw t-${esc(w.type)} w${w.w} h${w.h}${tone}" data-wid="${esc(w.id)}" style="--w:${w.w};--h:${w.h}" aria-label="${esc(name)}">
    ${dashBody(w)}
    <button type="button" class="dw-more" data-a="dash-menu" data-id="${esc(w.id)}" aria-label="Widget options for ${esc(name)}">${icon('more', 18)}</button>
    <span class="dw-size" data-dash-resize="${esc(w.id)}" role="slider" tabindex="0" aria-label="Resize ${esc(name)}. Arrow keys change the size." aria-valuetext="${w.w} wide, ${w.h} tall" aria-valuenow="${w.w}" aria-valuemin="1" aria-valuemax="4"></span>
  </article>`;
}
function dashBody(w) {
  const c = w.config || {};
  if (w.type === 'countdown') {
    const img = c.image ? `<img src="${esc(fileUrl(c.image))}" alt="">` : icon('timer', 30, 1.8);
    const photo = c.image && c.fit === 'photo';
    return `${photo ? `<div class="dw-photo"><img src="${esc(fileUrl(c.image))}" alt=""></div>` : ''}
      <div class="cd${photo ? ' on-photo' : ''}">${photo ? '' : `<span class="cd-ico">${img}</span>`}
        <div class="cd-main"><h3>${esc(w.title || 'Countdown')}</h3>
          ${c.at ? `<div class="cd-num" data-cd="${esc(w.id)}">${cdHtml(w)}</div><p class="cd-when">${esc(cdWhen(c.at))}</p>` : `<button type="button" class="linkbtn" data-a="dash-edit" data-id="${esc(w.id)}">Pick a date</button>`}
        </div></div>`;
  }
  if (w.type === 'pomodoro') {
    const p = pomo(w), R = 52, C = 2 * Math.PI * R;
    return `<div class="pomo" data-pomo="${esc(w.id)}">
      <div class="pomo-ring"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="trk" cx="60" cy="60" r="${R}"/><circle class="arc ${p.mode}" cx="60" cy="60" r="${R}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - pomoFrac(w))).toFixed(2)}" transform="rotate(-90 60 60)"/></svg>
        <div class="pomo-t"><b data-pomo-time>${pomoClock(pomoLeft(w))}</b><small data-pomo-mode>${p.mode === 'focus' ? 'Focus' : 'Break'}</small></div></div>
      <div class="pomo-side"><h3>${esc(w.title || 'Pomodoro')}</h3><p>${c.focus} min focus, ${c.break} min break</p>
        <div class="pomo-b"><button type="button" class="btn small primary" data-a="pomo-toggle" data-id="${esc(w.id)}">${p.running ? 'Pause' : pomoLeft(w) < pomoTotal(w) ? 'Resume' : 'Start'}</button>
          <button type="button" class="btn small" data-a="pomo-reset" data-id="${esc(w.id)}">Reset</button>
          <button type="button" class="btn small ghost" data-a="pomo-skip" data-id="${esc(w.id)}">${p.mode === 'focus' ? 'Take a break' : 'Back to focus'}</button></div></div></div>`;
  }
  if (w.type === 'calendar') return calBody(w);
  if (w.type === 'notes') {
    return `<label class="note-l"><span class="vh">${esc(w.title || 'Quick note')}</span>
      <textarea data-in="dash-note" data-id="${esc(w.id)}" data-k="note-${esc(w.id)}" placeholder="Write a note…" maxlength="5000" spellcheck="true">${esc(c.text || '')}</textarea></label>
      <span class="note-s" data-note-state="${esc(w.id)}" aria-live="polite"></span>`;
  }
  if (w.type === 'quicklink') {
    const body = `<span class="ql-ico q-${esc(c.color || 'coral')}">${c.image ? `<img src="${esc(fileUrl(c.image))}" alt="">` : icon(c.icon || 'globe', 44, 1.7)}</span><b>${esc(w.title || 'Link')}</b>${c.url ? `<small>${esc(linkHost(c.url))}</small>` : ''}`;
    return c.url ? `<a class="ql" href="${esc(c.url)}" ${/^https?:/i.test(c.url) ? 'target="_blank" rel="noopener"' : ''}>${body}</a>`
      : `<button type="button" class="ql" data-a="dash-edit" data-id="${esc(w.id)}">${body}<small>Add a link</small></button>`;
  }
  if (w.type === 'bigdate') return `<div class="bd" data-bd="${esc(w.id)}">${bdHtml(w)}</div>`;
  if (w.type === 'weather') return wxBody();
  return '';
}

// ---- countdown
const cdTarget = (at) => { const [d, t = '00:00'] = String(at).split('T'); return zonedMs(d, t); };
// The moment a wall-clock time in Texas happens, whatever time zone this computer is in.
function zonedMs(day, time) {
  const [y, m, d] = day.split('-').map(Number), [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(guess)).map((x) => [x.type, +x.value]));
  return guess - (Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute) - guess);
}
function cdWhen(at) {
  const [d, t = '00:00'] = at.split('T');
  const day = fmtDate(d, { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' });
  if (t === '00:00') return day;
  const [h, m] = t.split(':').map(Number);
  return day + ' at ' + ((h % 12) || 12) + ':' + pad2(m) + (h < 12 ? ' am' : ' pm');
}
function cdHtml(w) {
  const c = w.config, ms = cdTarget(c.at) - Date.now(), past = ms < 0;
  let s = Math.floor(Math.abs(ms) / 1000);
  const unit = (n, l) => `<span><b>${n}</b><small>${l}${n === 1 ? '' : 's'}</small></span>`;
  if (c.show === 'd') {
    const days = Math.round((toUTC(c.at.slice(0, 10)) - toUTC(localDay())) / 86400000);
    if (days === 0) return '<span><b>Today</b></span>';
    return unit(Math.abs(days), 'day') + (days < 0 ? '<span class="ago">ago</span>' : '');
  }
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  return unit(d, 'day') + unit(h, 'hour') + unit(m, 'min') + (c.show === 'dhms' ? unit(s, 'sec') : '') + (past ? '<span class="ago">ago</span>' : '');
}

// ---- pomodoro (the running state lives in this browser, so a refresh keeps the timer going)
const POMO = JSON.parse(localStorage.getItem('nook-pomo') || '{}');
const savePomo = () => localStorage.setItem('nook-pomo', JSON.stringify(POMO));
const pomo = (w) => POMO[w.id] || (POMO[w.id] = { mode: 'focus', running: false, left: null, end: 0 });
const pomoTotal = (w) => (pomo(w).mode === 'focus' ? w.config.focus : w.config.break) * 60;
function pomoLeft(w) {
  const p = pomo(w);
  if (p.running) return Math.max(0, Math.ceil((p.end - Date.now()) / 1000));
  return p.left == null ? pomoTotal(w) : Math.min(p.left, pomoTotal(w));
}
const pomoFrac = (w) => pomoLeft(w) / pomoTotal(w);
const pomoClock = (s) => pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
function pomoChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.28].forEach((t, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = i ? 880 : 660;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.5);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.55);
    });
    setTimeout(() => ctx.close(), 1500);
  } catch { /* no sound is fine */ }
}
function pomoDone(w) {
  const p = pomo(w), was = p.mode;
  p.mode = was === 'focus' ? 'break' : 'focus';
  p.left = null; p.running = was === 'focus'; // the break starts by itself; the next focus waits for you
  p.end = p.running ? Date.now() + pomoTotal(w) * 1000 : 0;
  savePomo(); pomoChime();
  toast(was === 'focus' ? 'Focus time is up. Take ' + w.config.break + ' minutes.' : 'Break is over. Ready when you are.');
  dashRedraw(w.id);
}
actions['pomo-toggle'] = (el) => {
  const w = dashW(el.dataset.id); if (!w) return;
  const p = pomo(w);
  if (p.running) { p.left = pomoLeft(w); p.running = false; }
  else { p.end = Date.now() + pomoLeft(w) * 1000; p.running = true; }
  savePomo(); dashRedraw(w.id, '[data-a="pomo-toggle"]');
};
actions['pomo-reset'] = (el) => { const w = dashW(el.dataset.id); if (!w) return; Object.assign(pomo(w), { mode: 'focus', running: false, left: null, end: 0 }); savePomo(); dashRedraw(w.id, '[data-a="pomo-reset"]'); };
actions['pomo-skip'] = (el) => { const w = dashW(el.dataset.id); if (!w) return; const p = pomo(w); Object.assign(p, { mode: p.mode === 'focus' ? 'break' : 'focus', running: false, left: null, end: 0 }); savePomo(); dashRedraw(w.id, '[data-a="pomo-skip"]'); };

// ---- large date
function bdHtml(w) {
  const d = new Date(), c = w.config;
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', ...(c.seconds ? { second: '2-digit' } : {}), hour12: !c.h24, timeZone: TZ });
  const [clock, ap = ''] = time.split(' ');
  return `<p class="bd-day">${esc(d.toLocaleDateString('en-US', { weekday: 'long', timeZone: TZ }))}</p>
    <p class="bd-date">${esc(d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: TZ }))}</p>
    <p class="bd-time">${esc(clock)}${ap ? `<small>${esc(ap.toLowerCase())}</small>` : ''}</p>`;
}

// ---- weather
function wxBody() {
  const x = S.home?.weather;
  if (!x) return `<div class="wxw" aria-busy="true"><div class="wxw-in"><p class="wxw-l">Checking the sky…</p></div></div>`;
  if (x.error) return `<div class="wxw none"><div class="wxw-in"><span class="wxw-i">${icon('cloud', 34, 1.7)}</span><p class="wxw-l">Weather isn’t available right now.</p></div></div>`;
  const kind = WX_ICONS[x.kind] ? x.kind : 'sunny';
  return `<div class="wxw k-${kind}" role="group" aria-label="Weather in ${esc(x.place)}: ${esc(x.label || x.sky)}, ${x.temp} degrees, high ${x.high}, low ${x.low}">
    <img class="wxw-ph" src="${BASE}img/weather/${kind}.jpg" alt="" loading="lazy" onerror="this.remove()">
    <div class="wxw-in"><span class="wxw-i">${WX_ICONS[kind].map((n) => icon(n, 34, 1.7)).join('')}</span>
      <p class="wxw-t">${x.temp}°</p><p class="wxw-l">${esc(x.label || x.sky)}</p>
      <p class="wxw-m"><span>${esc(x.place)}</span><span>High ${x.high}°, low ${x.low}°</span>${x.feels != null ? `<span class="x">Feels like ${x.feels}°</span><span class="x">Humidity ${x.humidity}%</span>` : ''}</p></div></div>`;
}

// ---- quick link
function linkHost(u) { if (u.startsWith('/')) return 'lab' + u.replace(/\/$/, ''); try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } }

// ---- calendar
const CAL = {};
function calRange(view) {
  const t = localDay();
  if (view === 'day') return [t, addDays(t, 1)];
  if (view === 'week') return [t, addDays(t, 7)];
  const first = t.slice(0, 8) + '01', dow = new Date(toUTC(first)).getUTCDay();
  const from = addDays(first, -dow);
  return [from, addDays(from, 42)];
}
function calLoad(w, fresh) {
  const view = w.config.view || 'week', [from, to] = calRange(view), key = view + from;
  const st = CAL[w.id];
  if (!fresh && st && st.key === key && (st.loading || Date.now() - st.at < 600000)) return;
  CAL[w.id] = { key, loading: true, data: st?.key === key ? st.data : null, at: Date.now() };
  api('GET', 'dash/' + w.id + '/calendar', undefined, { from, to })
    .then((data) => { CAL[w.id] = { key, data, at: Date.now() }; }, (e) => { CAL[w.id] = { key, error: e.message, at: Date.now() }; })
    .then(() => dashRedraw(w.id));
}
const calTime = (iso) => { const [h, m] = iso.slice(11).split(':').map(Number); return ((h % 12) || 12) + (m ? ':' + pad2(m) : '') + (h < 12 ? ' am' : ' pm'); };
const calOn = (ev, day) => ev.start.slice(0, 10) <= day && (ev.all_day ? ev.end.slice(0, 10) > day : ev.end.slice(0, 10) >= day && !(ev.end.slice(0, 10) === day && ev.end.slice(11) === '00:00' && ev.start.slice(0, 10) !== day));
const calEv = (ev) => `<li class="${ev.all_day ? 'all' : ''}"><span class="t">${ev.all_day ? 'All day' : esc(calTime(ev.start))}</span><span class="n">${esc(ev.title)}${ev.location ? `<small>${esc(ev.location)}</small>` : ''}</span></li>`;
function calBody(w) {
  const c = w.config, view = c.view || 'week';
  const head = `<header class="cal-h"><h3>${icon('cal', 17)} ${esc(w.title || 'Calendar')}</h3>
    ${c.has_ical ? `<div class="seg tiny" role="group" aria-label="Calendar view">${[['day', 'Day'], ['week', 'Week'], ['month', 'Month']].map(([v, l]) => `<button type="button" data-a="cal-view" data-id="${esc(w.id)}" data-v="${v}" aria-pressed="${view === v}">${l}</button>`).join('')}</div>` : ''}</header>`;
  if (!c.has_ical) return head + `<div class="cal-empty"><p>See what’s coming up from your Google Calendar.</p><button type="button" class="btn small primary" data-a="dash-edit" data-id="${esc(w.id)}">Connect Google Calendar</button></div>`;
  calLoad(w);
  const st = CAL[w.id] || {};
  if (st.error) return head + `<div class="cal-empty"><p>${esc(st.error)}</p><button type="button" class="btn small" data-a="cal-retry" data-id="${esc(w.id)}">Try again</button></div>`;
  if (!st.data) return head + '<div class="cal-empty" aria-busy="true"><p>Loading your calendar…</p></div>';
  const evs = st.data.events || [], today = localDay();
  if (view === 'day') {
    const list = evs.filter((e) => calOn(e, today));
    return head + `<div class="cal-b"><p class="cal-d">${esc(fmtDate(today, { weekday: 'long', month: 'long', day: 'numeric' }))}</p>${list.length ? `<ul class="cal-l">${list.map(calEv).join('')}</ul>` : '<p class="cal-none">Nothing on the calendar today.</p>'}</div>`;
  }
  if (view === 'week') {
    let html = '';
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i), list = evs.filter((e) => calOn(e, d));
      if (!list.length) continue;
      html += `<p class="cal-d">${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : esc(fmtDate(d, { weekday: 'long', month: 'short', day: 'numeric' }))}</p><ul class="cal-l">${list.map(calEv).join('')}</ul>`;
    }
    return head + `<div class="cal-b">${html || '<p class="cal-none">Nothing in the next 7 days.</p>'}</div>`;
  }
  const from = st.data.from, month = today.slice(0, 7), sel = CAL[w.id].sel || today;
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = addDays(from, i), n = evs.filter((e) => calOn(e, d)).length;
    cells += `<button type="button" class="${d.slice(0, 7) === month ? '' : 'out'}${d === today ? ' today' : ''}${n ? ' has' : ''}" data-a="cal-day" data-id="${esc(w.id)}" data-d="${d}" aria-pressed="${d === sel}" aria-label="${esc(fmtDate(d, { weekday: 'long', month: 'long', day: 'numeric' }))}${n ? ', ' + n + (n === 1 ? ' event' : ' events') : ''}">${+d.slice(8)}</button>`;
  }
  const list = evs.filter((e) => calOn(e, sel));
  return head + `<div class="cal-b month"><div class="cal-m"><p class="cal-d">${esc(fmtDate(month + '-01', { month: 'long', year: 'numeric' }))}</p>
      <div class="cal-g" role="group" aria-label="Days">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((x) => `<span aria-hidden="true">${x}</span>`).join('')}${cells}</div></div>
    <div class="cal-s"><p class="cal-d">${sel === today ? 'Today' : esc(fmtDate(sel, { weekday: 'long', month: 'short', day: 'numeric' }))}</p>${list.length ? `<ul class="cal-l">${list.map(calEv).join('')}</ul>` : '<p class="cal-none">Nothing this day.</p>'}</div></div>`;
}
actions['cal-view'] = async (el) => {
  const w = dashW(el.dataset.id); if (!w) return;
  w.config.view = el.dataset.v; dashRedraw(w.id, `[data-a="cal-view"][data-v="${el.dataset.v}"]`);
  try { await api('PATCH', 'dash/' + w.id, { config: { view: el.dataset.v } }); } catch (e) { fail(e); }
};
actions['cal-day'] = (el) => { const st = CAL[el.dataset.id]; if (st) { st.sel = el.dataset.d; dashRedraw(el.dataset.id, `[data-a="cal-day"][data-d="${el.dataset.d}"]`); } };
actions['cal-retry'] = (el) => { const w = dashW(el.dataset.id); if (w) { calLoad(w, true); dashRedraw(w.id); } };

// ---- drawing one widget again without touching the rest of the page
function dashRedraw(id, focusSel) {
  const w = dashW(id), el = $(`.dw[data-wid="${CSS.escape(id)}"]`);
  if (!w || !el) return;
  const had = focusSel || (el.contains(document.activeElement) && document.activeElement.dataset.a ? `[data-a="${document.activeElement.dataset.a}"]` : '');
  const tmp = document.createElement('div');
  tmp.innerHTML = dashCard(w);
  el.replaceWith(tmp.firstElementChild);
  if (had) $(`.dw[data-wid="${CSS.escape(id)}"] ${had}`)?.focus({ preventScroll: true });
}
// One tick a second keeps countdowns, timers and the clock moving without redrawing the screen.
setInterval(() => {
  if (!$('#dash')) return;
  for (const w of S.dash) {
    if (w.type === 'countdown' && w.config.at) { const el = $(`[data-cd="${CSS.escape(w.id)}"]`); if (el) { const h = cdHtml(w); if (el.innerHTML !== h) el.innerHTML = h; } }
    else if (w.type === 'bigdate') { const el = $(`[data-bd="${CSS.escape(w.id)}"]`); if (el) { const h = bdHtml(w); if (el.innerHTML !== h) el.innerHTML = h; } }
    else if (w.type === 'pomodoro' && pomo(w).running) {
      const left = pomoLeft(w);
      if (left <= 0) { pomoDone(w); continue; }
      const el = $(`[data-pomo="${CSS.escape(w.id)}"]`);
      if (!el) continue;
      $('[data-pomo-time]', el).textContent = pomoClock(left);
      const arc = $('.arc', el), C = +arc.getAttribute('stroke-dasharray');
      arc.setAttribute('stroke-dashoffset', (C * (1 - left / pomoTotal(w))).toFixed(2));
    }
  }
  const run = S.dash.find((w) => w.type === 'pomodoro' && pomo(w).running);
  const base = document.title.replace(/^\d\d:\d\d · /, '');
  document.title = run ? pomoClock(pomoLeft(run)) + ' · ' + base : base;
}, 1000);

// ---- notes: save a moment after typing stops
const noteTimers = {};
inputs['dash-note'] = (el) => {
  const id = el.dataset.id, w = dashW(id); if (!w) return;
  w.config.text = el.value;
  const st = $(`[data-note-state="${CSS.escape(id)}"]`); if (st) st.textContent = '';
  clearTimeout(noteTimers[id]);
  noteTimers[id] = setTimeout(() => saveNote(id), 700);
};
async function saveNote(id) {
  const w = dashW(id); if (!w) return;
  clearTimeout(noteTimers[id]); delete noteTimers[id];
  try {
    await api('PATCH', 'dash/' + id, { config: { text: w.config.text || '' } });
    const st = $(`[data-note-state="${CSS.escape(id)}"]`); if (st) st.textContent = 'Saved';
  } catch (e) { fail(e); }
}
addEventListener('pagehide', () => Object.keys(noteTimers).forEach((id) => {
  const w = dashW(id); if (!w) return;
  fetch(BASE + 'api.php?route=' + encodeURIComponent('dash/' + id), { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'X-CSRF': CSRF, 'X-HTTP-Method-Override': 'PATCH', 'Content-Type': 'application/json' }, body: JSON.stringify({ config: { text: w.config.text || '' } }) });
}));

// ---- add, edit, size, order, remove
actions['dash-add'] = (el) => openMenu(el, [{ header: 'Add a widget' }, ...DASH_TYPES.map(([value, label, ic, hint]) => ({ label, value, hint, icon: `<span class="ico">${icon(ic, 16)}</span>` }))], (type) => {
  if (['countdown', 'quicklink', 'calendar'].includes(type)) return dashEdit(null, type);
  dashCreate({ type });
});
async function dashCreate(body) {
  try {
    const { widget } = await api('POST', 'dash', body);
    S.dash.push(widget); render();
    $(`.dw[data-wid="${CSS.escape(widget.id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return widget;
  } catch (e) { fail(e); }
}
async function dashPatch(id, body, redraw = true) {
  try {
    const { widget } = await api('PATCH', 'dash/' + id, body);
    const i = S.dash.findIndex((w) => w.id === id);
    if (i >= 0) S.dash[i] = widget;
    if (redraw) dashRedraw(id);
    return widget;
  } catch (e) { fail(e); }
}
actions['dash-edit'] = (el) => { const w = dashW(el.dataset.id); if (w) dashEdit(w, w.type); };
actions['dash-menu'] = (el) => {
  const w = dashW(el.dataset.id); if (!w) return;
  const i = S.dash.indexOf(w);
  const items = [{ label: 'Edit', value: 'edit', icon: `<span class="ico">${icon('edit', 16)}</span>` }];
  if (w.type === 'notes') items.push({ header: 'Color' }, ...NOTE_COLORS.map(([v, l]) => ({ label: l, value: 'c:' + v, checked: (w.config.color || 'butter') === v, icon: `<span class="ico n-${v}"></span>` })));
  items.push({ header: 'Size' }, ...DASH_SIZES.map(([cw, ch, l]) => ({ label: l, hint: cw + ' × ' + ch, value: 's:' + cw + ':' + ch, checked: w.w === cw && w.h === ch })), { sep: true });
  if (i > 0) items.push({ label: 'Move earlier', value: 'up', icon: `<span class="ico">${icon('up', 16)}</span>` });
  if (i < S.dash.length - 1) items.push({ label: 'Move later', value: 'down', icon: `<span class="ico">${icon('down', 16)}</span>` });
  items.push({ label: 'Remove', value: 'remove', danger: true, icon: `<span class="ico">${icon('trash', 16)}</span>` });
  openMenu(el, items, async (v) => {
    const refocus = () => $(`.dw[data-wid="${CSS.escape(w.id)}"] .dw-more`)?.focus({ preventScroll: true });
    if (v === 'edit') return dashEdit(w, w.type);
    if (v.startsWith('c:')) { w.config.color = v.slice(2); dashRedraw(w.id); refocus(); return void dashPatch(w.id, { config: { color: w.config.color } }, false); }
    if (v.startsWith('s:')) { const [, cw, ch] = v.split(':').map(Number); return dashResize(w.id, cw, ch).then(refocus); }
    if (v === 'up' || v === 'down') return dashMove(w.id, v === 'up' ? -1 : 1).then(refocus);
    if (v === 'remove' && await confirmBox('Remove “' + (w.title || DASH_NAME[w.type]) + '”?', w.type === 'notes' ? 'The note inside goes away with it.' : 'You can add it again any time.', 'Remove')) {
      try { await api('DELETE', 'dash/' + w.id); S.dash = S.dash.filter((x) => x.id !== w.id); delete POMO[w.id]; savePomo(); delete CAL[w.id]; render(); } catch (e) { fail(e); }
    }
  });
};
async function dashResize(id, cw, ch) {
  const w = dashW(id); if (!w) return;
  cw = Math.max(1, Math.min(4, cw)); ch = Math.max(1, Math.min(3, ch));
  if (w.w === cw && w.h === ch) return;
  w.w = cw; w.h = ch; dashRedraw(id);
  try { await api('PATCH', 'dash/' + id, { w: cw, h: ch }); } catch (e) { fail(e); }
}
async function dashMove(id, by) {
  const i = S.dash.findIndex((w) => w.id === id), j = i + by;
  if (i < 0 || j < 0 || j >= S.dash.length) return;
  S.dash.splice(j, 0, S.dash.splice(i, 1)[0]);
  render();
  try { await api('PUT', 'dash/order', { ids: S.dash.map((w) => w.id) }); } catch (e) { fail(e); }
}
// Drag the corner to make a widget cover more or fewer cells; arrow keys do the same.
document.addEventListener('pointerdown', (e) => {
  const h = e.target.closest?.('[data-dash-resize]');
  if (!h || e.button) return;
  const id = h.dataset.dashResize, w = dashW(id), card = h.closest('.dw'), grid = $('#dash');
  if (!w || !grid) return;
  e.preventDefault();
  h.setPointerCapture(e.pointerId);
  const cs = getComputedStyle(grid), cols = cs.gridTemplateColumns.split(' ').length;
  const gap = parseFloat(cs.columnGap) || 0, colW = parseFloat(cs.gridTemplateColumns) || 1, rowH = parseFloat(cs.gridAutoRows) || 1;
  const box = card.getBoundingClientRect();
  let cw = w.w, ch = w.h;
  card.classList.add('sizing');
  const move = (ev) => {
    const nw = Math.max(1, Math.min(Math.min(4, cols), Math.round((ev.clientX - box.left + gap) / (colW + gap))));
    const nh = Math.max(1, Math.min(3, Math.round((ev.clientY - box.top + gap) / (rowH + gap))));
    if (nw === cw && nh === ch) return;
    cw = nw; ch = nh;
    card.style.setProperty('--w', cw); card.style.setProperty('--h', ch);
    card.className = card.className.replace(/\bw\d\b/, 'w' + cw).replace(/\bh\d\b/, 'h' + ch);
  };
  const up = () => {
    h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up);
    card.classList.remove('sizing');
    const [ow, oh] = [w.w, w.h];
    if (cw !== ow || ch !== oh) { w.w = -1; dashResize(id, cw, ch); }
  };
  h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
});
document.addEventListener('keydown', (e) => {
  const h = e.target.closest?.('[data-dash-resize]');
  if (!h) return;
  const w = dashW(h.dataset.dashResize); if (!w) return;
  const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key];
  if (!d) return;
  e.preventDefault();
  dashResize(w.id, w.w + d[0], w.h + d[1]).then(() => $(`[data-dash-resize="${CSS.escape(w.id)}"]`)?.focus({ preventScroll: true }));
});

// The form for a new widget or one being changed.
function dashEdit(w, type) {
  const c = w?.config || {}, isNew = !w;
  const f = (label, html, note = '') => `<label class="field"><span>${label}</span>${html}${note ? `<small>${note}</small>` : ''}</label>`;
  const seg = (name, opts, cur) => `<div class="pickrow" role="radiogroup">${opts.map(([v, l]) => `<label class="chip-r"><input type="radio" name="${name}" value="${v}" ${String(cur) === String(v) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
  const pic = (label) => `<div class="field"><span>${label}</span><div class="picrow"><span class="picprev" data-prev>${c.image ? `<img src="${esc(fileUrl(c.image))}" alt="">` : icon('image', 22)}</span>
      <button type="button" class="btn small" data-pick>${icon('up', 15)} Upload</button><button type="button" class="btn small ghost" data-clear ${c.image ? '' : 'hidden'}>Remove</button>
      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden data-file><input type="hidden" name="image" value="${esc(c.image || '')}"></div></div>`;
  let body = f('Name', `<input name="title" value="${esc(w?.title || '')}" maxlength="80" placeholder="${esc(DASH_NAME[type])}" ${type === 'countdown' || type === 'quicklink' ? 'required' : ''} autofocus>`);
  if (type === 'countdown') {
    const [d = '', t = ''] = (c.at || '').split('T');
    body += `<div class="two">${f('Date', `<input type="date" name="d" value="${esc(d)}" required>`)}${f('Time (optional)', `<input type="time" name="t" value="${esc(t === '00:00' ? '' : t)}">`)}</div>
      <div class="field"><span>Count down in</span>${seg('show', [['d', 'Days'], ['dhm', 'Days, hours, minutes'], ['dhms', 'Days, hours, minutes, seconds']], c.show || 'd')}</div>
      ${pic('Icon or photo')}
      <div class="field"><span>Show the picture as</span>${seg('fit', [['icon', 'A small icon'], ['photo', 'A photo behind the countdown']], c.fit || 'icon')}</div>`;
  } else if (type === 'pomodoro') {
    body += `<div class="two">${f('Focus minutes', `<input type="number" name="focus" min="1" max="180" value="${c.focus || 25}" required>`)}${f('Break minutes', `<input type="number" name="break" min="1" max="60" value="${c.break || 5}" required>`)}</div>`;
  } else if (type === 'calendar') {
    body += f('Google Calendar secret address', `<input name="ical" type="url" placeholder="${c.has_ical ? 'Connected. Paste a new address to change it.' : 'https://calendar.google.com/calendar/ical/…/basic.ics'}" ${c.has_ical ? '' : 'required'} autocomplete="off">`,
      'In Google Calendar on a computer: Settings, pick your calendar on the left, then copy “Secret address in iCal format”. Nook only reads it, and keeps the address on the server.')
      + `<div class="field"><span>Show</span>${seg('view', [['day', 'Day'], ['week', 'Week'], ['month', 'Month']], c.view || 'week')}</div>`
      + (c.has_ical ? '<p><button type="button" class="linkbtn" data-disconnect>Disconnect this calendar</button></p>' : '');
  } else if (type === 'notes') {
    body += `<div class="field"><span>Color</span>${seg('color', NOTE_COLORS, c.color || 'butter')}</div>`;
  } else if (type === 'quicklink') {
    body += f('Link', `<input name="url" value="${esc(c.url || '')}" placeholder="https://… or /apps/deadlines/" required maxlength="900" list="dash-apps"><datalist id="dash-apps">${LAB_APPS.map(([l, u]) => `<option value="${u}">${l}</option>`).join('')}</datalist>`, 'A website, or one of your lab apps: ' + LAB_APPS.map(([l, u]) => `<button type="button" class="linkbtn" data-url="${u}" data-name="${l}">${l}</button>`).join(', ') + '.')
      + `<div class="field"><span>Icon</span><div class="icons">${(S.linkIcons || ['globe']).map((n) => `<label class="iconpick" title="${n}"><input type="radio" name="icon" value="${n}" ${(c.icon || 'globe') === n ? 'checked' : ''}><span aria-hidden="true">${icon(n, 20)}</span><span class="vh">${n}</span></label>`).join('')}</div></div>
      ${pic('Or your own picture')}
      <div class="field"><span>Color</span>${seg('color', [...NOTE_COLORS, ['maroon', 'Maroon']], c.color || 'coral')}</div>`;
  } else if (type === 'bigdate') {
    body += `<label class="check"><input type="checkbox" name="seconds" ${c.seconds ? 'checked' : ''}> Show seconds</label><label class="check"><input type="checkbox" name="h24" ${c.h24 ? 'checked' : ''}> 24-hour clock</label>`;
  } else if (type === 'weather') {
    body += '<p>Weather is for New Braunfels and updates every half hour.</p>';
  }
  const d = dialog(`<form class="dashform"><h2>${isNew ? 'Add' : 'Edit'} ${esc(DASH_NAME[type].toLowerCase())}</h2>${body}
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button type="submit" class="btn primary">${isNew ? 'Add widget' : 'Save'}</button></div></form>`);
  const form = $('form', d);
  $('[data-x]', d).onclick = closeDialog;
  $$('[data-url]', d).forEach((b) => { b.onclick = () => { form.url.value = b.dataset.url; if (!form.title.value) form.title.value = b.dataset.name; }; });
  const file = $('[data-file]', d);
  if (file) {
    $('[data-pick]', d).onclick = () => file.click();
    $('[data-clear]', d).onclick = () => { form.image.value = ''; $('[data-prev]', d).innerHTML = icon('image', 22); $('[data-clear]', d).hidden = true; };
    file.onchange = async () => {
      if (!file.files[0]) return;
      const fd = new FormData(); fd.append('file', file.files[0]);
      $('[data-pick]', d).disabled = true;
      try {
        const res = await api('POST', 'uploads', fd);
        form.image.value = res.file.id;
        $('[data-prev]', d).innerHTML = `<img src="${esc(fileUrl(res.file.id))}" alt="">`;
        $('[data-clear]', d).hidden = false;
        if (type === 'countdown' && !c.image) { const r = form.querySelector('input[name=fit][value=photo]'); if (r && file.files[0].size > 150000) r.checked = true; }
      } catch (e) { fail(e); }
      $('[data-pick]', d).disabled = false; file.value = '';
    };
  }
  const dis = $('[data-disconnect]', d);
  if (dis) dis.onclick = async () => { closeDialog(); delete CAL[w.id]; await dashPatch(w.id, { config: { ical: '' } }); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const v = (n) => form.elements[n]?.value ?? '';
    const cfg = {};
    if (type === 'countdown') Object.assign(cfg, { at: v('d') + (v('t') ? 'T' + v('t') : ''), show: v('show'), image: v('image'), fit: v('fit') });
    if (type === 'pomodoro') Object.assign(cfg, { focus: +v('focus'), break: +v('break') });
    if (type === 'calendar') { cfg.view = v('view'); if (v('ical').trim()) cfg.ical = v('ical').trim(); }
    if (type === 'notes') cfg.color = v('color');
    if (type === 'quicklink') Object.assign(cfg, { url: v('url').trim(), icon: v('icon'), image: v('image'), color: v('color') });
    if (type === 'bigdate') Object.assign(cfg, { seconds: form.seconds.checked, h24: form.h24.checked });
    const btn = $('[type=submit]', d); btn.disabled = true;
    try {
      if (isNew) { const { widget } = await api('POST', 'dash', { type, title: v('title').trim(), config: cfg }); S.dash.push(widget); closeDialog(); render(); }
      else {
        const { widget } = await api('PATCH', 'dash/' + w.id, { title: v('title').trim(), config: cfg });
        S.dash[S.dash.findIndex((x) => x.id === w.id)] = widget;
        if (type === 'calendar') delete CAL[w.id];
        if (type === 'pomodoro') { const p = pomo(widget); if (!p.running) p.left = null; savePomo(); }
        closeDialog(); dashRedraw(w.id);
      }
    } catch (err) { btn.disabled = false; fail(err); }
  };
}

// ---------------------------------------------------------------- profile photo and dark mode
actions['profile'] = (el) => {
  const me = person(S.me), other = S.people.find((p) => !p.bot && p.id !== S.me);
  openMenu(el, [{ header: me?.name || '' }, { label: me?.photo ? 'Change profile photo' : 'Upload a profile photo', value: 'up', icon: `<span class="ico">${icon('camera', 16)}</span>` },
    ...(me?.photo ? [{ label: 'Remove photo', value: 'rm', icon: `<span class="ico">${icon('trash', 16)}</span>` }] : []),
    ...(other ? [{ sep: true }, { label: 'Switch to ' + other.name, value: 'sw', icon: avatar(other.id, 'sm') }] : [])], async (v) => {
    if (v === 'sw') return setMe(other.id);
    if (v === 'rm') { try { S.people = (await api('DELETE', 'photo')).people; render(); } catch (e) { fail(e); } return; }
    const inp = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' });
    inp.onchange = async () => {
      if (!inp.files[0]) return;
      const fd = new FormData(); fd.append('file', inp.files[0]);
      try { S.people = (await api('POST', 'photo', fd)).people; render(); toast('Looking good.'); } catch (e) { fail(e); }
    };
    inp.click();
  });
};
const isDark = () => document.documentElement.dataset.theme === 'dark';
actions['theme'] = () => {
  S.ui.theme = isDark() ? 'light' : 'dark'; saveUi();
  document.documentElement.dataset.theme = S.ui.theme;
  render();
  $('[data-a="theme"]')?.focus({ preventScroll: true });
};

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
  const q = S.home?.quote;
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
      <div class="ph-actions">
        <button type="button" class="ib soft" data-a="bell" aria-label="Notifications" data-tip="Notifications">${icon('bell', 20)}${hasUnread() ? '<span class="dot" aria-label="New activity"></span>' : ''}</button>
        <span class="gap"></span>
        <button type="button" class="btn primary" data-a="new-task">${icon('plus', 18)} New task</button>
      </div></header>
    ${dashSection()}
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
  const key = v.scope || '';
  const { sort, columns, subs, mode, ...filters } = v.filters;
  const base = key ? LIST_F : DEFAULT_F;
  setSc({ filters: { ...base, ...filters }, sort: sort || { key: 'due', dir: 1 }, cols: columns || null, subs: !!subs, view: v.id }, key);
  if (!key) { if (mode) { S.ui.evMode = mode; saveUi(); } return go('#/everything'); }
  const id = key.split(':')[1];
  go('#/list/' + id + '/' + (mode || S.route.view || list(id)?.default_view || 'list'));
};
actions['view-all'] = () => { setSc({ filters: { ...LIST_F }, sort: { key: 'due', dir: 1 }, cols: null, subs: false, view: null }); render(); };

// ---------------------------------------------------------------- Everything
const DD = {
  who: [() => label('assignee'), [['', 'Anyone'], ['me', 'Me'], ['chachi', 'Chachi'], ['emily', 'Emily'], ['bot', 'Nook Bot'], ['none', 'Nobody']]],
  space: [() => label('space'), () => [['', 'All'], ...S.spaces.map((s) => [s.id, s.name])]],
  status: [() => label('status'), () => [['open', 'Not done'], ...statusUnion(S.lists.map((l) => l.id)).map((u) => [u.key, u.name]), ['all', 'Any']]],
  due: [() => label('due'), [['', 'Any'], ['overdue', 'Overdue'], ['today', 'Today'], ['week', 'Next 7 days'], ['later', 'Later'], ['none', 'No date']]],
  priority: [() => label('priority'), [['', 'Any'], ['urgent_high', 'Urgent & high'], ['urgent', 'Urgent'], ['high', 'High'], ['none', 'None']]],
  group: ['Group', () => [...fieldDefs().filter((d) => d.key !== 'title' && d.key !== 'cover' && (!scopeKey() || d.key !== 'list')).map((d) => [d.key, d.label]), ['none', 'No groups']]],
};
const ddName = (k) => (typeof DD[k][0] === 'function' ? DD[k][0]() : DD[k][0]);
// Tasks Everything shows: all of them, minus the lists someone hid from Everything.
const evTasks = () => S.tasks.filter((t) => !list(t.list_id)?.hide_everything);
const ddOpts = (k) => (typeof DD[k][1] === 'function' ? DD[k][1]() : DD[k][1]);
const filterCount = (f, base = DEFAULT_F) => Object.keys(base).filter((k) => k !== 'group' && (f[k] || '') !== (base[k] || '')).length + (f.rules?.length || 0);
const scopeViews = (key) => S.views.filter((v) => (v.scope || '') === key);
// The tab bar of saved views plus the Filter, Group, Sort, Columns and Subtasks tools, for Everything or a list.
function viewBar(st, { mode, everything }) {
  const f = st.filters;
  const n = filterCount(f, st.base);
  const active = S.views.find((v) => v.id === st.view);
  const sortDef = fieldDef(st.sort.key);
  const vs = scopeViews(st.key);
  const lock = (v) => (v.owner ? `<span class="vlock" title="Only you can see this view">${icon('lock', 13, 2.2)}<span class="sr">(only you)</span></span>` : '');
  return `<div class="tabs" role="tablist" aria-label="Saved views">
      ${everything ? '' : `<button type="button" class="tab" role="tab" aria-selected="${!active}" data-a="view-all">All tasks</button>`}
      ${vs.map((v) => `<button type="button" class="tab" role="tab" aria-selected="${st.view === v.id}" data-a="apply-view" data-id="${esc(v.id)}">${lock(v)}${esc(v.name)}${v.pinned ? '<span class="pinned" title="Pinned to Home"></span>' : ''}</button>`).join('')}
      <div class="tab-tools">
        <button type="button" class="tool${n ? ' changed' : ''}" data-a="filters" aria-expanded="${S.ui.filterOpen}" aria-controls="filters">${icon('filter', 16)}Filter${n ? ` <b>${n}</b>` : ''}</button>
        <button type="button" class="tool" data-a="dd" data-f="group" aria-haspopup="menu">${icon('list', 16)}Group <b>${esc((ddOpts('group').find(([v]) => v === (f.group || st.base.group)) || ['', 'None'])[1])}</b></button>
        <button type="button" class="tool" data-a="sort-menu" aria-haspopup="menu">${icon('down', 16)}Sort <b>${esc(sortDef?.label || label('due'))}${st.sort.dir < 0 ? ', reversed' : ''}</b></button>
        ${mode === 'list' ? `<button type="button" class="tool" data-a="cols-menu" aria-haspopup="menu">${icon('eye', 16)}Columns</button>
        <button type="button" class="tool" data-a="subs-toggle" aria-pressed="${!!st.subs}">${icon('sub', 16)}Subtasks</button>` : ''}
        <button type="button" class="tool" data-a="${everything ? 'fields' : 'list-fields'}">${icon('edit', 16)}Fields</button>
        ${everything ? viewIcons(mode, 'everything') : ''}
        ${active ? `${everything ? `<button type="button" class="tool" data-a="pin-view" aria-pressed="${!!active.pinned}">${icon('pin', 16)}${active.pinned ? 'Unpin from Home' : 'Pin to Home'}</button>` : ''}<button type="button" class="ib" data-a="view-more" aria-label="Edit this view" data-tip="Edit view" data-tip-left>${icon('edit', 18)}</button>`
    : `<button type="button" class="tool${n ? ' save' : ''}" data-a="save-view">${icon(n ? 'check' : 'plus', 16)}Save view</button>`}
      </div>
    </div>
    <div class="filters" id="filters" ${S.ui.filterOpen ? '' : 'hidden'}>
      <label class="search-in">${icon('search', 16)}<input type="search" placeholder="Filter by name" aria-label="Filter by name" value="${esc(f.q)}" data-in="fq" data-k="fq"></label>
      ${Object.keys(DD).filter((k) => k !== 'group' && (everything || k !== 'space')).map((k) => { const cur = ddOpts(k).find(([v]) => v === (f[k] || '')) || ddOpts(k)[0]; return `<button type="button" class="dd ${(f[k] || '') !== (st.base[k] || '') ? 'changed' : ''}" data-a="dd" data-f="${k}" aria-haspopup="menu">${esc(ddName(k))} <b>${esc(cur[1])}</b>${icon('chev', 14)}</button>`; }).join('')}
      ${(f.rules || []).map((r, i) => `<span class="rule"><button type="button" class="dd changed" data-a="rule-edit" data-i="${i}">${esc(ruleText(r))}</button><button type="button" class="rule-x" data-a="rule-del" data-i="${i}" aria-label="Remove filter: ${esc(ruleText(r))}">${icon('x', 14, 2.4)}</button></span>`).join('')}
      <button type="button" class="dd" data-a="rule-edit" data-i="-1">${icon('plus', 14, 2.4)}Add filter</button>
      ${n ? '<button type="button" class="btn ghost" data-a="reset-filters">Reset</button>' : ''}
    </div>`;
}
function screenEverything() {
  const st = sc('');
  const f = st.filters;
  const mode = S.ui.evMode;
  const base = evTasks();
  const tasks = sortTasks(filterTasks(f, base), st.sort);
  const hidden = S.lists.filter((l) => l.hide_everything);
  const addFor = (g) => (f.group === 'due' && g.key === 'today' ? addTaskRow(`data-due="${S.today}"`) : f.group === 'due' && g.key === 'week' ? addTaskRow(`data-due="${addDays(S.today, 1)}"`)
    : f.group === 'status' && g.key !== 'done' ? addTaskRow(`data-status="${esc(g.key)}"`) : f.group === 'assignee' && g.key ? addTaskRow(`data-who="${esc(g.key)}"`) : '');
  const open = base.filter((t) => t.status !== 'done');
  const whoOn = (id) => f.who === id || (f.who === 'me' && id === S.me);
  const cols = colsNow();
  let body;
  if (mode === 'gallery') body = tasks.length ? galleryHtml(tasks) : '';
  else if (mode === 'kanban') body = boardHtml(sortTasks(filterTasks({ ...f, status: f.status === 'open' ? 'all' : f.status }, base), st.sort));
  else body = `${rowsOpen(cols)}${rowHead(cols)}${groupTasks(tasks, f.group).map((g) => `${g.name ? groupHead(g) : ''}${g.tasks.map((t) => rowHtml(t, { cols })).join('')}${addFor(g)}`).join('')}</div>`;
  if (!tasks.length && mode !== 'kanban') body = `<p class="empty">${S.tasks.length ? 'No tasks match these filters.' : 'No tasks yet. Add one with the plus button.'}</p>`;
  const main = `
    <header class="ph"><div><h1>Everything</h1><p class="sub">${open.length} open task${open.length === 1 ? '' : 's'} across ${S.spaces.length} space${S.spaces.length === 1 ? '' : 's'}${hidden.length ? ` · <button type="button" class="linkbtn subtle" data-a="hidden-lists" aria-haspopup="menu">${hidden.length} list${hidden.length === 1 ? '' : 's'} hidden</button>` : ''}</p></div>
      <div class="ph-actions">
        <span class="who-f" role="group" aria-label="Show one person’s tasks">${S.people.map((p) => `<button type="button" class="who-b" data-a="who-toggle" data-v="${esc(p.id)}" aria-pressed="${whoOn(p.id)}" aria-label="${esc(p.name)}’s tasks" data-tip="${esc(p.name)}">${avatar(p.id)}</button>`).join('')}</span>
        <span class="gap"></span><button type="button" class="btn primary" data-a="new-task">${icon('plus', 18)} New task</button>
      </div></header>
    ${viewBar(st, { mode, everything: true })}
    ${body}`;
  return { main, panel: detailsPanel() ?? '', title: 'Everything' };
}
actions['hidden-lists'] = (el) => openMenu(el, [{ header: 'Hidden from Everything. Pick one to show it again.' }, ...S.lists.filter((l) => l.hide_everything).map((l) => ({ label: l.name, value: l.id, hint: space(l.space_id)?.name }))], async (id) => {
  try { const { list: n } = await api('PATCH', 'lists/' + id, { hide_everything: false }); Object.assign(list(id), n); render(); toast('“' + n.name + '” shows in Everything again'); } catch (e) { fail(e); }
});
const setFilters = (patch) => { setSc({ filters: { ...sc().filters, ...patch }, view: null }); };
actions['sort-menu'] = (el) => {
  const s = sc().sort;
  const keys0 = S.route.name === 'list' ? ['title', ...layoutOf(list(S.route.id)), 'created_at', 'updated_at'] : fieldDefs().map((d) => d.key);
  openMenu(el, [...keys0.filter((k) => fieldDef(k)).map((k) => ({ label: label(k), value: k, checked: s.key === k })), { sep: true }, { label: 'Ascending', value: '@1', checked: s.dir > 0 }, { label: 'Descending', value: '@-1', checked: s.dir < 0 }], (v) => {
    setSc({ sort: v.startsWith('@') ? { ...s, dir: +v.slice(1) } : { key: v, dir: s.dir } });
    render(); $('[data-a="sort-menu"]')?.focus();
  }, { search: 'Find a field' });
};
// Show or hide columns. The menu stays open so you can tick several.
actions['cols-menu'] = (el) => {
  const on = colsNow();
  openMenu(el, [{ header: 'Columns to show' }, ...colChoices().map((k) => ({ label: label(k), value: k, checked: on.includes(k) }))], (k) => {
    const next = on.includes(k) ? on.filter((x) => x !== k) : colChoices().filter((x) => x === k || on.includes(x));
    setSc({ cols: next });
    render();
    const b = $('[data-a="cols-menu"]');
    if (b) actions['cols-menu'](b);
  }, { search: 'Find a field' });
};
actions['subs-toggle'] = () => { const v = !sc().subs; setSc({ subs: v }); if (!v) S.openSubs.clear(); render(); $('[data-a="subs-toggle"]')?.focus(); };
actions['rule-del'] = (el) => { const rules = [...(sc().filters.rules || [])]; rules.splice(+el.dataset.i, 1); setFilters({ rules }); render(); };
// Add or edit one filter rule: a field, how to compare, and a value.
actions['rule-edit'] = (el) => {
  const i = +el.dataset.i;
  const r = { ...(i >= 0 ? sc().filters.rules[i] : { f: 'title', op: 'contains', v: '' }) };
  const inList = S.route.name === 'list';
  const defs = fieldDefs().filter((d) => !inList || ['title', 'created_at', 'updated_at', ...layoutOf(list(S.route.id))].includes(d.key));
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
    const rules = [...(sc().filters.rules || [])];
    if (i >= 0) rules[i] = r; else rules.push(r);
    setFilters({ rules });
    S.ui.filterOpen = true;
    closeDialog(); saveUi(); render();
  };
  draw();
  form.f.focus();
};
actions.fields = () => fieldsManager();
actions['who-toggle'] = (el) => { const id = el.dataset.v; const f = sc().filters; const on = f.who === id || (f.who === 'me' && id === S.me); setFilters({ who: on ? '' : id }); render(); $(`[data-a="who-toggle"][data-v="${id}"]`)?.focus(); };
actions.filters = () => { S.ui.filterOpen = !S.ui.filterOpen; saveUi(); render(); if (S.ui.filterOpen) $('[data-k="fq"]')?.focus(); };
actions['reset-filters'] = () => { setSc({ filters: { ...sc().base }, view: null }); render(); };
actions.dd = (el) => {
  const k = el.dataset.f;
  const f = sc().filters;
  openMenu(el, ddOpts(k).map(([v, l]) => ({ label: l, value: v, checked: (f[k] || (k === 'group' ? sc().base.group : '')) === v })), (v) => {
    setFilters({ [k]: v });
    render();
    $(`[data-a="dd"][data-f="${k}"]`)?.focus();
  });
};
let fqTimer;
inputs.fq = (el) => { clearTimeout(fqTimer); fqTimer = setTimeout(() => { setFilters({ q: el.value }); render(); }, 200); };
// What a saved view keeps: filters that differ from the place's defaults, sort, columns, subtasks and layout.
function viewFilters() {
  const st = sc();
  const o = Object.fromEntries(Object.entries(st.filters).filter(([k, v]) => v && v !== (st.base[k] || '') && !(Array.isArray(v) && !v.length)));
  if (st.filters.group !== st.base.group) o.group = st.filters.group || st.base.group;
  if (st.sort.key !== 'due' || st.sort.dir !== 1) o.sort = st.sort;
  if (st.cols) o.columns = st.cols;
  if (st.subs) o.subs = true;
  o.mode = st.key ? (S.route.view || 'list') : S.ui.evMode;
  return o;
}
function saveViewDialog({ pinned = false } = {}) {
  return new Promise((resolve) => {
    const where = scopeKey() ? 'a tab on this list' : 'a tab on Everything';
    const d = dialog(`<form><h2>${pinned ? 'Pin to Home' : 'Save this view'}</h2><p>Keeps the filters, sort, columns and layout you have now as ${where}.</p>
      <label class="field"><span>Name</span><input name="name" required maxlength="40" autofocus placeholder="e.g. Launch week"></label>
      <fieldset class="field pick"><legend>Who can see it</legend><div class="kinds">
        <label class="kind"><input type="radio" name="who" value="both" checked><span><b>Me and ${esc(firstName(S.me === 'chachi' ? 'emily' : 'chachi'))}</b><small>Shows for both of you</small></span></label>
        <label class="kind"><input type="radio" name="who" value="me"><span><b>Just me</b><small>Only you see this tab</small></span></label></div></fieldset>
      <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Save view</button></div></form>`);
    $('[data-x]', d).onclick = () => { closeDialog(); resolve(null); };
    $('form', d).onsubmit = (e) => { e.preventDefault(); const f = e.target; closeDialog(); resolve({ name: f.name.value.trim(), private: f.who.value === 'me' }); };
  });
}
actions['save-view'] = async (el, e, opts = {}) => {
  const a = await saveViewDialog(opts);
  if (!a?.name) return;
  try {
    const before = new Set(S.views.map((v) => v.id));
    S.views = (await api('POST', 'views', { ...a, scope: scopeKey(), filters: viewFilters(), pinned: !!opts.pinned })).views;
    setSc({ view: S.views.find((v) => !before.has(v.id))?.id || null });
    render(); toast('Saved “' + a.name + '”');
  } catch (err) { fail(err); }
};
actions['pin-view'] = async (el) => {
  const v = S.views.find((x) => x.id === sc().view);
  if (!v) return actions['save-view'](el, null, { pinned: true });
  try { S.views = (await api('POST', 'views', { id: v.id, pinned: !v.pinned })).views; render(); } catch (e) { fail(e); }
};
actions['view-more'] = (el) => {
  const v = S.views.find((x) => x.id === sc().view);
  if (!v) return;
  const other = firstName(S.me === 'chachi' ? 'emily' : 'chachi');
  openMenu(el, [{ label: 'Rename', value: 'rename' }, { label: 'Save current filters to this view', value: 'update' },
    v.owner ? { label: 'Share with ' + other, value: 'share', hint: 'Both of you will see this tab' } : { label: 'Make it just mine', value: 'private', hint: other + ' won’t see this tab' },
    { sep: true }, { label: 'Delete view', value: 'delete', danger: true }], async (a) => {
    try {
      if (a === 'rename') { const n = await ask('Rename view', 'Name', v.name); if (n) S.views = (await api('POST', 'views', { id: v.id, name: n })).views; }
      if (a === 'update') { S.views = (await api('POST', 'views', { id: v.id, filters: viewFilters() })).views; toast('Updated “' + v.name + '”'); }
      if (a === 'share' || a === 'private') { S.views = (await api('POST', 'views', { id: v.id, private: a === 'private' })).views; toast(a === 'share' ? 'Shared with ' + other : 'Only you can see “' + v.name + '” now'); }
      if (a === 'delete' && await confirmBox('Delete “' + v.name + '”?', 'The tasks stay; only this saved tab goes away.')) { S.views = (await api('POST', 'views', { id: v.id, delete: true })).views; setSc({ view: null }); S.widgets = S.widgets.filter((x) => x !== v.id); }
      render();
    } catch (e) { fail(e); }
  });
};

// ---------------------------------------------------------------- Space
const VIEW_NAME = { list: 'List', gallery: 'Gallery', kanban: 'Kanban' };
const pick3 = (v, d) => (['list', 'gallery', 'kanban'].includes(v) ? v : ['list', 'gallery', 'kanban'].includes(d) ? d : 'list');
function listCard(l) {
  const s = space(l.space_id);
  const ts = S.tasks.filter((t) => t.list_id === l.id), done = ts.filter((t) => t.status === 'done').length;
  const who = [...new Set(ts.filter((t) => t.status !== 'done').map((t) => t.assignee).filter(Boolean))];
  return `<a class="list-card c-${cn(s?.color)}" href="#/list/${esc(l.id)}"><span class="lc-k">${icon('list', 16)}List</span><b>${esc(l.name)}</b>${l.note ? `<small>${esc(l.note)}</small>` : ''}
    <small>${ts.length - done} open · ${done} done</small><div class="progress"><i style="width:${ts.length ? done / ts.length * 100 : 0}%"></i></div>${who.length ? `<span class="avs">${who.map((p) => avatar(p, 'sm')).join('')}</span>` : ''}</a>`;
}
function projectCard(p) {
  const ls = listsOfProject(p), ts = tasksOfProject(p), done = ts.filter((t) => t.status === 'done').length;
  return `<a class="list-card c-${cn(space(p.space_id)?.color)}" href="#/project/${esc(p.id)}"><span class="lc-k">${icon('layers', 16)}Project</span><b>${esc(p.name)}</b>
    <small>${ls.length} list${ls.length === 1 ? '' : 's'} · ${ts.length - done} open task${ts.length - done === 1 ? '' : 's'}</small><div class="progress"><i style="width:${ts.length ? done / ts.length * 100 : 0}%"></i></div></a>`;
}
function folderCard(f) {
  const ps = projectsOfFolder(f), ls = listsOfFolder(f), ds = docsOfFolder(f);
  const bits = [[ps.length, 'project'], [ls.length, 'list'], [ds.length, 'doc']].filter(([n]) => n).map(([n, w]) => n + ' ' + w + (n === 1 ? '' : 's'));
  return `<a class="list-card c-${cn(space(f.space_id)?.color)}" href="#/folder/${esc(f.id)}"><span class="lc-k">${icon('folder', 16)}Folder</span><b>${esc(f.name)}</b><small>${esc(bits.join(', ') || 'Empty')}</small></a>`;
}
function docCard(d) {
  return `<a class="list-card c-maroon" href="#/docs/${esc(d.id)}"><span class="lc-k">${icon('doc', 16)}Doc</span><b>${esc(d.title)}</b><small>Edited ${esc(ago(d.updated_at))}${d.updated_by ? ' by ' + esc(firstName(d.updated_by)) : ''}</small></a>`;
}
const cardsOr = (html, none) => (html ? `<div class="cards">${html}</div>` : `<p class="muted" style="margin:0">${none}</p>`);
const docChips = (docs, attrs) => `<div class="chips" style="margin:0">${docs.map((d) => `<a class="chip" href="#/docs/${esc(d.id)}">${icon('doc', 16)}${esc(d.title)}</a>`).join('')}<button type="button" class="chip dashed-chip" data-a="new-doc" ${attrs}>${icon('plus', 16)} New doc</button></div>`;
const kanbanOf = (tasks) => boardHtml(sortTasks(tasks, S.ui.sort));
const comingPanel = (open) => detailsPanel() ?? panelShell('Coming up', comingUp(open, 14));
function placeHeader(title, sub, kind, x, view, extra) {
  return `<header class="ph"><div><h1>${esc(title)}</h1><p class="sub">${sub}</p></div>
    <div class="ph-actions">${viewIcons(view, kind + ':' + x.id)}${kind !== 'space' ? favBtn(kind, x.id) : ''}<button type="button" class="ib" data-a="${kind}-more" data-id="${esc(x.id)}" aria-label="${esc(title)} options" data-tip="Options">${icon('more', 20)}</button>
      <button type="button" class="btn" data-a="${kind}-add" data-id="${esc(x.id)}" aria-haspopup="menu">${icon('plus', 16)} New</button>${extra || ''}<span class="gap"></span>${newTaskBtn()}</div></header>`;
}
// ---------------------------------------------------------------- Space, folder and project pages (list, gallery, kanban)
function screenSpace(r) {
  const s = space(r.id);
  if (!s) return { main: '<p class="empty">That space doesn’t exist. <a href="#/home">Go home</a></p>', panel: null };
  if (s.kind === 'clients') return screenClients(s, r);
  const view = pick3(r.view, s.default_view);
  const tasks = S.tasks.filter((t) => t.space_id === s.id);
  const open = tasks.filter((t) => t.status !== 'done');
  const folders = S.folders.filter((f) => f.space_id === s.id);
  const projects = rootProjects(s.id), lists = rootLists(s.id), docs = rootDocs(s.id);
  const all = S.lists.filter((l) => l.space_id === s.id);
  let body;
  if (view === 'kanban') body = kanbanOf(tasks);
  else if (view === 'gallery') body = cardsOr(folders.map(folderCard).join('') + projects.map(projectCard).join('') + docs.map(docCard).join(''), 'No folders or docs here yet.');
  else {
    body = `${projects.length ? `<h2 class="folder-h">Projects</h2><div class="cards">${projects.map(projectCard).join('')}</div>` : ''}
    ${lists.length ? `<h2 class="folder-h">Lists</h2><div class="cards">${lists.map(listCard).join('')}</div>` : ''}
    ${folders.map((f) => `<div class="folder-row"><h2 class="folder-h"><a href="#/folder/${esc(f.id)}">${icon('folder', 16)}${esc(f.name)}</a></h2>
      <button type="button" class="btn ghost small" data-a="folder-add" data-id="${esc(f.id)}" aria-haspopup="menu">${icon('plus', 14)} Add</button>
      <button type="button" class="ib" data-a="folder-more" data-id="${esc(f.id)}" aria-label="${esc(f.name)} options" data-tip="Folder options">${icon('more', 18)}</button></div>
      ${cardsOr(projectsOfFolder(f).map(projectCard).join('') + listsOfFolder(f).map(listCard).join('') + docsOfFolder(f).map(docCard).join(''), 'Nothing in this folder yet.')}`).join('')}
    ${!all.length && !folders.length && !projects.length ? '<p class="empty">Nothing here yet. Add a folder, project or list.</p>' : ''}
    <h2 class="folder-h">Docs</h2>${docChips(docs, `data-space="${esc(s.id)}"`)}`;
  }
  const sub = `${folders.length} folder${folders.length === 1 ? '' : 's'} · ${all.length} list${all.length === 1 ? '' : 's'} · ${open.length} open task${open.length === 1 ? '' : 's'}`;
  const maxP = Math.max(1, ...S.people.map((p) => open.filter((t) => t.assignee === p.id).length));
  const panel = detailsPanel() ?? panelShell('Coming up', comingUp(open, 14) + `<div class="panel-section" style="margin-top:18px"><h2 class="sec" style="margin-bottom:12px">Who’s on what</h2>${S.people.map((p) => { const c = open.filter((t) => t.assignee === p.id).length; return `<div class="person-row c-${{ chachi: 'coral', emily: 'sage', bot: 'tan' }[p.id]}">${avatar(p.id, 'lg')}<span><span class="pr-name">${esc(p.name)}</span><small>${c} open here</small></span><span class="mini" style="width:${Math.max(6, c / maxP * 24)}px"></span></div>`; }).join('')}</div>`);
  return { main: placeHeader(s.name, sub, 'space', s, view) + body, panel, title: s.name };
}
function screenFolder(r) {
  const f = folder(r.id);
  if (!f) return { main: '<p class="empty">That folder doesn’t exist any more. <a href="#/home">Go home</a></p>', panel: null };
  const s = space(f.space_id);
  if (s?.kind === 'clients') return screenBranch(f, s, r);
  const view = pick3(r.view, f.default_view);
  const ps = projectsOfFolder(f), ls = listsOfFolder(f), ds = docsOfFolder(f), tasks = tasksOfFolder(f);
  let body;
  if (view === 'kanban') body = kanbanOf(tasks);
  else if (view === 'gallery') body = cardsOr(ps.map(projectCard).join('') + ls.map(listCard).join('') + ds.map(docCard).join(''), 'Nothing in this folder yet. Use New to add a project, list or doc.');
  else {
    body = `${ps.map((p) => `<div class="folder-row"><h2 class="folder-h"><a href="#/project/${esc(p.id)}">${icon('layers', 16)}${esc(p.name)}</a></h2>
      <button type="button" class="btn ghost small" data-a="project-add" data-id="${esc(p.id)}" aria-haspopup="menu">${icon('plus', 14)} Add</button>
      <button type="button" class="ib" data-a="project-more" data-id="${esc(p.id)}" aria-label="${esc(p.name)} options" data-tip="Project options">${icon('more', 18)}</button></div>
      ${cardsOr(listsOfProject(p).map(listCard).join('') + docsOfProject(p).map(docCard).join(''), 'No lists in this project yet.')}`).join('')}
    ${ls.length ? `<h2 class="folder-h">Lists</h2><div class="cards">${ls.map(listCard).join('')}</div>` : ''}
    ${!ps.length && !ls.length ? '<p class="empty">No projects or lists here yet. Use New to add one.</p>' : ''}
    <h2 class="folder-h">Docs</h2>${docChips(ds, `data-folder="${esc(f.id)}"`)}`;
  }
  const sub = `<a href="#/space/${esc(s?.id)}">${esc(s?.name)}</a> · ${ps.length} project${ps.length === 1 ? '' : 's'} · ${ls.length} list${ls.length === 1 ? '' : 's'} · ${ds.length} doc${ds.length === 1 ? '' : 's'}`;
  return { main: placeHeader(f.name, sub, 'folder', f, view) + body, panel: comingPanel(tasks.filter((t) => t.status !== 'done')), title: f.name };
}
function screenProject(r) {
  const p = project(r.id);
  if (!p) return { main: '<p class="empty">That project doesn’t exist any more. <a href="#/home">Go home</a></p>', panel: null };
  const s = space(p.space_id), f = p.folder_id && folder(p.folder_id);
  const view = pick3(r.view, p.default_view);
  const ls = listsOfProject(p), ds = docsOfProject(p), tasks = tasksOfProject(p);
  let body;
  if (view === 'kanban') body = kanbanOf(tasks);
  else if (view === 'gallery') body = cardsOr(ls.map(listCard).join('') + ds.map(docCard).join(''), 'No lists or docs in this project yet. Use New to add one.');
  else {
    body = `${cardsOr(ls.map(listCard).join(''), 'No lists in this project yet. Use New to add one.')}
      <h2 class="folder-h">Docs</h2>${docChips(ds, `data-project="${esc(p.id)}"`)}
      ${tasks.length ? `<h2 class="folder-h">Tasks</h2>${rowsOpen(DEF_COLS)}${rowHead(DEF_COLS)}${ls.map((l) => { const ts = sortTasks(tasks.filter((t) => t.list_id === l.id && t.status !== 'done'), S.ui.sort); return ts.length ? groupHead({ name: l.name, cls: 'c-' + cn(s?.color), tasks: ts }) + ts.map((t) => rowHtml(t, { path: false, cols: DEF_COLS })).join('') : ''; }).join('')}</div>` : ''}`;
  }
  const sub = `<a href="#/space/${esc(s?.id)}">${esc(s?.name)}</a>${f ? ` › <a href="#/folder/${esc(f.id)}">${esc(f.name)}</a>` : ''} · ${ls.length} list${ls.length === 1 ? '' : 's'} · ${ds.length} doc${ds.length === 1 ? '' : 's'}`;
  return { main: placeHeader(p.name, sub, 'project', p, view) + body, panel: comingPanel(tasks.filter((t) => t.status !== 'done')), title: p.name };
}
// Where a new list (or a moved one) can go in a space: the space itself, a folder, or a project.
function placesIn(spaceId) {
  return [{ v: '', label: 'Straight in ' + (space(spaceId)?.name || 'the space') },
    ...S.folders.filter((f) => f.space_id === spaceId).map((f) => ({ v: 'f:' + f.name, label: f.name, ic: 'folder' })),
    ...S.projects.filter((p) => p.space_id === spaceId).map((p) => ({ v: 'p:' + p.id, label: (p.folder_id && folder(p.folder_id) ? folder(p.folder_id).name + ' › ' : '') + p.name, ic: 'layers' }))];
}
const placeBody = (v) => (v.startsWith('p:') ? { project_id: v.slice(2) } : { project_id: '', folder: v.startsWith('f:') ? v.slice(2) : '' });
function newListDialog(spaceId, folderName, projectId) {
  const sp = space(spaceId);
  const at = projectId ? 'p:' + projectId : folderName ? 'f:' + folderName : '';
  const tpl = S.templates.length ? `<label class="field"><span>Fields</span><select name="tpl"><option value="">The usual fields</option>${S.templates.map((t) => `<option value="${esc(t.id)}">Template: ${esc(t.name)}</option>`).join('')}</select></label>` : '';
  const d = dialog(`<form><h2>New list in ${esc(sp?.name || 'this space')}</h2><label class="field"><span>Name</span><input name="name" required maxlength="80" autofocus placeholder="e.g. Spring workshop"></label>
    <label class="field"><span>Where</span><select name="at">${placesIn(spaceId).map((x) => `<option value="${esc(x.v)}" ${x.v === at ? 'selected' : ''}>${x.ic === 'layers' ? 'Project: ' : x.ic ? 'Folder: ' : ''}${esc(x.label)}</option>`).join('')}</select></label>
    ${tpl}<label class="field"><span>Note <small>(optional)</small></span><input name="note" maxlength="160" placeholder="e.g. cart opens Mar 2, closes Mar 9"></label>
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Make list</button></div></form>`);
  $('[data-x]', d).onclick = closeDialog;
  $('form', d).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const t = f.tpl && S.templates.find((x) => x.id === f.tpl.value);
    try {
      const { list: l } = await api('POST', 'lists', { space: spaceId, name: f.name.value, note: f.note.value, ...placeBody(f.at.value), ...(t ? { fields: t.fields } : {}) });
      S.lists.push(l); openSpace(spaceId); closeDialog(); go('#/list/' + l.id);
    } catch (err) { fail(err); }
  };
}
actions['new-list'] = (el) => newListDialog(el.dataset.space, el.dataset.folder || '', el.dataset.project || '');
actions['new-folder'] = (el) => newFolder(el.dataset.space);

// ---------------------------------------------------------------- List (list, gallery, kanban)
function screenList(r) {
  const l = list(r.id);
  if (!l) return { main: '<p class="empty">That list doesn’t exist any more. <a href="#/home">Go home</a></p>', panel: null };
  if (S.ui.lastList !== l.id) { S.ui.lastList = l.id; saveUi(); }
  const view = pick3(r.view, l.default_view);
  const s = space(l.space_id);
  const st = sc();
  const all = S.tasks.filter((t) => t.list_id === l.id);
  const done = all.filter((t) => t.status === 'done').length;
  const shown = sortTasks(filterTasks(st.filters, all), st.sort);
  const ordered = [...shown.filter((t) => t.status !== 'done'), ...shown.filter((t) => t.status === 'done')];
  const members = [...new Set(all.map((t) => t.assignee).filter(Boolean))];
  const ld = l.doc_id && doc(l.doc_id);
  const br = s?.kind === 'clients' ? branchOf(l) : null;
  const cs = br ? s : null;
  const stage = br && stageOf(l);
  const cols = colsNow();
  const addrow = `<label class="addrow">${icon('plus', 18)}<span class="sr">Add a task to ${esc(l.name)}</span><input placeholder="Add task" data-key="addrow" data-k="addrow" maxlength="200"></label>`;
  let body;
  if (view === 'gallery') body = galleryHtml(ordered);
  else if (view === 'kanban') body = boardHtml(shown);
  else body = `${rowsOpen(cols)}${rowHead(cols)}${groupTasks(ordered, st.filters.group).map((g) => `${g.name ? groupHead(g) : ''}${g.tasks.map((t) => rowHtml(t, { path: false, cols })).join('')}`).join('')}
    ${all.length && !shown.length ? '<p class="empty" style="margin:16px 0">No tasks match these filters.</p>' : ''}${addrow}</div>`;
  const f = folderOfList(l), p = inProject(l) && project(l.project_id);
  const crumbs = [`<a href="#/space/${esc(s?.id)}">${esc(s?.name)}</a>`, f ? `<a href="#/folder/${esc(f.id)}">${br ? icon('branch', 14) + ' ' : ''}${esc(f.name)}</a>` : l.folder ? esc(l.folder) : '', p ? `<a href="#/project/${esc(p.id)}">${esc(p.name)}</a>` : ''].filter(Boolean).join(' › ');
  const main = `
    <header class="ph"><div><h1>${esc(l.name)}</h1><p class="sub">${crumbs}${l.note ? ' · ' + esc(l.note) : ''}</p></div>
      <div class="ph-actions">${cs ? `<button type="button" class="stage-btn ${stageCls(boardOf(l), stage.id)}" data-a="client-stage" aria-haspopup="menu" aria-label="Stage: ${esc(stage.name)}. Change stage">${esc(stage.name)}${icon('chev', 14)}</button>` : ''}${viewIcons(view, l.id)}${favBtn('list', l.id)}<button type="button" class="ib" data-a="list-more" aria-label="List options" data-tip="List options">${icon('more', 20)}</button><span class="gap"></span>${newTaskBtn()}</div></header>
    <div class="chips">${ld ? `<a class="chip" href="#/docs/${esc(ld.id)}">${icon('doc', 16)}${esc(ld.title)}</a>` : `<button type="button" class="chip" data-a="list-doc">${icon('link', 16)}Link a doc</button>`}
      <span class="chip">${all.length} task${all.length === 1 ? '' : 's'} · ${done} done</span>${l.hide_everything ? `<button type="button" class="chip" data-a="list-hide" data-tip="Show this list’s tasks in Everything again">Hidden from Everything</button>` : ''}${members.length ? `<span class="avs">${members.map((pp) => avatar(pp, 'lg')).join('')}</span>` : ''}</div>
    ${cs ? clientHtml(l, br) + `<h2 class="sec ctasks-h">${esc(l.name)}’s tasks</h2>` : ''}
    ${viewBar(st, { mode: view, everything: false })}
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
  const cs = space(l.space_id)?.kind === 'clients';
  openMenu(el, [{ label: cs ? 'Rename client' : 'Rename list', value: 'name' }, { label: l.note ? 'Edit note' : 'Add a note', value: 'note' }, { label: cs ? 'Move to another branch' : 'Move to a folder or project', value: 'folder' }, { label: l.doc_id ? 'Change linked doc' : 'Link a doc', value: 'doc' }, { label: 'Move to another space', value: 'move' }, { sep: true },
    { label: 'Fields', value: 'fields', hint: 'Add, remove or change this list’s fields' }, { label: 'Statuses', value: 'statuses', hint: statusesOf(l.id).map((x) => x.name).join(', ') }, { label: 'Default view', value: 'dview', hint: VIEW_NAME[l.default_view || 'list'] }, { sep: true },
    { label: isFav('list', l.id) ? 'Remove from favorites' : 'Add to favorites', value: 'fav' },
    { label: l.hide_everything ? 'Show in Everything' : 'Hide from Everything', value: 'hide', hint: l.hide_everything ? '' : 'Its tasks stay here and on Home' }, { sep: true }, { label: 'Archive list', value: 'archive', danger: true }], async (a) => {
    const save = async (f) => { try { const { list: n } = await api('PATCH', 'lists/' + l.id, f); Object.assign(l, n); render(); } catch (e) { fail(e); } };
    if (a === 'name') { const v = await ask('Rename list', 'Name', l.name); if (v) save({ name: v }); }
    if (a === 'note') { const v = await ask('List note', 'Note', l.note, { placeholder: 'e.g. cart opens Dec 8, closes Dec 15' }); if (v !== null) save({ note: v }); }
    if (a === 'folder' && cs) openMenu($('[data-a="list-more"]'), [{ header: 'Move to branch' }, ...branchesOf(l.space_id).map((b) => ({ label: b.name, value: b.id, checked: b.name === l.folder, icon: icon('branch', 16) }))], (v) => save({ branch: v }).then(() => toast('Moved to ' + folder(v)?.name)));
    if (a === 'folder' && !cs) { const now = inProject(l) ? 'p:' + l.project_id : l.folder ? 'f:' + l.folder : ''; openMenu($('[data-a="list-more"]'), placesIn(l.space_id).map((x) => ({ label: x.label, value: x.v, checked: x.v === now, icon: x.ic ? icon(x.ic, 16) : '' })), (v) => save(placeBody(v))); }
    if (a === 'fields') listFieldsDialog(l);
    if (a === 'statuses') editStatuses(l.id);
    if (a === 'dview') defaultViewMenu($('[data-a="list-more"]'), 'lists', l);
    if (a === 'doc') actions['list-doc']($('[data-a="list-more"]'));
    if (a === 'fav') toggleFav('list', l.id);
    if (a === 'hide') actions['list-hide']();
    if (a === 'move') openMenu($('[data-a="list-more"]'), S.spaces.map((s) => ({ label: s.name, value: s.id, checked: s.id === l.space_id })), (sid) => save({ space_id: sid, folder: '', project_id: '' }).then(() => { S.tasks.forEach((t) => { if (t.list_id === l.id) t.space_id = sid; }); render(); }));
    if (a === 'archive' && await confirmBox('Archive “' + l.name + '”?', 'It disappears from the space and from Everything. Its tasks are kept, and the bot can still find it by id.', 'Archive')) {
      try { await api('PATCH', 'lists/' + l.id, { archived: true }); S.lists = S.lists.filter((x) => x.id !== l.id); S.tasks = S.tasks.filter((t) => t.list_id !== l.id); go(inProject(l) ? '#/project/' + l.project_id : '#/space/' + l.space_id); } catch (e) { fail(e); }
    }
  });
};

// ---------------------------------------------------------------- Client boards: a space of branches. Each branch (a folder)
// has its own stages and client fields; each list in it is a client.
const STAGE_COLORS = [['sage-tint', 'sage'], ['coral-tint', 'coral'], ['butter-tint', 'tan'], ['mauve-tint', 'mauve'], ['neutral', 'beige-line']];
const REC_TYPES = [...FIELD_TYPES, ['note', 'Notes (a big writing area)']];
const REC_TYPE_NAME = Object.fromEntries(REC_TYPES);
const EMPTY_BOARD = { stages: [{ id: '', name: 'Lead' }], fields: [] };
const branchesOf = (sid) => S.folders.filter((f) => f.space_id === sid);
const branchOf = (l) => folderOfList(l);
const boardOf = (l) => branchOf(l)?.board || EMPTY_BOARD;
const clientsOf = (br) => S.lists.filter((l) => l.space_id === br.space_id && l.folder === br.name);
const stageIdx = (bd, id) => Math.max(0, bd.stages.findIndex((x) => x.id === id));
const stageCls = (bd, id) => 'st-' + (stageIdx(bd, id) % STAGE_COLORS.length);
const stageOf = (l) => { const bd = boardOf(l); return bd.stages.find((x) => x.id === l.stage) || bd.stages[0]; };
const nOf = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const hasVal = (v) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length);
// A field value as short text (cards, lists).
function recText(f, v) {
  if (f.type === 'money') return '$' + Number(v).toLocaleString('en-US', { minimumFractionDigits: 2 });
  if (f.type === 'person') return firstName(v);
  if (f.type === 'date') return fmtDate(v);
  if (f.type === 'checkbox') return 'Yes';
  return Array.isArray(v) ? v.join(', ') : String(v);
}
function clientCard(l) {
  const bd = boardOf(l), rec = l.record || {};
  const ts = S.tasks.filter((t) => t.list_id === l.id && t.status !== 'done');
  const next = sortTasks(ts.filter((t) => t.due), { key: 'due', dir: 1 })[0];
  const fs = bd.fields.filter((f) => hasVal(rec[f.id]) && !['note', 'file', 'paragraph', 'checkbox'].includes(f.type));
  const pills = fs.filter((f) => f.type === 'select' || f.type === 'labels').flatMap((f) => [].concat(rec[f.id]).map((x) => `<span class="pill tag" title="${esc(f.name)}">${esc(x)}</span>`)).join('');
  const dates = fs.filter((f) => f.type === 'date').map((f) => esc(fmtDate(rec[f.id]))).join(' – ');
  const other = fs.filter((f) => !['select', 'labels', 'date'].includes(f.type)).slice(0, 2).map((f) => `<small>${esc(f.name)}: ${esc(recText(f, rec[f.id]))}</small>`).join('');
  return `<div class="kcard ccard" draggable="true" role="button" tabindex="0" data-a="open-client" data-id="${esc(l.id)}" aria-label="${esc(l.name)}">
    <button type="button" class="ib kmenu" data-a="client-move" data-id="${esc(l.id)}" aria-label="Move ${esc(l.name)} to another stage" data-tip="Move to stage" data-tip-left>${icon('more', 18)}</button>
    <div class="ktitle">${esc(l.name)}</div>
    ${pills ? `<div class="tags">${pills}</div>` : ''}${dates ? `<small class="cdates">${icon('cal', 14)}${dates}</small>` : ''}${other}
    <div class="cfoot"><span class="muted">${ts.length ? nOf(ts.length, 'open task') : 'No open tasks'}</span>${next ? `<span class="due${isOver(next) ? ' over' : ''}" title="Next: ${esc(next.title)}">${esc(dueLabel(next.due))}</span>` : ''}</div>
  </div>`;
}
// A branch's pipeline: one column per stage.
function pipelineHtml(br) {
  const stages = br.board.stages, clients = clientsOf(br);
  return `<div class="board-wrap"><div class="board" style="grid-template-columns:repeat(${stages.length}, minmax(250px, 1fr));min-width:${stages.length * 264}px">${stages.map((st, i) => {
    const col = clients.filter((l) => (l.stage || stages[0].id) === st.id || (i === 0 && !stages.some((x) => x.id === l.stage)));
    return `<section class="col ${stageCls(br.board, st.id)}" data-stage="${esc(st.id)}" aria-label="${esc(st.name)}">
      <div class="col-h">${esc(st.name)}<span class="count">${col.length}</span><button type="button" class="ib" data-a="new-client" data-space="${esc(br.space_id)}" data-branch="${esc(br.id)}" data-stage="${esc(st.id)}" aria-label="Add a client to ${esc(st.name)}" data-tip="Add client" data-tip-left>${icon('plus', 16)}</button></div>
      ${col.map(clientCard).join('')}
      ${!col.length ? '<div class="dropzone">Drag a client here</div>' : ''}</section>`;
  }).join('')}</div></div>`;
}
// Every task of these clients, grouped by client (with its branch when showBranch).
function clientTasksHtml(clients, showBranch) {
  const showDone = S.ui.clientDone;
  const order = [...clients].sort((a, b) => (showBranch ? a.folder.localeCompare(b.folder) : 0) || stageIdx(boardOf(a), a.stage) - stageIdx(boardOf(b), b.stage) || a.name.localeCompare(b.name));
  if (!order.length) return '<p class="empty">No clients yet. Add your first one with New client.</p>';
  return `<div class="ctools"><label class="switch"><input type="checkbox" data-ch="client-done" ${showDone ? 'checked' : ''}> Show done tasks</label></div>
    <div class="rows">${rowHead()}${order.map((l) => {
      const ts = sortTasks(S.tasks.filter((t) => t.list_id === l.id && (showDone || t.status !== 'done')), S.ui.sort);
      return `<div class="group-h"><span class="dotc ${GROUP_CLS[stageIdx(boardOf(l), l.stage) % GROUP_CLS.length]}"></span><a href="#/list/${esc(l.id)}/list">${esc(l.name)}</a><span class="muted cstage">${showBranch ? esc(l.folder) + ' · ' : ''}${esc(stageOf(l)?.name)}</span><span class="count">${ts.length}</span></div>
        ${ts.map((t) => rowHtml(t, { path: false })).join('')}${addTaskRow(`data-list="${esc(l.id)}"`)}`;
    }).join('')}</div>`;
}
function branchCard(br) {
  const cl = clientsOf(br), open = S.tasks.filter((t) => t.status !== 'done' && cl.some((l) => l.id === t.list_id)).length;
  return `<a class="list-card c-${cn(space(br.space_id)?.color)}" href="#/folder/${esc(br.id)}"><span class="lc-k">${icon('branch', 16)}Branch</span><b>${esc(br.name)}</b>
    <small>${nOf(cl.length, 'client')} · ${nOf(open, 'open task')}</small>
    <span class="bstages">${br.board.stages.map((st) => { const n = cl.filter((l) => stageOf(l)?.id === st.id).length; return `<span class="bst ${stageCls(br.board, st.id)}">${esc(st.name)} <b>${n}</b></span>`; }).join('')}</span></a>`;
}
// The client board itself: its branches, or every client's tasks.
function screenClients(s, r) {
  const tab = r.view === 'tasks' ? 'tasks' : 'branches';
  const brs = branchesOf(s.id), clients = S.lists.filter((l) => l.space_id === s.id);
  const open = S.tasks.filter((t) => t.space_id === s.id && t.status !== 'done');
  const body = tab === 'tasks' ? clientTasksHtml(clients, true)
    : `<div class="cards">${brs.map(branchCard).join('')}<button type="button" class="list-card add-card" data-a="new-branch" data-space="${esc(s.id)}">${icon('plus', 20)}<b>New branch</b><small>An area of your business with its own pipeline</small></button></div>`;
  const main = `
    <header class="ph"><div><h1>${esc(s.name)}</h1><p class="sub">${nOf(brs.length, 'branch').replace('branchs', 'branches')} · ${nOf(clients.length, 'client')} · ${nOf(open.length, 'open task')}</p></div>
      <div class="ph-actions">
        <div class="seg" role="group" aria-label="Show"><button type="button" data-a="go" data-href="#/space/${esc(s.id)}" aria-pressed="${tab === 'branches'}">Branches</button><button type="button" data-a="go" data-href="#/space/${esc(s.id)}/tasks" aria-pressed="${tab === 'tasks'}">All client tasks</button></div>
        <button type="button" class="ib" data-a="space-more" data-id="${esc(s.id)}" aria-label="${esc(s.name)} options" data-tip="Options">${icon('more', 20)}</button>
        <button type="button" class="btn" data-a="new-branch" data-space="${esc(s.id)}">${icon('branch', 16)} New branch</button>
        <span class="gap"></span><button type="button" class="btn primary" data-a="new-client" data-space="${esc(s.id)}">${icon('plus', 18)} New client</button></div></header>
    ${body}`;
  return { main, panel: detailsPanel() ?? '', title: s.name };
}
// One branch: its pipeline, or all its clients' tasks. The page remembers which one you looked at last.
function screenBranch(br, s, r) {
  if (r.view === 'tasks' || r.view === 'pipeline') { if (S.ui.brTab !== r.view) { S.ui.brTab = r.view; saveUi(); } }
  const tab = r.view === 'tasks' || r.view === 'pipeline' ? r.view : S.ui.brTab || 'pipeline';
  const clients = clientsOf(br);
  const open = S.tasks.filter((t) => t.status !== 'done' && clients.some((l) => l.id === t.list_id));
  const main = `
    <header class="ph"><div><h1>${esc(br.name)}</h1><p class="sub"><a href="#/space/${esc(s.id)}">${esc(s.name)}</a> · ${nOf(clients.length, 'client')} · ${nOf(open.length, 'open task')}</p></div>
      <div class="ph-actions">
        <div class="seg" role="group" aria-label="Show"><button type="button" data-a="go" data-href="#/folder/${esc(br.id)}/pipeline" aria-pressed="${tab === 'pipeline'}">Pipeline</button><button type="button" data-a="go" data-href="#/folder/${esc(br.id)}/tasks" aria-pressed="${tab === 'tasks'}">All tasks <span class="count">${open.length}</span></button></div>
        <button type="button" class="btn" data-a="board-settings" data-branch="${esc(br.id)}">${icon('edit', 16)} Stages &amp; fields</button>
        ${favBtn('folder', br.id)}<button type="button" class="ib" data-a="folder-more" data-id="${esc(br.id)}" aria-label="${esc(br.name)} options" data-tip="Branch options">${icon('more', 20)}</button>
        <span class="gap"></span><button type="button" class="btn primary" data-a="new-client" data-space="${esc(s.id)}" data-branch="${esc(br.id)}">${icon('plus', 18)} New client</button></div></header>
    ${tab === 'tasks' ? clientTasksHtml(clients, false) : pipelineHtml(br)}`;
  return { main, panel: detailsPanel() ?? '', title: br.name };
}
actions.go = (el) => go(el.dataset.href);
actions['open-client'] = (el, e) => { if (e.target.closest('.kmenu')) return; go('#/list/' + el.dataset.id + '/list'); };
changes['client-done'] = (el) => { S.ui.clientDone = el.checked; saveUi(); render(); };
async function saveClient(id, body) {
  const l = list(id);
  try { const { list: n } = await api('PATCH', 'lists/' + id, body); Object.assign(l, n); render(); } catch (e) { fail(e); render(); }
}
const pickStage = (anchor, l) => { const bd = boardOf(l); openMenu(anchor, [{ header: 'Move to' }, ...bd.stages.map((st) => ({ label: st.name, value: st.id, checked: stageOf(l)?.id === st.id }))], (v) => saveClient(l.id, { stage: v })); };
actions['client-move'] = (el) => pickStage(el, list(el.dataset.id));
actions['client-stage'] = (el) => pickStage(el, list(S.route.id));
function newClientDialog(spaceId, branchId, stageId) {
  const sp = space(spaceId), brs = branchesOf(spaceId);
  if (!brs.length) return newBranch(spaceId);
  const brNow = folder(branchId) || brs[0];
  const stageOpts = (br) => br.board.stages.map((st) => `<option value="${esc(st.id)}" ${st.id === stageId ? 'selected' : ''}>${esc(st.name)}</option>`).join('');
  const d = dialog(`<form><h2>New client</h2><label class="field"><span>Name</span><input name="name" required maxlength="80" autofocus placeholder="e.g. Bright Steps Therapy"></label>
    <label class="field"><span>Branch</span><select name="branch">${brs.map((b) => `<option value="${esc(b.id)}" ${b.id === brNow.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
    <label class="field"><span>Stage</span><select name="stage">${stageOpts(brNow)}</select></label>
    <p>You can fill in the details, notes, files and docs on the client’s page.</p>
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Add client</button></div></form>`);
  $('[data-x]', d).onclick = closeDialog;
  const f = $('form', d);
  f.branch.onchange = () => { f.stage.innerHTML = stageOpts(folder(f.branch.value)); };
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const { list: l } = await api('POST', 'lists', { space: spaceId, branch: f.branch.value, name: f.name.value, stage: f.stage.value });
      S.lists.push(l); openSpace(spaceId); S.ui.sbOpen['f:' + f.branch.value] = true; saveUi(); closeDialog(); go('#/list/' + l.id + '/list');
    } catch (err) { fail(err); }
  };
  void sp;
}
actions['new-client'] = (el) => newClientDialog(el.dataset.space, el.dataset.branch || (S.route.name === 'folder' ? S.route.id : ''), el.dataset.stage || '');
actions['branch-add'] = (el) => { const b = folder(el.dataset.id); if (b) newClientDialog(b.space_id, b.id, ''); };
// A new branch starts with the default stages and fields, or a copy of another branch's.
function newBranch(spaceId) {
  const brs = branchesOf(spaceId);
  const d = dialog(`<form><h2>New branch</h2><p>A branch is one area of your business, like Private practice or Business clients, with its own pipeline.</p>
    <label class="field"><span>Name</span><input name="name" required maxlength="60" autofocus placeholder="e.g. Private practice"></label>
    <label class="field"><span>Stages and fields</span><select name="copy"><option value="">Start with Lead, Onboarding, Client In Progress, Off Boarding</option>${brs.map((b) => `<option value="${esc(b.id)}">Copy ${esc(b.name)}’s</option>`).join('')}</select></label>
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Make branch</button></div></form>`);
  $('[data-x]', d).onclick = closeDialog;
  $('form', d).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      const { folder: b } = await api('POST', 'folders', { space: spaceId, name: f.name.value, copy_from: f.copy.value });
      S.folders.push(b); openSpace(spaceId); closeDialog(); toast('Branch “' + b.name + '” added'); go('#/folder/' + b.id + '/pipeline');
    } catch (err) { fail(err); }
  };
}
actions['new-branch'] = (el) => newBranch(el.dataset.space);
function branchMenu(el, br) {
  openMenu(el, [{ label: 'New client in this branch', value: 'client' }, { label: 'Stages & fields', value: 'board' }, { label: 'Rename branch', value: 'rename' },
    { label: isFav('folder', br.id) ? 'Remove from favorites' : 'Add to favorites', value: 'fav' }, { sep: true }, { label: 'Delete branch', value: 'delete', danger: true }], async (a) => {
    try {
      if (a === 'client') newClientDialog(br.space_id, br.id, '');
      if (a === 'board') boardSettings(br);
      if (a === 'fav') toggleFav('folder', br.id);
      if (a === 'rename') {
        const n = await ask('Rename branch', 'Branch name', br.name);
        if (!n || n === br.name) return;
        const { folder: x } = await api('PATCH', 'folders/' + br.id, { name: n });
        S.lists.forEach((l) => { if (l.space_id === br.space_id && l.folder === br.name) l.folder = x.name; });
        Object.assign(br, x); render();
      }
      if (a === 'delete') {
        if (clientsOf(br).length) return toast('Move or archive the clients in ' + br.name + ' first.', true);
        if (!await confirmBox('Delete the branch “' + br.name + '”?', 'Its stages and fields go with it.', 'Delete branch')) return;
        await api('DELETE', 'folders/' + br.id);
        if (S.route.name === 'folder' && S.route.id === br.id) location.hash = '#/space/' + br.space_id;
        await reload();
      }
    } catch (e) { fail(e); }
  });
}

// ---- a client's page: details (fields), big notes, files and docs, then tasks
const fileRow = (x, del) => `<li class="filep"><a href="${fileUrl(x.id)}" target="_blank" rel="noopener">${icon('clip', 15)}<span>${esc(x.name)}</span></a><small>${esc(kb(x.size || 0))}</small><button type="button" class="ib" ${del} data-v="${esc(x.id)}" aria-label="Remove ${esc(x.name)}" data-tip="Remove file" data-tip-left>${icon('x', 14)}</button></li>`;
function recField(f, v) {
  const k = 'rec-' + f.id, d = `data-id="${esc(f.id)}"`, by = `aria-labelledby="fl-${esc(k)}"`;
  const lab = `<span class="fl" id="fl-${esc(k)}"><span class="fl-n">${esc(f.name)}</span><button type="button" class="fmore" data-a="rf-menu" ${d} aria-label="${esc(f.name)} field options" data-tip="Field options">${icon('more', 14)}</button></span>`;
  const inp = (type, extra = '') => `<input class="fin" type="${type}" value="${esc(v ?? '')}" placeholder="Add" data-ch="rec" ${d} data-k="${esc(k)}" ${by} ${extra}>`;
  v = v ?? (f.type === 'labels' || f.type === 'file' ? [] : '');
  let c;
  switch (f.type) {
    case 'select': c = `<button type="button" class="fbtn" data-a="rec-select" ${d} ${by} aria-haspopup="menu"><span>${esc(v || 'Pick one')}</span>${icon('chev', 14)}</button>`; break;
    case 'person': c = `<button type="button" class="fbtn" data-a="rec-person" ${d} ${by} aria-haspopup="menu">${avatar(v, 'sm')}<span>${esc(firstName(v) || 'Nobody')}</span>${icon('chev', 14)}</button>`; break;
    case 'checkbox': c = `<button type="button" class="check sq" role="checkbox" aria-checked="${!!v}" data-a="rec-check" ${d} ${by}></button>`; break;
    case 'labels': c = `<div class="tagbox">${v.map((x) => `<span class="pill tag">${esc(x)}<button type="button" data-a="rec-unlabel" ${d} data-v="${esc(x)}" aria-label="Remove ${esc(x)}">×</button></span>`).join('')}<button type="button" class="pill tag addl" data-a="rec-labels" ${d} aria-haspopup="menu" aria-label="Add to ${esc(f.name)}">+ Add</button></div>`; break;
    case 'file': c = `<div class="files"><ul class="cfiles">${v.map((x) => fileRow(x, `data-a="rec-unfile" ${d}`)).join('')}</ul><button type="button" class="fbtn" data-a="rec-upload" ${d}>${icon('plus', 15)}<span>Upload</span></button></div>`; break;
    case 'paragraph': c = `<textarea class="fin auto" rows="2" placeholder="Add" data-ch="rec" ${d} data-k="${esc(k)}" ${by} maxlength="4000">${esc(v)}</textarea>`; break;
    case 'url': c = `<span class="fin-w">${inp('url', 'maxlength="500"')}${v ? `<a class="ib" href="${esc(v)}" target="_blank" rel="noopener" aria-label="Open ${esc(v)}" data-tip="Open link" data-tip-left>${icon('expand', 15)}</a>` : ''}</span>`; break;
    case 'email': c = `<span class="fin-w">${inp('email', 'maxlength="200"')}${v ? `<a class="ib" href="mailto:${esc(v)}" aria-label="Email ${esc(v)}" data-tip="Write an email" data-tip-left>${icon('mail', 15)}</a>` : ''}</span>`; break;
    case 'location': c = `<span class="fin-w">${inp('text', 'maxlength="200"')}${v ? `<a class="ib" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v)}" target="_blank" rel="noopener" aria-label="Show ${esc(v)} on a map" data-tip="Open map" data-tip-left>${icon('mappin', 15)}</a>` : ''}</span>`; break;
    case 'money': c = `<span class="fin-w money">$${inp('number', 'step="0.01" min="0"')}</span>`; break;
    case 'number': c = inp('number', 'step="any"'); break;
    case 'date': c = inp('date'); break;
    default: c = inp('text', 'maxlength="200"');
  }
  return `<div class="crec-f${f.type === 'paragraph' || f.type === 'labels' || f.type === 'file' ? ' wide' : ''}">${lab}${c}</div>`;
}
function clientHtml(l, br) {
  const bd = br.board, rec = l.record || {};
  const grid = bd.fields.filter((f) => f.type !== 'note'), notes = bd.fields.filter((f) => f.type === 'note');
  const files = rec._files || [], docs = S.docs.filter((x) => x.list_id === l.id);
  return `<section class="crec" aria-label="Client details">
      <div class="cbox-h"><h2 class="sec">Details</h2><span class="gap"></span><button type="button" class="btn ghost small" data-a="rf-add">${icon('plus', 15)} Add field</button><button type="button" class="btn ghost small" data-a="board-settings" data-branch="${esc(br.id)}">${icon('edit', 15)} Stages &amp; fields</button></div>
      ${grid.length ? `<div class="crec-grid">${grid.map((f) => recField(f, rec[f.id])).join('')}</div>` : '<p class="muted" style="margin:0">No fields yet. Add one to track things like package, price or start date.</p>'}
      <p class="td-fieldnote">Fields show on every client in ${esc(br.name)}.</p>
    </section>
    <div class="cwork">
      <div class="cnotes">${notes.length ? notes.map((f) => `<section class="cnote" aria-labelledby="fl-rec-${esc(f.id)}">
          <div class="cbox-h"><h2 class="sec" id="fl-rec-${esc(f.id)}">${esc(f.name)}</h2><span class="gap"></span><button type="button" class="ib" data-a="rf-menu" data-id="${esc(f.id)}" aria-label="${esc(f.name)} field options" data-tip="Field options" data-tip-left>${icon('more', 16)}</button></div>
          <textarea class="cnote-t" placeholder="Write anything about ${esc(l.name)}: calls, goals, what you agreed, what’s next…" data-ch="rec" data-id="${esc(f.id)}" data-k="rec-${esc(f.id)}" aria-labelledby="fl-rec-${esc(f.id)}" maxlength="20000">${esc(rec[f.id] || '')}</textarea></section>`).join('')
        : `<section class="cnote empty-note"><h2 class="sec">Notes</h2><p class="muted">This branch has no notes area yet.</p><button type="button" class="btn" data-a="rf-add-notes">${icon('plus', 16)} Add a notes area</button></section>`}</div>
      <div class="cside">
        <section class="cbox" aria-labelledby="cfiles-h"><div class="cbox-h"><h2 class="sec" id="cfiles-h">Files</h2><span class="count">${files.length}</span><span class="gap"></span><button type="button" class="btn ghost small" data-a="cfile-upload">${icon('plus', 15)} Upload</button></div>
          ${files.length ? `<ul class="cfiles">${files.map((x) => fileRow(x, 'data-a="cfile-del"')).join('')}</ul>` : '<p class="muted cbox-none">Contracts, intake forms, invoices… up to 20 MB each.</p>'}</section>
        <section class="cbox" aria-labelledby="cdocs-h"><div class="cbox-h"><h2 class="sec" id="cdocs-h">Docs</h2><span class="count">${docs.length}</span><span class="gap"></span><button type="button" class="btn ghost small" data-a="new-doc" data-space="${esc(l.space_id)}" data-client="${esc(l.id)}">${icon('plus', 15)} New doc</button></div>
          ${docs.length ? `<ul class="cdocs">${docs.map((x) => `<li><a href="#/docs/${esc(x.id)}">${icon('doc', 16)}<span>${esc(x.title)}</span></a><small>${esc(ago(x.updated_at))}</small></li>`).join('')}</ul>` : '<p class="muted cbox-none">Session plans, proposals, meeting notes…</p>'}</section>
      </div>
    </div>`;
}
const recClient = () => list(S.route.id);
const recField0 = (id) => boardOf(recClient()).fields.find((x) => x.id === id);
const recSave = (fid, v) => saveClient(S.route.id, { record: { [fid]: v } });
changes.rec = (el) => { const l = recClient(); if (((l.record || {})[el.dataset.id] ?? '') !== el.value.trim()) recSave(el.dataset.id, el.value.trim()); };
actions['rec-check'] = (el) => recSave(el.dataset.id, (recClient().record || {})[el.dataset.id] ? '' : '1');
actions['rec-person'] = (el) => { const v = (recClient().record || {})[el.dataset.id] || ''; openMenu(el, [...S.people.map((p) => ({ label: p.name, value: p.id, checked: v === p.id, icon: avatar(p.id, 'sm') })), ...(v ? [{ sep: true }, { label: 'Nobody', value: '' }] : [])], (p) => recSave(el.dataset.id, p)); };
actions['rec-select'] = (el) => {
  const f = recField0(el.dataset.id), v = (recClient().record || {})[f.id] || '';
  openMenu(el, [...f.options.map((o) => ({ label: o, value: o, checked: v === o })), { sep: true }, { label: 'New option…', value: '@new' }, ...(v ? [{ label: 'Clear', value: '' }] : [])], async (o) => {
    if (o === '@new') { o = await ask('New option for ' + f.name, 'Option', '', { okLabel: 'Add' }); if (!o) return; }
    recSave(f.id, o);
  });
};
actions['rec-labels'] = (el) => {
  const f = recField0(el.dataset.id), v = (recClient().record || {})[f.id] || [];
  openMenu(el, [...f.options.filter((o) => !v.includes(o)).map((o) => ({ label: o, value: o })), { sep: true }, { label: 'New label…', value: '@new' }], async (o) => {
    if (o === '@new') { o = await ask('New label for ' + f.name, 'Label', '', { okLabel: 'Add' }); if (!o) return; }
    recSave(f.id, [...v, o]);
  });
};
actions['rec-unlabel'] = (el) => recSave(el.dataset.id, ((recClient().record || {})[el.dataset.id] || []).filter((x) => x !== el.dataset.v));
async function dropClientFile(key, fileId) {
  const files = (recClient().record || {})[key] || [], x = files.find((y) => y.id === fileId);
  if (!await confirmBox('Remove “' + (x?.name || 'this file') + '”?', 'The file is deleted from Nook.', 'Remove file')) return;
  recSave(key, files.filter((y) => y.id !== fileId).map((y) => y.id));
}
actions['rec-unfile'] = (el) => dropClientFile(el.dataset.id, el.dataset.v);
actions['cfile-del'] = (el) => dropClientFile('_files', el.dataset.v);
function uploadClientFiles(field) {
  const id = S.route.id, inp = document.createElement('input');
  inp.type = 'file'; inp.multiple = true;
  inp.onchange = async () => {
    for (const file of inp.files) {
      if (file.size > 20 * 1024 * 1024) { toast(file.name + ' is over 20 MB.', true); continue; }
      const fd = new FormData();
      fd.append('file', file);
      toast('Uploading ' + file.name + '…');
      try { const { list: n } = await api('POST', 'lists/' + id + '/files', fd, field ? { field } : {}); Object.assign(list(id), n); render(); toast('Added ' + file.name); } catch (e) { fail(e); }
    }
  };
  inp.click();
}
actions['cfile-upload'] = () => uploadClientFiles('');
actions['rec-upload'] = (el) => uploadClientFiles(el.dataset.id);

// ---- a branch's stages and fields
async function saveBoard(br, board) {
  const { folder: x } = await api('PATCH', 'folders/' + br.id, { board });
  Object.assign(folder(br.id), x);
  S.lists = (await api('GET', 'lists')).lists;
  render();
}
const clientBranch = () => branchOf(recClient());
function recFieldDialog(br, { type = 'text', name = '' } = {}) {
  const d = dialog(`<form><h2>New client field</h2><p>It shows on every client in ${esc(br.name)}.</p>
    <label class="field"><span>Name</span><input name="name" required maxlength="40" autofocus value="${esc(name)}" placeholder="e.g. Package"></label>
    <label class="field"><span>Type</span><select name="type">${REC_TYPES.map(([k, n]) => `<option value="${k}" ${k === type ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
    <label class="field" data-opts ${hasOpts(type) ? '' : 'hidden'}><span>Options <small>(one per line; you can add more later)</small></span><textarea name="options" rows="4" placeholder="Basic&#10;Plus&#10;VIP"></textarea></label>
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Add field</button></div></form>`);
  const form = $('form', d);
  $('[data-x]', d).onclick = closeDialog;
  form.addEventListener('change', (e) => { if (e.target.name === 'type') $('[data-opts]', form).hidden = !hasOpts(e.target.value); });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const n = form.name.value.trim();
    if (br.board.fields.some((f) => f.name.toLowerCase() === n.toLowerCase())) return toast(br.name + ' already has a field called ' + n + '.', true);
    const options = form.options.value.split('\n').map((x) => x.trim()).filter(Boolean);
    try { await saveBoard(br, { stages: br.board.stages, fields: [...br.board.fields, { id: '', name: n, type: form.type.value, options }] }); closeDialog(); toast('Added ' + n); } catch (err) { fail(err); }
  };
}
actions['rf-add'] = () => recFieldDialog(clientBranch());
actions['rf-add-notes'] = async () => { const br = clientBranch(); try { await saveBoard(br, { stages: br.board.stages, fields: [...br.board.fields, { id: '', name: 'Notes', type: 'note', options: [] }] }); } catch (e) { fail(e); } };
actions['rf-menu'] = (el) => {
  const br = clientBranch(), fs = br.board.fields, i = fs.findIndex((x) => x.id === el.dataset.id), f = fs[i];
  const put = (fields) => saveBoard(br, { stages: br.board.stages, fields }).catch(fail);
  openMenu(el, [{ header: f.name + ' · ' + (REC_TYPE_NAME[f.type] || f.type) }, { label: 'Rename', value: 'rename' }, ...(hasOpts(f.type) ? [{ label: 'Edit options', value: 'opts' }] : []), { label: 'Change type', value: 'type' },
    ...(i > 0 ? [{ label: 'Move up', value: 'up' }] : []), ...(i < fs.length - 1 ? [{ label: 'Move down', value: 'down' }] : []), { sep: true }, { label: 'Delete field', value: 'del', danger: true }], async (a) => {
    if (a === 'rename') { const n = await ask('Rename field', 'Field name', f.name); if (n && n !== f.name) put(fs.map((x) => (x.id === f.id ? { ...x, name: n } : x))); }
    if (a === 'opts') {
      const d = dialog(`<form><h2>${esc(f.name)} options</h2><p>One per line. Removing an option clears it on clients that have it.</p><label class="field"><span>Options</span><textarea name="o" rows="8" autofocus>${esc(f.options.join('\n'))}</textarea></label>
        <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Save options</button></div></form>`);
      $('[data-x]', d).onclick = closeDialog;
      $('form', d).onsubmit = async (e) => { e.preventDefault(); const options = e.target.o.value.split('\n').map((x) => x.trim()).filter(Boolean); closeDialog(); await put(fs.map((x) => (x.id === f.id ? { ...x, options } : x))); toast('Options saved'); };
    }
    if (a === 'type') openMenu(el, [{ header: 'Change ' + f.name + ' to' }, ...REC_TYPES.map(([k, n]) => ({ label: n, value: k, checked: f.type === k }))], async (t) => {
      if (t === f.type) return;
      if (!await confirmBox('Change ' + f.name + ' to ' + REC_TYPE_NAME[t] + '?', 'Values that don’t fit the new type are cleared on every client in ' + br.name + (f.type === 'file' ? ', and its files are deleted' : '') + '.', 'Change type')) return;
      put(fs.map((x) => (x.id === f.id ? { ...x, type: t, options: hasOpts(t) ? x.options : [] } : x)));
    });
    if (a === 'up' || a === 'down') { const n = [...fs], j = a === 'up' ? i - 1 : i + 1; [n[i], n[j]] = [n[j], n[i]]; put(n); }
    if (a === 'del' && await confirmBox('Delete the field “' + f.name + '”?', 'It comes off every client in ' + br.name + ', with its values' + (f.type === 'file' ? ' and files' : '') + '.', 'Delete field')) put(fs.filter((x) => x.id !== f.id));
  });
};
// Stages and fields for one branch.
function boardSettings(br) {
  const W = { stages: br.board.stages.map((x) => ({ ...x })), fields: br.board.fields.map((f) => ({ ...f, options: [...f.options] })) };
  const d = dialog('<form class="fm"></form>', { wide: true });
  const form = $('form', d);
  const draw = (focus) => {
    form.innerHTML = `<h2>${esc(br.name)}: stages &amp; fields</h2><p>Stages are the columns of this branch’s pipeline. Fields are what you track for each client in it.</p>
      <h3 class="fm-h">Stages</h3>
      ${W.stages.map((st, i) => `<div class="fm-row fm-stage"><input name="stage" data-i="${i}" value="${esc(st.name)}" maxlength="30" aria-label="Stage ${i + 1} name" placeholder="Stage name">
        <span class="fm-move"><button type="button" class="ib" data-up="${i}" ${i ? '' : 'disabled'} aria-label="Move ${esc(st.name)} left" data-tip="Move earlier">${icon('chev', 16, 2.4)}</button><button type="button" class="ib" data-down="${i}" ${i < W.stages.length - 1 ? '' : 'disabled'} aria-label="Move ${esc(st.name)} right" data-tip="Move later">${icon('chev', 16, 2.4)}</button></span>
        <button type="button" class="ib" data-sdel="${i}" ${W.stages.length > 1 ? '' : 'disabled'} aria-label="Remove stage ${esc(st.name)}" data-tip="Remove stage" data-tip-left>${icon('trash', 18)}</button></div>`).join('')}
      <button type="button" class="btn dashed" data-sadd>${icon('plus', 16)} Add a stage</button>
      <h3 class="fm-h">Client fields</h3>
      ${W.fields.map((f, i) => `<div class="fm-row"><input name="name" value="${esc(f.name)}" placeholder="Field name, e.g. Package type" aria-label="Field name" maxlength="40" data-i="${i}">
        <select name="type" aria-label="Type of ${esc(f.name || 'field')}" data-i="${i}">${REC_TYPES.map(([k, n]) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
        <button type="button" class="ib" data-del="${i}" aria-label="Remove ${esc(f.name || 'this field')}" data-tip="Remove field" data-tip-left>${icon('trash', 18)}</button>
        ${hasOpts(f.type) ? `<input name="options" class="fm-opts" value="${esc(f.options.join(', '))}" placeholder="Options, separated by commas" aria-label="Options for ${esc(f.name || 'this field')}" data-i="${i}">` : ''}</div>`).join('') || '<p class="muted" style="margin:6px 0">No fields yet.</p>'}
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
    const goneS = br.board.stages.filter((x) => !stages.some((y) => y.id === x.id));
    const goneF = br.board.fields.filter((x) => !fields.some((y) => y.id === x.id));
    const moved = clientsOf(br).filter((l) => goneS.some((x) => x.id === l.stage)).length;
    const warn = [moved ? `${nOf(moved, 'client')} in a removed stage move to “${stages[0]?.name}”.` : '', goneF.length ? 'Removing a field clears it on every client in this branch.' : ''].filter(Boolean).join(' ');
    if (warn && !await confirmBox('Save these changes?', warn, 'Save')) return boardSettings(br);
    try { await saveBoard(br, { stages, fields }); closeDialog(); toast('Saved'); } catch (err) { fail(err); }
  };
  draw();
}
actions['board-settings'] = (el) => { const br = folder(el.dataset.branch) || (S.route.name === 'folder' ? folder(S.route.id) : clientBranch()); if (br) boardSettings(br); };

// ---------------------------------------------------------------- Task details (side panel or full page)
function taskTop(t, mode, draft) {
  if (draft) return `<div class="td-top"><h2>New task</h2><button type="button" class="ib" data-a="td-close" aria-label="Cancel new task" data-tip="Cancel" data-tip-left>${icon('x', 20)}</button></div>`;
  return `<div class="td-top"><h2>Task details</h2>
    <button type="button" class="ib" data-a="${mode === 'full' ? 'td-side' : 'td-full'}" aria-label="${mode === 'full' ? 'Back to side panel' : 'Open as full page'}" data-tip="${mode === 'full' ? 'Back to side panel' : 'Open as full page'}" data-tip-left>${icon(mode === 'full' ? 'shrink' : 'expand', 19)}</button>
    <button type="button" class="ib" data-a="td-more" aria-label="More actions" data-tip="More actions" data-tip-left>${icon('more', 20)}</button>
    <button type="button" class="ib" data-a="td-close" aria-label="Close task" data-tip="Close" data-tip-left>${icon('x', 20)}</button>
    ${mode === 'side' ? `<button type="button" class="ib" data-a="panel-toggle" aria-expanded="true" aria-label="Collapse panel" data-tip="Collapse panel" data-tip-left>${icon('dblr', 20)}</button>` : ''}</div>`;
}
// The fields under a task's title: its list's fields, in the list's order. Every task in a list has the same fields.
const fid = (k) => 'fl-' + k.replace(/[^a-z0-9_-]/gi, '-');
const fileUrl = (id) => BASE + 'api.php?route=files/' + encodeURIComponent(id);
const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
function taskFields(t) {
  const l = list(t.list_id);
  const ld = t.doc_id && doc(t.doc_id);
  const cv = t.custom || {};
  const lab = (k, name) => `<span class="fl" id="${fid(k)}"><span class="fl-n">${esc(name)}</span><button type="button" class="fmore" data-a="fld-menu" data-f="${esc(k)}" aria-label="${esc(name)} field options" data-tip="Field options">${icon('more', 14)}</button></span>`;
  const inp = (k, type, v, ch, extra = '') => `<input class="fin" type="${type}" value="${esc(v)}" placeholder="Add" data-ch="${ch}" data-k="td-${esc(k)}" aria-labelledby="${fid(k)}" ${extra}>`;
  const B = {
    status: () => lab('status', label('status')) + `<button type="button" class="fbtn" data-a="td-status" aria-labelledby="${fid('status')}" aria-haspopup="menu">${statusPill(t, true)}${icon('chev', 14)}</button>`,
    priority: () => lab('priority', label('priority')) + `<button type="button" class="fbtn" data-a="td-prio" aria-labelledby="${fid('priority')}" aria-haspopup="menu">${t.priority ? prioPill(t.priority) : '<span>None</span>'}${icon('chev', 14)}</button>`,
    assignee: () => lab('assignee', label('assignee')) + `<button type="button" class="fbtn" data-a="td-assignee" aria-labelledby="${fid('assignee')}" aria-haspopup="menu">${avatar(t.assignee, 'sm')}<span>${esc(firstName(t.assignee) || 'Nobody')}</span>${icon('chev', 14)}</button>`,
    due: () => lab('due', label('due')) + inp('due', 'date', t.due || '', 'td-due'),
    platform: () => lab('platform', label('platform')) + inp('platform', 'text', t.platform, 'td-platform', 'list="platforms" maxlength="40"'),
    est_hours: () => lab('est_hours', label('est_hours')) + inp('est_hours', 'number', t.est_hours ?? '', 'td-hours', 'min="0" step="0.25"'),
    tags: () => lab('tags', label('tags')) + `<div class="tagbox">${t.tags.map((g) => `<span class="pill tag">${esc(g)}<button type="button" data-a="td-untag" data-tag="${esc(g)}" aria-label="Remove tag ${esc(g)}">×</button></span>`).join('')}<input placeholder="+ Add" aria-label="Add a tag" data-key="td-tag" data-k="td-tag" maxlength="30"></div>`,
    doc: () => lab('doc', label('doc')) + (ld ? `<span style="display:flex;align-items:center;gap:4px"><a href="#/docs/${esc(ld.id)}" style="display:inline-flex;gap:6px;align-items:center;font-weight:700">${icon('doc', 16)}${esc(ld.title)}</a><button type="button" class="ib" data-a="td-doc" aria-label="Change linked doc" data-tip="Change linked doc" data-tip-left>${icon('edit', 15)}</button></span>` : `<button type="button" class="fbtn" data-a="td-doc" aria-labelledby="${fid('doc')}"><span>Link a doc</span>${icon('chev', 14)}</button>`),
    cover: () => lab('cover', label('cover')) + `<button type="button" class="fbtn" data-a="td-cover" aria-labelledby="${fid('cover')}">${icon('image', 16)}<span>${esc(t.cover ? (COVER_NAMES[t.cover] || 'Your picture') : 'None')}</span>${icon('chev', 14)}</button>`,
  };
  const cf = (f) => {
    const k = 'cf:' + f.id, v = cv[f.id] ?? (f.type === 'labels' || f.type === 'file' ? [] : ''), L = lab(k, f.name), by2 = `aria-labelledby="${fid(k)}"`;
    const d = `data-id="${esc(f.id)}"`;
    switch (f.type) {
      case 'select': return L + `<button type="button" class="fbtn" data-a="td-cf-select" ${d} ${by2} aria-haspopup="menu"><span>${esc(v || 'Pick one')}</span>${icon('chev', 14)}</button>`;
      case 'person': return L + `<button type="button" class="fbtn" data-a="td-cf-person" ${d} ${by2} aria-haspopup="menu">${avatar(v, 'sm')}<span>${esc(firstName(v) || 'Nobody')}</span>${icon('chev', 14)}</button>`;
      case 'checkbox': return L + `<button type="button" class="check sq cf-check" role="checkbox" aria-checked="${!!v}" data-a="td-cf-check" ${d} ${by2}></button>`;
      case 'labels': return L + `<div class="tagbox">${v.map((x) => `<span class="pill tag">${esc(x)}<button type="button" data-a="td-cf-unlabel" ${d} data-v="${esc(x)}" aria-label="Remove ${esc(x)}">×</button></span>`).join('')}<button type="button" class="pill tag addl" data-a="td-cf-labels" ${d} aria-haspopup="menu" aria-label="Add to ${esc(f.name)}">+ Add</button></div>`;
      case 'file': return L + `<div class="files">${v.map((x) => `<span class="filep"><a href="${fileUrl(x.id)}" target="_blank" rel="noopener">${icon('clip', 15)}<span>${esc(x.name)}</span></a><small>${esc(kb(x.size || 0))}</small><button type="button" class="ib" data-a="td-cf-unfile" ${d} data-v="${esc(x.id)}" aria-label="Remove ${esc(x.name)}" data-tip="Remove file" data-tip-left>${icon('x', 14)}</button></span>`).join('')}
        ${t.id ? `<button type="button" class="fbtn" data-a="td-cf-upload" ${d}>${icon('plus', 15)}<span>Upload a file</span></button>` : '<span class="muted" style="font-size:13px">Create the task first, then add files.</span>'}</div>`;
      case 'paragraph': return L + `<textarea class="fin auto" rows="2" placeholder="Add" data-ch="td-cf" ${d} data-k="td-${esc(k)}" ${by2} maxlength="4000">${esc(v)}</textarea>`;
      case 'url': return L + `<span class="fin-w">${inp(k, 'url', v, 'td-cf', d + ' maxlength="500"')}${v ? `<a class="ib" href="${esc(v)}" target="_blank" rel="noopener" aria-label="Open ${esc(v)}" data-tip="Open link" data-tip-left>${icon('expand', 15)}</a>` : ''}</span>`;
      case 'email': return L + `<span class="fin-w">${inp(k, 'email', v, 'td-cf', d + ' maxlength="200"')}${v ? `<a class="ib" href="mailto:${esc(v)}" aria-label="Email ${esc(v)}" data-tip="Write an email" data-tip-left>${icon('mail', 15)}</a>` : ''}</span>`;
      case 'location': return L + `<span class="fin-w">${inp(k, 'text', v, 'td-cf', d + ' maxlength="200"')}${v ? `<a class="ib" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v)}" target="_blank" rel="noopener" aria-label="Show ${esc(v)} on a map" data-tip="Open map" data-tip-left>${icon('mappin', 15)}</a>` : ''}</span>`;
      case 'money': return L + `<span class="fin-w money">$${inp(k, 'number', v, 'td-cf', d + ' step="0.01" min="0"')}</span>`;
      case 'number': return L + inp(k, 'number', v, 'td-cf', d + ' step="any"');
      case 'date': return L + inp(k, 'date', v, 'td-cf', d);
      default: return L + inp(k, 'text', v, 'td-cf', d + ' maxlength="200"');
    }
  };
  const rows = layoutOf(l).map((k) => (k.startsWith('cf:') ? cf(S.fields.find((f) => 'cf:' + f.id === k)) : B[k]())).join('');
  return `<div class="fields">
    <span class="fl" id="fl-list"><span class="fl-n">${esc(label('list'))}</span></span>${t.parent_id ? `<span class="fro" aria-labelledby="fl-list">${esc(l?.name || '')} <small>(same as its parent)</small></span>` : `<button type="button" class="fbtn" data-a="td-list" aria-labelledby="fl-list" aria-haspopup="menu"><span>${esc(l?.name || 'Pick a list')}</span>${icon('chev', 14)}</button>`}
    ${rows}
  </div>
  ${l ? `<div class="td-fieldtools"><button type="button" class="btn dashed" data-a="fld-add" aria-haspopup="menu">${icon('plus', 16)} Add field</button><button type="button" class="btn ghost small" data-a="list-fields">${icon('edit', 15)} Edit fields</button><button type="button" class="btn ghost small" data-a="fld-tpl" aria-haspopup="menu">${icon('layers', 15)} Templates</button></div>
  <p class="td-fieldnote">Fields show on every task in ${esc(l.name)}.</p>` : ''}
  <datalist id="platforms">${PLATFORMS.map((x) => `<option value="${x}">`).join('')}</datalist>`;
}
function descEditor(t, draft) {
  const id = draft ? 'draft' : t.id;
  if (!draft && !S.full[t.id]?.desc_blocks) return `<div class="td-desc loading" aria-busy="true">${t.description ? esc(t.description) : '<span class="muted">Loading…</span>'}</div>`;
  const E = edGet('desc:' + id);
  return `<div class="td-desc">${edHtml('desc:' + id, E.blocks, { label: 'Description', ph: 'Add a description. Type / for blocks, @ to mention someone', add: false })}</div>`;
}
function subRows(t) {
  return t.subtasks.map((b) => {
    const s = { ...b, ...(task(b.id) || {}), list_id: t.list_id };
    const sid = esc(s.id);
    return `<div class="sub${s.status === 'done' ? ' done' : ''}">
      <button type="button" class="check" role="checkbox" aria-checked="${s.status === 'done'}" data-a="sub-check" data-sid="${sid}" aria-label="Done: ${esc(s.title)}"></button>
      <input class="st" value="${esc(s.title)}" aria-label="Subtask" data-ch="sub-title" data-sid="${sid}" data-k="sub-${sid}" maxlength="200">
      <span class="sub-f">
        <button type="button" class="sub-b" data-a="sub-status" data-sid="${sid}" aria-label="Status: ${esc(statusName(s))}" aria-haspopup="menu">${statusPill(s)}</button>
        <button type="button" class="sub-b" data-a="sub-who" data-sid="${sid}" aria-label="Assignee: ${esc(firstName(s.assignee) || 'nobody')}" aria-haspopup="menu" data-tip="${esc(firstName(s.assignee) || 'Assign')}">${s.assignee ? avatar(s.assignee, 'sm') : `<span class="av sm empty">${icon('people', 13)}</span>`}</button>
        <label class="sub-due${s.due && s.due < S.today && s.status !== 'done' ? ' over' : ''}"><span class="sr">Due date</span><input type="date" value="${esc(s.due || '')}" data-ch="sub-due" data-sid="${sid}"></label>
        <button type="button" class="ib" data-a="open-task" data-id="${sid}" aria-label="Open ${esc(s.title)}" data-tip="Open subtask" data-tip-left>${icon('expand', 16)}</button>
        <button type="button" class="ib del" data-a="sub-del" data-sid="${sid}" aria-label="Delete subtask ${esc(s.title)}" data-tip="Delete" data-tip-left>${icon('x', 16)}</button>
      </span></div>`;
  }).join('');
}
function taskDetails(t, mode, draft = false) {
  const parent = t.parent_id ? task(t.parent_id) : null;
  const up = t.parent_id ? `<button type="button" class="td-parent" data-a="open-task" data-id="${esc(t.parent_id)}">${icon('sub', 15)} Subtask of <b>${esc(parent?.title || t.parent_title || 'a task')}</b></button>` : '';
  const head = `${up}<textarea class="td-title auto" rows="1" placeholder="${t.parent_id ? 'Subtask title' : 'Task title'}" aria-label="Title" data-ch="td-title" data-key="td-title" data-k="td-title" maxlength="200">${esc(t.title)}</textarea>
    ${descEditor(t, draft)}`;
  if (draft) {
    return `<div class="td" data-id="">${head}${taskFields(t)}
      <p class="draft-note">Press Enter in the title, or Create task, to add it.</p>
      <div style="display:flex;gap:10px"><button type="button" class="btn primary" data-a="draft-create">Create task</button><button type="button" class="btn ghost" data-a="td-close">Cancel</button></div></div>`;
  }
  const subs = t.parent_id ? '' : `<div class="td-h">Subtasks<small>${t.subtasks_done} of ${t.subtasks_total}</small></div>
    <div class="subs">${subRows(t)}</div>
    <label class="subadd">${icon('plus', 16)}<span class="sr">Add a subtask</span><input placeholder="Add a subtask" data-key="sub-add" data-k="sub-add" maxlength="200"></label>`;
  const acts = t.activity ? t.activity.map((a) => a.kind === 'comment'
    ? `<div class="act">${avatar(a.person, 'sm')}<div class="bubble ${esc(a.person)}"><b>${esc(firstName(a.person))}</b>${esc(a.text)}<time datetime="${esc(a.created_at)}">${esc(ago(a.created_at))}</time></div></div>`
    : `<div class="act">${avatar(a.person, 'sm')}<div class="ev"><b>${esc(firstName(a.person))}</b> ${esc(a.text)} · ${esc(ago(a.created_at))}</div></div>`).join('') : '<p class="muted">Loading activity…</p>';
  const activity = `<div class="td-h">Activity</div>${acts}
    <div class="comment-box"><textarea class="auto" rows="1" placeholder="Comment or @mention…" aria-label="Write a comment" data-key="comment" data-k="comment" maxlength="4000"></textarea><button type="button" class="ib" data-a="comment-send" aria-label="Send comment" data-tip="Send" data-tip-left>${icon('send', 18)}</button></div>`;
  if (mode === 'full') {
    return `<div class="td td-page" data-id="${esc(t.id)}">${taskTop(t, 'full')}<div class="td-stack">${head}<section class="fieldbox" aria-label="Fields">${taskFields(t)}</section>${subs}${activity}</div></div>`;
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
  if (S.draft && !tdId(el)) {
    Object.assign(S.draft, fields);
    if (fields.list_id && !statusesOf(fields.list_id).some((x) => x.id === S.draft.status)) S.draft.status = firstStatus(fields.list_id);
    return renderPanel();
  }
  return patchTask(tdId(el), fields, { quiet });
}
const cur = (el) => (S.draft && !tdId(el) ? S.draft : S.full[tdId(el)] || task(tdId(el)));
actions['td-status'] = (el) => { const t = cur(el); openMenu(el, statusItems(t.list_id, t.status), (v) => (v === '@edit' ? editStatuses(t.list_id) : setField(el, { status: v }))); };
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
actions['td-custom-add'] = (el) => actions['fld-add'](el);
const setCustom = (el, v, quiet) => cur(el) && setField(el, { custom: { ...(cur(el).custom || {}), [el.dataset.id]: v } }, quiet);
changes['td-cf'] = (el) => setCustom(el, el.value.trim(), true);
actions['td-cf-check'] = (el) => { focusKey = null; setCustom(el, (cur(el).custom || {})[el.dataset.id] ? '' : '1'); };
actions['td-cf-select'] = (el) => {
  const f = S.fields.find((x) => x.id === el.dataset.id);
  const v = (cur(el).custom || {})[f.id] || '';
  openMenu(el, [...f.options.map((o) => ({ label: o, value: o, checked: v === o })), { sep: true }, { label: 'New option…', value: '@new' }, ...(v ? [{ label: 'Clear', value: '' }] : [])], async (o) => {
    if (o === '@new') { const n = await ask('New option for ' + f.name, 'Option', '', { okLabel: 'Add option' }); if (n) { await setCustom(el, n); await reloadFields(); } return; }
    setCustom(el, o);
  }, f.options.length > 8 ? { search: 'Find an option' } : {});
};
actions['td-cf-person'] = (el) => {
  const v = (cur(el).custom || {})[el.dataset.id] || '';
  openMenu(el, [...S.people.map((p) => ({ label: p.name, value: p.id, checked: v === p.id, icon: avatar(p.id, 'sm') })), { label: 'Nobody', value: '', checked: !v }], (o) => setCustom(el, o));
};
actions['td-cf-labels'] = (el) => {
  const f = S.fields.find((x) => x.id === el.dataset.id);
  const v = (cur(el).custom || {})[f.id] || [];
  openMenu(el, [...f.options.map((o) => ({ label: o, value: o, checked: v.includes(o) })), { sep: true }, { label: 'New label…', value: '@new' }], async (o) => {
    if (o === '@new') { const n = await ask('New label for ' + f.name, 'Label', '', { okLabel: 'Add label' }); if (n) { await setCustom(el, [...v, n]); await reloadFields(); } return; }
    setCustom(el, v.includes(o) ? v.filter((x) => x !== o) : [...v, o]);
  }, f.options.length > 8 ? { search: 'Find a label' } : {});
};
actions['td-cf-unlabel'] = (el) => setCustom(el, ((cur(el).custom || {})[el.dataset.id] || []).filter((x) => x !== el.dataset.v));
actions['td-cf-unfile'] = async (el) => {
  const files = (cur(el).custom || {})[el.dataset.id] || [];
  const x = files.find((y) => y.id === el.dataset.v);
  if (!await confirmBox('Remove “' + (x?.name || 'this file') + '”?', 'The file is deleted from Nook.', 'Remove file')) return;
  setCustom(el, files.filter((y) => y.id !== el.dataset.v).map((y) => y.id));
};
actions['td-cf-upload'] = (el) => {
  const t = cur(el);
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.onchange = async () => {
    const file = inp.files[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) return toast('That file is over 20 MB.', true);
    const fd = new FormData();
    fd.append('file', file);
    toast('Uploading ' + file.name + '…');
    try { const { task: n } = await api('POST', 'tasks/' + t.id + '/files', fd, { field: el.dataset.id }); upsert(n); renderPanelOrAll(); toast('Added ' + file.name); } catch (e) { fail(e); }
  };
  inp.click();
};
async function reloadFields() { try { const r = await api('GET', 'fields'); S.fields = r.fields; S.fieldNames = r.field_names || S.fieldNames; renderPanelOrAll(); } catch { /* fine */ } }
changes['td-title'] = (el) => { if (!cur(el)) return; if (S.draft && !tdId(el)) { S.draft.title = el.value; return; } if (el.value.trim() && el.value.trim() !== cur(el).title) setField(el, { title: el.value.trim() }); else el.value = cur(el).title; };
changes['td-due'] = (el) => cur(el) && setField(el, { due: el.value || null });
changes['td-platform'] = (el) => cur(el) && setField(el, { platform: el.value.trim() }, true);
changes['td-hours'] = (el) => cur(el) && setField(el, { est_hours: el.value === '' ? null : Number(el.value) }, true);
keys['td-title'] = (el, e) => { if (e.key === 'Enter') { e.preventDefault(); if (S.draft && !tdId(el)) { S.draft.title = el.value; createDraft(); } else el.blur(); } };
actions['draft-create'] = () => createDraft();
actions['td-close'] = () => { const wasFull = S.route.name === 'task'; const t = task(S.route.id); S.draft = null; if (wasFull && t) return go('#/list/' + t.list_id + '/list'); go(withTask(null)); };
actions['td-full'] = (el) => { S.back = location.hash; go('#/task/' + tdId(el)); };
actions['td-side'] = (el) => { const t = task(tdId(el)); go(S.back && S.back.includes(t.id) ? S.back : '#/list/' + t.list_id + '/list?task=' + t.id); };
actions['td-more'] = (el) => {
  const t = cur(el);
  openMenu(el, [{ label: 'Copy link to this task', value: 'copy' }, { label: 'Open its list', value: 'list' }, { sep: true }, { label: 'Delete task', value: 'delete', danger: true }], async (a) => {
    if (a === 'copy') { await navigator.clipboard?.writeText(location.origin + BASE + '#/list/' + t.list_id + '/list?task=' + t.id); toast('Link copied'); }
    if (a === 'list') go('#/list/' + t.list_id + '/list?task=' + t.id);
    if (a === 'delete' && await confirmBox('Delete “' + t.title + '”?', 'Its subtasks and comments go too. This can’t be undone.')) {
      try { await api('DELETE', 'tasks/' + t.id); dropTask(t); toast(t.parent_id ? 'Subtask deleted' : 'Task deleted'); if (t.parent_id) go(S.route.name === 'task' ? '#/task/' + t.parent_id : withTask(t.parent_id)); else if (S.route.name === 'task') go('#/list/' + t.list_id + '/list'); else go(withTask(null)); } catch (e) { fail(e); }
    }
  });
};
async function subCall(method, path, body, keyAfter) {
  try { const { task: t } = await api(method, path, body); upsert(t); if (keyAfter) focusKey = keyAfter; S.route.name === 'task' ? render() : (renderPanel(), refreshRows()); } catch (e) { fail(e); }
}
// Update the subtask counts in rows and cards without redrawing the panel.
function refreshRows() { const k = document.activeElement?.dataset?.k; const sy = scrollY; const p = $('#panel'); render(); scrollTo(0, sy); if (k) $(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); void p; }
actions['sub-check'] = (el) => { const t = cur(el); const s = t.subtasks.find((x) => x.id === el.dataset.sid); subCall('PATCH', 'subtasks/' + s.id, { done: !s.done }); };
actions['sub-status'] = (el) => { const t = cur(el); const s = task(el.dataset.sid) || t.subtasks.find((x) => x.id === el.dataset.sid); openMenu(el, statusItems(t.list_id, s?.status), (v) => (v === '@edit' ? editStatuses(t.list_id) : subCall('PATCH', 'subtasks/' + el.dataset.sid, { status: v }))); };
actions['sub-who'] = (el) => { const s = task(el.dataset.sid) || {}; openMenu(el, [...S.people.map((p) => ({ label: p.name, value: p.id, checked: s.assignee === p.id, icon: avatar(p.id, 'sm') })), { label: 'Nobody', value: '', checked: !s.assignee }], (v) => subCall('PATCH', 'subtasks/' + el.dataset.sid, { assignee: v })); };
changes['sub-due'] = (el) => subCall('PATCH', 'subtasks/' + el.dataset.sid, { due: el.value || null });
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
  const root = edRoot('doc');
  if (root) edSync(root);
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
        : `<div class="docfolders">${docFolders().map((f) => { const n = docsIn(f.id).length; return `<a class="docfolder c-${cn(f.color)}" href="#/docs/f/${esc(f.id)}"><span class="fi">${icon(f.id === 'wiki' ? 'book' : 'folder', 26, 2)}</span><b>${esc(f.name)}</b><small>${n} doc${n === 1 ? '' : 's'}</small></a>`; }).join('')}</div>`}`;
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
  const meta = D ? `<div class="doc-meta"><span class="crumbs"><a href="#/docs">Docs</a> › <a href="#/docs/f/${esc(fkey)}">${esc(docFolder(fkey)?.name)}</a>${D.project_id && project(D.project_id) ? ` › <a class="crumb-ic" href="#/project/${esc(D.project_id)}">${icon('layers', 14)}${esc(project(D.project_id).name)}</a>` : ''}</span> · last edited by ${esc(firstName(D.updated_by) || 'someone')}, ${esc(ago(D.updated_at))} <span id="docsave" class="muted" aria-live="polite"></span><span style="margin-left:auto"></span>${favBtn('doc', D.id)}<button type="button" class="ib" data-a="doc-more" aria-label="Doc options" data-tip="Doc options">${icon('more', 18)}</button></div>` : '';
  const main = !doc(id) && !D ? '<p class="empty">That doc was deleted. <a href="#/docs">See all docs</a></p>'
    : !D ? '<p class="muted doc">Opening the doc…</p>'
    : `<article class="doc solo">${meta}
      <textarea class="doc-title auto" rows="1" data-doc-title aria-label="Doc title" maxlength="160">${esc(D.title)}</textarea>
      ${edHtml('doc', D.blocks, { label: 'Doc content' })}</article>`;
  let panel = detailsPanel();
  if (!panel) {
    const heads = D ? D.blocks.filter((b) => b.type === 'heading' && b.text.trim()) : [];
    const linked = D?.linked_tasks || [];
    panel = panelShell('In this doc', D ? `
      <nav class="toc panel-section" aria-label="Headings">${heads.length ? heads.map((b) => `<a href="#" data-a="toc" data-bid="${esc(b.id)}">${esc(b.text)}</a>`).join('') : '<p class="muted">Add a heading (type /) and it shows up here.</p>'}</nav>
      <div class="panel-section"><h2 class="sec" style="margin-bottom:14px">Linked tasks</h2>${linked.length ? linked.map((t) => { const lt = task(t.id) || t; return `<div class="ltask ${colorOf(lt.space_id)}" role="button" tabindex="0" data-a="open-task" data-id="${esc(lt.id)}"><div class="tt"><b>${esc(lt.title)}</b><small>${esc(statusName(lt))}${lt.due ? ' · ' + esc(dueLabel(lt.due)) : ''}</small></div>${lt.priority ? prioPill(lt.priority) : ''}${avatar(lt.assignee, 'sm')}<button type="button" class="check" role="checkbox" aria-checked="${lt.status === 'done'}" data-a="check" data-id="${esc(lt.id)}" aria-label="Mark done: ${esc(lt.title)}"></button></div>`; }).join('') : '<p class="muted">Type / and pick “Link a task”, or link this doc from a task.</p>'}</div>
      <div class="panel-section"><h2 class="sec" style="margin-bottom:12px">Recent edits</h2>${(D.edits || []).slice(0, 6).map((a) => `<div class="edit-row">${avatar(a.person, 'sm')}<div><b>${esc(firstName(a.person))}</b> ${esc(a.text)}<small>${esc(ago(a.created_at))}</small></div></div>`).join('') || '<p class="muted">No edits yet.</p>'}</div>` : '<p class="muted">Opening the doc…</p>');
  }
  return { main, panel, title: D ? D.title : 'Docs' };
}
afterRender.docs = () => {
  const ti = $('[data-doc-title]');
  if (ti) {
    ti.addEventListener('input', () => { autosize(); scheduleSave(); });
    ti.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const f = $('.editor[data-ed="doc"] .bt'); f ? setCaret(f, 0) : actions['blk-add']($('.editor[data-ed="doc"] .addblock')); } });
    if (S.focusDocTitle) { S.focusDocTitle = false; ti.focus(); ti.select(); }
  }
};
inputs.docq = (el) => { S.docFilter = el.value; const box = $('#docresults'); if (box) box.innerHTML = docSearchResults(); };
actions['doc-search'] = () => { S.docSearch = !S.docSearch; if (!S.docSearch) S.docFilter = ''; focusKey = S.docSearch ? 'docq' : null; render(); };
actions['new-doc'] = async (el) => {
  const sp = el.dataset.space ?? (curDoc()?.space_id || '');
  try {
    const { doc: d } = await api('POST', 'docs', { title: 'Untitled', space: sp || '', ...(el.dataset.folder ? { folder_id: el.dataset.folder } : {}), ...(el.dataset.client ? { list_id: el.dataset.client } : {}), ...(el.dataset.project ? { project_id: el.dataset.project } : {}), blocks: [{ type: 'text', text: '' }] });
    S.docs.push({ ...d, blocks: undefined });
    S.docFull[d.id] = d;
    S.focusDocTitle = true;
    go('#/docs/' + d.id);
  } catch (e) { fail(e); }
};
actions['doc-more'] = (el) => {
  const D = curDoc();
  openMenu(el, [{ header: 'Move to' }, { label: 'Team wiki', value: 'wiki', checked: !D.space_id }, ...S.spaces.flatMap((s) => [{ label: s.name, value: s.id, checked: D.space_id === s.id && !D.folder_id && !D.project_id },
    ...S.folders.filter((f) => f.space_id === s.id).map((f) => ({ label: s.name + ' › ' + f.name, value: 'f:' + f.id, checked: D.folder_id === f.id && !D.project_id, icon: icon('folder', 16) })),
    ...S.projects.filter((p) => p.space_id === s.id).map((p) => ({ label: s.name + ' › ' + (p.folder_id && folder(p.folder_id) ? folder(p.folder_id).name + ' › ' : '') + p.name, value: 'p:' + p.id, checked: D.project_id === p.id, icon: icon('layers', 16) }))]), { sep: true }, { label: 'Delete doc', value: '@delete', danger: true }], async (v) => {
    try {
      if (v === '@delete') {
        if (!await confirmBox('Delete “' + D.title + '”?', 'Tasks and lists linked to it stay, just without the link. This can’t be undone.')) return;
        await api('DELETE', 'docs/' + D.id);
        S.docs = S.docs.filter((d) => d.id !== D.id); delete S.docFull[D.id];
        S.tasks.forEach((t) => { if (t.doc_id === D.id) t.doc_id = null; });
        return go('#/docs/f/' + (D.space_id && space(D.space_id) ? D.space_id : 'wiki'));
      }
      const { doc: n } = await api('PATCH', 'docs/' + D.id, v.startsWith('p:') ? { project_id: v.slice(2) } : v.startsWith('f:') ? { folder_id: v.slice(2) } : { space_id: v === 'wiki' ? '' : v, folder_id: '' });
      const at = { space_id: n.space_id, folder_id: n.folder_id, project_id: n.project_id };
      Object.assign(D, at); Object.assign(doc(D.id), at); render();
    } catch (e) { fail(e); }
  });
};
actions.toc = (el) => { const b = $(`.editor[data-ed="doc"] .blk[data-bid="${CSS.escape(el.dataset.bid)}"]`); if (b) { b.scrollIntoView({ behavior: 'smooth', block: 'center' }); const c = $('.bt', b); if (c) setCaret(c, c.textContent.length); } };
// ---------------------------------------------------------------- Rich editor (docs and task descriptions)
// A block list edited in place. Editors are named: "doc" (the open doc), "desc:<task id>" or "desc:draft".
// Each block is { id, type, text, html?, indent?, ... }: html holds bold, italic, links and @mentions (the server
// cleans it), text is the plain version. Toggles hide the blocks indented under them.
const BLK = {
  text: ['Text', 'T', 'var(--neutral)'], h1: ['Heading 1', 'H1', 'var(--coral-tint)'], h2: ['Heading 2', 'H2', 'var(--coral-tint)'], h3: ['Heading 3', 'H3', 'var(--coral-tint)'],
  bullet: ['Bulleted list', '•', 'var(--butter-tint)'], number: ['Numbered list', '1.', 'var(--butter-tint)'], todo: ['Checklist', '✓', 'var(--sage-tint)'],
  toggle: ['Toggle list', '▸', 'var(--mauve-tint)'], th: ['Toggle heading', '▸H', 'var(--mauve-tint)'], quote: ['Quote', '“', 'var(--neutral)'],
  pullquote: ['Pull quote', '❝', 'var(--neutral)'], callout: ['Callout', '!', 'var(--butter-tint)'], banner: ['Banner', '▬', 'var(--coral-tint)'],
  code: ['Code block', '</>', 'var(--sage-tint)'], divider: ['Divider', '—', 'var(--neutral)'], image: ['Image', '▣', 'var(--sage-tint)'],
  db: ['Database (a list’s tasks)', '▦', 'var(--sage-tint)'], task: ['Link a task', '↗', 'var(--sage-tint)'], mention: ['Mention someone', '@', 'var(--coral-tint)'],
};
const TEXTY = ['text', 'heading', 'bullet', 'number', 'todo', 'toggle', 'callout', 'banner', 'quote', 'pullquote'];
const BCOLORS = [['butter', 'Butter'], ['coral', 'Coral'], ['sage', 'Sage'], ['mauve', 'Mauve'], ['tan', 'Tan'], ['maroon', 'Maroon'], ['neutral', 'Cream']];
const blkKey = (b) => (b.type === 'heading' ? (b.toggle ? 'th' : 'h' + (b.level || 1)) : b.type);
const isToggle = (b) => b.type === 'toggle' || (b.type === 'heading' && b.toggle);
const descTimers = {};
function edGet(edId) {
  if (!edId) return null;
  if (edId === 'doc') { const D = curDoc(); return D ? { blocks: D.blocks, save: scheduleSave } : null; }
  if (edId.startsWith('desc:')) {
    const id = edId.slice(5), t = id === 'draft' ? S.draft : S.full[id];
    if (!t) return null;
    if (!Array.isArray(t.desc_blocks)) t.desc_blocks = [];
    if (!t.desc_blocks.length) t.desc_blocks.push({ id: uid(), type: 'text', text: '' });
    return { blocks: t.desc_blocks, save: () => (id === 'draft' ? null : saveDescSoon(id)) };
  }
  return null;
}
function saveDescSoon(id) {
  clearTimeout(descTimers[id]);
  descTimers[id] = setTimeout(() => saveDesc(id), 800);
}
async function saveDesc(id) {
  clearTimeout(descTimers[id]);
  delete descTimers[id];
  const t = S.full[id];
  if (!t) return;
  $$(`.editor[data-ed="desc:${CSS.escape(id)}"]`).forEach(edSync);
  try {
    const { task: n } = await api('PATCH', 'tasks/' + id, { desc_blocks: t.desc_blocks });
    const local = S.full[id]?.desc_blocks;
    upsert(n);
    if (S.full[id] && local && descTimers[id]) S.full[id].desc_blocks = local; // still typing: keep what's on screen
  } catch (e) { fail(e); }
}
const flushDescs = () => Object.keys(descTimers).forEach((id) => saveDesc(id));
addEventListener('hashchange', flushDescs, true);
addEventListener('beforeunload', (e) => { if (Object.keys(descTimers).length) { flushDescs(); e.preventDefault(); } });

// ---- drawing
function edHtml(edId, blocks, opts = {}) {
  return `<div class="editor${opts.cls ? ' ' + opts.cls : ''}${opts.add === false ? ' noadd' : ''}" data-ed="${esc(edId)}"${opts.ph ? ` data-ph="${esc(opts.ph)}"` : ''} role="group" aria-label="${esc(opts.label || 'Content')}">${edInner(edId, blocks, opts)}</div>`;
}
function edInner(edId, blocks, opts = {}) {
  const last = blocks[blocks.length - 1];
  if (!last || !(TEXTY.includes(last.type) || last.type === 'code')) blocks.push({ id: uid(), type: 'text', text: '' }); // always end on a line you can type in
  let hideBelow = null;
  const runs = {};
  const out = [];
  blocks.forEach((b, i) => {
    const ind = b.indent || 0;
    if (hideBelow !== null && ind > hideBelow) return;
    hideBelow = null;
    Object.keys(runs).forEach((k) => { if (+k > ind) delete runs[k]; });
    if (b.type === 'number') runs[ind] = (runs[ind] || 0) + 1; else delete runs[ind];
    out.push(blockHtml(b, { n: runs[ind], first: i === 0, ph: i === 0 && blocks.length === 1 ? opts.ph : '' }));
    if (isToggle(b) && b.open === false) hideBelow = ind;
  });
  return out.join('') + (opts.add !== false ? `<button type="button" class="btn ghost addblock" data-a="blk-add">${icon('plus', 16)} Add a block</button>` : '');
}
function richOf(b) { return b.html != null && b.html !== '' ? b.html : esc(b.text || ''); }
function dbHtml(b) {
  const l = list(b.list_id);
  if (!l) return `<div class="bdb empty" contenteditable="false"><button type="button" class="btn ghost" data-a="db-pick" data-bid="${esc(b.id)}">${icon('grid', 16)} Pick a list to show</button></div>`;
  const ts = sortTasks(S.tasks.filter((t) => t.list_id === l.id), { key: 'status', dir: 1 });
  return `<div class="bdb" contenteditable="false"><div class="bdb-h">${icon('grid', 16)}<a href="#/list/${esc(l.id)}">${esc(l.name)}</a><small>${ts.length} task${ts.length === 1 ? '' : 's'}</small>
      <button type="button" class="btn ghost small" data-a="db-new" data-list="${esc(l.id)}">${icon('plus', 14)} New task</button></div>
    ${ts.length ? ts.slice(0, 50).map((t) => `<div class="bdb-row${t.status === 'done' ? ' is-done' : ''}" role="button" tabindex="0" data-a="open-task" data-id="${esc(t.id)}"><span class="bdb-t">${esc(t.title)}</span>${statusPill(t)}${avatar(t.assignee, 'sm')}<span class="bdb-d">${t.due ? esc(dueLabel(t.due)) : ''}</span></div>`).join('') : '<p class="muted bdb-none">No tasks in this list yet.</p>'}</div>`;
}
function blockHtml(b, ctx = {}) {
  const ind = b.indent || 0;
  const k = blkKey(b);
  const handle = `<button type="button" class="bh" data-a="blk-menu" data-bid="${esc(b.id)}" aria-label="Block options" data-tip="Drag or click for options" data-tip-left tabindex="-1">${icon('grip', 16)}</button>`;
  const wrap = (inner, extra = '') => `<div class="blk t-${k}${extra}" data-bid="${esc(b.id)}" data-type="${b.type}" style="--ind:${ind}">${handle}${inner}</div>`;
  if (b.type === 'divider') return wrap('<hr>');
  if (b.type === 'task') {
    const t = task(b.task_id);
    return wrap(t ? `<a class="taskchip ${colorOf(t.space_id)}" href="${esc(withTask(t.id))}" contenteditable="false">${esc(t.title)} ${statusPill(t)}</a>` : `<span class="taskchip">${esc(b.text || 'A task that was deleted')}</span>`);
  }
  if (b.type === 'image') {
    return wrap(b.file_id ? `<figure class="bimg w-${esc(b.width || 'full')}" contenteditable="false"><img src="${fileUrl(b.file_id)}" alt="${esc(b.caption || 'Picture')}" loading="lazy">
      <figcaption contenteditable="true" data-cap data-ph="Add a caption" spellcheck="true">${esc(b.caption || '')}</figcaption></figure>`
      : `<div class="bimg empty" contenteditable="false"><button type="button" class="btn ghost" data-a="img-pick" data-bid="${esc(b.id)}">${icon('image', 18)} Upload a picture</button><small class="muted">or paste or drop one here</small></div>`);
  }
  if (b.type === 'db') return wrap(dbHtml(b));
  if (b.type === 'code') return wrap(`<pre class="bt" contenteditable="true" spellcheck="false" role="textbox" aria-multiline="true" aria-label="Code" data-ph="Code">${esc(b.text || '')}</pre>${b.lang ? `<span class="blang">${esc(b.lang)}</span>` : ''}`);
  const label = BLK[k]?.[0] || 'Text';
  const ph = ctx.ph || { h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', th: 'Toggle heading', bullet: 'List item', number: 'List item', todo: 'To-do', toggle: 'Toggle', callout: 'Callout', banner: 'Banner', quote: 'Quote', pullquote: 'Pull quote', text: 'Type / for blocks, @ to mention' }[k];
  let pre = '';
  if (b.type === 'bullet') pre = `<span class="bul" aria-hidden="true"></span>`;
  if (b.type === 'number') pre = `<span class="num" aria-hidden="true">${ctx.n || 1}.</span>`;
  if (b.type === 'todo') pre = `<button type="button" class="check sq" role="checkbox" aria-checked="${!!b.done}" data-a="blk-check" data-bid="${esc(b.id)}" aria-label="Done"></button>`;
  if (isToggle(b)) pre = `<button type="button" class="tg" data-a="blk-toggle" data-bid="${esc(b.id)}" aria-expanded="${b.open !== false}" aria-label="${b.open !== false ? 'Collapse' : 'Expand'}">${icon('chev', 16, 2.4)}</button>`;
  if (b.type === 'callout') pre = `<span class="ci" aria-hidden="true">${icon('bulb', 18)}</span>`;
  const col = b.type === 'callout' || b.type === 'banner' ? ` bc-${esc(b.color || (b.type === 'banner' ? 'coral' : 'butter'))}` : '';
  return wrap(`${pre}<div class="bt" contenteditable="true" spellcheck="true" role="textbox" aria-label="${esc(label)}" data-ph="${esc(ph)}">${richOf(b)}</div>`, (b.type === 'todo' && b.done ? ' done' : '') + col + (isToggle(b) && b.open === false ? ' shut' : ''));
}
function edRoot(edId) { return $(`.editor[data-ed="${CSS.escape(edId)}"]`); }
function edRender(edId, focusId, offset) {
  const root = edRoot(edId), E = edGet(edId);
  if (!root || !E) return;
  root.innerHTML = edInner(edId, E.blocks, { add: !root.classList.contains('noadd'), ph: root.dataset.ph });
  if (focusId) { const el = $(`.blk[data-bid="${CSS.escape(focusId)}"] .bt`, root); if (el) setCaret(el, offset ?? el.textContent.length); }
}
const edRenderAll = () => $$('.editor[data-ed]').forEach((r) => edRender(r.dataset.ed));

// ---- reading what's on screen back into the blocks
function cleanRich(html) { return html.replace(/<br>$/, '').replace(/&nbsp;/g, ' ').replace(/\u200b/g, ''); }
function edSync(root) {
  const E = edGet(root?.dataset.ed);
  if (!E) return;
  $$('.blk', root).forEach((el) => {
    const b = E.blocks.find((x) => x.id === el.dataset.bid);
    if (!b) return;
    const ce = $(':scope > .bt', el);
    if (ce) {
      if (b.type === 'code') b.text = ce.innerText.replace(/\n$/, '');
      else { const h = cleanRich(ce.innerHTML); b.text = ce.innerText.replace(/\u200b/g, '').replace(/\n$/, ''); if (/[<&]/.test(h) && (b.text.trim() || /class="mention"/.test(h))) b.html = h; else delete b.html; }
    }
    const cap = $('[data-cap]', el);
    if (cap) b.caption = cap.textContent;
  });
}
const edSyncAll = () => $$('.editor[data-ed]').forEach(edSync);
function edCapture() {
  const a = document.activeElement;
  const ce = a?.closest?.('.editor[data-ed] .bt');
  if (!ce) return null;
  return { ed: ce.closest('.editor').dataset.ed, bid: ce.closest('.blk').dataset.bid, off: caretOffset(ce) };
}
function edRestore(c) {
  if (!c) return;
  const el = $(`.editor[data-ed="${CSS.escape(c.ed)}"] .blk[data-bid="${CSS.escape(c.bid)}"] .bt`);
  if (el) setCaret(el, c.off);
}
function edCtx(el) {
  const root = el.closest?.('.editor[data-ed]');
  if (!root) return null;
  const E = edGet(root.dataset.ed);
  if (!E) return null;
  const blkEl = el.closest('.blk');
  const i = blkEl ? E.blocks.findIndex((x) => x.id === blkEl.dataset.bid) : -1;
  return { root, edId: root.dataset.ed, E, blocks: E.blocks, blkEl, i, b: E.blocks[i] };
}
function edChanged(c, focusId, off) { if (focusId !== undefined) edRender(c.edId, focusId, off); c.E.save?.(); }

// ---- turning a block into another kind
function setType(c, b, v) {
  const keep = { id: b.id, text: b.text || '', html: b.html, indent: b.indent };
  Object.keys(b).forEach((x) => delete b[x]);
  Object.assign(b, keep);
  if (b.html == null) delete b.html;
  if (!b.indent) delete b.indent;
  if (/^h[123]$/.test(v)) Object.assign(b, { type: 'heading', level: +v[1] });
  else if (v === 'th') Object.assign(b, { type: 'heading', level: 2, toggle: true, open: true });
  else if (v === 'toggle') Object.assign(b, { type: 'toggle', open: true });
  else if (v === 'todo') Object.assign(b, { type: 'todo', done: false });
  else if (v === 'callout') Object.assign(b, { type: 'callout', color: 'butter' });
  else if (v === 'banner') Object.assign(b, { type: 'banner', color: 'coral' });
  else if (v === 'code') { Object.assign(b, { type: 'code', lang: '' }); delete b.html; }
  else b.type = v;
}
function addAfter(c, i, nb) { c.blocks.splice(i + 1, 0, nb); return nb; }
function pickBlock(c, v) {
  const { b, i } = c;
  if (!b) return;
  if (TEXTY.includes(b.type) && /^\/[^\n]{0,24}$/.test(b.text || '')) { b.text = ''; delete b.html; }
  const empty = !b.text;
  const target = () => (empty && TEXTY.includes(b.type) ? b : addAfter(c, i, { id: uid(), type: 'text', text: '', indent: b.indent }));
  if (v === 'divider') { const t = target(); Object.keys(t).forEach((x) => x !== 'id' && x !== 'indent' && delete t[x]); t.type = 'divider'; const nb = addAfter(c, c.blocks.indexOf(t), { id: uid(), type: 'text', text: '', indent: b.indent }); return edChanged(c, nb.id, 0); }
  if (v === 'image') { const t = target(); Object.keys(t).forEach((x) => x !== 'id' && x !== 'indent' && delete t[x]); Object.assign(t, { type: 'image', file_id: '', caption: '', width: 'full' }); edChanged(c, null); return pickImage(c.edId, t.id); }
  if (v === 'db') {
    edRender(c.edId);
    const anchor = $(`.blk[data-bid="${CSS.escape(b.id)}"]`, c.root) || c.root;
    return openMenu(anchor, S.spaces.flatMap((s) => [{ header: s.name }, ...S.lists.filter((l) => l.space_id === s.id).map((l) => ({ label: l.name, value: l.id, hint: l.folder }))]), (lid) => {
      const t = target(); Object.keys(t).forEach((x) => x !== 'id' && x !== 'indent' && delete t[x]); Object.assign(t, { type: 'db', list_id: lid });
      const nb = addAfter(c, c.blocks.indexOf(t), { id: uid(), type: 'text', text: '', indent: b.indent });
      edChanged(c, nb.id, 0);
    }, { search: 'Find a list' });
  }
  if (v === 'task') {
    edRender(c.edId);
    const anchor = $(`.blk[data-bid="${CSS.escape(b.id)}"]`, c.root) || c.root;
    return openMenu(anchor, sortTasks(S.tasks, { key: 'due', dir: 1 }).map((t) => ({ label: t.title, value: t.id, hint: pathOf(t) + (t.status === 'done' ? ' · done' : '') })), (tid) => {
      const t = target(); Object.keys(t).forEach((x) => x !== 'id' && x !== 'indent' && delete t[x]); Object.assign(t, { type: 'task', task_id: tid, text: task(tid)?.title || '' });
      const nb = addAfter(c, c.blocks.indexOf(t), { id: uid(), type: 'text', text: '', indent: b.indent });
      edChanged(c, nb.id, 0);
    }, { search: 'Find a task' });
  }
  if (v === 'mention') { edRender(c.edId, b.id); const ce = $(`.blk[data-bid="${CSS.escape(b.id)}"] .bt`, c.root); if (ce) openMention(ce, false); return; }
  setType(c, b, v);
  edChanged(c, b.id, (b.text || '').length);
}

// ---- the / menu and the @ menu, typed into without leaving the block
let edMenu = null;
function openSlash(ce, q) {
  const keys = Object.keys(BLK).filter((v) => !q || BLK[v][0].toLowerCase().includes(q.toLowerCase()) || v.startsWith(q.toLowerCase()));
  if (!keys.length) { if (edMenu) closeMenu(); edMenu = null; return; }
  edMenu = { kind: 'slash', ce };
  const ms = openMenu(ce.closest('.blk'), [{ header: 'Blocks' }, ...keys.map((v) => ({ label: BLK[v][0], value: v, icon: `<span class="ico" style="background:${BLK[v][2]}">${esc(BLK[v][1])}</span>` }))], (v) => {
    edMenu = null;
    const c = edCtx(ce);
    if (!c) return;
    edSync(c.root);
    pickBlock(c, v);
  }, { keepFocus: true, onClose: () => { edMenu = null; } });
  ms.setActive(0);
}
function openMention(ce, typedAt = true) {
  const sel = getSelection();
  if (!sel.rangeCount) return;
  const at = sel.getRangeAt(0).cloneRange();
  edMenu = { kind: 'mention', ce };
  const ms = openMenu(ce.closest('.blk'), [{ header: 'Mention' }, ...S.people.map((p) => ({ label: p.name, value: p.id, icon: avatar(p.id, 'sm') }))], (pid) => {
    edMenu = null;
    ce.focus();
    const r = at.cloneRange();
    if (typedAt && r.startContainer.nodeType === 3 && r.startOffset > 0) r.setStart(r.startContainer, r.startOffset - 1);
    r.deleteContents();
    const span = document.createElement('span');
    span.className = 'mention';
    span.dataset.person = pid;
    span.contentEditable = 'false';
    span.textContent = '@' + (person(pid)?.name || pid);
    const sp = document.createTextNode('\u00a0');
    r.insertNode(sp);
    r.insertNode(span);
    const after = document.createRange();
    after.setStartAfter(sp);
    after.collapse(true);
    sel.removeAllRanges();
    sel.addRange(after);
    const c = edCtx(ce);
    if (c) { edSync(c.root); c.E.save?.(); }
  }, { keepFocus: true, onClose: () => { edMenu = null; } });
  ms.setActive(0);
}

// ---- typing
function edInput(e) {
  const ce = e.target.closest?.('.editor[data-ed] .bt');
  if (!ce) { const cap = e.target.closest?.('.editor[data-ed] [data-cap]'); if (cap) { const c = edCtx(cap); if (c) { edSync(c.root); c.E.save?.(); } } return; }
  const c = edCtx(ce);
  if (!c?.b) return;
  edSync(c.root);
  const b = c.b;
  if (b.type === 'text' && !b.html) {
    const sc = [[/^### /, 'h3'], [/^## /, 'h2'], [/^# /, 'h1'], [/^[-*] /, 'bullet'], [/^1[.)] /, 'number'], [/^\[ ?\] /, 'todo'], [/^> /, 'callout'], [/^" /, 'quote'], [/^```$/, 'code']];
    for (const [re, v] of sc) {
      if (re.test(b.text)) { b.text = b.text.replace(re, ''); setType(c, b, v); return edChanged(c, b.id, 0); }
    }
    if (b.text === '---') { b.text = ''; c.b = b; return pickBlock(c, 'divider'); }
  }
  if (TEXTY.includes(b.type) && /^\/[^\n]{0,24}$/.test(b.text)) openSlash(ce, b.text.slice(1).trim());
  else if (edMenu?.kind === 'slash') { closeMenu(); edMenu = null; }
  if (e.inputType === 'insertText' && e.data === '@' && b.type !== 'code') {
    const sel = getSelection(), n = sel.anchorNode, o = sel.anchorOffset;
    const before = n?.nodeType === 3 ? n.textContent.slice(0, o - 1) : '';
    if (!before || /\s$/.test(before)) openMention(ce);
  } else if (edMenu?.kind === 'mention' && e.inputType !== 'insertText') { closeMenu(); edMenu = null; }
  c.E.save?.();
}
function splitTail(ce) {
  const sel = getSelection();
  if (!sel.rangeCount) return '';
  const r = sel.getRangeAt(0);
  r.deleteContents();
  const tail = document.createRange();
  tail.setStart(r.startContainer, r.startOffset);
  tail.setEnd(ce, ce.childNodes.length);
  const d = document.createElement('div');
  d.appendChild(tail.extractContents());
  return cleanRich(d.innerHTML);
}
const htmlText = (h) => { const d = document.createElement('div'); d.innerHTML = h.replace(/<br>/g, '\n'); return d.textContent; };
function edKey(e) {
  const ce = e.target.closest?.('.editor[data-ed] .bt');
  const cap = e.target.closest?.('.editor[data-ed] [data-cap]');
  if (cap && e.key === 'Enter') { e.preventDefault(); cap.blur(); return; }
  if (!ce) return;
  const c = edCtx(ce);
  if (!c?.b) return;
  const b = c.b, i = c.i;
  if (edMenu && menuState) {
    if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); return menuState.setActive(menuState.active + 1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); return menuState.setActive(menuState.active - 1); }
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); return menuState.pickActive(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); edMenu = null; return closeMenu(); }
  }
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); e.stopPropagation(); return fmt('link'); }
  if (mod && e.key.toLowerCase() === 'e' && b.type !== 'code') { e.preventDefault(); e.stopPropagation(); return fmt('code'); }
  if (mod && e.shiftKey && e.key.toLowerCase() === 'x') { e.preventDefault(); e.stopPropagation(); return fmt('strike'); }
  const sel = getSelection();
  const collapsed = sel.isCollapsed;
  if (e.key === 'Tab') {
    e.preventDefault(); e.stopPropagation();
    edSync(c.root);
    const off = caretOffset(ce);
    const nInd = Math.max(0, Math.min(4, (b.indent || 0) + (e.shiftKey ? -1 : 1)));
    if (nInd) b.indent = nInd; else delete b.indent;
    return edChanged(c, b.id, off);
  }
  if (e.key === 'Enter' && b.type === 'code' && !mod) { e.preventDefault(); document.execCommand('insertText', false, '\n'); return; }
  if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); document.execCommand('insertLineBreak'); return; }
  if (e.key === 'Enter') {
    e.preventDefault(); e.stopPropagation();
    edSync(c.root);
    const listy = ['bullet', 'number', 'todo', 'toggle', 'quote'].includes(b.type);
    if (listy && !b.text.trim() && !b.html) {
      if (b.indent) { b.indent -= 1; if (!b.indent) delete b.indent; } else setType(c, b, 'text');
      return edChanged(c, b.id, 0);
    }
    const tail = splitTail(ce);
    edSync(c.root);
    const nb = { id: uid(), type: ['bullet', 'number', 'todo'].includes(b.type) ? b.type : 'text', text: htmlText(tail) };
    if (nb.text && /[<&]/.test(tail)) nb.html = tail;
    let ind = b.indent || 0;
    if (isToggle(b) && b.open !== false) ind += 1;
    if (ind) nb.indent = Math.min(4, ind);
    if (nb.type === 'todo') nb.done = false;
    c.blocks.splice(i + 1, 0, nb);
    return edChanged(c, nb.id, 0);
  }
  if (e.key === 'Backspace' && collapsed && caretOffset(ce) === 0) {
    edSync(c.root);
    if (b.type !== 'text') { e.preventDefault(); setType(c, b, 'text'); return edChanged(c, b.id, 0); }
    if (b.indent) { e.preventDefault(); b.indent -= 1; if (!b.indent) delete b.indent; return edChanged(c, b.id, 0); }
    if (i > 0) {
      e.preventDefault();
      const p = c.blocks[i - 1];
      if (!TEXTY.includes(p.type) && p.type !== 'code') { c.blocks.splice(i - 1, 1); return edChanged(c, b.id, 0); }
      const off = (p.text || '').length;
      if (p.type === 'code') p.text = (p.text || '') + (b.text || '');
      else { const h = richOf(p) + richOf(b); p.text = (p.text || '') + (b.text || ''); if (/[<&]/.test(h)) p.html = h; }
      c.blocks.splice(i, 1);
      return edChanged(c, p.id, off);
    }
  }
  const all = () => $$('.bt', c.root);
  if (e.key === 'ArrowUp' && collapsed && caretOffset(ce) === 0) { const a = all(), k = a.indexOf(ce); if (k > 0) { e.preventDefault(); setCaret(a[k - 1], a[k - 1].textContent.length); } else if (c.edId === 'doc') { e.preventDefault(); $('[data-doc-title]')?.focus(); } }
  if (e.key === 'ArrowDown' && collapsed && caretOffset(ce) === ce.textContent.length) { const a = all(), k = a.indexOf(ce); if (k < a.length - 1) { e.preventDefault(); setCaret(a[k + 1], 0); } }
}
function edPaste(e) {
  const ce = e.target.closest?.('.editor[data-ed] .bt, .editor[data-ed] [data-cap]');
  if (!ce) return;
  const c = edCtx(ce);
  if (!c) return;
  const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
  if (files.length && c.b) { e.preventDefault(); return files.forEach((f) => uploadInto(c.edId, c.b.id, f)); }
  e.preventDefault();
  const text = (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\r/g, '');
  const lines = text.split('\n');
  if (c.b?.type === 'code' || ce.matches('[data-cap]') || lines.length === 1) { document.execCommand('insertText', false, ce.matches('[data-cap]') ? text.replace(/\n/g, ' ') : text); return; }
  document.execCommand('insertText', false, lines[0]);
  edSync(c.root);
  const add = lines.slice(1).filter((l) => l.trim()).map((l) => {
    const m = l.match(/^(\s*)(#{1,3} |[-*•] |\d+[.)] |\[( |x)\] |> )?(.*)$/);
    const mk = m[2] || '';
    const type = !mk ? 'text' : mk.startsWith('#') ? 'heading' : mk.startsWith('[') ? 'todo' : mk.startsWith('>') ? 'callout' : /^\d/.test(mk) ? 'number' : 'bullet';
    const nb = { id: uid(), type, text: m[4] };
    if (type === 'heading') nb.level = mk.trim().length;
    if (type === 'todo') nb.done = m[3] === 'x';
    if (type === 'callout') nb.color = 'butter';
    const ind = Math.min(4, Math.floor(m[1].replace(/\t/g, '  ').length / 2));
    if (ind) nb.indent = ind;
    return nb;
  });
  c.blocks.splice(c.i + 1, 0, ...add);
  edChanged(c, add.length ? add[add.length - 1].id : null);
}
document.addEventListener('input', edInput);
document.addEventListener('keydown', edKey, true);
document.addEventListener('paste', edPaste);

// ---- pictures
async function uploadImage(file) {
  const fd = new FormData();
  fd.append('file', file);
  return (await api('POST', 'uploads', fd)).file;
}
async function uploadInto(edId, afterId, file) {
  const E = edGet(edId);
  if (!E) return;
  const i = E.blocks.findIndex((x) => x.id === afterId);
  const cur = E.blocks[i];
  // Fill the block it was dropped on when that is an image block or an empty line; otherwise add one after it.
  const reuse = cur && (cur.type === 'image' || (TEXTY.includes(cur.type) && !cur.text));
  const nb = reuse ? cur : { id: uid() };
  const keep = { caption: nb.type === 'image' ? nb.caption || '' : '', width: nb.type === 'image' ? nb.width || 'full' : 'full', was: nb.type === 'image' ? nb.file_id || '' : '' };
  Object.keys(nb).forEach((x) => x !== 'id' && x !== 'indent' && delete nb[x]);
  Object.assign(nb, { type: 'image', file_id: keep.was, caption: keep.caption, width: keep.width });
  if (!reuse) E.blocks.splice(i + 1, 0, nb);
  edRender(edId);
  toast('Uploading ' + file.name + '…');
  try { const f = await uploadImage(file); nb.file_id = f.id; toast('Picture added'); } catch (err) { fail(err); }
  edRender(edId);
  E.save?.();
}
function pickImage(edId, bid) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = 'image/jpeg,image/png,image/webp,image/gif';
  inp.onchange = () => { if (inp.files[0]) uploadInto(edId, bid, inp.files[0]); };
  inp.click();
}
document.addEventListener('dragover', (e) => { if (e.target.closest?.('.editor[data-ed]') && [...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
document.addEventListener('drop', (e) => {
  const root = e.target.closest?.('.editor[data-ed]');
  const files = [...(e.dataTransfer?.files || [])].filter((f) => f.type.startsWith('image/'));
  if (!root || !files.length) return;
  e.preventDefault();
  edSync(root);
  const blk = e.target.closest('.blk');
  const E = edGet(root.dataset.ed);
  const after = blk?.dataset.bid || E?.blocks[E.blocks.length - 1]?.id;
  files.forEach((f) => uploadInto(root.dataset.ed, after, f));
});

// ---- the formatting bar over selected text
const FMT = [['bold', 'B', 'Bold (Ctrl+B)'], ['italic', 'I', 'Italic (Ctrl+I)'], ['underline', 'U', 'Underline (Ctrl+U)'], ['strike', 'S', 'Strikethrough'], ['code', '</>', 'Inline code (Ctrl+E)'], ['link', icon('link', 15), 'Link (Ctrl+K)'], ['mention', '@', 'Mention someone']];
let fmtBar = null;
function fmtShow() {
  const sel = getSelection();
  const ce = sel.rangeCount && !sel.isCollapsed ? (sel.anchorNode?.parentElement || sel.anchorNode)?.closest?.('.editor[data-ed] .bt') : null;
  if (!ce || ce.tagName === 'PRE') { if (fmtBar) fmtBar.hidden = true; return; }
  if (!fmtBar) {
    fmtBar = document.createElement('div');
    fmtBar.className = 'fmtbar';
    fmtBar.setAttribute('role', 'toolbar');
    fmtBar.setAttribute('aria-label', 'Text formatting');
    fmtBar.innerHTML = FMT.map(([k, l, t]) => `<button type="button" data-fmt="${k}" aria-label="${esc(t)}" title="${esc(t)}" class="f-${k}">${l}</button>`).join('');
    fmtBar.addEventListener('mousedown', (e) => e.preventDefault());
    fmtBar.addEventListener('click', (e) => { const b = e.target.closest('[data-fmt]'); if (b) fmt(b.dataset.fmt); });
    document.body.append(fmtBar);
  }
  fmtBar.hidden = false;
  const r = sel.getRangeAt(0).getBoundingClientRect();
  fmtBar.style.left = Math.max(8, Math.min(innerWidth - fmtBar.offsetWidth - 8, r.left + r.width / 2 - fmtBar.offsetWidth / 2)) + 'px';
  fmtBar.style.top = Math.max(8, r.top - fmtBar.offsetHeight - 8) + scrollY + 'px';
}
document.addEventListener('selectionchange', () => requestAnimationFrame(fmtShow));
async function fmt(k) {
  const sel = getSelection();
  if (!sel.rangeCount) return;
  const ce = (sel.anchorNode?.parentElement || sel.anchorNode)?.closest?.('.editor[data-ed] .bt');
  if (!ce) return;
  if (k === 'bold' || k === 'italic' || k === 'underline') document.execCommand(k);
  else if (k === 'strike') document.execCommand('strikeThrough');
  else if (k === 'code') { const t = sel.toString(); if (t) document.execCommand('insertHTML', false, '<code>' + esc(t) + '</code>'); }
  else if (k === 'mention') { if (!sel.isCollapsed) sel.collapseToEnd(); return openMention(ce, false); }
  else if (k === 'link') {
    const r = sel.getRangeAt(0).cloneRange();
    const url = await ask('Add a link', 'Web address', 'https://', { okLabel: 'Add link', placeholder: 'https://…' });
    ce.focus();
    sel.removeAllRanges();
    sel.addRange(r);
    if (url && /^(https?:\/\/|mailto:)\S+/i.test(url.trim())) {
      if (r.collapsed) document.execCommand('insertHTML', false, `<a href="${esc(url.trim())}">${esc(url.trim())}</a>`);
      else document.execCommand('createLink', false, url.trim());
    } else if (url) toast('Links start with https:// or mailto:', true);
  }
  const c = edCtx(ce);
  if (c) { edSync(c.root); c.E.save?.(); }
  fmtShow();
}

// ---- block buttons
const ctxOf = (el) => { const c = edCtx(el); if (c) edSync(c.root); return c; };
actions['blk-check'] = (el) => { const c = ctxOf(el); if (!c?.b) return; c.b.done = !c.b.done; edChanged(c, null); edRender(c.edId); $(`[data-a="blk-check"][data-bid="${CSS.escape(c.b.id)}"]`)?.focus(); };
actions['blk-toggle'] = (el) => { const c = ctxOf(el); if (!c?.b) return; c.b.open = c.b.open === false; edRender(c.edId); c.E.save?.(); $(`[data-a="blk-toggle"][data-bid="${CSS.escape(c.b.id)}"]`)?.focus(); };
actions['blk-add'] = (el) => {
  const c = ctxOf(el);
  if (!c) return;
  const last = c.blocks[c.blocks.length - 1];
  if (last && last.type === 'text' && !last.text && !last.html) return edRender(c.edId, last.id, 0);
  const nb = { id: uid(), type: 'text', text: '' };
  c.blocks.push(nb);
  edChanged(c, nb.id, 0);
};
actions['img-pick'] = (el) => { const c = ctxOf(el); if (c?.b) pickImage(c.edId, c.b.id); };
actions['db-pick'] = (el) => { const c = ctxOf(el); if (c?.b) { c.b.type = 'text'; pickBlock(c, 'db'); } };
actions['db-new'] = async (el) => {
  const title = await ask('New task in ' + (list(el.dataset.list)?.name || 'this list'), 'Task title', '', { okLabel: 'Add task' });
  if (!title) return;
  try { const { task: t } = await api('POST', 'tasks', { title, list_id: el.dataset.list, assignee: S.me }); upsert(t); edSyncAll(); edRenderAll(); toast('Added: ' + title); } catch (e) { fail(e); }
};
actions['blk-menu'] = (el) => {
  const c = ctxOf(el);
  if (!c?.b) return;
  const b = c.b;
  const items = [];
  if (TEXTY.includes(b.type) || b.type === 'code') items.push({ header: 'Turn into' }, ...['text', 'h1', 'h2', 'h3', 'th', 'bullet', 'number', 'todo', 'toggle', 'quote', 'pullquote', 'callout', 'banner', 'code'].map((v) => ({ label: BLK[v][0], value: 't:' + v, checked: blkKey(b) === v })));
  if (b.type === 'callout' || b.type === 'banner') items.push({ header: 'Color' }, ...BCOLORS.map(([v, l]) => ({ label: l, value: 'c:' + v, checked: b.color === v, icon: `<span class="swatch-dot bc-${v}"></span>` })));
  if (b.type === 'image' && b.file_id) items.push({ header: 'Size' }, ...[['small', 'Small'], ['medium', 'Medium'], ['full', 'Full width']].map(([v, l]) => ({ label: l, value: 'w:' + v, checked: (b.width || 'full') === v })), { label: 'Replace picture', value: 'img' });
  if (b.type === 'code') items.push({ label: 'Language…', value: 'lang', hint: b.lang || 'none' });
  if (b.type === 'db') items.push({ label: 'Show another list', value: 'db' });
  items.push({ sep: true });
  if (c.i > 0) items.push({ label: 'Move up', value: 'up' });
  if (c.i < c.blocks.length - 1) items.push({ label: 'Move down', value: 'down' });
  items.push({ label: 'Indent', value: 'in' }, ...(b.indent ? [{ label: 'Outdent', value: 'out' }] : []), { label: 'Duplicate', value: 'dup' }, { label: 'Delete block', value: 'del', danger: true });
  openMenu(el, items, async (v) => {
    const i = c.blocks.indexOf(b);
    if (v.startsWith('t:')) { setType(c, b, v.slice(2)); return edChanged(c, b.id); }
    if (v.startsWith('c:')) { b.color = v.slice(2); return edChanged(c, null), edRender(c.edId); }
    if (v.startsWith('w:')) { b.width = v.slice(2); edRender(c.edId); return c.E.save?.(); }
    if (v === 'img') return pickImage(c.edId, b.id);
    if (v === 'db') { b.type = 'text'; b.text = ''; c.i = i; c.b = b; return pickBlock(c, 'db'); }
    if (v === 'lang') { const l = await ask('Code language', 'Language (shown on the block)', b.lang || '', { placeholder: 'e.g. html, css, js' }); if (l !== null && l !== undefined) { b.lang = l.trim().slice(0, 20); edRender(c.edId); c.E.save?.(); } return; }
    if (v === 'up' || v === 'down') { const j = v === 'up' ? i - 1 : i + 1; [c.blocks[i], c.blocks[j]] = [c.blocks[j], c.blocks[i]]; return edChanged(c, TEXTY.includes(b.type) ? b.id : null); }
    if (v === 'in' || v === 'out') { const n = Math.max(0, Math.min(4, (b.indent || 0) + (v === 'in' ? 1 : -1))); if (n) b.indent = n; else delete b.indent; edRender(c.edId); return c.E.save?.(); }
    if (v === 'dup') { const nb = JSON.parse(JSON.stringify(b)); nb.id = uid(); c.blocks.splice(i + 1, 0, nb); edRender(c.edId); return c.E.save?.(); }
    if (v === 'del') { c.blocks.splice(i, 1); if (!c.blocks.length) c.blocks.push({ id: uid(), type: 'text', text: '' }); edRender(c.edId, c.blocks[Math.max(0, i - 1)].id); return c.E.save?.(); }
  });
};
// Clicking the empty space under the last block puts the cursor there.
document.addEventListener('mousedown', (e) => {
  const root = e.target.classList?.contains('editor') && e.target.dataset.ed ? e.target : null;
  if (!root) return;
  const a = $$('.bt', root);
  const last = a[a.length - 1];
  if (last && e.clientY > last.getBoundingClientRect().bottom) { e.preventDefault(); setCaret(last, last.textContent.length); }
});

// ---------------------------------------------------------------- Settings & API
// ---------------------------------------------------------------- Fields: the shared library, each list's fields, templates
// Custom fields live in one library, so a field like "Package" is the same field in every list that shows it
// (and lines up in Everything). Each list picks which fields its tasks show, in its own order.
const hasOpts = (type) => type === 'select' || type === 'labels';
async function saveLibrary(body) { const r = await api('PUT', 'fields', body); S.fields = r.fields; S.fieldNames = r.field_names || {}; return r; }
async function saveLayout(l, keys) { const { list: n } = await api('PATCH', 'lists/' + l.id, { fields: keys }); Object.assign(l, n); return n; }
const taskList = (el) => list((el && cur(el)?.list_id) || (S.route.name === 'list' ? S.route.id : ''));
// Add a field to a list: one from the library (so nothing is made twice) or a new one.
actions['fld-add'] = (el) => {
  const l = taskList(el);
  if (!l) return;
  const have = layoutOf(l);
  const lib = S.fields.filter((f) => !have.includes('cf:' + f.id));
  const built = LAYOUT_KEYS.filter((k) => !have.includes(k));
  openMenu(el, [{ label: 'New field…', value: '@new', icon: icon('plus', 16) },
    ...(lib.length ? [{ header: 'Your fields' }, ...lib.map((f) => ({ label: f.name, value: 'cf:' + f.id, hint: FIELD_TYPE_NAME[f.type] }))] : []),
    ...(built.length ? [{ header: 'Built-in fields' }, ...built.map((k) => ({ label: label(k), value: k }))] : [])], async (k) => {
    if (k === '@new') return newFieldDialog(l);
    try { await saveLayout(l, [...layoutOf(l), k]); renderPanelOrAll(); render(); toast('Added ' + label(k) + ' to ' + l.name); } catch (e) { fail(e); }
  }, { search: 'Find or name a field' });
};
function newFieldDialog(l, { onDone } = {}) {
  const d = dialog(`<form><h2>New field</h2><p>It shows on every task in ${esc(l.name)}. You can add it to other lists later from “Your fields”.</p>
    <label class="field"><span>Name</span><input name="name" required maxlength="40" autofocus placeholder="e.g. Package"></label>
    <label class="field"><span>Type</span><select name="type">${FIELD_TYPES.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select></label>
    <label class="field" data-opts hidden><span>Options <small>(one per line; you can add more later)</small></span><textarea name="options" rows="4" placeholder="Basic&#10;Plus&#10;VIP"></textarea></label>
    <p class="muted fm-dupe" hidden></p>
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Add field</button></div></form>`);
  const form = $('form', d);
  $('[data-x]', d).onclick = closeDialog;
  const same = () => S.fields.find((f) => f.name.toLowerCase() === form.name.value.trim().toLowerCase());
  form.addEventListener('input', () => {
    const m = same(), note = $('.fm-dupe', form);
    note.hidden = !m;
    if (m) note.textContent = `You already have a field called “${m.name}” (${FIELD_TYPE_NAME[m.type]}). Adding it uses that one, so it matches across lists.`;
  });
  form.addEventListener('change', (e) => { if (e.target.name === 'type') $('[data-opts]', form).hidden = !hasOpts(e.target.value); });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const name = form.name.value.trim();
    try {
      let f = same();
      if (!f) {
        const options = form.options.value.split('\n').map((x) => x.trim()).filter(Boolean);
        await saveLibrary({ fields: [...S.fields, { id: '', name, type: form.type.value, options }] });
        f = S.fields.find((x) => x.name.toLowerCase() === name.toLowerCase());
      }
      if (!layoutOf(l).includes('cf:' + f.id)) await saveLayout(l, [...layoutOf(l), 'cf:' + f.id]);
      closeDialog(); render(); onDone?.(); toast('Added ' + f.name + ' to ' + l.name);
    } catch (err) { fail(err); }
  };
}
// The … next to a field in the task panel.
actions['fld-menu'] = (el) => {
  const k = el.dataset.f, l = taskList(el);
  if (!l) return;
  const f = k.startsWith('cf:') ? S.fields.find((x) => 'cf:' + x.id === k) : null;
  const keys0 = layoutOf(l), i = keys0.indexOf(k);
  openMenu(el, [{ label: 'Rename', value: 'rename', hint: f ? 'Renames it in every list' : '' },
    ...(f && hasOpts(f.type) ? [{ label: 'Edit options', value: 'opts' }] : []),
    ...(f ? [{ label: 'Change type', value: 'type', hint: FIELD_TYPE_NAME[f.type] }] : []),
    ...(i > 0 ? [{ label: 'Move up', value: 'up' }] : []), ...(i < keys0.length - 1 ? [{ label: 'Move down', value: 'down' }] : []),
    { sep: true }, { label: 'Remove from ' + l.name, value: 'hide', hint: 'Values stay saved if you add it back' },
    ...(f ? [{ label: 'Delete field everywhere', value: 'delete', danger: true }] : [])], async (a) => {
    try {
      if (a === 'rename') {
        const n = await ask('Rename field', 'Name', label(k), { note: f ? 'This field is shared, so the new name shows in every list that has it.' : '' });
        if (!n) return;
        if (f) await saveLibrary({ fields: S.fields.map((x) => (x.id === f.id ? { ...x, name: n } : x)) });
        else await saveLibrary({ names: { ...S.fieldNames, [k]: n === BUILTIN_NAME[k] ? '' : n } });
      }
      if (a === 'opts') return optionsDialog(f);
      if (a === 'type') {
        return openMenu(el, FIELD_TYPES.map(([t, n]) => ({ label: n, value: t, checked: f.type === t })), async (t) => {
          if (t === f.type || !await confirmBox('Make ' + f.name + ' a ' + FIELD_TYPE_NAME[t].toLowerCase() + ' field?', 'Values that don’t fit the new type are cleared on every task. ' + (t === 'file' || f.type === 'file' ? 'Files can’t be turned into other values, so they are cleared too.' : ''), 'Change type')) return;
          try { await saveLibrary({ fields: S.fields.map((x) => (x.id === f.id ? { ...x, type: t } : x)) }); await reload(); } catch (e) { fail(e); }
        });
      }
      if (a === 'up' || a === 'down') { const n = [...keys0]; const j = a === 'up' ? i - 1 : i + 1; [n[i], n[j]] = [n[j], n[i]]; await saveLayout(l, n); }
      if (a === 'hide') { await saveLayout(l, keys0.filter((x) => x !== k)); toast(label(k) + ' removed from ' + l.name); }
      if (a === 'delete') {
        const others = S.lists.filter((x) => x.id !== l.id && layoutOf(x).includes(k)).length;
        if (!await confirmBox('Delete “' + f.name + '” everywhere?', 'It goes from every list' + (others ? ` (${others} other${others === 1 ? '' : 's'} use it)` : '') + ' and its values are cleared on every task. To take it off just this list, use Remove instead.', 'Delete field')) return;
        await saveLibrary({ fields: S.fields.filter((x) => x.id !== f.id) });
        return reload();
      }
      render();
    } catch (e) { fail(e); }
  });
};
function optionsDialog(f) {
  const d = dialog(`<form><h2>${esc(f.name)} options</h2><p>One per line. Removing an option clears it on tasks that have it.</p>
    <label class="field"><span>Options</span><textarea name="o" rows="8" autofocus>${esc(f.options.join('\n'))}</textarea></label>
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Save options</button></div></form>`);
  $('[data-x]', d).onclick = closeDialog;
  $('form', d).onsubmit = async (e) => {
    e.preventDefault();
    const options = e.target.o.value.split('\n').map((x) => x.trim()).filter(Boolean);
    try { await saveLibrary({ fields: S.fields.map((x) => (x.id === f.id ? { ...x, options } : x)) }); closeDialog(); await reload(); toast('Options saved'); } catch (err) { fail(err); }
  };
}
// A list's fields in one place: order, names, types, options; add and remove.
actions['list-fields'] = (el) => { const l = taskList(el); if (l) listFieldsDialog(l); };
function listFieldsDialog(l) {
  const W = { rows: layoutOf(l).map((k) => { const f = S.fields.find((x) => 'cf:' + x.id === k); return { k, name: label(k), type: f ? f.type : '', options: f ? [...f.options] : [] }; }) };
  const d = dialog('<form class="fm"></form>', { wide: true });
  const form = $('form', d);
  const draw = (focus) => {
    const have = W.rows.map((r) => r.k);
    const lib = S.fields.filter((f) => !have.includes('cf:' + f.id)), built = LAYOUT_KEYS.filter((k) => !have.includes(k));
    form.innerHTML = `<h2>${esc(l.name)} fields</h2><p>Every task in this list shows these fields, in this order. Custom fields are shared across lists, so renaming one or changing its type changes it everywhere. Removing a field here only takes it off this list.</p>
      ${W.rows.map((r, i) => `<div class="fm-row lf-row" data-i="${i}">
        <input name="name" value="${esc(r.name)}" aria-label="Field name" maxlength="40" data-i="${i}" placeholder="Field name">
        ${r.k.startsWith('cf:') || r.k.startsWith('new:') ? `<select name="type" aria-label="Type of ${esc(r.name || 'field')}" data-i="${i}">${FIELD_TYPES.map(([k, n]) => `<option value="${k}" ${r.type === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : '<span class="muted lf-b">Built-in</span>'}
        <span class="lf-tools"><button type="button" class="ib" data-up="${i}" aria-label="Move ${esc(r.name)} up" ${i ? '' : 'disabled'}>${icon('up', 16)}</button><button type="button" class="ib" data-down="${i}" aria-label="Move ${esc(r.name)} down" ${i < W.rows.length - 1 ? '' : 'disabled'}>${icon('down', 16)}</button><button type="button" class="ib" data-del="${i}" aria-label="Remove ${esc(r.name || 'this field')} from this list" data-tip="Remove from this list" data-tip-left>${icon('x', 16)}</button></span>
        ${hasOpts(r.type) ? `<input name="options" class="fm-opts" value="${esc(r.options.join(', '))}" placeholder="Options, separated by commas" aria-label="Options for ${esc(r.name || 'this field')}" data-i="${i}">` : ''}
      </div>`).join('') || '<p class="muted">No fields. Tasks here only have a title and list.</p>'}
      <div class="lf-add"><label class="field" style="margin:0;flex:1"><span>Add a field</span><select name="add"><option value="">Pick a field…</option><option value="@new">New field</option>
        ${lib.length ? `<optgroup label="Your fields">${lib.map((f) => `<option value="cf:${esc(f.id)}">${esc(f.name)} (${esc(FIELD_TYPE_NAME[f.type])})</option>`).join('')}</optgroup>` : ''}
        ${built.length ? `<optgroup label="Built-in fields">${built.map((k) => `<option value="${k}">${esc(label(k))}</option>`).join('')}</optgroup>` : ''}</select></label></div>
      <div class="row"><button type="button" class="btn ghost" data-tpl aria-haspopup="menu">${icon('layers', 16)} Templates</button><span style="flex:1"></span><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Save fields</button></div>`;
    $('[data-x]', form).onclick = closeDialog;
    if (focus) $(focus, form)?.focus();
  };
  form.addEventListener('input', (e) => {
    const t = e.target, i = +t.dataset.i;
    if (t.name === 'name') W.rows[i].name = t.value;
    if (t.name === 'options') W.rows[i].options = t.value.split(',').map((x) => x.trim()).filter(Boolean);
  });
  form.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name === 'type') { W.rows[+t.dataset.i].type = t.value; draw(`select[data-i="${t.dataset.i}"]`); }
    if (t.name === 'add' && t.value) {
      const v = t.value;
      if (v === '@new') W.rows.push({ k: 'new:' + Date.now(), name: '', type: 'text', options: [] });
      else { const f = S.fields.find((x) => 'cf:' + x.id === v); W.rows.push({ k: v, name: label(v), type: f ? f.type : '', options: f ? [...f.options] : [] }); }
      draw(v === '@new' ? `input[name="name"][data-i="${W.rows.length - 1}"]` : 'select[name="add"]');
    }
  });
  form.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const sw = (i, j) => { [W.rows[i], W.rows[j]] = [W.rows[j], W.rows[i]]; };
    if (b.dataset.up) { sw(+b.dataset.up, +b.dataset.up - 1); draw(`[data-up="${+b.dataset.up - 1}"]`); }
    if (b.dataset.down) { sw(+b.dataset.down, +b.dataset.down + 1); draw(`[data-down="${+b.dataset.down + 1}"]`); }
    if (b.dataset.del) { W.rows.splice(+b.dataset.del, 1); draw('select[name="add"]'); }
    if (b.hasAttribute('data-tpl')) templatesMenu(b, l);
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const rows = W.rows.filter((r) => r.name.trim());
    const fields = S.fields.map((f) => { const r = rows.find((x) => x.k === 'cf:' + f.id); return r ? { ...f, name: r.name.trim(), type: r.type, options: r.options } : f; });
    const names = { ...S.fieldNames };
    rows.filter((r) => LAYOUT_KEYS.includes(r.k)).forEach((r) => { names[r.k] = r.name.trim() === BUILTIN_NAME[r.k] ? '' : r.name.trim(); });
    // A new field with the name of one you already have uses that one.
    rows.filter((r) => r.k.startsWith('new:')).forEach((r) => {
      const m = fields.find((f) => f.name.toLowerCase() === r.name.trim().toLowerCase());
      if (m) r.k = 'cf:' + m.id; else fields.push({ id: '', name: r.name.trim(), type: r.type, options: r.options });
    });
    const changed = S.fields.filter((f) => { const n = fields.find((x) => x.id === f.id); return n && n.type !== f.type; });
    if (changed.length && !await confirmBox('Change the type of ' + changed.map((f) => '“' + f.name + '”').join(', ') + '?', 'It changes in every list, and values that don’t fit the new type are cleared.', 'Change and save')) return;
    try {
      await saveLibrary({ fields, names });
      const keys0 = rows.map((r) => (r.k.startsWith('new:') ? 'cf:' + (S.fields.find((f) => f.name.toLowerCase() === r.name.trim().toLowerCase())?.id || '') : r.k)).filter((k) => k !== 'cf:');
      await saveLayout(l, [...new Set(keys0)]);
      closeDialog();
      if (changed.length) await reload(); else render();
      toast('Fields saved for ' + l.name);
    } catch (err) { fail(err); }
  };
  draw();
}
// Field templates: a saved set of fields to give other lists.
actions['fld-tpl'] = (el) => { const l = taskList(el); if (l) templatesMenu(el, l); };
async function saveTemplates(templates) { S.templates = (await api('PUT', 'field-templates', { templates })).field_templates; }
function templatesMenu(anchor, l) {
  const T = S.templates;
  openMenu(anchor, [{ label: 'Save ' + l.name + '’s fields as a template', value: '@save', icon: icon('plus', 16) },
    ...(T.length ? [{ header: 'Use a template on ' + l.name }, ...T.map((t) => ({ label: t.name, value: t.id, hint: t.fields.map(label).join(', ') }))] : []),
    ...(T.length ? [{ sep: true }, { label: 'Use a template on other lists…', value: '@other' }, { label: 'Delete a template…', value: '@del' }] : [])], async (v) => {
    try {
      if (v === '@save') {
        const name = await ask('Save as a template', 'Template name', l.name + ' fields', { okLabel: 'Save template', note: 'Saves the ' + layoutOf(l).length + ' fields this list shows, so you can give them to other lists.' });
        if (name) { await saveTemplates([...T, { name, fields: layoutOf(l) }]); toast('Saved the template “' + name + '”'); }
        return;
      }
      if (v === '@other') return T.length === 1 ? applyTemplateDialog(T[0], l) : openMenu(anchor, T.map((t) => ({ label: t.name, value: t.id })), (id) => applyTemplateDialog(T.find((t) => t.id === id), l));
      if (v === '@del') {
        return openMenu(anchor, T.map((t) => ({ label: t.name, value: t.id, danger: true })), async (id) => {
          const t = T.find((x) => x.id === id);
          if (await confirmBox('Delete the template “' + t.name + '”?', 'Lists that used it keep their fields.', 'Delete template')) { try { await saveTemplates(T.filter((x) => x.id !== id)); toast('Template deleted'); } catch (e) { fail(e); } }
        });
      }
      const t = T.find((x) => x.id === v);
      if (t && await confirmBox('Use “' + t.name + '” on ' + l.name + '?', 'The list shows the template’s fields instead of its own: ' + t.fields.map(label).join(', ') + '. Values already filled in stay saved.', 'Use template')) {
        await saveLayout(l, t.fields); closeDialog(); render(); toast(l.name + ' now uses “' + t.name + '”');
      }
    } catch (e) { fail(e); }
  });
}
function applyTemplateDialog(t, here) {
  const d = dialog(`<form><h2>Use “${esc(t.name)}”</h2><p>Pick the lists that should show these fields: ${esc(t.fields.map(label).join(', '))}.</p>
    <div class="tpl-lists">${S.spaces.filter((s) => s.kind !== 'clients').map((s) => { const ls = S.lists.filter((x) => x.space_id === s.id); return ls.length ? `<fieldset><legend>${esc(s.name)}</legend>${ls.map((x) => `<label class="cbx"><input type="checkbox" name="l" value="${esc(x.id)}" ${here && x.id === here.id ? 'checked' : ''}><span>${esc(x.name)}</span></label>`).join('')}</fieldset>` : ''; }).join('')}</div>
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">Use template</button></div></form>`, { wide: true });
  $('[data-x]', d).onclick = closeDialog;
  $('form', d).onsubmit = async (e) => {
    e.preventDefault();
    const ids = $$('input[name="l"]:checked', d).map((x) => x.value);
    if (!ids.length) return toast('Pick at least one list.', true);
    try { for (const id of ids) await saveLayout(list(id), t.fields); closeDialog(); render(); toast('“' + t.name + '” is on ' + ids.length + ' list' + (ids.length === 1 ? '' : 's')); } catch (err) { fail(err); }
  };
}
// The field library: every custom field, plus renaming built-in ones.
function fieldsManager({ add = false } = {}) {
  const W = { fields: S.fields.map((f) => ({ ...f, options: [...f.options] })), names: { ...S.fieldNames } };
  if (add) W.fields.push({ id: '', name: '', type: 'text', options: [] });
  const d = dialog('<form class="fm"></form>', { wide: true });
  const form = $('form', d);
  const uses = (f) => S.lists.filter((l) => layoutOf(l).includes('cf:' + f.id)).length;
  const draw = (focus) => {
    form.innerHTML = `<h2>Fields</h2><p>All your custom fields, shared by every list, so the same field lines up across lists and in Everything. Add a field to a list from any of its tasks. You can also rename the built-in fields.</p>
      <h3 class="fm-h">Custom fields</h3>
      ${W.fields.map((f, i) => `<div class="fm-row" data-i="${i}">
        <input name="name" value="${esc(f.name)}" placeholder="Field name, e.g. Price" aria-label="Field name" maxlength="40" data-i="${i}">
        <select name="type" aria-label="Type of ${esc(f.name || 'field')}" data-i="${i}">${FIELD_TYPES.map(([k, l]) => `<option value="${k}" ${f.type === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <button type="button" class="ib" data-del="${i}" aria-label="Delete ${esc(f.name || 'this field')}" data-tip="Delete field" data-tip-left>${icon('trash', 18)}</button>
        ${hasOpts(f.type) ? `<input name="options" class="fm-opts" value="${esc(f.options.join(', '))}" placeholder="Options, separated by commas" aria-label="Options for ${esc(f.name || 'this field')}" data-i="${i}">` : ''}
        ${f.id ? `<small class="muted fm-uses">${uses(f) ? 'On ' + uses(f) + ' list' + (uses(f) === 1 ? '' : 's') : 'Not on any list yet'}</small>` : ''}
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
    const retyped = S.fields.filter((f) => fields.some((x) => x.id === f.id && x.type !== f.type));
    if (gone.length && !await confirmBox('Delete ' + gone.map((f) => '“' + f.name + '”').join(', ') + '?', 'It goes from every list, and its values are cleared on every task.', 'Delete and save')) return;
    if (retyped.length && !await confirmBox('Change the type of ' + retyped.map((f) => '“' + f.name + '”').join(', ') + '?', 'Values that don’t fit the new type are cleared on every task.', 'Change and save')) return;
    try {
      await saveLibrary({ fields, names: W.names });
      closeDialog(); await reload(); toast('Fields saved');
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
    <fieldset class="field pick"><legend>Color <small>for the space and every icon in it</small></legend><div class="swatches">${SPACE_COLORS.map(([c, l]) => `<label class="swatch c-${c}" data-tip="${l}"><input type="radio" name="color" value="${c}" ${(sp ? sp.color === c : c === 'sage') ? 'checked' : ''}><span aria-hidden="true"></span><span class="sr">${l}</span></label>`).join('')}
      <label class="swatch custom" data-tip="Custom color"><input type="radio" name="color" value="custom" ${isHex(sp?.color) ? 'checked' : ''}><span aria-hidden="true" style="--c:${isHex(sp?.color) ? sp.color : '#3a7ca5'}"></span><span class="sr">Custom color</span></label>
      <label class="hexpick"><span>Custom</span><input type="color" name="hex" value="${isHex(sp?.color) ? sp.color : '#3a7ca5'}" aria-label="Pick a custom color"></label></div></fieldset>
    <fieldset class="field pick"><legend>Icon</legend><div class="icons">${SPACE_ICONS.map((n, i) => `<label class="iconpick"><input type="radio" name="icon" value="${n}" ${(sp ? sp.icon === n : i === SPACE_ICONS.length - 1) ? 'checked' : ''}><span>${icon(n, 20, 2)}</span><span class="sr">${n}</span></label>`).join('')}</div></fieldset>
    <div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn primary">${sp ? 'Save' : 'Make space'}</button></div></form>`);
  $('[data-x]', d).onclick = closeDialog;
  $('input[name="hex"]', d).addEventListener('input', (e) => { const r = $('input[value="custom"]', d); r.checked = true; r.nextElementSibling.style.setProperty('--c', e.target.value); });
  $('form', d).onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const body = { name: f.name.value, color: f.color.value === 'custom' ? f.hex.value : f.color.value, icon: f.icon.value, ...(f.kind ? { kind: f.kind.value } : {}) };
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
actions['space-add'] = (el) => space(el.dataset.id)?.kind === 'clients' ? openMenu(el, [{ label: 'New branch', value: 'branch', icon: icon('branch', 18) }, { label: 'New client', value: 'client', icon: icon('people', 18) }], (v) => (v === 'branch' ? newBranch(el.dataset.id) : newClientDialog(el.dataset.id, '', ''))) : openMenu(el, [{ label: 'New folder', value: 'folder', icon: icon('folder', 18) }, { label: 'New project', value: 'project', icon: icon('layers', 18) }, { label: 'New list', value: 'list', icon: icon('list', 18) }, { label: 'New doc', value: 'doc', icon: icon('doc', 18) }], (v) => {
  if (v === 'folder') newFolder(el.dataset.id);
  if (v === 'project') newProject(el.dataset.id, '');
  if (v === 'list') newListDialog(el.dataset.id, '');
  if (v === 'doc') { const b = document.createElement('button'); b.dataset.space = el.dataset.id; actions['new-doc'](b); }
});
actions['folder-add'] = (el) => {
  const f = folder(el.dataset.id);
  if (!f) return;
  if (space(f.space_id)?.kind === 'clients') return newClientDialog(f.space_id, f.id, '');
  openMenu(el, [{ label: 'New project', value: 'project', icon: icon('layers', 18) }, { label: 'New list', value: 'list', icon: icon('list', 18) }, { label: 'New doc', value: 'doc', icon: icon('doc', 18) }], (v) => {
    if (v === 'project') newProject(f.space_id, f.id);
    if (v === 'list') newListDialog(f.space_id, f.name);
    if (v === 'doc') { const b = document.createElement('button'); b.dataset.space = f.space_id; b.dataset.folder = f.id; actions['new-doc'](b); }
  });
};
const newProjectDoc = (p) => { const b = document.createElement('button'); b.dataset.space = p.space_id; b.dataset.project = p.id; actions['new-doc'](b); };
actions['project-add'] = (el) => {
  const p = project(el.dataset.id);
  if (!p) return;
  openMenu(el, [{ label: 'New list', value: 'list', icon: icon('list', 18) }, { label: 'New doc', value: 'doc', icon: icon('doc', 18) }], (v) => (v === 'list' ? newListDialog(p.space_id, '', p.id) : newProjectDoc(p)));
};
async function newProject(spaceId, folderId) {
  const name = await ask('New project', 'Project name', '', { placeholder: 'e.g. Spring launch', okLabel: 'Make project', note: 'A project groups lists. You can add lists to it next.' });
  if (!name) return;
  try {
    const { project: p } = await api('POST', 'projects', { space: spaceId, folder_id: folderId || '', name });
    S.projects.push(p); openSpace(spaceId); if (folderId) { S.ui.sbOpen['f:' + folderId] = true; saveUi(); }
    toast('Project “' + name + '” added'); go('#/project/' + p.id);
  } catch (e) { fail(e); }
}
async function reload() { try { applyBoot(await api('GET', 'boot')); S.full = {}; render(); } catch (e) { fail(e); } }
// Pick the view a space, folder, project or list opens in.
function defaultViewMenu(anchor, path, x) {
  openMenu(anchor, [{ header: 'Opens in' }, ...Object.entries(VIEW_NAME).map(([v, n]) => ({ label: n, value: v, checked: (x.default_view || 'list') === v }))], async (v) => {
    try {
      const r = await api('PATCH', path + '/' + x.id, { default_view: v });
      Object.assign(x, r.space || r.folder || r.project || r.list || { default_view: v });
      toast('Opens in ' + VIEW_NAME[v] + ' view from now on');
      const kind = path.replace(/s$/, '');
      go('#/' + kind + '/' + x.id + '/' + v);
    } catch (e) { fail(e); }
  });
}
actions['project-more'] = (el) => {
  const p = project(el.dataset.id);
  if (!p) return;
  openMenu(el, [{ label: 'New list in this project', value: 'list' }, { label: 'New doc in this project', value: 'doc' }, { sep: true }, { label: 'Rename project', value: 'rename' }, { label: 'Move to a folder', value: 'move' },
    { label: 'Default view', value: 'dview', hint: VIEW_NAME[p.default_view || 'list'] }, { label: isFav('project', p.id) ? 'Remove from favorites' : 'Add to favorites', value: 'fav' }, { sep: true },
    { label: 'Delete project', value: 'delete', danger: true }], async (a) => {
    try {
      if (a === 'list') newListDialog(p.space_id, '', p.id);
      if (a === 'doc') newProjectDoc(p);
      if (a === 'fav') toggleFav('project', p.id);
      if (a === 'dview') defaultViewMenu(el, 'projects', p);
      if (a === 'rename') { const n = await ask('Rename project', 'Project name', p.name); if (n && n !== p.name) { const { project: x } = await api('PATCH', 'projects/' + p.id, { name: n }); Object.assign(p, x); render(); } }
      if (a === 'move') openMenu(el, [{ label: 'No folder', value: '', checked: !p.folder_id }, ...S.folders.filter((f) => f.space_id === p.space_id).map((f) => ({ label: f.name, value: f.id, checked: p.folder_id === f.id, icon: icon('folder', 16) }))], async (fid) => {
        try { await api('PATCH', 'projects/' + p.id, { folder_id: fid, space_id: p.space_id }); await reload(); } catch (e) { fail(e); }
      });
      if (a === 'delete' && await confirmBox('Delete the project “' + p.name + '”?', 'Its lists, docs and tasks stay, moved up to ' + (p.folder_id && folder(p.folder_id) ? folder(p.folder_id).name : space(p.space_id)?.name || 'the space') + '.', 'Delete project')) {
        await api('DELETE', 'projects/' + p.id);
        if (S.route.name === 'project' && S.route.id === p.id) location.hash = p.folder_id && folder(p.folder_id) ? '#/folder/' + p.folder_id : '#/space/' + p.space_id;
        await reload(); toast('Project deleted');
      }
    } catch (e) { fail(e); }
  });
};
actions['space-more'] = (el) => {
  const sp = space(el.dataset.id);
  const cl = sp.kind === 'clients';
  openMenu(el, [{ label: 'Edit name, icon and color', value: 'edit' }, cl ? { label: 'New branch', value: 'branch' } : { label: 'New folder', value: 'folder' },
    ...(cl ? [] : [{ label: 'Default view', value: 'dview', hint: VIEW_NAME[sp.default_view || 'list'] }]),
    ...(cl ? [] : [{ label: 'Turn into a client board', value: 'kind', hint: 'Its lists become clients' }]), { sep: true }, { label: 'Delete space', value: 'delete', danger: true }], async (a) => {
    if (a === 'edit') spaceDialog(sp);
    if (a === 'branch') newBranch(sp.id);
    if (a === 'dview') defaultViewMenu(el, 'spaces', sp);
    if (a === 'kind' && await confirmBox('Turn ' + sp.name + ' into a client board?', 'Its folders become branches, and lists outside a folder go into a “Clients” branch. Each list becomes a client at the first stage (Lead), with its tasks. Projects are taken apart; their lists stay.', 'Turn into a client board')) {
      try { await api('PATCH', 'spaces/' + sp.id, { kind: 'clients' }); await reload(); go('#/space/' + sp.id); } catch (e) { fail(e); }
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
  if (space(f.space_id)?.kind === 'clients') return branchMenu(el, f);
  openMenu(el, [{ label: 'New project in this folder', value: 'project' }, { label: 'New list in this folder', value: 'list' }, { label: 'New doc in this folder', value: 'doc' }, { sep: true },
    { label: 'Rename folder', value: 'rename' }, { label: 'Default view', value: 'dview', hint: VIEW_NAME[f.default_view || 'list'] }, { label: isFav('folder', f.id) ? 'Remove from favorites' : 'Add to favorites', value: 'fav' }, { sep: true }, { label: 'Delete folder', value: 'delete', danger: true }], async (a) => {
    try {
      if (a === 'list') newListDialog(f.space_id, f.name);
      if (a === 'project') newProject(f.space_id, f.id);
      if (a === 'doc') { const b = document.createElement('button'); b.dataset.space = f.space_id; b.dataset.folder = f.id; actions['new-doc'](b); }
      if (a === 'dview') defaultViewMenu(el, 'folders', f);
      if (a === 'fav') toggleFav('folder', f.id);
      if (a === 'rename') {
        const n = await ask('Rename folder', 'Folder name', f.name);
        if (!n || n === f.name) return;
        const { folder } = await api('PATCH', 'folders/' + f.id, { name: n });
        S.lists.forEach((l) => { if (l.space_id === f.space_id && l.folder === f.name) l.folder = folder.name; });
        Object.assign(f, folder); render();
      }
      if (a === 'delete' && await confirmBox('Delete the folder “' + f.name + '”?', 'Its projects, lists and docs stay in ' + (space(f.space_id)?.name || 'the space') + ', just outside a folder.', 'Delete folder')) {
        await api('DELETE', 'folders/' + f.id);
        if (S.route.name === 'folder' && S.route.id === f.id) location.hash = '#/space/' + f.space_id;
        await reload();
      }
    } catch (e) { fail(e); }
  });
};


actions.fav = (el) => toggleFav(el.dataset.type, el.dataset.id);

boot();
})();
