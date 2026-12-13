/* Тренажёры по лекциям (тест, карточки, пары, алгоритм, ситуации) и инструменты (СЛР, шкала Глазго, шоковый индекс). */
(function () {
  'use strict';
  const { C, st, save, esc, $, $$, nav, footer, mod, app, byId } = App;
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const KINDS = [['quiz', 'Тест'], ['cards', 'Карточки'], ['match', 'Найди пару'], ['order', 'Алгоритм'], ['cases', 'Ситуации']];
  // item.at = [документ, раздел или слайд, начало абзаца] — ссылка ведёт к конкретному месту в тексте
  const srcLink = (item) => {
    const at = item.at || (item.src ? [item.src] : null), d = at && byId[at[0]];
    if (!d) return '';
    const where = at[1] == null ? '' : d.type === 'slides' ? ` · слайд ${at[1] + 1}` : '';
    return `<a class="pill sm src" href="#/d/${at[0]}${at[1] != null ? '/' + at[1] : ''}${at[2] ? '?at=' + encodeURIComponent(at[2]) : ''}">Источник: ${esc(d.title)}${where} — показать место в тексте</a>`;
  };
  const ring = (pct) => `<div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52"/><circle cx="60" cy="60" r="52" stroke-dasharray="327" stroke-dashoffset="327" data-to="${327 * (1 - pct / 100)}"/></svg><b>${pct}%</b></div>`;
  const animateRing = (el) => setTimeout(() => { const c = $('.ring circle+circle', el); if (c) c.style.strokeDashoffset = c.dataset.to; }, 60);
  const verdict = (p) => p >= 90 ? 'Отлично! Материал усвоен.' : p >= 70 ? 'Хорошо. Повторите вопросы с ошибками.' : p >= 50 ? 'Удовлетворительно. Стоит перечитать лекцию.' : 'Пока слабо — вернитесь к лекции и попробуйте снова.';

  function shell(n, kind, body) {
    const m = mod(n);
    app.innerHTML = nav(m.n) + `<div class="wrap tr"><a class="crumb rhead" style="text-decoration:none;color:var(--muted);font:500 .8rem var(--head);letter-spacing:.2em;text-transform:uppercase" href="#/m/${m.n}">← Лекция ${m.n}. ${esc(m.short)}</a>
      <h1>Проверь себя</h1><div class="tabs">${KINDS.map((k) => `<a class="pill ${k[0] === kind ? 'on' : ''}" href="#/t/${n}/${k[0]}">${k[1]}</a>`).join('')}</div>
      ${kind === 'quiz' ? `<div class="tr-best"><span>Лучший результат теста: <b>${st.quiz[n] != null ? st.quiz[n] + '%' : '—'}</b></span>${st.quiz[n] != null ? `<button class="pill sm" data-reset="quiz:${m.n}">Сбросить результат теста</button>` : ''}</div>` : ''}
      <div id="tr">${body || ''}</div></div>${footer()}`;
    return $('#tr');
  }

  /* ---------- тест ---------- */
  function quiz(n, T, box) {
    const Q = shuffle(T.quiz).map((q) => { const order = shuffle(q.options.map((_, i) => i)); return { ...q, opts: order.map((i) => q.options[i]), right: order.indexOf(q.answer) }; });
    const res = []; let i = 0;
    const draw = () => {
      if (i >= Q.length) {
        const pct = Math.round(100 * res.filter(Boolean).length / Q.length);
        if (st.quiz[n] == null || pct > st.quiz[n]) { st.quiz[n] = pct; save(); }
        const best = $('.tr-best', app);
        if (best) best.innerHTML = `<span>Лучший результат теста: <b>${st.quiz[n]}%</b></span><button class="pill sm" data-reset="quiz:${n}">Сбросить результат теста</button>`;
        const wrong = Q.filter((_, k) => !res[k]);
        box.innerHTML = `<div class="qcard result">${ring(pct)}<h3 style="font-size:1.5rem">${res.filter(Boolean).length} из ${Q.length} — ${verdict(pct)}</h3>
          <div class="qfoot" style="justify-content:center"><button class="btn" data-again>Пройти ещё раз</button><a class="btn ghost" href="#/t/${n}/cards">К карточкам</a><a class="btn ghost" href="#/m/${n}">К лекции</a></div></div>
          ${wrong.length ? `<h3 style="margin:30px 0 14px;font-size:1.6rem">Разбор ошибок</h3>` + wrong.map((q) => `<div class="qcard" style="margin-bottom:12px"><h3>${esc(q.q)}</h3><div class="opt ok"><i>✓</i><span>${esc(q.opts[q.right])}</span></div><div class="expl">${esc(q.explain)}<div style="margin-top:10px">${srcLink(q)}</div></div></div>`).join('') : ''}`;
        animateRing(box); $('[data-again]', box).onclick = () => quiz(n, T, box);
        return;
      }
      const q = Q[i];
      box.innerHTML = `<div class="qcard"><div class="num" style="font:700 .8rem var(--head);letter-spacing:.2em;color:var(--muted);margin-bottom:12px">ВОПРОС ${i + 1} ИЗ ${Q.length}</div>
        <h3>${esc(q.q)}</h3>${q.opts.map((o, k) => `<button class="opt" data-k="${k}"><i>${'АБВГД'[k]}</i><span>${esc(o)}</span></button>`).join('')}
        <div class="slot"></div><div class="qfoot"><div class="dots">${Q.map((_, k) => `<i class="${k < i ? (res[k] ? 'ok' : 'bad') : k === i ? 'cur' : ''}"></i>`).join('')}</div><button class="btn" data-next hidden>${i === Q.length - 1 ? 'Результат' : 'Дальше →'}</button></div></div>`;
      $$('.opt', box).forEach((b) => b.onclick = () => {
        const k = +b.dataset.k; res[i] = k === q.right;
        $$('.opt', box).forEach((o, j) => { o.disabled = true; if (j === q.right) o.classList.add('ok'); else if (j === k) o.classList.add('bad'); });
        $('.slot', box).innerHTML = `<div class="expl"><b>${res[i] ? 'Верно.' : 'Неверно.'}</b> ${esc(q.explain)}<div style="margin-top:10px">${srcLink(q)}</div></div>`;
        const nx = $('[data-next]', box); nx.hidden = false; nx.focus(); nx.onclick = () => { i++; draw(); };
      });
    };
    draw();
  }

  /* ---------- карточки ---------- */
  function cards(n, T, box) {
    let deck = shuffle(T.flashcards), known = 0; const total = deck.length;
    const draw = () => {
      if (!deck.length) {
        box.innerHTML = `<div class="qcard result">${ring(100)}<h3 style="font-size:1.5rem">Все ${total} карточек выучены!</h3><div class="qfoot" style="justify-content:center"><button class="btn" data-again>Повторить колоду</button><a class="btn ghost" href="#/t/${n}/quiz">Пройти тест</a></div></div>`;
        animateRing(box); $('[data-again]', box).onclick = () => cards(n, T, box); return;
      }
      const c = deck[0];
      box.innerHTML = `<div class="flip" tabindex="0" role="button" aria-label="Перевернуть карточку"><div><div class="face f"><span>${esc(c.q)}</span><small>нажмите, чтобы увидеть ответ</small></div><div class="face b"><span>${esc(c.a)}</span></div></div></div>
        <div class="qfoot"><span style="color:var(--muted)">Выучено ${known} из ${total} · в колоде ${deck.length}</span><span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" data-no>Повторить позже</button><button class="btn" data-yes>Знаю ✓</button></span></div>
        <div class="pbar" style="margin-top:16px;height:8px"><i style="width:${100 * known / total}%"></i></div>`;
      const f = $('.flip', box); const flip = () => f.classList.toggle('on');
      f.onclick = flip; f.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
      $('[data-yes]', box).onclick = () => { deck.shift(); known++; draw(); };
      $('[data-no]', box).onclick = () => { deck.push(deck.shift()); draw(); };
    };
    draw();
  }

  /* ---------- найди пару ---------- */
  function match(n, T, box) {
    const P = T.match.map((p, i) => ({ ...p, i })); let sel = null, left = P.length, miss = 0; const t0 = Date.now();
    box.innerHTML = `<p style="color:var(--muted);margin-top:0">Выберите термин слева, затем подходящее определение справа.</p><div class="match"><div>${shuffle(P).map((p) => `<button data-l="${p.i}">${esc(p.left)}</button>`).join('')}</div><div>${shuffle(P).map((p) => `<button data-r="${p.i}">${esc(p.right)}</button>`).join('')}</div></div><div class="slot"></div>`;
    box.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.l != null) { $$('[data-l]', box).forEach((x) => x.classList.remove('sel')); b.classList.add('sel'); sel = b; return; }
      if (b.dataset.r == null || !sel) return;
      if (b.dataset.r === sel.dataset.l) {
        b.classList.add('ok'); sel.classList.remove('sel'); sel.classList.add('ok'); sel = null;
        if (!--left) { $('.slot', box).innerHTML = `<div class="expl"><b>Все пары собраны</b> за ${Math.round((Date.now() - t0) / 1000)} с, ошибок: ${miss}. <button class="pill" data-again>Ещё раз</button></div>`; $('[data-again]', box).onclick = () => match(n, T, box); }
      } else { miss++; b.classList.add('bad'); setTimeout(() => b.classList.remove('bad'), 400); }
    };
  }

  /* ---------- алгоритм: шаги по порядку ---------- */
  function order(n, T, box) {
    let k = 0;
    const draw = () => {
      const o = T.order[k]; let next = 0, miss = 0;
      box.onclick = null;
      box.innerHTML = `<div class="tabs">${T.order.map((x, j) => `<button class="pill ${j === k ? 'on' : ''}" data-o="${j}">${j + 1}. ${esc(x.title)}</button>`).join('')}</div>
        <div class="qcard"><h3>${esc(o.title)}</h3><p style="margin-top:-8px;color:var(--muted)">Нажимайте шаги в правильной последовательности.</p>
        <div class="steps" id="done"></div><div class="steps" id="pool">${shuffle(o.steps.map((s, i) => ({ s, i }))).map((x) => `<button data-i="${x.i}"><i>?</i><span>${esc(x.s)}</span></button>`).join('')}</div><div class="slot"></div></div>`;
      $$('[data-o]', box).forEach((b) => b.onclick = () => { k = +b.dataset.o; draw(); });
      $('#pool', box).onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return;
        if (+b.dataset.i === next) {
          next++; b.querySelector('i').textContent = next; $('#done', box).appendChild(b); $('#done', box).classList.add('done');
          if (next === o.steps.length) $('.slot', box).innerHTML = `<div class="expl"><b>Алгоритм собран.</b> Ошибок: ${miss}. ${srcLink(o)} ${T.order[k + 1] ? '<button class="pill" data-nx>Следующий алгоритм →</button>' : ''}</div>`;
          const nx = $('[data-nx]', box); if (nx) nx.onclick = () => { k++; draw(); };
        } else { miss++; b.classList.add('bad'); setTimeout(() => b.classList.remove('bad'), 400); }
      };
    };
    draw();
  }

  /* ---------- клинические ситуации ---------- */
  function cases(n, T, box) {
    let k = 0;
    const draw = () => {
      const c = T.cases[k]; let s = 0, good = 0;
      const step = () => {
        if (s >= c.steps.length) {
          $('.body', box).innerHTML = `<div class="qcard result"><h3 style="font-size:1.4rem">Ситуация разобрана: ${good} из ${c.steps.length} верно с первой попытки</h3><div class="qfoot" style="justify-content:center">${T.cases[k + 1] ? '<button class="btn" data-nx>Следующая ситуация →</button>' : `<a class="btn" href="#/t/${n}/quiz">Пройти тест</a>`}</div></div>`;
          const nx = $('[data-nx]', box); if (nx) nx.onclick = () => { k++; draw(); }; return;
        }
        const q = c.steps[s], ord = shuffle(q.options.map((_, i) => i)); let first = true;
        $('.body', box).innerHTML = `<div class="qcard"><div style="font:700 .8rem var(--head);letter-spacing:.2em;color:var(--muted);margin-bottom:12px">ШАГ ${s + 1} ИЗ ${c.steps.length}</div><h3>${esc(q.q)}</h3>
          ${ord.map((i, j) => `<button class="opt" data-i="${i}"><i>${'АБВГД'[j]}</i><span>${esc(q.options[i])}</span></button>`).join('')}<div class="slot"></div></div>`;
        $$('.opt', box).forEach((b) => b.onclick = () => {
          if (+b.dataset.i === q.answer) {
            if (first) good++; b.classList.add('ok'); $$('.opt', box).forEach((o) => { o.disabled = true; });
            $('.slot', box).innerHTML = `<div class="expl"><b>Верно.</b> ${esc(q.explain)}</div><div class="qfoot"><span></span><button class="btn" data-go>${s === c.steps.length - 1 ? 'Итог' : 'Дальше →'}</button></div>`;
            $('[data-go]', box).onclick = () => { s++; step(); };
          } else {
            first = false; b.classList.add('bad'); b.disabled = true;
            $('.slot', box).innerHTML = `<div class="expl"><b>Неверно.</b> Попробуйте ещё раз или загляните в источник.<div style="margin-top:10px">${srcLink(q)}</div></div>`;
          }
        });
      };
      box.innerHTML = `<div class="tabs">${T.cases.map((x, j) => `<button class="pill ${j === k ? 'on' : ''}" data-c="${j}">${esc(x.title)}</button>`).join('')}</div>
        <div class="case-text"><b>Ситуация ${k + 1}</b>${esc(c.text)}</div><div class="body"></div>`;
      $$('[data-c]', box).forEach((b) => b.onclick = () => { k = +b.dataset.c; draw(); });
      step();
    };
    draw();
  }

  /* ---------- тренажёр СЛР ---------- */
  // Шаги — из оценочного листа (чек-листа) базовой СЛР, материал s064.
  const CPR = [
    ['Безопасность и сознание', [['Убедиться в отсутствии опасности для себя и пострадавшего', 'сказать'], ['Осторожно встряхнуть пострадавшего за плечи', 'выполнить'], ['Громко обратиться к нему: «Вам нужна помощь?»', 'сказать'], ['Призвать на помощь: «Помогите, человеку плохо!»', 'сказать']]],
    ['Открыть дыхательные пути', [['Ладонь одной руки положить на лоб пострадавшего', 'выполнить'], ['Подхватить нижнюю челюсть пострадавшего двумя пальцами другой руки', 'выполнить'], ['Запрокинуть голову пострадавшего, освобождая дыхательные пути', 'выполнить']]],
    ['Определить признаки жизни', [['Приблизить ухо к губам пострадавшего', 'выполнить / сказать'], ['Глазами наблюдать экскурсию грудной клетки пострадавшего', 'выполнить'], ['Считать вслух до 10-ти', 'сказать']]],
    ['Вызвать специалистов (СМП) по алгоритму', [['Факт вызова бригады', 'сказать'], ['Координаты места происшествия', 'сказать'], ['Количество пострадавших', 'сказать'], ['Пол', 'сказать'], ['Примерный возраст', 'сказать'], ['Состояние пострадавшего', 'сказать'], ['Предположительная причина состояния', 'сказать'], ['Объём Вашей помощи', 'сказать']]],
    ['Подготовка к компрессиям грудной клетки', [['Встать на колени сбоку от пострадавшего лицом к нему', 'выполнить'], ['Освободить грудную клетку пострадавшего от одежды', 'выполнить'], ['Основание ладони одной руки положить на центр грудной клетки пострадавшего', 'выполнить'], ['Вторую ладонь положить на первую, соединив пальцы обеих рук в замок', 'выполнить']]],
    ['Компрессии грудной клетки', [['Выполнить 30 компрессий подряд', 'выполнить'], ['Руки вертикальны', 'выполнить'], ['Руки не сгибаются в локтях', 'выполнить'], ['Пальцы верхней кисти оттягивают вверх пальцы нижней', 'выполнить'], ['Компрессии отсчитываются вслух', 'сказать']]],
    ['Искусственная вентиляция лёгких', [['Защита себя: использовать устройство-маску полиэтиленовую с обратным клапаном для ИВЛ', 'выполнить'], ['Ладонь одной руки положить на лоб пострадавшего', 'выполнить'], ['1-ым и 2-ым пальцами этой руки зажать нос пострадавшему', 'выполнить'], ['Подхватить нижнюю челюсть пострадавшего двумя пальцами другой руки', 'выполнить'], ['Запрокинуть голову пострадавшего, освобождая дыхательные пути, набрать воздух в лёгкие', 'выполнить'], ['Обхватить губы пострадавшего своими губами', 'выполнить'], ['Произвести выдох в пострадавшего', 'выполнить'], ['Освободить губы пострадавшего на 1–2 секунды', 'выполнить'], ['Повторить выдох в пострадавшего', 'выполнить']]],
    ['Критерии выполнения базовой СЛР', [['Глубина компрессий: грудная клетка продавливается на 5–6 см', 'выполнить'], ['Полное высвобождение рук между компрессиями', 'выполнить'], ['Частота компрессий составляет 100–120 в минуту', 'выполнить'], ['Базовая СЛР продолжалась циклично: 2 цикла подряд, 1 цикл — 30:2', 'оценить']]],
  ];
  function cpr() {
    let nItem = 0;
    app.innerHTML = nav(1) + `<div class="wrap" style="padding-top:34px"><a class="rhead crumb" style="text-decoration:none;color:var(--muted);font:500 .8rem var(--head);letter-spacing:.2em;text-transform:uppercase" href="#/m/1">← Лекция 1. СЛР</a>
      <h1 style="font-size:clamp(2rem,4.4vw,3.6rem);margin:8px 0 10px">Тренажёр базовой СЛР</h1>
      <p style="max-width:50em;margin:0 0 24px">Включите метроном и нажимайте на грудную клетку (или клавишу «Пробел») в такт: 30 компрессий с частотой 100–120 в минуту, затем 2 вдоха. Справа — чек-лист аккредитационного экзамена: отмечайте шаги по мере выполнения.</p>
      <div class="cpr"><div><div class="cpr-stage" id="stg">
        <svg viewBox="0 0 420 300" role="img" aria-label="Компрессии грудной клетки" style="cursor:pointer;touch-action:manipulation">
          <ellipse cx="210" cy="270" rx="190" ry="16" fill="rgba(0,0,0,.35)"/>
          <rect x="24" y="206" width="372" height="60" rx="30" fill="#FADBA9"/><circle cx="60" cy="214" r="36" fill="#FFB7A5"/>
          <path class="chest" d="M120 236c0-56 40-82 96-82s96 26 96 82Z" fill="#FFF6E1"/>
          <g class="hands"><path d="M196 20h28v96h-28z" fill="#EE3F17"/><path d="M176 112h68a14 14 0 0 1 14 14v10a14 14 0 0 1-14 14h-68a14 14 0 0 1-14-14v-10a14 14 0 0 1 14-14Z" fill="#FFB7A5" stroke="#3A0B08" stroke-width="3"/>
          <path d="M184 112v38M204 112v38M224 112v38" stroke="#3A0B08" stroke-width="2.5"/></g>
        </svg>
        <div class="bpm" id="bpm">—<small>ВАША ЧАСТОТА, В МИНУТУ</small></div>
        <div class="cycle" id="cyc">${'<i></i>'.repeat(30)}<i class="br"></i><i class="br"></i></div>
        <div id="msg" style="min-height:3em">Нажмите на грудную клетку, чтобы начать цикл.</div>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px"><button class="btn red" id="metro">▶ Метроном 110/мин</button><button class="btn ghost" id="breath" style="color:var(--cream)">Вдох</button><button class="btn ghost" id="reset" style="color:var(--cream)">Сброс</button></div>
        <div style="margin-top:12px;opacity:.8;font-size:.86rem">Циклов 30:2 выполнено: <b id="cycles">0</b></div></div>
        <p class="srcnote">Параметры — из чек-листа базовой СЛР: глубина 5–6 см, частота 100–120 в минуту, цикл 30:2. <a href="#/d/s064">Открыть чек-лист</a> · <a href="#/d/s052">Смотреть видео</a></p></div>
      <div class="check">${CPR.map((g) => `<h4>${g[0]}</h4>` + g[1].map((s) => `<label><input type="checkbox"><span>${++nItem}. ${esc(s[0])}<em>${s[1]}</em></span></label>`).join('')).join('')}
        <div class="expl" id="chk" style="margin-top:14px">Отмечено 0 из ${nItem}</div></div></div></div>${footer()}`;
    const stg = $('#stg'), bpm = $('#bpm'), dots = $$('#cyc i'), msg = $('#msg');
    let taps = [], count = 0, breaths = 0, cycles = 0, ac = null, timer = null;
    const click = (hi) => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = hi ? 1200 : 880; g.gain.setValueAtTime(0.25, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.07); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.08); } catch (e) { /* звук недоступен */ } };
    const paint = () => dots.forEach((d, i) => d.classList.toggle('on', i < count || (i >= 30 && i - 30 < breaths)));
    const push = () => {
      if (count >= 30) { msg.textContent = '30 компрессий выполнено — теперь 2 вдоха (кнопка «Вдох»).'; return; }
      stg.classList.add('push'); setTimeout(() => stg.classList.remove('push'), 110);
      const t = performance.now(); taps.push(t); taps = taps.filter((x) => t - x < 4000); count++;
      if (taps.length > 3) {
        const r = Math.round(60000 * (taps.length - 1) / (t - taps[0]));
        bpm.firstChild.nodeValue = r; bpm.className = 'bpm ' + (r >= 100 && r <= 120 ? 'good' : 'badr');
        msg.textContent = r < 100 ? 'Слишком медленно — ускорьтесь до 100–120 в минуту.' : r > 120 ? 'Слишком быстро — замедлитесь до 100–120 в минуту.' : 'Отличный ритм! Считайте вслух.';
      }
      if (count === 30) msg.textContent = '30 компрессий выполнено — теперь 2 вдоха (кнопка «Вдох»).';
      paint();
    };
    const breath = () => {
      if (count < 30) { msg.textContent = 'Сначала 30 компрессий подряд.'; return; }
      breaths++; click(true); paint();
      if (breaths === 2) { cycles++; $('#cycles').textContent = cycles; msg.textContent = `Цикл ${cycles} завершён. Продолжайте: снова 30 компрессий.`; setTimeout(() => { count = 0; breaths = 0; taps = []; paint(); }, 700); }
      else msg.textContent = 'Первый вдох. Освободите губы на 1–2 секунды и повторите выдох.';
    };
    $('svg', stg).addEventListener('pointerdown', push);
    $('#breath').onclick = breath;
    $('#reset').onclick = () => { count = breaths = cycles = 0; taps = []; $('#cycles').textContent = 0; bpm.firstChild.nodeValue = '—'; bpm.className = 'bpm'; msg.textContent = 'Нажмите на грудную клетку, чтобы начать цикл.'; paint(); };
    $('#metro').onclick = (e) => { if (timer) { clearInterval(timer); timer = null; e.target.textContent = '▶ Метроном 110/мин'; } else { click(); timer = setInterval(click, 60000 / 110); e.target.textContent = '■ Остановить метроном'; } };
    const key = (e) => { if (e.code === 'Space' && !/INPUT|BUTTON|A/.test(document.activeElement.tagName)) { e.preventDefault(); push(); } };
    document.addEventListener('keydown', key);
    $('.check').addEventListener('change', () => { const n = $$('.check input:checked').length; $('#chk').innerHTML = n === nItem ? '<b>Чек-лист выполнен полностью!</b>' : `Отмечено ${n} из ${nItem}`; });
    App.cleanup.push(() => { document.removeEventListener('keydown', key); clearInterval(timer); if (ac) ac.close(); });
  }

  /* ---------- шкала комы Глазго ---------- */
  const GCS = [
    ['Открывание глаз', [[4, 'Спонтанное'], [3, 'На обращённую речь'], [2, 'На болевой раздражитель'], [1, 'Отсутствует']]],
    ['Речевая реакция', [[5, 'Ориентированная, быстрый и правильный ответ'], [4, 'Спутанная речь'], [3, 'Отдельные непонятные слова'], [2, 'Нечленораздельные звуки'], [1, 'Отсутствует']]],
    ['Двигательная реакция', [[6, 'Выполняет команды'], [5, 'Целенаправленная на болевой раздражитель (локализует боль)'], [4, 'Нецеленаправленная: отдёргивание конечности'], [3, 'Патологическое сгибание'], [2, 'Патологическое разгибание'], [1, 'Отсутствует']]],
  ];
  const LEVEL = [[15, 'Ясное сознание', 'Полное сохранение сознания, активное бодрствование, адекватная реакция на окружающую обстановку, полная ориентация.'],
    [13, 'Умеренное оглушение', 'Умеренная сонливость, частичная дезориентация, задержка ответов на вопросы, замедленное выполнение команд.'],
    [11, 'Глубокое оглушение', 'Глубокая сонливость, дезориентация, затруднение речевого контакта, односложные ответы на повторные вопросы.'],
    [9, 'Сопор', 'Выключение сознания с отсутствием словесного контакта при сохранении целенаправленных защитных движений.'],
    [7, 'Умеренная кома (I)', 'Невозможность разбудить, хаотичные некоординированные защитные движения на болевые раздражители, глаза не открывает.'],
    [5, 'Глубокая кома (II)', 'Нельзя разбудить, отсутствие защитных движений, нарушение мышечного тонуса, отсутствие акта глотания.'],
    [3, 'Запредельная (терминальная) кома (III)', 'Агональное состояние, атония, арефлексия, зрачки широкие, реакция на свет отсутствует.']];
  function gcs() {
    const v = [4, 5, 6];
    app.innerHTML = nav(4) + `<div class="wrap" style="padding-top:34px"><a class="rhead crumb" style="text-decoration:none;color:var(--muted);font:500 .8rem var(--head);letter-spacing:.2em;text-transform:uppercase" href="#/m/4">← Лекция 4. Комы</a>
      <h1 style="font-size:clamp(2rem,4.4vw,3.6rem);margin:8px 0 10px">Шкала комы Глазго</h1>
      <p style="max-width:50em;margin:0 0 24px">Три группы признаков — открывание глаз, речевые и двигательные реакции. Оценка от 3 до 15 баллов; при коме — не больше 8 баллов.</p>
      <div class="two"><div>${GCS.map((g, i) => `<div class="gcs-g"><h4>${g[0]}</h4>${g[1].map((o) => `<button data-g="${i}" data-v="${o[0]}" class="${o[0] === v[i] ? 'on' : ''}"><b>${o[0]}</b><span>${o[1]}</span></button>`).join('')}</div>`).join('')}</div>
      <div class="sticky-res"><span style="font:500 .8rem var(--head);letter-spacing:.2em">СУММА БАЛЛОВ</span><b id="sum">15</b><h3 id="lvl"></h3><p id="dsc" style="margin:0"></p>
        <p style="font-size:.82rem;opacity:.85;margin:16px 0 0">Баллы шкалы — стандартная шкала Глазго; описания степеней — классификация А. И. Коновалова из лекции 4. <a href="#/d/s004">Читать лекцию</a></p></div></div></div>${footer()}`;
    const upd = () => { const s = v[0] + v[1] + v[2], L = LEVEL.find((l) => s >= l[0]); $('#sum').textContent = s; $('#lvl').textContent = L[1]; $('#dsc').textContent = L[2]; };
    app.onclick = (e) => { const b = e.target.closest('[data-g]'); if (!b) return; v[+b.dataset.g] = +b.dataset.v; $$(`[data-g="${b.dataset.g}"]`).forEach((x) => x.classList.toggle('on', x === b)); upd(); };
    App.cleanup.push(() => { app.onclick = null; }); upd();
  }

  /* ---------- шоковый индекс ---------- */
  function shock() {
    app.innerHTML = nav(2) + `<div class="wrap" style="padding-top:34px"><a class="rhead crumb" style="text-decoration:none;color:var(--muted);font:500 .8rem var(--head);letter-spacing:.2em;text-transform:uppercase" href="#/m/2">← Лекция 2. Сердце и шок</a>
      <h1 style="font-size:clamp(2rem,4.4vw,3.6rem);margin:8px 0 10px">Шоковый индекс Альговера</h1>
      <p style="max-width:50em;margin:0 0 24px">Отношение частоты пульса к систолическому артериальному давлению. У здорового человека: 60 / 120 = 0,5.</p>
      <div class="two"><div><div class="range"><label>Пульс, уд/мин <output id="po">60</output></label><input type="range" id="p" min="30" max="200" value="60"></div>
        <div class="range"><label>Систолическое АД, мм рт. ст. <output id="so">120</output></label><input type="range" id="s" min="30" max="220" value="120"></div>
        <div class="range"><b>Как меняется индекс при шоке (по лекции)</b><div class="tbl" style="margin:12px 0 0"><table>
          <tr><td>Состояние</td><td>АД</td><td>Пульс</td><td>Индекс</td></tr><tr><td>Норма</td><td>120</td><td>60</td><td>0,5</td></tr>
          <tr><td>Шок III степени (тяжёлый)</td><td>60</td><td>120, нитевидный</td><td>2,0</td></tr></table></div></div></div>
      <div class="sticky-res"><span style="font:500 .8rem var(--head);letter-spacing:.2em">ШОКОВЫЙ ИНДЕКС</span><b id="ix">0,5</b><div class="gauge"><i id="gi"></i></div><h3 id="iv"></h3>
        <p style="font-size:.82rem;opacity:.85;margin:16px 0 0">Чем выше индекс, тем тяжелее шок и больше дефицит ОЦК. Степени шока подробно — в материале <a href="#/d/s027">Лекция «Шок»</a>.</p></div></div></div>${footer()}`;
    const upd = () => { const p = +$('#p').value, s = +$('#s').value, ix = p / s; $('#po').textContent = p; $('#so').textContent = s; $('#ix').textContent = ix.toFixed(2).replace('.', ',');
      $('#gi').style.left = Math.min(100, Math.max(0, (ix - 0.3) / 1.9 * 100)) + '%';
      $('#iv').textContent = ix <= 0.6 ? 'В пределах нормы' : ix < 1 ? 'Выше нормы — наблюдайте' : ix < 1.5 ? 'Признаки шока' : ix < 2 ? 'Выраженный шок' : 'Тяжёлый шок'; };
    $('#p').oninput = $('#s').oninput = upd; upd();
  }

  window.Train = {
    open(n, kind) {
      const T = C.trainers[n]; if (!T || !mod(n)) { location.hash = '#/'; return; }
      const box = shell(n, kind);
      ({ quiz, cards, match, order, cases }[kind] || quiz)(n, T, box);
    },
    tool(name) { ({ cpr, gcs, shock }[name] || cpr)(); },
  };
})();
