/* ২৯ (ম্যারেজ) — খেলার নিয়ম। এখানে কোনো UI বা AI নেই, শুধু নিয়ম।
 * কার্ড = 0..31 : suit = c>>3 , rank = c&7
 * rank-এর ক্রমই শক্তির ক্রম: 7 < 8 < Q < K < 10 < A < 9 < J
 * সিট: 0 = আপনি, 1 = বামে, 2 = পার্টনার, 3 = ডানে। দল: 0+2 বনাম 1+3
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const RANKS = ['7', '8', 'Q', 'K', '10', 'A', '9', 'J'];
  const POINTS = [0, 0, 0, 0, 1, 1, 2, 3];
  const SUITS = ['spade', 'heart', 'club', 'diamond'];
  const Q = 2, K = 3;
  const DEFAULTS = { minBid: 16, lastTrick: true, target: 6, seventh: true, dbl: true, single: true };

  const suit = c => c >> 3, rank = c => c & 7, points = c => POINTS[c & 7];
  const team = p => p & 1;
  const partner = p => (p + 2) & 3;
  const must = (ok, msg) => { if (!ok) throw new Error('নিয়মবিরুদ্ধ চাল: ' + msg); };

  /* 0..n-1 থেকে পক্ষপাতহীন random সংখ্যা। ব্রাউজারের crypto ব্যবহার করে;
   * rejection sampling করায় কোনো সংখ্যার সম্ভাবনা বেশি হয় না। */
  function secureInt(n) {
    const buf = new Uint32Array(1), limit = Math.floor(0x100000000 / n) * n;
    do { globalThis.crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % n;
  }

  /* Fisher–Yates শাফল, তারপর তাস কাটা */
  function shuffledDeck(randInt) {
    const d = Array.from({ length: 32 }, (_, i) => i);
    for (let i = 31; i > 0; i--) {
      const j = randInt(i + 1);
      [d[i], d[j]] = [d[j], d[i]];
    }
    const cut = 1 + randInt(31);
    return d.slice(cut).concat(d.slice(0, cut));
  }

  function newMatch(opts, randInt) {
    const rnd = randInt || secureInt;
    return { opts: Object.assign({}, DEFAULTS, opts), scores: [0, 0], dealer: rnd(4), handNo: 0, randInt: rnd, phase: 'idle' };
  }
  const maxBid = G => (G.opts.lastTrick ? 29 : 28);

  function startHand(G, deck) {
    G.handNo++;
    G.deck = deck || shuffledDeck(G.randInt);
    G.hands = [[], [], [], []];
    G.order = [1, 2, 3, 4].map(i => (G.dealer + i) & 3);
    for (let i = 0; i < 16; i++) G.hands[G.order[i & 3]].push(G.deck[i]);
    Object.assign(G, {
      phase: 'bid', bid: 0, bidder: null, trump: null, seventh: false, sevCard: null, exposed: false, exposedBy: null,
      mult: 1, doubler: null, redoubler: null, single: null, trick: [], tricks: 0, turn: null, asked: false,
      pts: [0, 0], ptsBy: [0, 0, 0, 0], won: [0, 0], pair: null, seen: [0, 0, 0, 0], lastWinner: null, lastTrick: null, result: null, sevShown: null,
      voids: [0, 0, 0, 0],   // bitmask: কোন রঙ নেই বলে সবাই জেনে গেছে
      B: { i: 0, holder: null, challenger: null, toAct: G.order[0], mode: 'open' }
    });
    // প্রথম ডাকের খেলোয়াড়ের ৪ কার্ডে কোনো পয়েন্ট না থাকলে সে নতুন ডিল চাইতে পারে
    G.redealClaim = G.hands[G.order[0]].every(c => points(c) === 0) ? G.order[0] : null;
    return G;
  }

  function claimRedeal(G, p) {
    must(G.phase === 'bid' && G.redealClaim === p && G.B.i === 0, 'নতুন ডিল চাওয়া যাবে না');
    G.phase = 'handEnd';
    G.result = { type: 'void', reason: 'nopoints', by: p };
  }

  /* ---------- ডাক (bidding) ----------
   * নতুন খেলোয়াড়কে বাড়িয়ে ডাকতে হয়; যার ডাক আছে সে একই ডাকে "থাকতে" পারে। */
  function bidOptions(G) {
    const b = G.B, max = maxBid(G);
    if (b.mode === 'open') return { p: b.toAct, mode: 'open', min: G.opts.minBid, max, canPass: b.i < 3 };
    if (b.mode === 'raise') return { p: b.toAct, mode: 'raise', min: G.bid + 1, max, canPass: true };
    return { p: b.toAct, mode: 'match', min: G.bid, max: G.bid, canPass: true };
  }
  function bid(G, p, v) { // v = 0 মানে পাস
    must(G.phase === 'bid', 'এখন ডাক চলছে না');
    const o = bidOptions(G), b = G.B;
    must(o.p === p, 'আপনার ডাকের পালা না');
    must(v ? (Number.isInteger(v) && v >= o.min && v <= o.max) : o.canPass, 'ভুল ডাক');
    G.redealClaim = null;
    const next = () => {
      b.i++;
      if (b.i > 3 || (b.holder !== null && G.bid >= maxBid(G))) {
        G.bidder = b.holder; G.phase = 'trump'; b.toAct = null; return;
      }
      b.toAct = G.order[b.i]; b.mode = b.holder === null ? 'open' : 'raise';
    };
    if (b.mode === 'open') { if (v) { b.holder = p; G.bid = v; } next(); }
    else if (b.mode === 'raise') {
      if (v) { G.bid = v; b.challenger = p; b.mode = 'match'; b.toAct = b.holder; } else next();
    } else if (v) {
      if (G.bid >= maxBid(G)) next(); else { b.mode = 'raise'; b.toAct = b.challenger; }
    } else { b.holder = b.challenger; next(); }
  }

  /* ---------- ট্রাম্প, ডাবল, বাকি কার্ড ---------- */
  function chooseTrump(G, p, t) { // t: 0..3 অথবা '7'
    must(G.phase === 'trump' && p === G.bidder, 'ট্রাম্প ঠিক করার পালা না');
    if (t === '7') { must(G.opts.seventh, 'সপ্তম কার্ড বন্ধ'); G.seventh = true; }
    else { must(t >= 0 && t <= 3, 'ভুল ট্রাম্প'); G.trump = t; }
    G.ask = [(p + 1) & 3, (p + 3) & 3];
    if (G.opts.dbl) G.phase = 'double'; else dealRest(G);
  }
  function double(G, p, yes) {
    must(G.phase === 'double' && G.ask[0] === p, 'ডাবলের পালা না');
    G.ask.shift();
    if (yes) { G.mult = 2; G.doubler = p; G.phase = 'redouble'; G.ask = [G.bidder, partner(G.bidder)]; }
    else if (!G.ask.length) dealRest(G);
  }
  function redouble(G, p, yes) {
    must(G.phase === 'redouble' && G.ask[0] === p, 'রিডাবলের পালা না');
    G.ask.shift();
    if (yes) { G.mult = 4; G.redoubler = p; }
    if (yes || !G.ask.length) dealRest(G);
  }
  function dealRest(G) {
    for (let i = 16; i < 32; i++) G.hands[G.order[i & 3]].push(G.deck[i]);
    if (G.seventh) {
      G.sevCard = G.hands[G.bidder].splice(6, 1)[0];
      G.trump = suit(G.sevCard);
    }
    const opp = [(G.bidder + 1) & 3, (G.bidder + 3) & 3];
    if (!opp.some(o => G.hands[o].some(c => suit(c) === G.trump))) {
      G.phase = 'handEnd'; G.result = { type: 'void', reason: 'notrump' }; return;
    }
    G.ask = G.order.slice();
    if (G.opts.single) G.phase = 'single'; else beginPlay(G, G.order[0]);
  }
  function single(G, p, yes) {
    must(G.phase === 'single' && G.ask[0] === p, 'সিঙ্গেল হ্যান্ডের পালা না');
    G.ask.shift();
    if (yes) {
      if (G.sevCard !== null) { G.hands[G.bidder].push(G.sevCard); G.sevCard = null; }
      G.single = p; G.trump = null; G.seventh = false;
      beginPlay(G, p);
    } else if (!G.ask.length) beginPlay(G, G.order[0]);
  }

  /* ---------- খেলা ---------- */
  function beginPlay(G, leader) { G.phase = 'play'; startTurn(G, leader); }
  function expose(G, by) {
    G.exposed = true; G.exposedBy = by;
    if (G.sevCard !== null) { G.hands[G.bidder].push(G.sevCard); G.sevShown = G.sevCard; G.sevCard = null; }
  }
  function startTurn(G, p) {
    G.turn = p; G.asked = false;
    // ডাকদারের হাতে শুধু সপ্তম কার্ডটাই বাকি থাকলে সেটা খুলতেই হবে
    if (p === G.bidder && G.sevCard !== null && !G.hands[p].length) expose(G, p);
  }
  const has = (hand, s) => { for (let i = 0; i < hand.length; i++) if (hand[i] >> 3 === s) return true; return false; };

  function legal(G, p) {
    const h = G.hands[p];
    if (G.trick.length) {
      const lead = suit(G.trick[0].c);
      if (has(h, lead)) return h.filter(c => suit(c) === lead);
      if (G.asked && has(h, G.trump)) return h.filter(c => suit(c) === G.trump); // ট্রাম্প খুলতে বললে ট্রাম্প দিতেই হবে
    }
    return h.slice();
  }
  function canAsk(G, p) {
    return G.phase === 'play' && G.turn === p && G.single === null && !G.exposed && G.trick.length > 0 && !has(G.hands[p], suit(G.trick[0].c));
  }
  function askTrump(G, p) {
    must(canAsk(G, p), 'এখন ট্রাম্প খোলা যাবে না');
    G.voids[p] |= 1 << suit(G.trick[0].c);
    expose(G, p); G.asked = true;
  }
  function strength(G, t, lead) {
    const s = suit(t.c);
    if (s === lead) return rank(t.c);
    return t.pw ? 100 + rank(t.c) : -1;
  }
  function currentWinner(G) {
    const lead = suit(G.trick[0].c);
    let best = G.trick[0], bs = strength(G, best, lead);
    for (let i = 1; i < G.trick.length; i++) {
      const s = strength(G, G.trick[i], lead);
      if (s > bs) { best = G.trick[i]; bs = s; }
    }
    return best;
  }
  const trickSize = G => (G.single === null ? 4 : 3);
  function play(G, p, c) {
    must(G.phase === 'play' && G.turn === p, 'আপনার পালা না');
    must(legal(G, p).includes(c), 'এই কার্ড দেওয়া যাবে না');
    if (G.trick.length) { const l = suit(G.trick[0].c); if (suit(c) !== l) G.voids[p] |= 1 << l; }
    playFast(G, p, c);
  }
  function playFast(G, p, c) {
    const h = G.hands[p]; h.splice(h.indexOf(c), 1);
    G.seen[c >> 3] |= 1 << (c & 7);
    // শুধু ট্রাম্প খোলার পরে দেওয়া কার্ডই ট্রাম্প হিসেবে কাজ করে
    G.trick.push({ p, c, pw: G.exposed && (c >> 3) === G.trump });
    if (G.trick.length === trickSize(G)) { G.phase = 'trickEnd'; G.turn = null; return; }
    let n = (p + 1) & 3;
    if (G.single !== null && n === partner(G.single)) n = (n + 1) & 3;
    startTurn(G, n);
  }
  function endTrick(G) {
    must(G.phase === 'trickEnd', 'পিঠ শেষ হয়নি');
    const w = currentWinner(G).p, t = team(w);
    let pts = 0; for (const x of G.trick) pts += points(x.c);
    G.tricks++; G.won[t]++;
    if (G.tricks === 8 && G.opts.lastTrick && G.single === null) pts++;
    G.pts[t] += pts;
    if (G.ptsBy) G.ptsBy[w] += pts; // কে কত তুলেছে
    G.lastTrick = G.trick; G.lastWinner = w; G.lastPts = pts; G.trick = [];
    if (G.single !== null && w !== G.single) return finish(G);
    if (G.tricks === 8) return finish(G);
    G.phase = 'between';
  }
  /* ম্যারেজ: ট্রাম্প খোলার পর নিজের দল পিঠ পেলে, ট্রাম্পের K+Q দুটোই হাতে থাকলে */
  function pairHolder(G) {
    if (G.phase !== 'between' || !G.exposed || G.pair || G.single !== null) return null;
    const k = G.trump * 8 + K, q = G.trump * 8 + Q;
    for (const p of [G.lastWinner, partner(G.lastWinner)]) if (G.hands[p].includes(k) && G.hands[p].includes(q)) return p;
    return null;
  }
  function declarePair(G, p) { must(pairHolder(G) === p && p !== null, 'ম্যারেজ দেখানো যাবে না'); G.pair = { p, team: team(p) }; }
  function nextTrick(G) { must(G.phase === 'between', 'পিঠ চলছে'); beginPlay(G, G.lastWinner); }

  function needed(G, bidValue, pairTeam) {
    const b = bidValue === undefined ? G.bid : bidValue;
    const pt = pairTeam === undefined ? (G.pair ? G.pair.team : null) : pairTeam;
    if (pt === null) return b;
    return pt === team(G.bidder) ? Math.max(Math.min(b, G.opts.minBid), b - 4) : Math.min(maxBid(G), b + 4);
  }
  /* দল t-র কত পয়েন্ট লাগবে: ডাকদার দলের ডাক পূরণ, বিপক্ষের ডাক ভাঙা */
  function goal(G, t) { const n = needed(G); return t === team(G.bidder) ? n : maxBid(G) - n + 1; }
  function finish(G) {
    G.phase = 'handEnd';
    if (G.single !== null) {
      const ok = G.won[team(G.single)] === 8;
      G.result = { type: 'single', team: team(G.single), win: ok, delta: ok ? 3 : -3 };
    } else if (!G.exposed) G.result = { type: 'void', reason: 'hidden' };
    else {
      const t = team(G.bidder), need = needed(G), ok = G.pts[t] >= need;
      G.result = { type: 'normal', team: t, win: ok, need, got: G.pts[t], delta: ok ? G.mult : -G.mult };
    }
  }
  /* স্কোর যোগ করে; ম্যাচ শেষ হলে জয়ী দল (0/1) ফেরত দেয়, নইলে null */
  function settle(G) {
    must(G.phase === 'handEnd', 'হাত শেষ হয়নি');
    const r = G.result, T = G.opts.target;
    G.phase = 'idle';
    if (r.type === 'void') return null; // একই ডিলার আবার বাটবে
    G.scores[r.team] = Math.max(-T, Math.min(T, G.scores[r.team] + r.delta));
    G.dealer = (G.dealer + 1) & 3;
    if (G.scores[r.team] >= T) return r.team;
    if (G.scores[r.team] <= -T) return 1 - r.team;
    return null;
  }

  return { RANKS, POINTS, SUITS, DEFAULTS, K, Q, suit, rank, points, team, partner, secureInt, shuffledDeck, newMatch, maxBid, startHand,
    claimRedeal, bidOptions, bid, chooseTrump, double, redouble, single, legal, canAsk, askTrump, expose, has, currentWinner, strength,
    trickSize, play, playFast, endTrick, pairHolder, declarePair, nextTrick, needed, goal, settle };
});
