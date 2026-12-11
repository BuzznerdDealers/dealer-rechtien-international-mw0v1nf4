/* Home hero: an autoplaying, muted, looping YouTube video behind the hero content.
 *
 * The link is the hero's own Background video > SRC field in the dashboard (Section settings),
 * and its Poster field is the fallback photo. Change either there; nothing here needs editing.
 *
 * Why a script: the renderer's native background video only plays an uploaded mp4/webm file, so
 * for a YouTube link it emits a <video> the browser cannot play. This reads that link, discards
 * the dead <video>, and builds the real player instead. If the field holds an uploaded file
 * instead, this does nothing and the native background video plays it. The page is correct
 * without the script: the poster photo is what shows first, in the Design canvas, with JS off,
 * and whenever the video cannot play.
 *
 * Loading, in the order it protects the page:
 *   1. Nothing is requested until the page has finished loading and the browser is idle, so the
 *      first paint and the hero photo are never competing with YouTube's player code.
 *   2. Skipped entirely (photo only) for visitors who asked for reduced motion or Data Saver,
 *      are on a 2G-class connection, or have not allowed marketing cookies.
 *   3. The player stays invisible until YouTube reports that it is actually playing, so a
 *      blocked autoplay (low-power mode, strict browser settings) never shows a play button or
 *      a black box: the photo simply stays. If it has not started in 8 seconds it is removed.
 *   4. It pauses when the hero scrolls out of view and resumes when it returns, unless the
 *      visitor paused it themselves.
 *   5. Once it is playing, a Pause and a Mute button appear at the bottom left of the hero. The
 *      video starts muted; Mute / Unmute and Pause / Play are real buttons with their own labels.
 *      There are none when the video does not play (photo only), so nothing is left to press.
 */
(function () {
  var ORIGIN = 'https://www.youtube-nocookie.com';

  var hero = document.querySelector('[data-bz-node="hero"]');
  if (!hero) return;

  var dead = hero.querySelector('video.bz-section__bgvideo');
  var link = (dead && dead.getAttribute('src')) || '';
  var match = link.match(
    /^https?:\/\/(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i
  );
  if (!match) return; // empty, or an uploaded file the native background video plays itself
  var VIDEO_ID = match[1];

  // A web page is not a video: stop the browser fetching the watch page as one.
  dead.removeAttribute('src');
  dead.load();
  dead.parentNode.removeChild(dead);

  var conn = navigator.connection || {};
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '')) return;

  var wrap = null;
  var frame = null;
  var started = false;
  var userPaused = false;   // the visitor pressed Pause: scrolling back must not restart it
  var muted = true;         // the player is started muted
  var controls = null;

  function consentOk() {
    var c = window.bzConsent;
    return !(c && typeof c.allowed === 'function' && !c.allowed('marketing'));
  }

  function send(payload) {
    if (frame && frame.contentWindow) frame.contentWindow.postMessage(JSON.stringify(payload), ORIGIN);
  }

  function command(name) {
    send({ event: 'command', func: name, args: '' });
  }

  var ICONS = {
    pause: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 5.5v13l11-6.5z"/></svg>',
    muted: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M4 4l16 16"/></svg>',
    sound: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>'
  };

  function button(cls, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'bz-herobg-btn ' + cls;
    b.addEventListener('click', onClick);
    return b;
  }

  function paintControls() {
    if (!controls) return;
    controls.pause.innerHTML = userPaused ? ICONS.play : ICONS.pause;
    controls.pause.setAttribute('aria-label', userPaused ? 'Play background video' : 'Pause background video');
    controls.mute.innerHTML = muted ? ICONS.muted : ICONS.sound;
    controls.mute.setAttribute('aria-label', muted ? 'Unmute background video' : 'Mute background video');
  }

  function addControls() {
    if (controls) return;
    var bar = document.createElement('div');
    bar.className = 'bz-herobg-controls';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Background video controls');
    controls = {
      bar: bar,
      pause: button('bz-herobg-pause', function () {
        userPaused = !userPaused;
        command(userPaused ? 'pauseVideo' : 'playVideo');
        if (userPaused && wrap) wrap.classList.add('is-playing');   // keep the frozen frame, not the photo
        paintControls();
      }),
      mute: button('bz-herobg-mute', function () {
        muted = !muted;
        command(muted ? 'mute' : 'unMute');
        paintControls();
      })
    };
    bar.appendChild(controls.pause);
    bar.appendChild(controls.mute);
    hero.appendChild(bar);
    paintControls();
  }

  function start() {
    if (started || !consentOk()) return;
    started = true;

    wrap = document.createElement('div');
    wrap.className = 'bz-herobg';
    wrap.setAttribute('aria-hidden', 'true');

    frame = document.createElement('iframe');
    frame.title = 'Background video';
    frame.tabIndex = -1;
    frame.setAttribute('allow', 'autoplay; encrypted-media');
    frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    frame.src =
      ORIGIN + '/embed/' + VIDEO_ID +
      '?autoplay=1&mute=1&loop=1&playlist=' + VIDEO_ID +
      '&controls=0&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0' +
      '&enablejsapi=1&origin=' + encodeURIComponent(location.origin);
    wrap.appendChild(frame);
    hero.insertBefore(wrap, hero.firstChild);

    // Ask the player to report its state; it answers with postMessage events.
    frame.addEventListener('load', function () {
      send({ event: 'listening', id: 'herobg', channel: 'widget' });
    });

    window.addEventListener('message', function (e) {
      if (e.origin !== ORIGIN || !frame || e.source !== frame.contentWindow) return;
      var data;
      try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (err) { return; }
      if (!data) return;
      var state = data.event === 'onStateChange' ? data.info
        : data.event === 'infoDelivery' && data.info ? data.info.playerState : undefined;
      if (state === 1) { wrap.classList.add('is-playing'); clearTimeout(giveUp); addControls(); }
      else if ((state === 2 || state === 5) && !userPaused) wrap.classList.remove('is-playing');
    });

    // Autoplay blocked or the player never came up: leave the photo, free the resources.
    var giveUp = setTimeout(function () {
      if (wrap && !wrap.classList.contains('is-playing')) {
        wrap.parentNode && wrap.parentNode.removeChild(wrap);
        wrap = frame = null;
        if (controls && controls.bar.parentNode) controls.bar.parentNode.removeChild(controls.bar);
      }
    }, 8000);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        var inView = entries[entries.length - 1].isIntersecting;
        if (!inView) command('pauseVideo');
        else if (!userPaused) command('playVideo');
      }, { threshold: 0.05 }).observe(hero);
    }
  }

  function whenIdle() {
    if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 2000 });
    else setTimeout(start, 300);
  }

  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle);

  // A visitor who accepts marketing cookies later gets the video then.
  document.addEventListener('bz:consent', function () { if (!started) whenIdle(); });
})();

/* Learn More button: an accessible name for screen readers.
 *
 * The `buttons` block has no aria-label field, so it is set here, on this one button only
 * (node "intro-cta"). The visible text, "Learn More", is the start of the accessible name, so
 * voice-control users who say what they see still hit it. The button is fully usable without
 * this script; it only adds the longer name for assistive technology. */
(function () {
  var link = document.querySelector('[data-bz-node="intro-cta"] a');
  if (link) link.setAttribute('aria-label', 'Learn more about Rechtien International Trucks and Carolina International Trucks');
})();
