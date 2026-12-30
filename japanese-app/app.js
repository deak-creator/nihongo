'use strict';
/* global KANA_ROWS, DAKU_ROWS, VOCAB, MNEMONICS, NOTES */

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
  { id: 'washi', name: 'Washi & Ink', desc: 'Traditional paper and brush-ink look, like a printed textbook.', color: '#c8402a' },
  { id: 'sakura', name: 'Sakura', desc: 'Clean and calm, cherry red. Follows your phone\'s light/dark mode.', color: '#d7263d' },
  { id: 'neon', name: 'Neon Tokyo', desc: 'Dark night-city vibe with glowing pink and cyan.', color: '#ff3d8b' },
  { id: 'zen', name: 'Zen', desc: 'Minimal black and white, nothing to distract you, like Anki.', color: '#111111' },
];

/* ---------- state ---------- */
let progress = store.get('progress', {});
let lessonsDone = store.get('lessons', {});
const settings = Object.assign({ theme: 'washi', speech: true, rate: 0.85, furigana: true, romaji: 'auto' }, store.get('settings', {}));
const STATS0 = { reviews: 0, correct: 0, lastDay: null, daysStudied: 0, today: { day: null, count: 0, fresh: 0 } };
const stats = Object.assign({}, STATS0, store.get('stats', {}));
if (stats.daysStudied == null || (!stats.daysStudied && stats.streak)) stats.daysStudied = stats.streak || 0; /* older versions counted a streak */
const saveSettings = () => store.set('settings', settings);
const saveStats = () => store.set('stats', stats);

function applyTheme() {
  const id = params.get('theme') || settings.theme;
  const t = THEMES.find(x => x.id === id) || THEMES[0];
  document.documentElement.dataset.theme = t.id;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = t.id === 'neon' ? '#0d0b1e' : t.id === 'zen' ? '#ffffff' : t.id === 'washi' ? '#f3ead8' : t.color;
}

/* A simple study record: the number of days you have studied (no streaks to lose). */
function markStudied(n = 1, fresh = 0) {
  const today = dayKey();
  if (stats.lastDay !== today) { stats.daysStudied++; stats.lastDay = today; }
  if (stats.today.day !== today) stats.today = { day: today, count: 0, fresh: 0 };
  stats.today.count += n;
  stats.today.fresh += fresh;
  saveStats();
}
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
LESSONS.forEach((l, i) => { l.index = i; l.num = i + 1; });
UNITS.forEach((u, i) => { u.num = i + 1; u.notes = NOTES[u.id] || null; });
const KANA_LESSON = l => l.cards[0].isKana;

/* Lessons whose items were all learned before (e.g. older app version) count as done. */
LESSONS.forEach(l => { if (!lessonsDone[l.id] && l.cards.every(c => progress[c.id])) lessonsDone[l.id] = true; });
store.set('lessons', lessonsDone);
const nextLesson = () => LESSONS.find(l => !lessonsDone[l.id]);
const PASS_MARK = 0.8;
const lessonScore = l => typeof lessonsDone[l.id] === 'object' ? lessonsDone[l.id] : null;
const KANJI_NUM = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const kanjiNum = n => n <= 10 ? KANJI_NUM[n] : n < 20 ? '十' + KANJI_NUM[n - 10] : KANJI_NUM[Math.floor(n / 10)] + '十' + KANJI_NUM[n % 10];
/* Words written only with kana you have met by this lesson: reading practice for kana lessons. */
function readableWords(l) {
  const known = new Set(['ー']);
  LESSONS.slice(0, l.index + 1).filter(KANA_LESSON).forEach(x => x.cards.forEach(c => known.add(c.jp)));
  const fresh = new Set(l.cards.map(c => c.jp));
  return ALL_VOCAB.filter(w => w.reading.length <= 7 && [...w.reading].every(ch => known.has(ch)) && [...w.reading].some(ch => fresh.has(ch))).slice(0, 8);
}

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
  return `<div class="jp ${big ? 'big' : ''}" style="--n:${[...c.jp].length}">${showReading ? `<div class="furi">${esc(c.reading)}</div>` : ''}${esc(c.jp)}</div>`;
}
function sentenceBlock(c) {
  if (!c.sentence) return '';
  return `<div class="sentence" onclick="event.stopPropagation();App.say('${jsq(c.sentence)}')"><div class="s-jp">${esc(c.sentence)} ${hasSpeech() ? '🔊' : ''}</div><div class="s-en">${esc(c.sentenceEn)}</div></div>`;
}
const VIEWS = {
  home() {
    const due = dueCards().length;
    const next = nextLesson();
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const wotd = ALL_VOCAB[Math.abs([...dayKey()].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7)) % ALL_VOCAB.length];
    const doneN = LESSONS.filter(l => lessonsDone[l.id]).length;
    const learned = Object.keys(progress).length;
    const contents = UNITS.map(u => {
      const rows = u.lessons.map(l => {
        const sc = lessonScore(l);
        const isNext = next && next.id === l.id;
        const mark = lessonsDone[l.id] ? `<span class="mark ok">${sc ? Math.round(100 * sc.score / sc.total) + '%' : '済'}</span>` : isNext ? '<span class="mark next">次</span>' : '<span class="mark"></span>';
        return `<li><button class="toc-row ${isNext ? 'is-next' : ''} ${lessonsDone[l.id] ? 'is-done' : ''}" onclick="App.openLesson(${l.index})"><span class="toc-num">第${kanjiNum(l.num)}課</span><span class="toc-title">${esc(l.title)}</span>${mark}</button></li>`;
      }).join('');
      return `<section class="toc-unit"><h3 class="toc-head"><span>第${kanjiNum(u.num)}章</span> ${esc(u.title)}${u.notes ? `<small>${esc(u.notes.heading)}</small>` : ''}</h3><ol class="toc">${rows}</ol></section>`;
    }).join('');
    return `
      <header class="masthead"><div><h1>日本語</h1><p>A course in Japanese</p></div>
        <button class="icon-btn gear" onclick="App.tab('settings')" aria-label="Settings">⚙</button></header>
      <section class="card plan">
        <h3>今日の勉強 · Today's study</h3>
        <ol class="plan-list">
          <li class="${due ? '' : 'struck'}"><b>復習 Review</b> ${due ? `${due} card${due > 1 ? 's' : ''} due` : 'nothing due'}</li>
          <li><b>新しい課 New lesson</b> ${next ? `第${kanjiNum(next.num)}課 · ${esc(next.title)}` : 'course complete'}</li>
        </ol>
        <p class="hint">Review first, then study one new lesson: read the notes and vocabulary, then complete the exercises.</p>
        ${due ? `<button class="primary wide" onclick="App.startReview()">Begin review (${due})</button>` : ''}
        ${next ? `<button class="${due ? 'secondary' : 'primary'} wide" onclick="App.openLesson(${next.index})">Open 第${kanjiNum(next.num)}課</button>` : ''}
        ${todayFresh() >= 15 ? '<p class="hint">You have studied a lot of new material today. Tomorrow, review before starting another lesson.</p>' : ''}
      </section>
      <p class="record">Days studied <b>${stats.daysStudied}</b> · Lessons <b>${doneN}/${LESSONS.length}</b> · Items learned <b>${learned}</b></p>
      <h2 class="section-title">目次 <small>Contents</small></h2>
      ${contents}
      <section class="card wotd" onclick="App.say('${jsq(wotd.reading)}')">
        <small>今日の言葉 · Word of the day</small>
        ${jpBlock(wotd, true)}
        <div class="romaji">${esc(wotd.romaji)}</div>
        <div class="meaning">${esc(wotd.meaning)}</div>
        ${sentenceBlock(wotd)}
      </section>
      ${!standalone && deferredInstall ? '<button class="secondary wide" onclick="App.install()">Install app</button>' : ''}
      ${!standalone && isIOS ? '<p class="hint center">To install: tap <b>Share</b> then <b>Add to Home Screen</b>.</p>' : ''}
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
      <h2>五十音 <small>Kana chart</small></h2>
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
      <h2>復習 <small>Review</small></h2>
      <p class="hint">Reviews bring back what you've learned just before you'd forget it. Try to recall the answer <b>before</b> you reveal it.</p>
      <section class="stages">${stageBars}</section>
      ${due ? `<button class="primary wide" onclick="App.startReview()">Start · ${due} due</button>`
        : `<div class="card empty-state"><b>No cards due.</b><p class="hint">${when ? `Next review in ${when}.` : 'Finish a lesson to add cards here.'}</p></div>
           ${nextLesson() ? `<button class="secondary wide" onclick="App.openLesson(${nextLesson().index})">Study the next lesson</button>` : ''}`}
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
      <h2>試験 <small>Test</small></h2>
      <p class="hint">Test yourself on any section. Writing the answer makes you recall it, which is more effective than choosing from a list.</p>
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
      <h2>辞書 <small>Dictionary</small></h2>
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
      <label class="row">Show romaji <select onchange="App.set('romaji', this.value)">
        <option value="auto" ${settings.romaji === 'auto' ? 'selected' : ''}>Until I know hiragana</option>
        <option value="always" ${settings.romaji === 'always' ? 'selected' : ''}>Always</option>
        <option value="never" ${settings.romaji === 'never' ? 'selected' : ''}>Never</option></select></label>
      <label class="row">Show kana above kanji <input type="checkbox" ${settings.furigana ? 'checked' : ''} onchange="App.set('furigana', this.checked)"></label>
      <h3>Audio</h3>
      <label class="row">Speak Japanese audio <input type="checkbox" ${settings.speech ? 'checked' : ''} onchange="App.set('speech', this.checked)"></label>
      <label class="row">Speech speed <input type="range" min="0.5" max="1.2" step="0.05" value="${settings.rate}" onchange="App.set('rate', +this.value); App.say('はじめまして')"></label>
      ${!jaVoice && 'speechSynthesis' in window ? '<p class="hint">⚠️ No Japanese voice found on this device. Add one in your phone\'s text-to-speech settings to hear audio.</p>' : ''}
      <p class="hint">Total reviews: ${stats.reviews} · Accuracy: ${stats.reviews ? Math.round(100 * stats.correct / stats.reviews) : 0}% · Days studied: ${stats.daysStudied}</p>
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
const PARTICLE_ALTS = [[/\bwa\b/g, 'ha'], [/\bo\b/g, 'wo'], [/\be\b/g, 'he']];
function isTypedCorrect(input, expected) {
  const n = norm(input);
  const options = [expected, ...(ALTS[expected] || [])];
  /* in phrases, accept the particle spelt as written (は ha, を wo) as well as said (wa, o) */
  if (/\s/.test(expected)) PARTICLE_ALTS.forEach(([re, alt]) => { if (re.test(expected)) options.push(expected.replace(re, alt)); re.lastIndex = 0; });
  return options.some(e => norm(e) === n);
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
    const stack = q.options.some(o => [...o].length > (q.kind === 'recall' ? 5 : 14));
    body = `<div class="options ${stack ? 'stack' : ''}">${q.options.map((o, idx) => {
      let cls = '';
      if (answered) { if (o === q.answer) cls = 'right'; else if (o === st.chosen) cls = 'wrong'; }
      const jpOpt = q.kind === 'recall';
      return `<button class="opt ${cls} ${jpOpt ? 'jp-opt' : ''}" ${answered ? 'disabled' : ''} onclick="${onAnswer}.answer(${idx})"><kbd>${idx + 1}</kbd>${esc(o)}</button>`;
    }).join('')}</div>`;
  }
  const c = q.card;
  const fb = answered ? `<p class="feedback ${correct ? 'ok' : 'bad'}">${correct ? '○ 正解 Correct · ' : '× Incorrect. The answer is '}<b>${esc(c.jp)}</b> ${c.isKana ? '= ' + esc(c.romaji) : `(${esc(c.romaji)}) = ${esc(c.meaning)}`}</p>
    ${!correct && c.mnemonic ? `<p class="tip">💡 ${esc(c.mnemonic)}</p>` : ''}
    <button class="primary wide" onclick="${onAnswer}.next()">Continue →</button>` : '';
  return `<section class="card prompt" ${q.kind !== 'listen' ? `onclick="App.say('${jsq(c.reading)}')"` : ''}>${promptHTML}</section>${body}${fb}`;
}

/* ---------- lessons, textbook style: study page → numbered exercises → marked result ---------- */
function openLesson(i) {
  const l = LESSONS[i];
  if (!l) return;
  lessonRun = { lesson: l, phase: 'study' };
  setTab('lesson');
}
function notesHTML(u, open) {
  if (!u.notes) return '';
  const pts = u.notes.points.map(pt => `<h4>${esc(pt.h)}</h4><p>${esc(pt.p)}</p>${(pt.ex || []).map(e => {
    const [jp, ro, en] = e.split('|');
    return `<div class="example" onclick="App.say('${jsq(jp)}')"><div class="s-jp">${esc(jp)}${hasSpeech() ? ' 🔊' : ''}</div><div class="s-ro">${esc(ro)}</div><div class="s-en">${esc(en)}</div></div>`;
  }).join('')}`).join('');
  return `<details class="notes" ${open ? 'open' : ''}><summary>解説 Notes · ${esc(u.notes.heading)}</summary>${pts}</details>`;
}
function studyPage(l) {
  const u = l.unit;
  const firstOfUnit = u.lessons[0] === l;
  const ro = showRomaji();
  const rows = l.cards.map(c => `
    <tr onclick="App.say('${jsq(c.reading)}')">
      <td class="v-jp">${c.isKana ? `<span class="kana-big">${esc(c.jp)}</span>` : `${esc(c.jp)}${c.reading !== c.jp ? `<small>${esc(c.reading)}</small>` : ''}`}</td>
      <td class="v-ro">${esc(c.romaji)}</td>
      <td class="v-en">${c.isKana ? `<small>${esc(c.mnemonic)}</small>` : esc(c.meaning)}</td>
    </tr>`).join('');
  let practice = '';
  if (KANA_LESSON(l)) {
    const words = readableWords(l);
    if (words.length) practice = `<h3>読む練習 · Reading practice</h3><p class="hint">You can now read these words. Read each one aloud, then tap to check.</p>
      <ul class="readlist">${words.map(w => `<li><details onclick="App.say('${jsq(w.reading)}')"><summary>${esc(w.reading)}</summary>${esc(w.romaji)} · ${esc(w.meaning)}</details></li>`).join('')}</ul>`;
  } else {
    practice = `<h3>例文 · Example sentences</h3><ol class="examples">${l.cards.filter(c => c.sentence).map(c => `
      <li class="example" onclick="App.say('${jsq(c.sentence)}')"><div class="s-jp">${esc(c.sentence)}${hasSpeech() ? ' 🔊' : ''}</div><div class="s-en">${esc(c.sentenceEn)}</div></li>`).join('')}</ol>`;
  }
  const prev = LESSONS[l.index - 1];
  return `
    <div class="topline"><button class="link" onclick="App.exitLesson()">← Contents</button><span>第${kanjiNum(u.num)}章 ${esc(u.title)}</span></div>
    <header class="lesson-head"><span class="seal">第${kanjiNum(l.num)}課</span><h2>${esc(l.title)}</h2></header>
    ${prev && !lessonsDone[prev.id] ? `<p class="hint">The previous lesson (第${kanjiNum(prev.num)}課) is not finished yet. Lessons build on each other, so you may want to do it first.</p>` : ''}
    ${notesHTML(u, firstOfUnit)}
    <h3>${KANA_LESSON(l) ? '新しい字 · New characters' : '単語 · Vocabulary'}</h3>
    <p class="hint">Tap a row to hear it. Say each item aloud${KANA_LESSON(l) ? ' and write it out a few times by hand' : ''}.</p>
    <table class="vocab"><thead><tr><th>${KANA_LESSON(l) ? 'Kana' : 'Japanese'}</th><th>${KANA_LESSON(l) || ro ? 'Romaji' : 'Romaji'}</th><th>${KANA_LESSON(l) ? 'Memory aid' : 'Meaning'}</th></tr></thead><tbody>${rows}</tbody></table>
    ${practice}
    <button class="primary wide" onclick="App.startExercises()">練習問題 · Begin the exercises</button>
    <p class="hint center">${l.cards.length * 3} questions in three parts. Score ${Math.round(PASS_MARK * 100)}% or more to complete the lesson.</p>`;
}
const EX_PARTS = {
  recog: { t: '練習 A · Reading', d: 'Choose the correct meaning.' },
  recall: { t: '練習 B · Recall', d: 'Choose the correct Japanese.' },
  listen: { t: '練習 B · Listening', d: 'Listen and choose what you heard.' },
  type: { t: '練習 C · Writing', d: 'Write the reading in romaji.' },
};
function startExercises() {
  const l = lessonRun.lesson;
  const pool = [...l.cards, ...DECKS[l.cards[0].deck].cards];
  const second = hasSpeech() && jaVoice ? 'listen' : 'recall';
  const qs = [
    ...shuffle(l.cards).map(c => buildQuestion(c, 'recog', pool)),
    ...shuffle(l.cards).map(c => buildQuestion(c, second, pool)),
    ...shuffle(l.cards).map(c => buildQuestion(c, 'type', pool)),
  ];
  Object.assign(lessonRun, { phase: 'exercise', qs, i: 0, score: 0, wrong: [], answered: false });
  render(); window.scrollTo(0, 0);
  autoListen();
}
function autoListen() {
  const q = lessonRun && lessonRun.phase === 'exercise' ? lessonRun.qs[lessonRun.i] : quiz && quiz.qs[quiz.i];
  if (q && q.kind === 'listen') setTimeout(() => speak(q.prompt), 250);
}
function finishExercises() {
  const r = lessonRun, l = r.lesson;
  r.passed = r.score / r.qs.length >= PASS_MARK;
  r.added = 0;
  if (r.passed) {
    l.cards.forEach(c => { if (!progress[c.id]) { progress[c.id] = { box: 1, due: Date.now() + FIRST_REVIEW }; r.added++; } });
    store.set('progress', progress);
    const best = lessonScore(l);
    if (!best || r.score / r.qs.length > best.score / best.total) lessonsDone[l.id] = { score: r.score, total: r.qs.length };
    store.set('lessons', lessonsDone);
  }
  markStudied(l.cards.length, r.added);
  r.phase = 'result';
  render(); window.scrollTo(0, 0);
}
function lessonView() {
  const r = lessonRun;
  if (!r) { tab = 'home'; return VIEWS.home(); }
  const l = r.lesson;
  if (r.phase === 'study') return studyPage(l);
  if (r.phase === 'exercise') {
    const q = r.qs[r.i];
    const part = EX_PARTS[q.kind];
    const desc = KANA_LESSON(l) ? part.d.replace('meaning', 'reading').replace('the reading in romaji', 'the sound in romaji') : part.d;
    const n = l.cards.length;
    return `
      <div class="topline"><button class="link" onclick="App.backToStudy()">← Lesson page</button><span>第${kanjiNum(l.num)}課 · ${r.i + 1}/${r.qs.length}</span></div>
      <div class="bar"><i style="width:${Math.round(100 * r.i / r.qs.length)}%"></i></div>
      <h3 class="ex-title">${part.t}</h3><p class="hint">${desc} (${r.i % n + 1} of ${n})</p>
      ${questionHTML(q, r, 'App.lq')}`;
  }
  const nl = nextLesson();
  const pct = Math.round(100 * r.score / r.qs.length);
  const wrongUnique = [...new Set(r.wrong)];
  return `
    <div class="result-sheet card">
      <span class="seal big ${r.passed ? '' : 'fail'}">${r.passed ? '合格' : '再試験'}</span>
      <h2>第${kanjiNum(l.num)}課 · ${esc(l.title)}</h2>
      <p class="big-num">${r.score} / ${r.qs.length} <small>(${pct}%)</small></p>
      <p>${r.passed ? `Passed. ${r.added ? `${r.added} item${r.added > 1 ? 's have' : ' has'} been added to your review cards; the first review is due in a few hours.` : 'These items are already in your review cards.'}`
        : `The pass mark is ${Math.round(PASS_MARK * 100)}%. Study the lesson page again, especially the items below, then retake the exercises.`}</p>
    </div>
    ${wrongUnique.length ? `<h3>訂正 · Corrections</h3><table class="vocab"><tbody>${wrongUnique.map(c => `<tr onclick="App.say('${jsq(c.reading)}')"><td class="v-jp">${esc(c.jp)}${!c.isKana && c.reading !== c.jp ? `<small>${esc(c.reading)}</small>` : ''}</td><td class="v-ro">${esc(c.romaji)}</td><td class="v-en">${c.isKana ? `<small>${esc(c.mnemonic)}</small>` : esc(c.meaning)}</td></tr>`).join('')}</tbody></table>` : ''}
    ${r.passed && nl ? `<button class="primary wide" onclick="App.openLesson(${nl.index})">Next: 第${kanjiNum(nl.num)}課 · ${esc(nl.title)}</button>` : ''}
    ${!r.passed ? '<button class="primary wide" onclick="App.backToStudy()">Study the lesson again</button><button class="secondary wide" onclick="App.startExercises()">Retake the exercises</button>' : ''}
    <button class="secondary wide" onclick="App.exitLesson()">Back to contents</button>`;
}
function lessonAnswer(chosen, ok, raw) {
  const r = lessonRun; const q = r.qs[r.i];
  if (r.answered) return;
  r.answered = true; r.correct = ok; r.chosen = chosen; r.raw = raw;
  if (ok) r.score++; else r.wrong.push(q.card);
  speak(q.card.reading);
  render();
}
function lessonNext() {
  const r = lessonRun;
  r.i++; r.answered = false; r.chosen = null; r.raw = '';
  if (r.i >= r.qs.length) return finishExercises();
  render();
  autoListen();
}

/* ---------- review session ---------- */
function startReview() {
  const due = dueCards();
  if (!due.length) { toast('Nothing due right now'); setTab('review'); return; }
  const queue = shuffle(due).slice(0, 100).map(c => ({ card: c, reverse: !c.isKana && progress[c.id].box >= 2 && Math.random() < 0.5 }));
  session = { queue, done: 0, flipped: false, right: 0 };
  setTab('review');
}
function reviewSession() {
  const s = session;
  if (!s.queue.length) {
    return `<div class="celebrate"><h2>Review complete</h2><p class="big-num">${s.right}/${s.done}</p><p class="hint">remembered first time</p></div>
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
    return `<div class="celebrate"><h2>Test complete</h2><p class="big-num">${quiz.score}/${quiz.qs.length}</p></div>
      ${quiz.wrong.length ? `<h3>訂正 · Corrections</h3><ul class="words">${quiz.wrong.map(c => `<li onclick="App.say('${jsq(c.reading)}')"><div class="w-jp">${esc(c.jp)}</div><div class="w-en"><b>${esc(enSide(c))}</b><small>${esc(c.romaji)}</small></div></li>`).join('')}</ul>` : '<p class="hint center">Full marks.</p>'}
      <button class="primary wide" onclick="App.startQuiz()">Take another test</button>
      <button class="secondary wide" onclick="App.quitQuiz()">Choose a different test</button>`;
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
  startExercises,
  backToStudy() { lessonRun.phase = 'study'; render(); window.scrollTo(0, 0); },
  exitLesson() { lessonRun = null; setTab('home'); },
  lq: answerHandlers(() => lessonRun && lessonRun.qs && lessonRun.qs[lessonRun.i], lessonAnswer, lessonNext),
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
    Object.keys(stats).forEach(k => delete stats[k]); Object.assign(stats, JSON.parse(JSON.stringify(STATS0))); saveStats();
    toast('Progress reset'); render();
  },
  async install() { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; render(); },
};

/* keyboard shortcuts on desktop */
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const handlers = tab === 'lesson' && lessonRun && lessonRun.phase === 'exercise' ? { st: lessonRun, h: App.lq }
    : tab === 'quiz' && quiz && quiz.qs[quiz.i] ? { st: quiz, h: App.qq } : null;
  if (tab === 'review' && session && session.queue.length) {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); session.flipped ? gradeCurrent(1) : flip(); }
    else if (session.flipped && ['1', '2', '3'].includes(e.key)) gradeCurrent(+e.key - 1);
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
  LESSONS.slice(0, 6).forEach((l, i) => { lessonsDone[l.id] = { score: 3 * l.cards.length - (i % 3), total: 3 * l.cards.length }; l.cards.forEach((c, k) => { progress[c.id] = { box: 1 + ((i + k) % 6), due: k % 3 ? Date.now() + DAY : 0 }; }); });
  Object.assign(stats, { daysStudied: 12, lastDay: dayKey(), today: { day: dayKey(), count: 14, fresh: 5 } });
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
window.__test = { readableWords, kanjiNum, startExercises, finishExercises, lessonRun: () => lessonRun, isTypedCorrect, norm, toKata, DECKS, LESSONS, UNITS, INTERVALS, grade, dueCards, daysBetween, markStudied, stats, progress: () => progress };
