// Counts visits and play time on udder.world. No names, no save data, nothing typed by a player: only a random number per browser.
// It only watches window.game from outside, so the game itself never changes, and a fault here can't reach the game.
(() => {
  const KEY = 'phc_wSipHF2w4sbq2gVsVxebgwcaPpn4RgtDdmKh5aTRuABs', HOST = 'https://us.i.posthog.com', HOME = 'udder.world';
  const get = k => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
  const q = new URLSearchParams(location.search);
  if (q.has('dontcount')) put('udder.nocount', '1'); if (q.has('count')) put('udder.nocount', '');
  const line = document.querySelector('#counted'); // the line at the foot of the page, with its own switch
  const say = () => { if (!line) return; const off = get('udder.nocount') === '1'; line.querySelector('span').textContent = off ? 'Your visits aren\'t counted.' : 'We count visits and play time, never names.'; line.querySelector('button').textContent = off ? 'Count me' : 'Don\'t count me'; };
  if (line) { line.querySelector('button').onclick = () => { put('udder.nocount', get('udder.nocount') === '1' ? '' : '1'); say(); }; say(); }
  const off = () => get('udder.nocount') === '1' || navigator.globalPrivacyControl || navigator.doNotTrack === '1';
  if (navigator.webdriver && !window.countTest || location.hostname !== HOME && !window.countTest) return; // our own tests and copies of the page

  // ---------- who and which visit ----------
  const hex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');
  const uuid7 = t => { const h = t.toString(16).padStart(12, '0') + '7' + hex(2).slice(1) + '89ab'[crypto.getRandomValues(new Uint8Array(1))[0] & 3] + hex(8).slice(1); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`; };
  let me = null, back = false, visit = null;
  const who = () => { if (!me) { me = get('udder.visitor'); back = !!me; if (!me) put('udder.visitor', me = uuid7(Date.now())); } return me; };
  // a visit ends after half an hour of nothing, or after a day
  const session = t => { if (!visit) try { visit = JSON.parse(get('udder.visit')); } catch {} if (!visit?.id || t - visit.last > 18e5 || t - visit.at > 828e5) visit = { id: uuid7(t), at: t, from: from || '$direct', tags }; visit.last = t; put('udder.visit', JSON.stringify(visit)); return visit.id; };

  // ---------- sending ----------
  const ua = navigator.userAgent, phone = matchMedia('(pointer:coarse)').matches;
  const os = /iPhone|iPad|iPod/.test(ua) || /Mac/.test(ua) && navigator.maxTouchPoints > 1 ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac OS X' : /Linux|CrOS/.test(ua) ? 'Linux' : 'Other';
  const browser = /Edg\//.test(ua) ? 'Microsoft Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Other';
  let from = ''; try { from = new URL(document.referrer).hostname; } catch {} if (from === location.hostname) from = '';
  const tags = {}; for (const k of ['utm_source', 'utm_medium', 'utm_campaign']) if (q.get(k)) tags[k] = q.get(k).slice(0, 60);
  const send = (event, more = {}) => {
    if (off()) return; const t = Date.now(), id = who(), sid = session(t); // where a visit came from stays with it from page to page
    const body = JSON.stringify({ api_key: KEY, event, distinct_id: id, timestamp: new Date(t).toISOString(), properties: { $process_person_profile: false, $session_id: sid, $current_url: location.origin + location.pathname, $pathname: location.pathname, $host: location.hostname, $referring_domain: visit.from, $device_type: phone ? 'Mobile' : 'Desktop', $os: os, $browser: browser, $lib: 'udderworld', returning: back, ...visit.tags, ...more } });
    // sent as plain text, so the browser doesn't ask first and the last one still leaves when the page closes
    fetch(HOST + '/i/v0/e/', { method: 'POST', body, keepalive: true, credentials: 'omit' }).catch(() => {});
  };
  send('$pageview');
  if (!/play/.test(location.pathname)) return;

  // ---------- the game ----------
  const born = performance.now(), way = { adventure: 'story', speed: 'trial', daily: 'daily' }[q.get('way')] || '';
  let ready = 0, stuck = 0, oops = 0, h = null, was = {}, secs = 0, last = born, lively = born, px = 0;
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'touchmove']) addEventListener(e, () => { lively = performance.now(); }, { passive: true, capture: true });
  const look = () => ({ mode: { story: 'adventure', hard: 'hardcore', trial: 'speed run', daily: 'daily' }[h.mode] || 'adventure', floor: h.floor, deepest: h.maxFloor, level: h.lvl, weapon: h.eq?.weapon?.kind, calling: h.call?.k || 'none', trip: (h.lap || 0) + 1, hero_minutes: Math.round(h.time / 60) });
  const note = () => { was = { floor: h.maxFloor, deaths: h.deaths, won: h.won, call: h.call?.k, lap: h.lap || 0, boss: { ...h.done } }; };
  const flush = () => { const s = Math.round(secs); if (s < 1 || !h) return; secs = 0; send('playing', { seconds: s, ...look() }); };
  const turn = () => {
    const now = performance.now(), dt = Math.min(2, (now - last) / 1000), g = window.game?.g; last = now;
    if (!ready && window.ready) { ready = 1; send('game opened', { load_seconds: Math.round(now / 100) / 10, way }); }
    if (!ready) { if (!stuck && !document.hidden && now - born > 45000) { stuck = 1; send('game did not open', { webgl2: !!document.createElement('canvas').getContext('webgl2') }); } return; }
    if (window.game?.oops && !oops) { oops = 1; send('game error', { message: String(window.game.oops.message || window.game.oops).slice(0, 200), ...(h ? look() : {}) }); }
    const c = g?.h || null;
    if (c !== h) { if (h) flush(); h = c; secs = 0; if (h) { note(); const fresh = h.time < 10 && !h.maxFloor; if (fresh) was.floor = 0; send(fresh ? 'new hero' : 'hero continued', look()); } }
    if (!h) return;
    if (g.x !== px) { px = g.x; lively = now; } // a controller moves the hero without touching the page
    if (!document.hidden && now - lively < 120000) { secs += dt; if (secs >= 60) flush(); }
    if (h.maxFloor > was.floor) { was.floor = h.maxFloor; send('floor reached', look()); }
    for (const k in h.done) if (k[0] === 'b' && !was.boss[k]) { was.boss[k] = 1; send('boss beaten', { boss_floor: +k.slice(1), ...look() }); }
    if (h.call?.k && h.call.k !== was.call) { was.call = h.call.k; send('calling chosen', look()); }
    if (h.won && !was.won) { was.won = true; send('hollow king beaten', look()); }
    if ((h.lap || 0) > was.lap) { was.lap = h.lap; was.boss = { ...h.done }; send('went down again', look()); }
    if (h.deaths > was.deaths) { was.deaths = h.deaths; const b = g.boss; send('hero died', { boss: b && !b.dead && !b.asleep ? b.name || b.k : 'none', ...look() }); }
  };
  setInterval(() => { try { turn(); } catch {} }, 1000);
  const leave = () => { try { flush(); } catch {} }; addEventListener('pagehide', leave); document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });
})();
