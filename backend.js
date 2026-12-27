// Talks to Supabase. demo.js offers the same functions without a server.
window.createBackend = function (cfg) {
  const sb = window.supabase.createClient(cfg.url, cfg.anonKey);
  let uid = null, channel = null;
  const urls = new Map();
  const must = ({ data, error }) => { if (error) throw error; return data; };

  return {
    async start(onUser) {
      const { data } = await sb.auth.getSession();
      uid = data.session ? data.session.user.id : null;
      onUser(uid);
      sb.auth.onAuthStateChange((_e, s) => {
        const next = s ? s.user.id : null;
        // Deferred: Supabase calls made inside this callback can lock up.
        if (next !== uid) { uid = next; setTimeout(() => onUser(uid), 0); }
      });
    },
    google: async () => must(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } })),
    sendCode: async email => must(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })),
    verify: async (email, token) => must(await sb.auth.verifyOtp({ email, token, type: 'email' })),
    async signOut() { if (channel) await sb.removeChannel(channel); channel = null; urls.clear(); await sb.auth.signOut(); },

    me: async () => must(await sb.from('profiles').select('id,username,name').eq('id', uid).maybeSingle()),
    usernameFree: async u => must(await sb.rpc('username_free', { u })),
    createProfile: async (username, name) => must(await sb.from('profiles').insert({ id: uid, username, name }).select('id,username,name').single()),

    chats: async () => must(await sb.rpc('my_chats')),
    // Calls are saved as messages, so the list needs nothing extra on the server.
    calls: async ids => ids.length ? must(await sb.from('messages').select('*').eq('kind', 'call').in('conversation_id', ids.slice(0, 60)).order('created_at', { ascending: false }).limit(80)) : [],
    startChat: async u => must(await sb.rpc('start_chat', { u })),
    async messages(cid, before) {
      let q = sb.from('messages').select('*').eq('conversation_id', cid).order('created_at', { ascending: false }).limit(50);
      if (before) q = q.lt('created_at', before);
      return must(await q).reverse();
    },
    async send(cid, m) {
      let media_path = null;
      if (m.blob) {
        const type = m.blob.type.split(';')[0];
        const ext = { 'image/jpeg': 'jpg', 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' }[type];
        media_path = `${cid}/${crypto.randomUUID()}.${ext}`;
        must(await sb.storage.from('media').upload(media_path, m.blob, { contentType: type }));
      }
      return must(await sb.from('messages').insert({
        id: m.id, conversation_id: cid, sender_id: uid, kind: m.kind, body: m.body || null, media_path, meta: m.meta || {}
      }).select().single());
    },
    async mediaUrl(path) {
      const hit = urls.get(path);
      if (hit && hit.until > Date.now()) return hit.url;
      const { signedUrl } = must(await sb.storage.from('media').createSignedUrl(path, 3600));
      urls.set(path, { url: signedUrl, until: Date.now() + 3000000 });
      return signedUrl;
    },
    markRead: async cid => must(await sb.rpc('mark_read', { cid })),

    signal: async (cid, to, type, data) => { must(await sb.from('signals').insert({ conversation_id: cid, sender_id: uid, recipient_id: to, type, data })); },
    recentSignals: async () => must(await sb.from('signals').select('*').gt('created_at', new Date(Date.now() - 40000).toISOString()).order('id')),
    async iceServers() {
      const stun = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
      if (!cfg.relay) return stun;
      try { return must(await sb.functions.invoke('turn')).iceServers; } catch { return stun; }
    },

    // onReady runs on every (re)connect, so anything missed while offline gets loaded.
    listen({ onMessage, onRead, onSignal, onReady }) {
      if (channel) sb.removeChannel(channel);
      channel = sb.channel('inbox-' + uid)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, p => onMessage(p.new))
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, p => onRead(p.new))
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'signals', filter: 'recipient_id=eq.' + uid }, p => onSignal(p.new))
        .subscribe(s => { if (s === 'SUBSCRIBED') onReady(); });
    }
  };
};
