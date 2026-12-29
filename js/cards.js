/* কার্ডের ছবি: পুরোটাই SVG, কোনো বাইরের ছবি লাগে না */
(function () {
  'use strict';
  const RED = '#c4182c', INK = '#1b1a22', GOLD = '#e3a72f', SKIN = '#e9b98c';
  const use = (s, x, y, w, flip) => `<use href="#s${s}" x="${x - w / 2}" y="${y - w / 2}" width="${w}" height="${w}"${flip ? ` transform="rotate(180 ${x} ${y})"` : ''}/>`;
  const L = 33, R = 67, M = 50;
  const PIPS = {
    0: [[L, 32], [R, 32], [M, 51], [L, 70], [R, 70], [L, 108], [R, 108]],
    1: [[L, 32], [R, 32], [M, 51], [L, 70], [R, 70], [M, 89], [L, 108], [R, 108]],
    6: [[L, 30], [R, 30], [L, 56.500], [R, 56.500], [M, 70], [L, 83.500], [R, 83.500], [L, 110], [R, 110]],
    4: [[L, 30], [R, 30], [M, 43], [L, 56.500], [R, 56.500], [L, 83.500], [R, 83.500], [M, 97], [L, 110], [R, 110]]
  };
  function court(r, s, col) {
    const alt = col === RED ? '#23356b' : '#9c1730';
    const robe = `<path d="M22 70V63C24 52 36 49 50 49S76 52 78 63V70Z" fill="${col}"/><path d="M42 49 50 70 58 49Z" fill="${GOLD}"/><path d="M27 70 33 53M73 70 67 53" stroke="${GOLD}" stroke-width="2.500"/><path d="M46.500 58h7M47.800 63h4.400" stroke="${alt}" stroke-width="1.600"/>`;
    const face = `<ellipse cx="50" cy="38" rx="8.500" ry="10.500" fill="${SKIN}"/><path d="M45.500 37h2.600M51.900 37h2.600" stroke="${INK}" stroke-width="1.500"/>`;
    let hair, hat;
    if (r === 3) { // রাজা
      hair = `<path d="M41 38c0 14 4 16 9 16s9-2 9-16c-2 5-4 5.500-9 5.500S43 43 41 38Z" fill="#5b3a22"/><path d="M47 45.500h6" stroke="${SKIN}" stroke-width="1.500"/>`;
      hat = `<path d="M38 30 36 15l7.500 7L50 12l6.500 10 7.500-7-2 15Z" fill="${GOLD}"/><path d="M38 28.500h24" stroke="${alt}" stroke-width="3"/><circle cx="50" cy="12.500" r="2.200" fill="${col}"/>`;
    } else if (r === 2) { // রানি
      hair = `<path d="M50 25c-12 0-14 9-14 17 0 6-2 9-4 12h9c2-4 1-9 1.500-14 .5-4 3-6 7.500-6s7 2 7.500 6c.5 5-.5 10 1.500 14h9c-2-3-4-6-4-12 0-8-2-17-14-17Z" fill="#2a1a18"/><path d="M47.500 44.500q2.500 1.800 5 0" stroke="${RED}" stroke-width="1.700" fill="none"/>`;
      hat = `<path d="M39 27q11-6 22 0l1-9-6 4-6-7-6 7-6-4Z" fill="${GOLD}"/><circle cx="50" cy="29.500" r="2" fill="${alt}"/>`;
    } else { // গোলাম
      hair = `<path d="M41 31c-3 5-2 11-1 14l3-1V32ZM59 31c3 5 2 11 1 14l-3-1V32Z" fill="#6b4423"/><path d="M45 43q5 3.500 10 0" stroke="#6b4423" stroke-width="1.700" fill="none"/>`;
      hat = `<path d="M38 31c0-9 5-13 12-13s13 4 13 11c-8-3-17-2-25 2Z" fill="${alt}"/><path d="M61 25c7-2 9-8 8-13-6 1-10 5-10 11Z" fill="${GOLD}"/>`;
    }
    const body = r === 2 ? robe + hair + face.replace('/><path', '/><path') + `<path d="M47.500 44.500q2.500 1.800 5 0" stroke="${RED}" stroke-width="1.700" fill="none"/>` : robe + face + hair;
    return `<g>${body}${hat}</g>`;
  }
  function face(c) {
    const s = c >> 3, r = c & 7, col = s & 1 ? RED : INK, name = ['7', '8', 'Q', 'K', '10', 'A', '9', 'J'][r];
    const idx = `<text x="${name === '10' ? 13.500 : 13}" y="25" text-anchor="middle" font-size="25" font-weight="700" ${name === '10' ? 'textLength="21" lengthAdjust="spacingAndGlyphs"' : ''} fill="${col}">${name}</text>${use(s, 13, 37, 16)}`;
    let mid;
    if (name === 'A') mid = use(s, 50, 70, 44);
    else if (PIPS[r]) mid = PIPS[r].map(([x, y]) => use(s, x, y, 19, y > 70)).join('');
    else {
      const half = court(r, s, col);
      mid = `<rect x="22" y="11" width="56" height="118" rx="3" fill="#fbf3dc" stroke="${col}" stroke-width="1.200"/>${half}<g transform="rotate(180 50 70)">${half}</g><path d="M22 70h56" stroke="${GOLD}" stroke-width="1.500"/>`;
    }
    return `<svg viewBox="0 0 100 140" aria-hidden="true"><g fill="${col}" font-family="Georgia,'Times New Roman',serif">${mid}${idx}<g transform="rotate(180 50 70)">${idx}</g></g></svg>`;
  }
  // টেবিলের কোনায় রাখা ট্রাম্প কার্ড: শুধু রঙ, কোনো নম্বর নেই
  const trumpCard = s => `<svg viewBox="0 0 100 140" aria-hidden="true"><g fill="${s & 1 ? RED : INK}">${use(s, 50, 70, 66)}${use(s, 15, 17, 18)}${use(s, 85, 123, 18, true)}</g></svg>`;
  const SUIT_NAMES = ['Spades', 'Hearts', 'Clubs', 'Diamonds'];
  const label = c => ['7', '8', 'Q', 'K', '10', 'A', '9', 'J'][c & 7] + ' of ' + SUIT_NAMES[c >> 3];
  const suitIcon = s => `<svg class="suit ${s & 1 ? 'red' : 'blk'}" viewBox="0 0 24 24" role="img" aria-label="${SUIT_NAMES[s]}"><use href="#s${s}"/></svg>`;
  window.Cards = { face, trumpCard, label, suitIcon, SUIT_NAMES };
})();
