/* Alpha Capital lecture questionnaire.
   One question per screen, button answers, the phone last (SKILL.md stage 2 "Contact").
   With a personal link (?t=token) the last step asks only the phone; without one it asks name + phone.
   Each answer fills a line of the "lecture ticket" beside the questions.
   Events go out as a DOM event `lbq` ({name, data}); the tracker (stage 8) listens to it. Nothing is sent from here. */
(function () {
  var QUESTIONS = [
    { key: 'size', q: 'כמה עובדים צפויים להגיע?', label: 'משתתפים', opts: ['עד 20', '20 עד 40', '40 עד 80', 'יותר מ-80'] },
    { key: 'format', q: 'באיזו מסגרת זה ייכנס?', label: 'מסגרת', opts: ['האפי האוור', 'ארוחת צהריים', 'פורום מנהלים', 'עוד לא החלטנו'] },
    { key: 'when', q: 'מתי זה רלוונטי אצלכם?', label: 'מתי', opts: ['כבר החודש', 'בחודשיים הקרובים', 'ברבעון הבא', 'רק בודקים כרגע'] }
  ];
  var token = (new URLSearchParams(location.search).get('t') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);

  function emit(name, data) {
    document.dispatchEvent(new CustomEvent('lbq', { detail: { name: name, data: data || {} } }));
  }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  function build(root) {
    var where = root.getAttribute('data-quiz') || 'top';
    var emit = function (n, d) { d = d || {}; d.where = where; document.dispatchEvent(new CustomEvent('lbq', { detail: { name: n, data: d } })); };
    var answers = {}, said = {}, at = 0, started = false;
    var total = QUESTIONS.length + 1;
    root.classList.add('lbq');
    root.innerHTML = '';

    var head = el('div', 'lbq-head');
    var count = el('span', 'lbq-count');
    var bar = el('span', 'lbq-bar'); bar.appendChild(el('i'));
    head.appendChild(count); head.appendChild(bar);

    var ticket = el('div', 'lbq-ticket');
    ticket.innerHTML = '<div class="lbq-tk-top"><span>ההרצאה שלכם</span><b>מחיסכון לביטחון כלכלי</b></div><div class="lbq-tk-perf" aria-hidden="true"></div>';
    var rows = el('dl', 'lbq-tk-rows');
    QUESTIONS.forEach(function (q) {
      var r = el('div', 'lbq-tk-row'); r.dataset.k = q.key;
      r.innerHTML = '<dt>' + q.label + '</dt><dd>—</dd>';
      rows.appendChild(r);
    });
    ticket.appendChild(rows);

    var stage = el('div', 'lbq-stage');
    var steps = [];
    QUESTIONS.forEach(function (q, i) {
      var s = el('div', 'lbq-step'); s.hidden = i !== 0;
      var h = el('p', 'lbq-q', q.q); h.tabIndex = -1;
      var grid = el('div', 'lbq-opts');
      q.opts.forEach(function (o) {
        var b = el('button', 'lbq-opt', o); b.type = 'button'; b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () {
          if (!started) { started = true; emit('form_start'); }
          grid.querySelectorAll('.lbq-opt').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
          answers[q.key] = o; said[q.key] = [q.q, o];
          var r = rows.querySelector('[data-k="' + q.key + '"]'); r.querySelector('dd').textContent = o; r.classList.add('is-set');
          emit('form_step', { step: q.key, q: q.q, a: o });
          setTimeout(function () { show(i + 1); }, 240);
        });
        grid.appendChild(b);
      });
      s.appendChild(h); s.appendChild(grid);
      if (i > 0) { var back = el('button', 'lbq-back', 'חזרה'); back.type = 'button'; back.addEventListener('click', function () { show(i - 1); }); s.appendChild(back); }
      steps.push(s); stage.appendChild(s);
    });

    var last = el('form', 'lbq-step lbq-contact'); last.hidden = true; last.noValidate = true;
    last.innerHTML =
      '<p class="lbq-q" tabindex="-1">' + (token ? 'לאיזה מספר יאיר יחזור אליכם?' : 'למי יאיר יחזור?') + '</p>' +
      (token ? '' : '<label class="lbq-field"><span>שם מלא</span><input name="name" autocomplete="name" required></label>') +
      '<label class="lbq-field"><span>טלפון</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="050-000-0000" required></label>' +
      '<p class="lbq-err" role="alert" hidden></p>' +
      '<button class="lbq-send" type="submit">שלחו, ויאיר יחזור לתאם</button>' +
      '<p class="lbq-fine">המספר משמש רק לתיאום ההרצאה.</p>';
    var back2 = el('button', 'lbq-back', 'חזרה'); back2.type = 'button'; back2.addEventListener('click', function () { show(QUESTIONS.length - 1); });
    last.appendChild(back2);
    last.id = 'lbq-contact-' + Math.random().toString(36).slice(2, 7);
    last.querySelectorAll('input').forEach(function (inp) { inp.id = last.id + '-' + inp.name; });
    last.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = last.querySelector('.lbq-err');
      var fName = last.elements['name'], fPhone = last.elements['phone'];
      var phone = fPhone.value.replace(/[^\d+]/g, '');
      var digits = phone.replace(/^\+?972/, '0').replace(/\D/g, '');
      var name = fName ? fName.value.trim() : '';
      if (!token && name.length < 2) { err.textContent = 'נשמח לשם, כדי שיאיר יידע למי הוא מתקשר.'; err.hidden = false; fName.focus(); return; }
      if (!/^0\d{8,9}$/.test(digits)) { err.textContent = 'נראה שחסרה ספרה במספר. אפשר לבדוק שוב?'; err.hidden = false; fPhone.focus(); return; }
      err.hidden = true;
      emit('form_submit', { answers: answers, qa: Object.keys(said).map(function (k) { return said[k]; }), contact: { phone: digits, name: name }, token: token });
      root.classList.add('is-done');
      done.hidden = false; last.hidden = true; head.hidden = true;
      done.querySelector('.lbq-q').focus();
    });
    steps.push(last); stage.appendChild(last);

    var done = el('div', 'lbq-done'); done.hidden = true;
    done.innerHTML = '<p class="lbq-q" tabindex="-1">תודה, קיבלנו.</p><p>יאיר יחזור אליכם בקרוב כדי לקבוע תאריך ולהתאים את ההרצאה לעובדים שלכם.</p>';
    stage.appendChild(done);

    function show(i) {
      at = Math.max(0, Math.min(i, steps.length - 1));
      steps.forEach(function (s, j) { s.hidden = j !== at; });
      count.textContent = at < QUESTIONS.length ? 'שאלה ' + (at + 1) + ' מתוך ' + QUESTIONS.length : 'שלב אחרון';
      bar.firstChild.style.width = Math.round((at / (total - 1)) * 100) + '%';
      if (at === QUESTIONS.length) emit('contact_view');
      var h = steps[at].querySelector('.lbq-q'); if (h && started) h.focus({ preventScroll: true });
    }

    var body = el('div', 'lbq-body');
    body.appendChild(head); body.appendChild(stage);
    root.appendChild(body); root.appendChild(ticket);
    show(0);
  }

  document.querySelectorAll('[data-quiz]').forEach(build);

  /* any [data-to-quiz] link scrolls to the nearest questionnaire */
  document.querySelectorAll('[data-to-quiz]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var q = null, best = Infinity;
      document.querySelectorAll('[data-quiz]').forEach(function (x) { var d = Math.abs(x.getBoundingClientRect().top); if (d < best) { best = d; q = x; } });
      if (!q) return;
      e.preventDefault(); q.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    });
  });

  /* reel: a big play button that starts it WITH sound */
  document.querySelectorAll('[data-reel]').forEach(function (box) {
    var v = box.querySelector('video'), b = box.querySelector('[data-play]');
    if (!v || !b) return;
    b.addEventListener('click', function () {
      v.muted = false; v.controls = true; v.play(); box.classList.add('is-playing'); emit('video_play', { id: 'reel' });
    });
    v.addEventListener('ended', function () { emit('video_end', { id: 'reel' }); });
  });

  /* silent loops pause for reduced motion */
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('video[data-loop]').forEach(function (v) { v.removeAttribute('autoplay'); v.pause(); });
  }

  /* ?notes shows what still waits for Alpha */
  if (/notes/.test(location.search + location.hash)) document.documentElement.classList.add('show-notes');
})();
