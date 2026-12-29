/* বটের বুদ্ধি। বট কখনো অন্যের কার্ড দেখে না: নিজের হাত আর টেবিলে প্রকাশ্য তথ্য থেকে
 * সম্ভাব্য অনেকগুলো বণ্টন (world) বানিয়ে মনে মনে খেলে, যে চালে ফল ভালো সেটাই দেয়। */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.AI = factory(root.Engine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';
  const { suit, team, partner, points } = E;
  let rnd = Math.random;
  const LEVELS = {
    easy:   { bid: 14, play: 0, slip: 0.18 },
    medium: { bid: 40, play: 14, slip: 0 },
    hard:   { bid: 90, play: 60, slip: 0 }
  };
  // বামে, পার্টনার, ডানে: কে কতটা সাহসী (ডাকার আগে জেতার যত সম্ভাবনা চায়)
  const NERVE = [0.50, 0.46, 0.50, 0.54];

  /* ---------- দ্রুত সাধারণ বুদ্ধির চাল ---------- */
  function isMaster(G, hand, c) {
    const s = c >> 3; let own = 0;
    for (let i = 0; i < hand.length; i++) if (hand[i] >> 3 === s) own |= 1 << (hand[i] & 7);
    return ((0xFF & ~G.seen[s] & ~own) >> ((c & 7) + 1)) === 0;
  }
  const pick = (arr, f) => { let b = arr[0], v = f(b); for (let i = 1; i < arr.length; i++) { const x = f(arr[i]); if (x > v) { v = x; b = arr[i]; } } return b; };

  function policy(G, p) { // কার্ড অথবা 'ask'
    const h = G.hands[p], known = G.exposed || p === G.bidder, tr = known ? G.trump : -1;
    const cards = E.legal(G, p);
    const junk = c => -(points(c) * 10 + (c & 7) + (c >> 3 === tr ? 25 : 0));
    if (!G.trick.length) {
      if (cards.length === 1) return cards[0];
      const mine = G.bidder !== null && team(p) === team(G.bidder);
      return pick(cards, c => {
        const s = c >> 3, r = c & 7;
        if (G.single === p) return (isMaster(G, h, c) ? 100 : 0) + r;
        if (isMaster(G, h, c)) {
          if (s === tr) return G.exposed ? (mine ? 60 : 20) + r : 5;
          let gone = 0; for (let m = G.seen[s]; m; m &= m - 1) gone++;
          return 50 + points(c) * 3 - gone * 6;
        }
        return junk(c) * 0.5;
      });
    }
    const lead = G.trick[0].c >> 3, win = E.currentWinner(G), ws = E.strength(G, win, lead);
    const last = G.trick.length === E.trickSize(G) - 1;
    const ours = G.single === null ? team(win.p) === team(p) : (p !== G.single && win.p !== G.single);
    let pot = 0; for (const x of G.trick) pot += points(x.c);
    if (cards[0] >> 3 === lead) {
      const secure = last || (win.c >> 3 === lead && ((0xFF & ~G.seen[lead]) >> ((win.c & 7) + 1)) === 0) || ws >= 100;
      if (ours && secure) return pick(cards, c => (c & 7) === 7 ? 0.5 : points(c) * 2 + (isMaster(G, h, c) ? -1 : 0));
      if (ws < 100) {
        const beat = cards.filter(c => (c & 7) > ws);
        if (beat.length && last) return pick(beat, c => (c & 7) === 7 ? 0 : points(c) * 3 + 1);
        const m = beat.filter(c => isMaster(G, h, c));
        if (m.length) return pick(m, c => -(c & 7));
      }
      return pick(cards, junk);
    }
    // রঙ নেই
    if (ours && (last || ws >= 100 || (win.c & 7) === 7)) return pick(cards, c => (c >> 3 === tr ? -20 : 0) + ((c & 7) === 7 ? -5 : points(c)));
    if (E.canAsk(G, p)) {
      if (tr >= 0 ? (E.has(h, tr) || G.sevCard !== null) && pot > 0 : pot > 0) return 'ask';
      return pick(cards, junk);
    }
    if (G.exposed && E.has(cards, tr)) {
      const t = cards.filter(c => c >> 3 === tr && 100 + (c & 7) > ws);
      if (t.length && (pot > 0 || G.asked) && !ours) return pick(t, c => last ? points(c) * 4 - (c & 7) * 0.1 - ((c & 7) === 7 ? 8 : 0) : -(c & 7));
    }
    return pick(cards, junk);
  }

  /* ---------- হাত শেষ পর্যন্ত মনে মনে খেলা ---------- */
  function rollout(W) {
    while (W.phase !== 'handEnd') {
      if (W.phase === 'play') {
        const p = W.turn; let m = policy(W, p);
        if (m === 'ask') { E.expose(W, p); W.asked = true; m = policy(W, p); }
        E.playFast(W, p, m);
      } else if (W.phase === 'trickEnd') E.endTrick(W);
      else { const q = E.pairHolder(W); if (q !== null) E.declarePair(W, q); E.nextTrick(W); }
    }
    return W;
  }

  /* ---------- অজানা কার্ডের সম্ভাব্য বণ্টন ----------
   * G.hands থেকে শুধু নিজের হাত আর বাকিদের কার্ডের সংখ্যা পড়া হয়। */
  function sampleWorld(G, me, o) {
    const total = o.full ? 8 : null, hands = [[], [], [], []], need = [0, 0, 0, 0];
    const used = new Uint8Array(32);
    for (const c of G.hands[me]) { used[c] = 1; hands[me].push(c); }
    for (let s = 0; s < 4; s++) for (let r = 0; r < 8; r++) if (G.seen[s] >> r & 1) used[s * 8 + r] = 1;
    for (let p = 0; p < 4; p++) need[p] = (o.full ? total : G.hands[p].length) - hands[p].length;
    let sev = null, trump = o.trump, seventh = o.seventh;
    const give = (p, c) => { if (!used[c]) { used[c] = 1; hands[p].push(c); need[p]--; } };
    if (!o.full && G.exposed) {
      if (G.sevShown !== undefined && G.sevShown !== null && G.seventh && G.bidder !== me) give(G.bidder, G.sevShown);
      if (G.pair && G.pair.p !== me) { give(G.pair.p, G.trump * 8 + E.K); give(G.pair.p, G.trump * 8 + E.Q); }
    }
    if (!o.full && G.sevCard !== null) {
      if (me === G.bidder) { sev = G.sevCard; used[sev] = 1; }
      else { const u = []; for (let c = 0; c < 32; c++) if (!used[c]) u.push(c); sev = u[Math.floor(rnd() * u.length)]; used[sev] = 1; trump = sev >> 3; }
    }
    const pool = []; for (let c = 0; c < 32; c++) if (!used[c]) pool.push(c);
    if (trump === null && !seventh) { // ডাকদারের গোপন ট্রাম্প অনুমান
      const w = [0, 0, 0, 0];
      for (const c of pool) if (!(G.voids[G.bidder] >> (c >> 3) & 1)) w[c >> 3] += 1 + points(c);
      let x = rnd() * (w[0] + w[1] + w[2] + w[3]); trump = 0;
      for (let s = 0; s < 4; s++) { if (w[s] > 0) trump = s; x -= w[s]; if (x < 0) break; }
    }
    const bias = o.bias && G.bidder !== null && G.bidder !== me ? G.bidder : -1;
    for (let attempt = 0; attempt < 25; attempt++) {
      const n = need.slice(), out = [[], [], [], []]; let ok = true;
      const elig = c => { let k = 0; for (let p = 0; p < 4; p++) if (need[p] && !(G.voids[p] >> (c >> 3) & 1)) k++; return k; };
      const list = pool.map(c => [elig(c) + rnd() * 0.9, c]).sort((a, b) => a[0] - b[0]);
      for (const [, c] of list) {
        const w = [0, 0, 0, 0]; let sum = 0;
        for (let p = 0; p < 4; p++) if (n[p] > 0 && (attempt === 24 || !(G.voids[p] >> (c >> 3) & 1))) { w[p] = n[p] * (p === bias && c >> 3 === trump ? 2.6 : 1); sum += w[p]; }
        if (!sum) { ok = false; break; }
        let x = rnd() * sum, p = 0; while (p < 3 && (x -= w[p]) >= 0) p++;
        while (!w[p]) p = (p + 1) & 3;
        out[p].push(c); n[p]--;
      }
      if (ok) { for (let p = 0; p < 4; p++) hands[p] = hands[p].concat(out[p]); break; }
    }
    if (o.full && seventh) {
      const b = o.bidder, h = hands[b], from = b === me ? G.hands[me].length : 0;
      sev = h.splice(from + Math.floor(rnd() * (h.length - from)), 1)[0]; trump = sev >> 3;
    }
    return { hands, sev, trump };
  }

  function contractWorld(G, me, bidder, t) {
    const guess = t === null, s = sampleWorld(G, me, { full: true, trump: t === '7' ? null : t, seventh: t === '7', bidder, bias: guess });
    const W = { opts: G.opts, order: G.order, hands: s.hands, trump: s.trump, sevCard: s.sev, seventh: s.sev !== null, bidder, bid: G.bid || G.opts.minBid,
      exposed: false, single: null, trick: [], tricks: 0, asked: false, pts: [0, 0], won: [0, 0], pair: null, seen: [0, 0, 0, 0], mult: 1, phase: 'play', turn: G.order[0] };
    return rollout(W);
  }
  const chance = (G, res, bidder, b) => {
    let n = 0;
    for (const w of res) if (w.pts[team(bidder)] >= E.needed({ opts: G.opts, bidder }, b, w.pair ? w.pair.team : null)) n++;
    return n / res.length;
  };

  /* কোন ট্রাম্পে কত পর্যন্ত ডাকা যায় */
  function evaluate(G, me, lvl) {
    const cacheKey = G.handNo + ':' + lvl; G.ev = G.ev || {};
    if (G.ev[me] && G.ev[me].key === cacheKey) return G.ev[me];
    const N = LEVELS[lvl].bid, opts = [];
    for (let s = 0; s < 4; s++) if (E.has(G.hands[me], s)) opts.push(s);
    if (G.opts.seventh) opts.push('7');
    const out = { key: cacheKey, options: [] };
    for (const t of opts) {
      const res = []; for (let i = 0; i < N; i++) res.push(contractWorld(G, me, me, t));
      let avg = 0; for (const w of res) avg += w.pts[team(me)] + (w.pair ? (w.pair.team === team(me) ? 2 : -2) : 0);
      out.options.push({ t, res, avg: avg / N });
    }
    out.options.sort((a, b) => b.avg - a.avg);
    const lim = b => out.options.reduce((m, o) => Math.max(m, chance(G, o.res, me, b)), 0);
    out.max = 0;
    for (let b = G.opts.minBid; b <= E.maxBid(G); b++) { if (lim(b) >= NERVE[me]) out.max = b; else break; }
    return (G.ev[me] = out);
  }
  function chooseBid(G, me, lvl) {
    const o = E.bidOptions(G), ev = evaluate(G, me, lvl), max = ev.max;
    if (o.mode === 'open') return max >= o.min ? o.min : (o.canPass ? 0 : o.min);
    const rival = o.mode === 'raise' ? G.B.holder : G.B.challenger;
    const margin = rival === partner(me) ? 2 : 0; // পার্টনারের সাথে অকারণে পাল্লা না
    return max >= o.min + margin ? o.min : 0;
  }
  function chooseTrump(G, me, lvl) {
    const ev = evaluate(G, me, lvl);
    return ev.options.slice().sort((a, b) => (chance(G, b.res, me, G.bid) - chance(G, a.res, me, G.bid)) || b.avg - a.avg)[0].t;
  }
  function contractChance(G, me, lvl) {
    const N = LEVELS[lvl].bid, res = [], t = G.seventh ? '7' : (me === G.bidder ? G.trump : null);
    for (let i = 0; i < N; i++) res.push(contractWorld(G, me, G.bidder, t));
    return chance(G, res, G.bidder, G.bid);
  }
  const wantDouble = (G, me, lvl) => contractChance(G, me, lvl) < 0.25;
  const wantRedouble = (G, me, lvl) => me === G.bidder && contractChance(G, me, lvl) > 0.82;

  /* আটটা পিঠই নিশ্চিত হলে তবেই সিঙ্গেল হ্যান্ড */
  function wantSingle(G, me) {
    const h = G.hands[me].concat(me === G.bidder && G.sevCard !== null ? [G.sevCard] : []);
    for (let s = 0; s < 4; s++) {
      const mine = h.filter(c => suit(c) === s).map(E.rank).sort((a, b) => b - a);
      if (!mine.length) continue;
      let top = 0; while (top < mine.length && mine[top] === 7 - top) top++;
      if (top < mine.length && 8 - mine.length > top) return false;
    }
    return true;
  }

  function utility(W, me) {
    let v;
    if (W.single !== null) v = W.result.win ? 1 : -1;
    else if (!W.exposed) v = 0;
    else v = (W.result.win ? 1 : -1) + Math.max(-8, Math.min(8, W.result.got - W.result.need)) * 0.02;
    const t = W.single !== null ? team(W.single) : team(W.bidder);
    return t === team(me) ? v : -v;
  }
  function chooseMove(G, me, lvl) { // কার্ড অথবা 'ask'
    const L = LEVELS[lvl], cards = E.legal(G, me), moves = cards.slice();
    if (E.canAsk(G, me)) moves.push('ask');
    if (moves.length === 1) return moves[0];
    if (L.slip && rnd() < L.slip) return cards[Math.floor(rnd() * cards.length)];
    if (!L.play) return policy(G, me);
    const score = moves.map(() => 0), knows = G.exposed || me === G.bidder || G.single !== null;
    for (let i = 0; i < L.play; i++) {
      const s = sampleWorld(G, me, { trump: knows ? G.trump : null, seventh: false, bias: true });
      for (let k = 0; k < moves.length; k++) {
        const W = { opts: G.opts, hands: s.hands.map(h => h.slice()), trump: s.trump, sevCard: s.sev, seventh: G.seventh, bidder: G.bidder, bid: G.bid, mult: G.mult,
          exposed: G.exposed, single: G.single, trick: G.trick.slice(), tricks: G.tricks, asked: G.asked, pts: G.pts.slice(), won: G.won.slice(), pair: G.pair,
          seen: G.seen.slice(), phase: 'play', turn: me };
        let m = moves[k];
        if (m === 'ask') { E.expose(W, me); W.asked = true; m = policy(W, me); }
        E.playFast(W, me, m);
        score[k] += utility(rollout(W), me);
      }
    }
    const base = policy(G, me);
    let best = 0;
    for (let k = 0; k < moves.length; k++) { score[k] = score[k] / L.play + (moves[k] === base ? 0.01 : 0); if (score[k] > score[best]) best = k; }
    return moves[best];
  }

  return { LEVELS, setRandom: f => { rnd = f; }, policy, evaluate, chooseBid, chooseTrump, wantDouble, wantRedouble, wantSingle, chooseMove };
});
