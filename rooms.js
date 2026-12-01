/* Ballet l Ba7er — rooms (multiplayer), the browser side.
   A room is a code in the link: balletlba7er.com/?room=SAIDA-K42. Everyone
   with the link shares one sea, run by the room server (server/ in the repo,
   a Cloudflare Durable Object per room), and sees the others walk about.
   This file is the connection and the little room chip on screen; game.js
   does the sea and the other masons.

   The room server's address: DEFAULT_SERVER once it is deployed. For testing,
   ?server=ws://localhost:8787 (local addresses only, so a shared link cannot
   point anyone's game at a stranger's server). */
(function (root) {
  'use strict';

  var DEFAULT_SERVER = 'wss://blb-rooms.mmerhikarim.workers.dev';   // server/ deployed with wrangler
  var CODE_RE = /^[A-Z0-9-]{4,16}$/;
  var NAME_KEY = 'blb.name', SHIRT_KEY = 'blb.shirt';
  var SHIRTS = ['#d64545', '#2e7fa8', '#3f6b3a', '#f2b733', '#7b4fa8', '#e07a2e', '#1f8a8a', '#b9502f', '#e8e2d4', '#2b2420'];

  function params() {
    try { return new URLSearchParams(root.location.search); } catch (e) { return null; }
  }
  function serverUrl() {
    var q = params(), s = q && q.get('server');
    if (s && /^wss?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/.test(s)) return s.replace(/\/$/, '');
    return DEFAULT_SERVER;
  }
  // { code, server } when this page is in a room, else null
  function config() {
    var q = params(), code = q && (q.get('room') || '').toUpperCase();
    var server = serverUrl();
    if (!code || !CODE_RE.test(code) || !server) return null;
    return { code: code, server: server };
  }
  function available() { return !!serverUrl(); }
  function newCode() {
    var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ', D = '23456789', s = 'SAIDA-';
    s += A[Math.floor(Math.random() * A.length)];
    for (var k = 0; k < 3; k++) s += D[Math.floor(Math.random() * D.length)];
    return s;
  }
  // the link to a room, keeping a local ?server= for testing
  function link(code) {
    var u = new URL(root.location.href);
    u.search = '';
    u.hash = '';
    if (code) u.searchParams.set('room', code);
    var q = params(), s = q && q.get('server');
    if (s && serverUrl() === s.replace(/\/$/, '')) u.searchParams.set('server', s);
    return u.toString();
  }
  function me() {
    var name = '', shirt = '';
    try { name = localStorage.getItem(NAME_KEY) || ''; shirt = localStorage.getItem(SHIRT_KEY) || ''; } catch (e) { /* ignore */ }
    if (!/^#[0-9a-f]{6}$/i.test(shirt)) {
      shirt = SHIRTS[Math.floor(Math.random() * SHIRTS.length)];
      try { localStorage.setItem(SHIRT_KEY, shirt); } catch (e) { /* ignore */ }
    }
    return { name: name, shirt: shirt };
  }
  function setName(n) {
    n = String(n || '').replace(/[<>]/g, '').trim().slice(0, 18);
    try { localStorage.setItem(NAME_KEY, n); } catch (e) { /* ignore */ }
    return n;
  }

  /* connect({ server, code, name, shirt, on: { type: fn(msg) }, status: fn(s) })
     -> { send(obj), close() }. Reconnects a few times if the line drops. */
  function connect(o) {
    var ws = null, closed = false, tries = 0;
    function open() {
      o.status && o.status('connecting');
      try { ws = new WebSocket(o.server + '/room/' + encodeURIComponent(o.code)); }
      catch (e) { o.status && o.status('offline'); return; }
      ws.onopen = function () {
        tries = 0;
        ws.send(JSON.stringify({ t: 'hello', name: o.name, shirt: o.shirt }));
        o.status && o.status('online');
      };
      ws.onmessage = function (e) {
        var m;
        try { m = JSON.parse(e.data); } catch (err) { return; }
        var fn = m && o.on[m.t];
        if (fn) { try { fn(m); } catch (err) { if (root.console) console.error(err); } }
      };
      ws.onclose = function (e) {
        if (closed) return;
        if (e.code === 4000) { o.status && o.status('full'); return; }
        o.status && o.status('offline');
        if (tries++ < 5) setTimeout(open, 800 * tries);
      };
    }
    open();
    return {
      send: function (m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); },
      close: function () { closed = true; if (ws) ws.close(); }
    };
  }

  /* the room chip, top centre: code, who is here, copy the link, leave */
  var CSS =
    '.blb-room{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:40;display:flex;align-items:center;gap:8px;' +
    'background:#efe6cc;color:#0b3a4f;border:2px solid #0b3a4f;box-shadow:3px 3px 0 #0b3a4f;padding:5px 8px 5px 10px;' +
    'font:600 12px/1.2 Barlow,system-ui,sans-serif;pointer-events:auto;-webkit-user-select:none;user-select:none;white-space:nowrap}' +
    '.blb-room b{font:700 13px "Barlow Condensed",system-ui;letter-spacing:.06em}' +
    '.blb-room .dot{width:8px;height:8px;border-radius:50%;background:#aaa}' +
    '.blb-room .dot.on{background:#2fa84f}.blb-room .dot.bad{background:#d64545}' +
    '.blb-room button{font:700 11px "Barlow Condensed",system-ui;letter-spacing:.06em;text-transform:uppercase;' +
    'border:2px solid #0b3a4f;background:#fff;color:#0b3a4f;padding:3px 7px;cursor:pointer}' +
    '.blb-room button.pri{background:#f2b733}' +
    '.blb-rname{position:fixed;z-index:30;transform:translate(-50%,-100%);pointer-events:none;white-space:nowrap;' +
    'font:700 12px "Barlow Condensed",system-ui;letter-spacing:.05em;color:#fff;background:rgba(11,58,79,.82);' +
    'padding:2px 7px;border-radius:2px}' +
    '@media (max-height:500px){.blb-room{top:4px;padding:3px 6px;font-size:11px}.blb-room button{padding:2px 5px}}';
  function css() {
    if (document.getElementById('blb-room-css')) return;
    var st = document.createElement('style');
    st.id = 'blb-room-css';
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  function chip(code, onLeave) {
    css();
    var el = document.createElement('div');
    el.className = 'blb-room';
    el.innerHTML = '<span class="dot"></span><span>Room <b></b></span><span data-n></span>' +
      '<button type="button" class="pri" data-a="copy">Copy link</button>' +
      '<button type="button" data-a="leave">Leave</button>';
    el.querySelector('b').textContent = code;
    document.body.appendChild(el);
    var dot = el.querySelector('.dot'), n = el.querySelector('[data-n]');
    el.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-a]') : null;
      if (!b) return;
      if (b.getAttribute('data-a') === 'leave') { onLeave(); return; }
      var url = link(code), btn = b;
      var done = function () { btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = 'Copy link'; }, 1600); };
      if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
        navigator.share({ title: 'Ballet l Ba7er', text: 'Tile the sea with me', url: url }).catch(function () {});
      } else if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(done, function () { root.prompt('Copy this link:', url); });
      } else {
        root.prompt('Copy this link:', url);
      }
    });
    return {
      count: function (k) { n.textContent = '· ' + k + (k === 1 ? ' here' : ' here'); },
      status: function (s) {
        dot.className = 'dot' + (s === 'online' ? ' on' : (s === 'offline' || s === 'full' ? ' bad' : ''));
        if (s === 'full') n.textContent = '· room full';
        if (s === 'offline') n.textContent = '· reconnecting…';
      }
    };
  }
  // a floating name tag over another player
  function nameTag(text) {
    css();
    var el = document.createElement('div');
    el.className = 'blb-rname';
    el.textContent = text;
    document.body.appendChild(el);
    return el;
  }

  root.BLB_ROOMS = {
    config: config, available: available, newCode: newCode, link: link, me: me, setName: setName,
    connect: connect, chip: chip, nameTag: nameTag
  };
})(typeof window !== 'undefined' ? window : this);
