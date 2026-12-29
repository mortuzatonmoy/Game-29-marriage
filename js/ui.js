/* টেবিল দেখানো ও খেলা চালানো */
(function () {
  'use strict';
  const { face, label, suitIcon, SUIT_BN } = window.Cards;
  const $ = id => document.getElementById(id);
  const bn = n => String(n).replace('-', '−').replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d]);
  const NAMES = ['আপনি', 'সুমন', 'রাকিব', 'তানিয়া'];
  const GEN = ['আপনার', 'সুমনের', 'রাকিবের', 'তানিয়ার'];
  const KEY = 'game29.v1';
  let G = null, cfg = { level: 'hard', speed: 1, sound: true }, run = 0, picker = null;

  /* ---------- সেভ ---------- */
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } },
    set() { try { const g = G && Object.assign({}, G); if (g) delete g.ev; localStorage.setItem(KEY, JSON.stringify({ G: g, cfg })); } catch (e) { /* সেভ না হলেও খেলা চলবে */ } }
  };

  /* ---------- শব্দ ---------- */
  let ac = null;
  function sound(kind) {
    if (!cfg.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const t = ac.currentTime;
      if (kind === 'card' || kind === 'shuffle') {
        const reps = kind === 'card' ? 1 : 9;
        for (let k = 0; k < reps; k++) {
          const len = ac.sampleRate * 0.05, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
          for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
          const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
          f.type = 'bandpass'; f.frequency.value = 2200; g.gain.value = kind === 'card' ? 0.5 : 0.22;
          s.buffer = b; s.connect(f).connect(g).connect(ac.destination); s.start(t + k * 0.075);
        }
      } else {
        const notes = { win: [523, 659, 784], lose: [392, 330, 262], pair: [659, 784, 988, 1319], trump: [440, 660], turn: [700] }[kind];
        notes.forEach((f, i) => {
          const o = ac.createOscillator(), g = ac.createGain(), at = t + i * 0.12;
          o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(kind === 'turn' ? 0.06 : 0.16, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
          o.connect(g).connect(ac.destination); o.start(at); o.stop(at + 0.32);
        });
      }
    } catch (e) { /* শব্দ ছাড়াই চলবে */ }
  }

  /* ---------- অপেক্ষা: নতুন ম্যাচ শুরু হলে পুরনো লুপ থেমে যায় ---------- */
  const STOP = {};
  const check = id => { if (id !== run) throw STOP; };
  const wait = (ms, id) => new Promise(r => setTimeout(r, ms * cfg.speed)).then(() => check(id));

  /* ---------- আঁকা ---------- */
  function cardEl(c, tag) {
    const e = document.createElement(tag || 'div'); e.className = 'card'; e.dataset.c = c;
    e.innerHTML = face(c); e.setAttribute('aria-label', label(c)); if (tag !== 'button') e.setAttribute('role', 'img');
    return e;
  }
  const iAmBidder = () => G.bidder === 0;
  function side(t) {
    const s = G.scores[t], T = G.opts.target;
    const pips = Array.from({ length: T }, (_, i) => `<i class="${i < Math.abs(s) ? (s > 0 ? 'p' : 'n') : ''}"></i>`).join('');
    const pts = G.pts && ['play', 'trickEnd', 'between'].includes(G.phase) ? `<small>${G.single === null ? `এই হাতে ${bn(G.pts[t])}` : `পিঠ ${bn(G.won[t])}`}</small>` : '';
    return `<b>${t ? 'ওরা' : 'আমরা'} ${bn(s)}</b><div class="pips">${pips}</div>${pts}`;
  }
  function drawTop() {
    $('us').innerHTML = side(0); $('them').innerHTML = side(1);
    let h = '';
    if (G.single !== null && G.single !== undefined && G.phase !== 'idle') h = `<span>সিঙ্গেল<br>${NAMES[G.single]}</span>`;
    else if (G.bid && G.phase !== 'idle') {
      const who = G.bidder !== null ? G.bidder : G.B.holder, need = G.bidder !== null ? window.Engine.needed(G) : G.bid;
      h = `<strong>${bn(need)}</strong><span>${G.pair ? `ডাক ${bn(G.bid)}` : 'ডাক'}<br>${NAMES[who]}</span>`;
      if (G.trump !== null || G.seventh) h += G.exposed || (iAmBidder() && G.trump !== null) ? suitIcon(G.trump) : '';
      if ((G.trump !== null || G.seventh) && !G.exposed) h += `<span class="hid" title="ট্রাম্প গোপন">${G.seventh ? '৭' : '?'}</span>`;
      if (G.mult > 1) h += `<span class="x">×${bn(G.mult)}</span>`;
    }
    $('contract').innerHTML = h;
  }
  function drawSeats() {
    for (let p = 0; p < 4; p++) {
      const e = $('seat' + p), n = G.hands ? G.hands[p].length + (p === G.bidder && G.sevCard !== null ? 1 : 0) : 0;
      const act = G.phase === 'bid' ? G.B.toAct : G.phase === 'trump' ? G.bidder : G.phase === 'play' ? G.turn : ['double', 'redouble', 'single'].includes(G.phase) ? G.ask[0] : null;
      e.classList.toggle('turn', act === p); e.classList.toggle('opp', (p & 1) === 1);
      const say = e.querySelector('.say');
      e.innerHTML = `<div class="who"><i>${[...NAMES[p]][0]}</i>${NAMES[p]}${p === G.dealer && G.phase !== 'idle' ? '<em>ডিলার</em>' : ''}</div><div class="backs">${'<u></u>'.repeat(n)}</div>`;
      if (say) e.append(say);
    }
  }
  function drawHand(fresh) {
    const h = $('hand'); h.className = ''; h.innerHTML = '';
    if (!G.hands) return;
    const cs = G.hands[0].slice().sort((a, b) => (a >> 3) - (b >> 3) || (b & 7) - (a & 7));
    cs.forEach((c, i) => { const e = cardEl(c, 'button'); e.type = 'button'; if (fresh) { e.classList.add('new'); e.style.animationDelay = i * 45 + 'ms'; } h.append(e); });
    if (iAmBidder() && G.sevCard !== null && G.phase !== 'idle') { const e = cardEl(G.sevCard); e.classList.add('sev'); e.title = 'সপ্তম কার্ড: ট্রাম্প খোলার পর খেলা যাবে'; h.append(e); }
  }
  function markBest() {
    const w = G.trick.length ? window.Engine.currentWinner(G).c : -1;
    document.querySelectorAll('#trick .card').forEach(e => e.classList.toggle('best', +e.dataset.c === w));
  }
  function drawTrick() { $('trick').innerHTML = ''; for (const t of G.trick || []) { const e = cardEl(t.c); e.classList.add('p' + t.p); $('trick').append(e); } if (G.trick) markBest(); }
  function draw(fresh) { drawTop(); drawSeats(); drawHand(fresh); $('lastBtn').disabled = !G.lastTrick; $('hintBtn').disabled = !picker; }
  function say(p, txt) {
    const s = $('seat' + p), old = s.querySelector('.say'); if (old) old.remove();
    const e = document.createElement('div'); e.className = 'say'; e.textContent = txt; s.append(e);
    setTimeout(() => e.remove(), 1500 * cfg.speed + 500);
  }
  async function banner(html, ms, id) { const b = $('banner'); b.innerHTML = html; b.classList.add('on'); try { await wait(ms, id); } finally { b.classList.remove('on'); } }

  /* ---------- আপনার সিদ্ধান্ত ---------- */
  function choose(title, opts, hint) { // opts: [{v, html, main}]
    return new Promise(res => {
      const p = $('panel'); p.innerHTML = `<p>${title}</p><div></div>`;
      const done = v => { picker = null; p.innerHTML = ''; res(v); };
      for (const o of opts) { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = o.html; if (o.main) b.className = 'main'; b.dataset.v = o.v; b.onclick = () => done(o.v); p.lastElementChild.append(b); }
      picker = hint ? { hint: () => { const v = String(hint()); p.querySelectorAll('button').forEach(b => b.classList.toggle('hint', b.dataset.v === v)); } } : null;
      $('hintBtn').disabled = !picker; sound('turn');
    });
  }
  function pickCard() {
    return new Promise(res => {
      const E = window.Engine, ok = E.legal(G, 0), h = $('hand'), p = $('panel'); h.className = 'live';
      const done = v => { picker = null; h.className = ''; h.onclick = null; p.innerHTML = ''; res(v); };
      h.querySelectorAll('button.card').forEach(e => { const good = ok.includes(+e.dataset.c); e.classList.toggle('ok', good); e.disabled = !good; });
      h.onclick = ev => { const e = ev.target.closest('button.card.ok'); if (e) done(+e.dataset.c); };
      if (E.canAsk(G, 0)) { p.innerHTML = `<div><button type="button" class="main" data-v="ask">${iAmBidder() ? 'ট্রাম্প খুলি' : 'ট্রাম্প দেখাও'}</button></div>`; p.querySelector('button').onclick = () => done('ask'); }
      picker = { hint: () => { const m = window.AI.chooseMove(G, 0, 'hard'); document.querySelectorAll('#hand .card, #panel button').forEach(e => e.classList.toggle('hint', (e.dataset.c || e.dataset.v) === String(m))); } };
      $('hintBtn').disabled = false; sound('turn');
    });
  }
  const yesNo = (title, yes, no, hint) => choose(title, [{ v: 1, html: yes, main: true }, { v: 0, html: no }], hint).then(v => v === 1);

  /* ---------- একেক ধাপ ---------- */
  async function think(ms, id, f) { await wait(ms, id); const v = f(); check(id); return v; }
  const steps = {
    async idle(id) {
      $('trick').innerHTML = ''; G.hands = null; draw();
      $('deck').innerHTML = '<i></i>'.repeat(6); $('deck').hidden = false; sound('shuffle');
      try { await wait(1100, id); } finally { $('deck').hidden = true; }
      window.Engine.startHand(G); sound('card'); draw(true); await wait(700, id);
    },
    async bid(id) {
      const E = window.Engine, AI = window.AI;
      if (G.redealClaim !== null) {
        const p = G.redealClaim;
        const y = p === 0 ? await yesNo('আপনার ৪ কার্ডে কোনো পয়েন্ট নেই', 'নতুন করে বাটো', 'এভাবেই খেলি') : (await wait(700, id), true);
        check(id);
        if (y) { say(p, 'হাতে পয়েন্ট নেই!'); E.claimRedeal(G, p); await wait(900, id); return; }
        G.redealClaim = null;
      }
      const o = E.bidOptions(G), p = o.p; let v;
      if (p === 0) {
        const list = []; if (o.canPass) list.push({ v: 0, html: 'পাস' });
        if (o.mode === 'match') list.push({ v: o.min, html: `${bn(o.min)}-তে থাকি`, main: true });
        else for (let b = o.min; b <= o.max; b++) list.push({ v: b, html: bn(b), main: b === o.min });
        const rival = o.mode === 'match' ? `${NAMES[G.B.challenger]} ডেকেছে ${bn(G.bid)}। থাকবেন?` : o.mode === 'raise' ? `${NAMES[G.B.holder]} আছে ${bn(G.bid)}-তে। বাড়াবেন?` : o.canPass ? 'আপনার ডাক' : 'সবাই পাস। আপনাকে ডাকতেই হবে';
        v = await choose(rival, list, () => AI.chooseBid(G, 0, 'hard')); check(id);
      } else v = await think(650, id, () => AI.chooseBid(G, p, cfg.level));
      E.bid(G, p, v); say(p, v ? (o.mode === 'match' ? 'থাকলাম' : bn(v)) : 'পাস');
      if (G.phase === 'trump') { draw(); await wait(500, id); await banner(`${NAMES[G.bidder]} ডাক ${G.bidder ? 'নিল' : 'নিলেন'}: ${bn(G.bid)}`, 1000, id); }
    },
    async trump(id) {
      const E = window.Engine, AI = window.AI; let t;
      if (iAmBidder()) {
        const list = [0, 1, 2, 3].map(s => ({ v: s, html: suitIcon(s) + SUIT_BN[s] }));
        if (G.opts.seventh) list.push({ v: '7', html: '৭ম কার্ড' });
        t = await choose('গোপন ট্রাম্প বেছে নিন', list, () => AI.chooseTrump(G, 0, 'hard')); check(id);
      } else t = await think(900, id, () => AI.chooseTrump(G, G.bidder, cfg.level));
      E.chooseTrump(G, G.bidder, t); say(G.bidder, t === '7' ? 'সপ্তম কার্ড' : 'ট্রাম্প রাখলাম');
      if (G.phase !== 'double') { sound('card'); draw(true); }
      await wait(700, id);
    },
    async double(id) {
      const p = G.ask[0];
      const y = p === 0 ? await yesNo(`${NAMES[G.bidder]} ডেকেছে ${bn(G.bid)}। ডাবল দেবেন?`, 'ডাবল', 'না', () => +window.AI.wantDouble(G, 0, 'hard')) : await think(350, id, () => window.AI.wantDouble(G, p, cfg.level));
      check(id); window.Engine.double(G, p, y); if (y) { say(p, 'ডাবল!'); sound('trump'); drawTop(); await wait(900, id); } await afterDeal(id);
    },
    async redouble(id) {
      const p = G.ask[0];
      const y = p === 0 ? await yesNo(`${NAMES[G.doubler]} ডাবল দিয়েছে। রিডাবল?`, 'রিডাবল', 'না', () => +window.AI.wantRedouble(G, 0, 'hard')) : await think(500, id, () => window.AI.wantRedouble(G, p, cfg.level));
      check(id); window.Engine.redouble(G, p, y); if (y) { say(p, 'রিডাবল!'); sound('trump'); drawTop(); await wait(900, id); } await afterDeal(id);
    },
    async single(id) {
      const p = G.ask[0]; let y = false;
      if (p === 0) {
        const all = G.hands[0].concat(iAmBidder() && G.sevCard !== null ? [G.sevCard] : []);
        if (all.filter(c => (c & 7) === 7).length >= 2) y = await yesNo('একাই ৮ পিঠ তুলবেন? (+৩ / −৩)', 'সিঙ্গেল হ্যান্ড', 'না, সবাই খেলি', () => +window.AI.wantSingle(G, 0));
      } else y = window.AI.wantSingle(G, p);
      check(id); window.Engine.single(G, p, y);
      if (y) { sound('trump'); draw(); await banner(`${NAMES[p]}: সিঙ্গেল হ্যান্ড!`, 1500, id); }
    },
    async play(id) {
      const E = window.Engine, p = G.turn;
      const forced = G.hands[p].length === 1;
      if (G.exposed && !G.shown) await reveal(id);
      const m = p === 0 ? (forced && !E.canAsk(G, 0) ? (await wait(400, id), G.hands[0][0]) : await pickCard()) : await think(520, id, () => window.AI.chooseMove(G, p, cfg.level));
      check(id);
      if (m === 'ask') { say(p, p === G.bidder ? 'ট্রাম্প খুললাম' : 'ট্রাম্প দেখাও!'); E.askTrump(G, p); await wait(500, id); await reveal(id); return; }
      E.play(G, p, m); sound('card');
      const e = cardEl(m); e.classList.add('p' + p, 'f' + p); $('trick').append(e); e.getBoundingClientRect(); e.classList.remove('f' + p);
      markBest(); drawSeats(); if (p === 0) drawHand(); await wait(330, id);
    },
    async trickEnd(id) {
      drawTrick(); await wait(850, id);
      window.Engine.endTrick(G); const w = G.lastWinner;
      document.querySelectorAll('#trick .card').forEach(e => e.classList.add('g' + w));
      if (G.lastPts) say(w, '+' + bn(G.lastPts));
      drawTop(); await wait(480, id); $('trick').innerHTML = '';
    },
    async between(id) {
      const E = window.Engine, p = E.pairHolder(G);
      if (p !== null) {
        const y = p !== 0 || await yesNo(`${SUIT_BN[G.trump]}ের K আর Q আপনার হাতে!`, 'ম্যারেজ দেখাই', 'এখন না', () => 1); check(id);
        if (y) { E.declarePair(G, p); sound('pair'); drawTop(); say(p, 'ম্যারেজ!'); await banner(`${suitIcon(G.trump)}<span>${NAMES[p]}: ম্যারেজ<br>এখন দরকার ${bn(E.needed(G))}</span>`, 1900, id); }
      }
      E.nextTrick(G);
    },
    async handEnd(id) {
      const E = window.Engine, r = G.result, win = E.settle(G);
      if (win === null) store.set(); else { const g = G; G = null; store.set(); G = g; } // শেষ হওয়া ম্যাচ আবার চালানো যাবে না
      drawTop(); drawSeats(); await showResult(r, win); check(id);
      if (win !== null) { G = null; store.set(); openHome(); throw STOP; }
      G.shown = false; G.trick = [];
    }
  };
  async function afterDeal(id) { if (!['double', 'redouble'].includes(G.phase)) { sound('card'); draw(true); await wait(700, id); } }
  async function reveal(id) {
    G.shown = true; if (G.single !== null) return;
    sound('trump'); draw(); await banner(`${suitIcon(G.trump)}<span>ট্রাম্প ${SUIT_BN[G.trump]}</span>`, 1400, id);
  }
  function showResult(r, win) {
    const E = window.Engine; let h;
    if (r.type === 'void') {
      h = `<h2>হাত বাতিল</h2><p class="big">${{ nopoints: `${NAMES[r.by]}: হাতে কোনো পয়েন্ট নেই`, notrump: 'বিপক্ষের কারও হাতে ট্রাম্প নেই', hidden: 'পুরো হাতে কেউ ট্রাম্প খোলেনি' }[r.reason]}। নতুন করে বাটা হবে।</p>`;
    } else {
      const mine = r.team === 0, good = r.win === mine; sound(good ? 'win' : 'lose');
      if (win !== null) h = `<h2>${win === 0 ? 'ম্যাচ জিতেছেন!' : 'ম্যাচ হেরে গেছেন'}</h2>`;
      else h = `<h2>${good ? 'হাতটা আপনাদের' : 'হাতটা ওদের'}</h2>`;
      if (r.type === 'single') h += `<p class="big">${NAMES[G.single]} একা ${r.win ? '৮ পিঠই তুলেছে' : (G.single === 0 ? 'সব পিঠ তুলতে পারেননি' : 'সব পিঠ তুলতে পারেনি')}${G.single === 0 && r.win ? 'ন' : ''}।</p>`;
      else {
        const M = E.maxBid(G), x = v => v / M * 100;
        h += `<p class="big">${GEN[G.bidder]} ডাক ${bn(G.bid)}${G.pair ? `, ম্যারেজে হয়েছে ${bn(r.need)}` : ''}। ${mine ? 'আপনারা তুলেছেন' : 'ওরা তুলেছে'} ${bn(r.got)}।</p>
          <div class="bar ${r.win ? '' : 'lose'}"><i style="width:${x(r.got)}%"></i><b style="left:${x(r.need)}%"></b><span style="left:${x(r.need)}%">দরকার ${bn(r.need)}</span></div>`;
      }
      h += `<p>${mine ? 'আমাদের' : 'ওদের'} স্কোর ${r.delta > 0 ? '+' : ''}${bn(r.delta)}${G.mult > 1 && r.type === 'normal' ? (G.mult === 4 ? ' (রিডাবল)' : ' (ডাবল)') : ''}</p>`;
    }
    h += `<div class="score"><div class="side">${side(0)}</div><div class="side them">${side(1)}</div></div>`;
    $('resultBody').innerHTML = h; $('resultBtn').textContent = win !== null ? 'আবার খেলি' : 'পরের হাত';
    return new Promise(res => { const d = $('result'); d.onclose = () => { d.onclose = null; res(); }; d.showModal(); });
  }

  async function loop() {
    const id = ++run; picker = null; $('panel').innerHTML = ''; $('banner').classList.remove('on'); $('deck').hidden = true;
    draw(); drawTrick();
    try { for (;;) { check(id); await steps[G.phase](id); check(id); store.set(); if (G.phase !== 'handEnd') { drawTop(); drawSeats(); $('lastBtn').disabled = !G.lastTrick; } } }
    catch (e) { if (e !== STOP) throw e; }
  }

  /* ---------- মেনু ---------- */
  function openHome() {
    run++; const s = store.get(), has = !!(s && s.G); $('contBtn').hidden = !has; $('newBtn').className = has ? '' : 'main'; $('contBtn').className = 'main';
    const f = $('homeForm').elements; f.level.value = cfg.level; f.speed.value = String(cfg.speed);
    if (!$('home').open) $('home').showModal();
  }
  $('homeForm').onsubmit = e => {
    const f = e.target.elements; cfg.level = f.level.value; cfg.speed = +f.speed.value;
    const s = store.get();
    if (e.submitter && e.submitter.value === 'cont' && s && s.G) { G = s.G; G.randInt = window.Engine.secureInt; }
    else G = window.Engine.newMatch({ minBid: +f.minBid.value, lastTrick: f.lastTrick.checked, seventh: f.seventh.checked, dbl: f.dbl.checked, single: f.single.checked });
    store.set(); loop();
  };
  $('home').oncancel = e => e.preventDefault();
  $('menuBtn').onclick = () => { $('soundBtn').textContent = cfg.sound ? 'শব্দ বন্ধ করুন' : 'শব্দ চালু করুন'; $('menu').showModal(); };
  $('soundBtn').onclick = () => { cfg.sound = !cfg.sound; store.set(); $('soundBtn').textContent = cfg.sound ? 'শব্দ বন্ধ করুন' : 'শব্দ চালু করুন'; };
  $('homeBtn').onclick = () => { $('menu').close(); store.set(); openHome(); };
  $('hintBtn').onclick = () => { if (picker) picker.hint(); };
  $('lastBtn').onclick = () => {
    if (!G || !G.lastTrick) return;
    $('lastBody').innerHTML = ''; for (const t of G.lastTrick) { const d = document.createElement('div'); d.append(cardEl(t.c)); const n = document.createElement('span'); n.textContent = NAMES[t.p]; if (t.p === G.lastWinner) n.className = 'w'; d.append(n); $('lastBody').append(d); }
    $('last').showModal();
  };
  document.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => $(b.dataset.open).showModal(); });
  [7, 6, 5, 4, 3, 2, 1, 0].forEach(r => { const d = document.createElement('div'); d.append(cardEl(8 + r)); d.append(bn(window.Engine.POINTS[r])); $('rank').append(d); });
  [10, 11, 14, 15].forEach(c => $("fan").append(cardEl(c)));

  const s = store.get(); if (s && s.cfg) cfg = Object.assign(cfg, s.cfg);
  G = window.Engine.newMatch(); draw(); openHome();
})();
