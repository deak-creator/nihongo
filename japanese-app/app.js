'use strict';
/* global KANA_ROWS, DAKU_ROWS, VOCAB */

/* ---------- utilities ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const toKata = s => [...s].map(c => { const n = c.charCodeAt(0); return n >= 0x3041 && n <= 0x3096 ? String.fromCharCode(n + 0x60) : c; }).join('');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

const store = {
  get(k, d) { try { const v = localStorage.getItem('nihongo.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('nihongo.' + k, JSON.stringify(v)); } catch { /* storage full/blocked */ } },
};

/* ---------- state ---------- */
let progress = store.get('progress', {});
const settings = Object.assign({ decks: ['hira'], newPerSession: 10, speech: true, rate: 0.85, furigana: true }, store.get('settings', {}));
const stats = Object.assign({ reviews: 0, correct: 0, lastDay: null, streak: 0 }, store.get('stats', {}));
const saveSettings = () => store.set('settings', settings);

function markStudied() {
  const today = dayKey();
  if (stats.lastDay !== today) {
    const y = new Date(); y.setDate(y.getDate() - 1);
    stats.streak = stats.lastDay === dayKey(y) ? stats.streak + 1 : 1;
    stats.lastDay = today;
  }
  store.set('stats', stats);
}
function currentStreak() {
  const y = new Date(); y.setDate(y.getDate() - 1);
  return (stats.lastDay === dayKey() || stats.lastDay === dayKey(y)) ? stats.streak : 0;
}

/* ---------- decks ---------- */
const parseRows = rows => rows.map(r => r.split(' ').map(c => c === '_' ? null : { k: c.split(':')[0], ro: c.split(':')[1] }));
const KANA_GRID = parseRows(KANA_ROWS);
const DAKU_GRID = parseRows(DAKU_ROWS);
const DECKS = {};
function addDeck(id, name, group, cards) { DECKS[id] = { id, name, group, cards }; }
const kanaCards = (grid, prefix, conv) => grid.flat().filter(Boolean).map(x => {
  const jp = conv(x.k);
  return { id: prefix + jp, jp, reading: jp, romaji: x.ro, meaning: x.ro, isKana: true };
});
addDeck('hira', 'Hiragana', 'Kana', kanaCards(KANA_GRID, 'h:', s => s));
addDeck('hira2', 'Hiragana ゛゜', 'Kana', kanaCards(DAKU_GRID, 'h:', s => s));
addDeck('kata', 'Katakana', 'Kana', kanaCards(KANA_GRID, 'k:', toKata));
addDeck('kata2', 'Katakana ゛゜', 'Kana', kanaCards(DAKU_GRID, 'k:', toKata));
Object.entries(VOCAB).forEach(([cat, lines]) => {
  addDeck('v:' + cat, cat, 'Words', lines.map(l => {
    const [jp, reading, romaji, meaning] = l.split('|');
    return { id: 'v:' + jp + '|' + reading, jp, reading, romaji, meaning, isKana: false, cat };
  }));
});
const ALL_VOCAB = Object.values(DECKS).filter(d => d.group === 'Words').flatMap(d => d.cards);

/* ---------- speech ---------- */
let jaVoice = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  jaVoice = vs.find(v => /^ja/i.test(v.lang) && /google|kyoko|o-ren|natural/i.test(v.name)) || vs.find(v => /^ja/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speak(text) {
  if (!settings.speech || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ja-JP'; u.rate = settings.rate;
  if (jaVoice) u.voice = jaVoice;
  speechSynthesis.speak(u);
}

/* ---------- spaced repetition (Leitner boxes) ---------- */
const MIN = 60e3, DAY = 864e5;
const INTERVALS = [0, 10 * MIN, DAY, 3 * DAY, 7 * DAY, 16 * DAY, 35 * DAY, 90 * DAY];
const MAX_BOX = INTERVALS.length - 1;
const LEARNED_BOX = 3;

function grade(card, g) { // 0 = again, 1 = good, 2 = easy
  const p = progress[card.id] || { box: 0, due: 0 };
  p.box = g === 0 ? 1 : Math.min(MAX_BOX, p.box + g);
  p.due = Date.now() + (g === 0 ? MIN : INTERVALS[p.box]);
  progress[card.id] = p;
  store.set('progress', progress);
  stats.reviews++; if (g > 0) stats.correct++;
  markStudied();
}
const selectedCards = () => settings.decks.flatMap(d => DECKS[d] ? DECKS[d].cards : []);
function dueInfo(cards = selectedCards()) {
  const now = Date.now();
  const due = cards.filter(c => progress[c.id] && progress[c.id].due <= now);
  const fresh = cards.filter(c => !progress[c.id]);
  return { due, fresh };
}
const learnedCount = cards => cards.filter(c => progress[c.id] && progress[c.id].box >= LEARNED_BOX).length;

/* ---------- views ---------- */
let tab = 'home';
let session = null;
let quiz = null;
let quizCfg = { deck: 'hira', dir: 'jp', mode: 'choice' };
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
  const v = VIEWS[tab] || VIEWS.home;
  main().innerHTML = v();
  if (tab === 'quiz' && quiz && quizCfg.mode === 'type' && !quiz.answered) { const i = $('#typed'); if (i) i.focus(); }
}

function jpBlock(c, big) {
  const showReading = settings.furigana && !c.isKana && c.reading !== c.jp;
  return `<div class="jp ${big ? 'big' : ''} ${c.jp.length > 6 ? 'long' : ''}">${showReading ? `<div class="furi">${esc(c.reading)}</div>` : ''}${esc(c.jp)}</div>`;
}

const VIEWS = {
  home() {
    const all = Object.values(DECKS).flatMap(d => d.cards);
    const { due, fresh } = dueInfo();
    const wotd = ALL_VOCAB[Math.abs([...dayKey()].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7)) % ALL_VOCAB.length];
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    return `
      <header class="hero"><h1>こんにちは!</h1><p>Let's learn some Japanese today.</p>
        <button class="icon-btn gear" onclick="App.tab('settings')" aria-label="Settings">⚙️</button></header>
      <section class="stats">
        <div class="stat"><b>${currentStreak()}</b><span>🔥 day streak</span></div>
        <div class="stat"><b>${due.length}</b><span>cards due</span></div>
        <div class="stat"><b>${learnedCount(all)}</b><span>learned</span></div>
      </section>
      <section class="card wotd" onclick="App.say('${esc(wotd.reading)}')">
        <small>Word of the day 🔊</small>
        ${jpBlock(wotd, true)}
        <div class="romaji">${esc(wotd.romaji)}</div>
        <div class="meaning">${esc(wotd.meaning)}</div>
      </section>
      <button class="primary wide" onclick="App.startReview()">Start review · ${due.length} due, ${Math.min(fresh.length, settings.newPerSession)} new</button>
      <button class="secondary wide" onclick="App.tab('quiz')">Quick quiz</button>
      <button class="secondary wide" onclick="App.tab('kana')">Kana chart</button>
      ${!standalone && deferredInstall ? `<button class="secondary wide" onclick="App.install()">📲 Install app</button>` : ''}
      ${!standalone && isIOS ? `<p class="hint">📲 To install: tap <b>Share</b> then <b>Add to Home Screen</b>.</p>` : ''}
    `;
  },

  kana() {
    const conv = chartKata ? toKata : (s => s);
    const prefix = chartKata ? 'k:' : 'h:';
    const cell = x => {
      if (!x) return '<div class="cell empty"></div>';
      const k = conv(x.k); const p = progress[prefix + k];
      const lvl = !p ? '' : p.box >= 5 ? 'm3' : p.box >= LEARNED_BOX ? 'm2' : 'm1';
      return `<button class="cell ${lvl}" onclick="App.say('${k}', this)"><span>${k}</span><small>${x.ro}</small></button>`;
    };
    const grid = g => `<div class="grid">${g.map(r => r.map(cell).join('')).join('')}</div>`;
    return `
      <h2>Kana chart</h2>
      <div class="seg"><button class="${!chartKata ? 'on' : ''}" onclick="App.chart(false)">Hiragana</button><button class="${chartKata ? 'on' : ''}" onclick="App.chart(true)">Katakana</button></div>
      <p class="hint">Tap a character to hear it. Colours show how well you know it.</p>
      ${grid(KANA_GRID)}
      <h3>Dakuten ゛ and handakuten ゜</h3>
      ${grid(DAKU_GRID)}
      <div class="legend"><span class="m1">learning</span><span class="m2">learned</span><span class="m3">mastered</span></div>
    `;
  },

  review() {
    if (session) return reviewSession();
    const groups = ['Kana', 'Words'];
    const { due, fresh } = dueInfo();
    return `
      <h2>Flashcard review</h2>
      <p class="hint">Pick the decks to study. Cards you know come back less often; cards you miss come back sooner.</p>
      ${groups.map(g => `<h3>${g}</h3><div class="chips">${Object.values(DECKS).filter(d => d.group === g).map(d => {
        const on = settings.decks.includes(d.id);
        return `<button class="chip ${on ? 'on' : ''}" onclick="App.toggleDeck('${esc(d.id)}')">${esc(d.name)} <small>${learnedCount(d.cards)}/${d.cards.length}</small></button>`;
      }).join('')}</div>`).join('')}
      <button class="primary wide" ${due.length + fresh.length === 0 ? 'disabled' : ''} onclick="App.startReview()">Start · ${due.length} due, ${Math.min(fresh.length, settings.newPerSession)} new</button>
    `;
  },

  quiz() {
    if (quiz) return quizView();
    const deckChips = Object.values(DECKS).map(d =>
      `<button class="chip ${quizCfg.deck === d.id ? 'on' : ''}" onclick="App.qcfg('deck','${esc(d.id)}')">${esc(d.name)}</button>`).join('');
    const isKana = DECKS[quizCfg.deck].cards[0].isKana;
    return `
      <h2>Quiz</h2>
      <h3>Deck</h3><div class="chips">${deckChips}</div>
      <h3>Answer style</h3>
      <div class="seg"><button class="${quizCfg.mode === 'choice' ? 'on' : ''}" onclick="App.qcfg('mode','choice')">Multiple choice</button><button class="${quizCfg.mode === 'type' ? 'on' : ''}" onclick="App.qcfg('mode','type')">Type romaji</button></div>
      ${quizCfg.mode === 'type' && isKana ? '' : `
      <h3>Direction</h3>
      <div class="seg"><button class="${quizCfg.dir === 'jp' ? 'on' : ''}" onclick="App.qcfg('dir','jp')">日本語 → ${isKana ? 'romaji' : 'English'}</button><button class="${quizCfg.dir === 'en' ? 'on' : ''}" onclick="App.qcfg('dir','en')">${isKana ? 'romaji' : 'English'} → 日本語</button></div>`}
      <button class="primary wide" onclick="App.startQuiz()">Start 10 questions</button>
    `;
  },

  words() {
    const q = wordFilter.trim().toLowerCase();
    const match = c => !q || [c.jp, c.reading, c.romaji, c.meaning].some(s => s.toLowerCase().includes(q));
    const sections = Object.values(DECKS).filter(d => d.group === 'Words').map(d => {
      const items = d.cards.filter(match);
      if (!items.length) return '';
      return `<h3>${esc(d.name)}</h3><ul class="words">${items.map(c => `
        <li onclick="App.say('${esc(c.reading)}')">
          <div class="w-jp">${esc(c.jp)}${c.reading !== c.jp ? `<small>${esc(c.reading)}</small>` : ''}</div>
          <div class="w-en"><b>${esc(c.meaning)}</b><small>${esc(c.romaji)}</small></div>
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
    return `
      <h2>Settings</h2>
      <label class="row">New cards per session <select onchange="App.set('newPerSession', +this.value)">
        ${[5, 10, 15, 20, 30].map(n => `<option ${settings.newPerSession === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="row">Speak Japanese audio <input type="checkbox" ${settings.speech ? 'checked' : ''} onchange="App.set('speech', this.checked)"></label>
      <label class="row">Speech speed <input type="range" min="0.5" max="1.2" step="0.05" value="${settings.rate}" onchange="App.set('rate', +this.value); App.say('はじめまして')"></label>
      <label class="row">Show kana above kanji <input type="checkbox" ${settings.furigana ? 'checked' : ''} onchange="App.set('furigana', this.checked)"></label>
      ${!jaVoice && 'speechSynthesis' in window ? '<p class="hint">⚠️ No Japanese voice found on this device. Add one in your phone\'s text-to-speech settings to hear audio.</p>' : ''}
      <p class="hint">Total reviews: ${stats.reviews} · Accuracy: ${stats.reviews ? Math.round(100 * stats.correct / stats.reviews) : 0}%</p>
      <button class="danger wide" onclick="App.reset()">Reset all progress</button>
      <button class="secondary wide" onclick="App.tab('home')">Back</button>
    `;
  },
};

/* ---------- review session ---------- */
function startReview() {
  const { due, fresh } = dueInfo();
  const queue = [...shuffle(due).slice(0, 100), ...fresh.slice(0, settings.newPerSession)];
  if (!queue.length) { toast('Nothing to review: pick more decks or come back later 🎉'); setTab('review'); return; }
  session = { queue, done: 0, flipped: false, right: 0, startedWith: queue.length };
  setTab('review');
}
function reviewSession() {
  const s = session;
  if (!s.queue.length) {
    const msg = `<h2>Session complete 🎉</h2><p class="big-num">${s.right}/${s.done}</p><p class="hint">correct on first try</p>
      <button class="primary wide" onclick="App.endReview()">Done</button>`;
    return msg;
  }
  const c = s.queue[0];
  const pct = Math.round(100 * s.done / (s.done + s.queue.length));
  const isNew = !progress[c.id];
  return `
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="topline"><button class="link" onclick="App.endReview()">✕ End</button><span>${s.queue.length} left</span></div>
    <section class="card flash ${s.flipped ? 'flipped' : ''}" onclick="App.flip()">
      ${isNew ? '<span class="badge">NEW</span>' : ''}
      ${jpBlock(c, true)}
      ${s.flipped ? `<div class="answer">
          ${!c.isKana && c.reading !== c.jp && !settings.furigana ? `<div class="reading">${esc(c.reading)}</div>` : ''}
          <div class="romaji">${esc(c.romaji)}</div>
          ${!c.isKana ? `<div class="meaning">${esc(c.meaning)}</div>` : ''}
        </div>` : '<p class="hint">Tap to reveal</p>'}
    </section>
    ${s.flipped ? `<div class="grades">
        <button class="again" onclick="App.grade(0)">Again<small>1 min</small></button>
        <button class="good" onclick="App.grade(1)">Good<small>${fmtInterval(c, 1)}</small></button>
        <button class="easy" onclick="App.grade(2)">Easy<small>${fmtInterval(c, 2)}</small></button>
      </div>` : `<button class="primary wide" onclick="App.flip()">Show answer</button>`}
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
  speak(session.queue[0].reading);
  render();
}
function gradeCurrent(g) {
  const s = session; if (!s || !s.flipped) return;
  const c = s.queue.shift();
  if (!c.__missed && g > 0) s.right++;
  grade(c, g);
  if (g === 0) { c.__missed = true; s.queue.splice(Math.min(3, s.queue.length), 0, c); } else { s.done++; delete c.__missed; }
  s.flipped = false;
  render();
}

/* ---------- quiz ---------- */
const enSide = c => c.isKana ? c.romaji : c.meaning;
function startQuiz() {
  const pool = DECKS[quizCfg.deck].cards;
  const dir = (quizCfg.mode === 'type' && pool[0].isKana) ? 'jp' : quizCfg.dir;
  const prompt = c => dir === 'jp' ? c.jp : enSide(c);
  const answer = c => quizCfg.mode === 'type' ? c.romaji : (dir === 'jp' ? enSide(c) : c.jp);
  const picks = shuffle(pool).slice(0, Math.min(10, pool.length));
  const qs = picks.map(c => {
    const seen = new Set([answer(c)]);
    const distract = [];
    for (const d of shuffle(pool)) {
      if (distract.length >= 3) break;
      if (seen.has(answer(d)) || prompt(d) === prompt(c)) continue;
      seen.add(answer(d)); distract.push(answer(d));
    }
    return { card: c, prompt: prompt(c), answer: answer(c), options: shuffle([answer(c), ...distract]) };
  });
  quiz = { qs, i: 0, score: 0, answered: false, chosen: null, dir, wrong: [] };
  render();
}
function quizView() {
  const q = quiz.qs[quiz.i];
  if (!q) {
    markStudied();
    return `<h2>Quiz complete</h2><p class="big-num">${quiz.score}/${quiz.qs.length}</p>
      ${quiz.wrong.length ? `<h3>Review these</h3><ul class="words">${quiz.wrong.map(c => `<li onclick="App.say('${esc(c.reading)}')"><div class="w-jp">${esc(c.jp)}</div><div class="w-en"><b>${esc(enSide(c))}</b><small>${esc(c.romaji)}</small></div></li>`).join('')}</ul>` : '<p class="hint">Perfect score! 🎉</p>'}
      <button class="primary wide" onclick="App.startQuiz()">Play again</button>
      <button class="secondary wide" onclick="App.quitQuiz()">Change quiz</button>`;
  }
  const isJpPrompt = quiz.dir === 'jp';
  const correct = quiz.answered && quiz.chosen === q.answer;
  const opts = quizCfg.mode === 'choice'
    ? `<div class="options">${q.options.map((o, idx) => {
        let cls = '';
        if (quiz.answered) { if (o === q.answer) cls = 'right'; else if (o === quiz.chosen) cls = 'wrong'; }
        return `<button class="opt ${cls} ${!isJpPrompt ? 'jp-opt' : ''}" ${quiz.answered ? 'disabled' : ''} onclick="App.answer(${idx})">${esc(o)}</button>`;
      }).join('')}</div>`
    : `<form onsubmit="App.typed(event)"><input id="typed" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type romaji…" ${quiz.answered ? 'disabled' : ''} value="${esc(quiz.chosenRaw || '')}" class="${quiz.answered ? (correct ? 'right' : 'wrong') : ''}">
       ${quiz.answered ? '' : '<button class="primary wide">Check</button>'}</form>`;
  return `
    <div class="bar"><i style="width:${Math.round(100 * quiz.i / quiz.qs.length)}%"></i></div>
    <div class="topline"><button class="link" onclick="App.quitQuiz()">✕ Quit</button><span>${quiz.i + 1}/${quiz.qs.length} · score ${quiz.score}</span></div>
    <section class="card prompt" onclick="App.say('${esc(q.card.reading)}')">
      ${isJpPrompt ? jpBlock(q.card, true) : `<div class="meaning big">${esc(q.prompt)}</div>`}
    </section>
    ${opts}
    ${quiz.answered ? `<p class="feedback ${correct ? 'ok' : 'bad'}">${correct ? '正解! Correct · ' : 'Answer: '}<b>${esc(q.card.jp)}</b> ${q.card.isKana ? '= ' + esc(q.card.romaji) : `(${esc(q.card.romaji)}) = ${esc(q.card.meaning)}`}</p>
      <button class="primary wide" onclick="App.next()">Next →</button>` : ''}
  `;
}
const norm = s => s.toLowerCase().replace(/[^a-z]/g, '').replace(/nn/g, 'n').replace(/([aeiou])\1/g, '$1').replace(/ou/g, 'o');
const ALTS = { shi: ['si'], chi: ['ti'], tsu: ['tu'], fu: ['hu'], ji: ['zi', 'di'], zu: ['du'], wo: ['o'] };
function isTypedCorrect(input, expected) {
  const n = norm(input);
  return [expected, ...(ALTS[expected] || [])].some(e => norm(e) === n);
}
function submitAnswer(chosen, ok, raw) {
  const q = quiz.qs[quiz.i];
  quiz.answered = true; quiz.chosen = ok ? q.answer : chosen; quiz.chosenRaw = raw;
  if (ok) quiz.score++; else quiz.wrong.push(q.card);
  speak(q.card.reading);
  render();
  if (ok) setTimeout(() => { if (quiz && quiz.answered && quiz.qs[quiz.i] === q) nextQ(); }, 1100);
}
function nextQ() { quiz.i++; quiz.answered = false; quiz.chosen = null; quiz.chosenRaw = ''; render(); }

/* ---------- misc ---------- */
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}

window.App = {
  tab: setTab,
  say(text, el) { speak(text); if (el) { el.classList.add('ping'); setTimeout(() => el.classList.remove('ping'), 400); } },
  chart(k) { chartKata = k; render(); },
  toggleDeck(id) {
    const i = settings.decks.indexOf(id);
    if (i >= 0) settings.decks.splice(i, 1); else settings.decks.push(id);
    saveSettings(); render();
  },
  startReview, flip, grade: gradeCurrent,
  endReview() { session = null; render(); },
  qcfg(k, v) { quizCfg[k] = v; render(); },
  startQuiz,
  quitQuiz() { quiz = null; render(); },
  answer(idx) { const q = quiz.qs[quiz.i]; if (quiz.answered) return; const o = q.options[idx]; submitAnswer(o, o === q.answer); },
  typed(e) {
    e.preventDefault(); if (quiz.answered) return;
    const raw = $('#typed').value; if (!raw.trim()) return;
    const q = quiz.qs[quiz.i];
    submitAnswer(raw, isTypedCorrect(raw, q.answer), raw);
  },
  next: nextQ,
  search(v) {
    wordFilter = v;
    const tmp = document.createElement('div'); tmp.innerHTML = VIEWS.words();
    $('#wordlist').replaceWith($('#wordlist', tmp));
  },
  set(k, v) { settings[k] = v; saveSettings(); if (k !== 'rate') render(); },
  reset() {
    if (!confirm('Reset all progress? This cannot be undone.')) return;
    progress = {}; store.set('progress', progress);
    Object.assign(stats, { reviews: 0, correct: 0, lastDay: null, streak: 0 }); store.set('stats', stats);
    toast('Progress reset'); render();
  },
  async install() { if (!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; render(); },
};

/* keyboard shortcuts for desktop: space = flip, 1/2/3 = grade, 1-4 = quiz option, enter = next */
document.addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (tab === 'review' && session && session.queue.length) {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); session.flipped ? gradeCurrent(1) : flip(); }
    else if (session.flipped && ['1', '2', '3'].includes(e.key)) gradeCurrent(+e.key - 1);
  } else if (tab === 'quiz' && quiz && quiz.qs[quiz.i]) {
    if (!quiz.answered && quizCfg.mode === 'choice' && /^[1-4]$/.test(e.key)) App.answer(+e.key - 1);
    else if (quiz.answered && e.key === 'Enter') nextQ();
  }
});

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; if (tab === 'home') render(); });

document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
setTab('home');

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support unavailable */ });
}

/* exposed for tests */
window.__test = { isTypedCorrect, norm, toKata, DECKS, INTERVALS, grade, dueInfo };
