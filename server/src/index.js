/* Ballet l Ba7er — rooms.
   A Worker that hands each room code to its own Durable Object. The room runs
   the shared sea with the game's own physics (waves + tile sim), takes tile
   placements from the players in it, and tells everyone which tiles went
   down and which the sea took. Players see each other walk about.

   GET /new                       -> { code } a fresh room code
   GET /room/<CODE>  (WebSocket)  -> join that room

   Messages are small JSON objects with a `t` type. Client -> room:
     hello {name, shirt}      once, on connect
     pos   {x,y,z,yaw,s,w,l}  ~10 a second while moving (s speed, w in water, l laying)
     place {i,j}              lay a tile
   Room -> client:
     welcome {you, players, sea, now} your id, who is here, the sea (sim.serialize)
     join {p} / leave {id}           someone came or went
     poses {p: [[id,x,y,z,yaw,s,w,l], ...]}
     tile {i,j,by}                   a tile went down
     reject {i,j}                    your tile could not go there
     gone {c: [i0,j0,i1,j1, ...]}    the sea took these
     wear {c: [i,j,hpFraction, ...]} worn frontier tiles, for their colour
     sync {sea}                      the whole sea, now and then, so nobody drifts
     full                            the room is full */
import PH from './gen/physics.js';
import { LAND } from './land.js';

const MAX_PLAYERS = 8;
const TICK_MS = 100;                     // 10 Hz: the sea, the poses
const SYNC_EVERY = 100;                  // ticks: a full sea every 10 s
const WEAR_EVERY = 10;                   // ticks: worn tiles every second
// must match game.js
const TIERS = [{ id: 'balat', name: 'Balat', hp: 14, mortar: 1, lira: 0 }];
const CODE_RE = /^[A-Z0-9-]{4,16}$/;

const landSet = new Set();
for (let n = 0; n < LAND.length; n += 2) landSet.add(LAND[n] + ',' + LAND[n + 1]);
// the sim asks about cell centres: (i*2, 4 + j*2)
const isLand = (x, z) => landSet.has(Math.round(x / 2) + ',' + Math.round((z - 4) / 2));

function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ', D = '23456789';
  let s = 'SAIDA-';
  for (let k = 0; k < 4; k++) s += (k < 1 ? A : D)[Math.floor(Math.random() * (k < 1 ? A.length : D.length))];
  return s;
}
const cors = { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/new') return new Response(JSON.stringify({ code: newCode() }), { headers: cors });
    const m = url.pathname.match(/^\/room\/([^/]+)$/);
    if (m) {
      const code = decodeURIComponent(m[1]).toUpperCase();
      if (!CODE_RE.test(code)) return new Response('bad room code', { status: 400, headers: cors });
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426, headers: cors });
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
    }
    return new Response('Ballet l Ba7er rooms', { headers: { 'Content-Type': 'text/plain' } });
  }
};

const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const clip = (s, n) => String(s == null ? '' : s).replace(/[<>]/g, '').slice(0, n);

export class Room {
  constructor(state, env) {
    this.state = state;
    this.players = new Map();            // id -> { ws, name, shirt, pose, moved }
    this.sim = null;
    this.waves = null;
    this.t = 0;
    this.ticks = 0;
    this.timer = null;
  }

  // the sea starts as the game's does: five old balatat against the shore
  ensureSea() {
    if (this.sim) return;
    this.waves = PH.createWaveField({ seed: 7 });
    this.sim = PH.createTileSim({ waves: this.waves, tiers: TIERS, isLand });
    for (let i = -2; i <= 2; i++) this.sim.place(i, 0, 0, 0);
  }

  async fetch(req) {
    if (this.players.size >= MAX_PLAYERS) {
      const pair = new WebSocketPair();
      pair[1].accept();
      pair[1].send(JSON.stringify({ t: 'full' }));
      pair[1].close(4000, 'room full');
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    this.ensureSea();
    const pair = new WebSocketPair(), ws = pair[1];
    ws.accept();
    const id = Math.random().toString(36).slice(2, 8);
    const p = { ws, id, name: 'Mason', shirt: '#e8e2d4', pose: [0, 1.5, -11, Math.PI, 0, 0, 0], moved: false, hello: false };
    this.players.set(id, p);
    ws.addEventListener('message', (e) => this.onMessage(p, e.data));
    const bye = () => this.leave(p);
    ws.addEventListener('close', bye);
    ws.addEventListener('error', bye);
    if (!this.timer) this.timer = setInterval(() => this.tick(), TICK_MS);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  send(p, msg) { try { p.ws.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch (e) { /* gone */ } }
  broadcast(msg, except) {
    const s = JSON.stringify(msg);
    for (const p of this.players.values()) if (p !== except && p.hello) this.send(p, s);
  }
  info(p) { return { id: p.id, name: p.name, shirt: p.shirt, pose: p.pose }; }

  onMessage(p, raw) {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    if (m.t === 'hello' && !p.hello) {
      p.hello = true;
      p.name = clip(m.name, 18) || 'Mason';
      p.shirt = /^#[0-9a-f]{6}$/i.test(m.shirt) ? m.shirt : p.shirt;
      const others = [];
      for (const o of this.players.values()) if (o !== p && o.hello) others.push(this.info(o));
      this.send(p, { t: 'welcome', you: p.id, players: others, sea: this.sim.serialize(), now: this.t });
      this.broadcast({ t: 'join', p: this.info(p) }, p);
    } else if (m.t === 'pos' && p.hello) {
      p.pose = [num(m.x, -400, 400, 0), num(m.y, -20, 60, 0), num(m.z, -200, 900, 0), num(m.yaw, -100, 100, 0),
        num(m.s, 0, 20, 0), m.w ? 1 : 0, m.l ? 1 : 0];
      p.moved = true;
    } else if (m.t === 'place' && p.hello) {
      const i = m.i | 0, j = m.j | 0;
      if (this.sim.get(i, j)) return;                          // someone beat you to it: fine
      if (this.sim.place(i, j, 0, this.t)) this.broadcast({ t: 'tile', i, j, by: p.id });
      else this.send(p, { t: 'reject', i, j });
    }
  }

  leave(p) {
    if (!this.players.has(p.id)) return;
    this.players.delete(p.id);
    if (p.hello) this.broadcast({ t: 'leave', id: p.id });
    if (!this.players.size && this.timer) {
      // nobody left: stop the clock. The sea stays as long as the room is in
      // memory; when Cloudflare evicts it, the next visitor gets a fresh sea.
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  tick() {
    const dt = TICK_MS / 1000;
    // two half steps per tick keep the erosion as smooth as the game's frames
    const gone = [];
    for (let k = 0; k < 2; k++) {
      this.t += dt / 2;
      const d = this.sim.update(dt / 2, this.t);
      for (let n = 0; n < d.length; n++) gone.push(d[n].i, d[n].j);
    }
    if (gone.length) this.broadcast({ t: 'gone', c: gone });
    this.ticks++;

    const poses = [];
    for (const p of this.players.values()) {
      if (p.moved && p.hello) { poses.push([p.id].concat(p.pose)); p.moved = false; }
    }
    if (poses.length) this.broadcast({ t: 'poses', p: poses });

    if (this.ticks % WEAR_EVERY === 0) {
      const c = [];
      this.sim.forEach((tl) => {
        if (tl.hp < tl.maxHp) c.push(tl.i, tl.j, Math.round(tl.hp / tl.maxHp * 100) / 100);
      });
      if (c.length) this.broadcast({ t: 'wear', c });
    }
    if (this.ticks % SYNC_EVERY === 0) this.broadcast({ t: 'sync', sea: this.sim.serialize() });
  }
}
