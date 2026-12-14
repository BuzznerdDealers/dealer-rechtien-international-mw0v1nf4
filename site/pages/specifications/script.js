/* Specifications page: opens the first FAQ question, as the design does.
   The FAQ widget renders native <details>, so every answer is readable and
   keyboard-operable with no script; this only sets the initial open state.
   There is no platform behaviour for "start with one item open". */
(function () {
  var first = document.querySelector('[data-bz-node="faq-list"] details');
  if (first) first.open = true;
})();

/* Banner video autoplays muted and loops (browsers only allow muted autoplay).
   For visitors who ask for reduced motion, hold it on the poster frame.

   A Pause / Play button sits at the bottom left of the banner, the same control the
   homepage hero has. It is a real <button> with its own label, added here because the
   `video` block has no pause control of its own once its native controls are off. It
   appears once the video is actually playing (so a blocked autoplay never leaves a
   button that does nothing), or straight away for reduced-motion visitors, whose video
   starts paused and who need Play. It also pauses when the banner scrolls out of view
   and resumes when it returns, unless the visitor paused it themselves. With no script
   the banner is unchanged: the video autoplays and there is simply no button. */
(function () {
  var banner = document.querySelector('[data-bz-node="banner"]');
  var v = document.querySelector('[data-bz-node="banner-video"] video');
  if (!banner || !v) return;

  var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (reduced) {
    v.removeAttribute('autoplay');
    v.pause();
  }

  var ICONS = {
    pause: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 5.5v13l11-6.5z"/></svg>'
  };

  var userPaused = reduced;   // the visitor (or their motion setting) holds it paused
  var bar = null;
  var btn = null;

  function paint() {
    if (!btn) return;
    var paused = v.paused;
    btn.innerHTML = paused ? ICONS.play : ICONS.pause;
    btn.setAttribute('aria-label', paused ? 'Play background video' : 'Pause background video');
  }

  function addControl() {
    if (bar) return;
    bar = document.createElement('div');
    bar.className = 'bz-herobg-controls';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Background video controls');
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bz-herobg-btn bz-herobg-pause';
    btn.addEventListener('click', function () {
      if (v.paused) {
        userPaused = false;
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
      } else {
        userPaused = true;
        v.pause();
      }
      paint();
    });
    bar.appendChild(btn);
    banner.appendChild(bar);
    paint();
  }

  ['play', 'playing', 'pause'].forEach(function (e) { v.addEventListener(e, paint); });
  v.addEventListener('playing', addControl);
  if (reduced || !v.paused) addControl();

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      var inView = entries[entries.length - 1].isIntersecting;
      if (!inView) v.pause();
      else if (!userPaused && v.paused) {
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
      }
    }, { threshold: 0.05 }).observe(banner);
  }
})();

/* S13 band video: a clean poster thumbnail with a real, labelled Play button. The button is a <button>
   (keyboard and screen-reader operable), added here over the poster. Pressing it, or clicking the picture,
   starts the video and hands over to the browser's own controls, which provide Play / Pause, seek, volume,
   fullscreen and, when the video has a caption track, the captions menu — all keyboard accessible. Focus moves
   to the video so a keyboard user is not left on a button that has just disappeared.
   With no script the video shows those native controls from the start. */
(function () {
  var box = document.querySelector('[data-bz-node="s13-video"] .bz-video--file');
  var v = box && box.querySelector('video');
  if (!v) return;
  var label = v.getAttribute('title') || 'video';
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'bz-vplay';
  btn.setAttribute('aria-label', 'Play video: ' + label);
  v.controls = false;                       // thumbnail state; native controls return on first play
  box.appendChild(btn);

  function sync() { box.classList.toggle('is-playing', !v.paused && !v.ended); }
  function reveal() {
    v.controls = true;
    btn.hidden = true;
  }
  function start() {
    reveal();
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
    try { v.focus({ preventScroll: true }); } catch (e) { /* older browsers */ }
  }
  btn.addEventListener('click', start);
  v.addEventListener('click', function () { if (!v.controls) start(); });
  v.addEventListener('play', reveal);       // started by anything else: still hand over to the controls
  ['play', 'playing', 'pause', 'ended'].forEach(function (e) { v.addEventListener(e, sync); });
  sync();

  // Documents: disabled when no file is linked yet; otherwise View opens a new tab
  // and Download carries the download attribute.
  document.querySelectorAll('[data-bz-node^="s13-dact"] a').forEach(function (a) {
    var href = a.getAttribute('href');
    if (!href || href === '#') {
      a.setAttribute('aria-disabled', 'true');
      a.setAttribute('tabindex', '-1');
      a.addEventListener('click', function (e) { e.preventDefault(); });
    } else if (/^download/i.test(a.textContent.trim())) {
      a.setAttribute('download', '');
    } else {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
    }
  });
})();
