(() => {
  const cfg = window.VAPOR || {};
  const api = window.__backend || (cfg.url && cfg.anonKey ? window.createBackend(cfg) : window.createDemo());
  const $ = s => document.querySelector(s);
  const S = { me: null, chats: [], chat: null, msgs: [], older: false };

  // ---------- small helpers ----------
  // Text always goes in as text, never as HTML, so a message can't run code.
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...kids.flat().filter(k => k != null && k !== false));
    return el;
  }
  const ICONS = {
    phone: 'M6 3h3l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3Z',
    video: 'M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2ZM16 10.500l6-3.500v10l-6-3.500',
    image: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 16l5-5 4 4 3-3 6 6M15.500 8.500h.01',
    mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM5 11a7 7 0 0 0 14 0M12 18v3',
    send: 'M12 20V5M5 12l7-7 7 7', back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18',
    play: 'M8 5l11 7-11 7Z', pause: 'M8 5v14M16 5v14', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    out: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9', theme: 'M20 14A8.500 8.500 0 0 1 10 4a8.500 8.500 0 1 0 10 10Z', slash: 'M4 4l16 16'
  };
  function icon(name, off) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true');
    for (const n of off ? [name, 'slash'] : [name]) {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[n]); s.append(p);
    }
    return s;
  }
  const iconBtn = (name, label, onclick, cls = '') => h('button', { type: 'button', class: 'ib ' + cls, 'aria-label': label, title: label, onclick }, icon(name));
  const TINTS = ['#2f6bff', '#e2603f', '#0e8fb8', '#b9770e', '#5a62d8', '#c2466f'];
  const tint = u => TINTS[[...u].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
  const avatar = (p, cls = '') => h('span', { class: 'av ' + cls, style: 'background:' + tint(p.username), 'aria-hidden': 'true' },
    p.name.trim().split(/\s+/).slice(0, 2).map(w => [...w][0]).join('').toUpperCase());
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const time = d => new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  function day(d) {
    const a = new Date(d), b = new Date(), diff = Math.round((new Date(b.toDateString()) - new Date(a.toDateString())) / 864e5);
    return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : a.toLocaleDateString([], { weekday: diff < 7 ? 'long' : undefined, day: diff < 7 ? undefined : 'numeric', month: diff < 7 ? undefined : 'short' });
  }
  let toastT;
  function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3800); }
  const mediaFail = (e, what) => toast(e && e.name === 'NotAllowedError' ? `Allow ${what} access in your browser to do this.` : `Couldn't find a working ${what}.`);
  function callText(m) {
    const kind = m.meta.video ? 'Video call' : 'Voice call', out = m.sender_id === S.me.id;
    return { ended: `${kind}, ${clock(m.meta.secs || 0)}`, missed: out ? `${kind}, no answer` : `Missed ${kind.toLowerCase()}`, declined: `${kind} declined`, busy: `${kind}, line was busy`, failed: `${kind} couldn't connect` }[m.meta.status] || kind;
  }
  const preview = m => !m ? 'Say hello' : (m.sender_id === S.me.id && m.kind !== 'call' ? 'You: ' : '') + (m.kind === 'text' ? m.body : m.kind === 'image' ? 'Photo' : m.kind === 'voice' ? 'Voice note' : callText(m));

  // ---------- theme ----------
  function setTheme(t) { document.documentElement.dataset.theme = t; try { localStorage.setItem('vapor-theme', t); } catch {} }
  let saved; try { saved = localStorage.getItem('vapor-theme'); } catch {}
  setTheme(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

  // ---------- sign in ----------
  const show = id => ['auth', 'app'].forEach(x => { $('#' + x).hidden = x !== id; });
  function authStep(...kids) { const f = $('#authStep'); f.replaceChildren(...kids.filter(Boolean)); const i = f.querySelector('input'); if (i) i.focus(); }
  function form(onSubmit, ...kids) {
    const err = h('p', { class: 'err', role: 'alert' });
    const f = h('form', { novalidate: true, onsubmit: async e => {
      e.preventDefault(); if (f.dataset.busy) return; f.dataset.busy = 1; err.textContent = '';
      const btn = f.querySelector('.primary'); btn.disabled = true;
      try { await onSubmit(f); } catch (x) { err.textContent = x.show || 'Something went wrong. Check your connection and try again.'; }
      delete f.dataset.busy; btn.disabled = false;
    } }, ...kids, err);
    return f;
  }
  const say = show => Object.assign(new Error(show), { show });

  function stepEmail() {
    authStep(
      h('h1', {}, 'VaporChat'),
      h('p', { class: 'lead' }, 'Free messages, photos, voice notes and calls. Pick a username and find your friends.'),
      h('button', { class: 'google', type: 'button', onclick: async () => { try { await api.google(); } catch { toast("Google sign-in didn't open. Try again."); } } },
        h('span', { class: 'g', 'aria-hidden': 'true' }, 'G'), 'Continue with Google'),
      h('div', { class: 'or' }, 'or use your email'),
      form(async f => {
        const email = f.email.value.trim().toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(email)) throw say('Enter a full email address, like name@gmail.com.');
        try { await api.sendCode(email); } catch (x) { throw say(x.status === 429 ? 'Too many codes sent. Wait a minute and try again.' : "We couldn't send the code. Check the address and try again."); }
        stepCode(email);
      }, h('label', { for: 'email' }, 'Email'), h('input', { id: 'email', name: 'email', type: 'email', autocomplete: 'email', placeholder: 'name@gmail.com' }),
        h('button', { class: 'primary' }, 'Email me a code')),
      api.demo && h('p', { class: 'hint' }, 'Demo: any email works, and nothing is sent.'));
  }
  function stepCode(email) {
    const resend = h('button', { type: 'button', class: 'link', onclick: async () => {
      resend.disabled = true;
      try { await api.sendCode(email); toast('New code sent.'); } catch { toast('Wait a minute before asking for another code.'); }
      setTimeout(() => { resend.disabled = false; }, 60000);
    } }, 'Send a new code');
    authStep(
      h('h1', {}, 'Check your email'),
      h('p', { class: 'lead' }, 'We sent a code to ', h('b', {}, email), '.'),
      form(async f => {
        const code = f.code.value.replace(/\D/g, '');
        if (code.length < 6) throw say('Enter the whole code from the email.');
        try { await api.verify(email, code); } catch { throw say("That code didn't work. Check it, or send a new one."); }
      }, h('label', { for: 'code' }, 'Code'), h('input', { id: 'code', name: 'code', class: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 14 }),
        h('button', { class: 'primary' }, 'Verify')),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'link', onclick: stepEmail }, 'Change email'), resend),
      api.demo && h('p', { class: 'hint' }, 'Demo: type any 6 digits.'));
  }
  function stepUsername() {
    const status = h('p', { class: 'hint', 'aria-live': 'polite' }, '3 to 20 letters, numbers or underscores.');
    let t, n = 0;
    const check = e => {
      const u = e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20), k = ++n;
      clearTimeout(t); status.className = 'hint';
      if (u.length < 3) { status.textContent = '3 to 20 letters, numbers or underscores.'; return; }
      t = setTimeout(async () => { try { const ok = await api.usernameFree(u); if (k !== n) return; status.textContent = ok ? `@${u} is available.` : `@${u} is taken.`; status.className = 'hint ' + (ok ? 'ok' : 'bad'); } catch {} }, 300);
    };
    authStep(
      h('h1', {}, 'Pick your username'),
      h('p', { class: 'lead' }, 'This is how people find you. Your email stays private.'),
      form(async f => {
        const u = f.username.value, name = f.name_.value.trim();
        if (u.length < 3) throw say('Usernames need at least 3 characters.');
        if (!name) throw say('Add your name so friends recognise you.');
        try { S.me = await api.createProfile(u, name); } catch (x) { throw say(x.code === '23505' ? `@${u} was just taken. Try another.` : "Couldn't save that. Try again."); }
        await enter();
      }, h('label', { for: 'un' }, 'Username'), h('div', { class: 'at' }, h('span', {}, '@'), h('input', { id: 'un', name: 'username', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', oninput: check })), status,
        h('label', { for: 'nm' }, 'Name'), h('input', { id: 'nm', name: 'name_', autocomplete: 'name', maxlength: 40 }),
        h('button', { class: 'primary' }, 'Start chatting')),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'link', onclick: () => api.signOut() }, 'Use a different account')));
  }

  async function onUser(uid) {
    if (!uid) { if (call) hangUp('ended', true); Object.assign(S, { me: null, chats: [], chat: null, msgs: [] }); document.body.classList.remove('open'); show('auth'); stepEmail(); return; }
    try { S.me = await api.me(); } catch { toast("Couldn't load your account. Reload the page."); return; }
    if (S.me) enter(); else { show('auth'); stepUsername(); }
  }
  async function enter() {
    show('app');
    $('#mine').replaceChildren(avatar(S.me), h('div', { class: 'who' }, h('b', {}, S.me.name), h('span', {}, '@' + S.me.username)),
      iconBtn('theme', 'Switch light or dark', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')),
      iconBtn('out', 'Sign out', () => api.signOut()));
    renderChat();
    api.listen({ onMessage, onRead, onSignal, onReady: sync });
    await loadChats();
  }
  async function sync() {
    await loadChats();
    if (S.chat) { const id = S.chat.id, rows = await api.messages(id).catch(() => null); if (rows && S.chat && S.chat.id === id) { rows.forEach(upsert); renderMsgs(); } }
    for (const s of await api.recentSignals().catch(() => [])) onSignal(s);
  }

  // ---------- chat list ----------
  async function loadChats() {
    try { S.chats = await api.chats(); } catch { toast("Couldn't load your chats. Check your connection."); return; }
    if (S.chat) { S.chat = S.chats.find(c => c.id === S.chat.id) || S.chat; if (!document.hidden) S.chat.unread = 0; }
    renderList();
  }
  function renderList() {
    const q = $('#find').value.trim().toLowerCase().replace(/^@/, '');
    const list = S.chats.filter(c => !q || c.other.username.includes(q) || c.other.name.toLowerCase().includes(q));
    const n = S.chats.reduce((a, c) => a + Number(c.unread), 0);
    document.title = (n ? `(${n}) ` : '') + 'VaporChat';
    const rows = list.map(c => h('button', { type: 'button', class: 'chat' + (S.chat && S.chat.id === c.id ? ' on' : '') + (Number(c.unread) ? ' new' : ''), onclick: () => openChat(c) },
      avatar(c.other), h('span', { class: 'who' }, h('b', {}, c.other.name), h('span', {}, preview(c.last))),
      h('span', { class: 'end' }, h('time', {}, c.last ? (day(c.last.created_at) === 'Today' ? time(c.last.created_at) : day(c.last.created_at)) : ''), Number(c.unread) ? h('i', { 'aria-label': c.unread + ' unread' }, String(c.unread)) : '')));
    if (/^[a-z0-9_]{3,20}$/.test(q) && q !== S.me.username && !S.chats.some(c => c.other.username === q))
      rows.push(h('button', { type: 'button', class: 'chat add', onclick: () => addChat(q) }, h('span', { class: 'av plus' }, icon('plus')), h('span', { class: 'who' }, h('b', {}, '@' + q), h('span', {}, 'Start a new chat'))));
    if (!rows.length) rows.push(h('p', { class: 'none' }, q ? 'No match. Type their full username to start a chat.' : 'No chats yet. Type a friend\'s username above to start one.'));
    $('#chats').replaceChildren(...rows);
  }
  async function addChat(u) {
    try { const id = await api.startChat(u); $('#find').value = ''; await loadChats(); const c = S.chats.find(c => c.id === id); if (c) openChat(c); }
    catch (x) { toast(/not_found/.test(x.message) ? `Nobody is using @${u}.` : "Couldn't start that chat. Try again."); }
  }

  // ---------- conversation ----------
  async function openChat(c) {
    if (rec) stopRec(false);
    S.chat = c; S.msgs = []; S.older = false; c.unread = 0;
    document.body.classList.add('open'); renderChat(); renderList();
    try {
      const rows = await api.messages(c.id);
      if (S.chat !== c && (!S.chat || S.chat.id !== c.id)) return;
      rows.forEach(upsert); S.older = rows.length === 50; renderMsgs(true); api.markRead(c.id).catch(() => {});
    } catch { toast("Couldn't load messages. Check your connection."); }
  }
  function closeChat() { if (rec) stopRec(false); S.chat = null; document.body.classList.remove('open'); renderChat(); renderList(); }
  function renderChat() {
    const c = S.chat, el = $('#chat');
    if (!c) { el.replaceChildren(h('div', { class: 'blank' }, h('img', { src: $('#mark').src, alt: '' }), h('p', {}, 'Pick a chat, or type a username to start one.'))); return; }
    el.replaceChildren(
      h('header', {}, iconBtn('back', 'Back to chats', closeChat, 'back'), avatar(c.other), h('div', { class: 'who' }, h('b', {}, c.other.name), h('span', {}, '@' + c.other.username)),
        iconBtn('phone', 'Voice call', () => startCall(false)), iconBtn('video', 'Video call', () => startCall(true))),
      h('div', { id: 'msgs', onscroll: loadOlder }), h('div', { id: 'bar' }));
    renderBar();
  }
  function upsert(m) {
    const i = S.msgs.findIndex(x => x.id === m.id);
    if (i >= 0) S.msgs[i] = m; else S.msgs.push(m);
    S.msgs.sort((a, b) => a.created_at.localeCompare(b.created_at));
  }
  function renderMsgs(jump) {
    const box = $('#msgs'); if (!box) return;
    const near = jump || box.scrollHeight - box.scrollTop - box.clientHeight < 140;
    const top = box.scrollTop, height = box.scrollHeight, out = [];
    S.msgs.forEach((m, i) => {
      const prev = S.msgs[i - 1], d = day(m.created_at);
      if (!prev || day(prev.created_at) !== d) out.push(h('div', { class: 'day' }, d));
      out.push(bubble(m, prev && prev.sender_id === m.sender_id && prev.kind !== 'call' && day(prev.created_at) === d && new Date(m.created_at) - new Date(prev.created_at) < 3e5));
    });
    if (!out.length) out.push(h('p', { class: 'none' }, `This is the start of your chat with ${S.chat.other.name}.`));
    box.replaceChildren(...out);
    box.scrollTop = near ? box.scrollHeight : renderMsgs.keep ? box.scrollHeight - height + top : top;
  }
  function bubble(m, joined) {
    const own = m.sender_id === S.me.id;
    if (m.kind === 'call') {
      return h('div', { class: 'callrow' + (m.meta.status === 'ended' ? '' : ' miss') }, icon(m.meta.video ? 'video' : 'phone'), callText(m), h('time', {}, time(m.created_at)));
    }
    const state = m.failed ? h('button', { type: 'button', class: 'retry', onclick: () => push(m) }, 'Not sent. Try again') : h('time', {}, own ? (m.pending ? 'Sending' : (m.read_at ? 'Seen ' : 'Sent ') + time(m.created_at)) : time(m.created_at));
    let body;
    if (m.kind === 'image') body = imageView(m); else if (m.kind === 'voice') body = voiceView(m); else body = h('p', {}, m.body);
    return h('div', { class: `msg ${own ? 'own' : ''} ${m.kind} ${joined ? 'joined' : ''}` }, h('div', { class: 'b' }, body), state);
  }
  const src = m => m.blob ? Promise.resolve(m.local || (m.local = URL.createObjectURL(m.blob))) : api.mediaUrl(m.media_path);
  function imageView(m) {
    const w = m.meta.w || 4, ht = m.meta.h || 3;
    const img = h('img', { alt: 'Photo', style: `aspect-ratio:${+w}/${+ht}` });
    const b = h('button', { type: 'button', class: 'pic', 'aria-label': 'Open photo', onclick: () => { if (!img.src) return; $('#viewer img').src = img.src; $('#viewer').showModal(); } }, img);
    src(m).then(u => { if (u) img.src = u; }).catch(() => b.classList.add('gone'));
    return b;
  }
  let playing = null;
  function voiceView(m) {
    const p = Array.isArray(m.meta.peaks) && m.meta.peaks.length ? m.meta.peaks.slice(0, 60) : Array(36).fill(30), secs = +m.meta.secs || 0;
    const bars = p.map(v => h('i', { style: `height:${Math.max(10, Math.min(100, +v || 10))}%` })), t = h('span', { class: 'len' }, clock(secs));
    const a = playing && playing.id === m.id ? playing.a : new Audio();
    const btn = h('button', { type: 'button', class: 'play', 'aria-label': 'Play voice note' }, icon('play'));
    const draw = () => {
      const f = secs ? a.currentTime / secs : 0; bars.forEach((b, i) => b.classList.toggle('done', i / bars.length < f));
      t.textContent = clock(a.currentTime || secs); btn.replaceChildren(icon(a.paused ? 'play' : 'pause')); btn.setAttribute('aria-label', a.paused ? 'Play voice note' : 'Pause voice note');
    };
    a.ontimeupdate = a.onpause = a.onplay = draw; a.onended = () => { a.currentTime = 0; draw(); };
    btn.onclick = async () => {
      if (!a.paused) return a.pause();
      if (playing && playing.a !== a) playing.a.pause();
      try { if (!a.src) { const u = await src(m); if (!u) return toast('Voice notes in the demo chat have no sound. Record your own to hear it.'); a.src = u; } playing = { id: m.id, a }; await a.play(); } catch { toast("Couldn't play this voice note."); }
    };
    draw();
    return h('div', { class: 'vn' }, btn, h('div', { class: 'bars', 'aria-hidden': 'true' }, bars), t);
  }
  let loadingOld = false;
  async function loadOlder(e) {
    if (e.target.scrollTop > 60 || !S.older || loadingOld || !S.msgs.length) return;
    loadingOld = true; const id = S.chat.id;
    try { const rows = await api.messages(id, S.msgs[0].created_at); if (S.chat && S.chat.id === id) { S.older = rows.length === 50; rows.forEach(upsert); renderMsgs.keep = true; renderMsgs(); renderMsgs.keep = false; } } catch {}
    loadingOld = false;
  }

  // ---------- sending ----------
  async function push(m) {
    const chat = S.chats.find(c => c.id === m.conversation_id);
    m.failed = false; m.pending = true; if (S.chat && S.chat.id === m.conversation_id) { upsert(m); renderMsgs(true); }
    try {
      const row = await api.send(m.conversation_id, m);
      if (S.chat && S.chat.id === row.conversation_id) { upsert(row); renderMsgs(); }
      if (chat) { chat.last = row; chat.last_at = row.created_at; S.chats.sort((a, b) => b.last_at.localeCompare(a.last_at)); renderList(); }
    } catch { m.pending = false; m.failed = true; if (S.chat && S.chat.id === m.conversation_id) renderMsgs(); }
  }
  const draft = (kind, extra) => ({ id: crypto.randomUUID(), conversation_id: S.chat.id, sender_id: S.me.id, kind, meta: {}, created_at: new Date().toISOString(), ...extra });

  function renderBar() {
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: async e => { const fs = [...e.target.files]; e.target.value = ''; for (const f of fs) await sendPhoto(f); } });
    const go = () => { const v = ta.value.trim(); if (!v) return; ta.value = ''; size(); push(draft('text', { body: v })); };
    const size = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; const has = !!ta.value.trim(); main.replaceChildren(icon(has ? 'send' : 'mic')); main.setAttribute('aria-label', has ? 'Send' : 'Record a voice note'); main.title = has ? 'Send' : 'Record a voice note'; };
    const ta = h('textarea', { rows: 1, maxlength: 4000, placeholder: 'Message', 'aria-label': 'Message', oninput: () => size(),
      onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); go(); } },
      onpaste: e => { const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); sendPhoto(f); } } });
    const main = h('button', { type: 'button', class: 'main', onclick: () => ta.value.trim() ? go() : startRec() });
    $('#bar').replaceChildren(file, iconBtn('image', 'Send photos', () => file.click()), ta, main); size();
    if (matchMedia('(pointer:fine)').matches) ta.focus();
  }
  async function sendPhoto(f) {
    if (!S.chat) return; const chat = S.chat;
    try {
      const bmp = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .82));
      await push({ ...draft('image', { blob, meta: { w: c.width, h: c.height } }), conversation_id: chat.id });
    } catch { toast("That file can't be opened as a photo."); }
  }

  let rec = null;
  async function startRec() {
    if (rec || call) return;
    if (!window.MediaRecorder || !navigator.mediaDevices) return toast("This browser can't record voice notes.");
    const chat = S.chat; let stream; rec = { chat };
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { rec = null; return mediaFail(e, 'microphone'); }
    if (S.chat !== chat && (!S.chat || S.chat.id !== chat.id)) { stream.getTracks().forEach(t => t.stop()); rec = null; return; }
    const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t));
    const mr = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 32000 }), parts = [], began = Date.now();
    mr.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    const label = h('span', { class: 'rt', role: 'timer' }, '0:00');
    const tick = setInterval(() => { const s = (Date.now() - began) / 1000; label.textContent = clock(s); if (s >= 300) stopRec(true); }, 250);
    mr.onstop = async () => {
      clearInterval(tick); stream.getTracks().forEach(t => t.stop());
      const r = rec, secs = (Date.now() - began) / 1000; rec = null; if (S.chat && $('#bar')) renderBar();
      if (!r.keep) return; if (secs < .7) return toast('Too short. Record for a little longer.');
      const blob = new Blob(parts, { type: mr.mimeType || type });
      push({ ...draft('voice', { blob, meta: { secs: Math.round(secs * 10) / 10, peaks: await peaks(blob) } }), conversation_id: chat.id });
    };
    Object.assign(rec, { mr }); mr.start(1000);
    $('#bar').replaceChildren(iconBtn('trash', 'Delete recording', () => stopRec(false)), h('div', { class: 'recording' }, h('i', {}), 'Recording', label), h('button', { type: 'button', class: 'main', 'aria-label': 'Send voice note', title: 'Send voice note', onclick: () => stopRec(true) }, icon('send')));
  }
  function stopRec(keep) { if (rec && rec.mr && rec.mr.state !== 'inactive') { rec.keep = keep; rec.mr.stop(); } }
  async function peaks(blob) {
    const N = 36, ac = new (window.AudioContext || window.webkitAudioContext)();
    try {
      const d = (await ac.decodeAudioData(await blob.arrayBuffer())).getChannelData(0), n = Math.max(1, Math.floor(d.length / N)), out = [];
      for (let i = 0; i < N; i++) { let m = 0; for (let j = i * n; j < (i + 1) * n; j += 8) m = Math.max(m, Math.abs(d[j] || 0)); out.push(m); }
      const top = Math.max(...out, .01); return out.map(v => Math.round(v / top * 100));
    } catch { return []; } finally { ac.close(); }
  }

  // ---------- live updates ----------
  function onMessage(m) {
    const c = S.chats.find(c => c.id === m.conversation_id); if (!c) return void loadChats();
    const here = S.chat && S.chat.id === c.id;
    if (!c.last || m.created_at >= c.last.created_at) { c.last = m; c.last_at = m.created_at; }
    if (here && !S.msgs.some(x => x.id === m.id && x.pending)) { upsert(m); renderMsgs(); }
    if (m.sender_id !== S.me.id) { if (here && !document.hidden) api.markRead(c.id).catch(() => {}); else c.unread = Number(c.unread) + 1; }
    S.chats.sort((a, b) => b.last_at.localeCompare(a.last_at)); renderList();
  }
  function onRead(m) { if (S.chat && S.chat.id === m.conversation_id && S.msgs.some(x => x.id === m.id)) { upsert(m); renderMsgs(); } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.chat && Number(S.chat.unread)) { S.chat.unread = 0; api.markRead(S.chat.id).catch(() => {}); renderList(); } });

  // ---------- calls ----------
  let call = null; const doneCalls = new Set();
  const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('vapor-calls') : null;
  if (tabs) tabs.onmessage = e => { if (call && call.role === 'in' && !call.pc && call.id === e.data) cleanUp(); };

  const ring = { start(incoming) {
    this.stop(); try { const ac = this.ac = new (window.AudioContext || window.webkitAudioContext)();
      const beep = () => [0, .22].forEach(at => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = incoming ? 660 + at * 700 : 440; g.gain.setValueAtTime(.0001, ac.currentTime + at); g.gain.exponentialRampToValueAtTime(incoming ? .16 : .05, ac.currentTime + at + .03); g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime + at + .2); o.connect(g).connect(ac.destination); o.start(ac.currentTime + at); o.stop(ac.currentTime + at + .22); });
      beep(); this.t = setInterval(beep, incoming ? 1600 : 2600); } catch {}
  }, stop() { clearInterval(this.t); if (this.ac) this.ac.close().catch(() => {}); this.ac = null; } };

  const tell = (c, type, data = {}) => api.signal(c.chat.id, c.chat.other.id, type, { call: c.id, ...data });
  const getMedia = video => navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: video ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false });

  async function makePeer(c) {
    const pc = c.pc = new RTCPeerConnection({ iceServers: await api.iceServers() });
    c.stream.getTracks().forEach(t => pc.addTrack(t, c.stream));
    pc.ontrack = e => { $('#remote').srcObject = e.streams[0]; };
    pc.onicecandidate = e => { if (e.candidate && call === c) tell(c, 'ice', { c: e.candidate.toJSON() }).catch(() => {}); };
    pc.onconnectionstatechange = () => {
      if (call !== c) return; const s = pc.connectionState; clearTimeout(c.lost);
      if (s === 'connected') { clearTimeout(c.timer); ring.stop(); if (!c.since) c.since = Date.now(); setCall('live'); }
      else if (s === 'failed') { toast(c.since ? 'The call dropped.' : "Couldn't connect. One of you may be on a network that blocks calls."); hangUp(c.since ? 'ended' : 'failed'); }
      else if (s === 'disconnected') { $('#cs').textContent = 'Reconnecting'; c.lost = setTimeout(() => call === c && hangUp('ended'), 15000); }
    };
  }
  async function flush(c) { for (const x of c.queue.splice(0)) await c.pc.addIceCandidate(x).catch(() => {}); }

  async function startCall(video) {
    if (call || rec || !S.chat) return;
    if (!navigator.mediaDevices) return toast("This browser can't make calls.");
    const c = call = { id: crypto.randomUUID(), chat: S.chat, video, role: 'out', queue: [] };
    setCall('Calling');
    try { c.stream = await getMedia(video); } catch (e) {
      if (api.demo) c.stream = new MediaStream(); else { cleanUp(); return mediaFail(e, video ? 'camera and microphone' : 'microphone'); }
    }
    if (call !== c) return c.stream.getTracks().forEach(t => t.stop());
    $('#local').srcObject = c.stream; ring.start(false);
    if (api.demo) { c.timer = setTimeout(() => { if (call === c) { ring.stop(); c.since = Date.now(); setCall('live'); } }, 2500); return; }
    c.timer = setTimeout(() => call === c && hangUp('missed'), 40000);
    try { await makePeer(c); const offer = await c.pc.createOffer(); await tell(c, 'offer', { sdp: offer, video }); c.told = true; await c.pc.setLocalDescription(offer); }
    catch { if (call === c) { toast("Couldn't start the call. Check your connection."); cleanUp(); } }
  }
  async function accept() {
    const c = call; if (!c || c.role !== 'in' || c.pc || c.answering) return; c.answering = true;
    clearTimeout(c.timer); ring.stop(); if (tabs) tabs.postMessage(c.id); setCall('Connecting');
    try { c.stream = await getMedia(c.video); } catch (e) { mediaFail(e, c.video ? 'camera and microphone' : 'microphone'); return decline(); }
    if (call !== c) return c.stream.getTracks().forEach(t => t.stop());
    $('#local').srcObject = c.stream;
    c.timer = setTimeout(() => call === c && !c.since && (toast("Couldn't connect the call."), hangUp('failed')), 25000);
    try { await makePeer(c); await c.pc.setRemoteDescription(c.offer); const a = await c.pc.createAnswer(); await tell(c, 'answer', { sdp: a }); await c.pc.setLocalDescription(a); await flush(c); }
    catch { if (call === c) { toast("Couldn't connect the call."); hangUp('failed'); } }
  }
  function decline() { const c = call; if (!c) return; tell(c, 'decline').catch(() => {}); if (tabs) tabs.postMessage(c.id); cleanUp(); }
  function log(c, status) { const secs = c.since ? Math.round((Date.now() - c.since) / 1000) : 0; push({ ...draftFor(c.chat.id), meta: { video: c.video, status, secs } }); }
  const draftFor = cid => ({ id: crypto.randomUUID(), conversation_id: cid, sender_id: S.me.id, kind: 'call', created_at: new Date().toISOString() });
  // The caller writes the call into the chat, so it only appears once.
  function hangUp(status = call && call.since ? 'ended' : 'missed', quiet) {
    const c = call; if (!c) return;
    if (c.role === 'in' && !c.pc) return decline();
    if (!api.demo && (c.told || c.role === 'in')) tell(c, 'end', { status }).catch(() => {});
    if (!quiet && c.role === 'out' && (c.told || api.demo)) log(c, status);
    cleanUp();
  }
  function cleanUp() {
    const c = call; call = null; if (!c) return; doneCalls.add(c.id); clearTimeout(c.timer); clearTimeout(c.lost); clearInterval(c.tick); ring.stop();
    if (c.pc) c.pc.close(); if (c.stream) c.stream.getTracks().forEach(t => t.stop());
    $('#remote').srcObject = $('#local').srcObject = null; $('#call').hidden = true;
  }
  async function onSignal(s) {
    const d = s.data || {}, c = call && call.id === d.call ? call : null;
    if (s.type === 'offer') {
      if (c || doneCalls.has(d.call) || Date.now() - new Date(s.created_at) > 60000) return;
      let chat = S.chats.find(x => x.id === s.conversation_id); if (!chat) { await loadChats(); chat = S.chats.find(x => x.id === s.conversation_id); } if (!chat) return;
      if (call || rec) return void api.signal(chat.id, s.sender_id, 'busy', { call: d.call }).catch(() => {});
      call = { id: d.call, chat, video: !!d.video, role: 'in', offer: d.sdp, queue: early.get(d.call) || [] };
      call.timer = setTimeout(cleanUp, 45000); setCall('ringing'); ring.start(true); return;
    }
    if (s.type === 'ice' && !c) { if (!doneCalls.has(d.call)) { early.set(d.call, [...(early.get(d.call) || []), d.c]); if (early.size > 5) early.delete(early.keys().next().value); } return; }
    if (['end', 'decline', 'busy'].includes(s.type)) {
      doneCalls.add(d.call); if (!c) return;
      if (c.role === 'out') { const st = s.type === 'decline' ? 'declined' : s.type === 'busy' ? 'busy' : c.since ? 'ended' : 'failed'; if (s.type !== 'end') toast(s.type === 'busy' ? `${c.chat.other.name} is on another call.` : `${c.chat.other.name} declined.`); log(c, st); }
      return cleanUp();
    }
    if (!c) return;
    if (s.type === 'ice') { if (c.pc && c.pc.remoteDescription) c.pc.addIceCandidate(d.c).catch(() => {}); else c.queue.push(d.c); }
    if (s.type === 'answer' && c.role === 'out' && c.pc && !c.answered) { c.answered = true; ring.stop(); clearTimeout(c.timer); setCall('Connecting'); c.timer = setTimeout(() => call === c && !c.since && hangUp('failed'), 25000); try { await c.pc.setRemoteDescription(d.sdp); await flush(c); } catch { if (call === c) hangUp('failed'); } }
  }
  const early = new Map();

  function setCall(state) {
    const c = call, el = $('#call'); el.hidden = false; el.dataset.video = c.video ? 1 : ''; el.dataset.live = state === 'live' ? 1 : ''; if (api.demo) el.dataset.demo = 1;
    $('#face').replaceChildren(avatar(c.chat.other, 'xl'), h('b', {}, c.chat.other.name));
    clearInterval(c.tick);
    if (state === 'live') { const f = () => { $('#cs').textContent = clock((Date.now() - c.since) / 1000); }; f(); c.tick = setInterval(f, 1000); }
    else $('#cs').textContent = state === 'ringing' ? (c.video ? 'Incoming video call' : 'Incoming voice call') : state;
    const flip = (kind, name, on, off) => { const t = () => c.stream && c.stream.getTracks().find(t => t.kind === kind); const b = iconBtn(name, on, () => { const k = t(); if (!k) return; k.enabled = !k.enabled; paint(); }); const paint = () => { const isOff = t() && !t().enabled; b.classList.toggle('off', !!isOff); b.replaceChildren(icon(name, isOff)); b.title = isOff ? off : on; b.setAttribute('aria-label', b.title); }; paint(); return b; };
    $('#cc').replaceChildren(...(state === 'ringing'
      ? [iconBtn('close', 'Decline', decline, 'end'), iconBtn(c.video ? 'video' : 'phone', 'Answer', accept, 'yes')]
      : [flip('audio', 'mic', 'Mute', 'Unmute'), c.video && flip('video', 'video', 'Turn camera off', 'Turn camera on'), iconBtn('close', 'End call', () => hangUp(), 'end')].filter(Boolean)));
  }
  addEventListener('pagehide', () => { if (call) hangUp(undefined, true); });

  for (const ev of ['loadeddata', 'emptied']) $('#local').addEventListener(ev, e => { $('#call').dataset.cam = ev === 'loadeddata' && e.target.srcObject ? 1 : ''; });

  // ---------- start ----------
  $('#find').addEventListener('input', renderList);
  $('#find').addEventListener('keydown', e => { if (e.key === 'Enter') { const b = $('#chats button'); if (b) b.click(); } });
  $('#viewer').addEventListener('click', () => $('#viewer').close());
  api.start(onUser).catch(() => toast("Couldn't reach the server. Reload the page."));
})();
