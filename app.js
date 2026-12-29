(() => {
'use strict';
const T = window.TRIP, R = window.ROUTES;
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const m2 = t => { const [h, m] = t.split(':'); return +h * 60 + +m; };
const hm = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(Math.round(m) % 60).padStart(2, '0');
const dur = m => m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ' ' + m % 60 + '분' : ''}`;
const HOME = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M2 7.5 8 2.5l6 5V14H2z"/></svg>';
const ARROW = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 6 5 5 5-5"/></svg>';

/* ---------- 저장 ---------- */
const KEY = 'jeju-1230';
let S = { delay: {}, alt: {}, done: {}, pack: {} };
try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

/* ---------- 시각 (항상 한국 시간) ---------- */
const testT = new URLSearchParams(location.search).get('t');   // 확인용 ?t=2026-12-30T10:20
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
const lnSearch = (q, label = '네이버 지도', cls = 'nv2') => link(`search?query=${E(q)}`, webSearch(q), label, cls);
const lnRoute = (s, label = '네이버 길찾기') => isPhone ? link(`route/car?dlat=${s.p[1]}&dlng=${s.p[0]}&dname=${E(s.q)}`, webSearch(s.q), label, 'nv') : '';
const kakaoTo = s => `https://map.kakao.com/link/to/${E(s.q)},${s.p[1]},${s.p[0]}`;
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
function build(day) {
  const alt = !!S.alt[day.id], key = day.alt.key;
  let n = 0;
  const L = day.stops.filter(s => alt ? s.hide !== key : s.show !== key).map(s => {
    const o = { ...s };
    if (alt && s.altPlan) [o.plan, o.end] = s.altPlan;
    if (alt && s.altDrive) [o.drive, o.km, o.leg] = s.altDrive;
    o.no = s.home ? 0 : ++n; o.a = m2(o.plan); o.b = m2(o.end); o.stay = o.b - o.a;
    return o;
  });
  const D = S.delay[day.id] || { m: 0, from: '' };
  let from = L.findIndex(s => s.id === D.from); if (from < 0) from = 0;
  L.forEach((s, i) => {
    const arrive = i ? L[i - 1].dep + s.drive : s.a;
    s.st = Math.max(i === from ? s.a + D.m : s.a, arrive);
    // 끝 시각이 정해진 일정은 늦게 도착하면 먼저 여유를 쓰지 않고 머무는 시간을 지킨다
    s.dep = s.sunset ? Math.max(s.b, s.st) : s.st + s.stay;
    s.late = s.soft ? 0 : s.st - s.a;
    s.left = s.close ? m2(s.close) - s.st : null;
  });
  return L;
}
const nextIdx = (L, d) => {
  const t = now(); if (t.date !== d.date) return t.date < d.date ? 0 : L.length;
  const i = L.findIndex((s, k) => !S.done[s.id] && (k === 0 ? s.st >= t.min : s.dep > t.min || s.soft)); return i < 0 ? L.length - 1 : i;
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
  if (W && cur !== 'prep') render(false);
}
const wxAt = (spot, date, h) => W && W.d[spot] && W.d[spot][`${date}T${String(h).padStart(2, '0')}:00`];
const skyWord = w => w <= 1 ? '맑음' : w === 2 ? '구름' : w === 3 ? '흐림' : w <= 48 ? '안개' : w <= 57 ? '이슬비' : w <= 67 ? '비' : w <= 77 ? '눈' : w <= 82 ? '소나기' : w <= 86 ? '눈' : '뇌우';
function wxTable(day) {
  if (!W) return '';
  const hs = [8, 10, 12, 14, 16, 18, 20, 22], t = now(), past = h => t.date === day.date && h + 1 < t.min / 60 ? ' past' : '';
  const row = (name, f) => `<tr><th scope="row">${name}</th>${hs.map(f).join('')}</tr>`;
  const sea = h => wxAt('sea', day.date, h), top = h => wxAt(TOP[day.id], day.date, h);
  if (!sea(8)) return '';
  const deg = f => h => `<td class="t${f(h).c < 0 ? ' cold' : ''}${past(h)}">${Math.round(f(h).c)}°</td>`;
  return `<div class="wx"><table><thead><tr><th scope="col">시</th>${hs.map(h => `<th scope="col" class="${past(h)}">${h}</th>`).join('')}</tr></thead><tbody>` +
    row('하늘', h => `<td class="${past(h)}">${skyWord(sea(h).w)}</td>`) +
    row(day.id === 'd1' ? '해안' : '협재', deg(sea)) + row(day.id === 'd1' ? '1100고지' : '안덕', deg(top)) +
    row('비 %', h => { const r = Math.max(sea(h).r, top(h).r); return `<td class="${r >= 50 ? 'rain' : ''}${past(h)}">${r}</td>`; }) +
    row('돌풍 m/s', h => { const g = Math.round(Math.max(sea(h).g, day.id === 'd1' ? 0 : top(h).g)); return `<td class="${g >= 14 ? 'gust' : ''}${past(h)}">${g}</td>`; }) +
    `</tbody></table><p>Open-Meteo 예보 · ${W.at.date.slice(5).replace('-', '/')} ${hm(W.at.min)}에 받음. 열 때마다 새로 받습니다.</p></div>`;
}

/* ---------- 화면 ---------- */
let cur = 'd1', active = null, open = null, L = [];
const app = $('#app'), content = $('#content');
const day = () => T.days.find(d => d.id === cur);

$('#tabs').innerHTML = T.days.map(d => `<button role="tab" data-tab="${d.id}">${d.tab}<small>${d.dow}</small></button>`).join('') + '<button role="tab" data-tab="prep">준비·확인</button>';
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); });

function go(id) {
  cur = id; active = open = null; app.dataset.day = id;
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === id));
  history.replaceState(null, '', location.pathname + location.search + '#' + id);
  if (scrollY > $('.top').offsetHeight) scrollTo(0, matchMedia('(min-width:900px)').matches ? 0 : $('.top').offsetHeight);
  render(true);
}
function render(fit) {
  if (cur === 'prep') { content.innerHTML = prepHTML(); return; }
  L = build(day());
  content.innerHTML = dayHTML(day());
  drawMap(fit);
}

function nowHTML(d) {
  const t = now(), i = nextIdx(L, d), s = L[i], D = S.delay[d.id] || { m: 0 };
  let k, v, sub, btn = '';
  if (t.date < d.date) {
    const n = daysTo(t.date, d.date); const left = n * 1440 + L[0].st - t.min;
    k = n === 1 ? '내일 출발' : `${d.tab} 출발`; v = `${hm(L[0].st)} 귀덕 숙소`; sub = left < 1440 ? `${dur(left)} 남음` : `${n}일 전`;
  } else if (!s) { k = '일정'; v = '지난 날짜입니다'; sub = d.tab; }
  else {
    const g = s.st - t.min, here = g <= 0 && !s.soft;
    k = here ? '지금' : '다음'; v = s.n;
    sub = here ? `${hm(s.dep)}까지` : g > 0 ? `${hm(s.st)} · ${dur(g)} 뒤${s.drive ? ` · 차 ${s.drive}분` : ''}` : `차 ${s.drive}분`;
    const to = here ? L[i + 1] : s; if (to && !(i === 0 && !here)) btn = lnRoute(to, here ? '다음 길찾기' : '길찾기');
  }
  const bad = L.filter(x => x.left !== null && x.left < 0), near = L.filter(x => x.left !== null && x.left >= 0 && x.left < 20);
  const msg = bad.length ? `<span class="tag bad">${bad.map(x => x.n.replace(' 픽업', '')).join(', ')} 마감을 넘깁니다</span>` : near.length ? `<span class="tag warn">${near.map(x => x.n.replace(' 픽업', '')).join(', ')} 마감까지 20분이 안 남습니다</span>` : D.m ? `<span class="tag ok">마감에 걸리는 곳은 없습니다</span>` : '';
  return `<section class="now" aria-label="지금 일정"><div class="now-main"><span class="k">${k}</span><span class="v">${esc(v)}</span><span class="s">${sub}</span>${btn}</div>
  <div class="delay"><b>밀린 시간</b><div class="step"><button type="button" data-delay="-10" aria-label="10분 줄이기">−10</button><output>${D.m ? dur(D.m) : '없음'}</output><button type="button" data-delay="10" aria-label="10분 늘리기">+10</button></div>${msg ? `<div class="wide">${msg}</div>` : ''}</div></section>`;
}
function stopHTML(s, d) {
  const h = Math.floor(s.st / 60), x = wxAt(nearest(s.p), d.date, h), isOpen = open === s.id;
  const chips = [];
  if (s.late >= 5) chips.push(`<span class="tag warn">차 시간으로 계산하면 ${hm(s.st)}</span>`);
  if (s.left !== null && s.left < 0) chips.push(`<span class="tag bad">${s.close} 마감 넘김</span>`);
  else if (s.left !== null && s.left < 100 && s.id !== 'suk') chips.push(`<span class="tag${s.left < 20 ? ' warn' : ''}">${s.close} 마감</span>`);
  if (s.book) chips.push('<span class="tag warn">예약 필요</span>');
  if (s.show) chips.push('<span class="tag ok">대안</span>');
  if (x && !s.home) chips.push(`<span class="tag">${Math.round(x.c)}° ${skyWord(x.w)} · 비 ${x.r}%</span>`);
  const facts = [['코스', s.course], ['영업', s.hours], ['가격', s.price], ['주차', s.park], ['주소', s.addr]].filter(f => f[1]);
  const body = !isOpen ? '' : `<div class="bd" id="bd-${s.id}"><p>${esc(s.d)}</p>${s.tip ? `<p class="tip">${esc(s.tip)}</p>` : ''}${s.book ? `<div class="bk"><b>예약</b>${esc(s.book)}</div>` : ''}
    ${s.more ? `<ul class="cands">${s.more.map(c => `<li><span><b>${c.n}</b>${c.s}</span>${lnSearch(c.q, '지도')}</li>`).join('')}</ul>` : ''}
    ${facts.length ? `<dl class="facts">${facts.map(f => `<div><dt>${f[0]}</dt><dd>${esc(f[1])}</dd></div>`).join('')}</dl>` : ''}
    <div class="btns">${lnRoute(s)}${s.home ? '' : lnSearch(s.q)}${s.food ? lnSearch(s.food, '근처 식당 찾기') : ''}${s.tel ? `<a class="btn" href="tel:${s.tel}">${s.telName || '전화'} ${s.tel}</a>` : ''}${s.link ? `<a class="btn" href="${s.link[1]}" target="_blank" rel="noopener">${s.link[0]}</a>` : ''}<a class="btn" href="${s.kid && !s.home ? 'https://place.map.kakao.com/' + s.kid : esc(kakaoTo(s))}" target="_blank" rel="noopener">카카오맵</a><button type="button" class="btn${S.done[s.id] ? ' on' : ''}" data-done="${s.id}" aria-pressed="${!!S.done[s.id]}">${S.done[s.id] ? '완료함' : '완료'}</button></div></div>`;
  return `<li class="stop${s.home ? ' isHome' : ''}${S.done[s.id] ? ' done' : ''}${active === s.id ? ' on' : ''}${isOpen ? ' open' : ''}" id="s-${s.id}" data-id="${s.id}"><button type="button" class="hd" aria-expanded="${isOpen}"><span class="no">${s.no || HOME}</span><span class="tm">${s.plan}${s.est ? '<small>계산값</small>' : s.stay > 5 ? `<small>~${s.end}</small>` : s.soft ? '<small>이후</small>' : ''}</span><span class="nm">${esc(s.n)}${s.sub ? `<em>${s.sub}</em>` : ''}</span><span class="ar">${ARROW}</span><span class="ds">${chips.join('')}</span></button>${body}</li>`;
}
function dayHTML(d) {
  const alt = !!S.alt[d.id], i = nextIdx(L, d), km = L.reduce((a, s) => a + (s.km || 0), 0), dr = L.reduce((a, s) => a + (s.drive || 0), 0);
  $('#topline').textContent = `차 ${dur(dr)} · ${Math.round(km)}km · ${L.filter(s => !s.home).length}곳`;
  const rest = L.slice(Math.min(i, L.length - 1)).filter(s => !(s.home && !s.soft));
  return nowHTML(d) + `<div class="dayhead"><h2>${d.title}</h2><ul class="sky">${d.sky.map(x => `<li>${x}</li>`).join('')}</ul></div>${wxTable(d)}
  <div class="alerts">${d.alerts.map(a => `<details class="${a.lv}"><summary>${a.t}</summary><p>${a.d}</p></details>`).join('')}</div>
  <button type="button" class="alt" role="switch" aria-checked="${alt}" data-alt>${alt ? d.alt.on : d.alt.label}<i></i></button>${alt ? `<p class="altnote">${d.alt.note}</p>` : ''}
  <ol class="tl">${L.map((s, k) => (k ? `<li class="leg"><span>차 <b>${s.drive}분</b> · ${s.km}km</span>${s.jam ? `<span class="tag warn">${s.jam}</span>` : ''}${slack(k)}</li>` : '') + stopHTML(s, d)).join('')}</ol>
  ${isPhone && rest.length > 1 ? `<div class="rest">${lnMulti(rest)}</div>` : ''}
  <div class="foot"><p>차 시간은 카카오맵에서 ${T.checked}쯤 잰 값입니다. 출발할 때 네이버 길찾기로 다시 확인하세요.</p><p>숙소는 귀덕1리 교차로로 대신 표시했습니다.</p></div>`;
}
function slack(k) { const g = L[k].st - L[k - 1].dep - L[k].drive; return g >= 25 && !L[k].soft ? `<span class="tag ok">여유 ${dur(Math.round(g))}</span>` : ''; }

function prepHTML() {
  $('#topline').textContent = '예약, 준비물, 통제 확인';
  const tel = t => `<a class="btn" href="tel:${t}" aria-label="전화 ${t}">전화</a>`;
  return `<section class="sec"><h2>예약</h2><p>12/30 픽업 세 곳은 전날인 12/29에 정리해야 합니다.</p><ul class="rows">${T.book.map(b => `<li><h3>${b.n}<span class="tag warn">${b.when}</span></h3><p>${b.d}${b.tel ? ` <b>${b.tel}</b>` : ''}</p><div class="btns">${b.tel ? tel(b.tel) : ''}${b.nq ? lnSearch(b.nq) : ''}${(b.links || []).map(l => `<a class="btn" href="${l[1]}" target="_blank" rel="noopener">${l[0]}</a>`).join('')}</div></li>`).join('')}</ul></section>
  <section class="sec"><h2>출발 전 확인</h2><p>12/30 아침 7시쯤, 숙소에서 나가기 전에 봅니다.</p><ul class="rows">${T.check.map(c => `<li><h3>${c.n}<span class="tag">${c.by}</span></h3><p>${c.s}</p><div class="btns"><a class="btn" href="${c.u}" target="_blank" rel="noopener">열기</a></div></li>`).join('')}</ul></section>
  <section class="sec"><h2>준비물</h2><p>체크한 내용은 이 휴대폰에만 저장됩니다.</p><div class="packs">${T.pack.map((g, a) => `<div><h3>${g.t}</h3>${g.i.map((x, b) => `<label><input type="checkbox" data-pack="${a}-${b}"${S.pack[a + '-' + b] ? ' checked' : ''}><span>${x}</span></label>`).join('')}</div>`).join('')}</div></section>
  <section class="sec"><h2>전화번호</h2><div class="tels">${T.tel.map(x => `<a href="tel:${x[0]}"><b>${x[0]}</b><span>${x[1]}</span></a>`).join('')}</div></section>
  <div class="foot"><p>영업시간·가격은 ${T.checked}에 카카오맵 장소 정보와 각 시설 누리집에서 확인했습니다.</p><p>지도: OpenFreeMap, OpenStreetMap contributors. 도로 모양: OSRM. 고도: AWS Terrain Tiles.</p></div>`;
}

content.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = day();
  if (b.dataset.delay) {
    const D = S.delay[d.id] || { m: 0 }, m = Math.max(0, Math.min(180, D.m + +b.dataset.delay));
    const i = Math.min(nextIdx(L, d), L.length - 1);
    S.delay[d.id] = { m, from: D.m ? D.from : L[i].id }; if (!m) delete S.delay[d.id];
    save(); render(false); $(`[data-delay="${b.dataset.delay}"]`).focus({ preventScroll: true });
  } else if ('alt' in b.dataset) { S.alt[d.id] = !S.alt[d.id]; active = open = null; save(); render(true); $('[data-alt]').focus({ preventScroll: true }); }
  else if (b.dataset.done) { S.done[b.dataset.done] = !S.done[b.dataset.done]; save(); render(false); }
  else if (b.classList.contains('hd')) { const id = b.parentNode.dataset.id; pick(id, open !== id); }
});
content.addEventListener('change', e => { const k = e.target.dataset.pack; if (k) { S.pack[k] = e.target.checked; save(); } });

function pick(id, doOpen = true) {
  open = doOpen ? id : null; active = id;
  document.querySelectorAll('.stop').forEach(li => { const s = L.find(x => x.id === li.dataset.id); if (li.classList.contains('open') || s.id === id) li.outerHTML = stopHTML(s, day()); else li.classList.remove('on'); });
  mute = Date.now() + 900;
  $('#s-' + id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  focusMap();
}
/* 목록을 넘기면 지도가 따라간다 */
let mute = 0, tick = 0;
addEventListener('scroll', () => {
  clearTimeout(tick);
  tick = setTimeout(() => {
    if (cur === 'prep' || Date.now() < mute) return;
    const wide = matchMedia('(min-width:900px)').matches, line = (wide ? 56 : $('#mapbox').getBoundingClientRect().bottom) + 70;
    const first = $('.stop'); if (!first || first.getBoundingClientRect().top > line + 160) { if (active && !open) { active = null; mark(); fitAll(); } return; }
    let hit = null; document.querySelectorAll('.stop').forEach(li => { if (li.getBoundingClientRect().top < line) hit = li.dataset.id; });
    hit = hit || first.dataset.id;
    if (hit !== active) { active = hit; mark(); focusMap(); }
  }, 130);
}, { passive: true });
const mark = () => document.querySelectorAll('.stop').forEach(li => li.classList.toggle('on', li.dataset.id === active));

/* ---------- 지도 ---------- */
let map = null, ready = false, pins = [];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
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
async function initMap() {
  const fail = m => { const p = $('#mapmsg'); p.textContent = m; p.hidden = false; };
  if (!window.maplibregl) return fail('지도를 불러오지 못했습니다. 아래 목록의 네이버 버튼은 그대로 쓸 수 있습니다.');
  try {
    map = new maplibregl.Map({ container: 'map', style: await style(), center: [126.38, 33.36], zoom: 9.4, minZoom: 8, maxZoom: 17, dragRotate: false, pitchWithRotate: false, attributionControl: { compact: true }, cooperativeGestures: false, localIdeographFontFamily: '"Pretendard Variable",Pretendard,"Noto Sans KR","Malgun Gothic",sans-serif' });
  } catch (e) { return fail('이 브라우저에서는 지도를 그릴 수 없습니다. 크롬이나 삼성 인터넷으로 열어 주세요.'); }
  map.touchZoomRotate.disableRotation();
  if (!isPhone) map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), 'top-right');
  window.__map = map;
  const fold = () => { const a = $('.maplibregl-ctrl-attrib'); if (a) { a.classList.remove('maplibregl-compact-show'); a.removeAttribute('open'); } };
  map.once('load', fold); map.once('idle', fold);
  map.once('style.load', () => {
    const glyph = !!map.getStyle().glyphs, line = { 'line-cap': 'round', 'line-join': 'round' }, empty = { type: 'FeatureCollection', features: [] };
    ['legs', 'mids', 'names'].forEach(k => map.addSource(k, { type: 'geojson', data: empty }));
    map.addLayer({ id: 'case', type: 'line', source: 'legs', layout: line, paint: { 'line-color': '#fff', 'line-width': ['case', ['get', 'on'], 12, 8] } });
    map.addLayer({ id: 'legs', type: 'line', source: 'legs', layout: line, paint: { 'line-color': ['get', 'c'], 'line-width': ['case', ['get', 'on'], 7, 4], 'line-opacity': ['case', ['get', 'dim'], .5, 1] } });
    if (glyph) {
      map.addLayer({ id: 'names', type: 'symbol', source: 'names', layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Bold'], 'text-size': ['case', ['get', 'on'], 16, 14], 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': ['case', ['get', 'on'], 1.6, 1.35], 'text-justify': 'auto', 'text-max-width': 9, 'symbol-sort-key': ['case', ['get', 'on'], 0, ['get', 'i']] }, paint: { 'text-color': '#0E1820', 'text-halo-color': '#fff', 'text-halo-width': 2.2 } });
      map.addLayer({ id: 'mids', type: 'symbol', source: 'mids', layout: { 'text-field': ['get', 't'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'symbol-sort-key': 50 }, paint: { 'text-color': ['get', 'c'], 'text-halo-color': '#fff', 'text-halo-width': 2.4 } });
    }
    if (glyph) {   // 번호 핀 자리를 비워 두어 이름표가 핀 밑에 깔리지 않게 한다
      map.addImage('gap', { width: 30, height: 30, data: new Uint8Array(3600) });
      map.addLayer({ id: 'gap', type: 'symbol', source: 'names', layout: { 'icon-image': 'gap', 'icon-allow-overlap': true, 'icon-padding': 0 } });
    }
    ready = true; if (cur !== 'prep') drawMap(true);
  });
  new ResizeObserver(() => map.resize()).observe($('#mapbox'));
}
const mid = c => c[Math.floor(c.length / 2)];
function drawMap(fit) {
  if (!ready) return;
  const d = day(), col = d.color, home = L[0];
  const leg = L.filter(s => s.leg);
  map.getSource('legs').setData({ type: 'FeatureCollection', features: leg.map(s => ({ s, on: s.id === active })).sort((a, b) => a.on - b.on).map(({ s, on }) => ({ type: 'Feature', properties: { c: col, on, dim: !!active && !on }, geometry: { type: 'LineString', coordinates: R[s.leg] } })) });
  map.getSource('mids').setData({ type: 'FeatureCollection', features: leg.map(s => ({ type: 'Feature', properties: { t: s.drive + '분', c: col }, geometry: { type: 'Point', coordinates: mid(R[s.leg]) } })) });
  map.getSource('names').setData({ type: 'FeatureCollection', features: L.filter((s, i) => !s.home || i === 0).map((s, i) => ({ type: 'Feature', properties: { n: s.home ? '숙소' : s.n.replace(/ 픽업| 습지·휴게소| 비양도뷰 카페 · 노을| 선인장 군락/, m => m.startsWith(' 비양도') ? ' 카페' : ''), i, on: s.id === active }, geometry: { type: 'Point', coordinates: s.p } })) });
  pins.forEach(p => p.remove());
  pins = L.filter((s, i) => !s.home || i === 0).map(s => {
    const el = document.createElement('button'); el.type = 'button';
    const on = s.id === active || (s.home && L.some(x => x.home && x.id === active));
    el.className = 'pin' + (s.home ? ' home' : '') + (S.done[s.id] ? ' done' : '') + (on ? ' on' : '');
    el.style.setProperty('--c', col); el.style.zIndex = on ? 5 : 1; el.innerHTML = s.no || HOME; el.setAttribute('aria-label', s.n);
    el.addEventListener('click', ev => { ev.stopPropagation(); pick(s.id); });
    return new maplibregl.Marker({ element: el }).setLngLat(s.p).addTo(map);
  });
  if (fit) fitAll();
}
const box = cs => cs.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(cs[0], cs[0]));
const pad = all => { const b = $('#mapbox'); return b.clientWidth < 700 ? { top: 62, bottom: 30, left: all ? 62 : 40, right: all ? 92 : 70 } : { top: 80, bottom: 90, left: 90, right: 110 }; };
function fitAll() { if (ready) map.fitBounds(box(L.flatMap(s => s.leg ? R[s.leg] : [s.p])), { padding: pad(true), duration: calm ? 0 : 700 }); }
function focusMap() {
  if (!ready) return; drawMap(false);
  const s = L.find(x => x.id === active); if (!s) return;
  map.fitBounds(box(s.leg ? [...R[s.leg], s.p] : [s.p]), { padding: pad(), maxZoom: s.leg ? 14 : 12.5, duration: calm ? 0 : 800 });
}
$('#btnAll').addEventListener('click', () => { active = null; mark(); if (cur !== 'prep') { drawMap(true); } });
$('#btnBig').addEventListener('click', e => { const on = app.classList.toggle('big'); e.target.textContent = on ? '지도 작게' : '지도 크게'; e.target.setAttribute('aria-pressed', on); setTimeout(() => { map && map.resize(); active ? focusMap() : fitAll(); }, 280); });

/* ---------- 시작 ---------- */
const hash = location.hash.slice(1), today = T.days.find(d => d.date === now().date);
go(['d1', 'd2', 'prep'].includes(hash) ? hash : today ? today.id : 'd1');
initMap(); loadWx();
setInterval(() => { if (cur !== 'prep' && !document.hidden) { const n = $('.now'); if (n) { L = build(day()); n.outerHTML = nowHTML(day()); } } }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && W && Math.abs(now().min - W.at.min) > 60) loadWx(); });
})();
