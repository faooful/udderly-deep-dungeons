// The code store for Udderworld: keeps a hero's save for seven days under a short code, so a player can move it to another device.
//   POST /        body: a save code from the game   ->  {"code":"K7QF2MTX","days":7}
//   GET  /K7QF2MTX                                  ->  the save code
// It keeps the save, its short code and the day it runs out. Nothing about who sent it.
const LETTERS = '23456789CDFGHJKLMNPQRTVWXY', DAYS = 7, MOST = 60000; // no look-alikes, and no vowels, so no words
const SAVE = /^LANTERN[01]\.[\w-]+\.[0-9a-z]+$/, SHORT = new RegExp(`^[${LETTERS}]{8}$`);
const TABLE = ['CREATE TABLE IF NOT EXISTS saves (code TEXT PRIMARY KEY, save TEXT NOT NULL, till INTEGER NOT NULL)', 'CREATE INDEX IF NOT EXISTS saves_till ON saves (till)'];
const pick = () => { let s = ''; while (s.length < 8) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 234 && s.length < 8) s += LETTERS[b % 26]; return s; }; // 234 = 9 x 26, so every letter is equally likely
let ready;

export default {
  async fetch(req, env) {
    const from = req.headers.get('origin'), known = env.SITES.split(' ').includes(from);
    const head = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', vary: 'origin', ...(known ? { 'access-control-allow-origin': from } : {}) };
    const say = (status, body, type = 'text/plain;charset=utf-8') => new Response(body, { status, headers: { ...head, 'content-type': type } });
    const who = req.headers.get('cf-connecting-ip') || 'unknown', url = new URL(req.url), code = url.pathname.slice(1);
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...head, 'access-control-allow-methods': 'GET, POST', 'access-control-max-age': '86400' } });
      if (req.method === 'GET' && !code) return say(200, 'The Udderworld code store is running.');
      if (req.method === 'GET' && !SHORT.test(code)) return say(404, 'No such code.');
      if (req.method !== 'GET' && (req.method !== 'POST' || code)) return say(405, 'Not here.');
      if (req.method === 'POST' && !known) return say(403, 'Only the game can save here.');
      if (!(await (req.method === 'GET' ? env.READS : env.WRITES).limit({ key: who })).success) return say(429, 'Too many tries. Wait a minute.');
      await (ready ||= env.DB.batch(TABLE.map(q => env.DB.prepare(q))).catch(e => { ready = null; throw e; }));
      const now = Date.now();
      if (req.method === 'GET') { const row = await env.DB.prepare('SELECT save FROM saves WHERE code = ? AND till > ?').bind(code, now).first(); return row ? say(200, row.save) : say(404, 'No such code.'); }
      if (+req.headers.get('content-length') > MOST) return say(413, 'Too big.');
      const save = await req.text(); if (save.length > MOST) return say(413, 'Too big.'); if (!SAVE.test(save)) return say(400, 'Not a save.');
      for (let i = 0; i < 4; i++) {
        const c = pick(), [, put] = await env.DB.batch([env.DB.prepare('DELETE FROM saves WHERE till <= ?').bind(now), env.DB.prepare('INSERT OR IGNORE INTO saves (code, save, till) VALUES (?, ?, ?)').bind(c, save, now + DAYS * 864e5)]);
        if (put.meta.changes) return say(200, JSON.stringify({ code: c, days: DAYS }), 'application/json');
      }
      return say(500, 'Try again.');
    } catch (e) { console.error(e); return say(500, 'The store had a problem. Try again.'); }
  },
};
