// Pretend server, used only while config.js is empty. Nothing leaves the page.
window.createDemo = function () {
  const ago = min => new Date(Date.now() - min * 60000).toISOString();
  const peaks = n => Array.from({ length: n }, (_, i) => Math.round(25 + 70 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.37))));
  const people = {
    sana: { id: 'sana', username: 'sana_k', name: 'Sana Khan' },
    omar: { id: 'omar', username: 'omar.dev'.replace('.', '_'), name: 'Omar Farooq' },
    lina: { id: 'lina', username: 'lina', name: 'Lina Haddad' }
  };
  let me = null, handlers = {}, onUser = () => {};
  const media = new Map();
  const msg = (cid, sender_id, kind, min, extra) => ({ id: crypto.randomUUID(), conversation_id: cid, sender_id, kind, body: null, media_path: null, meta: {}, created_at: ago(min), read_at: ago(min), ...extra });

  function photo() {
    const c = document.createElement('canvas'); c.width = 900; c.height = 640;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 640);
    g.addColorStop(0, '#17336f'); g.addColorStop(.55, '#ff8a5c'); g.addColorStop(.56, '#1d4c8c'); g.addColorStop(1, '#0a1d42');
    x.fillStyle = g; x.fillRect(0, 0, 900, 640);
    x.fillStyle = '#ffe1b8'; x.beginPath(); x.arc(620, 330, 62, Math.PI, 0); x.fill();
    x.fillStyle = 'rgba(255,225,184,.5)';
    for (let i = 0; i < 9; i++) x.fillRect(570 - i * 5 + (i % 2) * 14, 372 + i * 26, 100 + i * 7, 5);
    return new Promise(r => c.toBlob(b => r(URL.createObjectURL(b)), 'image/jpeg', .9));
  }
  const store = {
    c1: { id: 'c1', other: people.sana, list: [
      msg('c1', 'sana', 'text', 64, { body: 'are you still coming to the beach later?' }),
      msg('c1', 'me', 'text', 61, { body: 'yes! leaving around 5' }),
      msg('c1', 'sana', 'image', 22, { media_path: 'photo', meta: { w: 900, h: 640 } }),
      msg('c1', 'sana', 'text', 21, { body: 'hurry up, you are missing this' }),
      msg('c1', 'me', 'voice', 9, { media_path: 'voice', meta: { secs: 7, peaks: peaks(36) } }),
      msg('c1', 'sana', 'call', 4, { meta: { video: true, status: 'ended', secs: 252 } }) ] },
    c2: { id: 'c2', other: people.omar, list: [
      msg('c2', 'me', 'text', 200, { body: 'did the new build work?' }),
      msg('c2', 'omar', 'text', 180, { body: 'first try. call me when you can', read_at: null }) ] },
    c3: { id: 'c3', other: people.lina, list: [ msg('c3', 'me', 'text', 1500, { body: 'happy birthday!' }) ] }
  };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const mine = m => ({ ...m, sender_id: m.sender_id === 'me' ? me.id : m.sender_id });
  let signedIn = false;

  return {
    demo: true,
    async start(cb) { onUser = cb; cb(null); },
    async google() { await wait(400); signedIn = true; onUser('me'); },
    async sendCode() { await wait(500); },
    async verify(_e, code) { await wait(400); if (!/^\d{6}$/.test(code)) throw new Error('invalid'); signedIn = true; onUser('me'); },
    async signOut() { me = null; signedIn = false; onUser(null); },
    async me() { return me; },
    async usernameFree(u) { await wait(200); return !Object.values(people).some(p => p.username === u); },
    async createProfile(username, name) { me = { id: 'me', username, name }; return me; },
    async chats() {
      return Object.values(store).map(c => {
        const list = c.list.map(mine), last = list[list.length - 1] || null;
        return { id: c.id, other: c.other, last, unread: list.filter(m => m.sender_id !== me.id && !m.read_at).length, last_at: last ? last.created_at : ago(0) };
      }).sort((a, b) => b.last_at.localeCompare(a.last_at));
    },
    async startChat(u) { const c = Object.values(store).find(c => c.other.username === u); if (!c) throw new Error('not_found'); return c.id; },
    async messages(cid, before) { return before ? [] : store[cid].list.map(mine); },
    async send(cid, m) {
      await wait(250);
      const row = msg(cid, 'me', m.kind, 0, { id: m.id, body: m.body || null, meta: m.meta || {}, read_at: null });
      if (m.blob) { row.media_path = 'up-' + m.id; media.set(row.media_path, URL.createObjectURL(m.blob)); }
      store[cid].list.push(row);
      setTimeout(() => { row.read_at = ago(0); handlers.onRead && handlers.onRead(mine(row)); }, 900);
      if (m.kind === 'text') setTimeout(() => {
        const r = msg(cid, store[cid].other.id, 'text', 0, { body: 'This is the demo, so I can only say this.', read_at: null });
        store[cid].list.push(r); handlers.onMessage && handlers.onMessage(r);
      }, 1800);
      return mine(row);
    },
    async mediaUrl(p) { if (p === 'photo' && !media.has(p)) media.set(p, await photo()); return media.get(p) || null; },
    async markRead(cid) { store[cid].list.forEach(m => { if (m.sender_id !== 'me') m.read_at = m.read_at || ago(0); }); },
    async signal() {}, async recentSignals() { return []; }, async iceServers() { return []; },
    listen(h) { handlers = h; }
  };
};
