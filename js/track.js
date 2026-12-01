/* Alpha Capital lecture page: per-lead tracking (1.12.2026). Built from the Magic AI / Trivision v3 tracker (the form variant
 * of the client-landing-pages skill): no calendar, the action is the step-by-step questionnaire in js/quiz.js, which
 * reports what happens as DOM events `lbq` ({name, data}). This file turns them into beacons; quiz.js sends nothing itself.
 * Configure on <html>: data-page="root", data-endpoint="<n8n webhook>". The link carries ?t=<opaque token>, never a name.
 * Events: visit · engaged · scroll_30/60/90 · time_20/60/180 · video_play/50/90 · form_seen · form_started ·
 *         form_step (+ the answers so far) · contact_view (reached the phone step) · callback (phone sent) · leave.
 * The n8n workflow "Alpha Capital · Landing page tracking" (Parse) must allow every one of them, or it drops it silently.
 */
(function () {
  var H = document.documentElement;
  var ENDPOINT = H.getAttribute('data-endpoint') || null;
  var PAGE = H.getAttribute('data-page') || 'root';
  var token = (new URLSearchParams(location.search).get('t') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24) || null;
  var sid = Math.random().toString(36).slice(2, 10);   // one page load = one visit
  var sent = {};
  var human = false;
  var active = 0;            // seconds visible with an interaction in the last 60 s
  var lastMove = 0;
  var maxScroll = 0;         // deepest point reached, % of the page
  var lastLeave = 0;
  var ctx = { tz: '', lang: navigator.language || '', wd: !!navigator.webdriver, inp: '', jump: false };
  try { ctx.tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { /* old browser */ }
  var firstScroll = 0;

  // Send gate (Magic AI / Trivision, 26.11.2026): an n8n execution is spent only on a page load that could be a person.
  // Mail-link scanners (Microsoft Safe Links above all) fake input and even scroll, but run in a US time zone.
  // A load outside Israel's zone still goes through once it reaches the alert's own bar (20 active seconds, 30% scroll),
  // and then everything it held back is sent. Without a token only the call-back request is sent (n8n drops the rest).
  var ALWAYS = { callback: 1 };
  var ZONES = H.getAttribute('data-human-tz') || 'Asia/Jerusalem,Asia/Tel_Aviv';
  var open = ZONES === 'off' || ZONES.split(',').indexOf(ctx.tz) >= 0;
  var held = [];
  var lastLeaveState = '';
  function beacon(body) {
    try { navigator.sendBeacon(ENDPOINT, new URLSearchParams({ d: JSON.stringify(body) })); } catch (e) { /* never break the page */ }
  }
  function gate() {
    if (open || active < 20 || maxScroll < 30) return;
    open = true;
    held.splice(0).forEach(function (b) { b.active_s = active; b.scroll = maxScroll; beacon(b); });
  }

  function post(name, extra) {
    var x = {};
    for (var k in ctx) x[k] = ctx[k];
    for (var j in (extra || {})) x[j] = extra[j];
    var body = { event: name, t: token, page: PAGE, sid: sid, active_s: active, scroll: maxScroll, extra: x };
    if (!ENDPOINT) { console.info('[lp-track]', body); return; }
    if (!token && !ALWAYS[name]) return;
    if (!open && !ALWAYS[name]) { if (name !== 'leave') held.push(body); return; }
    beacon(body);
  }
  function once(name, extra) {
    if (sent[name]) return;
    sent[name] = true;
    post(name, extra);
  }

  function scrollPct() {
    var h = document.documentElement;
    return Math.min(100, Math.round((h.scrollTop + innerHeight) / h.scrollHeight * 100));
  }
  once('visit');
  function moved(e) {
    if (e && e.isTrusted === false) return;
    if (e && e.type === 'pointermove' && !(e.movementX || e.movementY)) return;
    lastMove = Date.now();
    if (!human) { human = true; ctx.inp = e ? e.type : 'click'; maxScroll = scrollPct(); once('engaged'); }
  }
  ['pointerdown', 'pointermove', 'wheel', 'touchstart', 'keydown'].forEach(function (ev) {
    addEventListener(ev, moved, { passive: true });
  });

  addEventListener('scroll', function () {
    var p = scrollPct();
    if (!firstScroll) firstScroll = Date.now();
    if (p > maxScroll) maxScroll = p;
    if (p >= 90 && !human && Date.now() - firstScroll < 800) ctx.jump = true;
    if (maxScroll >= 30) once('scroll_30');
    if (maxScroll >= 60) once('scroll_60');
    if (maxScroll >= 90) once('scroll_90');
    gate();
  }, { passive: true });

  setInterval(function () {
    if (!human || document.visibilityState !== 'visible' || Date.now() - lastMove > 60000) return;
    active += 1;
    if (active === 20) once('time_20');
    if (active === 60) once('time_60');
    if (active === 180) once('time_180');
    gate();
  }, 1000);

  addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'hidden' || !human || Date.now() - lastLeave < 30000) return;
    if (lastLeaveState === active + ':' + maxScroll) return;   // nothing new since the last leave
    lastLeaveState = active + ':' + maxScroll;
    lastLeave = Date.now();
    post('leave');
  });

  // The lecture reel: quiz.js reports play / end; the share watched comes from the video itself.
  document.querySelectorAll('[data-reel] video').forEach(function (v) {
    v.addEventListener('timeupdate', function () {
      if (v.muted) return;   // only the reel played with sound, not a silent preview
      var p = v.currentTime / (v.duration || 1);
      if (p > 0.5) once('video_50');
      if (p > 0.9) once('video_90');
    });
  });

  // The questionnaire (there are two on the page, top and bottom): seen, started, each answer, the phone step, sent.
  var LABEL = { size: 'משתתפים', format: 'מסגרת', when: 'מתי' };
  var answers = {};
  function qa() {
    return Object.keys(LABEL).filter(function (k) { return answers[k]; })
      .map(function (k) { return LABEL[k] + ': ' + answers[k]; }).join(' · ');
  }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (en) {
      if (en.some(function (x) { return x.isIntersecting; })) { once('form_seen'); io.disconnect(); }
    }, { threshold: 0.4 });
    document.querySelectorAll('[data-quiz]').forEach(function (q) { io.observe(q); });
  }
  var stepSent = {};
  document.addEventListener('lbq', function (e) {
    var n = e.detail && e.detail.name, d = (e.detail && e.detail.data) || {};
    if (n === 'form_start') { moved(); once('form_started'); }
    else if (n === 'form_step') {
      if (!LABEL[d.step]) return;
      answers[d.step] = String(d.a || '').slice(0, 40);
      var key = d.step + '=' + answers[d.step];
      if (stepSent[key]) return;   // the same answer twice (back, then the same button) is one event
      stepSent[key] = true;
      post('form_step', { step: d.step, qa: qa() });
    }
    else if (n === 'contact_view') once('contact_view', { qa: qa() });
    else if (n === 'form_submit') {
      var c = d.contact || {};
      var a = d.answers || {};
      Object.keys(LABEL).forEach(function (k) { if (a[k]) answers[k] = String(a[k]).slice(0, 40); });
      moved();
      once('callback', { name: String(c.name || '').slice(0, 60), phone: String(c.phone || '').slice(0, 20), qa: qa() });
    }
    else if (n === 'video_play') once('video_play');
    else if (n === 'video_end') once('video_90');
  });
})();
