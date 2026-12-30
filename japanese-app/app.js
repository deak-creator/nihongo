'use strict';
/* global KANA_ROWS, DAKU_ROWS, VOCAB, MNEMONICS */

/* ---------- utilities ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const jsq = s => esc(String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/* split into groups of about n, kept even (13 by 6 gives 5+4+4, not 6+6+1) */
const chunk = (a, n) => { const k = Math.ceil(a.length / n), out = []; for (let i = 0; i < k; i++) out.push(a.slice(Math.round(i * a.length / k), Math.round((i + 1) * a.length / k))); return out; };
const toKata = s => [...s].map(c => { const n = c.charCodeAt(0); return n >= 0x3041 && n <= 0x3096 ? String.fromCharCode(n + 0x60) : c; }).join('');
const MIN = 60e3, HOUR = 36e5, DAY = 864e5;
const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const parseDay = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / DAY);

const params = new URLSearchParams(location.search);
const DEMO = params.has('demo');
const memStore = {};
const store = {
  get(k, d) {
    try {
      const v = DEMO ? memStore[k] : localStorage.getItem('nihongo.' + k);
      return v == null ? d : JSON.parse(v);
    } catch { return d; }
  },
  set(k, v) {
    const s = JSON.stringify(v);
    if (DEMO) { memStore[k] = s; return; }
    try { localStorage.setItem('nihongo.' + k, s); } catch { /* storage full or blocked */ }
  },
};

/* ---------- themes ---------- */
const THEMES = [
  { id: 'sakura', name: 'Sakura', desc: 'Clean and calm, cherry red. Follows your phone\'s light/dark mode.', color: '#d7263d' },
  { id: 'playful', name: 'Playful', desc: 'Bright, chunky buttons and bold colours, like Duolingo.', color: '#58cc02' },
  { id: 'washi', name: 'Washi & Ink', desc: 'Traditional paper and brush-ink look with a red stamp.', color: '#c8402a' },
  { id: 'neon', name: 'Neon Tokyo', desc: 'Dark night-city vibe with glowing pink and cyan.', color: '#ff3d8b' },
  { id: 'zen', name: 'Zen', desc: 'Minimal black and white, nothing to distract you, like Anki.', color: '#111111' },
];

/* ---------- state ---------- */
let progress = store.get('progress', {});
let lessonsDone = store.get('lessons', {});
const settings = Object.assign({ theme: 'sakura', speech: true, rate: 0.85, furigana: true, romaji: 'auto', dailyGoal: 20 }, store.get('settings', {}));
const stats = Object.assign({ reviews: 0, correct: 0, lastDay: null, streak: 0, freezes: 0, today: { day: null, count: 0, fresh: 0 } }, store.get('stats', {}));
const saveSettings = () => store.set('settings', settings);
const saveStats = () => store.set('stats', stats);

function applyTheme() {
  const id = params.get('theme') || settings.theme;
  const t = THEMES.find(x => x.id === id) || THEMES[0];
  document.documentElement.dataset.theme = t.id;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = t.id === 'neon' ? '#0d0b1e' : t.id === 'zen' ? '#ffffff' : t.id === 'washi' ? '#f3ead8' : t.color;
}

/* Streak with forgiveness: every 7-day streak earns a "freeze" (max 2) that covers a missed day. */
function markStudied(n = 1, fresh = 0) {
  const today = dayKey();
  if (stats.lastDay !== today) {
    const missed = stats.lastDay ? daysBetween(stats.lastDay, today) - 1 : -1;
    if (missed === 0) stats.streak++;
    else if (missed > 0 && missed <= stats.freezes) { stats.freezes -= missed; stats.streak++; }
    else stats.streak = 1;
    stats.lastDay = today;
    if (stats.streak % 7 === 0) stats.freezes = Math.min(2, stats.freezes + 1);
  }
  if (stats.today.day !== today) stats.today = { day: today, count: 0, fresh: 0 };
  stats.today.count += n;
  stats.today.fresh += fresh;
  saveStats();
}
function currentStreak() {
  if (!stats.lastDay) return 0;
  const missed = daysBetween(stats.lastDay, dayKey()) - 1;
  return missed <= 0 || missed <= stats.freezes ? stats.streak : 0;
}
const todayCount = () => stats.today.day === dayKey() ? stats.today.count : 0;
const todayFresh = () => stats.today.day === dayKey() ? stats.today.fresh : 0;

/* ---------- decks ---------- */
const parseRows = rows => rows.map(r => r.split(' ').map(c => c === '_' ? null : { k: c.split(':')[0], ro: c.split(':')[1] }));
const KANA_GRID = parseRows(KANA_ROWS);
const DAKU_GRID = parseRows(DAKU_ROWS);
const BASE_ROMAJI = {};
KANA_GRID.flat().filter(Boolean).forEach(x => { BASE_ROMAJI[x.k] = x.ro; BASE_ROMAJI[toKata(x.k)] = x.ro; });

function kanaMnemonic(jp, ro) {
  if (MNEMONICS[jp]) return MNEMONICS[jp];
  const handaku = ro[0] === 'p';
  const base = String.fromCharCode(jp.charCodeAt(0) - (handaku ? 2 : 1));
  return `${base} (${BASE_ROMAJI[base]}) plus ${handaku ? 'a small circle ゜ makes it "p"' : 'two dashes ゛ makes it voiced'}: "${ro}"`;
}

const DECKS = {};
const addDeck = (id, name, group, cards) => { DECKS[id] = { id, name, group, cards }; cards.forEach(c => { c.deck = id; }); };
const kanaCards = (grid, prefix, conv) => grid.flat().filter(Boolean).map(x => {
  const jp = conv(x.k);
  return { id: prefix + jp, jp, reading: jp, romaji: x.ro, meaning: x.ro, isKana: true, mnemonic: kanaMnemonic(jp, x.ro) };
});
addDeck('hira', 'Hiragana', 'Kana', kanaCards(KANA_GRID, 'h:', s => s));
addDeck('hira2', 'Hiragana ゛゜', 'Kana', kanaCards(DAKU_GRID, 'h:', s => s));
addDeck('kata', 'Katakana', 'Kana', kanaCards(KANA_GRID, 'k:', toKata));
addDeck('kata2', 'Katakana ゛゜', 'Kana', kanaCards(DAKU_GRID, 'k:', toKata));
Object.entries(VOCAB).forEach(([cat, lines]) => {
  addDeck('v:' + cat, cat, 'Words', lines.map(l => {
    const [jp, reading, romaji, meaning, sentence, sentenceEn] = l.split('|');
    return { id: 'v:' + jp + '|' + reading, jp, reading, romaji, meaning, sentence, sentenceEn, isKana: false };
  }));
});
const ALL_CARDS = Object.values(DECKS).flatMap(d => d.cards);
const CARD_BY_ID = Object.fromEntries(ALL_CARDS.map(c => [c.id, c]));
const ALL_VOCAB = ALL_CARDS.filter(c => !c.isKana);

/* ---------- course: the recommended order (kana first, words woven in) ---------- */
function kanaUnit(id, title, icon, deckId, grid, groups) {
  const prefix = deckId.startsWith('hira') ? 'h:' : 'k:';
  const conv = deckId.startsWith('hira') ? (s => s) : toKata;
  const lessons = groups.map((rows, i) => {
    const cards = rows.flatMap(r => grid[r].filter(Boolean).map(x => CARD_BY_ID[prefix + conv(x.k)]));
    return { id: `${id}-${i}`, title: cards.map(c => c.jp).join(' '), cards };
  });
  return { id, title, icon, lessons };
}
function wordUnit(cat, icon, size = 6) {
  const cards = DECKS['v:' + cat].cards;
  const parts = chunk(cards, size);
  return { id: 'w-' + cat, title: cat, icon, lessons: parts.map((p, i) => ({ id: `w-${cat}-${i}`, title: parts.length > 1 ? `${cat} ${i + 1}` : cat, cards: p })) };
}
const BASIC_GROUPS_1 = [[0], [1], [2], [3], [4]];
const BASIC_GROUPS_2 = [[5], [6], [7, 8], [9, 10]];
const DAKU_GROUPS = [[0, 1], [2, 3], [4]];
const UNITS = [
  kanaUnit('hira1', 'Hiragana 1', 'あ', 'hira', KANA_GRID, BASIC_GROUPS_1),
  kanaUnit('hira2', 'Hiragana 2', 'は', 'hira', KANA_GRID, BASIC_GROUPS_2),
  wordUnit('Greetings', '👋', 5),
  kanaUnit('hira3', 'Hiragana ゛゜', 'が', 'hira2', DAKU_GRID, DAKU_GROUPS),
  wordUnit('Numbers', '🔢'),
  kanaUnit('kata1', 'Katakana 1', 'ア', 'kata', KANA_GRID, BASIC_GROUPS_1),
  kanaUnit('kata2', 'Katakana 2', 'ハ', 'kata', KANA_GRID, BASIC_GROUPS_2),
  wordUnit('Food & Drink', '🍣'),
  kanaUnit('kata3', 'Katakana ゛゜', 'ガ', 'kata2', DAKU_GRID, DAKU_GROUPS),
  wordUnit('People', '🧑'),
  wordUnit('Time', '⏰'),
  wordUnit('Places', '🗼'),
  wordUnit('Verbs', '🏃'),
  wordUnit('Adjectives', '✨'),
  wordUnit('Colours', '🎨'),
  wordUnit('Animals', '🐱'),
  wordUnit('Phrases', '💬', 5),
];
const LESSONS = UNITS.flatMap(u => u.lessons.map(l => Object.assign(l, { unit: u })));
LESSONS.forEach((l, i) => { l.index = i; });

/* Lessons whose items were all learned before (e.g. older app version) count as done. */
LESSONS.forEach(l => { if (!lessonsDone[l.id] && l.cards.every(c => progress[c.id])) lessonsDone[l.id] = true; });
store.set('lessons', lessonsDone);
const isUnlocked = l => l.index === 0 || !!lessonsDone[LESSONS[l.index - 1].id];
const nextLesson = () => LESSONS.find(l => !lessonsDone[l.id]);

/* ---------- speech ---------- */
let jaVoice = null;
const hasSpeech = () => 'speechSynthesis' in window && settings.speech;
function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  jaVoice = vs.find(v => /^ja/i.test(v.lang) && /google|kyoko|o-ren|natural/i.test(v.name)) || vs.find(v => /^ja/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speak(text) {
  if (!hasSpeech()) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ja-JP'; u.rate = settings.rate;
  if (jaVoice) u.voice = jaVoice;
  speechSynthesis.speak(u);
}

/* ---------- spaced repetition (Leitner boxes) ---------- */
const INTERVALS = [0, 10 * MIN, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY, 90 * DAY];
const MAX_BOX = INTERVALS.length - 1;
const LEARNED_BOX = 3;
const FIRST_REVIEW = 4 * HOUR;
const STAGES = [
  { name: 'Learning', min: 1, max: 2 },
  { name: 'Familiar', min: 3, max: 4 },
  { name: 'Known', min: 5, max: 6 },
  { name: 'Mastered', min: 7, max: 7 },
];

function grade(card, g) { // 0 = again, 1 = good, 2 = easy
  const p = progress[card.id] || { box: 0, due: 0 };
  p.box = g === 0 ? 1 : Math.min(MAX_BOX, p.box + g);
  p.due = Date.now() + (g === 0 ? MIN : INTERVALS[p.box]);
  progress[card.id] = p;
  store.set('progress', progress);
  stats.reviews++; if (g > 0) stats.correct++;
  markStudied(1);
}
const dueCards = () => { const now = Date.now(); return ALL_CARDS.filter(c => progress[c.id] && progress[c.id].due <= now); };
const learnedCount = cards => cards.filter(c => progress[c.id] && progress[c.id].box >= LEARNED_BOX).length;
const hiraKnown = () => learnedCount(DECKS.hira.cards) / DECKS.hira.cards.length;
/* Romaji fades out once you can read hiragana, so you stop relying on it. */
const showRomaji = () => settings.romaji === 'always' || (settings.romaji === 'auto' && hiraKnown() < 0.8);
function nextDueIn() {
  const t = Math.min(...Object.values(progress).map(p => p.due).filter(d => d > Date.now()));
  if (!isFinite(t)) return null;
  const ms = t - Date.now();
  return ms < HOUR ? `${Math.max(1, Math.round(ms / MIN))} min` : ms < DAY ? `${Math.round(ms / HOUR)} h` : `${Math.round(ms / DAY)} d`;
}

/* ---------- views ---------- */
let tab = 'home';
let session = null;
let lessonRun = null;
let quiz = null;
const quizCfg = { deck: 'hira', dir: 'jp', mode: 'choice' };
let wordFilter = '';
let chartKata = false;
let deferredInstall = null;

const main = () => $('#main');
function setTab(t) {
  tab = t;
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  render();
  window.scrollTo(0, 0);
}
function render() {
  main().innerHTML = (VIEWS[tab] || VIEWS.home)();
  const typed = $('#typed');
  if (typed && !typed.disabled) typed.focus();
}

const speakBtn = text => hasSpeech() ? `<button class="say" onclick="event.stopPropagation();App.say('${jsq(text)}')" aria-label="Play audio">🔊</button>` : '';
function jpBlock(c, big) {
  const showReading = settings.furigana && !c.isKana && c.reading !== c.jp;
  return `<div class="jp ${big ? 'big' : ''} ${c.jp.length > 6 ? 'long' : ''}">${showReading ? `<div class="furi">${esc(c.reading)}</div>` : ''}${esc(c.jp)}</div>`;
}
function sentenceBlock(c) {
  if (!c.sentence) return '';
  return `<div class="sentence" onclick="event.stopPropagation();App.say('${jsq(c.sentence)}')"><div class="s-jp">${esc(c.sentence)} ${hasSpeech() ? '🔊' : ''}</div><div class="s-en">${esc(c.sentenceEn)}</div></div>`;
}
function ring(value, max, label) {
  const pct = Math.min(1, max ? value / max : 0);
  const r = 26, circ = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 64 64" aria-label="${label}"><circle cx="32" cy="32" r="${r}" class="ring-bg"/><circle cx="32" cy="32" r="${r}" class="ring-fg" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - pct)}"/><text x="32" y="37" text-anchor="middle">${pct >= 1 ? '✓' : value}</text></svg>`;
}

const NODE_OFFSETS = [0, 44, 66, 44, 0, -44, -66, -44];
const VIEWS = {
  home() {
    const due = dueCards().length;
    const next = nextLesson();
    const goal = settings.dailyGoal;
    const done = todayCount();
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const wotd = ALL_VOCAB[Math.abs([...dayKey()].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7)) % ALL_VOCAB.length];
    let globalNode = 0;
    const path = UNITS.map(u => {
      const doneN = u.lessons.filter(l => lessonsDone[l.id]).length;
      const nodes = u.lessons.map(l => {
        const state = lessonsDone[l.id] ? 'done' : (next && next.id === l.id) ? 'current' : isUnlocked(l) ? 'open' : 'locked';
        const x = NODE_OFFSETS[globalNode++ % NODE_OFFSETS.length];
        return `<div class="node-wrap" style="--x:${x}px"><button class="node ${state}" onclick="App.openLesson(${l.index})" aria-label="${esc(l.title)}">${state === 'done' ? '✓' : state === 'locked' ? '🔒' : esc(u.icon)}</button>${state === 'current' ? '<span class="node-tag">START</span>' : ''}<small>${esc(l.title)}</small></div>`;
      }).join('');
      return `<section class="unit"><header class="unit-head"><span class="unit-icon">${esc(u.icon)}</span><div><b>${esc(u.title)}</b><small>${doneN}/${u.lessons.length} lessons</small></div></header><div class="path">${nodes}</div></section>`;
    }).join('');
    return `
      <header class="hero"><h1>こんにちは!</h1><p>${done >= goal ? 'Daily goal done. 素晴らしい!' : 'A little every day is the secret.'}</p>
        <button class="icon-btn gear" onclick="App.tab('settings')" aria-label="Settings">⚙️</button></header>
      <section class="stats">
        <div class="stat"><b>🔥 ${currentStreak()}</b><span>day streak${stats.freezes ? ` · ❄️${stats.freezes}` : ''}</span></div>
        <div class="stat"><b>${due}</b><span>reviews due</span></div>
        <div class="stat goal">${ring(done, goal, 'Daily goal')}<span>goal ${Math.min(done, goal)}/${goal}</span></div>
      </section>
      ${due ? `<button class="primary wide" onclick="App.startReview()">Review ${due} card${due > 1 ? 's' : ''}</button>` : ''}
      ${next ? `<button class="${due ? 'secondary' : 'primary'} wide" onclick="App.openLesson(${next.index})">${lessonsDone[LESSONS[0].id] ? 'Next lesson' : 'Start your first lesson'} · ${esc(next.title)}</button>` : '<p class="hint center">You\'ve finished every lesson. Keep up your reviews! 🎉</p>'}
      ${todayFresh() >= 15 ? '<p class="hint center">You\'ve learned lots of new items today. Doing your reviews tomorrow will help them stick.</p>' : ''}
      ${path}
      <section class="card wotd" onclick="App.say('${jsq(wotd.reading)}')">
        <small>Word of the day 🔊</small>
        ${jpBlock(wotd, true)}
        <div class="romaji">${esc(wotd.romaji)}</div>
        <div class="meaning">${esc(wotd.meaning)}</div>
        ${sentenceBlock(wotd)}
      </section>
      ${!standalone && deferredInstall ? '<button class="secondary wide" onclick="App.install()">📲 Install app</button>' : ''}
      ${!standalone && isIOS ? '<p class="hint center">📲 To install: tap <b>Share</b> then <b>Add to Home Screen</b>.</p>' : ''}
    `;
  },

  lesson() { return lessonView(); },

  kana() {
    const conv = chartKata ? toKata : (s => s);
    const prefix = chartKata ? 'k:' : 'h:';
    const cell = x => {
      if (!x) return '<div class="cell empty"></div>';
      const k = conv(x.k); const p = progress[prefix + k];
      const lvl = !p ? '' : p.box >= 5 ? 'm3' : p.box >= LEARNED_BOX ? 'm2' : 'm1';
      return `<button class="cell ${lvl}" onclick="App.kanaTap('${prefix + k}', this)"><span>${k}</span><small>${x.ro}</small></button>`;
    };
    const grid = g => `<div class="grid">${g.map(r => r.map(cell).join('')).join('')}</div>`;
    return `
      <h2>Kana chart</h2>
      <div class="seg"><button class="${!chartKata ? 'on' : ''}" onclick="App.chart(false)">Hiragana</button><button class="${chartKata ? 'on' : ''}" onclick="App.chart(true)">Katakana</button></div>
      <p class="hint">Tap a character to hear it and see its memory trick.</p>
      <div id="kana-tip" class="tip" hidden></div>
      ${grid(KANA_GRID)}
      <h3>Dakuten ゛ and handakuten ゜</h3>
      ${grid(DAKU_GRID)}
      <div class="legend"><span class="m1">learning</span><span class="m2">learned</span><span class="m3">mastered</span></div>
    `;
  },

  review() {
    if (session) return reviewSession();
    const due = dueCards().length;
    const started = Object.values(progress);
    const stageBars = STAGES.map(s => {
      const n = started.filter(p => p.box >= s.min && p.box <= s.max).length;
      return `<div class="stage"><b>${n}</b><span>${s.name}</span></div>`;
    }).join('');
    const when = nextDueIn();
    return `
      <h2>Reviews</h2>
      <p class="hint">Reviews bring back what you've learned just before you'd forget it. Try to recall the answer <b>before</b> you reveal it.</p>
      <section class="stages">${stageBars}</section>
      ${due ? `<button class="primary wide" onclick="App.startReview()">Start · ${due} due</button>`
        : `<div class="card empty-state"><div class="big-emoji">🌸</div><b>All caught up!</b><p class="hint">${when ? `Next review in ${when}.` : 'Finish a lesson to add cards here.'}</p></div>
           ${nextLesson() ? `<button class="secondary wide" onclick="App.openLesson(${nextLesson().index})">Do a lesson instead</button>` : ''}`}
      <h3>By deck</h3>
      <ul class="decklist">${Object.values(DECKS).map(d => `<li><span>${esc(d.name)}</span><span class="bar small"><i style="width:${Math.round(100 * learnedCount(d.cards) / d.cards.length)}%"></i></span><small>${learnedCount(d.cards)}/${d.cards.length}</small></li>`).join('')}</ul>
    `;
  },

  quiz() {
    if (quiz) return quizView();
    const deckChips = Object.values(DECKS).map(d =>
      `<button class="chip ${quizCfg.deck === d.id ? 'on' : ''}" onclick="App.qcfg('deck','${jsq(d.id)}')">${esc(d.name)}</button>`).join('');
    const isKana = DECKS[quizCfg.deck].cards[0].isKana;
    const noVoice = !hasSpeech();
    return `
      <h2>Quiz</h2>
      <p class="hint">Free practice on any deck. Typing the answer makes you recall it, which sticks better than picking from a list.</p>
      <h3>Deck</h3><div class="chips">${deckChips}</div>
      <h3>Answer style</h3>
      <div class="seg three"><button class="${quizCfg.mode === 'choice' ? 'on' : ''}" onclick="App.qcfg('mode','choice')">Choose</button><button class="${quizCfg.mode === 'type' ? 'on' : ''}" onclick="App.qcfg('mode','type')">Type romaji</button><button class="${quizCfg.mode === 'listen' ? 'on' : ''}" ${noVoice ? 'disabled' : ''} onclick="App.qcfg('mode','listen')">Listen 🎧</button></div>
      ${quizCfg.mode === 'choice' || (quizCfg.mode === 'type' && !isKana) ? `
      <h3>Direction</h3>
      <div class="seg"><button class="${quizCfg.dir === 'jp' ? 'on' : ''}" onclick="App.qcfg('dir','jp')">日本語 → ${isKana ? 'romaji' : 'English'}</button><button class="${quizCfg.dir === 'en' ? 'on' : ''}" onclick="App.qcfg('dir','en')">${isKana ? 'romaji' : 'English'} → 日本語</button></div>` : ''}
      <button class="primary wide" onclick="App.startQuiz()">Start 10 questions</button>
    `;
  },

  words() {
    const q = wordFilter.trim().toLowerCase();
    const match = c => !q || [c.jp, c.reading, c.romaji, c.meaning].some(s => s.toLowerCase().includes(q));
    const ro = showRomaji();
    const sections = Object.values(DECKS).filter(d => d.group === 'Words').map(d => {
      const items = d.cards.filter(match);
      if (!items.length) return '';
      return `<h3>${esc(d.name)}</h3><ul class="words">${items.map(c => `
        <li onclick="App.say('${jsq(c.reading)}')">
          <div class="w-jp">${esc(c.jp)}${c.reading !== c.jp ? `<small>${esc(c.reading)}</small>` : ''}</div>
          <div class="w-en"><b>${esc(c.meaning)}</b>${ro ? `<small>${esc(c.romaji)}</small>` : ''}<small class="w-s">${esc(c.sentence)}</small></div>
          <span class="dot ${progress[c.id] ? (progress[c.id].box >= LEARNED_BOX ? 'm2' : 'm1') : ''}"></span>
        </li>`).join('')}</ul>`;
    }).join('');
    return `
      <h2>Word list</h2>
      <input id="search" type="search" placeholder="Search English, romaji or Japanese…" value="${esc(wordFilter)}" oninput="App.search(this.value)">
      <div id="wordlist">${sections || '<p class="hint">No matches.</p>'}</div>
    `;
  },

  settings() {
    const current = params.get('theme') || settings.theme;
    return `
      <h2>Settings</h2>
      <h3>Style</h3>
      <div class="themes">${THEMES.map(t => `<button class="theme-pick ${current === t.id ? 'on' : ''}" onclick="App.set('theme','${t.id}')"><span class="swatch" data-swatch="${t.id}"></span><b>${t.name}</b><small>${t.desc}</small></button>`).join('')}</div>
      <a class="secondary wide center-text" href="preview.html">Compare all styles side by side</a>
      <h3>Learning</h3>
      <label class="row">Daily goal (cards) <select onchange="App.set('dailyGoal', +this.value)">
        ${[10, 20, 30, 50].map(n => `<option ${settings.dailyGoal === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="row">Show romaji <select onchange="App.set('romaji', this.value)">
        <option value="auto" ${settings.romaji === 'auto' ? 'selected' : ''}>Until I know hiragana</option>
        <option value="always" ${settings.romaji === 'always' ? 'selected' : ''}>Always</option>
        <option value="never" ${settings.romaji === 'never' ? 'selected' : ''}>Never</option></select></label>
      <label class="row">Show kana above kanji <input type="checkbox" ${settings.furigana ? 'checked' : ''} onchange="App.set('furigana', this.checked)"></label>
      <h3>Audio</h3>
      <label class="row">Speak Japanese audio <input type="checkbox" ${settings.speech ? 'checked' : ''} onchange="App.set('speech', this.checked)"></label>
      <label class="row">Speech speed <input type="range" min="0.5" max="1.2" step="0.05" value="${settings.rate}" onchange="App.set('rate', +this.value); App.say('はじめまして')"></label>
      ${!jaVoice && 'speechSynthesis' in window ? '<p class="hint">⚠️ No Japanese voice found on this device. Add one in your phone\'s text-to-speech settings to hear audio.</p>' : ''}
      <p class="hint">Total reviews: ${stats.reviews} · Accuracy: ${stats.reviews ? Math.round(100 * stats.correct / stats.reviews) : 0}% · Streak freezes: ${stats.freezes} (earn one every 7 days)</p>
      <button class="danger wide" onclick="App.reset()">Reset all progress</button>
      <button class="secondary wide" onclick="App.tab('home')">Back</button>
    `;
  },
};

/* ---------- multiple-choice helpers ---------- */
const enSide = c => c.isKana ? c.romaji : c.meaning;
function makeOptions(card, pool, answerOf, promptOf) {
  const seen = new Set([answerOf(card)]);
  const out = [];
  for (const d of shuffle(pool)) {
    if (out.length >= 3) break;
    if (seen.has(answerOf(d)) || promptOf(d) === promptOf(card)) continue;
    seen.add(answerOf(d)); out.push(answerOf(d));
  }
  return shuffle([answerOf(card), ...out]);
}
const norm = s => s.toLowerCase().replace(/[^a-z]/g, '').replace(/nn/g, 'n').replace(/([aeiou])\1/g, '$1').replace(/ou/g, 'o');
const ALTS = { shi: ['si'], chi: ['ti'], tsu: ['tu'], fu: ['hu'], ji: ['zi', 'di'], zu: ['du'], wo: ['o'] };
function isTypedCorrect(input, expected) {
  const n = norm(input);
  return [expected, ...(ALTS[expected] || [])].some(e => norm(e) === n);
}

/* A question object: { card, kind: 'recog'|'recall'|'type'|'listen', prompt, answer, options } */
function buildQuestion(card, kind, pool) {
  const jp = c => c.jp;
  if (kind === 'recog') return { card, kind, prompt: card.jp, answer: enSide(card), options: makeOptions(card, pool, enSide, jp) };
  if (kind === 'recall') return { card, kind, prompt: enSide(card), answer: card.jp, options: makeOptions(card, pool, jp, enSide) };
  if (kind === 'listen') return { card, kind, prompt: card.reading, answer: enSide(card), options: makeOptions(card, pool, enSide, c => c.reading) };
  return { card, kind: 'type', prompt: card.isKana ? card.jp : card.meaning, answer: card.romaji };
}
function questionHTML(q, st, onAnswer) {
  const answered = st.answered;
  const correct = answered && st.correct;
  let promptHTML;
  if (q.kind === 'listen') promptHTML = `<button class="listen-btn" onclick="App.say('${jsq(q.prompt)}')">🔊</button><small>What did you hear?</small>`;
  else if (q.kind === 'recog' || (q.kind === 'type' && (q.card.isKana || q.showJp))) promptHTML = `${jpBlock(q.card, true)}${q.kind === 'type' ? '<small>Type the reading in romaji</small>' : ''}`;
  else promptHTML = `<div class="meaning big">${esc(q.prompt)}</div><small>${q.kind === 'type' ? 'Type it in romaji' : 'Pick the Japanese'}</small>`;
  let body;
  if (q.kind === 'type') {
    body = `<form onsubmit="${onAnswer}.typed(event)"><input id="typed" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type romaji…" ${answered ? 'disabled' : ''} value="${esc(st.raw || '')}" class="${answered ? (correct ? 'right' : 'wrong') : ''}">
      ${answered ? '' : '<button class="primary wide">Check</button>'}</form>`;
  } else {
    body = `<div class="options">${q.options.map((o, idx) => {
      let cls = '';
      if (answered) { if (o === q.answer) cls = 'right'; else if (o === st.chosen) cls = 'wrong'; }
      const jpOpt = q.kind === 'recall';
      return `<button class="opt ${cls} ${jpOpt ? 'jp-opt' : ''}" ${answered ? 'disabled' : ''} onclick="${onAnswer}.answer(${idx})"><kbd>${idx + 1}</kbd>${esc(o)}</button>`;
    }).join('')}</div>`;
  }
  const c = q.card;
  const fb = answered ? `<p class="feedback ${correct ? 'ok' : 'bad'}">${correct ? '正解! Correct · ' : 'Answer: '}<b>${esc(c.jp)}</b> ${c.isKana ? '= ' + esc(c.romaji) : `(${esc(c.romaji)}) = ${esc(c.meaning)}`}</p>
    ${!correct && c.mnemonic ? `<p class="tip">💡 ${esc(c.mnemonic)}</p>` : ''}
    <button class="primary wide" onclick="${onAnswer}.next()">Continue →</button>` : '';
  return `<section class="card prompt" ${q.kind !== 'listen' ? `onclick="App.say('${jsq(c.reading)}')"` : ''}>${promptHTML}</section>${body}${fb}`;
}

/* ---------- lessons: learn → practise until right → added to reviews ---------- */
function openLesson(i) {
  const l = LESSONS[i];
  if (!l) return;
  if (!isUnlocked(l) && !lessonsDone[l.id] && !confirm('Skip ahead to this lesson? You can still go back to earlier ones.')) return;
  lessonRun = { lesson: l, phase: 'intro', i: 0 };
  setTab('lesson');
  speak(l.cards[0].reading);
}
function startPractice() {
  const l = lessonRun.lesson;
  const pool = [...l.cards, ...DECKS[l.cards[0].deck].cards];
  const voice = hasSpeech() && jaVoice;
  const qs = [];
  l.cards.forEach(c => qs.push(buildQuestion(c, 'recog', pool)));
  l.cards.forEach(c => qs.push(buildQuestion(c, voice && Math.random() < 0.4 ? 'listen' : 'recall', pool)));
  l.cards.forEach(c => qs.push(buildQuestion(c, 'type', pool)));
  Object.assign(lessonRun, { phase: 'practice', queue: [...shuffle(qs.slice(0, l.cards.length)), ...shuffle(qs.slice(l.cards.length))], total: qs.length, done: 0, mistakes: 0, answered: false });
  render();
  autoListen();
}
function autoListen() {
  const q = lessonRun && lessonRun.phase === 'practice' ? lessonRun.queue[0] : quiz && quiz.qs[quiz.i];
  if (q && q.kind === 'listen') setTimeout(() => speak(q.prompt), 250);
}
function finishLesson() {
  const l = lessonRun.lesson;
  let added = 0;
  l.cards.forEach(c => { if (!progress[c.id]) { progress[c.id] = { box: 1, due: Date.now() + FIRST_REVIEW }; added++; } });
  store.set('progress', progress);
  lessonsDone[l.id] = true;
  store.set('lessons', lessonsDone);
  markStudied(l.cards.length, added);
  lessonRun.phase = 'done';
  lessonRun.added = added;
  render();
}
function lessonView() {
  const r = lessonRun;
  if (!r) { tab = 'home'; return VIEWS.home(); }
  const l = r.lesson;
  if (r.phase === 'intro') {
    const c = l.cards[r.i];
    return `
      <div class="topline"><button class="link" onclick="App.exitLesson()">✕ Close</button><span>${esc(l.unit.title)} · New ${r.i + 1}/${l.cards.length}</span></div>
      <div class="dots">${l.cards.map((_, k) => `<i class="${k <= r.i ? 'on' : ''}"></i>`).join('')}</div>
      <section class="card flash intro" onclick="App.say('${jsq(c.reading)}')">
        <span class="badge">NEW</span>
        ${jpBlock(c, true)}
        <div class="romaji">${esc(c.romaji)} ${hasSpeech() ? '🔊' : ''}</div>
        ${!c.isKana ? `<div class="meaning">${esc(c.meaning)}</div>` : ''}
        ${c.mnemonic ? `<p class="tip">💡 ${esc(c.mnemonic)}</p>` : ''}
        ${sentenceBlock(c)}
      </section>
      <div class="pair">
        <button class="secondary" ${r.i === 0 ? 'disabled' : ''} onclick="App.lessonStep(-1)">← Back</button>
        <button class="primary" onclick="App.lessonStep(1)">${r.i === l.cards.length - 1 ? 'Practise →' : 'Next →'}</button>
      </div>`;
  }
  if (r.phase === 'practice') {
    const q = r.queue[0];
    const pct = Math.round(100 * r.done / (r.done + r.queue.length));
    return `
      <div class="bar"><i style="width:${pct}%"></i></div>
      <div class="topline"><button class="link" onclick="App.exitLesson()">✕ Close</button><span>${esc(l.title)}</span></div>
      ${questionHTML(q, r, 'App.lq')}`;
  }
  const nl = nextLesson();
  const acc = Math.round(100 * r.total / (r.total + r.mistakes));
  return `
    <div class="celebrate"><div class="big-emoji">🎉</div><h2>Lesson complete!</h2>
    <p>${r.added ? `${r.added} new item${r.added > 1 ? 's' : ''} added to your reviews. They'll come back in a few hours.` : 'Nice refresher!'}</p>
    <section class="stats two"><div class="stat"><b>${acc}%</b><span>accuracy</span></div><div class="stat"><b>${todayCount()}/${settings.dailyGoal}</b><span>daily goal</span></div></section></div>
    ${nl ? `<button class="primary wide" onclick="App.openLesson(${nl.index})">Next lesson · ${esc(nl.title)}</button>` : ''}
    <button class="secondary wide" onclick="App.exitLesson()">Back to path</button>`;
}
function lessonAnswer(chosen, ok, raw) {
  const r = lessonRun; const q = r.queue[0];
  if (r.answered) return;
  r.answered = true; r.correct = ok; r.chosen = chosen; r.raw = raw;
  if (!ok) r.mistakes++;
  speak(q.card.reading);
  render();
  if (ok) setTimeout(() => { if (lessonRun === r && r.answered && r.queue[0] === q) lessonNext(); }, 1000);
}
function lessonNext() {
  const r = lessonRun; const q = r.queue.shift();
  if (r.correct) r.done++;
  else r.queue.splice(Math.min(3, r.queue.length), 0, q); /* try again shortly */
  r.answered = false; r.chosen = null; r.raw = '';
  if (!r.queue.length) return finishLesson();
  render();
  autoListen();
}

/* ---------- review session ---------- */
function startReview() {
  const due = dueCards();
  if (!due.length) { toast('Nothing due right now 🎉'); setTab('review'); return; }
  const queue = shuffle(due).slice(0, 100).map(c => ({ card: c, reverse: !c.isKana && progress[c.id].box >= 2 && Math.random() < 0.5 }));
  session = { queue, done: 0, flipped: false, right: 0 };
  setTab('review');
}
function reviewSession() {
  const s = session;
  if (!s.queue.length) {
    return `<div class="celebrate"><div class="big-emoji">🌸</div><h2>Reviews done!</h2><p class="big-num">${s.right}/${s.done}</p><p class="hint">remembered first time</p></div>
      <button class="primary wide" onclick="App.endReview()">Done</button>`;
  }
  const { card: c, reverse } = s.queue[0];
  const pct = Math.round(100 * s.done / (s.done + s.queue.length));
  const ro = showRomaji() || c.isKana;
  const front = reverse
    ? `<small>How do you say…</small><div class="meaning big">${esc(c.meaning)}</div>`
    : jpBlock(c, true);
  const back = reverse
    ? `${jpBlock(c, true)}${ro ? `<div class="romaji">${esc(c.romaji)}</div>` : ''}`
    : `${!c.isKana && c.reading !== c.jp && !settings.furigana ? `<div class="reading">${esc(c.reading)}</div>` : ''}
       ${ro ? `<div class="romaji">${esc(c.romaji)}</div>` : ''}
       ${!c.isKana ? `<div class="meaning">${esc(c.meaning)}</div>` : ''}`;
  return `
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="topline"><button class="link" onclick="App.endReview()">✕ End</button><span>${s.queue.length} left</span></div>
    <section class="card flash ${s.flipped ? 'flipped' : ''}" onclick="App.flip()">
      ${front}
      ${s.flipped ? `<div class="answer">${back}${c.mnemonic ? `<p class="tip">💡 ${esc(c.mnemonic)}</p>` : ''}${sentenceBlock(c)}</div>` : '<p class="hint">Say the answer in your head, then tap</p>'}
    </section>
    ${s.flipped ? `<div class="grades">
        <button class="again" onclick="App.grade(0)">Forgot<small>1 min</small></button>
        <button class="good" onclick="App.grade(1)">Got it<small>${fmtInterval(c, 1)}</small></button>
        <button class="easy" onclick="App.grade(2)">Easy<small>${fmtInterval(c, 2)}</small></button>
      </div>` : '<button class="primary wide" onclick="App.flip()">Show answer</button>'}
  `;
}
function fmtInterval(c, g) {
  const box = Math.min(MAX_BOX, (progress[c.id] ? progress[c.id].box : 0) + g);
  const ms = INTERVALS[box];
  return ms < DAY ? `${Math.round(ms / MIN)} min` : `${Math.round(ms / DAY)} d`;
}
function flip() {
  if (!session || session.flipped || !session.queue.length) return;
  session.flipped = true;
  speak(session.queue[0].card.reading);
  render();
}
function gradeCurrent(g) {
  const s = session; if (!s || !s.flipped) return;
  const item = s.queue.shift();
  if (!item.missed && g > 0) s.right++;
  grade(item.card, g);
  if (g === 0) { item.missed = true; s.queue.splice(Math.min(3, s.queue.length), 0, item); } else s.done++;
  s.flipped = false;
  render();
}

/* ---------- free quiz ---------- */
function startQuiz() {
  const pool = DECKS[quizCfg.deck].cards;
  const picks = shuffle(pool).slice(0, Math.min(10, pool.length));
  const kind = quizCfg.mode === 'listen' ? 'listen' : quizCfg.mode === 'type' ? 'type' : (quizCfg.dir === 'jp' ? 'recog' : 'recall');
  const qs = picks.map(c => {
    const q = buildQuestion(c, kind, pool);
    if (kind === 'type' && !c.isKana && quizCfg.dir === 'jp') q.showJp = true;
    return q;
  });
  quiz = { qs, i: 0, score: 0, answered: false, wrong: [] };
  render();
  autoListen();
}
function quizView() {
  const q = quiz.qs[quiz.i];
  if (!q) {
    markStudied(0);
    return `<div class="celebrate"><h2>Quiz complete</h2><p class="big-num">${quiz.score}/${quiz.qs.length}</p></div>
      ${quiz.wrong.length ? `<h3>Review these</h3><ul class="words">${quiz.wrong.map(c => `<li onclick="App.say('${jsq(c.reading)}')"><div class="w-jp">${esc(c.jp)}</div><div class="w-en"><b>${esc(enSide(c))}</b><small>${esc(c.romaji)}</small></div></li>`).join('')}</ul>` : '<p class="hint center">Perfect score! 🎉</p>'}
      <button class="primary wide" onclick="App.startQuiz()">Play again</button>
      <button class="secondary wide" onclick="App.quitQuiz()">Change quiz</button>`;
  }
  return `
    <div class="bar"><i style="width:${Math.round(100 * quiz.i / quiz.qs.length)}%"></i></div>
    <div class="topline"><button class="link" onclick="App.quitQuiz()">✕ Quit</button><span>${quiz.i + 1}/${quiz.qs.length} · score ${quiz.score}</span></div>
    ${questionHTML(q, quiz, 'App.qq')}`;
}
function quizAnswer(chosen, ok, raw) {
  const q = quiz.qs[quiz.i];
  if (quiz.answered) return;
  quiz.answered = true; quiz.correct = ok; quiz.chosen = chosen; quiz.raw = raw;
  if (ok) quiz.score++; else quiz.wrong.push(q.card);
  speak(q.card.reading);
  render();
  if (ok) setTimeout(() => { if (quiz && quiz.answered && quiz.qs[quiz.i] === q) quizNext(); }, 1000);
}
function quizNext() { quiz.i++; quiz.answered = false; quiz.chosen = null; quiz.raw = ''; render(); autoListen(); }

/* ---------- misc ---------- */
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}
const answerHandlers = (getQ, onAnswer, onNext) => ({
  answer(idx) { const q = getQ(); if (!q) return; const o = q.options[idx]; onAnswer(o, o === q.answer); },
  typed(e) {
    e.preventDefault();
    const raw = $('#typed').value; if (!raw.trim()) return;
    const q = getQ(); onAnswer(raw, isTypedCorrect(raw, q.answer), raw);
  },
  next: onNext,
});

window.App = {
  tab: setTab,
  say(text, el) { speak(text); if (el) { el.classList.add('ping'); setTimeout(() => el.classList.remove('ping'), 400); } },
  kanaTap(id, el) {
    const c = CARD_BY_ID[id]; App.say(c.reading, el);
    const tip = $('#kana-tip'); tip.hidden = false;
    tip.innerHTML = `<b>${esc(c.jp)}</b> ${esc(c.romaji)}: 💡 ${esc(c.mnemonic)}`;
  },
  chart(k) { chartKata = k; render(); },
  openLesson,
  lessonStep(d) {
    const r = lessonRun; const n = r.lesson.cards.length;
    if (d > 0 && r.i === n - 1) return startPractice();
    r.i = Math.max(0, Math.min(n - 1, r.i + d));
    render(); speak(r.lesson.cards[r.i].reading);
  },
  exitLesson() { lessonRun = null; setTab('home'); },
  lq: answerHandlers(() => lessonRun && lessonRun.queue[0], lessonAnswer, lessonNext),
  qq: answerHandlers(() => quiz && quiz.qs[quiz.i], quizAnswer, quizNext),
  startReview, flip, grade: gradeCurrent,
  endReview() { session = null; render(); },
  qcfg(k, v) { quizCfg[k] = v; render(); },
  startQuiz,
  quitQuiz() { quiz = null; render(); },
  search(v) {
    wordFilter = v;
    const tmp = document.createElement('div'); tmp.innerHTML = VIEWS.words();
    $('#wordlist').replaceWith($('#wordlist', tmp));
  },
  set(k, v) {
    settings[k] = v; saveSettings();
    if (k === 'theme') { params.delete('theme'); applyTheme(); }
    if (k !== 'rate') render();
  },
  reset() {
    if (!confirm('Reset all progress? This cannot be undone.')) return;
    progress = {}; store.set('progress', progress);
    lessonsDone = {}; store.set('lessons', lessonsDone);
    Object.assign(stats, { reviews: 0, correct: 0, lastDay: null, streak: 0, freezes: 0, today: { day: null, count: 0, fresh: 0 } }); saveStats();
    toast('Progress reset'); render();
  },
  async install() { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; render(); },
};

/* keyboard shortcuts on desktop */
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const handlers = tab === 'lesson' && lessonRun && lessonRun.phase === 'practice' ? { st: lessonRun, h: App.lq }
    : tab === 'quiz' && quiz && quiz.qs[quiz.i] ? { st: quiz, h: App.qq } : null;
  if (tab === 'review' && session && session.queue.length) {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); session.flipped ? gradeCurrent(1) : flip(); }
    else if (session.flipped && ['1', '2', '3'].includes(e.key)) gradeCurrent(+e.key - 1);
  } else if (tab === 'lesson' && lessonRun && lessonRun.phase === 'intro') {
    if (e.key === 'ArrowRight' || e.key === 'Enter') App.lessonStep(1);
    else if (e.key === 'ArrowLeft') App.lessonStep(-1);
  } else if (handlers) {
    if (!handlers.st.answered && /^[1-4]$/.test(e.key)) handlers.h.answer(+e.key - 1);
    else if (handlers.st.answered && e.key === 'Enter') handlers.h.next();
  }
});

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; if (tab === 'home') render(); });
document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.tab === tab && tab !== 'home') { session = null; quiz = null; }
  setTab(b.dataset.tab);
}));

/* demo mode (style previews): sample progress kept in memory only */
if (DEMO) {
  LESSONS.slice(0, 6).forEach((l, i) => { lessonsDone[l.id] = true; l.cards.forEach((c, k) => { progress[c.id] = { box: 1 + ((i + k) % 6), due: k % 3 ? Date.now() + DAY : 0 }; }); });
  Object.assign(stats, { streak: 12, lastDay: dayKey(), freezes: 1, today: { day: dayKey(), count: 14, fresh: 5 } });
}

applyTheme();
setTab('home');

if ('serviceWorker' in navigator && location.protocol !== 'file:' && !DEMO) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support unavailable */ });
  /* when an update is installed, reload once so you see the new version straight away */
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !window.__reloaded) { window.__reloaded = true; location.reload(); } });
}

/* exposed for tests */
window.__test = { isTypedCorrect, norm, toKata, DECKS, LESSONS, UNITS, INTERVALS, grade, dueCards, daysBetween, markStudied, stats, progress: () => progress };
