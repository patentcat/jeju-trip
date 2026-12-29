(() => {
'use strict';
const T = window.TRIP, R = window.ROUTES, PH = window.PHOTOS || {}, MX = T.matrix;
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const m2 = t => { const [h, m] = t.split(':'); return +h * 60 + +m; };
const hm = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(Math.round(m) % 60).padStart(2, '0');
const dur = m => m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ' ' + m % 60 + '분' : ''}`;
const HOME = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M2 7.5 8 2.5l6 5V14H2z"/></svg>';
const ARROW = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>';
const GRIP = '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 7h14M4 11h14M4 15h14"/></svg>';
const ALL = {}; T.days.forEach(d => d.stops.forEach(s => ALL[s.id] = { ...s, day: d.id }));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const isWide = () => matchMedia('(min-width:900px)').matches;

/* ---------- 저장 ---------- */
const KEY = 'jeju-1230';
let S = { delay: {}, alt: {}, done: {}, pack: {}, order: {}, stay: {}, start: {} };
try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const okList = (d, a) => Array.isArray(a) && a.length > 1 && a.every(id => ALL[id]) && ALL[a[0]].home && ALL[a[a.length - 1]].home && ALL[a[0]].day === d.id;
const live = a => Array.isArray(a) ? a.filter(id => ALL[id]) : a;   // 일정에서 빠진 장소는 저장된 순서에서도 뺀다
T.days.forEach(d => { if (S.order[d.id]) S.order[d.id] = live(S.order[d.id]); if (S.order[d.id] && !okList(d, S.order[d.id])) delete S.order[d.id]; });

/* 받은 순서 링크 ?o=날1~날2&y=머무는시간&z=출발 */
const Q = new URLSearchParams(location.search);
if (Q.get('o')) {
  const a = Q.get('o').split('~').map(x => live(x.split('.')));
  if (T.days.every((d, i) => okList(d, a[i]))) {
    S.order = {}; S.stay = {}; S.start = {}; S.v = +Q.get('v') || 0; T.days.forEach((d, i) => S.order[d.id] = a[i]);
    (Q.get('y') || '').split('.').forEach(x => { const [k, v] = x.split('-'); if (ALL[k] && +v >= 0) S.stay[k] = +v; });
    (Q.get('z') || '').split('.').forEach((v, i) => { if (+v > 0 && T.days[i]) S.start[T.days[i].id] = +v; });
    save();
  }
  history.replaceState(null, '', location.pathname + location.hash);
}

/* ---------- 시각 (항상 한국 시간) ---------- */
const testT = Q.get('t');   // 확인용 ?t=2026-12-30T10:20
function now() {
  if (testT) return { date: testT.slice(0, 10), min: m2(testT.slice(11, 16)) };
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}
const daysTo = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

/* ---------- 네이버 지도 연결 ---------- */
const ua = navigator.userAgent, isAnd = /Android/i.test(ua), isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), isPhone = isAnd || isIOS;
const APPN = 'patentcat.github.io', E = encodeURIComponent;
const webSearch = q => `https://map.naver.com/p/search/${E(q)}`;
function nmap(path, web) {
  if (isAnd) return `intent://${path}&appname=${APPN}#Intent;scheme=nmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.nhn.android.nmap;S.browser_fallback_url=${E(web)};end`;
  if (isIOS) return `nmap://${path}&appname=${APPN}`;
  return web;
}
const link = (path, web, label, cls) => `<a class="btn ${cls}" href="${esc(nmap(path, web))}" data-web="${esc(web)}"${isPhone ? '' : ' target="_blank" rel="noopener"'}>${label}</a>`;
const ext = (u, label, cls = '') => `<a class="btn ${cls}" href="${esc(u)}" target="_blank" rel="noopener">${label}</a>`;
const lnSearch = (q, label = '네이버 지도', cls = 'nv2') => link(`search?query=${E(q)}`, webSearch(q), label, cls);
const lnRoute = (s, label = '네이버 길찾기', cls = 'nv') => isPhone ? link(`route/car?dlat=${s.p[1]}&dlng=${s.p[0]}&dname=${E(s.q)}`, webSearch(s.q), label, cls) : '';
const lnPark = c => isPhone ? link(`route/car?dlat=${c.p[1]}&dlng=${c.p[0]}&dname=${E(c.n)}`, webSearch(c.q), '길찾기', 'nv') : lnSearch(c.q, '지도');
const away = (a, b) => `직선 ${Math.round(Math.hypot((a[0] - b[0]) * 92900, (a[1] - b[1]) * 110900) / 10) * 10}m`;
function lnMulti(list) {               // 네이버 앱은 경유지 5곳까지 받는다
  const via = list.slice(0, 6), d = via.pop();
  const v = via.map((s, i) => `&v${i + 1}lat=${s.p[1]}&v${i + 1}lng=${s.p[0]}&v${i + 1}name=${E(s.q)}`).join('');
  return link(`route/car?dlat=${d.p[1]}&dlng=${d.p[0]}&dname=${E(d.q)}${v}`, webSearch(d.q), `다음 ${via.length + 1}곳 한 번에 네이버 길찾기`, 'nv');
}
document.addEventListener('click', e => {   // 아이폰에 네이버 지도가 없으면 웹으로
  const a = e.target.closest('a[data-web]');
  if (!a || !isIOS) return;
  const t0 = Date.now();
  setTimeout(() => { if (!document.hidden && Date.now() - t0 < 2600) location.href = a.dataset.web; }, 1800);
});

/* ---------- 일정 계산 ---------- */
const LOC = s => s.loc || s.id;
function legOf(a, b) {
  if (a === b) return { m: 0, km: 0 };
  const k = a + '-' + b, f = T.legs[k]; if (f) return { m: f[0], km: f[1], k, jam: f[2] };
  const i = MX.k.indexOf(a), j = MX.k.indexOf(b); return { m: MX.t[i][j], km: MX.d[i][j], k, est: 1 };
}
const baseIds = d => { const alt = !!S.alt[d.id], key = d.alt.key; return d.stops.filter(s => alt ? s.hide !== key : s.show !== key).map(s => s.id); };
const predAt = (k, t) => { const p = T.pred[k]; return p ? p[1][Math.max(0, Math.min(p[1].length - 1, Math.round((t - m2(p[0])) / 30)))] : null; };   // 그 시각에 출발하면 걸리는 분
if (S.v !== 12) {   // 12/30 새벽에 해리 포터를 12/31로 옮겼다. 전에 저장한 순서에도 반영한다
  const [a, b] = T.days.map(d => S.order[d.id]);
  if (a) S.order.d1 = a.filter(x => x !== 'hp');
  if (b && !b.includes('hp')) S.order.d2 = [...b.slice(0, -1), 'hp', b[b.length - 1]];
  T.days.forEach(d => { const o = S.order[d.id]; if (o && o.join() === baseIds(d).join() && !S.start[d.id] && !o.some(i => S.stay[i] != null)) delete S.order[d.id]; });
  S.v = 12; save();
}
const idsOf = d => S.order[d.id] || baseIds(d);
function keepers(L) {   // 원래 시각 순서를 지키는 곳만 계획 시각을 유지한다
  const n = L.length, b = Array(n).fill(1), pv = Array(n).fill(-1); let e = 0;
  for (let i = 0; i < n; i++) { for (let j = 0; j < i; j++) if (L[j].a <= L[i].a && b[j] + 1 > b[i]) { b[i] = b[j] + 1; pv[i] = j; } if (b[i] >= b[e]) e = i; }
  const s = new Set(); while (e >= 0) { s.add(e); e = pv[e]; } return s;
}
function build(d) {
  const custom = !!S.order[d.id]; let n = 0;
  const L = idsOf(d).map(id => {
    const o = { ...ALL[id] };
    if (S.alt[o.day] && o.altPlan) [o.plan, o.end] = o.altPlan;
    o.no = o.home ? 0 : ++n; o.a = m2(o.plan); o.b = m2(o.end); o.stay = S.stay[id] ?? o.b - o.a; o.own = S.stay[id] != null; o.custom = custom;
    return o;
  });
  if (custom && S.start[d.id]) L[0].a = S.start[d.id];
  L.forEach((s, i) => { if (!i) return; const g = legOf(LOC(L[i - 1]), LOC(s)); s.drive = g.m; s.km = g.km; s.leg = g.k; s.est2 = g.est; s.jam = g.jam; });
  const D = S.delay[d.id] || { m: 0, from: '' }, K = custom ? keepers(L) : null;
  let from = L.findIndex(s => s.id === D.from); if (from < 0) from = 0;
  L.forEach((s, i) => {
    if (i && s.leg) s.drive = predAt(s.leg, L[i - 1].dep) || s.drive;
    const arrive = i ? L[i - 1].dep + s.drive : s.a, last = i === L.length - 1;
    const plan = !custom || (K.has(i) && !(last && s.home)) ? s.a : 0;
    s.st = Math.max(i === from ? Math.max(plan, custom ? arrive : 0) + D.m : plan, arrive, custom && s.open ? m2(s.open) : 0);
    s.wait = i ? s.st - arrive : 0;
    s.dep = s.sunset && !s.own ? (!custom || K.has(i) ? Math.max(s.b, s.st) : s.st + 60) : s.st + s.stay;
    s.late = s.soft || custom ? 0 : s.st - s.a;
    s.left = s.close ? m2(s.close) - s.st : null;
  });
  return L;
}
const nextIdx = (L, d) => {
  const t = now(); if (t.date !== d.date) return t.date < d.date ? 0 : L.length;
  const i = L.findIndex((s, k) => !S.done[s.id] && (k === 0 ? s.st >= t.min : s.dep > t.min)); return i < 0 ? L.length - 1 : i;
};

/* ---------- 날씨 ---------- */
let W = null;
const SPOT = { sea: [33.3943, 126.2397], g1100: [33.3577, 126.4628], andeok: [33.2903, 126.3682] };
const TOP = { d1: 'g1100', d2: 'andeok' };
const nearest = p => Math.abs(p[1] - 33.375) < .045 && p[0] > 126.44 ? 'g1100' : p[1] < 33.32 ? 'andeok' : 'sea';
async function loadWx() {
  try {
    const k = Object.keys(SPOT), u = 'https://api.open-meteo.com/v1/forecast?latitude=' + k.map(x => SPOT[x][0]) + '&longitude=' + k.map(x => SPOT[x][1]) +
      '&hourly=temperature_2m,precipitation_probability,weather_code,wind_gusts_10m&wind_speed_unit=ms&timezone=Asia%2FSeoul&start_date=2026-12-30&end_date=2026-12-31';
    const j = await (await fetch(u)).json(); if (!Array.isArray(j)) throw 0;
    W = { at: now(), d: {} };
    k.forEach((x, i) => { const h = j[i].hourly; W.d[x] = {}; h.time.forEach((t, n) => W.d[x][t] = { c: h.temperature_2m[n], r: h.precipitation_probability[n], w: h.weather_code[n], g: h.wind_gusts_10m[n] }); });
    try { localStorage.setItem(KEY + '-wx', JSON.stringify(W)); } catch (e) {}
  } catch (e) { try { W = JSON.parse(localStorage.getItem(KEY + '-wx')); } catch (e2) {} }
  if (W && cur !== 'prep' && !editing) render(false);
}
const wxAt = (spot, date, h) => W && W.d[spot] && W.d[spot][`${date}T${String(h).padStart(2, '0')}:00`];
const skyWord = w => w <= 1 ? '맑음' : w === 2 ? '구름' : w === 3 ? '흐림' : w <= 48 ? '안개' : w <= 57 ? '이슬비' : w <= 67 ? '비' : w <= 77 ? '눈' : w <= 82 ? '소나기' : w <= 86 ? '눈' : '뇌우';
function skyChips(d) {   // 받은 예보로 요약을 만든다. 못 받았으면 적어 둔 글을 쓴다
  const hs = Array.from({ length: 15 }, (x, i) => i + 8), A = hs.map(h => [wxAt('sea', d.date, h), wxAt(TOP[d.id], d.date, h)]); if (!A[0][0] || !A[0][1]) return d.sky;
  const t = A.map(a => Math.round(a[0].c)), r = A.map(a => Math.max(a[0].r, a[1].r)), g = A.map(a => Math.round(Math.max(a[0].g, d.id === 'd1' ? 0 : a[1].g)));
  const wet = hs.filter((h, i) => r[i] >= 50), gust = hs.filter((h, i) => g[i] >= 14), top = Math.max(...r);
  return [`해안 ${Math.min(...t)}~${Math.max(...t)}℃`, wet.length ? `비 ${wet[0]}시${wet.length > 1 ? '~' + wet[wet.length - 1] + '시' : ''} · 최대 ${top}%` : `비 올 확률 낮음 · 최대 ${top}%`, gust.length ? `${gust[0]}시부터 강풍 · 최대 ${Math.max(...g)}m/s` : `바람 약함 · 최대 ${Math.max(...g)}m/s`];
}
function wxTable(d) {
  if (!W) return '';
  const hs = [8, 10, 12, 14, 16, 18, 20, 22], t = now(), past = h => t.date === d.date && h + 1 < t.min / 60 ? ' past' : '';
  const row = (name, f) => `<tr><th scope="row">${name}</th>${hs.map(f).join('')}</tr>`;
  const sea = h => wxAt('sea', d.date, h), top = h => wxAt(TOP[d.id], d.date, h);
  if (!sea(8)) return '';
  const deg = f => h => `<td class="t${f(h).c < 0 ? ' cold' : ''}${past(h)}">${Math.round(f(h).c)}°</td>`;
  return `<div class="wx"><table><thead><tr><th scope="col">시</th>${hs.map(h => `<th scope="col" class="${past(h)}">${h}</th>`).join('')}</tr></thead><tbody>` +
    row('하늘', h => `<td class="${past(h)}">${skyWord(sea(h).w)}</td>`) +
    row(d.id === 'd1' ? '해안' : '협재', deg(sea)) + row(d.id === 'd1' ? '1100고지' : '안덕', deg(top)) +
    row('비 %', h => { const r = Math.max(sea(h).r, top(h).r); return `<td class="${r >= 50 ? 'rain' : ''}${past(h)}">${r}</td>`; }) +
    row('돌풍 m/s', h => { const g = Math.round(Math.max(sea(h).g, d.id === 'd1' ? 0 : top(h).g)); return `<td class="${g >= 14 ? 'gust' : ''}${past(h)}">${g}</td>`; }) +
    `</tbody></table><p>Open-Meteo 예보 · ${W.at.date.slice(5).replace('-', '/')} ${hm(W.at.min)}에 받음. 열 때마다 새로 받습니다.</p></div>`;
}

/* ---------- 화면 ---------- */
let cur = 'd1', active = null, open = null, L = [], editing = false, rowOpen = null;
const app = $('#app'), content = $('#content');
const day = () => T.days.find(d => d.id === cur), other = () => T.days.find(d => d.id !== cur);
const nm = s => s.n.replace(' 픽업', '');

$('#tabs').innerHTML = T.days.map(d => `<button role="tab" data-tab="${d.id}">${d.tab}<small>${d.dow}</small></button>`).join('') + '<button role="tab" data-tab="prep">준비·확인</button>';
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });
const toTop = () => { const h = $('.top').offsetHeight; if (scrollY > h) scrollTo(0, isWide() ? 0 : h); };

function go(id) {
  cur = id; active = open = null; if (id === 'prep') setEdit(false); app.dataset.day = id;
  $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === id));
  history.replaceState(null, '', location.pathname + location.search + '#' + id);
  toTop(); render(true);
}
function setEdit(on) { if (on === editing) return; editing = on; rowOpen = null; app.classList.toggle('editing', on); setTimeout(() => { if (eng) { eng.resize(); if (cur !== 'prep') fitAll(); } }, 290); }
function render(fit) {
  if (cur === 'prep') { content.innerHTML = prepHTML(); return; }
  L = build(day());
  $('#topline').textContent = `차 ${dur(L.reduce((a, s) => a + (s.drive || 0), 0))} · ${Math.round(L.reduce((a, s) => a + (s.km || 0), 0))}km`;
  content.innerHTML = editing ? editHTML(day()) : dayHTML(day());
  drawMap(fit);
}

function warnHTML(D) {
  const bad = L.filter(x => x.left !== null && x.left < 0), near = L.filter(x => x.left !== null && x.left >= 0 && x.left < 20);
  return bad.length ? `<span class="tag bad">${bad.map(nm).join(', ')} 마감을 넘깁니다</span>` : near.length ? `<span class="tag warn">${near.map(nm).join(', ')} 마감까지 20분이 안 남습니다</span>` : D ? '<span class="tag ok">마감에 걸리는 곳은 없습니다</span>' : '';
}
function nowHTML(d) {
  const t = now(), i = nextIdx(L, d), s = L[i], D = S.delay[d.id] || { m: 0 }, last = i === L.length - 1;
  let k, v, sub, btn = '';
  if (t.date < d.date) {
    const n = daysTo(t.date, d.date), left = n * 1440 + L[0].st - t.min;
    k = n === 1 ? '내일 출발' : `${d.tab} 출발`; v = `${hm(L[0].st)} 귀덕 숙소`; sub = left < 1440 ? `${dur(left)} 남음` : `${n}일 전`;
  } else if (!s) { k = '일정'; v = '지난 날짜입니다'; sub = d.tab; }
  else {
    const g = s.st - t.min, here = g <= 0 && !last;
    k = here ? '지금' : '다음'; v = s.n;
    sub = here ? `${hm(s.dep)}까지` : g > 0 ? `${hm(s.st)} · ${dur(g)} 뒤${s.drive ? ` · 차 ${s.drive}분` : ''}` : `차 ${s.drive}분`;
    const to = here ? L[i + 1] : s; if (to && !(i === 0 && !here)) btn = lnRoute(to, here ? '다음 길찾기' : '길찾기');
  }
  const msg = warnHTML(D.m);
  return `<section class="now" aria-label="지금 일정"><div class="now-main"><span class="k">${k}</span><span class="v">${esc(v)}</span><span class="s">${sub}</span>${btn}</div>
  <div class="delay"><b>밀린 시간</b><div class="step"><button type="button" data-delay="-10" aria-label="10분 줄이기">−10</button><output>${D.m ? dur(D.m) : '없음'}</output><button type="button" data-delay="10" aria-label="10분 늘리기">+10</button></div>${msg ? `<div class="wide">${msg}</div>` : ''}</div></section>`;
}
const credit = p => `<a href="${esc(p.src)}" target="_blank" rel="noopener">${esc(p.by)} · ${p.lic}</a>`;
function stripHTML() {
  const a = L.filter(s => PH[s.id]); if (a.length < 2) return '';
  return `<div class="strip" aria-label="장소 사진">${a.map(s => `<button type="button" data-pick="${s.id}"><img src="img/${s.id}-s.jpg" alt="${esc(PH[s.id].alt)}" loading="lazy" width="300" height="200"><span><b>${s.no}</b>${esc(s.short || nm(s))}</span></button>`).join('')}</div>`;
}
function stopHTML(s, d) {
  const h = Math.floor(s.st / 60), x = wxAt(nearest(s.p), d.date, h), isOpen = open === s.id, last = s.home && s !== L[0], ph = PH[s.id];
  const chips = [];
  if (s.late >= 5) chips.push(`<span class="tag warn">차 시간으로 계산하면 ${hm(s.st)}</span>`);
  if (s.left !== null && s.left < 0) chips.push(`<span class="tag bad">${s.close} 마감 넘김</span>`);
  else if (s.left !== null && s.left < 100 && s.id !== 'suk') chips.push(`<span class="tag${s.left < 20 ? ' warn' : ''}">${s.close} 마감</span>`);
  if (s.book) chips.push(`<span class="tag warn">${s.id === 'hp' ? '예매 필요' : '예약 필요'}</span>`);
  if (s.pk) chips.push(`<span class="tag pk">근처 주차장 ${s.pk.length}곳</span>`);
  if (s.show) chips.push('<span class="tag ok">대안</span>');
  if (x && !s.home) chips.push(`<span class="tag">${Math.round(x.c)}° ${skyWord(x.w)} · 비 ${x.r}%</span>`);
  const small = s.custom ? (last ? '도착' : s.dep - s.st > 5 ? '~' + hm(s.dep) : '') : s.est && !s.soft ? '계산값' : s.stay > 5 ? '~' + s.end : last ? '도착' : '';
  const facts = [['코스', s.course], ['영업', s.hours], ['가격', s.price], ['주차', s.park], ['주소', s.addr]].filter(f => f[1]);
  const body = !isOpen ? '' : `<div class="bd">${ph ? `<figure><img src="img/${s.id}.jpg" alt="${esc(ph.alt)}" width="900" height="600"><figcaption>${esc(ph.alt)} · 사진 ${credit(ph)}</figcaption></figure>` : ''}<p>${esc(s.d)}</p>${s.tip ? `<p class="tip">${esc(s.tip)}</p>` : ''}${s.book ? `<div class="bk"><b>${s.id === 'hp' ? '예매' : '예약'}</b>${esc(s.book)}</div>` : ''}
    ${s.link ? `<div class="btns">${s.link.map((l, i) => ext(l[1], l[0], i ? '' : 'key')).join('')}</div>` : ''}
    ${s.more ? `<ul class="cands">${s.more.map(c => `<li><span><b>${c.n}</b>${c.s}</span>${lnSearch(c.q, '지도')}</li>`).join('')}</ul>` : ''}
    ${s.pk ? `<div class="pks"><div class="pkh"><b>${s.park ? '매장 앞이 차면' : '주차할 곳'}</b><button type="button" class="btn" data-park="${s.id}">지도에서 보기</button></div><ul class="cands">${s.pk.map(c => `<li><span><b>${c.n}</b>${away(s.p, c.p)} · ${c.s}</span>${lnPark(c)}</li>`).join('')}</ul></div>` : ''}
    ${facts.length ? `<dl class="facts">${facts.map(f => `<div><dt>${f[0]}</dt><dd>${esc(f[1])}</dd></div>`).join('')}</dl>` : ''}
    <div class="btns">${lnRoute(s)}${s.home ? '' : lnSearch(s.q, s.food ? '네이버 지도' : '네이버 지도 사진·후기')}${s.food ? lnSearch(s.food, '근처 식당 찾기') : ''}${s.tel ? `<a class="btn" href="tel:${s.tel}">${s.telName || '전화'} ${s.tel}</a>` : ''}<button type="button" class="btn${S.done[s.id] ? ' on' : ''}" data-done="${s.id}" aria-pressed="${!!S.done[s.id]}">${S.done[s.id] ? '완료함' : '완료'}</button></div></div>`;
  return `<li class="stop${s.home ? ' isHome' : ''}${S.done[s.id] ? ' done' : ''}${active === s.id ? ' on' : ''}${isOpen ? ' open' : ''}" id="s-${s.id}" data-id="${s.id}"><button type="button" class="no" data-map="${s.id}" aria-label="${esc(s.n)} 지도에서 보기" aria-pressed="${active === s.id}"><i>${s.no || HOME}</i></button><button type="button" class="hd" aria-expanded="${isOpen}"><span class="tm">${s.custom ? hm(s.st) : s.plan}${small ? `<small>${small}</small>` : ''}</span><span class="nm">${esc(s.n)}${s.sub ? `<em>${s.sub}</em>` : ''}</span><span class="ar">${ARROW}</span><span class="ds">${chips.join('')}</span></button>${body}</li>`;
}
function legHTML(k) {
  const s = L[k], g = Math.round(s.wait);
  const slack = g >= 25 && !(s.home && !s.custom) && !(s.soft && !s.custom) ? `<span class="tag ok">여유 ${dur(g)}</span>` : '';
  if (!s.drive) return `<li class="leg"><span>근처에서 이동</span>${slack}</li>`;
  return `<li class="leg"><span>차 <b>${s.est2 ? '약 ' : ''}${s.drive}분</b> · ${s.km}km</span>${s.jam ? `<span class="tag warn">${s.jam}</span>` : ''}${slack}<span class="go">${isPhone ? lnRoute(s, '네이버 길찾기', 'nv2') : lnSearch(s.q)}</span></li>`;
}
function dayHTML(d) {
  const alt = !!S.alt[d.id], custom = !!S.order[d.id], i = nextIdx(L, d);
  const rest = L.slice(Math.min(i, L.length - 1)).filter(s => s !== L[0]);
  return nowHTML(d) + `<div class="dayhead"><h2>${custom ? '순서를 바꾼 일정' : d.title}</h2><ul class="sky">${skyChips(d).map(x => `<li>${x}</li>`).join('')}</ul></div>${stripHTML()}${wxTable(d)}
  <div class="alerts">${d.alerts.map(a => `<details class="${a.lv}"><summary>${a.t}</summary><p>${a.d}</p></details>`).join('')}</div>
  <div class="tools"><button type="button" class="btn key" data-edit>순서 바꾸기</button>${custom ? '<button type="button" class="btn" data-reset>원래 순서로</button>' : ''}</div>
  ${custom ? '' : `<button type="button" class="alt" role="switch" aria-checked="${alt}" data-alt>${alt ? d.alt.on : d.alt.label}<i></i></button>${alt ? `<p class="altnote">${d.alt.note}</p>` : ''}`}
  <ol class="tl">${L.map((s, k) => (k ? legHTML(k) : '') + stopHTML(s, d)).join('')}</ol>
  ${isPhone && rest.length > 1 ? `<div class="rest">${lnMulti(rest)}</div>` : ''}
  <div class="foot"><p>번호를 누르면 지도에서 보이고, 한 번 더 누르면 전체 지도로 돌아갑니다.</p><p>차 시간은 그 시각에 출발할 때의 예상값입니다(카카오맵, 12/29 오후 5시 기준). 지금 걸리는 시간은 네이버 길찾기로 확인하세요.</p>${custom ? '<p>‘약’이 붙은 시간은 순서를 바꿔 새로 생긴 구간의 어림값입니다.</p>' : ''}<p>숙소는 귀덕1리 교차로로 대신 표시했습니다.</p></div>`;
}

/* ---------- 순서 바꾸기 ---------- */
function editHTML(d) {
  const used = new Set(T.days.flatMap(idsOf)), bench = T.days.flatMap(x => x.stops).filter(s => !s.home && !used.has(s.id)), custom = !!S.order[d.id];
  const row = (s, i) => {
    const fix = !!s.home, op = rowOpen === s.id, bad = s.left !== null && s.left < 0;
    const sub = i ? [s.drive ? `차 ${s.est2 ? '약 ' : ''}${s.drive}분` : '근처', s.home ? '' : `머무름 ${dur(Math.round(s.dep - s.st))}`, s.wait >= 25 ? `여유 ${dur(Math.round(s.wait))}` : ''].filter(Boolean).join(' · ') : '눌러서 출발 시각을 바꿉니다';
    const ctl = !op ? '' : i === 0 ? `<div class="ctl"><b>출발 시각</b><div class="step"><button type="button" data-start="-10">−10</button><output>${hm(s.a)}</output><button type="button" data-start="10">+10</button></div></div>` :
      fix ? '' : `<div class="ctl"><b>머무는 시간</b><div class="step"><button type="button" data-stay="-10" aria-label="10분 줄이기">−10</button><output>${dur(Math.round(s.dep - s.st))}</output><button type="button" data-stay="10" aria-label="10분 늘리기">+10</button></div><div class="mv"><button type="button" class="btn" data-move>${other().tab}로 옮기기</button><button type="button" class="btn" data-drop>빼기</button></div></div>`;
    return `<li class="er${fix ? ' fix' : ''}${op ? ' op' : ''}" data-id="${s.id}"><button type="button" class="em"${fix && i ? ' disabled' : ''} aria-expanded="${op}"><span class="no">${s.no || HOME}</span><span class="tm">${hm(s.st)}</span><span class="nm">${esc(fix ? (i ? '숙소 도착' : '숙소 출발') : nm(s))}<small>${sub}</small>${bad ? `<small class="bad">${s.close} 마감을 넘깁니다</small>` : ''}</span></button>${fix ? '' : `<button type="button" class="grip" aria-label="${esc(nm(s))} 옮기기. 끌거나 위아래 화살표 키를 누릅니다">${GRIP}</button>`}${ctl}</li>`;
  };
  return `<section class="edit"><div class="edhead"><h2>${d.tab} 순서 바꾸기</h2><button type="button" class="btn key" data-editdone>완료</button></div>
  <p class="edhint">오른쪽 줄무늬를 손가락으로 끌어 옮깁니다. 이름을 누르면 머무는 시간, 날짜 옮기기, 빼기가 나옵니다.</p>
  ${custom ? `<p class="edwarn">${warnHTML(1)}</p>` : ''}
  <ol class="el">${L.map(row).join('')}</ol>
  ${bench.length ? `<h3 class="bh">빼 둔 장소</h3><ul class="bench">${bench.map(s => `<li><span>${esc(nm(s))}</span><button type="button" class="btn" data-add="${s.id}">넣기</button></li>`).join('')}</ul>` : ''}
  <div class="edfoot"><button type="button" class="btn" data-reset${Object.keys(S.order).length ? '' : ' disabled'}>원래 순서로</button><button type="button" class="btn" data-share>바꾼 일정 링크 보내기</button></div>
  <p class="foot">바꾼 순서는 이 휴대폰에 저장됩니다. 같이 볼 사람에게는 링크를 보내세요.</p></section>`;
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
function setIds(d, ids) { if (same(ids, baseIds(d)) && !ids.some(i => S.stay[i] != null) && !S.start[d.id]) delete S.order[d.id]; else S.order[d.id] = ids; }
function commit(ids, focus) { setIds(day(), ids); save(); render(true); if (focus) { const g = $(`.er[data-id="${focus}"] .grip`); g && g.focus({ preventScroll: true }); } }
const addTo = (ids, id) => [...ids.slice(0, -1), id, ids[ids.length - 1]];

let mute = 0;
content.addEventListener('pointerdown', e => {
  const g = e.target.closest('.grip'); if (!g || e.button > 0) return;
  e.preventDefault();
  const li = g.closest('.er'), rows = $$('.er:not(.fix)'), from = rows.indexOf(li), sy0 = scrollY, y0 = e.clientY;
  const rc = rows.map(r => { const b = r.getBoundingClientRect(); return { top: b.top + scrollY, h: b.height, mid: b.top + b.height / 2 + scrollY }; });
  const H = rc[from].h + 6, lo = rc[0].top - rc[from].top - 14, hi = rc[rc.length - 1].top + rc[rc.length - 1].h - rc[from].top - rc[from].h + 14;
  let y = y0, to = from, raf = 0;
  try { g.setPointerCapture(e.pointerId); } catch (x) {}
  li.classList.add('drag'); app.classList.add('dragging'); if (navigator.vibrate) navigator.vibrate(12);
  const place = () => {
    const dy = Math.max(lo, Math.min(hi, y - y0 + scrollY - sy0)), c = rc[from].mid + dy; to = from;
    rows.forEach((r, j) => { if (j < from && c < rc[j].mid + 6) to = Math.min(to, j); if (j > from && c > rc[j].mid - 6) to = Math.max(to, j); });
    rows.forEach((r, j) => { if (j !== from) r.style.transform = j >= to && j < from ? `translateY(${H}px)` : j <= to && j > from ? `translateY(${-H}px)` : ''; });
    li.style.transform = `translateY(${dy}px)`;
  };
  const loop = () => {
    const top = (isWide() ? $('#tabs') : $('#mapbox')).getBoundingClientRect().bottom + 56, bot = innerHeight - 64;
    const v = y < top ? -Math.min(12, (top - y) / 5) : y > bot ? Math.min(12, (y - bot) / 4) : 0;
    if (v) { scrollBy(0, v); place(); } raf = requestAnimationFrame(loop);
  };
  const mv = ev => { y = ev.clientY; place(); };
  const end = ev => {
    cancelAnimationFrame(raf); g.removeEventListener('pointermove', mv); g.removeEventListener('pointerup', end); g.removeEventListener('pointercancel', end);
    app.classList.remove('dragging'); mute = Date.now() + 600;
    if (to === from || ev.type === 'pointercancel') { li.classList.remove('drag'); rows.forEach(r => r.style.transform = ''); return; }
    const ids = rows.map(r => r.dataset.id), [m] = ids.splice(from, 1); ids.splice(to, 0, m);
    commit([L[0].id, ...ids, L[L.length - 1].id]); if (navigator.vibrate) navigator.vibrate(8);
  };
  g.addEventListener('pointermove', mv); g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
  raf = requestAnimationFrame(loop);
});
content.addEventListener('keydown', e => {
  const g = e.target.closest('.grip'); if (!g || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault();
  const id = g.closest('.er').dataset.id, ids = L.map(s => s.id), i = ids.indexOf(id), j = i + (e.key === 'ArrowUp' ? -1 : 1);
  if (j < 1 || j > ids.length - 2) return; [ids[i], ids[j]] = [ids[j], ids[i]]; commit(ids, id);
});
async function share(btn) {
  const u = new URL(location.href.split(/[?#]/)[0]);
  if (Object.keys(S.order).length) {
    u.search = 'v=12&o=' + T.days.map(d => idsOf(d).join('.')).join('~') + (Object.keys(S.stay).length ? '&y=' + Object.entries(S.stay).map(x => x.join('-')).join('.') : '') + (Object.keys(S.start).length ? '&z=' + T.days.map(d => S.start[d.id] || 0).join('.') : '');
  }
  u.hash = cur;
  try { if (navigator.share && isPhone) { await navigator.share({ title: document.title, url: u.href }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(u.href); btn.textContent = '링크를 복사했습니다'; } catch (e) { prompt('이 주소를 복사하세요', u.href); }
}

function prepHTML() {
  $('#topline').textContent = '예약, 준비물, 통제 확인';
  const tel = t => `<a class="btn" href="tel:${t}" aria-label="전화 ${t}">전화</a>`;
  return `<section class="sec"><h2>예약</h2><p>12/30 픽업 두 곳은 전날인 12/29에 정리해야 합니다.</p><ul class="rows">${T.book.map(b => `<li><h3>${b.n}<span class="tag warn">${b.when}</span></h3><p>${b.d}${b.tel ? ` <b>${b.tel}</b>` : ''}</p><div class="btns">${b.tel ? tel(b.tel) : ''}${b.nq ? lnSearch(b.nq) : ''}${(b.links || []).map(l => ext(l[1], l[0], /예매/.test(l[0]) ? 'key' : '')).join('')}</div></li>`).join('')}</ul></section>
  <section class="sec"><h2>출발 전 확인</h2><p>12/30 아침 7시쯤, 숙소에서 나가기 전에 봅니다.</p><ul class="rows">${T.check.map(c => `<li><h3>${c.n}<span class="tag">${c.by}</span></h3><p>${c.s}</p><div class="btns">${ext(c.u, '열기')}</div></li>`).join('')}</ul></section>
  <section class="sec"><h2>준비물</h2><p>체크한 내용은 이 휴대폰에만 저장됩니다.</p><div class="packs">${T.pack.map((g, a) => `<div><h3>${g.t}</h3>${g.i.map((x, b) => `<label><input type="checkbox" data-pack="${a}-${b}"${S.pack[a + '-' + b] ? ' checked' : ''}><span>${x}</span></label>`).join('')}</div>`).join('')}</div></section>
  <section class="sec"><h2>전화번호</h2><div class="tels">${T.tel.map(x => `<a href="tel:${x[0]}"><b>${x[0]}</b><span>${x[1]}</span></a>`).join('')}</div></section>
  <div class="foot"><p>영업시간·가격은 ${T.checked}에 카카오맵 장소 정보와 각 시설 누리집에서 확인했습니다.</p><p>지도: 네이버 지도. 지도에 그린 길: OSRM, OpenStreetMap contributors. 네이버 지도가 안 뜰 때 쓰는 지도: OpenFreeMap, AWS Terrain Tiles.</p>${Object.keys(PH).length ? `<p>사진: ${Object.entries(PH).map(([k, p]) => `${esc(p.alt)} ${credit(p)}`).join(', ')}. 크기를 줄여 썼습니다.</p>` : ''}</div>`;
}

content.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = day(), D = b.dataset, er = b.closest('.er'), id = er && er.dataset.id, ids = L.map(s => s.id);
  if (D.delay) {
    const o = S.delay[d.id] || { m: 0 }, m = Math.max(0, Math.min(180, o.m + +D.delay)), i = Math.min(nextIdx(L, d), L.length - 1);
    S.delay[d.id] = { m, from: o.m ? o.from : L[i].id }; if (!m) delete S.delay[d.id];
    save(); render(false); $(`[data-delay="${D.delay}"]`).focus({ preventScroll: true });
  } else if ('alt' in D) { S.alt[d.id] = !S.alt[d.id]; active = open = null; save(); render(true); $('[data-alt]').focus({ preventScroll: true }); }
  else if ('edit' in D) { setEdit(true); active = open = null; render(true); toTop(); }
  else if ('editdone' in D) { setEdit(false); render(true); toTop(); }
  else if ('reset' in D) { S.order = {}; S.stay = {}; S.start = {}; rowOpen = null; save(); render(true); }
  else if ('share' in D) share(b);
  else if (D.add) commit(addTo(ids, D.add));
  else if ('drop' in D) { rowOpen = null; commit(ids.filter(x => x !== id)); }
  else if ('move' in D) { const o = other(), a = idsOf(o).slice(); rowOpen = null; S.order[o.id] = addTo(a.filter(x => x !== id), id); commit(ids.filter(x => x !== id)); }
  else if (D.stay) { const s = L.find(x => x.id === id); S.stay[id] = Math.max(0, Math.round(s.dep - s.st) + +D.stay); S.order[d.id] = ids; save(); render(false); $(`.er.op [data-stay="${D.stay}"]`).focus({ preventScroll: true }); }
  else if (D.start) { S.start[d.id] = Math.max(300, L[0].a + +D.start); S.order[d.id] = ids; save(); render(false); $(`.er.op [data-start="${D.start}"]`).focus({ preventScroll: true }); }
  else if (b.classList.contains('em')) { rowOpen = rowOpen === id ? null : id; render(false); }
  else if (D.map) pickMap(D.map);
  else if (D.park) showPark(D.park);
  else if (D.pick) pick(D.pick);
  else if (D.done) { S.done[D.done] = !S.done[D.done]; save(); render(false); }
  else if (b.classList.contains('hd')) toggleRow(b.parentNode.dataset.id);
});
content.addEventListener('change', e => { const k = e.target.dataset.pack; if (k) { S.pack[k] = e.target.checked; save(); } });

/* 줄을 누르면 내용만 펴고, 번호를 누를 때만 지도를 움직인다 */
const redraw = ids => $$('.stop').forEach(li => { if (li.classList.contains('open') || ids.includes(li.dataset.id)) li.outerHTML = stopHTML(L.find(x => x.id === li.dataset.id), day()); });
function toggleRow(id) {
  const y = $('#s-' + id).getBoundingClientRect().top; open = open === id ? null : id; redraw([id]);
  const d = $('#s-' + id).getBoundingClientRect().top - y; if (Math.abs(d) > 1) scrollBy(0, d); $(`#s-${id} .hd`).focus({ preventScroll: true });
}
function pick(id) {
  open = id; redraw([id]); $('#s-' + id).scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
}
function pickMap(id) {
  pkFor = null;
  if (folded()) { active = id; mark(); return setFold(false); }
  active = active === id ? null : id; mark(); active ? focusMap() : drawMap(true);
}
let pkFor = null;   // 주차장까지 함께 보여 줄 장소
function showPark(id) { pkFor = active = id; mark(); folded() ? setFold(false) : focusMap(); }
function pinPick(id) { if (editing) return; if (pkFor !== id) pkFor = null; active = id; mark(); drawMap(false); pick(id); }
const mark = () => $$('.stop').forEach(li => { const on = li.dataset.id === active; li.classList.toggle('on', on); $('.no', li).setAttribute('aria-pressed', on); });

/* ---------- 지도 ---------- */
let eng = null;   // 네이버 지도, 안 되면 MapLibre
let GEO = {}; try { GEO = JSON.parse(localStorage.getItem(KEY + '-geo') || '{}'); } catch (e) {}
const asked = new Set();
function road(s, i) {   // 미리 받아 둔 길 → 반대 방향 → 저장해 둔 길 → 새로 받는 동안은 직선
  const k = s.leg, r = k.split('-').reverse().join('-'), a = L[i - 1];
  if (R[k]) return R[k]; if (R[r]) return [...R[r]].reverse(); if (GEO[k]) return GEO[k];
  if (!asked.has(k)) {
    asked.add(k);
    fetch(`https://router.project-osrm.org/route/v1/driving/${a.p};${s.p}?overview=simplified&geometries=geojson`).then(x => x.json()).then(j => {
      GEO[k] = j.routes[0].geometry.coordinates; try { localStorage.setItem(KEY + '-geo', JSON.stringify(GEO)); } catch (e) {} if (cur !== 'prep') drawMap(false);
    }).catch(() => {});
  }
  return [a.p, s.p];
}
const mapMsg = m => { const p = $('#mapmsg'); p.textContent = m; p.hidden = !m; };
const addJS = (src, sri) => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; if (sri) { e.integrity = sri; e.crossOrigin = 'anonymous'; } e.onload = ok; e.onerror = () => { e.remove(); no(new Error(src)); }; document.head.append(e); });
const PKZ = 14, lots = () => L.flatMap(s => (s.pk || []).map(c => ({ ...c, of: s.id }))).filter((c, i, a) => a.findIndex(x => x.n === c.n) === i);   // 가까이 볼 때만 P를 찍는다
const pinOn = s => s.id === active || (s.home && L.some(x => x.home && x.id === active));
const pinCls = s => 'pin' + (s.home ? ' home' : '') + (S.done[s.id] ? ' done' : '') + (pinOn(s) ? ' on' : '');
const label = s => s.home ? '숙소' : s.short || nm(s);
const mid = c => c.length > 2 ? c[Math.floor(c.length / 2)] : [(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2];
const bounds = cs => cs.reduce((b, c) => [Math.min(b[0], c[0]), Math.min(b[1], c[1]), Math.max(b[2], c[0]), Math.max(b[3], c[1])], [180, 90, -180, -90]);
const narrow = () => $('#mapbox').clientWidth < 700;

/* 네이버 지도 */
const NKEY = 'r23b29noz4';   // 공개되는 값. patentcat.github.io 에서만 동작한다
async function naverEngine() {
  await new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('timeout')), 8000);
    window.navermap_authFailure = () => { clearTimeout(t); no(new Error('auth')); if (eng && eng.naver) { eng.kill(); fallback(); } };
    window.__nvReady = () => { clearTimeout(t); ok(); };
    addJS(`https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${NKEY}&callback=__nvReady`).catch(e => { clearTimeout(t); no(e); });
  });
  const N = naver.maps, ll = c => new N.LatLng(c[1], c[0]), el = $('#map');
  const map = new N.Map(el, { center: ll([126.38, 33.36]), zoom: 10, minZoom: 8, maxZoom: 19, scaleControl: false, zoomControl: !isPhone, zoomControlOptions: { style: N.ZoomControlStyle.SMALL, position: N.Position.RIGHT_CENTER } });
  let lines = [], all = [], marks = [], tags = [], traffic = null, me = null, watch = 0;
  const along = (g, f) => { const d = g.map((c, i) => i ? Math.hypot((c[0] - g[i - 1][0]) * .835, c[1] - g[i - 1][1]) : 0); let r = d.reduce((a, b) => a + b, 0) * f, i = 1; while (i < g.length - 1 && r > d[i]) r -= d[i++]; const q = d[i] ? Math.min(1, r / d[i]) : 0; return [g[i - 1][0] + (g[i][0] - g[i - 1][0]) * q, g[i - 1][1] + (g[i][1] - g[i - 1][1]) * q]; };
  function place() {   // 이름표가 핀이나 다른 이름표와 겹치면 자리를 옮기고, 자리가 없으면 숨긴다
    const pj = map.getProjection(), bd = map.getBounds(), o = pj.fromCoordToOffset(new N.LatLng(bd.getNE().lat(), bd.getSW().lng())), W0 = el.clientWidth, H0 = el.clientHeight;
    const at = c => { const p = pj.fromCoordToOffset(ll(c)); return [p.x - o.x, p.y - o.y]; };
    const near = map.getZoom() >= PKZ; all.forEach(m => m.lot && m.mk.setVisible(near)); marks = all.filter(m => !m.lot || near);
    const used = marks.map(m => { const [x, y] = at(m.c), q = m.on ? 24 : 16; return [x - q, y - q, x + q, y + q]; });
    const btn = $('.mapbtns').getBoundingClientRect(), mb = el.getBoundingClientRect();
    used.push([0, 0, btn.right - mb.left + 4, btn.bottom - mb.top + 4], [W0 - 58, 0, W0, 58]);
    const free = (b, own) => b[0] > 2 && b[1] > 2 && b[2] < W0 - 2 && b[3] < H0 - 2 && used.every((u, i) => i === own || b[2] < u[0] || b[0] > u[2] || b[3] < u[1] || b[1] > u[3]);
    if (tmode) { const l = $('#later').getBoundingClientRect(); used.push([l.left - mb.left - 3, l.top - mb.top - 3, l.right - mb.left + 3, l.bottom - mb.top + 3]); tagAll(); }
    marks.map((m, i) => ({ m, i })).sort((a, b) => b.m.on - a.m.on || a.i - b.i).forEach(({ m, i }) => {
      const t = m.mk.getElement() && m.mk.getElement().querySelector('.nlb'); if (!t) return; if (tmode && !m.on) { t.style.visibility = 'hidden'; return; }
      const [x, y] = at(m.c), w = t.offsetWidth, h = t.offsetHeight, q = (m.on ? 25 : 17) + 2;
      const hit = [[q, -h / 2], [-q - w, -h / 2], [-w / 2, -q - h], [-w / 2, q]].find(([dx, dy]) => free([x + dx, y + dy, x + dx + w, y + dy + h], i));
      t.style.visibility = hit ? 'visible' : 'hidden'; if (hit) { t.style.left = hit[0] + 'px'; t.style.top = hit[1] + 'px'; used.push([x + hit[0], y + hit[1], x + hit[0] + w, y + hit[1] + h]); }
    });
    if (!tmode) tagAll();
    function tagAll() {   // 길 위에서 빈 자리를 찾고, 교통 보기에서는 길 옆까지 찾는다
      tags.forEach(m => {
        const t = m.mk.getElement() && m.mk.getElement().querySelector('.nmd'); if (!t) return;
        const [x0, y0] = at(m.c), w = t.offsetWidth, h = t.offsetHeight, X = w / 2 + 9, Y = h / 2 + 9;
        let ok = null;
        for (const [ox, oy] of tmode ? [[0, 0], [X, 0], [-X, 0], [0, -Y], [0, Y], [X, -Y], [-X, -Y], [X, Y], [-X, Y], [X + 22, 0], [-X - 22, 0]] : [[0, 0]]) {
          for (const f of [.5, .38, .62, .25, .75]) { const [x, y] = at(along(m.g, f)), b = [x + ox - w / 2, y + oy - h / 2, x + ox + w / 2, y + oy + h / 2]; if (free(b)) { ok = b; break; } }
          if (ok) break;
        }
        t.style.visibility = ok ? 'visible' : 'hidden'; if (ok) { t.style.left = (ok[0] + ok[2]) / 2 - x0 + 'px'; t.style.top = (ok[1] + ok[3]) / 2 - y0 + 'px'; used.push(ok); }
      });
    }
  }
  N.Event.addListener(map, 'idle', place);
  const gb = document.createElement('button'); gb.type = 'button'; gb.className = 'geo'; gb.setAttribute('aria-label', '내 위치'); gb.setAttribute('aria-pressed', 'false');
  gb.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6"/><circle cx="11" cy="11" r="2" fill="currentColor"/><path d="M11 1.5V5M11 17v3.5M1.5 11H5M17 11h3.5"/></svg>';
  $('#mapbox').append(gb);
  const geoOff = () => { navigator.geolocation.clearWatch(watch); watch = 0; if (me) me.setMap(null); me = null; gb.setAttribute('aria-pressed', 'false'); };
  gb.addEventListener('click', () => {
    if (watch) return geoOff();
    if (!navigator.geolocation) return mapMsg('이 브라우저에서는 위치를 쓸 수 없습니다.');
    gb.setAttribute('aria-pressed', 'true');
    watch = navigator.geolocation.watchPosition(p => {
      const c = ll([p.coords.longitude, p.coords.latitude]); mapMsg('');
      if (me) return me.setPosition(c);
      me = new N.Marker({ map, position: c, zIndex: 90, clickable: false, icon: { content: '<i class="me"></i>', anchor: new N.Point(10, 10) } });
      map.setZoom(Math.max(map.getZoom(), 13)); map.setCenter(c);
    }, e => { geoOff(); mapMsg(e.code === 1 ? '위치 권한이 꺼져 있습니다. 브라우저 설정에서 이 페이지의 위치를 허용해 주세요.' : '지금은 위치를 찾지 못했습니다.'); setTimeout(() => mapMsg(''), 5000); }, { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 });
  });
  return {
    naver: 1,
    draw(col, leg, spots) {
      [...lines, ...all.map(m => m.mk), ...tags.map(m => m.mk)].forEach(x => x.setMap(null)); lines = []; tags = [];
      const line = (x, c, w, z, op) => lines.push(new N.Polyline({ map, path: x.g.map(ll), strokeColor: c, strokeWeight: w, strokeOpacity: op, strokeLineCap: 'round', strokeLineJoin: 'round', zIndex: z, clickable: false }));
      leg.forEach(x => {
        const dim = active && !x.on;
        if (!traffic) line(x, '#ffffff', x.on ? 11 : 8, x.on ? 3 : 1, .95);
        line(x, col, traffic ? (x.on ? 16 : 10) : x.on ? 7 : 4.5, x.on ? 4 : 2, traffic ? (x.on ? .34 : .2) : dim ? .55 : 1);   // 교통을 켜면 길 색이 비치게 옅은 띠로
        tags.push({ c: mid(x.g), g: x.g, mk: new N.Marker({ map, position: ll(mid(x.g)), clickable: false, zIndex: 5, icon: { content: `<div class="nmk"><span class="nmd${tmode ? ' big' : ''}${x.cls}" style="color:${col}">${tmode ? `<small>${x.who}</small>` : ''}${x.t}</span></div>`, anchor: new N.Point(0, 0) } }) });
      });
      all = spots.map((s, i) => {
        const on = pinOn(s), mk = new N.Marker({ map, position: ll(s.p), zIndex: on ? 60 : 40 - i, title: s.n, icon: { content: `<div class="nmk"><div class="${pinCls(s)}" style="--c:${col}">${s.no || HOME}</div><span class="nlb${on ? ' on' : ''}">${esc(label(s))}</span></div>`, anchor: new N.Point(0, 0) } });
        N.Event.addListener(mk, 'click', () => pinPick(s.id)); return { mk, on, c: s.p };
      });
      lots().forEach(c => {
        const mk = new N.Marker({ map, position: ll(c.p), visible: map.getZoom() >= PKZ, zIndex: 55, title: c.n, icon: { content: `<div class="nmk"><div class="lot">P</div><span class="nlb">${esc(c.n)}</span></div>`, anchor: new N.Point(0, 0) } });
        N.Event.addListener(mk, 'click', () => pinPick(c.of)); all.push({ mk, on: false, c: c.p, lot: 1 });
      });
      requestAnimationFrame(place);
    },
    fit(cs, all, z) {
      const b = bounds(cs), m = narrow() ? { top: 54, bottom: tmode ? 100 : 20, left: 24, right: all ? 24 : 56 } : { top: 70, bottom: tmode ? 120 : 60, left: 80, right: 100 };
      // 네이버 fitBounds 는 여백을 더 넣어 한 단계 멀어진다. 확대 단계를 직접 셈한다
      const mx = x => (x + 180) / 360, my = y => .5 - Math.log(Math.tan(Math.PI / 4 + y * Math.PI / 360)) / (2 * Math.PI);
      const w = mx(b[2]) - mx(b[0]) || 1e-9, h = my(b[1]) - my(b[3]) || 1e-9, W0 = el.clientWidth - m.left - m.right + 8, H0 = el.clientHeight - m.top - m.bottom + 8;
      const k = Math.max(8, Math.min(Math.ceil(z || 16), Math.floor(Math.log2(Math.min(W0 / w, H0 / h) / 256)))), px = 256 * 2 ** k;
      const cx = (mx(b[0]) + mx(b[2])) / 2 + (m.right - m.left) / 2 / px, cy = (my(b[1]) + my(b[3])) / 2 + (m.bottom - m.top) / 2 / px;
      map.setZoom(k, false); map.setCenter(ll([cx * 360 - 180, (Math.atan(Math.exp((.5 - cy) * 2 * Math.PI)) - Math.PI / 4) * 360 / Math.PI]));
    },
    resize() { map.autoResize(); },
    traffic(on) {
      if (traffic) { if (traffic.endAutoRefresh) traffic.endAutoRefresh(); traffic.setMap(null); traffic = null; }
      if (on) { traffic = new N.TrafficLayer({ interval: 180000 }); traffic.setMap(map); if (traffic.startAutoRefresh) traffic.startAutoRefresh(); }
    },
    kill() { if (watch) geoOff(); gb.remove(); try { map.destroy(); } catch (e) {} el.replaceChildren(); el.removeAttribute('style'); }
  };
}

/* 예비 지도 : MapLibre + OpenFreeMap */
const RASTER = { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '© OpenStreetMap contributors' } }, layers: [{ id: 'osm', type: 'raster', source: 'osm' }] };
async function style() {
  try {
    const r = await fetch('https://tiles.openfreemap.org/styles/positron'); if (!r.ok) throw 0;
    const s = await r.json(), KO = ['coalesce', ['get', 'name:ko'], ['get', 'name']];
    s.layers.forEach(l => {
      if (l.type === 'symbol' && JSON.stringify(l.layout['text-field'] || '').includes('name')) l.layout['text-field'] = KO;
      if (l.id === 'water') l.paint['fill-color'] = '#CFE6F0';
      if (l.id === 'background') l.paint['background-color'] = '#F7F8F6';
      if (/park|landcover_wood|wood/.test(l.id) && l.type === 'fill') { l.paint['fill-color'] = '#DCEBD9'; l.paint['fill-opacity'] = .75; }
    });
    s.sources.dem = { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 11, encoding: 'terrarium' };
    const at = s.layers.findIndex(l => l.type === 'line');
    s.layers.splice(at < 0 ? 1 : at, 0, { id: 'hill', type: 'hillshade', source: 'dem', paint: { 'hillshade-exaggeration': .42, 'hillshade-shadow-color': '#5C7466', 'hillshade-highlight-color': '#FFFFFF', 'hillshade-accent-color': '#7D9486' } });
    return s;
  } catch (e) { return RASTER; }
}
async function libreEngine() {
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css'; css.integrity = 'sha256-V2sIX92Uh6ZaGSFTKMHghsB85b9toJtmazgG09AI2uk='; css.crossOrigin = 'anonymous'; document.head.append(css);
  await addJS('https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js', 'sha256-vpYzxNhw4m+zfxz+XFp3GBZnEUAD6hYgeseFDY2ordE=');
  let pins = []; const lotsAt = () => $$('#map .lot').forEach(e => e.hidden = map.getZoom() < PKZ - 1);
  const map = new maplibregl.Map({ container: 'map', style: await style(), center: [126.38, 33.36], zoom: 9.4, minZoom: 8, maxZoom: 17, dragRotate: false, pitchWithRotate: false, attributionControl: { compact: true }, localIdeographFontFamily: '"Pretendard Variable",Pretendard,"Noto Sans KR","Malgun Gothic",sans-serif' });
  map.touchZoomRotate.disableRotation(); map.on('zoomend', lotsAt);
  if (!isPhone) map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), 'top-right');
  const fold = () => { const a = $('.maplibregl-ctrl-attrib'); if (a) { a.classList.remove('maplibregl-compact-show'); a.removeAttribute('open'); } };
  map.once('load', fold); map.once('idle', fold);
  await new Promise(ok => map.once('style.load', ok));
  const FC = f => ({ type: 'FeatureCollection', features: f });
  const glyph = !!map.getStyle().glyphs, line = { 'line-cap': 'round', 'line-join': 'round' }, empty = { type: 'FeatureCollection', features: [] };
  ['legs', 'mids', 'names'].forEach(k => map.addSource(k, { type: 'geojson', data: empty }));
  map.addLayer({ id: 'case', type: 'line', source: 'legs', layout: line, paint: { 'line-color': '#fff', 'line-width': ['case', ['get', 'on'], 12, 8] } });
  map.addLayer({ id: 'legs', type: 'line', source: 'legs', layout: line, paint: { 'line-color': ['get', 'c'], 'line-width': ['case', ['get', 'on'], 7, 4], 'line-opacity': ['case', ['get', 'dim'], .5, 1] } });
  if (glyph) {
    map.addLayer({ id: 'names', type: 'symbol', source: 'names', layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': ['case', ['get', 'on'], 16, 14], 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': ['case', ['get', 'on'], 1.6, 1.35], 'text-justify': 'auto', 'text-max-width': 9, 'symbol-sort-key': ['case', ['get', 'on'], 0, ['get', 'i']] }, paint: { 'text-color': '#0E1820', 'text-halo-color': '#fff', 'text-halo-width': 2.2 } });
    map.addLayer({ id: 'mids', type: 'symbol', source: 'mids', layout: { 'text-field': ['get', 't'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'symbol-sort-key': 50 }, paint: { 'text-color': ['get', 'c'], 'text-halo-color': '#fff', 'text-halo-width': 2.4 } });
    // 번호 핀 자리를 비워 두어 이름표가 핀 밑에 깔리지 않게 한다
    map.addImage('gap', { width: 30, height: 30, data: new Uint8Array(3600) });
    map.addLayer({ id: 'gap', type: 'symbol', source: 'names', layout: { 'icon-image': 'gap', 'icon-allow-overlap': true, 'icon-padding': 0 } });
  }
  return {
    draw(col, leg, spots) {
      map.getSource('legs').setData(FC([...leg].sort((a, b) => a.on - b.on).map(x => ({ type: 'Feature', properties: { c: col, on: x.on, dim: !!active && !x.on }, geometry: { type: 'LineString', coordinates: x.g } }))));
      map.getSource('mids').setData(FC(leg.map(x => ({ type: 'Feature', properties: { t: x.t, c: col }, geometry: { type: 'Point', coordinates: mid(x.g) } }))));
      map.getSource('names').setData(FC(spots.map((s, i) => ({ type: 'Feature', properties: { n: label(s), i, on: s.id === active }, geometry: { type: 'Point', coordinates: s.p } }))));
      pins.forEach(p => p.remove());
      pins = spots.map(s => {
        const el = document.createElement('button'); el.type = 'button'; el.className = pinCls(s);
        el.style.setProperty('--c', col); el.style.zIndex = pinOn(s) ? 5 : 1; el.innerHTML = s.no || HOME; el.setAttribute('aria-label', s.n);
        el.addEventListener('click', ev => { ev.stopPropagation(); pinPick(s.id); });
        return new maplibregl.Marker({ element: el }).setLngLat(s.p).addTo(map);
      });
      lots().forEach(c => {
        const el = document.createElement('button'); el.type = 'button'; el.className = 'lot'; el.textContent = 'P'; el.title = c.n; el.setAttribute('aria-label', c.n); el.style.zIndex = 4;
        el.addEventListener('click', ev => { ev.stopPropagation(); pinPick(c.of); }); pins.push(new maplibregl.Marker({ element: el }).setLngLat(c.p).addTo(map));
      });
      lotsAt();
    },
    fit(cs, all, z) {
      const b = bounds(cs), pad = narrow() ? { top: $('#mapbox').clientHeight < 240 ? 50 : 62, bottom: 30, left: all ? 62 : 40, right: all ? 92 : 70 } : { top: 80, bottom: 90, left: 90, right: 110 };
      map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: pad, duration: calm ? 0 : 750, ...(z ? { maxZoom: z } : {}) });
    },
    resize() { map.resize(); }
  };
}

/* 교통 보기 : 길 색은 지금, 숫자는 고른 시각에 출발할 때의 예상 */
let tmode = false, later = 0;
function legTime(s, i) {
  const a = L[i - 1], v = predAt(s.leg, a.dep + later) || s.drive, d = v - s.drive, jam = tmode && s.jam ? parseInt(s.jam.replace(/\D/g, ''), 10) : 0;
  return { t: jam ? `${v}~${jam}분` : `${v}분`, cls: jam || d >= 3 ? ' up' : d <= -3 ? ' dn' : '', who: `${a.home ? '숙소' : a.no}→${s.home ? '숙소' : s.no}` };
}
function setTraffic(on) {
  tmode = on; later = 0; app.classList.toggle('tr', on); $('#btnTr').setAttribute('aria-pressed', on); $('#later').hidden = !on; markLater();
  if (eng && eng.traffic) eng.traffic(on); refit();
}
const markLater = () => $$('#later button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.later === later));
function refit() { setTimeout(() => { if (!eng) return; eng.resize(); if (cur !== 'prep') { drawMap(false); active ? focusMap() : fitAll(); } }, 300); }
function setFold(on) { S.fold = on; save(); app.classList.toggle('fold', on); const b = $('#btnFold'); b.textContent = on ? '지도 펴기' : '접기'; b.setAttribute('aria-expanded', !on); if (!on) refit(); }
$('#btnTr').addEventListener('click', () => setTraffic(!tmode));
$('#btnFold').addEventListener('click', () => setFold(!S.fold));
$('#later').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; later = +b.dataset.later; markLater(); drawMap(false); });

function drawMap(fit) {
  if (!eng) return;
  eng.draw(day().color, L.map((s, i) => ({ s, i })).filter(x => x.s.leg).map(x => ({ s: x.s, on: x.s.id === active, g: road(x.s, x.i), ...legTime(x.s, x.i) })), L.filter((s, i) => !s.home || i === 0));
  if (fit) fitAll();
}
const folded = () => S.fold && !isWide();
function fitAll() { if (eng && !folded()) eng.fit(L.flatMap((s, i) => s.leg ? road(s, i) : [s.p]), true); }
function focusMap() {
  if (!eng || folded()) return; drawMap(false);
  const i = L.findIndex(x => x.id === active), s = L[i]; if (!s) return;
  if (s.pk && pkFor === s.id) return eng.fit([s.p, ...s.pk.map(c => c.p)], false, 17);
  eng.fit(s.leg ? [...road(s, i), s.p] : [s.p], false, s.leg ? 14 : 12.5);
}
const started = () => { mapMsg(''); if (cur !== 'prep') { drawMap(false); active ? focusMap() : fitAll(); } };
async function fallback() {
  eng = null;
  try { eng = await libreEngine(); started(); } catch (e) { mapMsg('지도를 불러오지 못했습니다. 아래 목록의 네이버 지도 버튼은 그대로 쓸 수 있습니다.'); }
}
async function initMap() {
  new ResizeObserver(() => eng && eng.resize()).observe($('#mapbox'));
  if (Q.get('m') !== 'osm') { try { eng = await naverEngine(); return started(); } catch (e) { $('#map').replaceChildren(); } }
  await fallback();
}
$('#btnAll').addEventListener('click', () => { active = pkFor = null; mark(); if (cur !== 'prep') drawMap(true); });
$('#btnBig').addEventListener('click', e => { const on = app.classList.toggle('big'); e.target.textContent = on ? '작게' : '크게'; e.target.setAttribute('aria-pressed', on); setTimeout(() => { eng && eng.resize(); active ? focusMap() : fitAll(); }, 280); });

/* ---------- 시작 ---------- */
app.classList.toggle('fold', !!S.fold); if (S.fold) $('#btnFold').textContent = '지도 펴기';
const hash = location.hash.slice(1), today = T.days.find(d => d.date === now().date);
go(['d1', 'd2', 'prep'].includes(hash) ? hash : today ? today.id : 'd1');
initMap(); loadWx();
setInterval(() => { if (cur !== 'prep' && !editing && !document.hidden) { const n = $('.now'); if (n) { L = build(day()); n.outerHTML = nowHTML(day()); } } }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && W && Math.abs(now().min - W.at.min) > 60) loadWx(); });
})();
