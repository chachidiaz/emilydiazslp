/* Content Studio screens. Reads and writes everything through api.php (same API the bots use). */
(() => {
"use strict";

/* ---------- constants ---------- */
const API = new URL("api/", location.href.split("#")[0].replace(/index\.php$/, "")).href;
const API_FALLBACK = API.replace(/api\/$/, "api.php?route=");
const CSRF = document.querySelector('meta[name="csrf"]')?.content || "";
const STAGES = [
  {k:"idea",          label:"New idea",     owner:"You",   c:"--s-idea",      hint:"Approve, revise or reject"},
  {k:"needs_revision",label:"Revising",     owner:"Agent", c:"--s-revise",    hint:"Agent reworks it with your note"},
  {k:"approved",      label:"Approved",     owner:"Agent", c:"--s-approved",  hint:"Creator picks it up to draft"},
  {k:"drafting",      label:"Drafting",     owner:"Agent", c:"--s-drafting",  hint:"Script, caption, visuals"},
  {k:"review",        label:"Final review", owner:"You",   c:"--s-review",    hint:"Sign off the finished post"},
  {k:"scheduled",     label:"Scheduled",    owner:"Agent", c:"--s-scheduled", hint:"Queued to publish"},
  {k:"posted",        label:"Posted",       owner:"Done",  c:"--s-posted",    hint:"Live"},
];
const REJECTED = {k:"rejected",label:"Rejected",owner:"—",c:"--s-rejected",hint:"Archived; the note stays so agents learn"};
const STAGE = Object.fromEntries([...STAGES,REJECTED].map(s=>[s.k,s]));
const FORMATS = ["reel","carousel","static","story","live","other"];
const SOURCES = {
  "data-analyst":{name:"Data Analyst bot", short:"Data Analyst"},
  "ig-scout":{name:"IG Scout bot", short:"IG Scout"},
  "creator":{name:"Creator bot", short:"Creator"},
  "publisher":{name:"Publisher bot", short:"Publisher"},
  "you":{name:"You", short:"You"},
};
const PILLARS = [
  {k:"educational",         label:"Educational",         c:"--p-edu"},
  {k:"origin-story",        label:"Origin story",        c:"--p-origin"},
  {k:"trend",               label:"Trend",               c:"--p-trend"},
  {k:"industry-commentary", label:"Industry commentary", c:"--p-industry"},
];
// Matches the pillar text a bot or older post used ("education", "Trends", …) to one of the four.
function pillarOf(v){
  const t=String(v||"").toLowerCase().replace(/[^a-z]+/g," ").trim();
  if(!t) return null;
  if(/^educat/.test(t)) return PILLARS[0];
  if(/origin|my story|story of/.test(t)) return PILLARS[1];
  if(/^trend/.test(t)) return PILLARS[2];
  if(/industry|commentary/.test(t)) return PILLARS[3];
  return null;
}
const srcName = s => (SOURCES[s]?.name) || s || "Unknown";
const srcShort = s => (SOURCES[s]?.short) || s || "Unknown";

/* ---------- state ---------- */
const S = { posts:[], reports:[], loaded:false, error:null, canWrite:true, apiBase:API,
  ideasWeek:null, ideasFilter:"all", pillar:(()=>{try{return localStorage.getItem("cs-pillar")||"all"}catch(e){return "all"}})(), calMonth:null, reportWeek:null, openId:null, draftNew:null, mode:null,
  key:null, newKey:null, webhook:null };

/* ---------- helpers ---------- */
function h(tag, attrs, ...kids){
  const el = document.createElement(tag);
  if (attrs) for (const [k,v] of Object.entries(attrs)){
    if (v==null || v===false) continue;
    if (k==="class") el.className=v;
    else if (k==="style") el.setAttribute("style",v);
    else if (k.startsWith("on")) el.addEventListener(k.slice(2),v);
    else if (k==="text") el.textContent=v;
    else el.setAttribute(k, v===true?"":v);
  }
  for (const kid of kids.flat()){ if (kid==null||kid===false) continue; el.append(kid instanceof Node?kid:document.createTextNode(String(kid))); }
  return el;
}
const pad = n => String(n).padStart(2,"0");
const ymd = d => d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const parseYmd = s => { const [y,m,d]=String(s).split("-").map(Number); return new Date(y,(m||1)-1,d||1); };
function isoWeek(d){
  const t=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));
  const day=t.getUTCDay()||7; t.setUTCDate(t.getUTCDate()+4-day);
  const y=t.getUTCFullYear(); const w=Math.ceil(((t-Date.UTC(y,0,1))/864e5+1)/7);
  return y+"-W"+pad(w);
}
function weekMonday(ws){
  const m=/^(\d{4})-W(\d{2})$/.exec(ws||""); if(!m) return null;
  const y=+m[1], w=+m[2]; const j4=new Date(y,0,4); const dow=j4.getDay()||7;
  return new Date(y,0,4-(dow-1)+(w-1)*7);
}
const addDays=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const shiftWeek=(ws,n)=>isoWeek(addDays(weekMonday(ws)||new Date(),7*n));
const fmtDay = d => d.toLocaleDateString(undefined,{month:"short",day:"numeric"});
const weekLabel = ws => { const m=weekMonday(ws); if(!m) return ws; return fmtDay(m)+" – "+fmtDay(addDays(m,6)); };
function ago(iso){
  const t=Date.parse(iso); if(!t) return "";
  const s=(Date.now()-t)/1000;
  if(s<60) return "just now"; if(s<3600) return Math.floor(s/60)+"m ago";
  if(s<86400) return Math.floor(s/3600)+"h ago"; if(s<86400*7) return Math.floor(s/86400)+"d ago";
  return new Date(t).toLocaleDateString(undefined,{month:"short",day:"numeric"});
}
const safeUrl = u => (typeof u==="string" && /^https:\/\//i.test(u)) ? u : null;
// Statuses and pillars: a small colored dot inside a neutral pill. Final review waits on you, so it's the outlined alert pill.
const statusPill = k => { const s=STAGE[k]||{label:k||"—",c:"--s-rejected"}; return h("span",{class:"pill "+(k==="review"?"pill-alert":"pill-hidden")},h("span",{class:"sdot",style:`background:var(${s.c})`}),s.label); };
const fmtChip = f => h("span",{class:"fmt"}, f||"post");
function pillarChip(v){
  if(!v) return null;
  const pl=pillarOf(v);
  return pl ? h("span",{class:"ptag"},h("span",{class:"sdot",style:`background:var(${pl.c})`}),pl.label) : h("span",{class:"ptag"},v);
}
const pillarMatch = p => S.pillar==="all" || (S.pillar==="other" ? !pillarOf(p.pillar) : pillarOf(p.pillar)?.k===S.pillar);
const chip = (label, n, pressed, onclick, dotVar) => h("button",{type:"button",class:"chip","aria-pressed":String(!!pressed),onclick},
  dotVar?h("span",{class:"sdot",style:`background:var(${dotVar})`}):null, label, n!=null?h("span",{class:"n"},n):null);
// The pillar filter row. "pool" is what the counts are taken from (before the pillar filter).
function pillarBar(pool){
  const n=k=>pool.filter(p=>k==="all"||(k==="other"?!pillarOf(p.pillar):pillarOf(p.pillar)?.k===k)).length;
  const set=k=>{ S.pillar=k; try{localStorage.setItem("cs-pillar",k)}catch(e){} render(); };
  const btns=[chip("All pillars",n("all"),S.pillar==="all",()=>set("all"))];
  for(const pl of PILLARS) btns.push(chip(pl.label,n(pl.k),S.pillar===pl.k,()=>set(pl.k),pl.c));
  if(n("other")||S.pillar==="other") btns.push(chip("No pillar",n("other"),S.pillar==="other",()=>set("other")));
  return h("div",{class:"chips",role:"group","aria-label":"Filter by content pillar"},btns);
}
// The serif page title block with an optional eyebrow and buttons on the right.
function pageHead(eyebrow, title, desc, ...actions){
  return h("div",{class:"page-head"},
    h("div",null, eyebrow?h("span",{class:"eyebrow"},eyebrow):null, h("h1",{class:"h-page"},title), desc?h("p",{class:"muted"},desc):null),
    actions.length?h("div",{class:"head-actions"},actions):null);
}
const btn = (cls, label, onclick, attrs) => h("button",{type:"button",class:"btn "+cls,onclick,...attrs},label);
const toast = msg => window.LabUI ? window.LabUI.showToast(msg) : alert(msg);
const byId = id => S.posts.find(p=>p.id===id);
const num = v => typeof v==="number" && isFinite(v) ? v : null;
const fmtNum = v => { const n=num(v); if(n==null) return "—"; return Math.abs(n)>=10000 ? (n/1000).toFixed(1).replace(/\.0$/,"")+"k" : n.toLocaleString(); };

/* ---------- API ---------- */
async function api(method, path, body){
  const opts={method, headers:{"Accept":"application/json"}, credentials:"same-origin"};
  if(method!=="GET") opts.headers["X-CSRF"]=CSRF;
  if(body!==undefined){ opts.headers["Content-Type"]="application/json"; opts.body=JSON.stringify(body); }
  const url = S.apiBase===API ? API+path : API_FALLBACK+path.replace("?","&");
  let res;
  try{ res=await fetch(url, opts); }
  catch(e){ throw new Error("Can't reach the studio. Check your connection."); }
  // If the server doesn't apply .htaccess rewrites, /api/… 404s as HTML: switch to api.php?route=…
  if(res.status===404 && !(res.headers.get("content-type")||"").includes("json") && S.apiBase===API){
    S.apiBase=API_FALLBACK; return api(method, path, body);
  }
  const data=await res.json().catch(()=>({error:"The server sent something unexpected."}));
  if(res.status===401){ S.canWrite=false; throw new Error("You've been logged out. Refresh the page to log in again."); }
  if(!res.ok) throw new Error(data.error||"Couldn't save. Try again in a moment.");
  return data;
}
function upsert(p){ const i=S.posts.findIndex(x=>x.id===p.id); if(i<0) S.posts.push(p); else S.posts[i]=p; }

async function load(quiet){
  const conn=document.getElementById("conn");
  try{
    const [ps,rs]=await Promise.all([api("GET","posts"),api("GET","reports")]);
    S.posts=ps.posts||[]; S.reports=rs.reports||[]; S.loaded=true; S.error=null;
    conn.textContent="Live · synced with your bots · "+new Date().toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
  }catch(e){
    S.error=e.message; S.loaded=S.loaded||false; conn.textContent=e.message;
    if(!quiet) toast(e.message);
  }
  render();
}

async function patchPost(id, patch){
  try{ const d=await api("PATCH","posts/"+encodeURIComponent(id),patch); upsert(d.post); render(); return d.post; }
  catch(e){ toast(e.message); return null; }
}
async function createPost(data){
  try{ const d=await api("POST","posts",data); upsert(d.post); render(); return d.post.id; }
  catch(e){ toast(e.message); return null; }
}
async function moveStatus(id, to, note){
  try{
    const d=await api("POST","posts/"+encodeURIComponent(id)+"/status",{to, note:note||undefined});
    upsert(d.post); render();
    toast(to==="approved"?(d.post.scheduledDate?"Approved. The Creator bot can pick it up.":"Approved. Drag it onto a day under Calendar → Needs a date."):to==="scheduled"?"Signed off and scheduled":to==="needs_revision"?"Sent back for revision":to==="rejected"?"Rejected. Your note stays so the bots learn.":"Moved to "+(STAGE[to]?.label||to));
    return true;
  }catch(e){ toast(e.message); return false; }
}

/* ---------- views ---------- */
const views = { today:viewToday, ideas:viewIdeas, calendar:viewCalendar, pipeline:viewPipeline, reports:viewReports, agents:viewAgents };
function currentView(){ const k=location.hash.slice(1); return views[k]?k:"today"; }

function render(){
  const v=currentView();
  document.querySelectorAll("#nav a").forEach(a=>a.setAttribute("aria-current", a.getAttribute("href")==="#"+v?"page":"false"));
  const needs=S.posts.filter(p=>p.status==="idea"||p.status==="review").length;
  let b=document.getElementById("nav-badge");
  if(!b){ b=h("span",{class:"nav-count",id:"nav-badge",hidden:true}); document.querySelector('#nav a[href="#today"]')?.append(b); }
  b.hidden=!needs; b.textContent=needs;
  document.title=(needs?"("+needs+") ":"")+"Content Studio";
  const main=document.getElementById("main"); const y=window.scrollY;
  main.replaceChildren(views[v]());
  window.scrollTo(0,y);
  renderDrawer();
}

function loadingBox(){
  return h("div",{class:"card empty-card"}, h("p",{class:"muted"},S.error||"Loading the studio…"), S.error?btn("btn-secondary btn-sm","Try again",()=>load()):null);
}

/* Today */
function viewToday(){
  const wrap=h("div",{class:"screen"});
  const today=new Date();
  wrap.append(pageHead(today.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"}),"What needs you today",
    "Approve ideas so the bots can build them, and sign off finished posts before they're scheduled.",
    btn("btn-primary","Add your own idea",()=>openNew())));
  if(!S.loaded){ wrap.append(loadingBox()); return wrap; }

  const t0=ymd(today), t7=ymd(addDays(today,7));
  const ideas=S.posts.filter(p=>p.status==="idea").sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
  const reviews=S.posts.filter(p=>p.status==="review").sort((a,b)=>String(a.scheduledDate||"9").localeCompare(String(b.scheduledDate||"9")));
  const undated=S.posts.filter(p=>!p.scheduledDate && DATE_TRAY.includes(p.status));
  const up=S.posts.filter(p=>p.scheduledDate && p.scheduledDate>=t0 && p.scheduledDate<=t7 && p.status!=="rejected").sort((a,b)=>a.scheduledDate.localeCompare(b.scheduledDate));
  const stat=(label,n,href)=>h("a",{class:"card stat",href},h("span",{class:"eyebrow"},label),h("span",{class:"stat-num"},n));
  wrap.append(h("div",{class:"stats"},
    stat("Final sign-off",reviews.length,"#pipeline"), stat("Ideas to approve",ideas.length,"#ideas"),
    stat("Needs a date",undated.length,"#calendar"), stat("Next 7 days",up.length,"#calendar")));

  const left=h("div",{class:"stack"}), right=h("div",{class:"stack"});
  left.append(queuePanel("Final sign-off", reviews, "review"));
  left.append(queuePanel("Ideas to approve", ideas, "idea"));

  const card=(title,link,linkText)=>h("div",{class:"card recent"},h("div",{class:"recent-head"},h("h2",{class:"h-card"},title),link?h("a",{href:link,class:"recent-all"},linkText,icon("arrow")):null));
  const upP=card("Next 7 days","#calendar","Calendar");
  const ul=h("ul",{class:"recent-list"});
  if(!up.length) upP.append(h("p",{class:"recent-empty muted"},"Nothing dated for the coming week yet."));
  for(const p of up) ul.append(h("li",null,h("button",{type:"button",class:"recent-name t",onclick:()=>openPost(p.id)},p.title||"Untitled"),
    h("div",{class:"meta"},h("span",null,parseYmd(p.scheduledDate).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"})),fmtChip(p.format),statusPill(p.status))));
  if(up.length) upP.append(ul);
  right.append(upP);

  const rep=[...S.reports].sort((a,b)=>String(b.week).localeCompare(String(a.week)))[0];
  const rP=card("Latest data report","#reports","All reports");
  rP.append(h("div",{class:"card-body"}, rep ? [h("span",{class:"eyebrow"},rep.week+" · "+weekLabel(rep.week)), h("p",null,rep.summary||"")] : h("p",{class:"muted"},"Your Data Analyst bot's weekly report will show up here.")));
  right.append(rP);

  const acts=[];
  for(const p of S.posts) for(const e of (Array.isArray(p.history)?p.history:[])) acts.push({...e,post:p});
  for(const r of S.reports) acts.push({at:r.updatedAt||r.createdAt,by:r.by||"data-analyst",action:"report",report:r});
  acts.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  const aP=card("Activity");
  if(!acts.length) aP.append(h("p",{class:"recent-empty muted"},"No activity yet."));
  else aP.append(h("ul",{class:"recent-list"},acts.slice(0,12).map(e=>h("li",{class:"act"},h("time",{datetime:e.at,class:"cap muted"},ago(e.at)),h("div",null,activityText(e))))));
  right.append(aP);

  wrap.append(h("div",{class:"grid2"},left,right));
  return wrap;
}
function activityText(e){
  const who = e.by==="you"?"You":srcShort(e.by);
  if(e.action==="report") return [h("b",null,who)," filed the data report for ",weekLabel(e.report.week)];
  const t=h("a",{href:"#",onclick:(ev)=>{ev.preventDefault();openPost(e.post.id)}},e.post.title||"Untitled");
  if(e.action==="created") return [h("b",null,who),e.by==="you"?" added ":" suggested ",t];
  if(e.action==="status") return [h("b",null,who)," moved ",t," to ",statusPill(e.to)];
  if(e.action==="edit") return [h("b",null,who)," edited ",t];
  return [h("b",null,who)," ",String(e.action||"updated")," ",t];
}
// "Needs you" list in the dashboard's attention style.
function queuePanel(title, list, kind){
  const p=h("div",{class:"card attn"},h("div",{class:"attn-head"},h("h2",{class:"h-card"},title),h("span",{class:"pill "+(list.length?"pill-live":"pill-hidden")},list.length+" waiting")));
  if(!list.length){ p.append(h("div",{class:"attn-row"},h("p",{class:"muted",style:"margin:0"}, kind==="idea"?"You're caught up. New bot suggestions land here.":"Nothing waiting for sign-off."))); return p; }
  for(const x of list.slice(0,8)){
    p.append(h("div",{class:"attn-row"},
      h("div",{class:"attn-text"},h("button",{type:"button",class:"t strong",onclick:()=>openPost(x.id)},x.title||"Untitled"),
        h("div",{class:"meta"},fmtChip(x.format),pillarChip(x.pillar),h("span",null,srcShort(x.source)), x.scheduledDate?h("span",null,"for "+fmtDay(parseYmd(x.scheduledDate))):null)),
      S.canWrite ? h("div",{class:"row"},
        btn("btn-primary btn-sm", kind==="idea"?"Approve":"Sign off", ()=>moveStatus(x.id, kind==="idea"?"approved":"scheduled")),
        btn("btn-secondary btn-sm","Revise",()=>openPost(x.id,"revise"))) : null));
  }
  if(list.length>8) p.append(h("div",{class:"attn-row"},h("a",{href:kind==="idea"?"#ideas":"#pipeline",class:"recent-all"},`${list.length-8} more`,icon("arrow"))));
  return p;
}
// A few inline icons (same Lucide outline set as the frame).
function icon(name){
  const paths={arrow:'<path d="M5 12h14M12 5l7 7-7 7"/>',left:'<path d="m15 18-6-6 6-6"/>',right:'<path d="m9 18 6-6-6-6"/>',x:'<path d="M18 6 6 18M6 6l12 12"/>',plus:'<path d="M12 5v14M5 12h14"/>',external:'<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'};
  const sp=document.createElement("span"); sp.className="ico"; sp.setAttribute("aria-hidden","true");
  sp.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||"")+'</svg>';
  return sp;
}

/* Weekly ideas */
function viewIdeas(){
  const wrap=h("div",{class:"screen"});
  if(!S.ideasWeek){
    const next=isoWeek(addDays(new Date(),7));
    S.ideasWeek = S.posts.some(p=>p.week===next) ? next : isoWeek(new Date());
  }
  const ws=S.ideasWeek;
  wrap.append(pageHead(ws+" · "+weekLabel(ws),"Weekly ideas","Everything your bots suggested for this week, grouped by who found it.",
    h("div",{class:"seg"},
      btn("btn-secondary icon-btn",icon("left"),()=>{S.ideasWeek=shiftWeek(ws,-1);render()},{"aria-label":"Previous week"}),
      btn("btn-secondary","This week",()=>{S.ideasWeek=isoWeek(new Date());render()}),
      btn("btn-secondary","Next week",()=>{S.ideasWeek=isoWeek(addDays(new Date(),7));render()}),
      btn("btn-secondary icon-btn",icon("right"),()=>{S.ideasWeek=shiftWeek(ws,1);render()},{"aria-label":"Following week"})),
    btn("btn-primary","Add idea",()=>openNew({week:ws}))));
  if(!S.loaded){ wrap.append(loadingBox()); return wrap; }
  const filters=[["all","All"],["idea","Waiting on you"],["approved","Approved"],["needs_revision","Revising"],["rejected","Rejected"]];
  const allWeek=S.posts.filter(p=>p.week===ws);
  const weekPosts=allWeek.filter(pillarMatch);
  wrap.append(h("div",{class:"filters-stack"},
    h("div",{class:"chips",role:"group","aria-label":"Filter by status"},filters.map(([k,l])=>{
      const n=k==="all"?weekPosts.filter(p=>p.status!=="rejected").length:weekPosts.filter(p=>p.status===k).length;
      return chip(l,n,S.ideasFilter===k,()=>{S.ideasFilter=k;render()});
    })),
    pillarBar(S.ideasFilter==="all"?allWeek.filter(p=>p.status!=="rejected"):allWeek.filter(p=>p.status===S.ideasFilter))));
  let list=weekPosts;
  if(S.ideasFilter!=="all") list=list.filter(p=>p.status===S.ideasFilter); else list=list.filter(p=>p.status!=="rejected");
  if(!list.length){ wrap.append(h("div",{class:"card empty-card"},h("p",{class:"muted"},S.pillar!=="all"&&allWeek.length?"No ideas with this pillar here. Pick another pillar or All pillars.":["No ideas here yet. Your bots add them with week ",h("code",null,ws),", or add your own."]))); return wrap; }
  const groups={};
  for(const p of list){ (groups[p.source||"unknown"] ||= []).push(p); }
  const order=["data-analyst","ig-scout","you",...Object.keys(groups).filter(k=>!["data-analyst","ig-scout","you"].includes(k))];
  const cols=h("div",{class:"cols"});
  for(const src of order){ const g=groups[src]; if(!g) continue;
    g.sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
    const col=h("div",null,h("div",{class:"col-h"},h("h2",{class:"h-card"},srcName(src)),h("span",{class:"eyebrow"},g.length+(g.length===1?" idea":" ideas"))));
    const st=h("div",{class:"stack"});
    for(const p of g) st.append(ideaCard(p));
    col.append(st); cols.append(col);
  }
  wrap.append(cols);
  return wrap;
}
function ideaCard(p){
  const lastFb=(Array.isArray(p.feedback)?p.feedback:[]).slice(-1)[0];
  const link=safeUrl(p.sourceUrl);
  return h("div",{class:"card idea"},
    h("div",{class:"row",style:"justify-content:space-between"},h("div",{class:"meta",style:"margin:0"},fmtChip(p.format),pillarChip(p.pillar)),statusPill(p.status)),
    h("button",{type:"button",class:"t idea-title",onclick:()=>openPost(p.id)},p.title||"Untitled"),
    p.hook?h("p",null,h("span",{class:"eyebrow"},"Hook "),"“"+p.hook+"”"):null,
    p.summary?h("p",null,p.summary):null,
    p.reasoning?h("div",{class:"why"},p.reasoning):null,
    link?h("a",{href:link,target:"_blank",rel:"noopener",class:"link-sm"},"View inspiration",icon("external")):null,
    lastFb?h("div",{class:"fb"},h("b",null,(lastFb.by==="you"?"Your note":srcShort(lastFb.by))+" ("+(lastFb.kind||"note")+"): "),lastFb.text):null,
    S.canWrite && (p.status==="idea"||p.status==="needs_revision") ? h("div",{class:"acts"},
      btn("btn-primary btn-sm","Approve",()=>moveStatus(p.id,"approved")),
      btn("btn-secondary btn-sm","Revise",()=>openPost(p.id,"revise")),
      btn("btn-ghost btn-sm","Reject",()=>openPost(p.id,"reject")),
      btn("btn-ghost btn-sm push","Open",()=>openPost(p.id))) : h("div",{class:"acts"},btn("btn-ghost btn-sm","Open",()=>openPost(p.id))));
}

/* Calendar */
function viewCalendar(){
  const wrap=h("div",{class:"screen"});
  if(!S.calMonth){ const n=new Date(); S.calMonth=new Date(n.getFullYear(), n.getMonth(),1); }
  const m=S.calMonth;
  wrap.append(pageHead("Calendar",m.toLocaleDateString(undefined,{month:"long",year:"numeric"}),"Drag a post onto a day to schedule it, or drag it to another day to move it. Click a post to open it.",
    h("div",{class:"seg"},
      btn("btn-secondary icon-btn",icon("left"),()=>{S.calMonth=new Date(m.getFullYear(),m.getMonth()-1,1);render()},{"aria-label":"Previous month","data-month":"-1"}),
      btn("btn-secondary","Today",()=>{const n=new Date();S.calMonth=new Date(n.getFullYear(),n.getMonth(),1);render()}),
      btn("btn-secondary icon-btn",icon("right"),()=>{S.calMonth=new Date(m.getFullYear(),m.getMonth()+1,1);render()},{"aria-label":"Next month","data-month":"1"}))));
  if(!S.loaded){ wrap.append(loadingBox()); return wrap; }
  wrap.append(pillarBar(S.posts.filter(p=>p.status!=="rejected" && (p.scheduledDate || DATE_TRAY.includes(p.status)))));
  const cal=h("div",{class:"card cal"});
  ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].forEach(d=>cal.append(h("div",{class:"dow"},d)));
  const first=new Date(m.getFullYear(),m.getMonth(),1); const lead=(first.getDay()+6)%7;
  const start=addDays(first,-lead); const todayS=ymd(new Date());
  const last=new Date(m.getFullYear(),m.getMonth()+1,0); const cells=Math.ceil((lead+last.getDate())/7)*7;
  const byDay={}; for(const p of S.posts){ if(p.scheduledDate && p.status!=="rejected" && pillarMatch(p)) (byDay[p.scheduledDate] ||= []).push(p); }
  for(let i=0;i<cells;i++){
    const d=addDays(start,i), ds=ymd(d);
    const cell=h("div",{class:"day"+(d.getMonth()!==m.getMonth()?" out":"")+(ds===todayS?" today":"")+(ds<todayS?" past":""),"data-date":ds},
      h("span",{class:"num"},d.getDate()));
    for(const p of (byDay[ds]||[])){ const s=STAGE[p.status]||REJECTED; const pl=pillarOf(p.pillar);
      cell.append(h("button",{class:"ev"+(canDrag(p)?" drag":""),style:`--c:var(${s.c})`,title:(p.title||"")+" · "+s.label+(canDrag(p)?" · drag to move":""),"data-id":p.id,onclick:()=>openPost(p.id)},
        h("small",null,pl?h("span",{class:"sdot",style:`background:var(${pl.c})`,title:pl.label}):null,((p.format||"post").replace(/^./,c=>c.toUpperCase()))+" · "+s.label),h("span",{class:"ev-t"},p.title||"Untitled"))); }
    cal.append(cell);
  }
  wrap.append(cal);

  // Approved posts with no day yet: drag them onto the calendar.
  const und=S.posts.filter(p=>!p.scheduledDate && DATE_TRAY.includes(p.status) && pillarMatch(p))
    .sort((a,b)=>STAGES.findIndex(s=>s.k===a.status)-STAGES.findIndex(s=>s.k===b.status)||String(a.week||"").localeCompare(String(b.week||"")));
  const tray=h("div",{class:"tray","data-tray":"1"});
  if(!und.length) tray.append(h("p",{class:"muted tray-empty"},"Every approved post has a date. Drag a post here to take its date off."));
  for(const p of und){ const pl=pillarOf(p.pillar);
    tray.append(h("button",{class:"tcard drag",style:`--c:var(${(STAGE[p.status]||REJECTED).c})`,"data-id":p.id,title:"Drag onto a day",onclick:()=>openPost(p.id)},
      h("span",{class:"t"},p.title||"Untitled"),
      h("span",{class:"meta",style:"margin:0"},fmtChip(p.format),pl?pillarChip(p.pillar):null,statusPill(p.status)),
      p.week?h("span",{class:"cap muted"},"Planned "+weekLabel(p.week)):null)); }
  wrap.append(h("div",{class:"card needs-date"},
    h("div",{class:"attn-head"},
      h("div",null,h("h2",{class:"h-card"},"Needs a date"),h("p",{class:"muted",style:"margin:4px 0 0"},"Approved posts with no posting day yet. Drag one onto the calendar.")),
      h("span",{class:"pill "+(und.length?"pill-live":"pill-hidden")},und.length+" waiting")),
    tray));

  const keys=h("div",{class:"keys"});
  const legend=h("div",{class:"key"},h("span",{class:"eyebrow"},"Status"));
  for(const s of [...STAGES,REJECTED]) legend.append(h("span",{class:"key-i"},h("span",{class:"sdot",style:`background:var(${s.c})`}),s.label));
  const pKey=h("div",{class:"key"},h("span",{class:"eyebrow"},"Pillar (dot)"));
  for(const pl of PILLARS) pKey.append(h("span",{class:"key-i"},h("span",{class:"sdot",style:`background:var(${pl.c})`}),pl.label));
  keys.append(legend,pKey);
  wrap.append(keys);
  return wrap;
}

/* ---------- calendar drag and drop ----------
   Pointer events, so it works with a mouse, a trackpad and touch. On touch, press and hold to pick
   a post up (a quick swipe still scrolls). A click without moving opens the post as usual. */
const DATE_TRAY=["approved","drafting","review","scheduled"];
const canDrag = p => S.canWrite && p && p.status!=="posted" && p.status!=="rejected";
const DRAG={el:null,id:null,ghost:null,x0:0,y0:0,x:0,y:0,on:false,hold:null,ready:false,over:null,touch:false,flip:null,raf:null};
function dragTarget(x,y){
  const el=document.elementFromPoint(x,y);
  return el?.closest?.(".cal .day[data-date], [data-tray], [data-month]")||null;
}
function dragEnd(){
  clearTimeout(DRAG.hold); clearInterval(DRAG.flip); cancelAnimationFrame(DRAG.raf);
  DRAG.ghost?.remove(); DRAG.over?.classList.remove("drop-over"); DRAG.el?.classList.remove("lifted");
  document.body.classList.remove("dragging");
  Object.assign(DRAG,{el:null,id:null,ghost:null,on:false,hold:null,ready:false,over:null,flip:null,raf:null});
}
function dragStart(){
  DRAG.on=true; document.body.classList.add("dragging"); DRAG.el.classList.add("lifted");
  const r=DRAG.el.getBoundingClientRect();
  const g=DRAG.el.cloneNode(true); g.className+=" drag-ghost"; g.style.width=Math.min(r.width,260)+"px";
  document.body.append(g); DRAG.ghost=g; dragMove(DRAG.x0,DRAG.y0);
  // Scroll the page when the post is held near the top or bottom edge, so the tray under the
  // calendar can reach the first weeks of the month.
  const edge=80;
  const tick=()=>{ if(!DRAG.on) return;
    const y=DRAG.y, H=window.innerHeight; let dy=0;
    if(y<edge) dy=-Math.ceil((edge-y)/4); else if(y>H-edge) dy=Math.ceil((y-(H-edge))/4);
    if(dy){ window.scrollBy(0,dy); dragMove(DRAG.x,DRAG.y); }
    DRAG.raf=requestAnimationFrame(tick); };
  DRAG.raf=requestAnimationFrame(tick);
}
function dragMove(x,y){
  DRAG.x=x; DRAG.y=y;
  DRAG.ghost.style.transform=`translate(${x+10}px,${y+10}px)`;
  const t=dragTarget(x,y);
  if(t!==DRAG.over){
    DRAG.over?.classList.remove("drop-over"); DRAG.over=t; t?.classList.add("drop-over");
    clearInterval(DRAG.flip); DRAG.flip=null;
    // Hold over ← or → to flip the month while dragging.
    if(t?.dataset.month){ DRAG.flip=setInterval(()=>{ const n=+t.dataset.month; S.calMonth=new Date(S.calMonth.getFullYear(),S.calMonth.getMonth()+n,1); render(); DRAG.over=null; },700); }
  }
}
async function dragDrop(x,y){
  const t=dragTarget(x,y), id=DRAG.id; const p=byId(id);
  if(!t||!p||t.dataset.month) return;
  const date=t.dataset.date||"";
  if(date===(p.scheduledDate||"")) return;
  const before={scheduledDate:p.scheduledDate,week:p.week};
  const patch={scheduledDate:date}; if(date) patch.week=isoWeek(parseYmd(date));
  Object.assign(p,patch); render();                      // move it right away…
  const saved=await patchPost(id,patch);                 // …then save
  if(saved) toast(date?"Scheduled for "+parseYmd(date).toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"}):"Date removed. It's back in Needs a date.");
  else { Object.assign(p,before); render(); }
}
document.addEventListener("pointerdown",e=>{
  if(e.button!==0 || currentView()!=="calendar") return;
  const el=e.target.closest(".drag[data-id]"); if(!el || !canDrag(byId(el.dataset.id))) return;
  Object.assign(DRAG,{el,id:el.dataset.id,x0:e.clientX,y0:e.clientY,touch:e.pointerType==="touch",ready:e.pointerType!=="touch"});
  if(DRAG.touch) DRAG.hold=setTimeout(()=>{ DRAG.ready=true; navigator.vibrate?.(10); dragStart(); },300);
});
document.addEventListener("pointermove",e=>{
  if(!DRAG.el) return;
  if(DRAG.on){ dragMove(e.clientX,e.clientY); return; }
  const moved=Math.hypot(e.clientX-DRAG.x0,e.clientY-DRAG.y0)>6;
  if(!moved) return;
  if(DRAG.ready) dragStart(); else dragEnd();            // touch moved before the hold: it's a scroll
});
document.addEventListener("touchmove",e=>{ if(DRAG.on) e.preventDefault(); },{passive:false});
document.addEventListener("pointerup",e=>{
  if(!DRAG.el) return;
  const was=DRAG.on; const x=e.clientX,y=e.clientY;
  if(was){ const swallow=ev=>{ev.stopPropagation();ev.preventDefault();}; window.addEventListener("click",swallow,{capture:true,once:true}); setTimeout(()=>window.removeEventListener("click",swallow,{capture:true}),50); dragDrop(x,y); }
  dragEnd();
});
document.addEventListener("pointercancel",()=>{ if(DRAG.el && !DRAG.on) dragEnd(); });
document.addEventListener("contextmenu",e=>{ if(DRAG.el && DRAG.touch) e.preventDefault(); });
document.addEventListener("keydown",e=>{ if(e.key==="Escape" && DRAG.on) dragEnd(); });

/* Pipeline */
function viewPipeline(){
  const wrap=h("div",{class:"screen"});
  wrap.append(pageHead(null,"Pipeline","Where every post sits, from first idea to live. Each column says whose move it is.",
    btn("btn-primary","Add idea",()=>openNew())));
  if(!S.loaded){ wrap.append(loadingBox()); return wrap; }
  wrap.append(pillarBar(S.posts.filter(p=>p.status!=="rejected")));
  const board=h("div",{class:"board"});
  for(const s of STAGES){
    let items=S.posts.filter(p=>p.status===s.k && pillarMatch(p));
    items.sort((a,b)=>String(a.scheduledDate||"9999").localeCompare(String(b.scheduledDate||"9999")));
    if(s.k==="posted") items=items.sort((a,b)=>String(b.scheduledDate).localeCompare(String(a.scheduledDate))).slice(0,15);
    const lane=h("div",{class:"lane",style:`--c:var(${s.c})`},h("div",{class:"lane-h"},h("div",null,h("h3",null,h("span",{class:"sdot"}),s.label),h("div",{class:"cap muted"},(s.owner==="Agent"?"Bot":s.owner)+" · "+s.hint)),h("span",{class:"n"},items.length)));
    if(!items.length) lane.append(h("div",{class:"empty"},"Empty"));
    for(const p of items) lane.append(h("button",{class:"k",onclick:()=>openPost(p.id)},h("span",{class:"t"},p.title||"Untitled"),
      h("span",{class:"meta",style:"margin:0"},fmtChip(p.format),pillarChip(p.pillar),p.scheduledDate?h("span",null,fmtDay(parseYmd(p.scheduledDate))):null,h("span",null,srcShort(p.source)))));
    board.append(lane);
  }
  wrap.append(board);
  const rej=S.posts.filter(p=>p.status==="rejected");
  if(rej.length) wrap.append(h("p",{class:"muted",style:"margin:0"},`${rej.length} rejected idea${rej.length>1?"s":""} hidden. Find them under Weekly ideas → Rejected.`));
  return wrap;
}

/* Reports */
function viewReports(){
  const wrap=h("div",{class:"screen"});
  const reps=[...S.reports].sort((a,b)=>String(b.week).localeCompare(String(a.week)));
  wrap.append(pageHead("From your Data Analyst bot","Data reports","What worked last week, and what the bot suggests making next. Turn any suggestion into an idea with one click."));
  if(!S.loaded){ wrap.append(loadingBox()); return wrap; }
  if(!reps.length){ wrap.append(h("div",{class:"card empty-card"},h("p",{class:"muted"},"No reports yet. Your Data Analyst bot files one each week."),h("a",{href:"#agents",class:"recent-all"},"See the Agent playbook",icon("arrow")))); return wrap; }
  if(!S.reportWeek || !reps.find(r=>r.id===S.reportWeek)) S.reportWeek=reps[0].id;
  wrap.append(h("div",{class:"chips",role:"group","aria-label":"Report week"},reps.slice(0,12).map(r=>chip(r.week,null,r.id===S.reportWeek,()=>{S.reportWeek=r.id;render()}))));
  const r=reps.find(x=>x.id===S.reportWeek);
  const mx=r.metrics&&typeof r.metrics==="object"?r.metrics:{};
  const defs=[["followers","Followers"],["reach","Reach"],["impressions","Impressions"],["engagementRate","Engagement rate","%"],["saves","Saves"],["shares","Shares"],["profileVisits","Profile visits"],["linkClicks","Link clicks"]];
  const tiles=h("div",{class:"stats"});
  for(const [k,l,unit] of defs){ const m=mx[k]; if(m==null) continue;
    const val = typeof m==="object"? m.value : m; const d = typeof m==="object"? num(m.change) : null;
    if(num(val)==null || (val===0 && !d)) continue;
    tiles.append(h("div",{class:"card stat"},h("span",{class:"eyebrow"},l),h("span",{class:"stat-num"}, unit==="%"? val+"%" : fmtNum(val)),
      d!=null?h("span",{class:"delta "+(d>=0?"up":"down")},(d>=0?"▲ ":"▼ ")+Math.abs(d)+(unit==="%"?" pts":"%")+" vs prior week"):null));
  }
  const left=h("div",{class:"stack"});
  wrap.append(h("div",{class:"card panel"},h("span",{class:"eyebrow"},(r.periodStart&&r.periodEnd?fmtDay(parseYmd(r.periodStart))+" – "+fmtDay(parseYmd(r.periodEnd)):weekLabel(r.week))+" · by "+srcShort(r.by)),h("p",{class:"lead"},r.summary||"")));
  if(tiles.childElementCount) wrap.append(tiles);
  const recs=Array.isArray(r.recommendations)?r.recommendations:[];
  const recP=h("div",{class:"card panel"},h("h2",{class:"h-card"},"Suggested content"),h("p",{class:"muted"},"Based on this week's numbers. Make idea adds it to "+shiftWeek(r.week,1)+"."));
  if(!recs.length) recP.append(h("p",{class:"muted"},"No suggestions in this report."));
  recs.forEach((rc,i)=>{
    const made=S.posts.find(p=>p.reportId===r.id && Number(p.reportRec)===i);
    recP.append(h("div",{class:"rec"},
      h("div",null,h("div",{class:"row"},h("b",null,rc.title||"Suggestion"),rc.format?fmtChip(rc.format):null,pillarChip(rc.pillar)),rc.why?h("div",{class:"why",style:"margin-top:8px"},rc.why):null),
      made ? h("button",{type:"button",class:"btn btn-ghost btn-sm",onclick:()=>openPost(made.id)},statusPill(made.status)) :
      S.canWrite ? h("button",{type:"button",class:"btn btn-secondary btn-sm",onclick:async()=>{ const id=await createPost({title:rc.title||"Untitled",summary:rc.why||"",format:FORMATS.includes(rc.format)?rc.format:"",pillar:pillarOf(rc.pillar)?.label||rc.pillar||"",source:r.by&&r.by!=="you"?r.by:"data-analyst",week:shiftWeek(r.week,1),reportId:r.id,reportRec:i,reasoning:"From the "+r.week+" data report."}); if(id) toast("Added to next week's ideas"); }},"Make idea") : null));
  });
  left.append(recP);
  const right=h("div",{class:"stack"});
  const tops=Array.isArray(r.topPosts)?r.topPosts:[];
  const tP=h("div",{class:"card panel"},h("h2",{class:"h-card"},"Top performers"));
  if(!tops.length) tP.append(h("p",{class:"muted"},"None listed."));
  tops.forEach(t=>{ const u=safeUrl(t.url); tP.append(h("div",{class:"qi"},h("div",null,u?h("a",{href:u,target:"_blank",rel:"noopener",class:"t"},t.title||"Post",icon("external")):h("div",{class:"t"},t.title||"Post"),h("div",{class:"meta"},t.format?fmtChip(t.format):null,t.metric?h("span",null,t.metric):null)))); });
  right.append(tP);
  const ins=Array.isArray(r.insights)?r.insights:[];
  if(ins.length){ const iP=h("div",{class:"card panel"},h("h2",{class:"h-card"},"Insights")); const ul=h("ul",{style:"margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px"}); ins.forEach(x=>ul.append(h("li",null,String(x)))); iP.append(ul); right.append(iP); }
  wrap.append(h("div",{class:"grid2"},left,right));
  return wrap;
}

/* Agent playbook */
function apiRoot(){ return S.apiBase===API ? API.replace(/\/$/,"") : API_FALLBACK.replace(/\?route=$/,"?route="); }
function viewAgents(){
  if(S.key===null){ S.key={loading:true}; api("GET","key").then(d=>{S.key=d;render()}).catch(()=>{S.key={hasKey:false};render()}); }
  const base=apiRoot();
  const p=(t)=>h("p",null,t);
  const c=(t)=>h("code",null,t);
  const pre=(t)=>h("pre",null,t);
  const nextWeek=isoWeek(addDays(new Date(),7)), lastWeek=isoWeek(addDays(new Date(),-7));
  const HDR=`-H "X-Api-Key: $CONTENT_STUDIO_KEY"`;
  const setup=`# Every call needs the key. It lives in an environment variable on your computer, never in the bot's instructions.
export STUDIO="${base}"
curl -s "$STUDIO/posts?status=idea" ${HDR} -H "X-Agent: ig-scout"`;

  const common=`Content Studio is the shared workspace for Chachi's social media. Talk to it with curl.
- Base URL: ${base}
- Every request sends these headers:
    -H "X-Api-Key: $CONTENT_STUDIO_KEY" -H "X-Agent: <your bot name>" -H "Content-Type: application/json"
  The key is already in the CONTENT_STUDIO_KEY environment variable. Never print it or write it into a file.
- Rules: you may never set a status to approved, scheduled or rejected. Only Chachi does that, and the API refuses it from bots.
- Before suggesting anything, read what exists so you don't repeat ideas:
    curl -s "${base}/posts" -H "X-Api-Key: $CONTENT_STUDIO_KEY"
  Skip ideas that match an existing title or angle, and read the feedback on rejected posts so you learn what Chachi doesn't want.
- Every post gets one content pillar, spelled exactly: ${PILLARS.map(x=>x.label).join(", ")}.
- Weeks are ISO weeks, like 2026-W49 (Monday to Sunday). "Next week" = the week after today's.
- If a call returns {"error": "..."}, read the message, fix the request and try again once. Then report the error.`;

  const bots=[
    ["Data Analyst","data-analyst","Weekly, e.g. Sunday afternoon",`${common}

You are the Data Analyst bot (X-Agent: data-analyst). Each week:
1. Pull last week's Instagram numbers (followers, reach, impressions, engagement rate, saves, shares, profile visits, link clicks) and the top posts.
2. Read last week's report so you can compute the change:
   curl -s "${base}/reports" -H "X-Api-Key: $CONTENT_STUDIO_KEY"
3. File the report. The id is last week's ISO week. "change" is percent vs the week before (for engagementRate, points):
   curl -s -X PUT "${base}/reports/${lastWeek}" -H "X-Api-Key: $CONTENT_STUDIO_KEY" -H "X-Agent: data-analyst" -H "Content-Type: application/json" -d @- <<'JSON'
   {"week":"${lastWeek}","periodStart":"YYYY-MM-DD","periodEnd":"YYYY-MM-DD",
    "summary":"2–3 plain sentences on what happened and why.",
    "metrics":{"followers":{"value":12840,"change":1.4},"reach":{"value":48200,"change":12},"impressions":{"value":71500,"change":8},
      "engagementRate":{"value":4.6,"change":0.3},"saves":{"value":930,"change":22},"shares":{"value":412,"change":-6},
      "profileVisits":{"value":1710,"change":9},"linkClicks":{"value":286,"change":4}},
    "topPosts":[{"title":"…","url":"https://www.instagram.com/p/…","format":"reel","metric":"31k views"}],
    "insights":["…"],
    "recommendations":[{"title":"…","why":"…","format":"carousel","pillar":"Educational"}]}
   JSON
4. Read existing posts (see above), then add 3–5 ideas for next week, one call each. reportRec is the index of the recommendation it came from:
   curl -s -X POST "${base}/posts" -H "X-Api-Key: $CONTENT_STUDIO_KEY" -H "X-Agent: data-analyst" -H "Content-Type: application/json" -d @- <<'JSON'
   {"title":"…","format":"carousel","pillar":"Educational","hook":"…","summary":"The idea in 1–2 sentences",
    "reasoning":"Which numbers point to this","source":"data-analyst","week":"${nextWeek}","reportId":"${lastWeek}","reportRec":0}
   JSON`],
    ["IG Scout","ig-scout","Weekly, after the Data Analyst",`${common}

You are the IG Scout bot (X-Agent: ig-scout). Each week:
1. Read existing posts (see above), including rejected ones and their feedback.
2. Find 3–5 Instagram posts from the last 2 weeks that would inspire a post for Chachi's audience (SLPs and families using AAC). Skip trends Chachi has rejected before.
3. Add each as an idea for next week, with the link to the post that inspired it:
   curl -s -X POST "${base}/posts" -H "X-Api-Key: $CONTENT_STUDIO_KEY" -H "X-Agent: ig-scout" -H "Content-Type: application/json" -d @- <<'JSON'
   {"title":"…","format":"reel","pillar":"Trend","hook":"…","summary":"The idea in 1–2 sentences, in Chachi's voice",
    "reasoning":"Why it works: what the inspiring post did and how it performed","sourceUrl":"https://www.instagram.com/p/…",
    "source":"ig-scout","week":"${nextWeek}"}
   JSON`],
    ["Creator","creator","Daily, or a few times a week",`${common}

You are the Creator bot (X-Agent: creator). Each run:
1. Get your work:
   curl -s "${base}/posts?status=approved,needs_revision" -H "X-Api-Key: $CONTENT_STUDIO_KEY"
2. For a "needs_revision" post, read the LAST entry in its "feedback" list. That's Chachi's note; do exactly what it asks.
   Check the last "history" entry: if it went to needs_revision from "idea", rework the idea fields and send it back to "idea".
   If it came from "review", revise the draft and send it back to "review".
3. For an "approved" post, start drafting:
   curl -s -X POST "${base}/posts/POST_ID/status" -H "X-Api-Key: $CONTENT_STUDIO_KEY" -H "X-Agent: creator" -H "Content-Type: application/json" -d '{"to":"drafting"}'
4. Save the draft (caption, script or slide outline, asset links, posting day if it has none):
   curl -s -X PATCH "${base}/posts/POST_ID" -H "X-Api-Key: $CONTENT_STUDIO_KEY" -H "X-Agent: creator" -H "Content-Type: application/json" -d @- <<'JSON'
   {"caption":"…","script":"…","assets":[{"label":"Canva design","url":"https://www.canva.com/design/…"}],"scheduledDate":"YYYY-MM-DD"}
   JSON
5. Hand it to Chachi for sign-off, with a short note on what you made or changed:
   curl -s -X POST "${base}/posts/POST_ID/status" -H "X-Api-Key: $CONTENT_STUDIO_KEY" -H "X-Agent: creator" -H "Content-Type: application/json" -d '{"to":"review","note":"…"}'`],
    ["Publisher","publisher","Daily, before posting time",`${common}

You are the Publisher bot (X-Agent: publisher). Each run:
1. Get posts Chachi signed off:
   curl -s "${base}/posts?status=scheduled" -H "X-Api-Key: $CONTENT_STUDIO_KEY"
2. For each one whose scheduledDate is today or earlier, publish it (or check it went live) using its caption and assets.
3. Once it's live, save the link and mark it posted (only "scheduled" posts can be marked posted):
   curl -s -X PATCH "${base}/posts/POST_ID" -H "X-Api-Key: $CONTENT_STUDIO_KEY" -H "X-Agent: publisher" -H "Content-Type: application/json" -d '{"postedUrl":"https://www.instagram.com/p/…"}'
   curl -s -X POST "${base}/posts/POST_ID/status" -H "X-Api-Key: $CONTENT_STUDIO_KEY" -H "X-Agent: publisher" -H "Content-Type: application/json" -d '{"to":"posted"}'
4. If something blocks publishing, don't change the status. Add a note instead:
   curl -s -X PATCH "${base}/posts/POST_ID" -H "X-Api-Key: $CONTENT_STUDIO_KEY" -H "X-Agent: publisher" -H "Content-Type: application/json" -d '{"note":"What went wrong"}'`],
  ];

  const keyPanel=h("div",{class:"card panel"},h("h2",{class:"h-card"},"Bot key"));
  const k=S.key||{};
  if(S.newKey){
    keyPanel.append(p("Here's your new key. Copy it now: it's only shown once. Anyone with it can add and edit posts (but never approve them)."),
      h("div",{class:"keybox"},S.newKey),
      h("div",{class:"row"},btn("btn-primary btn-sm","Copy key",()=>{navigator.clipboard?.writeText(S.newKey).then(()=>toast("Key copied"),()=>toast("Select the key and copy it"))}),
        btn("btn-ghost btn-sm","I've saved it",()=>{S.newKey=null;render()})),
      p(["Put it on the computer that runs MausBot as an environment variable named ",c("CONTENT_STUDIO_KEY"),", for example by adding this line to ",c("~/.zshrc"),", then restart MausBot:"]),
      pre(`export CONTENT_STUDIO_KEY="${S.newKey}"`));
  } else if(k.loading){ keyPanel.append(p("Checking…")); }
  else {
    keyPanel.append(p(k.hasKey ? ["Your bots have a key (",c(k.hint||"…"),", made ",ago(k.created),"). Making a new one stops the old one working right away."] :
      "Your bots need a key before they can reach the studio. Make one, then give it to MausBot as an environment variable."));
    keyPanel.append(h("div",{class:"row"},h("button",{type:"button",class:"btn btn-sm "+(k.hasKey?"btn-secondary":"btn-primary"),onclick:async()=>{
      if(k.hasKey && !confirm("Make a new key? The old one stops working, so you'll need to update MausBot.")) return;
      try{ const d=await api("POST","key"); S.newKey=d.key; S.key={hasKey:true,hint:d.hint,created:new Date().toISOString()}; render(); }catch(e){ toast(e.message); }
    }},k.hasKey?"Make a new key":"Make a key")));
  }

  const hookPanel=webhookPanel();

  return h("div",{class:"screen prose"},
    pageHead("For your bots","Agent playbook","How your MausBot bots read and write this studio. Copy each bot's instructions into its setup in MausBot."),
    keyPanel,
    hookPanel,
    h("div",{class:"note"},h("b",null,"Heads up: MausBot only runs while your computer is on. "),
      "Scheduled bots run inside MausBot on your computer, so leave it on (awake, with MausBot open) at the times they're set to run. If it's asleep, that run is skipped until next time."),
    h("h2",{class:"h-section"},"Who moves what"),
    h("div",{class:"card tbl-wrap"},h("table",{class:"doc-tbl"},h("thead",null,h("tr",null,h("th",null,"Status"),h("th",null,"Whose move"),h("th",null,"What happens"))),
      h("tbody",null,[...STAGES,REJECTED].map(s=>h("tr",null,h("td",null,c(s.k)),h("td",null,s.owner==="Agent"?"Bot":s.owner),h("td",null,s.hint)))))),
    h("p",null,h("b",null,"Rule for bots: "),"never set ",c("approved"),", ",c("scheduled")," or ",c("rejected"),". The API refuses those from bots, and only your screens can set them. Bots create ",c("idea")," posts, pick up ",c("approved")," and ",c("needs_revision")," posts, move them through ",c("drafting"),", and hand them back as ",c("review"),". After you sign off (",c("scheduled"),"), the Publisher sets ",c("posted")," once it's live."),
    h("h2",{class:"h-section"},"Weekly rhythm"),
    h("ol",null,
      h("li",null,h("b",null,"Data Analyst"),": files last week's report, then 3–5 ",c("idea")," posts for next week from its recommendations."),
      h("li",null,h("b",null,"IG Scout"),": adds 3–5 ",c("idea")," posts for next week, each with a link to the post that inspired it."),
      h("li",null,h("b",null,"You"),": open Today and approve, revise or reject."),
      h("li",null,h("b",null,"Creator"),": drafts every ",c("approved")," and ",c("needs_revision")," post, sets a posting day and moves it to ",c("review"),"."),
      h("li",null,h("b",null,"You"),": sign off finished posts (",c("scheduled"),")."),
      h("li",null,h("b",null,"Publisher"),": posts it and sets ",c("posted"),".")),
    h("h2",{class:"h-section"},"Bot instructions"),
    p("Each block is complete: paste it into that bot's instructions in MausBot. They all read existing posts first, so ideas don't repeat."),
    h("div",{class:"stack"},bots.map(([name,id,when,text])=>h("details",{class:"card bot"},
      h("summary",null,h("span",{class:"h-card"},name+" bot"),h("span",{class:"muted cap"},"X-Agent: "+id+" · "+when)),
      h("div",{class:"stack bot-body"},
        h("div",{class:"row"},btn("btn-secondary btn-sm","Copy instructions",()=>navigator.clipboard?.writeText(text).then(()=>toast(name+" instructions copied"),()=>toast("Select the text and copy it")))),
        pre(text))))),
    h("h2",{class:"h-section"},"API reference"),
    p(["Base URL: ",c(base),". Send the key as ",c("X-Api-Key"),", the bot's name as ",c("X-Agent"),", and JSON bodies with ",c("Content-Type: application/json"),". Every response is JSON; errors look like ",c('{"error": "…"}'),"."]),
    h("div",{class:"card tbl-wrap"},h("table",{class:"doc-tbl"},h("thead",null,h("tr",null,h("th",null,"Call"),h("th",null,"What it does"))),h("tbody",null,
      [["GET /posts?status=&week=&source=&since=","List posts. status takes a comma list, e.g. approved,needs_revision. since is an ISO time."],
       ["GET /posts/:id","One post"],
       ["POST /posts","Create a post. Bots can only create status idea. Optional id (letters, numbers, - _ .)."],
       ["PATCH /posts/:id","Change fields. Add \"note\" to leave a note in feedback."],
       ["POST /posts/:id/status","{\"to\": \"review\", \"note\": \"…\"}. Adds to history, and to feedback when there's a note."],
       ["GET /reports","All reports, newest week first"],
       ["GET /reports/:week","One report, e.g. 2026-W48"],
       ["PUT /reports/:week","Create or replace that week's report"]].map(([a,b])=>h("tr",null,h("td",null,c(a)),h("td",null,b)))))),
    h("h2",{class:"h-section"},"Post fields"),
    h("div",{class:"card tbl-wrap"},h("table",{class:"doc-tbl"},h("thead",null,h("tr",null,h("th",null,"Field"),h("th",null,"Notes"))),h("tbody",null,
      [["title","Required"],["format",FORMATS.join(", ")],["pillar","One of: "+PILLARS.map(x=>x.label).join(", ")],["hook, summary","The opening line, and the idea in 1–2 sentences"],["reasoning","Why the bot suggests it"],["source","data-analyst, ig-scout, or the bot's name"],["sourceUrl","https link to the inspiring post (IG Scout)"],["week","ISO week it's planned for, e.g. "+nextWeek],["scheduledDate","YYYY-MM-DD posting day; shows on the calendar"],["caption, script","Drafts written while drafting"],["assets","[{label, url}] links to Canva designs, video files, etc."],["postedUrl","Link to the live post (Publisher)"],["reportId, reportRec","The report week and recommendation index an idea came from"],["feedback","Read only. [{at, by, kind, text}]: Chachi's revision and rejection notes"],["history","Read only. Every create and status change"]].map(([a,b])=>h("tr",null,h("td",null,c(a)),h("td",null,b)))))),
    h("h2",{class:"h-section"},"Quick test"),
    p("Run this in a terminal on the MausBot computer once the key is set. It should list the studio's posts."),
    pre(setup)
  );
}

function webhookPanel(){
  if(S.webhook===null){ S.webhook={loading:true}; api("GET","webhook").then(d=>{S.webhook=d.webhook;render()}).catch(e=>{S.webhook={error:e.message};render()}); }
  const w=S.webhook;
  const panel=h("div",{class:"card panel"},h("h2",{class:"h-card"},"Webhook"),
    h("p",null,"When you move a post, the studio can tell a bot right away instead of waiting for its next scheduled run. It sends the whole post, including your note, to the address below."));
  if(w.loading){ panel.append(h("p",{class:"muted"},"Loading…")); return panel; }
  if(w.error){ panel.append(h("p",{class:"muted"},w.error)); return panel; }
  const url=h("input",{id:"wh-url",type:"url",value:w.url||"",placeholder:"https://…",autocomplete:"off"});
  const boxes=Object.entries(w.available).map(([k,l])=>{ const cb=h("input",{type:"checkbox",value:k,class:"check"}); cb.checked=w.events.includes(k); return [cb,h("label",{class:"checkline"},cb,l)]; });
  const save=async(extra)=>{
    try{ const d=await api("PUT","webhook",{url:url.value.trim(),events:boxes.filter(([cb])=>cb.checked).map(([cb])=>cb.value),...extra}); S.webhook=d.webhook; render(); toast(extra?.newSecret?"New secret made. Update your receiver.":"Webhook saved"); return true; }
    catch(e){ toast(e.message); return false; }
  };
  const last=w.last;
  panel.append(
    h("label",{class:"field",for:"wh-url"},h("span",{class:"field-label"},"Send to"),h("span",{class:"input"},url)),
    h("div",{class:"field"},h("span",{class:"field-label"},"Send when"),boxes.map(b=>b[1])),
    h("div",{class:"row"},
      btn("btn-primary btn-sm","Save",()=>save()),
      h("button",{type:"button",class:"btn btn-secondary btn-sm",onclick:async()=>{ if(!(await save())) return; try{ const d=await api("POST","webhook/test"); toast(d.result.ok?"Test delivered ("+d.result.code+")":"Test failed: "+(d.result.error||d.result.code)); S.webhook=null; render(); }catch(e){ toast(e.message); } }},"Save & send a test")),
    last ? h("p",{class:"muted cap"},(last.ok?"Last delivery worked":"Last delivery failed")+" · "+last.event+" · "+ago(last.at)+(last.code?" · answered "+last.code:"")+(last.error?" · "+last.error:"")) : h("p",{class:"muted cap"},"Nothing sent yet."),
    h("details",{class:"plain"},h("summary",null,"For the receiver: what gets sent"),
      h("div",{class:"stack",style:"margin-top:10px"},
        h("p",null,["A POST with a JSON body. Check the ",h("code",null,"X-Studio-Signature")," header: it's ",h("code",null,"sha256=")," plus the HMAC-SHA256 of the raw body, keyed with this secret. Ignore anything that doesn't match."]),
        h("div",{class:"keybox"},w.secret),
        h("div",{class:"row"},btn("btn-secondary btn-sm","Copy secret",()=>navigator.clipboard?.writeText(w.secret).then(()=>toast("Secret copied"),()=>toast("Select the secret and copy it"))),
          btn("btn-ghost btn-sm","Make a new secret",()=>{ if(confirm("Make a new secret? The receiver must be updated or it will reject deliveries.")) save({newSecret:true}); })),
        h("pre",null,JSON.stringify({event:"post.needs_revision",at:"2026-11-29T18:05:00Z",delivery:"9f2c4e1a7b3d5e60",from:"review",to:"needs_revision",note:"Lead with a parent story. Keep it under 30 seconds.",by:"you",post:{id:"p-…",title:"…",status:"needs_revision",caption:"…",feedback:[{at:"…",by:"you",kind:"revision",text:"Lead with a parent story…"}],history:["…"]},api:apiRoot()},null,2)),
        h("p",null,["What the receiver should do with a ",h("code",null,"post.needs_revision")," event: run the Creator bot on that one post, with the note. The Creator bot's instructions already cover it: rework the post, then send it back to ",h("code",null,"idea")," or ",h("code",null,"review")," through the API."])))
  );
  return panel;
}

/* ---------- drawer ---------- */
function openPost(id, mode){ S.openId=id; S.draftNew=null; S.mode=mode||null; drawerFor=null; renderDrawer(); }
function openNew(pre){ S.openId=null; S.draftNew={week:isoWeek(addDays(new Date(),7)), format:"reel", ...pre}; drawerFor=null; renderDrawer(); }
function closeDrawer(){ S.openId=null; S.draftNew=null; S.mode=null; renderDrawer(); }
document.addEventListener("keydown",e=>{ if(e.key==="Escape" && (S.openId||S.draftNew)) closeDrawer(); });

let drawerFor=null;
function renderDrawer(){
  const layer=document.getElementById("layer");
  const key = S.draftNew ? "new" : S.openId ? S.openId+"|"+(S.mode||"") : null;
  if(!key){ layer.replaceChildren(); drawerFor=null; return; }
  // Don't wipe a form that's being typed in when fresh data arrives.
  if(drawerFor===key && layer.querySelector(".drawer")) return;
  drawerFor=key;
  const p = S.draftNew ? S.draftNew : byId(S.openId);
  if(!p){ layer.replaceChildren(); return; }
  const isNew=!!S.draftNew; const ro=!S.canWrite;
  const f=(id,label,el)=>h("label",{class:"field",for:id},h("span",{class:"field-label"},label),el);
  const inp=(id,val,type,ph)=>h("span",{class:"input"},h("input",{id,type:type||"text",value:val||"",disabled:ro,placeholder:ph}));
  const ta=(id,val,rows)=>h("textarea",{id,class:"textarea",rows:rows||3,disabled:ro},val||"");
  const sel=(id,val,opts)=>{ const s=h("select",{id,disabled:ro}); for(const [v,l] of opts){ const o=h("option",{value:v},l); if(v===(val||"")) o.selected=true; s.append(o);} return h("span",{class:"input"},s); };
  const body=h("div",{class:"dr-b"});
  if(!isNew){
    body.append(h("div",{class:"row"},statusPill(p.status),h("span",{class:"pill pill-hidden"},srcName(p.source)),h("span",{class:"cap muted",style:"margin-left:auto"},"Updated "+ago(p.updatedAt))));
    if(S.mode==="revise"||S.mode==="reject"){
      const revise=S.mode==="revise";
      body.append(h("div",{class:"note stack"},h("b",null,revise?"What should the bot change?":"Why reject it? (optional, helps the bots learn)"),
        h("textarea",{id:"d-note",class:"textarea",rows:3,placeholder:revise?"e.g. Make the hook about time, not money. Keep it under 30 seconds.":"e.g. Off-brand for us. We don't do trend dances."}),
        h("div",{class:"row"},h("button",{type:"button",class:"btn btn-sm "+(revise?"btn-primary":"btn-danger"),onclick:async()=>{ const n=document.getElementById("d-note").value.trim(); if(revise&&!n){toast("Add a note so the bot knows what to change.");return;} if(await moveStatus(p.id,revise?"needs_revision":"rejected",n)) closeDrawer(); }},revise?(p.status==="review"?"Request changes":"Send back for revision"):"Reject idea"),btn("btn-ghost btn-sm","Cancel",()=>{S.mode=null;drawerFor=null;renderDrawer()}))));
    }
    const fb=Array.isArray(p.feedback)?p.feedback:[];
    if(fb.length){ const fP=h("div",{class:"stack",style:"gap:6px"},h("span",{class:"field-label"},"Notes")); fb.slice(-6).forEach(x=>fP.append(h("div",{class:"fb"},h("b",null,(x.by==="you"?"You":srcShort(x.by))+" · "+(x.kind||"note")+" · "+ago(x.at)+": "),x.text||""))); body.append(fP); }
  }
  body.append(f("d-title","Title",inp("d-title",p.title)));
  body.append(h("div",{class:"two"},f("d-format","Format",sel("d-format",p.format,[["","—"],...FORMATS.map(x=>[x,x])])),f("d-pillar","Content pillar",sel("d-pillar",pillarOf(p.pillar)?.label||p.pillar||"",[["","—"],...PILLARS.map(x=>[x.label,x.label]),...(p.pillar&&!pillarOf(p.pillar)?[[p.pillar,p.pillar]]:[])]))));
  body.append(h("div",{class:"two"},f("d-week","Planned week",inp("d-week",p.week,"text","2026-W49")),f("d-date","Posting day",inp("d-date",p.scheduledDate,"date"))));
  body.append(f("d-hook","Hook",ta("d-hook",p.hook,2)));
  body.append(f("d-summary","The idea",ta("d-summary",p.summary,3)));
  if(!isNew) body.append(f("d-reason","Why (the bot's reasoning)",ta("d-reason",p.reasoning,2)));
  body.append(f("d-caption","Caption draft",ta("d-caption",p.caption,5)));
  body.append(f("d-script","Script / slide outline",ta("d-script",p.script,5)));
  if(!isNew){
    const links=[];
    const link=safeUrl(p.sourceUrl); if(link) links.push(h("a",{href:link,target:"_blank",rel:"noopener",class:"link-sm"},"Inspiration post",icon("external")));
    const live=safeUrl(p.postedUrl); if(live) links.push(h("a",{href:live,target:"_blank",rel:"noopener",class:"link-sm"},"Live post",icon("external")));
    if(links.length) body.append(h("div",{class:"row",style:"gap:18px"},links));
    const assets=(Array.isArray(p.assets)?p.assets:[]).filter(a=>safeUrl(a?.url));
    if(assets.length) body.append(h("div",{class:"stack",style:"gap:4px"},h("span",{class:"field-label"},"Assets"),assets.map(a=>h("a",{href:a.url,target:"_blank",rel:"noopener",class:"link-sm"},a.label||a.url,icon("external")))));
    body.append(f("d-status","Status",sel("d-status",p.status,[...STAGES,REJECTED].map(s=>[s.k,s.label]))));
    const hs=(Array.isArray(p.history)?p.history:[]).slice(-12).reverse();
    if(hs.length) body.append(h("div",{class:"hist"},h("span",{class:"field-label"},"History"),hs.map(e=>h("div",null,h("time",{datetime:e.at},ago(e.at)),h("span",null,(e.by==="you"?"You":srcShort(e.by))+" "+(e.action==="created"?"created it":e.action==="status"?"→ "+(STAGE[e.to]?.label||e.to):e.action==="edit"?"edited "+(Array.isArray(e.fields)?e.fields.join(", "):""):e.action||"updated")+(e.note?" · “"+e.note+"”":""))))));
  }
  const val=id=>{ const el=document.getElementById(id); return el?el.value.trim():undefined; };
  const collect=()=>{ const o={title:val("d-title"),format:val("d-format"),pillar:val("d-pillar"),week:val("d-week"),scheduledDate:val("d-date"),hook:val("d-hook"),summary:val("d-summary"),caption:val("d-caption"),script:val("d-script")}; if(!isNew) o.reasoning=val("d-reason"); return o; };
  async function save(quiet){
    const d=collect(); const ns=val("d-status");
    const patch={}; Object.keys(d).forEach(k=>{ if((d[k]||"")!==(p[k]||"")) patch[k]=d[k]; });
    if(ns && ns!==p.status) patch.status=ns;
    if(!Object.keys(patch).length){ if(!quiet) toast("No changes to save"); return true; }
    const ok=await patchPost(p.id,patch); if(ok&&!quiet) toast("Saved"); return !!ok;
  }
  const foot=h("div",{class:"dr-f"});
  if(!ro){
    if(isNew){
      foot.append(btn("btn-ghost","Cancel",closeDrawer),h("button",{type:"button",class:"btn btn-primary",onclick:async()=>{ const d=collect(); if(!d.title){toast("Give the idea a title.");return;} const id=await createPost({...d, source:"you", status:"approved"}); if(id){toast("Added and approved");closeDrawer();} }},"Add & approve"));
    } else {
      const st=p.status;
      foot.append(btn("btn-secondary","Save changes",async()=>{ if(await save()) closeDrawer(); }));
      if(st==="idea"||st==="needs_revision") foot.append(btn("btn-ghost","Reject",()=>{S.mode="reject";drawerFor=null;renderDrawer()}),btn("btn-secondary","Revise",()=>{S.mode="revise";drawerFor=null;renderDrawer()}),btn("btn-primary","Approve",async()=>{ if(await save(true) && await moveStatus(p.id,"approved")) closeDrawer(); }));
      if(st==="review") foot.append(btn("btn-secondary","Request changes",()=>{S.mode="revise";drawerFor=null;renderDrawer()}),btn("btn-primary","Sign off & schedule",async()=>{ if(await save(true) && await moveStatus(p.id,"scheduled")) closeDrawer(); }));
    }
  }
  layer.replaceChildren(
    h("div",{class:"scrim",onclick:closeDrawer}),
    h("aside",{class:"drawer",role:"dialog","aria-modal":"true","aria-label":isNew?"New idea":"Post details"},
      h("div",{class:"dr-h"},h("h2",{class:"h-card"},isNew?"Add your own idea":(p.title||"Untitled")),btn("btn-ghost icon-btn",icon("x"),closeDrawer,{"aria-label":"Close"})),
      body, foot));
  (S.mode ? document.getElementById("d-note") : document.getElementById("d-title"))?.focus();
}

/* ---------- connection line (bottom of the sidebar, above Log out) ---------- */
(()=>{ const bottom=document.querySelector(".side .nav-bottom"); const c=h("div",{id:"conn",class:"conn cap muted"},"Connecting to the studio…"); bottom ? bottom.before(c) : document.body.append(c); })();

/* ---------- boot ---------- */
window.addEventListener("hashchange",()=>{ render(); window.scrollTo(0,0); });
render();
load();
// Pick up bot changes: every 30 seconds while the tab is open, and when you come back to it.
setInterval(()=>{ if(document.visibilityState==="visible" && !document.querySelector(".drawer") && !DRAG.el) load(true); },30000);
document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible" && !document.querySelector(".drawer") && !DRAG.el) load(true); });
})();
