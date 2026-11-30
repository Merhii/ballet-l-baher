/* Ballet l Ba7er — character skins.
   How the mason and the corniche regulars look: skin tone, fanella, trousers,
   hat colour, hat style and size. Each character's default lives in the game
   code; skins.json (shipped next to the game, like ads.json) overrides it for
   every player. The owner edits skins in the game itself (admin only, behind
   the ?debug=<code> unlock): edits are a draft in that one browser until
   skins.json is downloaded and published.

   skins.json: { "v": 1, "looks": { "<character id>": { skin, shirt, denim,
   hat, hatStyle, scale } } } — colours as "#rrggbb", hatStyle one of
   hard | cap | scarf | none, scale 0.7..1.3. "player" is the mason. */
(function (root) {
  'use strict';

  var HAT_STYLES = [['hard', 'Hard hat'], ['cap', 'Flat cap'], ['scarf', 'Headscarf'], ['none', 'No hat (hair)']];
  var DRAFT_KEY = 'blb.skins.draft';
  var FIELDS = ['skin', 'shirt', 'denim', 'hat', 'hatStyle', 'scale'];

  function hex(c) {
    if (typeof c === 'number') return '#' + ('000000' + c.toString(16)).slice(-6);
    var s = String(c || '');
    return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : null;
  }
  function styleOk(s) {
    for (var i = 0; i < HAT_STYLES.length; i++) if (HAT_STYLES[i][0] === s) return true;
    return false;
  }
  // keep only valid fields, so a hand-edited skins.json cannot break the game
  function clean(look) {
    var out = {};
    if (!look || typeof look !== 'object') return out;
    ['skin', 'shirt', 'denim', 'hat'].forEach(function (k) { var h = hex(look[k]); if (h) out[k] = h; });
    if (styleOk(look.hatStyle)) out.hatStyle = look.hatStyle;
    var sc = +look.scale;
    if (sc >= 0.7 && sc <= 1.3) out.scale = Math.round(sc * 100) / 100;
    return out;
  }
  function cleanSet(obj) {
    var looks = (obj && obj.looks) || {}, out = {};
    Object.keys(looks).forEach(function (id) {
      if (!/^[a-z0-9_-]{1,40}$/i.test(id)) return;
      var l = clean(looks[id]);
      if (Object.keys(l).length) out[id] = l;
    });
    return out;
  }

  // the published set: skins.json beside the page; empty if it is not there
  function load(cb) {
    var done = false;
    function finish(v) { if (!done) { done = true; cb(v); } }
    if (typeof fetch !== 'function') return finish({});
    fetch('skins.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) { finish(cleanSet(j)); })
      .catch(function () { finish({}); });
    setTimeout(function () { finish({}); }, 4000);
  }
  function readDraft() {
    try { var raw = localStorage.getItem(DRAFT_KEY); return raw ? cleanSet(JSON.parse(raw)) : null; }
    catch (e) { return null; }
  }
  function writeDraft(looks) {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, looks: looks })); } catch (e) { /* ignore */ }
  }
  function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ } }
  function toJSON(looks) { return JSON.stringify({ v: 1, looks: looks }, null, 2) + '\n'; }

  /* ---- the editor -----------------------------------------------------------
     opts: {
       chars: [{ id, name, base: {look} }],          // the mason first
       looks: {id: look},                            // current overrides (mutated)
       apply(id, fullLook),                          // repaint one character
       goTo(id),                                     // walk the camera to them
       onClose(),
       draftOn: bool                                 // a draft was already in use
     } */
  var CSS =
    '.blb-skins{position:fixed;top:12px;right:12px;width:min(320px,calc(100vw - 24px));max-height:calc(100vh - 24px);' +
    'overflow:auto;z-index:60;background:#efe6cc;color:#0b3a4f;border:3px solid #0b3a4f;box-shadow:6px 6px 0 #0b3a4f;' +
    'font:13px/1.35 Barlow,system-ui,sans-serif;pointer-events:auto;-webkit-user-select:none;user-select:none}' +
    '.blb-skins .hz{height:10px;background:repeating-linear-gradient(135deg,#f2b733 0 10px,#0b3a4f 10px 20px)}' +
    '.blb-skins .in{padding:12px 14px 14px}' +
    '.blb-skins h3{margin:0 0 2px;font:700 18px/1.1 "Barlow Condensed",system-ui;letter-spacing:.06em;text-transform:uppercase}' +
    '.blb-skins .sub{font-size:11.5px;opacity:.75;margin-bottom:10px}' +
    '.blb-skins label{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:7px 0}' +
    '.blb-skins label span{font-weight:600}' +
    '.blb-skins select,.blb-skins input[type=range]{flex:1;max-width:170px}' +
    '.blb-skins select{font:inherit;padding:4px 6px;border:2px solid #0b3a4f;background:#fff;color:#0b3a4f}' +
    '.blb-skins input[type=color]{width:56px;height:28px;border:2px solid #0b3a4f;padding:0;background:#fff;cursor:pointer}' +
    '.blb-skins .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}' +
    '.blb-skins button{font:700 12px "Barlow Condensed",system-ui;letter-spacing:.06em;text-transform:uppercase;' +
    'padding:7px 10px;border:2px solid #0b3a4f;background:#fff;color:#0b3a4f;cursor:pointer}' +
    '.blb-skins button.pri{background:#f2b733}' +
    '.blb-skins button:hover{filter:brightness(.95)}' +
    '.blb-skins .note{margin-top:10px;padding:8px;background:#e4d7b3;font-size:11.5px}' +
    '.blb-skins hr{border:0;border-top:2px dashed rgba(11,58,79,.35);margin:12px 0}' +
    '.blb-skins .val{min-width:36px;text-align:right;font-variant-numeric:tabular-nums}';

  function createEditor(opts) {
    if (!document.getElementById('blb-skins-css')) {
      var st = document.createElement('style');
      st.id = 'blb-skins-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }
    var el = document.createElement('div');
    el.className = 'blb-skins';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Skins editor');
    var charOpts = opts.chars.map(function (c) {
      return '<option value="' + c.id + '">' + c.name.replace(/</g, '&lt;') + '</option>';
    }).join('');
    var hatOpts = HAT_STYLES.map(function (h) { return '<option value="' + h[0] + '">' + h[1] + '</option>'; }).join('');
    el.innerHTML = '<div class="hz"></div><div class="in">' +
      '<h3>Skins · admin</h3><div class="sub">Changes show at once, for you only, until you publish.</div>' +
      '<label><span>Character</span><select data-k="who">' + charOpts + '</select></label>' +
      '<div class="row" style="margin-top:4px"><button type="button" data-a="goto">Go to them</button>' +
        '<button type="button" data-a="reset">Reset this one</button></div><hr>' +
      '<label><span>Skin</span><input type="color" data-k="skin"></label>' +
      '<label><span>Fanella</span><input type="color" data-k="shirt"></label>' +
      '<label><span>Trousers</span><input type="color" data-k="denim"></label>' +
      '<label><span>Hat</span><input type="color" data-k="hat"></label>' +
      '<label><span>Hat style</span><select data-k="hatStyle">' + hatOpts + '</select></label>' +
      '<label><span>Size</span><input type="range" min="0.7" max="1.3" step="0.01" data-k="scale">' +
        '<span class="val" data-v="scale"></span></label>' +
      '<hr><div class="row"><button type="button" class="pri" data-a="download">Download skins.json</button>' +
        '<button type="button" data-a="discard">Discard draft</button>' +
        '<button type="button" data-a="close">Close</button></div>' +
      '<div class="note" data-k="note"></div></div>';
    document.body.appendChild(el);

    var looks = opts.looks, who = opts.chars[0].id, dirty = !!opts.draftOn;
    var $ = function (k) { return el.querySelector('[data-k="' + k + '"]'); };
    function base(id) {
      for (var i = 0; i < opts.chars.length; i++) if (opts.chars[i].id === id) return opts.chars[i].base;
      return {};
    }
    function full(id) {
      var b = base(id), o = looks[id] || {}, f = {};
      FIELDS.forEach(function (k) { f[k] = o[k] != null ? o[k] : b[k]; });
      return f;
    }
    function note() {
      $('note').textContent = dirty
        ? 'Draft in this browser. Download skins.json and send it to be published (or put it in the repo root, rebuild and push) so every player sees it.'
        : 'No changes yet. Pick a character and change a colour.';
    }
    function paint() {
      var f = full(who);
      ['skin', 'shirt', 'denim', 'hat'].forEach(function (k) { $(k).value = hex(f[k]) || '#000000'; });
      $('hatStyle').value = f.hatStyle || 'none';
      $('scale').value = f.scale || 1;
      el.querySelector('[data-v="scale"]').textContent = (+(f.scale || 1)).toFixed(2) + '×';
      note();
    }
    function set(k, v) {
      var o = looks[who] || (looks[who] = {});
      o[k] = v;
      // store only what differs from the character's default
      var b = base(who);
      if (String(o[k]) === String(k === 'scale' ? b[k] : (hex(b[k]) || b[k]))) delete o[k];
      if (!Object.keys(o).length) delete looks[who];
      dirty = true;
      writeDraft(looks);
      opts.apply(who, full(who));
      paint();
    }

    $('who').addEventListener('change', function () { who = this.value; paint(); });
    ['skin', 'shirt', 'denim', 'hat'].forEach(function (k) {
      $(k).addEventListener('input', function () { set(k, this.value.toLowerCase()); });
    });
    $('hatStyle').addEventListener('change', function () { set('hatStyle', this.value); });
    $('scale').addEventListener('input', function () { set('scale', Math.round(+this.value * 100) / 100); });
    el.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-a]') : null;
      if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'goto') opts.goTo(who);
      else if (a === 'reset') {
        delete looks[who];
        dirty = true; writeDraft(looks);
        opts.apply(who, full(who)); paint();
      } else if (a === 'download') {
        var blob = new Blob([toJSON(looks)], { type: 'application/json' });
        var url = URL.createObjectURL(blob), link = document.createElement('a');
        link.href = url; link.download = 'skins.json';
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      } else if (a === 'discard') {
        clearDraft(); dirty = false;
        if (opts.onDiscard) opts.onDiscard();
        paint();
      } else if (a === 'close') close();
    });
    // keys typed here are for the editor, not the game
    el.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Escape') close(); });
    el.addEventListener('keyup', function (e) { e.stopPropagation(); });
    el.addEventListener('pointerdown', function (e) { e.stopPropagation(); });

    function close() {
      if (!el.parentNode) return;
      el.parentNode.removeChild(el);
      if (opts.onClose) opts.onClose();
    }
    paint();
    return { close: close, el: el, select: function (id) { who = id; $('who').value = id; paint(); } };
  }

  root.BLB_SKINS = {
    HAT_STYLES: HAT_STYLES, load: load, readDraft: readDraft, clearDraft: clearDraft,
    clean: clean, cleanSet: cleanSet, toJSON: toJSON, createEditor: createEditor
  };
})(typeof window !== 'undefined' ? window : this);
