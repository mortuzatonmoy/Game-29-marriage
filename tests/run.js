/* চালান: node tests/run.js [ম্যাচ সংখ্যা] */
'use strict';
const assert = require('assert');
const E = require('../js/engine.js'), AI = require('../js/ai.js');
const id = (s, r) => 'SHCD'.indexOf(s) * 8 + E.RANKS.indexOf(r);
const hand = str => str.split(' ').map(x => id(x[0], x.slice(1)));
let n = 0; const test = (name, f) => { f(); n++; console.log('  ✓ ' + name); };
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* dealer=3 হলে ডাকের ক্রম 0,1,2,3। চারটি হাত থেকে ডেক সাজানো */
function deckOf(hs) { const d = []; for (let i = 0; i < 32; i++) d[i] = hs[i & 3][i >> 2]; assert.equal(new Set(d).size, 32); return d; }
function table(hs, opts) { const G = E.newMatch(opts, () => 0); G.dealer = 3; return E.startHand(G, deckOf(hs)); }
const HS = [hand('SJ S9 SA S10 HK HQ H7 H8'), hand('SK SQ S7 S8 CJ C9 CA C10'), hand('HJ H9 HA H10 DK DQ D7 D8'), hand('DJ D9 DA D10 CK CQ C7 C8')];
function toPlay(hs, t, opts, b = 16) {
  const G = table(hs, Object.assign({ dbl: false, single: false }, opts));
  E.bid(G, 0, b); E.bid(G, 1, 0); E.bid(G, 2, 0); E.bid(G, 3, 0); E.chooseTrump(G, 0, t); return G;
}
const go = (G, ...m) => { for (const [p, c] of m) E.play(G, p, id(c[0], c.slice(1))); };

console.log('নিয়ম:');
test('মোট পয়েন্ট ২৮, শক্তির ক্রম J 9 A 10 K Q 8 7', () => {
  let s = 0; for (let c = 0; c < 32; c++) s += E.points(c); assert.equal(s, 28);
  assert.deepEqual(E.RANKS.slice().reverse(), ['J', '9', 'A', '10', 'K', 'Q', '8', '7']);
});
test('শাফল: ৩২টি আলাদা কার্ড, প্রতিটি জায়গায় সমান সম্ভাবনা (chi-square)', () => {
  const N = 64000, cnt = Array.from({ length: 32 }, () => new Array(32).fill(0));
  for (let i = 0; i < N; i++) { const d = E.shuffledDeck(E.secureInt); for (let j = 0; j < 32; j++) cnt[j][d[j]]++; }
  let x = 0; const e = N / 32; for (const r of cnt) for (const v of r) x += (v - e) ** 2 / e;
  assert(x > 760 && x < 1170, 'chi2=' + x); // df=961, ±৪.৮ সিগমা
});
test('ডাক: বাড়াতে হয়, ডাকদার একই ডাকে থাকতে পারে, সবাই পাস দিলে ডিলার বাধ্য', () => {
  const G = table(HS);
  E.bid(G, 0, 16); assert.throws(() => E.bid(G, 1, 16)); E.bid(G, 1, 17); assert.equal(E.bidOptions(G).p, 0);
  assert.throws(() => E.bid(G, 0, 18)); E.bid(G, 0, 17); E.bid(G, 1, 18); E.bid(G, 0, 0);
  E.bid(G, 2, 0); E.bid(G, 3, 0); assert.equal(G.bidder, 1); assert.equal(G.bid, 18);
  const H = table(HS); E.bid(H, 0, 0); E.bid(H, 1, 0); E.bid(H, 2, 0); assert.throws(() => E.bid(H, 3, 0)); E.bid(H, 3, 16); assert.equal(H.bidder, 3);
});
test('রঙ থাকলে রঙ দিতেই হবে', () => { const G = toPlay(HS, 0); go(G, [0, 'HK']); go(G, [1, 'S7']); assert.throws(() => go(G, [2, 'DK'])); go(G, [2, 'HJ']); });
test('ট্রাম্প খুলতে বললে ট্রাম্প থাকলে দিতেই হবে; আগের কার্ডের ট্রাম্প-শক্তি নেই', () => {
  const hs = [hand('CJ C7 HJ H9 HA H10 S7 S8'), hand('HK DQ D7 D8 DK SQ SK S10'), hand('H7 H8 HQ DJ D9 DA D10 SA'), hand('CK CQ C8 C9 CA C10 SJ S9')];
  const G = toPlay(hs, 1); go(G, [0, 'C7'], [1, 'HK']); // না খুলেই ট্রাম্প ফেলল
  assert(E.canAsk(G, 2)); E.askTrump(G, 2); assert(G.exposed);
  assert.throws(() => go(G, [2, 'SA'])); go(G, [2, 'H7'], [3, 'CA']); E.endTrick(G);
  assert.equal(G.lastWinner, 2);
});
test('ম্যারেজ: নিজের দল পিঠ পেলে তবেই; ডাক ৪ কমে / প্রতিপক্ষের হলে ৪ বাড়ে', () => {
  const hs = [hand('CJ C7 HK HQ HA H10 S7 S8'), hand('H9 DQ D7 D8 DK SQ SK S10'), hand('H7 H8 HJ DJ D9 DA D10 SA'), hand('CK CQ C8 C9 CA C10 SJ S9')];
  const G = toPlay(hs, 1, {}, 21); go(G, [0, 'CJ']); E.askTrump(G, 1); go(G, [1, 'H9'], [2, 'SA'], [3, 'C8']); E.endTrick(G);
  assert.equal(E.pairHolder(G), null); E.nextTrick(G); go(G, [1, 'D7'], [2, 'DJ'], [3, 'CQ'], [0, 'S7']); E.endTrick(G);
  assert.equal(G.lastWinner, 2); assert.equal(E.pairHolder(G), 0); assert.equal(E.needed(G), 21); E.declarePair(G, 0); assert.equal(E.needed(G), 17);
  assert.equal(E.needed(G, 21, 1), 25); assert.equal(E.needed(G, 17, 0), 16); assert.equal(E.needed(G, 27, 1), 29);
});
test('সপ্তম কার্ড আলাদা থাকে, খোলার পর হাতে আসে', () => {
  const hs = [hand('SJ S9 SA S10 HK HQ H7 S8'), hand('SK SQ S7 H8 CJ C9 CA C10'), HS[2], HS[3]];
  const G = toPlay(hs, '7'); assert.equal(G.sevCard, id('H', '7')); assert.equal(G.trump, 1); assert.equal(G.hands[0].length, 7);
  assert.throws(() => go(G, [0, 'H7'])); go(G, [0, 'SJ'], [1, 'S7']); E.askTrump(G, 2); assert(G.hands[0].includes(id('H', '7')));
});
test('ডাবল ×২, রিডাবল ×৪', () => {
  const G = table(HS, { single: false }); E.bid(G, 0, 16); E.bid(G, 1, 0); E.bid(G, 2, 0); E.bid(G, 3, 0); E.chooseTrump(G, 0, 1);
  E.double(G, 1, false); E.double(G, 3, true); E.redouble(G, 0, true); assert.equal(G.mult, 4); assert.equal(G.phase, 'handEnd'); // প্রতিপক্ষের হাতে হার্ট নেই
  assert.equal(G.result.reason, 'notrump');
});
test('সিঙ্গেল হ্যান্ড: পার্টনার বসে থাকে, এক পিঠ হারলেই −৩', () => {
  const G = table(HS, { dbl: false }); E.bid(G, 0, 16); E.bid(G, 1, 0); E.bid(G, 2, 0); E.bid(G, 3, 0); E.chooseTrump(G, 0, 0);
  E.single(G, 0, true); go(G, [0, 'HK'], [1, 'S7'], [3, 'C7']); E.endTrick(G); E.nextTrick(G); go(G, [0, 'S10'], [1, 'SK'], [3, 'C8']); E.endTrick(G);
  assert.equal(G.phase, 'between');
  const X = table(HS, { dbl: false }); E.bid(X, 0, 16); E.bid(X, 1, 0); E.bid(X, 2, 0); E.bid(X, 3, 0); E.chooseTrump(X, 0, 0);
  E.single(X, 0, false); E.single(X, 1, false); E.single(X, 2, true); go(X, [2, 'D7'], [3, 'DJ'], [1, 'S7']); E.endTrick(X);
  assert.equal(X.result.delta, -3); E.settle(X); assert.equal(X.scores[0], -3);
});

function botHand(G, lv, hook) {
  E.startHand(G); const L = p => lv[E.team(p)];
  if (G.redealClaim !== null) E.claimRedeal(G, G.redealClaim);
  while (G.phase !== 'handEnd') {
    const a = G.ask && G.ask[0];
    if (G.phase === 'bid') { const p = G.B.toAct; E.bid(G, p, AI.chooseBid(G, p, L(p))); }
    else if (G.phase === 'trump') E.chooseTrump(G, G.bidder, AI.chooseTrump(G, G.bidder, L(G.bidder)));
    else if (G.phase === 'double') E.double(G, a, AI.wantDouble(G, a, L(a)));
    else if (G.phase === 'redouble') E.redouble(G, a, AI.wantRedouble(G, a, L(a)));
    else if (G.phase === 'single') E.single(G, a, AI.wantSingle(G, a));
    else if (G.phase === 'play') { const p = G.turn; if (hook) hook(G, p); const m = AI.chooseMove(G, p, L(p)); if (m === 'ask') E.askTrump(G, p); else E.play(G, p, m); }
    else if (G.phase === 'trickEnd') E.endTrick(G);
    else { const q = E.pairHolder(G); if (q !== null) E.declarePair(G, q); E.nextTrick(G); }
  }
  if (G.result.type === 'normal') {
    assert.equal(G.pts[0] + G.pts[1], 29);
    for (const t of [0, 1]) assert.equal(G.ptsBy[t] + G.ptsBy[t + 2], G.pts[t]);
    const b = E.team(G.bidder); assert.equal(G.pts[b] >= E.goal(G, b), G.result.win); assert.equal(G.pts[1 - b] >= E.goal(G, 1 - b), !G.result.win);
  }
}
console.log('বট:');
test('বট চুরি করে না: লুকানো কার্ড অদলবদল করলেও একই চাল', () => {
  let checks = 0; const r = rng(7);
  const G = E.newMatch({}, k => Math.floor(r() * k));
  for (let i = 0; i < 25; i++) {
    AI.setRandom(rng(100 + i));
    botHand(G, ['medium', 'medium'], (G, me) => {
      const seed = ++checks, X = Object.assign({}, G, { hands: G.hands.map(h => h.slice()) });
      const o = [0, 1, 2, 3].filter(p => p !== me), pool = o.flatMap(p => X.hands[p]);
      for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]]; }
      for (const p of o) X.hands[p] = pool.splice(0, X.hands[p].length);
      if (!G.exposed && me !== G.bidder && G.sevCard === null && G.single === null) X.trump = (G.trump + 1) % 4;
      AI.setRandom(rng(seed)); const a = AI.chooseMove(G, me, 'medium'); AI.setRandom(rng(seed)); const b = AI.chooseMove(X, me, 'medium');
      assert.equal(a, b);
    });
    E.settle(G);
  }
  assert(checks > 300); AI.setRandom(Math.random);
});
const M = +process.argv[2] || 60;
function series(lv, label) {
  const st = { hands: 0, normal: 0, win: 0, void: {}, single: 0, dbl: 0, dblBeat: 0, re: 0, pair: 0, sev: 0, bid: {}, match: [0, 0] }, t0 = Date.now();
  for (let m = 0; m < M; m++) {
    const G = E.newMatch(); let w = null, guard = 0;
    while (w === null) {
      botHand(G, lv); st.hands++; const r = G.result;
      if (r.type === 'normal') { st.normal++; st.win += r.win; st.bid[G.bid] = (st.bid[G.bid] || 0) + 1; if (G.mult > 1) { st.dbl++; st.dblBeat += !r.win; } if (G.mult > 2) st.re++; if (G.pair) st.pair++; if (G.seventh) st.sev++; }
      else if (r.type === 'single') st.single++; else st.void[r.reason] = (st.void[r.reason] || 0) + 1;
      w = E.settle(G); assert(++guard < 3000);
    }
    st.match[w]++;
  }
  console.log('  ' + label, JSON.stringify(st), ((Date.now() - t0) / st.hands).toFixed(0) + 'ms/hand');
  return st;
}
test('পুরো ম্যাচ: কঠিন বনাম সহজ', () => { const s = series(['hard', 'easy'], 'hard-easy'); assert(s.match[0] > s.match[1]); });
test('পুরো ম্যাচ: কঠিন বনাম কঠিন', () => { series(['hard', 'hard'], 'hard-hard'); });
console.log(n + 'টি টেস্ট পাস');
