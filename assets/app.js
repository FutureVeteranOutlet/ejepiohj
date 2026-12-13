/* Реаниматология — статический учебный сайт. Маршруты: #/, #/m/N, #/d/ID[/N], #/t/N/kind, #/tool/name, #/lib */
(function () {
  'use strict';
  const C = window.COURSE;
  const app = document.getElementById('app');
  const overlay = document.getElementById('overlay');
  const bar = document.getElementById('bar');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = (q, el) => (el || document).querySelector(q);
  const $$ = (q, el) => [...(el || document).querySelectorAll(q)];
  const byId = Object.fromEntries(C.docs.map((d) => [d.id, d]));
  const mod = (n) => C.modules.find((m) => m.n === +n);
  const plural = (n, a, b, c) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);

  /* ---------- сохранение прогресса ---------- */
  const KEY = 'reanim.v1';
  let st = { read: {}, quiz: {}, cards: {}, fs: 1, done: {} };
  try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* хранилище недоступно */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* игнорируем */ } };

  const I = {
    pulse: '<svg viewBox="0 0 24 24"><path d="M2 13h4l2-6 4 12 3-9 2 3h5"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
    book: '<svg viewBox="0 0 24 24"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21a2 2 0 0 0 2 2h13M8 8h7M8 12h5"/></svg>',
    text: '<svg viewBox="0 0 24 24"><path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h8M9 17h6"/></svg>',
    slides: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M12 17v4M8 21h8M10 8l5 2.5-5 2.5z"/></svg>',
    scan: '<svg viewBox="0 0 24 24"><path d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4M3 12h18"/></svg>',
    video: '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-3v10l-6-3z"/></svg>',
    algo: '<svg viewBox="0 0 24 24"><path d="M9 6h12M9 12h12M9 18h12"/><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/></svg>',
    tests: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01"/></svg>',
    practice: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.400-7 10-7 10z"/><path d="M8 11h2l1-2 2 4 1-2h2"/></svg>',
    cards: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 6V4h14v14h-4"/></svg>',
    link: '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/></svg>',
    brain: '<svg viewBox="0 0 24 24"><path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 0V7a3 3 0 0 0-3-3zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 0"/></svg>',
    drop: '<svg viewBox="0 0 24 24"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 4v12m0 0-5-5m5 5 5-5M5 20h14"/></svg>',
  };
  const catIcon = { lecture: 'book', text: 'text', slides: 'slides', scan: 'scan', algo: 'algo', practice: 'practice', tests: 'tests', video: 'video', textbook: 'book', master: 'pulse' };

  const docMeta = (d) => d.type === 'slides' ? plural(d.count, 'слайд', 'слайда', 'слайдов')
    : d.type === 'video' ? 'видео · MP4'
      : (d.pages ? plural(d.pages, 'страница', 'страницы', 'страниц') + ' · ' : '') + '≈ ' + plural(d.mins, 'минута', 'минуты', 'минут') + ' чтения';
  const modDocs = (n) => C.docs.filter((d) => d.m === +n && !d.master);
  /* суперлекция: части и главы в порядке чтения */
  const MP = C.master || [], MAS = C.docs.filter((d) => d.master);
  const partDocs = (n) => MAS.filter((d) => d.part === +n);
  const masterProgress = (ds) => ds.length ? Math.round(100 * ds.filter((d) => st.read[d.id]).length / ds.length) : 0;
  const modProgress = (n) => { const ds = modDocs(n); return Math.round(100 * ds.filter((d) => st.read[d.id]).length / ds.length); };

  function nav(active) {
    return `<header class="nav"><div class="wrap">
      <a class="logo" href="#/"><i>${I.pulse}</i><span>Реаниматология</span></a>
      <nav>${MAS.length ? `<a href="#/s" class="${active === 's' ? 'on' : ''}">Суперлекция</a>` : ''}${C.modules.map((m) => `<a href="#/m/${m.n}" class="${active === m.n ? 'on' : ''}">${m.n}. ${esc(m.short)}</a>`).join('')}
        <a href="#/lib" class="${active === 'lib' ? 'on' : ''}">Материалы</a></nav>
      <button class="ico" data-act="search" aria-label="Поиск по курсу" title="Поиск ( / )">${I.search}</button>
    </div></header>`;
  }
  const footer = () => `<footer><div class="wrap"><div><a class="logo" href="#/"><i>${I.pulse}</i><span>Реаниматология</span></a></div>
    <p class="made">сделано с <svg class="heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-10-9.3C.3 8.300 2 4 6 4c2.200 0 3.600 1.200 6 3.500C14.400 5.200 15.800 4 18 4c4 0 5.700 4.300 4 7.700C19.500 16.400 12 21 12 21z"/></svg> для студентов СБМК</p>
    <p class="credit">made by qu0tas. contact on discord qu0tas_</p>
    <p class="freset"><button data-reset="all">Сбросить весь прогресс на сайте</button></p></div></footer>`;
  const progBox = (title, text, pct, scope, label) => `<div class="progbox"><div><b>${title} — ${pct}%</b><span>${text}</span>
    <span class="pbar"><i style="width:${pct}%"></i></span></div><button class="pill" data-reset="${scope}">${label}</button></div>`;

  /* ---------- главная ---------- */
  function heroStack() {
    const L = [
      { m: 1, y: 78, t: 'Реанимация', s: 'Лекция 1 · СЛР', side: 1, plate: '#3A0B08', rim: '#1F0403',
        art: '<rect x="-46" y="-36" width="92" height="60" rx="12" fill="#FFF6E1" stroke="#3A0B08" stroke-width="2.5"/><path class="ecg-run" d="M-38-6h16l6-16 10 34 8-26 5 8h30" fill="none" stroke="#EE3F17" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>' },
      { m: 2, y: 196, t: 'Кровообращение', s: 'Лекция 2 · сердце и шок', side: -1, plate: '#FADBA9', rim: '#E9BF80',
        art: '<path class="beat" d="M0-10C-10-28-36-18-36 4c0 20 24 32 36 44 12-12 36-24 36-44 0-22-26-32-36-14Z" fill="#EE3F17" stroke="#3A0B08" stroke-width="2.5"/>' },
      { m: 3, y: 314, t: 'Дыхание', s: 'Лекция 3 · ОДН', side: 1, plate: '#0E7A6E', rim: '#095A51',
        art: '<g class="breathe"><path d="M-8-18C-26-16-40 6-40 26c0 10 10 10 18 6 10-5 14-10 14-20Z" fill="#A6E7D8" stroke="#3A0B08" stroke-width="2.5"/><path d="M8-18C26-16 40 6 40 26c0 10-10 10-18 6-10-5-14-10-14-20Z" fill="#A6E7D8" stroke="#3A0B08" stroke-width="2.5"/></g><path d="M0-40v26M0-14l-8 8M0-14l8 8" fill="none" stroke="#3A0B08" stroke-width="3" stroke-linecap="round"/>' },
      { m: 4, y: 432, t: 'Сознание', s: 'Лекция 4 · комы', side: -1, plate: '#7A1E12', rim: '#57130B',
        art: '<path d="M-34 6C-44-4-38-22-24-22-22-36-2-40 6-30 18-40 38-30 34-14 46-8 44 12 30 14 28 26 8 28 0 20-10 30-32 24-34 6Z" fill="#FFB7A5" stroke="#3A0B08" stroke-width="2.5"/><path d="M0-30V20M-18-8q8 6 16 0M6-4q8-8 18-2M-14 10q6-6 12 0M10 10q6 4 12-2" fill="none" stroke="#3A0B08" stroke-width="2.2" stroke-linecap="round"/>' },
      { m: 5, y: 550, t: 'Яды и травмы', s: 'Лекция 5 · отравления', side: 1, plate: '#EE3F17', rim: '#B92C0A',
        art: '<path d="M-7-36v24L-28 24c-4 8 2 14 10 14h36c8 0 14-6 10-14L7-12v-24" fill="#FFF6E1" stroke="#3A0B08" stroke-width="2.5" stroke-linejoin="round"/><path d="M-19 10h38l9 14c4 8-2 14-10 14h-36c-8 0-14-6-10-14Z" fill="#FFC53D" stroke="#3A0B08" stroke-width="2.5" stroke-linejoin="round"/><path d="M-11-36h22" stroke="#3A0B08" stroke-width="3.5" stroke-linecap="round"/><circle cx="-6" cy="24" r="3.500" fill="#FFF6E1"/><circle cx="8" cy="18" r="2.500" fill="#FFF6E1"/>' },
    ];
    const wide = `<svg class="st-wide" viewBox="0 0 600 640" role="img" aria-label="Пять тем курса">${L.map((l) => {
      const px = l.side > 0 ? 428 : 0, lx1 = l.side > 0 ? 428 : 172, lx2 = l.side > 0 ? 398 : 202;
      return `<g class="layer"><ellipse cx="300" cy="${l.y + 28}" rx="112" ry="26" fill="rgba(58,11,8,.12)"/>
        <ellipse cx="300" cy="${l.y + 12}" rx="108" ry="27" fill="${l.rim}"/><ellipse cx="300" cy="${l.y + 2}" rx="108" ry="27" fill="${l.plate}"/>
        <g transform="translate(300 ${l.y - 30})">${l.art}</g></g>
        <path class="lead-line" d="M${lx1} ${l.y}H${lx2}"/><circle cx="${lx2}" cy="${l.y}" r="3.500" fill="#3A0B08"/>
        <a class="callout" href="#/m/${l.m}"><rect x="${px}" y="${l.y - 25}" width="172" height="50" rx="25"/>
          <text x="${px + 86}" y="${l.y - 3}" text-anchor="middle">${l.t}</text><text class="sm" x="${px + 86}" y="${l.y + 14}" text-anchor="middle">${l.s}</text></a>`;
    }).join('')}</svg>`;
    // phones: plates on the left, all callouts on the right so the labels stay readable
    const narrow = `<svg class="st-narrow" viewBox="0 0 420 640" role="img" aria-label="Пять тем курса">${L.map((l) => `<g class="layer"><ellipse cx="104" cy="${l.y + 28}" rx="100" ry="24" fill="rgba(58,11,8,.12)"/>
        <ellipse cx="104" cy="${l.y + 12}" rx="96" ry="25" fill="${l.rim}"/><ellipse cx="104" cy="${l.y + 2}" rx="96" ry="25" fill="${l.plate}"/>
        <g transform="translate(104 ${l.y - 30})">${l.art}</g></g>
        <path class="lead-line" d="M222 ${l.y}H190"/><circle cx="190" cy="${l.y}" r="3.500" fill="#3A0B08"/>
        <a class="callout" href="#/m/${l.m}"><rect x="222" y="${l.y - 31}" width="196" height="62" rx="31"/>
          <text x="320" y="${l.y - 4}" text-anchor="middle">${l.t}</text><text class="sm" x="320" y="${l.y + 17}" text-anchor="middle">${l.s}</text></a>`).join('')}</svg>`;
    return wide + narrow;
  }

  function home() {
    const firstDeck = C.docs.find((d) => d.id === 's011') || C.docs.find((d) => d.type === 'slides');
    const vid = C.docs.find((d) => d.type === 'video');
    const totals = { docs: C.docs.filter((d) => !d.book).length, slides: C.docs.reduce((a, d) => a + (d.count || 0), 0) };
    const next = C.docs.find((d) => d.cat === 'lecture' && !st.read[d.id]) || C.docs[0];
    const areas = ['a', 'b', 'c', 'd', 'e'], books = C.docs.filter((d) => d.book);
    app.innerHTML = `
    <div class="hero">
      <div class="hero-l">
        <div class="hero-bg">
          <svg style="left:-4%;bottom:6%;width:112%" viewBox="0 0 1000 200"><path class="ecg-run" d="M0 120h180l22-18 20 18h44l18-92 26 150 22-58h60l26-22 26 22h90l18-92 26 150 22-58h60l24-20 24 20h252"/></svg>
          <svg style="right:6%;top:16%;width:120px" viewBox="0 0 100 100"><path d="M36 6h28v30h30v28H64v30H36V64H6V36h30z"/></svg>
          <svg style="left:46%;top:34%;width:70px" viewBox="0 0 100 100"><path d="M36 6h28v30h30v28H64v30H36V64H6V36h30z"/></svg>
        </div>
        <div class="hero-top"><a class="logo" href="#/"><i>${I.pulse}</i><span>Реаниматология</span></a>
          <nav>${MAS.length ? '<a href="#/s">Суперлекция</a>' : ''}<a href="#lectures">Лекции</a><a href="#textbook">Учебник</a><a href="#trainers">Тренажёры</a><a href="#video">Видео</a><a href="#/lib">Материалы</a></nav></div>
        <h1><span>Реаниматология —</span><span>весь курс</span><span>неотложных</span><span>состояний</span></h1>
        <div class="hero-sub"><p>Пять лекций, ${totals.docs} материалов преподавателя, главы учебника, ${totals.slides} слайдов, видео и тренажёры.
          Ничего не сокращено: читайте, листайте, отрабатывайте алгоритмы и проверяйте себя перед экзаменом.</p></div>
        <div class="hero-cta">${MAS.length ? `<a class="btn" href="#/d/${(MAS.find((d) => !st.read[d.id]) || MAS[0]).id}">${MAS.some((d) => st.read[d.id]) ? 'Продолжить суперлекцию' : 'Читать суперлекцию'}</a>
          <a class="btn ghost" href="#/d/${next.id}">Лекции преподавателя</a>`
          : `<a class="btn" href="#/d/${next.id}">${Object.keys(st.read).length ? 'Продолжить обучение' : 'Начать с лекции 1'}</a>
          <a class="btn ghost" href="#/lib">Смотреть все материалы</a>`}</div>
      </div>
      <div class="hero-r">
        <div class="hero-tools"><button class="ico" data-act="search" aria-label="Поиск" title="Поиск ( / )">${I.search}</button>
          <a class="ico" href="#/tool/cpr" title="Тренажёр СЛР" aria-label="Тренажёр СЛР">${I.pulse}</a>
          <a class="ico" href="#/lib" title="Все материалы" aria-label="Все материалы">${I.book}</a>
          <a class="btn" href="#trainers">Проверить себя</a></div>
        <div class="stack">${heroStack()}</div>
      </div>
    </div>

    ${MAS.length ? `<section class="blk wrap" id="master">
      <div class="sec-h reveal"><h2>Суперлекция — главный текст курса</h2><p>Всё из лекций, учебника, пособий и презентаций собрано в один связный текст: каждая тема изложена один раз, но полностью — с рисунками учебника, слайдами и видео. Цифры-ссылки в тексте ведут к первоисточнику.</p></div>
      <div class="grid3">${MP.map((p) => { const ds = partDocs(p.n); return `<a class="card reveal" href="#/s/${p.n}"><div class="num">ЧАСТЬ ${p.n}</div><h3>${esc(p.title)}</h3><p>${esc(p.lead)}</p>
        <div class="meta"><span>${plural(ds.length, 'глава', 'главы', 'глав')}</span><span class="pbar"><i style="width:${masterProgress(ds)}%"></i></span><span>${masterProgress(ds)}%</span></div></a>`; }).join('')}</div>
    </section>` : ''}

    <section class="blk wrap" id="lectures">
      <div class="sec-h reveal"><h2>Пять лекций курса</h2><p>У каждой темы — основная лекция, дополнительные тексты, презентации, пособия, тесты и свои тренажёры.</p></div>
      <div class="bento">
        ${C.modules.map((m, i) => `<a class="card reveal" style="grid-area:${areas[i]}" href="#/m/${m.n}">
          <div class="num">ЛЕКЦИЯ ${m.n}</div><h3>${esc(m.title)}</h3><p>${esc(m.lead)}</p>
          <div class="meta"><span>${plural(modDocs(m.n).length, 'материал', 'материала', 'материалов')}</span><span class="pbar"><i style="width:${modProgress(m.n)}%"></i></span><span>${modProgress(m.n)}%</span></div></a>`).join('')}
        <a class="card solid reveal" style="grid-area:v" href="#/tool/cpr">
          <div class="num" style="color:inherit;opacity:.8">ТРЕНАЖЁР</div><h3>Сердечно-лёгочная реанимация в ритме 100–120</h3>
          <p>Метроном, счётчик цикла 30:2 и чек-лист аккредитационного экзамена.</p>
          <svg viewBox="0 0 300 220" style="margin:auto -10px -10px"><ellipse cx="150" cy="190" rx="120" ry="16" fill="rgba(58,11,8,.25)"/>
            <path class="beat" d="M150 60C128 20 70 42 70 92c0 46 54 72 80 100 26-28 80-54 80-100 0-50-58-72-80-32Z" fill="#FFF6E1"/>
            <path class="ecg-run" d="M84 104h34l12-30 20 62 16-50 10 18h42" fill="none" stroke="#EE3F17" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
        ${vid ? `<a class="card photo reveal" id="video" style="grid-area:p;background-image:url(media/video/s053.jpg)" href="#/d/${vid.id}">
          <span class="play"></span><div class="cap"><h3>Видео: алгоритм базовой СЛР</h3><p>Два ролика с демонстрацией навыка на манекене — шаг за шагом.</p></div></a>` : ''}
        <div class="card solid cta reveal" style="grid-area:cta">
          <h2>Готовы к экзамену?</h2><p>120 тестовых вопросов, 120 карточек, клинические ситуации и задания на последовательность действий — по каждой лекции.</p>
          <a class="btn" href="#trainers">Перейти к тренажёрам</a></div>
        <a class="card dark reveal" style="grid-area:img" href="#/d/s044">
          <div class="fan"><img loading="lazy" src="media/slides/s026-001.webp" alt=""><img loading="lazy" src="media/slides/s032-001.webp" alt=""><img loading="lazy" src="media/slides/s044-001.webp" alt=""></div>
          <h3>Презентации преподавателя</h3><p>${totals.slides} слайдов — листайте как в аудитории.</p></a>
      </div>
    </section>

    ${books.length ? `<section class="blk wrap" id="textbook">
      <div class="sec-h reveal"><h2>Учебник: дополнительный материал</h2><p>Главы учебника по базовой сердечно-лёгочной реанимации и уходу за пациентами в критических состояниях — полностью, с таблицами, рисунками и фотографиями страниц.</p></div>
      <div class="docs">${books.map((d) => docCard(d)).join('')}</div></section>` : ''}


    <section class="blk wrap" id="trainers">
      <div class="sec-h reveal"><h2>Тренажёры и калькуляторы</h2><p>Отработайте навыки до автоматизма. Результаты сохраняются в этом браузере.</p></div>
      <div class="grid3">
        <a class="card solid reveal" href="#/tool/cpr"><div class="tool-ico">${I.pulse}</div><h3>Тренажёр СЛР</h3><p>Держите ритм компрессий, считайте циклы 30:2 и пройдите чек-лист базовой реанимации.</p></a>
        <a class="card reveal" href="#/tool/gcs"><div class="tool-ico">${I.brain}</div><h3>Шкала комы Глазго</h3><p>Оцените открывание глаз, речь и движения — получите сумму баллов и степень угнетения сознания.</p></a>
        <a class="card reveal" href="#/tool/shock"><div class="tool-ico">${I.drop}</div><h3>Шоковый индекс Альговера</h3><p>Пульс, делённый на систолическое давление: быстро оцените тяжесть шока.</p></a>
      </div>
      <div class="grid3" style="margin-top:16px">
        ${C.modules.filter((m) => C.trainers[m.n]).map((m) => `<a class="card reveal" href="#/t/${m.n}/quiz"><div class="num">ЛЕКЦИЯ ${m.n}</div><h3>Тест: ${esc(m.short)}</h3>
          <p>${C.trainers[m.n].quiz.length} вопросов, карточки, пары, алгоритмы и клинические ситуации.</p>
          <div class="meta"><span>Лучший результат: ${st.quiz[m.n] != null ? st.quiz[m.n] + '%' : '—'}</span></div></a>`).join('')}
        <a class="card dark reveal" href="#/lib"><div class="num" style="color:var(--card2)">БИБЛИОТЕКА</div><h3>Все материалы и поиск</h3><p>Полный список текстов, презентаций, пособий и тестов. Поиск по всему курсу — клавиша «/».</p></a>
      </div>
    </section>${footer()}`;
  }

  /* ---------- страница лекции ---------- */
  function docCard(d, lead) {
    const thumb = d.type === 'slides' ? `<img class="thumb" loading="lazy" src="media/slides/${d.id}-001.webp" alt="">`
      : d.type === 'video' ? `<img class="thumb" loading="lazy" src="${d.poster}" alt="">` : `<span class="ti">${I[catIcon[d.cat]]}</span>`;
    return `<a class="doc ${st.read[d.id] ? 'done' : ''} ${lead ? 'lead' : ''}" href="#/d/${d.id}">${thumb}<span><b>${esc(d.title)}</b><small>${docMeta(d)}</small></span></a>`;
  }
  function modulePage(n) {
    const m = mod(n); if (!m) return home();
    const ds = modDocs(n), t = C.trainers[n];
    const chips = t ? t.keyNumbers.map((k) => `<span class="chip"><b>${esc(k.value)}</b><span>${esc(k.label)}</span></span>`).join('') : '';
    const lec = ds.find((d) => d.cat === 'lecture'), pd = partDocs(n);
    app.innerHTML = nav(m.n) + `<div class="mhead"><div class="wrap"><div class="crumb">Лекция ${m.n} из ${C.modules.length}</div>
      <h1>${esc(m.title)}</h1><p>${esc(m.lead)}</p>
      <div class="hero-cta" style="margin:0">${pd.length ? `<a class="btn" href="#/s/${m.n}">Суперлекция по теме</a>` : ''}<a class="btn ${pd.length ? 'ghost' : ''}" href="#/d/${lec.id}">Читать лекцию</a>${t ? `<a class="btn ghost" href="#/t/${n}/quiz">Пройти тест</a><a class="btn ghost" href="#/t/${n}/cards">Карточки</a>` : ''}</div>
      <div class="big">${m.n}</div></div></div>
      <div class="wrap">${chips ? `<div class="ticker" aria-label="Ключевые цифры лекции"><div>${chips}${chips}</div></div>` : ''}
      ${pd.length ? `<div class="cat-h reveal"><h2>Суперлекция</h2><span>главный текст темы: всё из материалов ниже в одном месте · ${pd.length}</span></div>
        <div class="docs">${pd.map((d) => docCard(d)).join('')}</div>` : ''}
      ${C.cats.map((c) => { const list = ds.filter((d) => d.cat === c.id); return list.length ? `<div class="cat-h reveal"><h2>${esc(c.title)}</h2><span>${esc(c.hint)} · ${list.length}</span></div>
        <div class="docs">${list.map((d, i) => docCard(d, c.id === 'lecture' && i === 0)).join('')}</div>` : ''; }).join('')}
      ${t ? `<div class="cat-h reveal"><h2>Проверь себя</h2><span>интерактивные задания по лекции</span></div><div class="grid4">
        ${[['quiz', 'Тест', t.quiz.length + ' вопроса с разбором', 'tests'], ['cards', 'Карточки', t.flashcards.length + ' терминов и фактов', 'cards'], ['match', 'Найди пару', 'термин ↔ определение', 'link'],
        ['order', 'Алгоритм', 'расставьте шаги по порядку', 'algo'], ['cases', 'Ситуации', 'клинические задачи', 'practice']].map((x) =>
        `<a class="card reveal" href="#/t/${n}/${x[0]}"><div class="tool-ico">${I[x[3]]}</div><h3>${x[1]}</h3><p>${x[2]}</p></a>`).join('')}</div>` : ''}
      ${progBox(`Прогресс лекции ${m.n}`, `Прочитано ${ds.filter((d) => st.read[d.id]).length} из ${plural(ds.length, 'материала', 'материалов', 'материалов')}${t ? ' · лучший результат теста: ' + (st.quiz[n] != null ? st.quiz[n] + '%' : '—') : ''}`, modProgress(n), `module:${m.n}`, 'Сбросить прогресс лекции')}
      <div class="rfoot">${mod(+n - 1) ? `<a class="btn ghost" href="#/m/${+n - 1}">← Лекция ${+n - 1}</a>` : '<span></span>'}${mod(+n + 1) ? `<a class="btn" href="#/m/${+n + 1}">Лекция ${+n + 1}: ${esc(mod(+n + 1).short)} →</a>` : ''}</div>
      </div>${footer()}`;
  }
  function masterPage(partN) {
    if (!MAS.length) return home();
    let k = 0;
    const mins = MAS.reduce((a, d) => a + d.mins, 0);
    app.innerHTML = nav('s') + `<div class="mhead"><div class="wrap"><div class="crumb">Главный текст курса</div>
      <h1>Суперлекция</h1><p>Единый текст по всему курсу реаниматологии: в нём объединена информация лекций преподавателя, учебника, методических пособий и презентаций. Каждая тема изложена один раз и полностью, с рисунками, слайдами и видео; цифры-ссылки ведут к первоисточнику. Сами лекции, учебник и презентации остаются в разделах лекций.</p>
      <div class="hero-cta" style="margin:0"><a class="btn" href="#/d/${(MAS.find((d) => !st.read[d.id]) || MAS[0]).id}">${MAS.some((d) => st.read[d.id]) ? 'Продолжить чтение' : 'Начать с первой главы'}</a></div>
      <div class="big">Σ</div></div></div>
      <div class="wrap"><p class="mstat">${plural(MP.length, 'часть', 'части', 'частей')} · ${plural(MAS.length, 'глава', 'главы', 'глав')} · ≈ ${plural(Math.round(mins / 60), 'час', 'часа', 'часов')} чтения</p>
      ${MP.map((p) => { const ds = partDocs(p.n); return `<div class="cat-h reveal" id="part${p.n}"><h2>Часть ${p.n}. ${esc(p.title)}</h2><span>${esc(p.lead)} · прочитано ${masterProgress(ds)}%</span></div>
        <div class="docs chapters">${ds.map((d) => `<a class="doc ${st.read[d.id] ? 'done' : ''}" href="#/d/${d.id}"><span class="ti chn">${++k}</span><span><b>${esc(d.title)}</b><small>${esc(d.about || '')}</small><small>${docMeta(d)}</small></span></a>`).join('')}</div>`; }).join('')}
      ${progBox('Прогресс суперлекции', `Прочитано ${MAS.filter((d) => st.read[d.id]).length} из ${plural(MAS.length, 'главы', 'глав', 'глав')}`, masterProgress(MAS), 'master', 'Сбросить прогресс суперлекции')}
      </div>${footer()}`;
    if (partN && $('#part' + partN)) setTimeout(() => $('#part' + partN).scrollIntoView({ block: 'start', behavior: 'instant' }), 60);
  }
  function library() {
    app.innerHTML = nav('lib') + `<div class="wrap"><div class="sec-h" style="margin-top:40px"><h2>Все материалы курса</h2>
      <p>${plural(C.docs.length, 'материал', 'материала', 'материалов')}. Прочитано: ${Object.keys(st.read).length}. <button class="pill" data-act="search">${'Поиск по текстам'}</button></p></div>
      ${MAS.length ? `<div class="cat-h"><h2>Суперлекция</h2><span>главный текст курса · <a href="#/s">оглавление</a></span></div><div class="docs">${MAS.map((d) => docCard(d)).join('')}</div>` : ''}
      ${C.modules.map((m) => `<div class="cat-h"><h2>${m.n}. ${esc(m.title)}</h2></div><div class="docs">${modDocs(m.n).map((d) => docCard(d)).join('')}</div>`).join('')}
      ${progBox('Прогресс по всему курсу', `Прочитано ${Object.keys(st.read).length} из ${plural(C.docs.length, 'материала', 'материалов', 'материалов')} · пройдено тестов: ${Object.keys(st.quiz).length} из ${Object.keys(C.trainers).length}`, Math.round(100 * Object.keys(st.read).length / C.docs.length), 'all', 'Сбросить весь прогресс')}</div>${footer()}`;
  }

  /* ---------- загрузка документа ---------- */
  const cache = {};
  function loadDoc(id) {
    if (cache[id]) return Promise.resolve(cache[id]);
    return new Promise((res, rej) => {
      window.__DOC = (d) => { cache[d.id] = d; };
      const s = document.createElement('script');
      s.src = `data/docs/${id}.js`; s.onload = () => (cache[id] ? res(cache[id]) : rej()); s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  const neighbours = (d) => { const l = d.master ? MAS : modDocs(d.m), i = l.indexOf(d); return [l[i - 1], l[i + 1]]; };
  const docMod = (d) => d.master ? { n: 's' } : mod(d.m);
  const origLink = (d) => !d.orig ? '' : `<a class="pill" href="${encodeURI(d.orig)}" download title="${esc(d.file)}">${'Скачать оригинал'} (.${d.ext})</a>`;
  const docFoot = (d) => { const [p, nx] = neighbours(d); return `<div class="rfoot">${p ? `<a class="doc" href="#/d/${p.id}"><span><small>← ${d.master ? 'Предыдущая глава' : 'Предыдущий материал'}</small><b>${esc(p.title)}</b></span></a>` : ''}
    ${nx ? `<a class="doc" href="#/d/${nx.id}"><span><small>${d.master ? 'Следующая глава' : 'Следующий материал'} →</small><b>${esc(nx.title)}</b></span></a>` : d.master ? '<a class="doc" href="#/s"><span><small>Это последняя глава</small><b>К оглавлению суперлекции</b></span></a>' : `<a class="doc" href="#/m/${d.m}"><span><small>Материалы лекции закончились</small><b>К списку лекции ${d.m}</b></span></a>`}</div>`; };
  const markRead = (d, v) => { if (v) st.read[d.id] = 1; else delete st.read[d.id]; save(); };

  function docPage(id, pos) {
    const d = byId[id]; if (!d) return home();
    const m = docMod(d), part = d.master && MP.find((p) => p.n === d.part);
    const head = d.master ? `<a class="crumb" href="#/s/${d.part}">← Суперлекция · часть ${d.part}. ${esc(part.title)}</a><h1>${esc(d.title)}</h1>`
      : `<a class="crumb" href="#/m/${m.n}">← Лекция ${m.n}. ${esc(m.short)}</a><h1>${esc(d.title)}</h1>`;
    if (d.type === 'video') {
      app.innerHTML = nav(m.n) + `<div class="wrap deck"><div class="rhead">${head}</div>
        <div class="stage" style="aspect-ratio:16/10"><video controls playsinline preload="metadata" poster="${d.poster}" src="${d.src}" style="width:100%;height:100%"></video></div>
        <div class="deck-bar">${origLink(d)}<a class="pill" href="#/tool/cpr">Открыть тренажёр СЛР</a><a class="pill" href="#/d/s064">Чек-лист базовой СЛР</a></div>${docFoot(d)}</div>${footer()}`;
      $('video', app).addEventListener('ended', () => markRead(d, 1));
      return;
    }
    app.innerHTML = nav(m.n) + `<div class="wrap"><div class="empty">Загружаем материал…</div></div>`;
    loadDoc(id).then((doc) => { if (location.hash.split('/')[2] !== id) return; d.type === 'slides' ? deck(d, doc, head, +pos || 0) : reader(d, doc, head, pos); })
      .catch(() => { app.innerHTML = nav(m.n) + `<div class="wrap"><div class="empty">Не удалось загрузить материал. Обновите страницу.</div></div>`; });
  }

  function reader(d, doc, head, pos) {
    const m = docMod(d), secs = doc.sections;
    const toc = secs.map((s, i) => s.t ? `<a href="#/d/${d.id}/${i}" data-i="${i}">${esc(s.t)}</a>` : '').join('');
    app.innerHTML = nav(m.n) + `<div class="wrap reader">
      <aside class="toc">${toc ? `<h4>Содержание</h4>${toc}` : `<h4>О материале</h4><p style="font-size:.88rem;margin:0">${docMeta(d)}</p>`}</aside>
      <article><div class="rhead">${head}</div>
        <div class="rtools"><span>${docMeta(d)}</span><span class="sp"></span>
          <button class="pill" data-fs="-1" aria-label="Уменьшить шрифт">A−</button><button class="pill" data-fs="1" aria-label="Увеличить шрифт">A+</button>
          ${origLink(d)}<button class="pill ${st.read[d.id] ? 'on' : ''}" data-read>${st.read[d.id] ? '✓ Прочитано' : 'Отметить прочитанным'}</button></div>
        ${d.master ? '<p class="prose callout" style="background:var(--mint);border-left:5px solid var(--teal);padding:14px 18px;border-radius:0 16px 16px 0;margin-bottom:24px">Глава суперлекции: здесь объединено всё, что есть по теме в лекциях, учебнике, пособиях и презентациях курса. Маленькие цифры в тексте открывают то место первоисточника, откуда взят фрагмент. Если источники расходятся, это отмечено отдельно.</p>'
          : d.book ? `<p class="prose callout" style="background:var(--mint);border-left:5px solid var(--teal);padding:14px 18px;border-radius:0 16px 16px 0;margin-bottom:24px">Дополнительный материал из учебника: страницы ${d.range} по фотографиям, текст приведён полностью. У каждого номера страницы есть кнопка «показать оригинал» — сверяйте таблицы и рисунки с фотографией страницы. Нажмите на рисунок, чтобы открыть страницу целиком.</p>`
          : d.type === 'scan' ? '<p class="prose callout" style="background:var(--mint);border-left:5px solid var(--teal);padding:14px 18px;border-radius:0 16px 16px 0;margin-bottom:24px">Текст распознан со сканов пособия. Таблицы и схемы смотрите в оригинале — нажмите «показать оригинал» у номера страницы.</p>' : ''}
        <div class="prose">${secs.map((s, i) => `<section id="sec${i}">${s.t ? `<h2>${esc(s.t)}</h2>` : ''}${s.h}</section>`).join('')}</div>
        ${docFoot(d)}</article></div>${footer()}`;
    document.documentElement.style.setProperty('--fs', st.fs);
    const prose = $('.prose', app);
    if (App.hl) highlight(prose, App.hl);
    const hit = App.at && pos != null && $$('#sec' + pos + ' :is(p,li,tr)', app).find((el) => el.textContent.replace(/\s+/g, ' ').includes(App.at));
    // Дважды: разделы с content-visibility меняют высоту после первой прокрутки
    const jump = (el, block) => [60, 450].forEach((ms) => setTimeout(() => el.isConnected && el.scrollIntoView({ block, behavior: 'instant' }), ms));
    if (hit) { hit.classList.add('src-hit'); jump(hit, 'center'); }
    else if (pos != null && $('#sec' + pos)) jump($('#sec' + pos + ' mark') || $('#sec' + pos), 'start');
    const links = $$('.toc a', app);
    if (links.length) {
      const io = new IntersectionObserver((es) => es.forEach((e) => {
        if (!e.isIntersecting) return;
        links.forEach((a) => a.classList.toggle('on', 'sec' + a.dataset.i === e.target.id));
        const on = $('.toc a.on', app), box = on && on.parentNode; if (on) box.scrollTop = on.offsetTop - box.offsetTop - box.clientHeight / 2;
      }), { rootMargin: '-80px 0px -75% 0px' });
      $$('.prose section', app).forEach((s) => io.observe(s));
      App.cleanup.push(() => io.disconnect());
    }
    const setRead = (v) => { markRead(d, v); const b = $('[data-read]', app); if (b) { b.classList.toggle('on', !!v); b.textContent = v ? '✓ Прочитано' : 'Отметить прочитанным'; } };
    const onScroll = () => {
      const h = document.documentElement, p = h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight);
      bar.style.width = (p * 100) + '%';
      if (p > 0.97 && !st.read[d.id]) setRead(1);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    App.cleanup.push(() => { window.removeEventListener('scroll', onScroll); bar.style.width = 0; });
    app.addEventListener('click', App.readerClick = (e) => {
      const fs = e.target.closest('[data-fs]'), pm = e.target.closest('.pagemark'), img = e.target.closest('.prose img');
      if (fs) { st.fs = Math.min(1.5, Math.max(0.85, +(st.fs + 0.1 * fs.dataset.fs).toFixed(2))); save(); document.documentElement.style.setProperty('--fs', st.fs); }
      else if (e.target.closest('[data-read]')) setRead(!st.read[d.id]);
      else if (pm) lightbox(pm.dataset.scan);
      else if (img) lightbox(img.dataset.full || img.src);
    });
    App.cleanup.push(() => app.removeEventListener('click', App.readerClick));
  }

  function highlight(root, q) {
    const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!words.length) return;
    const re = new RegExp('(' + words.join('|') + ')', 'gi');
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    while (tw.nextNode()) if (re.test(tw.currentNode.nodeValue)) nodes.push(tw.currentNode);
    nodes.forEach((n) => { const sp = document.createElement('span'); sp.innerHTML = esc(n.nodeValue).replace(re, '<mark>$1</mark>'); n.replaceWith(...sp.childNodes); });
  }

  function deck(d, doc, head, start) {
    const m = mod(d.m), S = doc.slides; let i = Math.min(S.length - 1, Math.max(0, start));
    app.innerHTML = nav(m.n) + `<div class="wrap deck"><div class="rhead">${head}</div>
      <div class="stage"><img alt=""><button class="arr l" aria-label="Предыдущий слайд">‹</button><button class="arr r" aria-label="Следующий слайд">›</button></div>
      <div class="deck-bar"><span class="cnt"></span><button class="pill" data-full>На весь экран</button><button class="pill" data-txt>Текст слайда</button>
        <span style="flex:1"></span>${origLink(d)}<span class="pill" style="background:none;color:var(--muted)">← → листать</span></div>
      <div class="rail">${S.map((s, k) => `<img loading="lazy" src="${s.i}" data-k="${k}" alt="Слайд ${k + 1}">`).join('')}</div>
      <div class="slide-text" hidden></div>${docFoot(d)}</div>${footer()}`;
    const img = $('.stage img', app), cnt = $('.cnt', app), txt = $('.slide-text', app), rail = $$('.rail img', app);
    const show = (k) => {
      i = (k + S.length) % S.length;
      img.remove(); img.src = S[i].i; img.alt = S[i].t || 'Слайд ' + (i + 1); $('.stage', app).prepend(img);
      cnt.textContent = `${i + 1} / ${S.length}`;
      rail.forEach((r, k2) => r.classList.toggle('on', k2 === i)); rail[i].scrollIntoView({ block: 'nearest', inline: 'center' });
      txt.innerHTML = (S[i].l.length ? S[i].l.map((l) => `<p>${esc(l)}</p>`).join('') : '<p>На этом слайде только изображение.</p>') + (S[i].n ? `<p><b>Заметки:</b> ${esc(S[i].n)}</p>` : '');
      if (App.hl) highlight(txt, App.hl);
      history.replaceState(null, '', `#/d/${d.id}/${i}`);
      if (i === S.length - 1) markRead(d, 1);
      if (S[i + 1]) new Image().src = S[i + 1].i;
    };
    if (App.hl) txt.hidden = false;
    show(i);
    $('.arr.l', app).onclick = () => show(i - 1); $('.arr.r', app).onclick = () => show(i + 1);
    $('.rail', app).onclick = (e) => { if (e.target.dataset.k) show(+e.target.dataset.k); };
    $('[data-txt]', app).onclick = () => { txt.hidden = !txt.hidden; };
    $('[data-full]', app).onclick = () => { const s = $('.stage', app); document.fullscreenElement ? document.exitFullscreen() : s.requestFullscreen && s.requestFullscreen(); };
    let x0 = null; const stg = $('.stage', app);
    stg.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    stg.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1)); x0 = null; });
    const key = (e) => { if (!overlay.hidden) return; if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); show(i + 1); } if (e.key === 'ArrowLeft') show(i - 1); };
    document.addEventListener('keydown', key); App.cleanup.push(() => document.removeEventListener('keydown', key));
  }

  /* ---------- поиск и лайтбокс ---------- */
  let SI = null, SL = null;
  function closeOverlay() { overlay.hidden = true; overlay.innerHTML = ''; document.body.style.overflow = ''; }
  function lightbox(src) {
    overlay.hidden = false; document.body.style.overflow = 'hidden';
    overlay.innerHTML = `<div class="lightbox"><img src="${src}" alt="Оригинал"></div>`;
  }
  function openSearch() {
    overlay.hidden = false; document.body.style.overflow = 'hidden';
    overlay.innerHTML = `<div class="sbox" role="dialog" aria-label="Поиск"><input type="search" placeholder="Поиск по всем лекциям, пособиям и слайдам…" autocomplete="off">
      <div class="sres"><div class="shint">Введите слово или фразу — например «клиническая смерть», «адреналин», «промывание желудка».</div></div></div>`;
    const inp = $('input', overlay), res = $('.sres', overlay); inp.focus();
    const run = () => {
      const q = inp.value.trim().toLowerCase();
      if (q.length < 3) { res.innerHTML = '<div class="shint">Введите не менее трёх букв.</div>'; return; }
      if (!SI) { res.innerHTML = '<div class="shint">Загружаем поисковый индекс…</div>'; return; }
      const ws = q.split(/\s+/).filter(Boolean), out = []; let total = 0;
      for (let k = 0; k < SI.length; k++) {
        const t = SL[k]; if (!ws.every((w) => t.includes(w))) continue;
        total++; if (out.length < 60) out.push(k);
      }
      res.innerHTML = out.length ? `<div class="shint">Найдено фрагментов: ${total}${total > 60 ? ' (показаны первые 60)' : ''}</div>` + out.map((k) => {
        const [id, n, title, text] = SI[k], d = byId[id], p = Math.max(0, SL[k].indexOf(ws[0]) - 70);
        let snip = esc((p ? '…' : '') + text.slice(p, p + 220) + '…');
        ws.forEach((w) => { snip = snip.replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'), '<mark>$1</mark>'); });
        return `<a href="#/d/${id}/${n}" data-q="${esc(inp.value.trim())}"><b>${d.master ? 'Суперлекция' : 'Лекция ' + d.m} · ${esc(d.title)}${d.type === 'slides' ? ' · слайд ' + (n + 1) : title ? ' · ' + esc(title) : ''}</b><span>${snip}</span></a>`;
      }).join('') : '<div class="shint">Ничего не найдено. Попробуйте другое слово или его часть.</div>';
    };
    let tm; inp.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(run, 160); });
    res.addEventListener('click', (e) => { const a = e.target.closest('a'); if (a) { App.pendingHl = a.dataset.q; closeOverlay(); } });
    if (!SI) {
      window.__SEARCH = (rows) => { SI = rows; SL = rows.map((r) => (r[2] + ' ' + r[3]).toLowerCase()); if (!overlay.hidden) run(); };
      const s = document.createElement('script'); s.src = 'data/search.js'; document.head.appendChild(s);
    }
  }

  /* ---------- сброс прогресса (два шага подтверждения) ---------- */
  function resetInfo(scope) {
    const [kind, n] = scope.split(':'), m = n && mod(n);
    if (kind === 'module') {
      const ds = modDocs(n), read = ds.filter((d) => st.read[d.id]).length;
      return { title: `Сбросить прогресс лекции ${m.n}?`, name: `лекции ${m.n} «${m.short}»`,
        items: [`Отметки «Прочитано» будут сняты со всех материалов этой лекции (сейчас отмечено ${read} из ${ds.length}).`,
          `Лучший результат теста по этой лекции будет удалён (сейчас: ${st.quiz[n] != null ? st.quiz[n] + '%' : 'тест ещё не пройден'}).`,
          'Процент прохождения лекции вернётся к 0%. Прогресс остальных лекций не изменится.'],
        run() { ds.forEach((d) => delete st.read[d.id]); delete st.quiz[n]; delete st.cards[n]; delete st.done[n]; } };
    }
    if (kind === 'master') {
      return { title: 'Сбросить прогресс суперлекции?', name: 'суперлекции',
        items: [`Отметки «Прочитано» будут сняты со всех глав суперлекции (сейчас отмечено ${MAS.filter((d) => st.read[d.id]).length} из ${MAS.length}).`,
          'Процент прохождения суперлекции и каждой её части вернётся к 0%.',
          'Прогресс лекций, учебника и результаты тестов не изменятся.'],
        run() { MAS.forEach((d) => delete st.read[d.id]); } };
    }
    if (kind === 'quiz') {
      return { title: `Сбросить результат теста по лекции ${m.n}?`, name: `теста по лекции ${m.n} «${m.short}»`,
        items: [`Лучший результат теста будет удалён (сейчас: ${st.quiz[n] != null ? st.quiz[n] + '%' : 'тест ещё не пройден'}).`,
          'Тест можно будет пройти заново — результат начнёт считаться с нуля.',
          'Отметки о прочитанных материалах и результаты других тестов не изменятся.'],
        run() { delete st.quiz[n]; } };
    }
    return { title: 'Сбросить весь прогресс на сайте?', name: 'всего сайта',
      items: [`Отметки «Прочитано» будут сняты со всех материалов всех лекций (сейчас отмечено ${Object.keys(st.read).length} из ${C.docs.length}).`,
        `Лучшие результаты всех тестов будут удалены (сейчас пройдено тестов: ${Object.keys(st.quiz).length}).`,
        'Проценты прохождения всех лекций вернутся к 0%. Сами материалы и размер шрифта останутся как есть.'],
      run() { ['read', 'quiz', 'cards', 'done'].forEach((k) => Object.keys(st[k]).forEach((x) => delete st[k][x])); } };
  }
  function confirmReset(scope) {
    const info = resetInfo(scope);
    overlay.hidden = false; document.body.style.overflow = 'hidden';
    const step = (two) => {
      overlay.innerHTML = `<div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="dlg-t">
        <div class="dlg-step">Шаг ${two ? 2 : 1} из 2</div><h3 id="dlg-t">${two ? 'Подтвердите сброс' : esc(info.title)}</h3>
        ${two ? `<p>Вы действительно хотите сбросить прогресс ${esc(info.name)}? <b>Это действие нельзя отменить</b> — восстановить отметки и результаты не получится.</p>`
          : `<p>Что произойдёт, если продолжить:</p><ul>${info.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`}
        <div class="dlg-btns"><button class="btn ghost" data-no>${two ? 'Нет, оставить как есть' : 'Отмена'}</button><button class="btn ${two ? 'danger' : ''}" data-yes>${two ? 'Да, сбросить' : 'Продолжить'}</button></div></div>`;
      $('[data-no]', overlay).onclick = closeOverlay;
      $('[data-yes]', overlay).onclick = () => {
        if (!two) return step(true);
        info.run(); save(); closeOverlay(); route();
        toast('Прогресс сброшен — проценты считаются с нуля.');
      };
      $('[data-no]', overlay).focus();
    };
    step(false);
  }
  function toast(text) {
    const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = text;
    document.body.appendChild(t); setTimeout(() => t.remove(), 3600);
  }

  /* ---------- маршрутизация ---------- */
  function reveal() {
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return; e.target.classList.add('in'); io.unobserve(e.target);
      const c = e.target.querySelector('[data-count]');
      if (c) { const to = +c.dataset.count, t0 = performance.now(); const tick = (t) => { const p = Math.min(1, (t - t0) / 1100); c.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
    }), { threshold: 0.12 });
    $$('.reveal', app).forEach((el, i) => { el.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(el); });
    App.cleanup.push(() => io.disconnect());
  }
  function route() {
    const hash = location.hash || '#/';
    if (!hash.startsWith('#/')) { const el = document.getElementById(hash.slice(1)); if (el) return el.scrollIntoView(); if (app.innerHTML) return; }
    App.cleanup.splice(0).forEach((f) => f());
    const [, a, b, c] = hash.split('?')[0].split('/');
    App.hl = App.pendingHl || null; App.pendingHl = null;
    try { App.at = decodeURIComponent(hash.split('?at=')[1] || ''); } catch (e) { App.at = ''; }
    if (a === 'm') modulePage(b);
    else if (a === 'd') docPage(b, c);
    else if (a === 'lib') library();
    else if (a === 's') masterPage(b);
    else if (a === 't' && window.Train) Train.open(b, c || 'quiz');
    else if (a === 'tool' && window.Train) Train.tool(b);
    else home();
    if (!(a === 'd' && c != null) && !(a === 's' && b)) window.scrollTo(0, 0);
    reveal();
  }
  document.addEventListener('click', (e) => {
    const rs = e.target.closest('[data-reset]');
    if (rs) confirmReset(rs.dataset.reset);
    else if (e.target.closest('[data-act="search"]')) openSearch();
    else if (e.target === overlay || e.target.closest('.lightbox')) closeOverlay();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !overlay.hidden) closeOverlay();
    else if (e.key === '/' && overlay.hidden && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); openSearch(); }
  });

  window.App = { start() { window.addEventListener('hashchange', route); route(); }, cleanup: [], hl: null, C, st, save, esc, $, $$, nav, footer, mod, plural, I, app, byId };
})();
