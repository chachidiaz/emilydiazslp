/* Client Tracker screens. Reads and writes everything through api.php (the same data your AI bot reads over MCP). */
(() => {
"use strict";

/* ---------- constants ---------- */
const BASE = location.href.split("#")[0].split("?")[0].replace(/index\.php$/, "");
const API = BASE + "api/";
const API_FALLBACK = BASE + "api.php?route=";
const MCP_URL = location.origin + BASE.replace(location.origin, "") + "mcp";
const CSRF = document.querySelector('meta[name="csrf"]')?.content || "";
const DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday"];
const GRID_MIN = 8*60, GRID_MAX = 17*60, PX_PER_MIN = 80/60;
const TOTAL_PX = (GRID_MAX-GRID_MIN)*PX_PER_MIN;
const TIME_COL = 52;
const PALETTE = [
  {bg:"#F6D9E7",accent:"#C45B8F",text:"#6B2B4A"},
  {bg:"#EFE3EA",accent:"#743E5A",text:"#4A2739"},
  {bg:"#DFEFEC",accent:"#2E7A72",text:"#1E4A45"},
  {bg:"#E3E9F6",accent:"#3F66B0",text:"#28406E"},
  {bg:"#F6EBDC",accent:"#B4762F",text:"#6A4419"},
  {bg:"#ECE5F6",accent:"#7350B0",text:"#46306E"},
];
const REMOVED_COLOR = {bg:"#F1EDEF",accent:"#8B7C84",text:"#4A3F45"};
// The old tracker at tools.emilydiazslp.com (public anon key, same as on that page). Used once, to import.
const OLD_SUPABASE_URL = "https://zctkjvvsgqxauwefftzn.supabase.co";
const OLD_SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpjdGtqdnZzZ3F4YXV3ZWZmdHpuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODc4MzQ2MjQsImV4cCI6MjEwMzQxMDYyNH0.AfxTN6z8sdVXXAAH21Ehx7MUORfPHu1q4hUbgLlf1FQ";

/* ---------- state ---------- */
let clients = [];
let blocks = [];      // every block: {id,date,week,day,start,dur,kind,clientId,note}
let hours = {};
let today = "";
let currentMonday = "";
let freshKey = null;  // shown once, right after it's made
let saving = Promise.resolve();
const main = document.getElementById("main");

/* ---------- helpers ---------- */
function h(tag, attrs, ...kids){
  const el = document.createElement(tag);
  if(attrs) for(const [k,v] of Object.entries(attrs)){
    if(v == null || v === false) continue;
    if(k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if(k === "style" && typeof v === "object") Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for(const kid of kids.flat()) if(kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
  return el;
}
const money = n => "$" + (Math.round(n*100)/100).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const fmtHours = mins => (Math.round(mins/60*100)/100).toString() + "h";
const pad = n => String(n).padStart(2,"0");
function toDate(s){ const [y,m,d] = s.split("-").map(Number); return new Date(y, m-1, d); }
function dateKey(d){ return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); }
function addDays(s,n){ const d = toDate(s); d.setDate(d.getDate()+n); return dateKey(d); }
function mondayOf(s){ const d = toDate(s); d.setDate(d.getDate()-((d.getDay()+6)%7)); return dateKey(d); }
function isoWeek(s){
  const d0 = toDate(s), d = new Date(Date.UTC(d0.getFullYear(), d0.getMonth(), d0.getDate()));
  const day = (d.getUTCDay()+6)%7; d.setUTCDate(d.getUTCDate()-day+3);
  const first = new Date(Date.UTC(d.getUTCFullYear(),0,4));
  return 1 + Math.round(((d-first)/86400000 - 3 + ((first.getUTCDay()+6)%7))/7);
}
function fmtShort(min){ const hr=Math.floor(min/60), m=min%60; return (hr%12||12) + (m ? ":"+pad(m) : ""); }
function fmtTime(min){ return fmtShort(min) + (min >= 720 ? " PM" : " AM"); }
function fmtRange(monday){
  const a = toDate(monday), b = toDate(addDays(monday,4)), o = {month:"short",day:"numeric"};
  return `${a.toLocaleDateString(undefined,o)}–${a.getMonth()===b.getMonth() ? b.getDate() : b.toLocaleDateString(undefined,o)}, ${b.getFullYear()}`;
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const snap15 = v => Math.round(v/15)*15;
function toast(msg, bad){
  const t = document.getElementById("toast");
  t.textContent = msg; t.className = "toast show" + (bad ? " bad" : "");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.className = "toast", bad ? 6000 : 3200);
}

async function api(method, route, body){
  const opts = {method, headers:{"X-CSRF":CSRF,"Accept":"application/json"}, credentials:"same-origin"};
  if(body !== undefined){ opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
  if(!["GET","POST"].includes(method)){ opts.method = "POST"; opts.headers["X-HTTP-Method-Override"] = method; }
  let res = await fetch(API + route, opts).catch(() => null);
  if(!res || res.status === 404 && !(res.headers.get("content-type")||"").includes("json")){
    const [p, q] = route.split("?");
    res = await fetch(API_FALLBACK + encodeURIComponent(p) + (q ? "&"+q : ""), opts);
  }
  const data = await res.json().catch(() => ({error:"The server sent something unexpected."}));
  if(!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

/* ---------- data ---------- */
const clientById = id => clients.find(c => c.id === id);
function clientColor(id){
  const active = clients.filter(c => !c.removed);
  const idx = active.findIndex(c => c.id === id);
  return idx === -1 ? REMOVED_COLOR : PALETTE[idx % PALETTE.length];
}
function blockLabel(b){
  if(b.kind === "company") return "Company";
  const c = clientById(b.clientId);
  return c ? c.name + (c.removed && c.name !== "Removed client" ? " (removed)" : "") : "Removed client";
}
function blockAmount(b){
  if(b.kind !== "client") return 0;
  const c = clientById(b.clientId);
  return c ? b.dur/60*c.rate : 0;
}
const weekBlocks = () => blocks.filter(b => b.week === currentMonday);
const dayBlocks = day => weekBlocks().filter(b => b.day === day);

async function load(){
  const d = await api("GET","data");
  clients = d.clients; hours = d.hours; today = d.today;
  blocks = d.blocks.map(slim);
  if(!currentMonday) currentMonday = mondayOf(today);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if(tz && tz !== d.timezone) api("PUT","settings",{timezone:tz}).catch(()=>{});
}
const slim = b => ({id:b.id,date:b.date,week:b.week,day:b.day,start:b.start,dur:b.dur,kind:b.kind,clientId:b.clientId,note:b.note||""});

// Save the week on screen. Saves run one after another so a fast series of drags lands in order.
function saveWeek(){
  const monday = currentMonday;
  const payload = blocks.filter(b => b.week === monday).map(b => ({id:b.id,day:b.day,start:b.start,dur:b.dur,kind:b.kind,clientId:b.clientId,note:b.note}));
  saving = saving.then(() => api("PUT","weeks/"+monday,{blocks:payload})).then(wk => {
    // Update the same objects in place: the blocks on screen hold references to them.
    const fresh = wk.days.flatMap(d => d.items).map(slim);
    const byId = new Map(blocks.filter(b => b.week === monday).map(b => [b.id, b]));
    const keep = fresh.map(f => byId.has(f.id) ? Object.assign(byId.get(f.id), f) : f);
    const changedIds = keep.length !== byId.size || keep.some(b => !byId.has(b.id));
    blocks = blocks.filter(b => b.week !== monday).concat(keep);
    if(changedIds && monday === currentMonday && !document.querySelector(".block.dragging")) drawBlocks();
  }).catch(async e => {
    toast("Couldn't save: " + e.message, true);
    try { await load(); } catch(_){}
    route();
  });
  return saving;
}

/* ---------- router ---------- */
function route(){
  let view = (location.hash.slice(1) || "planner").split("/")[0];
  if(!views[view]) view = "planner";
  document.querySelectorAll("#tabs a").forEach(a => a.getAttribute("href") === "#"+view ? a.setAttribute("aria-current","page") : a.removeAttribute("aria-current"));
  main.replaceChildren(views[view]());
  if(view === "planner") drawBoard();
}
window.addEventListener("hashchange", route);
window.addEventListener("focus", async () => {
  if(document.querySelector(".block.dragging")) return;
  await saving;
  try { await load(); if((location.hash.slice(1)||"planner") === "planner") route(); } catch(_){}
});

/* ---------- planner ---------- */
const views = {};
views.planner = () => {
  const wrap = h("div", {class:"planner"},
    h("div",{class:"head"},
      h("div",null,
        h("span",{class:"eyebrow"},"Client tracker"),
        h("h1",null,"Weekly planner & billing"),
        h("p",{class:"sub"},"Drag out your week, assign blocks to a client or your own company, and billing totals update on their own. Drag any block anywhere — onto empty time, a different day, or right onto another block to swap places.")),
      h("div",{class:"weekbadge"}, h("div",{class:"wnum",id:"weekNum"},"–"), h("div",{class:"label"},"Week of year"))),
    h("div",{class:"cards"},
      card("weekTotal","Billed this week"), card("monthTotal","Billed this month","monthLbl"),
      card("weekClientHours","Client hours this week"), card("weekCompanyHours","Company hours this week")),
    section("Clients","Add each client you bill and their hourly rate. The rate is applied in 15-minute increments when you plan a block for them.", clientSection()),
    section("Weekly plan","Drag a block to move it, drop it on another block to swap, or drag its top or bottom edge to resize. Click a block to change its client or add a note. Use the + buttons under a day to add a block. Everything snaps to 15 minutes.",
      h("div",{class:"toolbar"},
        h("div",{class:"weeknav"},
          h("button",{class:"btn ghost sm",title:"Previous week","aria-label":"Previous week",onclick:() => goWeek(-7)},"←"),
          h("div",{class:"range",id:"weekRange"},"–"),
          h("button",{class:"btn ghost sm",title:"Next week","aria-label":"Next week",onclick:() => goWeek(7)},"→"),
          h("button",{class:"btn ghost sm",onclick:() => { currentMonday = mondayOf(today); drawBoard(); }},"today")),
        h("div",{class:"legend",id:"legend"})),
      h("div",{class:"board-scroll"}, h("div",{class:"board",id:"board"})),
      h("div",{class:"planner-actions"},
        h("span",{class:"status",id:"plannerStatus"}),
        h("button",{class:"btn ghost sm",onclick:clearWeek},"clear this week"))),
    section("Billing history","Client hours and amounts billed across every week you've planned, by month and by year.",
      h("div",{class:"split"}, h("div",{id:"monthly"}), h("div",{id:"yearly"}))),
    h("p",{class:"foot muted"},"Everything saves as you go, and every week stays saved. Use the arrows to revisit past or future weeks. Your AI bot reads this same data (see AI connection).")
  );
  return wrap;
};
function card(id, label, lblId){ return h("div",{class:"card"}, h("div",{class:"num",id},"$0.00"), h("div",{class:"lbl",id:lblId||null},label)); }
function section(title, hint, ...body){ return h("section",{class:"panel"}, h("h2",null,title), h("p",{class:"hint"},hint), ...body); }
function goWeek(n){ currentMonday = addDays(currentMonday, n); drawBoard(); }

function clientSection(){
  const status = h("div",{class:"status",id:"clientStatus"});
  const name = h("input",{type:"text",id:"clientName",placeholder:"e.g. Mesa Unified",autocomplete:"off"});
  const rate = h("input",{type:"text",inputmode:"decimal",id:"clientRate",placeholder:"75.00"});
  const form = h("form",{class:"addclient",novalidate:true,onsubmit:async e => {
    e.preventDefault();
    const n = name.value.trim(), raw = rate.value.trim().replace(/[$,]/g,""), r = parseFloat(raw);
    if(!n){ status.textContent = "Enter a client name."; status.className = "status bad"; return; }
    if(raw === "" || isNaN(r) || r < 0){ status.textContent = "Enter a valid hourly rate (e.g. 75 or 75.00)."; status.className = "status bad"; return; }
    try {
      const {client} = await api("POST","clients",{name:n, rate:r});
      clients.push(client); form.reset();
      status.className = "status"; status.textContent = `Added ${client.name} at ${money(client.rate)}/hr.`;
      drawClients(); drawBoard();
    } catch(err){ status.textContent = err.message; status.className = "status bad"; }
  }},
    h("label",{class:"field grow"}, h("span",{class:"label"},"Client name"), name),
    h("label",{class:"field"}, h("span",{class:"label"},"Hourly rate ($)"), rate),
    h("button",{class:"btn primary",type:"submit"},"add client"));
  return h("div",null, form, status, h("div",{id:"clientList"}));
}

function drawClients(){
  const box = document.getElementById("clientList"); if(!box) return;
  const active = clients.filter(c => !c.removed), removed = clients.filter(c => c.removed);
  if(!active.length){
    box.replaceChildren(h("div",{class:"empty"},"No clients yet — add one above, then you can plan client blocks on the calendar below."));
  } else {
    box.replaceChildren(h("table",{class:"tbl"},
      h("thead",null,h("tr",null,h("th",null,"Client"),h("th",null,"Rate / hr"),h("th",null,"Rate / 15 min"),h("th",null,""))),
      h("tbody",null, active.map(clientRow))));
  }
  if(removed.length){
    box.append(h("details",{class:"removed"},
      h("summary",null,`Removed clients (${removed.length})`),
      h("p",{class:"hint"},"Their past blocks stay on the calendar and in billing history."),
      h("ul",null, removed.map(c => h("li",null, `${c.name} · ${money(c.rate)}/hr `,
        h("button",{class:"btn ghost xs",onclick:async () => { await updateClient(c.id,{removed:false}); }},"restore"))))));
  }
  drawLegend();
}
function clientRow(c){
  const col = clientColor(c.id);
  const tr = h("tr",null,
    h("td",null, h("span",{class:"swatch"}, h("span",{class:"dot",style:{background:col.accent}}), c.name),
      c.notes ? h("div",{class:"cnote"},c.notes) : null),
    h("td",null,money(c.rate)), h("td",null,money(c.rate/4)),
    h("td",{class:"acts"},
      h("button",{class:"btn ghost xs",onclick:() => editClient(tr, c)},"edit"),
      h("button",{class:"btn ghost xs danger",onclick:() => removeClient(c)},"remove")));
  return tr;
}
function editClient(tr, c){
  const n = h("input",{type:"text",value:c.name}), r = h("input",{type:"text",inputmode:"decimal",value:c.rate.toFixed(2)});
  const notes = h("textarea",{rows:"2",placeholder:"Notes your AI bot can see (contact, contract, billing details…)"}, c.notes||"");
  tr.replaceChildren(
    h("td",null, n, notes),
    h("td",{colspan:"2"}, r),
    h("td",{class:"acts"},
      h("button",{class:"btn primary xs",onclick:async () => { if(await updateClient(c.id,{name:n.value, rate:r.value, notes:notes.value})) toast("Saved."); }},"save"),
      h("button",{class:"btn ghost xs",onclick:() => drawClients()},"cancel")));
  n.focus();
}
async function updateClient(id, body){
  try {
    const {client} = await api("PATCH","clients/"+encodeURIComponent(id), body);
    clients = clients.map(c => c.id === id ? client : c);
    drawClients(); drawBoard(); return true;
  } catch(e){ toast(e.message, true); return false; }
}
async function removeClient(c){
  const has = blocks.some(b => b.clientId === c.id);
  if(has && !confirm(`${c.name} has planned or logged blocks. Removing them keeps those blocks on the calendar and in billing history, marked as a removed client. Continue?`)) return;
  if(await updateClient(c.id,{removed:true})) toast(`Removed ${c.name}.`);
}

function drawLegend(){
  const legend = document.getElementById("legend"); if(!legend) return;
  legend.replaceChildren(
    h("span",{class:"legend-item"}, h("span",{class:"dot company"}), "Company"),
    ...clients.filter(c => !c.removed).map(c => h("span",{class:"legend-item"}, h("span",{class:"dot",style:{background:clientColor(c.id).accent}}), c.name)));
}

function drawBoard(){
  const board = document.getElementById("board"); if(!board) return;
  drawClients();
  board.replaceChildren();
  board.style.gridTemplateRows = `auto ${TOTAL_PX}px`;
  board.append(h("div",{class:"corner"}));
  const active = clients.filter(c => !c.removed);
  DAYS.forEach((name, i) => {
    const date = addDays(currentMonday, i), hrs = hours[name];
    const sel = h("select",{class:"clientSelect","aria-label":`Client for a new ${name} block`,disabled:!active.length},
      active.length ? active.map(c => h("option",{value:c.id},c.name)) : h("option",null,"No clients yet"));
    board.append(h("div",{class:"dayhead"+(date===today?" today":""),"data-day":name},
      h("div",{class:"dayname"},name),
      h("div",{class:"daydate"}, `${toDate(date).toLocaleDateString(undefined,{month:"short",day:"numeric"})} · ${fmtShort(hrs.start)}–${fmtShort(hrs.end)}`),
      h("div",{class:"daytot","data-day":name}),
      h("div",{class:"addrow"},
        h("div",{class:"quickrow"}, sel,
          h("button",{class:"addbtn",title:"Add a client block",disabled:!active.length,onclick:() => sel.value && addBlock(name,"client",sel.value)},"+")),
        h("button",{class:"addbtn company",onclick:() => addBlock(name,"company")},"+ company"))));
  });
  const timecol = h("div",{class:"timecol",style:{height:TOTAL_PX+"px"}});
  for(let m=GRID_MIN; m<=GRID_MAX; m+=60) timecol.append(h("div",{class:"tick",style:{top:((m-GRID_MIN)*PX_PER_MIN)+"px"}}, fmtShort(m)));
  board.append(timecol);
  DAYS.forEach(name => {
    const hrs = hours[name];
    const track = h("div",{class:"track","data-day":name,style:{height:TOTAL_PX+"px"}});
    for(let m=GRID_MIN+60; m<GRID_MAX; m+=60) track.append(h("div",{class:"hourline",style:{top:((m-GRID_MIN)*PX_PER_MIN)+"px"}}));
    if(hrs.start > GRID_MIN) track.append(h("div",{class:"offhours",style:{top:"0px",height:((hrs.start-GRID_MIN)*PX_PER_MIN)+"px"}}));
    if(hrs.end < GRID_MAX) track.append(h("div",{class:"offhours",style:{top:((hrs.end-GRID_MIN)*PX_PER_MIN)+"px",height:((GRID_MAX-hrs.end)*PX_PER_MIN)+"px"}}));
    board.append(track);
  });
  document.getElementById("weekRange").textContent = fmtRange(currentMonday);
  document.getElementById("weekNum").textContent = "W" + pad(isoWeek(currentMonday));
  drawBlocks(); drawTotals();
}

function drawBlocks(){
  const board = document.getElementById("board"); if(!board) return;
  DAYS.forEach(name => {
    const track = board.querySelector(`.track[data-day="${name}"]`);
    track.querySelectorAll(".block").forEach(el => el.remove());
    dayBlocks(name).sort((a,b) => a.start-b.start).forEach(b => {
      const isCo = b.kind === "company", col = isCo ? null : clientColor(b.clientId);
      const el = h("div",{class:"block"+(isCo?" company":"")+(b.dur<=30?" short":""),"data-id":b.id,tabindex:"0",
          title:`${blockLabel(b)} · ${fmtTime(b.start)}–${fmtTime(b.start+b.dur)}${b.note ? "\n"+b.note : ""}`,
          style:{top:((b.start-GRID_MIN)*PX_PER_MIN+1)+"px", height:(b.dur*PX_PER_MIN-2)+"px",
            ...(isCo ? {} : {background:col.bg, borderColor:col.accent, color:col.text})}},
        h("span",{class:"blabel"}, blockLabel(b)),
        h("span",{class:"btime"}, `${fmtTime(b.start)}–${fmtTime(b.start+b.dur)}`),
        isCo ? null : h("span",{class:"bamt"}, money(blockAmount(b))),
        b.note ? h("span",{class:"bnote"}, b.note) : null,
        h("button",{class:"copybtn",title:`Copy to every ${b.day} this month`,"aria-label":`Copy to every ${b.day} this month`}, copyIcon()),
        h("button",{class:"delbtn",title:"Delete block","aria-label":"Delete block"},"×"),
        h("div",{class:"handle top"}), h("div",{class:"handle bottom"}));
      track.append(el);
      attach(el, b);
    });
  });
  drawDayTotals();
}
function copyIcon(){
  const ns = "http://www.w3.org/2000/svg", svg = document.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 12 12"); svg.setAttribute("aria-hidden","true");
  svg.innerHTML = '<rect x="1" y="1" width="7" height="7" rx="1.2" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="4" y="4" width="7" height="7" rx="1.2" fill="currentColor"/>';
  return svg;
}
function drawDayTotals(){
  DAYS.forEach(name => {
    const el = document.querySelector(`.daytot[data-day="${name}"]`); if(!el) return;
    let cm = 0, co = 0;
    dayBlocks(name).forEach(b => b.kind === "client" ? cm += b.dur : co += b.dur);
    el.classList.toggle("idle", !cm && !co);
    el.replaceChildren(h("b",{class:"tc"},fmtHours(cm))," client", h("span",{class:"sep"},"·"), h("b",{class:"to"},fmtHours(co))," company");
  });
}

function overlapping(day, id, start, end){
  return dayBlocks(day).filter(b => b.id !== id && start < b.start+b.dur && end > b.start);
}
function dayFromX(x){
  const rect = document.getElementById("board").getBoundingClientRect();
  const w = (rect.width - TIME_COL)/5;
  return DAYS[Math.max(0, Math.min(4, Math.floor((x - rect.left - TIME_COL)/w)))];
}
function clearHighlights(){
  document.querySelectorAll(".dragover").forEach(t => t.classList.remove("dragover"));
  document.querySelectorAll(".swap-target").forEach(t => t.classList.remove("swap-target"));
}
function setDay(b, day){ b.day = day; b.date = addDays(b.week, DAYS.indexOf(day)); }

function attach(el, block){
  const stop = e => e.stopPropagation();
  el.querySelector(".copybtn").addEventListener("pointerdown", stop);
  el.querySelector(".copybtn").addEventListener("click", e => { stop(e); copyToMonth(block); });
  el.querySelector(".delbtn").addEventListener("pointerdown", stop);
  el.querySelector(".delbtn").addEventListener("click", e => { stop(e); deleteBlock(block); });
  el.addEventListener("keydown", e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); editBlock(block); } });

  // MOVE: any time, any day; drop on exactly one block to swap. A click without moving opens the editor.
  el.addEventListener("pointerdown", e => {
    if(e.target.classList.contains("handle") || e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX, startY = e.clientY, origDay = block.day, origStart = block.start;
    let liveDay = origDay, liveStart = origStart, moved = false;
    function onMove(ev){
      if(!moved && Math.abs(ev.clientX-startX) < 4 && Math.abs(ev.clientY-startY) < 4) return;
      moved = true;
      liveDay = dayFromX(ev.clientX);
      const hrs = hours[liveDay];
      liveStart = Math.max(hrs.start, Math.min(origStart + snap15((ev.clientY-startY)/PX_PER_MIN), hrs.end - block.dur));
      setDay(block, liveDay); block.start = liveStart;
      drawBlocks(); clearHighlights();
      document.querySelector(`.track[data-day="${liveDay}"]`)?.classList.add("dragover");
      document.querySelector(`.dayhead[data-day="${liveDay}"]`)?.classList.add("dragover");
      const ov = overlapping(liveDay, block.id, liveStart, liveStart+block.dur);
      if(ov.length === 1) document.querySelector(`.block[data-id="${ov[0].id}"]`)?.classList.add("swap-target");
      document.querySelector(`.block[data-id="${block.id}"]`)?.classList.add("dragging");
    }
    function onUp(){
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
      clearHighlights();
      if(!moved){ editBlock(block); return; }
      const ov = overlapping(liveDay, block.id, liveStart, liveStart+block.dur);
      if(ov.length === 1){
        const other = ov[0], oDay = other.day, oStart = other.start;
        const fitsHere = origStart + other.dur <= hours[origDay].end;
        const fitsThere = oStart + block.dur <= hours[oDay].end;
        if(fitsHere && fitsThere){
          setDay(other, origDay); other.start = origStart;
          setDay(block, oDay); block.start = oStart;
          const clash = overlapping(origDay, other.id, other.start, other.start+other.dur).length || overlapping(oDay, block.id, block.start, block.start+block.dur).length;
          if(clash){ setDay(other, oDay); other.start = oStart; setDay(block, origDay); block.start = origStart; toast("Those two blocks are different lengths and won't swap without overlapping something.", true); }
        } else { setDay(block, origDay); block.start = origStart; }
      } else if(ov.length > 1){
        setDay(block, origDay); block.start = origStart;
      } else {
        const fit = Math.min(block.dur, hours[liveDay].end - liveStart);
        if(fit < 15){ setDay(block, origDay); block.start = origStart; }
        else block.dur = fit;
      }
      drawBlocks(); drawTotals(); saveWeek();
    }
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
  });

  // RESIZE: top or bottom edge, same day.
  ["top","bottom"].forEach(edge => {
    el.querySelector(".handle."+edge).addEventListener("pointerdown", e => {
      e.preventDefault(); stop(e);
      const hrs = hours[block.day], startY = e.clientY, oStart = block.start, oEnd = block.start + block.dur;
      function onMove(ev){
        const delta = snap15((ev.clientY-startY)/PX_PER_MIN);
        let ns = oStart, ne = oEnd;
        if(edge === "bottom") ne = Math.max(oStart+15, Math.min(oEnd+delta, hrs.end));
        else ns = Math.max(hrs.start, Math.min(oStart+delta, oEnd-15));
        if(!overlapping(block.day, block.id, ns, ne).length){ block.start = ns; block.dur = ne-ns; drawBlocks(); }
      }
      function onUp(){
        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerup", onUp);
        drawTotals();
        if(block.start !== oStart || block.start+block.dur !== oEnd) saveWeek();
      }
      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", onUp);
    });
  });
}

function findSlot(day){
  const hrs = hours[day], list = dayBlocks(day).sort((a,b) => a.start-b.start);
  let cursor = hrs.start;
  for(const b of list){ if(b.start-cursor >= 30) return {start:cursor, dur:Math.min(60, b.start-cursor)}; cursor = Math.max(cursor, b.start+b.dur); }
  return hrs.end-cursor >= 30 ? {start:cursor, dur:Math.min(60, hrs.end-cursor)} : null;
}
function addBlock(day, kind, clientId){
  const status = document.getElementById("plannerStatus");
  const slot = findSlot(day);
  if(!slot){ status.textContent = `${day} has no free time left — resize or delete something first.`; return; }
  blocks.push({id:uid(), week:currentMonday, day, date:addDays(currentMonday, DAYS.indexOf(day)), start:slot.start, dur:slot.dur, kind, clientId:kind==="client"?clientId:null, note:""});
  status.textContent = "";
  drawBlocks(); drawTotals(); saveWeek();
}
function deleteBlock(block){
  blocks = blocks.filter(b => b.id !== block.id);
  drawBlocks(); drawTotals(); saveWeek();
  toast(`Deleted ${blockLabel(block)} ${fmtTime(block.start)}.`);
}
function clearWeek(){
  if(!weekBlocks().length) return;
  if(!confirm("Clear all blocks for this week? This can't be undone.")) return;
  blocks = blocks.filter(b => b.week !== currentMonday);
  drawBlocks(); drawTotals(); saveWeek();
}

async function copyToMonth(block){
  const status = document.getElementById("plannerStatus");
  await saving;
  const month = toDate(block.date).toLocaleDateString(undefined,{month:"long"});
  const short = s => toDate(s).toLocaleDateString(undefined,{month:"short",day:"numeric"});
  const plural = n => n === 1 ? block.day : block.day + "s";
  try {
    const preview = await api("POST",`blocks/${encodeURIComponent(block.id)}/copy-month`,{dryRun:true});
    if(!preview.dates.length && !preview.skipped.length){ status.textContent = `There are no other ${block.day}s in ${month}.`; return; }
    if(!preview.dates.length){ status.textContent = `Every other ${block.day} in ${month} already has something at ${fmtTime(block.start)} — nothing copied.`; return; }
    if(!confirm(`Copy ${blockLabel(block)} (${fmtTime(block.start)}–${fmtTime(block.start+block.dur)}) to ${preview.dates.length} other ${plural(preview.dates.length)} in ${month}?\n\n`
      + preview.dates.map(short).join(", ")
      + (preview.skipped.length ? `\n\nSkipping ${preview.skipped.map(short).join(", ")} — already booked at that time.` : ""))) return;
    const done = await api("POST",`blocks/${encodeURIComponent(block.id)}/copy-month`,{});
    blocks = blocks.concat(done.created.map(slim));
    drawBlocks(); drawTotals();
    status.textContent = `Copied to ${done.created.length} other ${plural(done.created.length)} in ${month}` + (done.skipped.length ? ` (${done.skipped.length} skipped).` : ".");
  } catch(e){ toast(e.message, true); }
}

// Click a block: change who it's for, its times, or add a note.
function editBlock(block){
  const active = clients.filter(c => !c.removed || c.id === block.clientId);
  const who = h("select",null,
    h("option",{value:"company",selected:block.kind==="company"},"Company (your own business)"),
    active.map(c => h("option",{value:c.id,selected:block.kind==="client" && block.clientId===c.id}, c.name + (c.removed?" (removed)":""))));
  const times = [];
  for(let m = hours[block.day].start; m <= hours[block.day].end; m += 15) times.push(m);
  const start = h("select",null, times.slice(0,-1).map(m => h("option",{value:m,selected:m===block.start},fmtTime(m))));
  const end = h("select",null, times.slice(1).map(m => h("option",{value:m,selected:m===block.start+block.dur},fmtTime(m))));
  const note = h("textarea",{rows:"3",placeholder:"What was this session about? Your AI bot can read and search these notes."}, block.note);
  const err = h("p",{class:"status bad"});
  const dlg = h("dialog",{class:"dlg"},
    h("form",{method:"dialog",onsubmit:e => {
      e.preventDefault();
      const s = +start.value, en = +end.value;
      if(en <= s){ err.textContent = "The end time has to be after the start time."; return; }
      if(overlapping(block.day, block.id, s, en).length){ err.textContent = "That time overlaps another block."; return; }
      block.kind = who.value === "company" ? "company" : "client";
      block.clientId = block.kind === "client" ? who.value : null;
      block.start = s; block.dur = en - s; block.note = note.value.trim();
      dlg.close(); drawBlocks(); drawTotals(); saveWeek();
    }},
      h("h2",null, `${block.day}, ${toDate(block.date).toLocaleDateString(undefined,{month:"long",day:"numeric"})}`),
      h("label",{class:"field"}, h("span",{class:"label"},"Who it's for"), who),
      h("div",{class:"row"}, h("label",{class:"field grow"}, h("span",{class:"label"},"Start"), start), h("label",{class:"field grow"}, h("span",{class:"label"},"End"), end)),
      h("label",{class:"field"}, h("span",{class:"label"},"Note"), note),
      err,
      h("div",{class:"row end"},
        h("button",{type:"button",class:"btn ghost sm danger",onclick:() => { dlg.close(); deleteBlock(block); }},"delete"),
        h("span",{class:"grow"}),
        h("button",{type:"button",class:"btn ghost sm",onclick:() => dlg.close()},"cancel"),
        h("button",{type:"submit",class:"btn primary sm"},"save"))));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg); dlg.showModal(); note.focus();
}

function drawTotals(){
  let week = 0, cm = 0, co = 0;
  weekBlocks().forEach(b => { if(b.kind === "client"){ cm += b.dur; week += blockAmount(b); } else co += b.dur; });
  const set = (id, v) => { const el = document.getElementById(id); if(el) el.textContent = v; };
  set("weekTotal", money(week)); set("weekClientHours", fmtHours(cm)); set("weekCompanyHours", fmtHours(co));
  const ym = currentMonday.slice(0,7);
  set("monthTotal", money(blocks.filter(b => b.date.slice(0,7) === ym).reduce((s,b) => s + blockAmount(b), 0)));
  set("monthLbl", "Billed in " + toDate(currentMonday).toLocaleDateString(undefined,{month:"long"}));
  drawHistory();
}
function drawHistory(){
  // Billed money and billed (client) hours per month and per year.
  const months = {}, years = {};
  const add = (map, k, b) => { const r = map[k] ||= {amount:0, mins:0}; r.amount += blockAmount(b); r.mins += b.dur; };
  blocks.forEach(b => { if(b.kind !== "client") return; add(months, b.date.slice(0,7), b); add(years, b.date.slice(0,4), b); });
  const table = (head, rows) => rows.length
    ? h("table",{class:"tbl"},
        h("thead",null,h("tr",null,h("th",null,head),h("th",{class:"num"},"Hours"),h("th",{class:"num"},"Billed"))),
        h("tbody",null, rows.map(([k,r]) => h("tr",null,h("td",null,k),h("td",{class:"num"},fmtHours(r.mins)),h("td",{class:"num"},money(r.amount))))))
    : h("div",{class:"empty"},"No billed time yet.");
  const mk = Object.keys(months).sort().reverse().map(k => [toDate(k+"-01").toLocaleDateString(undefined,{month:"long",year:"numeric"}), months[k]]);
  const yk = Object.keys(years).sort().reverse().map(k => [k, years[k]]);
  document.getElementById("monthly")?.replaceChildren(table("Month", mk));
  document.getElementById("yearly")?.replaceChildren(table("Year", yk));
}

/* ---------- AI connection ---------- */
const NOVA_PROMPT = `You have the Client Tracker connector. It holds my clients, their hourly rates, my Monday–Friday weekly plan (client blocks and company blocks, in 15-minute steps, with notes) and my billing by month and year.

- When I ask about my schedule, a client, hours, sessions or money I've billed, look it up there. Don't guess. Start with tracker_overview to get today's date and the client list.
- Use get_client for one client's history, find_blocks for sessions in a date range, and billing_report for totals.
- When I tell you about a session or ask you to plan one, add or change the block for me, and put what we covered in the note.
- Billed amounts are hours × the client's current hourly rate.
- Ask me before deleting anything, before copying a block to the whole month, and before changing a rate.`;
views.ai = () => {
  const key = freshKey || "YOUR_KEY";
  const keyBox = h("div",{class:"keybox"}, h("p",{class:"muted"},"Checking your key…"));
  api("GET","key").then(k => {
    keyBox.replaceChildren(
      freshKey
        ? h("div",{class:"newkey"}, h("span",{class:"label"},"Your new key (shown once — copy it now)"), codeLine(freshKey))
        : h("p",null, k.hasKey ? `You have a key (${k.hint}), made ${new Date(k.created).toLocaleDateString()}.` : "You don't have a key yet. Make one, then paste it into your bot's settings."),
      h("button",{class:"btn "+(k.hasKey?"ghost":"primary")+" sm",onclick:async () => {
        if(k.hasKey && !confirm("Make a new key? The old one stops working right away, so you'll need to update your bot.")) return;
        freshKey = (await api("POST","key")).key; route();
      }}, k.hasKey ? "make a new key" : "make my key"));
  }).catch(e => keyBox.replaceChildren(h("p",{class:"status bad"},e.message)));

  const desktop = JSON.stringify({mcpServers:{"client-tracker":{command:"npx",args:["-y","mcp-remote",MCP_URL,"--header","Authorization:${CT_AUTH}"],env:{CT_AUTH:"Bearer "+key}}}}, null, 2);
  return h("div",{class:"ai"},
    h("div",{class:"head"}, h("div",null,
      h("span",{class:"eyebrow"},"For your AI bot"),
      h("h1",null,"AI connection"),
      h("p",{class:"sub"},"Your bot can read everything in the tracker — clients, rates, every block and note, billing by month and year — and add or change blocks and clients. It uses the same data you see here, through an MCP server or a plain HTTP API."))),
    section("1. Your API key","One key works for both the MCP server and the HTTP API. It's stored scrambled, so if you lose it, make a new one.", keyBox),
    section("2. Connect Nova","Nova runs on Claude, so the tracker plugs in as a custom connector. You add it once and it's there in every chat where you turn it on. Do this on claude.ai or in the Claude desktop app.",
      h("ol",{class:"howto"},
        h("li",null,"In Claude, open ", h("b",null,"Customize → Connectors"), ", click ", h("b",null,"+ Add"), ", then ", h("b",null,"Add custom connector"), "."),
        h("li",null,"Name it ", h("b",null,"Client Tracker"), " and paste this as the server URL, then click ", h("b",null,"Continue"), ":", codeLine(MCP_URL)),
        h("li",null,"Under ", h("b",null,"Authentication"), " choose ", h("b",null,"No sign in"), ". Under ", h("b",null,"Request headers"), " add the header ", h("code",null,"x-api-key"), " with your key as the value:", codeLine(key)),
        h("li",null,"Click ", h("b",null,"Continue"), ", then ", h("b",null,"Add"), "."),
        h("li",null,"In Nova's chat, click ", h("b",null,"+"), " at the lower left, then ", h("b",null,"Connectors"), ", and turn on ", h("b",null,"Client Tracker"), ".")),
      h("p",{class:"hint"},"No ", h("b",null,"Request headers"), " option on your screen? Use this URL instead and choose No sign in. Treat it like a password: anyone with the link can read and change your tracker."),
      codeLine(MCP_URL + "?key=" + key),
      h("p",{class:"hint"},"On a Claude Team or Enterprise plan, an owner adds the connector under Organization settings → Connectors, and then you click Connect."),
      h("h3",null,"Tell Nova about it"),
      h("p",{class:"hint"},"Paste this into Nova's instructions (the instructions of Nova's project, or your profile preferences) so Nova knows when to use the tracker."),
      codeBlock(NOVA_PROMPT)),
    section("Other AI apps","For Claude Code, Cursor or another bot later. Same server, same key.",
      h("div",{class:"steps"},
        h("h3",null,"Claude Code"), codeLine(`claude mcp add --transport http client-tracker ${MCP_URL} --header "Authorization: Bearer ${key}"`),
        h("h3",null,"Apps with a JSON config (Cursor and others)"), codeBlock(desktop))),
    section("Or call the HTTP API","For bots that make their own web requests. Every answer is JSON.",
      h("div",{class:"steps"},
        codeBlock(`curl -H "Authorization: Bearer ${key}" ${location.origin}${BASE.replace(location.origin,"")}api/overview`),
        h("table",{class:"tbl endpoints"}, h("tbody",null, [
          ["GET","/api/overview","Today, this week/month/year, clients, today's schedule"],
          ["GET","/api/clients","Every client with rate and notes"],
          ["GET","/api/clients/:name","One client: totals, by month, recent + upcoming sessions"],
          ["POST","/api/clients","{name, rate, notes?}"],
          ["PATCH","/api/clients/:id","{name?, rate?, notes?, removed?}"],
          ["GET","/api/weeks/:date","The week containing that date, day by day"],
          ["GET","/api/blocks?from=&to=&client=&kind=","Sessions in a date range"],
          ["POST","/api/blocks","{date, start, duration, kind, client, note?}"],
          ["PATCH","/api/blocks/:id","Move, resize, reassign, add a note"],
          ["DELETE","/api/blocks/:id","Delete a block"],
          ["GET","/api/billing?from=&to=&client=","Billed totals by client, month and year"],
        ].map(([m,p,d]) => h("tr",null,h("td",null,h("code",null,m)),h("td",null,h("code",null,p)),h("td",null,d))))))),
    section("What your bot can do","These are the MCP tools it sees.",
      h("ul",{class:"tools"}, [
        ["tracker_overview","today's schedule, totals for this week, month and year, the client list"],
        ["get_client","one client's rate, notes, hours, billing history and sessions"],
        ["find_blocks","sessions between two dates, for one client or all"],
        ["get_week","the Monday–Friday plan for any week"],
        ["billing_report","billed totals by client, month and year for any date range"],
        ["add_client / update_client","add clients, change rates, notes, remove or restore"],
        ["add_block / update_block / delete_block","plan, move, resize or delete blocks, add notes"],
        ["copy_block_to_month","repeat a block on every same weekday that month"],
      ].map(([t,d]) => h("li",null,h("code",null,t)," — ",d)))));
};
function codeLine(text){ return h("div",{class:"code"}, h("code",null,text), copyBtn(text)); }
function codeBlock(text){ return h("div",{class:"code multi"}, h("pre",null,text), copyBtn(text)); }
function copyBtn(text){
  return h("button",{class:"btn ghost xs",onclick:async e => {
    try { await navigator.clipboard.writeText(text); e.target.textContent = "copied"; setTimeout(() => e.target.textContent = "copy", 1500); }
    catch(_){ toast("Select the text and copy it by hand.", true); }
  }},"copy");
}

/* ---------- import + backup ---------- */
views.backup = () => {
  const oldStatus = h("p",{class:"status"});
  const email = h("input",{type:"email",autocomplete:"username",placeholder:"you@example.com"});
  const pass = h("input",{type:"password",autocomplete:"current-password"});
  const fileStatus = h("p",{class:"status"});
  const file = h("input",{type:"file",accept:"application/json,.json"});
  const doImport = async (data, statusEl) => {
    const nc = (data.clients||[]).length, nb = data.blocks ? data.blocks.length : Object.values(data.schedules||{}).reduce((s,w) => s + ((w && w.blocks)||[]).length, 0);
    if(!confirm(`Import ${nc} clients and ${nb} blocks? This replaces everything in this tracker now.`)) return;
    const {imported} = await api("POST","import",data);
    statusEl.className = "status"; statusEl.textContent = `Imported ${imported.clients} clients and ${imported.blocks} blocks.` + (imported.skipped ? ` Skipped ${imported.skipped} that weren't on a weekday.` : "");
    await load(); toast("Import done.");
  };
  return h("div",{class:"backup"},
    h("div",{class:"head"}, h("div",null, h("span",{class:"eyebrow"},"Your data"), h("h1",null,"Import + backup"))),
    section("Bring over your old tracker","Sign in with the email and password you use at tools.emilydiazslp.com/client-tracker. Your browser reads your clients and every planned week from there and copies them here. Your password isn't saved anywhere.",
      h("form",{class:"addclient",onsubmit:async e => {
        e.preventDefault(); oldStatus.className = "status"; oldStatus.textContent = "Signing in to the old tracker…";
        try {
          await loadScript("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js");
          const sb = window.supabase.createClient(OLD_SUPABASE_URL, OLD_SUPABASE_KEY, {auth:{persistSession:false}});
          const {data:auth, error} = await sb.auth.signInWithPassword({email:email.value.trim(), password:pass.value});
          if(error) throw error;
          const {data:rows, error:e2} = await sb.from("tracker_kv").select("key,value").eq("user_id", auth.user.id);
          if(e2) throw e2;
          await sb.auth.signOut();
          const get = k => (rows||[]).find(r => r.key === k)?.value;
          oldStatus.textContent = "";
          await doImport({clients:get("clients")||[], schedules:get("schedules")||{}}, oldStatus);
        } catch(err){ oldStatus.className = "status bad"; oldStatus.textContent = err.message || String(err); }
      }},
        h("label",{class:"field grow"}, h("span",{class:"label"},"Email"), email),
        h("label",{class:"field grow"}, h("span",{class:"label"},"Password"), pass),
        h("button",{class:"btn primary",type:"submit"},"import my data")),
      oldStatus),
    section("Download a backup","One JSON file with every client and block. Keep one now and then.",
      h("a",{class:"btn ghost sm",href:API+"export",download:""},"download backup")),
    section("Restore from a backup","Pick a backup file from this tracker (or a JSON export from the old one). It replaces everything here.",
      h("div",{class:"row"}, file, h("button",{class:"btn ghost sm",onclick:async () => {
        const f = file.files[0]; if(!f){ fileStatus.className = "status bad"; fileStatus.textContent = "Choose a file first."; return; }
        try { await doImport(JSON.parse(await f.text()), fileStatus); }
        catch(err){ fileStatus.className = "status bad"; fileStatus.textContent = err.message.includes("JSON") ? "That file isn't a backup (not valid JSON)." : err.message; }
      }},"restore")), fileStatus));
};
function loadScript(src){
  return new Promise((ok, fail) => {
    if(window.supabase) return ok();
    const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => fail(new Error("Couldn't load the sign-in library. Check your connection."));
    document.head.append(s);
  });
}

/* ---------- start ---------- */
load().then(route).catch(e => main.replaceChildren(h("p",{class:"status bad"}, "Couldn't load the tracker: " + e.message)));
})();
