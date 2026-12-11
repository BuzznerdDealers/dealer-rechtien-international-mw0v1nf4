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
 *   4. It pauses when the hero scrolls out of view and resumes when it returns.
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
      if (state === 1) { wrap.classList.add('is-playing'); clearTimeout(giveUp); }
      else if (state === 2 || state === 5) wrap.classList.remove('is-playing');
    });

    // Autoplay blocked or the player never came up: leave the photo, free the resources.
    var giveUp = setTimeout(function () {
      if (wrap && !wrap.classList.contains('is-playing')) {
        wrap.parentNode && wrap.parentNode.removeChild(wrap);
        wrap = frame = null;
      }
    }, 8000);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        command(entries[entries.length - 1].isIntersecting ? 'playVideo' : 'pauseVideo');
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
