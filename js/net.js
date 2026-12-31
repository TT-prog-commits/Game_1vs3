// 通信。部屋を作った人のブラウザが「まとめ役」になる(PeerJS = WebRTC の直接通信)
(function () {
  const PREFIX = 'maou-1vs3-proto-';
  const CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const ERR = { 'peer-unavailable': 'その部屋は見つかりません。コードを確かめてください。', network: '接続の案内サーバーにつながりません。', 'browser-incompatible': 'このブラウザは対応していません。' };
  const text = e => ERR[e.type] || '通信エラー: ' + (e.type || e.message);
  let peer = null;
  function close() { if (peer) { const p = peer; peer = null; p.destroy(); } }

  // cb: open(code) join(conn) msg(conn,data) leave(conn) error(text)
  function host(cb) {
    close();
    const code = Array.from(crypto.getRandomValues(new Uint32Array(5)), v => CH[v % CH.length]).join('');
    const me = peer = new Peer(PREFIX + code);
    me.on('open', () => cb.open(code));
    me.on('connection', c => {
      let gone = false; const bye = () => { if (!gone) { gone = true; cb.leave(c); } };
      c.on('open', () => cb.join(c)); c.on('data', d => { if (d && typeof d === 'object') cb.msg(c, d); }); c.on('close', bye); c.on('error', bye);
    });
    me.on('disconnected', () => { if (peer === me) setTimeout(() => { if (peer === me && !me.destroyed && me.disconnected) me.reconnect(); }, 2000); });
    me.on('error', e => { if (peer === me) cb.error(text(e)); });
  }
  // cb: open() msg(data) close() error(text)
  function join(code, cb) {
    close();
    const me = peer = new Peer(); let conn = null, ok = false;
    const timer = setTimeout(() => { if (!ok && peer === me) { close(); cb.error('つながりませんでした。回線の種類によっては直接つながらないことがあります。'); } }, 15000);
    me.on('open', () => {
      conn = me.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      conn.on('open', () => { ok = true; clearTimeout(timer); cb.open(d => { if (conn.open) conn.send(d); }); });
      conn.on('data', d => cb.msg(d)); conn.on('close', () => { if (peer === me) cb.close(); });
    });
    me.on('error', e => { if (peer !== me) return; if (!ok) { clearTimeout(timer); close(); cb.error(text(e)); } });
  }
  window.NET = { host, join, close };
  window.addEventListener('beforeunload', close);
})();
