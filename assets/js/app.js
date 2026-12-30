/* Hikayat — app.js (core: store, router, home, story page) */

const KEY = 'hikayat.v1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const DEFAULT = {
  theme: 'light', font: 1, rate: 1, last: null,
  stories: {}, words: []
};

let state = load();
let STORIES = [];

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { ...DEFAULT, ...raw, stories: raw.stories || {}, words: raw.words || [] };
  } catch { return structuredClone(DEFAULT); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
}
function storyState(id) {
  if (!state.stories[id]) state.stories[id] = { read: [], quiz: {}, test: null };
  if (!state.stories[id].read) state.stories[id].read = [];
  if (!state.stories[id].quiz) state.stories[id].quiz = {};
  return state.stories[id];
}
function pct(done, total) { return total ? Math.round((done / total) * 100) : 0; }

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>`;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

/* ---------- theme ---------- */
function applyTheme() {
  document.documentElement.dataset.theme = state.theme;
  const b = $('#themeBtn');
  if (b) b.setAttribute('aria-label', state.theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي');
}
function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  save(); applyTheme();
}

/* ---------- data ---------- */
const cache = new Map();
async function index() {
  if (!STORIES.length) {
    const r = await fetch('data/stories.json', { cache: 'no-cache' });
    STORIES = (await r.json()).stories;
  }
  return STORIES;
}
async function story(id) {
  if (cache.has(id)) return cache.get(id);
  const all = await index();
  const meta = all.find((s) => s.id === id);
  if (!meta) throw new Error('not found');
  const res = await fetch(meta.file, { cache: 'no-cache' });
  const data = await res.json();
  cache.set(id, data);
  return data;
}
function metaOf(id) { return STORIES.find((s) => s.id === id); }

/* ---------- covers ---------- */
function coverSVG(pal, variant) {
  const a = pal.accent, bg = pal.bg;
  const motifs = {
    lager: `<g stroke="${a}" stroke-width="1.1" opacity=".38" fill="none">
      <path d="M18 78h84M18 128h84M18 178h84"/>
      <path d="M30 78v100M54 78v100M78 78v100"/>
      <rect x="34" y="86" width="16" height="16" rx="2"/><rect x="58" y="112" width="16" height="16" rx="2"/>
      <rect x="34" y="140" width="16" height="16" rx="2"/></g>`,
    wohnung: `<g stroke="${a}" stroke-width="1.1" opacity=".34" fill="none">
      <rect x="16" y="66" width="88" height="118" rx="3"/>
      <path d="M16 96h88M16 126h88M16 156h88M38 66v118M64 66v118M88 66v118"/></g>`,
    arzt: `<g stroke="${a}" stroke-width="1.1" opacity=".36" fill="none">
      <circle cx="60" cy="120" r="18"/><circle cx="60" cy="120" r="34"/><circle cx="60" cy="120" r="52"/>
      <path d="M60 108v24M48 120h24"/></g>`,
    amt: `<g stroke="${a}" stroke-width="1.1" opacity=".34" fill="none">
      <path d="M16 84h88M16 112h88M16 140h88M16 168h88"/>
      <circle cx="86" cy="126" r="20"/><path d="M78 126l6 6 11-12"/></g>`,
    ausbildung: `<g stroke="${a}" stroke-width="1.4" opacity=".42" fill="none">
      <path d="M10 130h26l8-22 10 44 9-30 7 8h80"/></g>`,
    nachbarn: `<g stroke="${a}" stroke-width="1.1" opacity=".34" fill="none">
      <path d="M18 160h84"/><path d="M34 160c0-16 8-26 8-26s8 10 8 26"/><path d="M58 160c0-16 8-26 8-26s8 10 8 26"/>
      <circle cx="42" cy="108" r="3"/><circle cx="60" cy="94" r="2.5"/><circle cx="78" cy="112" r="2"/></g>`
  };
  return `<svg viewBox="0 0 120 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><radialGradient id="g${variant}" cx="70%" cy="18%" r="90%">
      <stop offset="0" stop-color="${a}" stop-opacity=".28"/><stop offset="1" stop-color="${a}" stop-opacity="0"/>
    </radialGradient></defs>
    <rect width="120" height="210" fill="${bg}"/><rect width="120" height="210" fill="url(#g${variant})"/>
    <text x="104" y="196" text-anchor="end" font-family="Newsreader,serif" font-size="46" fill="${a}" opacity=".16">${esc(variant)}</text>
    ${motifs[variant] || ''}
  </svg>`;
}
const variants = { lager: 'lager', wohnung: 'wohnung', arzt: 'arzt', amt: 'amt', ausbildung: 'ausbildung', nachbarn: 'nachbarn' };

/* ---------- tts ---------- */
const tts = {
  supported: 'speechSynthesis' in window,
  voice: null,
  current: null,
  queue: [],
  stop() {
    if (!this.supported) return;
    this.queue = [];
    window.speechSynthesis.cancel();
    this.current = null;
    $$('.sent.playing').forEach((el) => el.classList.remove('playing'));
  },
  pick() {
    if (!this.supported) return null;
    if (this.voice) return this.voice;
    const vs = window.speechSynthesis.getVoices();
    const de = vs.filter((v) => v.lang && v.lang.toLowerCase().startsWith('de'));
    this.voice = de.find((v) => /de[-_]DE/i.test(v.lang) && /premium|enhanced|natural/i.test(v.name)) || de.find((v) => /de[-_]DE/i.test(v.lang)) || de[0] || null;
    return this.voice;
  },
  say(text, el, rate = state.rate) {
    if (!this.supported) { toast('هاد الجهاز ما عندوش صوت. تقدر تقرا عادي.'); return; }
    const v = this.pick();
    if (!v) { toast('ما كاينش صوت ألماني مثبّت فهاد الجهاز.'); return; }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = v.lang; u.voice = v; u.rate = rate; u.pitch = 1;
    $$('.sent.playing').forEach((x) => x.classList.remove('playing'));
    if (el) { el.classList.add('playing'); u.onend = () => el.classList.remove('playing'); u.onerror = () => el.classList.remove('playing'); }
    this.current = u;
    window.speechSynthesis.speak(u);
  }
};
if ('speechSynthesis' in window) window.speechSynthesis.onvoiceschanged = () => { tts.voice = null; tts.pick(); };

/* ---------- router ---------- */
function parseHash() {
  const h = (location.hash || '#/').replace(/^#\/?/, '');
  const parts = h.split('/').filter(Boolean);
  return { view: parts[0] || 'home', a: parts[1], b: parts[2] };
}
async function route() {
  tts.stop();
  const { view, a, b } = parseHash();
  const main = $('#main');
  main.className = 'main';
  document.body.classList.remove('reading');
  markNav(view);
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  try {
    if (view === 'home') { renderHome(); }
    else if (view === 'story') { await renderStory(a); }
    else if (view === 'read') { await renderReader(a, Number(b || 1)); }
    else if (view === 'test') { await renderTest(a); }
    else if (view === 'words') { renderWords(); }
    else if (view === 'progress') { renderProgress(); }
    else { renderHome(); }
  } catch (e) {
    main.innerHTML = `<div class="wrap page"><div class="empty">ما لقيناش هاد الصفحة. <a href="#/">رجع للمكتبة</a></div></div>`;
  }
}
function markNav(view) {
  const map = { home: 'home', story: 'home', read: 'home', test: 'home', words: 'words', progress: 'progress' };
  $$('.nav-links a').forEach((x) => x.classList.toggle('active', x.dataset.nav === map[view]));
}

/* ---------- home ---------- */
function cardHTML(s) {
  const st = state.stories[s.id] || { read: [] };
  const p = pct(st.read.length, s.chapters);
  const first = s.chapters > st.read.length ? Math.min(...Array.from({ length: s.chapters }, (_, i) => i + 1).filter((n) => !st.read.includes(n))) : 1;
  return `<a class="card" href="#/story/${s.id}" style="--cov:${s.palette.bg}">
    <div class="cover">
      ${coverSVG(s.palette, variants[s.id])}
      <span class="cover-chip">B1</span>
      <div class="cover-meta">
        <span class="cover-no">${esc(s.no)}</span>
        <div>
          <div class="cover-title">${esc(s.title_ar)}</div>
          <div class="cover-de">${esc(s.title_de)}</div>
        </div>
      </div>
    </div>
    <div class="card-body">
      <p class="card-theme">${esc(s.theme_ar)} <i class="sep"></i> ${s.chapters} فصول <i class="sep"></i> ${s.minutes} دقيقة</p>
      <p class="card-sum">${esc(s.summary_ar)}</p>
      <div class="card-foot">
        <div class="progress"><i style="width:${p}%"></i></div>
        <span class="card-pct">${p ? p + '%' : 'جديدة'}</span>
      </div>
    </div>
  </a>`;
}
function renderHome() {
  const main = $('#main');
  const shelf = $('#shelf');
  if (shelf && STORIES.length) {
    shelf.innerHTML = STORIES.map(cardHTML).join('');
  }
  const stack = $('#bookStack');
  if (stack && STORIES.length) {
    stack.innerHTML = [2, 1, 0].map((i) => {
      const s = STORIES[i];
      return `<div class="book" style="--cov:${s.palette.bg}">${coverSVG(s.palette, variants[s.id])}
        <div class="cover-meta"><span class="cover-no">${s.no}</span><div><div class="cover-title">${esc(s.title_ar)}</div><div class="cover-de">${esc(s.title_de)}</div></div></div></div>`;
    }).join('');
  }
}

/* ---------- story page ---------- */
async function renderStory(id) {
  await index();
  const s = metaOf(id);
  if (!s) throw new Error('no story');
  const st = storyState(id);
  const p = pct(st.read.length, s.chapters);
  const next = s.chapters - st.read.length > 0
    ? Math.min(...Array.from({ length: s.chapters }, (_, i) => i + 1).filter((n) => !st.read.includes(n)))
    : s.chapters;
  const data = await story(id);
  $('#main').innerHTML = `<div class="wrap page">
    <nav class="crumbs"><a href="#/">المكتبة</a><span class="sep">/</span><span>${esc(s.title_ar)}</span></nav>
    <section class="story-hero">
      <div class="story-cover" style="--cov:${s.palette.bg}">
        ${coverSVG(s.palette, variants[s.id])}
        <div class="cover-meta"><span class="cover-no">${s.no}</span><div><div class="cover-title">${esc(s.title_ar)}</div><div class="cover-de">${esc(s.title_de)}</div></div></div>
      </div>
      <div class="story-info">
        <p class="kicker"><span class="dot"></span> ${esc(s.theme_ar)} · مستوى ${s.level}</p>
        <h1 class="story-title">${esc(s.title_ar)}</h1>
        <p class="story-de" dir="ltr">${esc(s.title_de)}</p>
        <p class="story-sum">${esc(s.summary_ar)}</p>
        <div class="story-meta">
          <span class="chip"><b>${s.chapters}</b> فصول</span>
          <span class="chip"><b>${s.words}</b> كلمة ألمانية</span>
          <span class="chip"><b>${s.minutes}</b> دقيقة</span>
          <span class="chip">${st.test ? 'الامتحان: ' + st.test.score + '/' + st.test.total : 'امتحان فالأخير'}</span>
        </div>
        <div class="story-actions">
          <a class="btn btn-primary" href="#/read/${id}/${next}">${st.read.length ? 'كمّل من الفصل ' + next : 'ابدأ القراءة'}</a>
          <a class="btn btn-ghost" href="#/test/${id}">الامتحان النهائي</a>
        </div>
        <div class="story-progress"><div class="progress"><i style="width:${p}%"></i></div><span class="card-pct">${p}%</span></div>
      </div>
    </section>
    <section>
      <div class="chapters-head"><h2>الفصول</h2><span class="card-pct">${st.read.length} من ${s.chapters} مقروءة</span></div>
      <div class="chapters">
        ${data.chapters.map((c) => `<a class="ch-item ${st.read.includes(c.n) ? 'done' : ''}" href="#/read/${id}/${c.n}">
          <span class="ch-no">${String(c.n).padStart(2, '0')}</span>
          <span class="ch-t"><b>${esc(c.title_ar)}</b><span dir="ltr">${esc(c.title_de)}</span></span>
          <span class="ch-go">${st.read.includes(c.n) ? '✓ مقروء' : 'قرا'}</span>
        </a>`).join('')}
      </div>
    </section>
  </div>`;
}

/* ---------- reader ---------- */
const FONTS = [1.05, 1.19, 1.33, 1.47, 1.62];

function splitSentences(text) {
  const out = [];
  let buf = '';
  const chars = [...text];
  for (let i = 0; i < chars.length; i++) {
    buf += chars[i];
    const c = chars[i];
    if (c === '.' || c === '!' || c === '?' || c === ':' && false) {
      const next = chars[i + 1];
      if (next === undefined || next === ' ' || next === '\n') { out.push(buf.trim()); buf = ''; }
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out.filter(Boolean);
}
function vocabMap(vocab) {
  const m = new Map();
  (vocab || []).forEach((v) => {
    let h = v.de.replace(/^(der|die|das|den|dem|sich)\s+/i, '').replace(/\(.*?\)/g, '').trim();
    h = (h.split(/[\s/]/)[0] || '').toLowerCase().replace(/[^a-zäöüß\-]/g, '');
    if (h.length >= 3) m.set(h, v);
  });
  return m;
}
function markup(text, vm) {
  return text.split(/([A-Za-zÄÖÜäöüß]+)/).map((tok) => {
    if (!/^[A-Za-zÄÖÜäöüß]+$/.test(tok)) return esc(tok);
    const t = tok.toLowerCase();
    let hit = null;
    for (const [stem, v] of vm) {
      if (t === stem || t.startsWith(stem) || (stem.length > 4 && t.startsWith(stem.slice(0, stem.length - 1)))) { hit = v; break; }
    }
    return hit ? `<span class="w" data-de="${esc(hit.de)}" data-ar="${esc(hit.ar)}">${esc(tok)}</span>` : esc(tok);
  }).join('');
}

function readerHTML(data, c, st) {
  const vm = vocabMap(c.vocab);
  const total = data.chapters.length;
  return `<div class="reader-top">
    <div class="wrap reader-top-in">
      <a href="#/story/${data.id}">← ${esc(data.title_ar)}</a>
      <span class="rt-title">فصل ${c.n} من ${total}</span>
      <span>${c.paragraphs.length} فقرات</span>
    </div>
    <div class="reader-bar-progress"><i id="readProg"></i></div>
  </div>
  <div class="reader-wrap">
    <header class="reader-head">
      <p class="reader-kicker">${esc(data.theme_ar)} · B1 · ${Math.max(1, Math.round(c.paragraphs.reduce((n, p) => n + p.de.split(' ').length, 0) / 90))} دقيقة</p>
      <h1 class="reader-h1">${esc(c.title_ar)}</h1>
      <p class="reader-h1-de" dir="ltr">${esc(c.title_de)}</p>
    </header>
    <article id="article">
      ${c.paragraphs.map((p, i) => `<div class="par" data-i="${i}">
        <button class="par-btn" data-play="${i}" aria-label="اسمع الفقرة"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button>
        <p class="par-de" dir="ltr">${splitSentences(p.de).map((s) => `<span class="sent" data-t="${esc(s)}">${markup(s, vm)}</span>`).join(' ')}</p>
        <p class="par-ar">${esc(p.ar)}</p>
      </div>`).join('')}
    </article>
    <div class="reader-foot">
      <a class="btn btn-ghost btn-sm" href="#/read/${data.id}/${Math.max(1, c.n - 1)}" ${c.n === 1 ? 'aria-disabled="true" style="visibility:hidden"' : ''}>→ الفصل السابق</a>
      <button class="btn btn-primary" id="nextBtn">${c.n < total ? 'الفصل الجاي' : 'سالا الفصل الأخير · الامتحان'}</button>
    </div>

    <section class="block">
      <div class="block-head"><h2>مفردات الفصل</h2><span>${c.vocab.length} كلمات · كليكي على ★ باش تحفظ</span></div>
      <div class="vocab">${c.vocab.map((v) => {
        const saved = state.words.some((w) => w.de === v.de);
        return `<div class="v-item">
          <span class="v-de" dir="ltr">${esc(v.de)}</span>
          <span class="v-ar">${esc(v.ar)}</span>
          <button class="v-btn ${saved ? 'saved' : ''}" data-save="${esc(v.de)}" data-ar="${esc(v.ar)}" aria-label="حفظ الكلمة">
            <svg viewBox="0 0 24 24" fill="${saved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3l2.6 5.6 6.1.8-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.4l6.1-.8z"/></svg>
          </button>
        </div>`; }).join('')}</div>
    </section>

    <section class="block">
      <div class="grammar">
        <h3>نقطة لغوية · ${esc(c.grammar.title_ar)}</h3>
        <p>${esc(c.grammar.body_ar)}</p>
        <ul>${c.grammar.examples.map((e) => `<li><span class="g-de" dir="ltr">${esc(e.de)}</span><span class="g-ar">${esc(e.ar)}</span></li>`).join('')}</ul>
      </div>
    </section>

    <section class="block">
      <div class="block-head"><h2>فهمت الفصل؟</h2><span>3 أسئلة</span></div>
      <div class="quiz" id="chQuiz">
        ${c.questions.map((q, qi) => qHTML(q, `c${c.n}q${qi}`, qi + 1)).join('')}
      </div>
      <div id="chScore"></div>
    </section>
  </div>
  <div class="rbar"><div class="rbar-in">
    <button class="rb" id="rbPlay" aria-label="اسمع الفصل"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg><span class="rb-lbl">اسمع الفصل</span></button>
    <button class="rb" id="rbStop" aria-label="وقّف"><svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg></button>
    <button class="rb" id="rbAr" aria-label="الترجمة"><span class="rb-lbl">الترجمة</span><b style="font-family:Newsreader,serif">AR</b></button>
    <button class="rb" id="rbMinus" aria-label="خط أصغر">A−</button>
    <button class="rb" id="rbPlus" aria-label="خط أكبر">A+</button>
    <button class="rb" id="rbRate" aria-label="السرعة"><span class="rb-lbl">السرعة</span><b id="rateVal">1×</b></button>
    <button class="rb" id="rbTheme" aria-label="الوضع الليلي"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg></button>
  </div></div>`;
}

function qHTML(q, key, num) {
  return `<div class="q" data-key="${key}" data-answer="${q.answer}">
    <div class="q-top"><span class="q-num">${String(num).padStart(2, '0')}</span>
      <div class="q-text"><p class="q-de" dir="ltr">${esc(q.q_de)}</p><p class="q-ar">${esc(q.q_ar)}</p></div></div>
    <div class="opts">${q.options.map((o, i) => `<button class="opt" data-i="${i}"><span class="mark"></span><span dir="ltr">${esc(o)}</span></button>`).join('')}</div>
    <p class="why">${esc(q.why_ar)}</p>
  </div>`;
}

function wireQuiz(root, onDone) {
  const qs = $$('.q', root);
  let answered = 0, correct = 0;
  qs.forEach((q) => {
    const ans = Number(q.dataset.answer);
    $$('.opt', q).forEach((btn) => {
      btn.addEventListener('click', () => {
        if (q.classList.contains('done')) return;
        q.classList.add('done');
        const i = Number(btn.dataset.i);
        btn.classList.add(i === ans ? 'correct' : 'wrong');
        if (i !== ans) $$('.opt', q)[ans].classList.add('correct');
        $$('.opt', q).forEach((b) => (b.disabled = true));
        answered++; if (i === ans) correct++;
        if (answered === qs.length && onDone) onDone(correct, qs.length);
      });
    });
  });
  return { total: qs.length };
}

async function renderReader(id, n) {
  await index();
  const data = await story(id);
  const c = data.chapters.find((x) => x.n === n) || data.chapters[0];
  const st = storyState(id);
  document.body.classList.add('reading');
  $('#main').className = 'main reader-page';
  $('#main').innerHTML = readerHTML(data, c, st);
  document.documentElement.style.setProperty('--fs-read', FONTS[state.font] + 'rem');
  state.last = { id, n }; save();

  /* translation toggle */
  const toggleAr = (on) => {
    $$('.par').forEach((p) => p.classList.toggle('show-ar', on));
    $('#rbAr').classList.toggle('on', on);
  };
  $('#rbAr').addEventListener('click', () => toggleAr(!$('.par').classList.contains('show-ar')));

  /* font size */
  const setFont = (d) => { state.font = Math.max(0, Math.min(FONTS.length - 1, state.font + d)); save(); document.documentElement.style.setProperty('--fs-read', FONTS[state.font] + 'rem'); };
  $('#rbMinus').addEventListener('click', () => setFont(-1));
  $('#rbPlus').addEventListener('click', () => setFont(1));

  /* rate */
  const rates = [0.8, 1, 1.15];
  $('#rateVal').textContent = state.rate + '×';
  $('#rbRate').addEventListener('click', () => {
    const i = rates.indexOf(state.rate);
    state.rate = rates[(i + 1) % rates.length]; save();
    $('#rateVal').textContent = state.rate + '×';
  });

  $('#rbTheme').addEventListener('click', toggleTheme);

  /* sentence play */
  $$('.sent').forEach((s) => s.addEventListener('click', () => tts.say(s.dataset.t, s)));
  $$('.par-btn').forEach((b) => b.addEventListener('click', () => {
    const p = b.closest('.par');
    const text = $$('.sent', p).map((s) => s.dataset.t).join(' ');
    tts.say(text, null);
  }));
  /* word tooltip */
  let tip;
  document.addEventListener('click', (e) => {
    const w = e.target.closest('.w');
    if (!w) { tip && tip.remove(), tip = null; return; }
    tip && tip.remove();
    tip = document.createElement('div');
    tip.className = 'wtip';
    tip.innerHTML = `<b dir="ltr">${esc(w.dataset.de)}</b><span>${esc(w.dataset.ar)}</span>`;
    document.body.appendChild(tip);
    const r = w.getBoundingClientRect();
    tip.style.top = (r.top + window.scrollY - 46) + 'px';
    tip.style.left = Math.max(10, Math.min(window.innerWidth - 210, r.left + r.width / 2 - 100)) + 'px';
    setTimeout(() => { tip && tip.remove(); tip = null; }, 3200);
  });

  /* chapter play queue */
  $('#rbPlay').addEventListener('click', () => {
    const sents = $$('.sent');
    let i = 0;
    const step = () => {
      if (i >= sents.length) return;
      const el = sents[i++];
      tts.say(el.dataset.t, el);
      const u = window.speechSynthesis;
      const check = setInterval(() => {
        if (!window.speechSynthesis.speaking) { clearInterval(check); setTimeout(step, 260); }
      }, 300);
      setTimeout(() => clearInterval(check), 30000);
    };
    step();
  });
  $('#rbStop').addEventListener('click', () => tts.stop());

  /* vocab save */
  $$('[data-save]').forEach((b) => b.addEventListener('click', () => {
    const de = b.dataset.save;
    const i = state.words.findIndex((w) => w.de === de);
    if (i >= 0) { state.words.splice(i, 1); b.classList.remove('saved'); b.querySelector('svg').setAttribute('fill', 'none'); }
    else { state.words.push({ de, ar: b.dataset.ar, from: data.title_ar, id }); b.classList.add('saved'); b.querySelector('svg').setAttribute('fill', 'currentColor'); toast('تزادت لقاموسك'); }
    save();
  }));

  /* quiz */
  wireQuiz($('#chQuiz'), (correct, total) => {
    st.quiz[c.n] = { score: correct, total };
    if (!st.read.includes(c.n)) st.read.push(c.n);
    save();
    $('#chScore').innerHTML = `<div class="score"><b>${correct}/${total}</b><span>${correct === total ? 'مزيان! فهمتي الفصل كامل.' : 'مزيان، عاود قرا الفقرة اللي فيها الغلط.'}</span></div>`;
  });

  /* next */
  $('#nextBtn').addEventListener('click', () => {
    if (!st.read.includes(c.n)) { st.read.push(c.n); save(); }
    if (c.n < data.chapters.length) location.hash = `#/read/${id}/${c.n + 1}`;
    else location.hash = `#/test/${id}`;
  });

  /* progress bar on scroll */
  const onScroll = () => {
    const art = $('#article');
    if (!art) return;
    const rect = art.getBoundingClientRect();
    const total = rect.height - window.innerHeight * 0.6;
    const done = Math.min(1, Math.max(0, (-rect.top + 120) / Math.max(1, total)));
    $('#readProg').style.width = (done * 100) + '%';
    if (done > 0.94 && !st.read.includes(c.n)) { st.read.push(c.n); save(); }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  window.__readerScroll && window.removeEventListener('scroll', window.__readerScroll);
  window.__readerScroll = onScroll;
}

/* ---------- test ---------- */
async function renderTest(id) {
  await index();
  const data = await story(id);
  const st = storyState(id);
  $('#main').innerHTML = `<div class="wrap page narrow">
    <nav class="crumbs"><a href="#/">المكتبة</a><span class="sep">/</span><a href="#/story/${id}">${esc(data.title_ar)}</a><span class="sep">/</span><span>الامتحان</span></nav>
    <p class="sec-label">امتحان القصة</p>
    <h1 class="story-title" style="font-size:clamp(1.5rem,3.4vw,2.1rem)">${esc(data.title_ar)}</h1>
    <p class="story-sum" style="margin:.6rem 0 1.6rem">${data.test.length} أسئلة على القصة كاملة: الفهم، المفردات، والقواعد.</p>
    ${st.test ? `<div class="score" style="margin-bottom:1.4rem"><b>${st.test.score}/${st.test.total}</b><span>آخر نتيجة ديالك</span></div>` : ''}
    <div class="quiz" id="testQuiz">${data.test.map((q, i) => qHTML(q, `t${i}`, i + 1)).join('')}</div>
    <div id="testScore"></div>
    <div style="margin-top:1.6rem"><a class="btn btn-ghost" href="#/story/${id}">رجع للقصة</a></div>
  </div>`;
  wireQuiz($('#testQuiz'), (correct, total) => {
    st.test = { score: correct, total }; save();
    $('#testScore').innerHTML = `<div class="score"><b>${correct}/${total}</b><span>${correct >= total - 1 ? 'ممتاز، القصة كاملة عندك.' : 'مزيان. عاود قرا الفصول اللي فيها الغلط.'}</span></div>`;
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
  });
}

/* ---------- words ---------- */
function renderWords() {
  $('#main').innerHTML = `<div class="wrap page">
    <p class="sec-label">قاموسي</p>
    <h1 class="story-title" style="font-size:clamp(1.5rem,3.4vw,2.1rem);margin-bottom:1.2rem">الكلمات اللي حفظتي</h1>
    <div class="toolbar">
      <label class="search"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input id="wSearch" type="search" placeholder="قلّب على كلمة…" autocomplete="off"></label>
      <span class="chip"><b id="wCount">${state.words.length}</b> كلمة</span>
    </div>
    <div id="wList"></div>
  </div>`;
  const draw = (q = '') => {
    const list = state.words.filter((w) => (w.de + ' ' + w.ar).toLowerCase().includes(q.toLowerCase()));
    $('#wCount').textContent = state.words.length;
    $('#wList').innerHTML = list.length ? list.map((w) => `<div class="word-row">
        <span class="w-de" dir="ltr">${esc(w.de)}</span>
        <span class="w-ar">${esc(w.ar)}</span>
        <span class="w-from">${esc(w.from || '')}</span>
      </div>`).join('') : `<div class="empty">${state.words.length ? 'ما لقيناش هاد الكلمة.' : 'مازال ما حفظتي حتى كلمة. مني تقرا فصل، كليكي على ★ حدا الكلمة.'}</div>`;
  };
  draw();
  $('#wSearch').addEventListener('input', (e) => draw(e.target.value));
}

/* ---------- progress ---------- */
function renderProgress() {
  const totalCh = STORIES.reduce((n, s) => n + s.chapters, 0);
  const readCh = STORIES.reduce((n, s) => n + (state.stories[s.id]?.read?.length || 0), 0);
  const tests = STORIES.map((s) => state.stories[s.id]?.test).filter(Boolean);
  const avg = tests.length ? Math.round(tests.reduce((n, t) => n + (t.score / t.total) * 100, 0) / tests.length) : 0;
  $('#main').innerHTML = `<div class="wrap page">
    <p class="sec-label">تقدّمي</p>
    <h1 class="story-title" style="font-size:clamp(1.5rem,3.4vw,2.1rem);margin-bottom:1.4rem">فين وصلتي</h1>
    <div class="stat-grid">
      <div class="stat"><b>${readCh}/${totalCh}</b><span>فصول مقروءة</span></div>
      <div class="stat"><b>${state.words.length}</b><span>كلمات فقاموسك</span></div>
      <div class="stat"><b>${avg}%</b><span>معدّل الامتحانات</span></div>
      <div class="stat"><b>${STORIES.filter((s) => (state.stories[s.id]?.read?.length || 0) === s.chapters).length}</b><span>قصص كاملة</span></div>
    </div>
    <div class="chapters">
      ${STORIES.map((s) => {
        const st = state.stories[s.id] || { read: [] };
        const p = pct(st.read.length || 0, s.chapters);
        return `<a class="ch-item" href="#/story/${s.id}">
          <span class="ring" style="--p:${p}"><b>${p}%</b></span>
          <span class="ch-t"><b>${esc(s.title_ar)}</b><span>${st.read.length || 0} من ${s.chapters} فصول ${st.test ? '· امتحان ' + st.test.score + '/' + st.test.total : ''}</span></span>
          <span class="ch-go">${p === 100 ? '✓' : 'كمّل'}</span>
        </a>`;
      }).join('')}
    </div>
  </div>`;
}

/* ---------- init ---------- */
applyTheme();
$('#themeBtn').addEventListener('click', toggleTheme);
window.addEventListener('hashchange', route);
window.addEventListener('scroll', () => {
  const n = $('#nav');
  if (n) n.classList.toggle('is-stuck', window.scrollY > 8);
}, { passive: true });

(async function boot() {
  await index();
  await route();
  if (!location.hash) history.replaceState(null, '', '#/');
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
