// The game's files are encrypted with the password (see build.mjs). This page turns the password into the key, unlocks
// the game page and puts it in this page's place. Its music is unlocked as the game asks for it.
(() => {
  const $ = i => document.getElementById(i), KEEP = 'udderly.door', say = t => { $('msg').textContent = t; };
  const hex = s => Uint8Array.from(s.match(/../g), x => parseInt(x, 16)), un = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const store = v => { try { v ? localStorage.setItem(KEEP, v) : localStorage.removeItem(KEEP); } catch {} };
  const get = async (u, onPart) => {
    const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw Error(`${u} ${r.status}`); if (!onPart || !r.body) return new Uint8Array(await r.arrayBuffer());
    const parts = [], rd = r.body.getReader(); let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); onPart(n += value.length); }
    const all = new Uint8Array(n); n = 0; for (const p of parts) { all.set(p, n); n += p.length; } return all;
  };
  const open = (key, d) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.subarray(0, 12) }, key, d.subarray(12));
  const lockOf = async () => JSON.parse(new TextDecoder().decode(await get('game/lock.json')));
  async function derive(pw, L) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw.trim().toLowerCase()), 'PBKDF2', false, ['deriveBits']); return un(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: hex(L.salt), iterations: L.rounds }, k, 256)); }
  async function enter(raw, L) {
    const key = await crypto.subtle.importKey('raw', hex(raw), 'AES-GCM', false, ['decrypt']);
    try { await open(key, hex(L.check)); } catch { return false; }
    store(raw); say('Lighting the lantern…');
    const d = await get(`game/page.bin?v=${L.v}`, n => say(`Lighting the lantern… ${Math.min(100, Math.round(n / L.size * 100))}%`)), html = new TextDecoder().decode(await open(key, d)), real = window.fetch.bind(window);
    window.fetch = async (u, o) => { const m = /^music\/([\w-]+)\.mp3$/.exec(u); if (!m) return real(u, o); return new Response(await open(key, await get(`game/${m[1]}.bin?v=${L.v}`)), { headers: { 'content-type': 'audio/mpeg' } }); };
    document.open(); document.write(html); document.close(); return true;
  }
  const busy = b => { $('go').disabled = b; };
  const fail = e => { console.error(e); busy(false); say('The game did not load. Check your connection and try again.'); };
  $('f').onsubmit = async e => { e.preventDefault(); busy(true); say('Trying the door…'); try { const L = await lockOf(); if (!await enter(await derive($('pw').value, L), L)) { busy(false); say('That is not the password. Check it and try again.'); $('pw').select(); } } catch (x) { fail(x); } };
  // someone who has been let in before goes straight through
  let old; try { old = localStorage.getItem(KEEP); } catch {}
  if (old) { busy(true); say('Opening the door…'); lockOf().then(L => enter(old, L)).then(ok => { if (!ok) { store(); busy(false); say('The password has changed. Type the new one.'); } }).catch(fail); } else if (matchMedia('(pointer:fine)').matches) $('pw').focus();
})();
