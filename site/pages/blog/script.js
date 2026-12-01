/* Blog listing: category filters, "Latest posts" with a live article count, the card grid and
   numbered pagination, all drawn from the posts in the Posts section (the platform's post feed).

   Pagination is the backend's. Every page is its own request to the post feed with
   { page, limit, urlTags }, and the pager is drawn from the pageCount the backend returns, so only
   the posts for the page on screen are fetched and drawn. Posts per page is the Post Feed block's
   "limit" setting on this page (9 gives three full rows).

   The categories are the tags assigned to posts in Posts. To offer them, the script reads the post
   index once (every page of the feed). That same index gives each category's article count, and
   is the fallback if the feed ever ignores a category filter, so a chip never shows the wrong posts.

   The view lives in the address (?category=service&page=2): a page opens directly, survives a
   refresh and follows the browser's back / forward. Nothing about a post is written here: every
   card is that post's own image, category, date, title, excerpt and permalink. If the feed cannot
   be reached, the platform's own list stays on screen. */
(function () {
  var section = document.querySelector('[data-bz-node="bl-latest"]');
  if (!section || !window.fetch || !window.URLSearchParams) return;
  var widget = section.querySelector('.bz-widget--post-feed');
  var headBlock = section.querySelector('[data-bz-node="bl-latest-h"]');
  var widgetBlock = widget && (widget.closest('[data-bz-node="widget"]') || widget);
  if (!widget || !headBlock) return;

  var API = '/store/widgets/post-feed';
  var PLACEHOLDER = '/images/post-placeholder.svg';
  var config = {};
  try { config = JSON.parse(widget.getAttribute('data-bz-config') || '{}') || {}; } catch (e) { config = {}; }
  var PAGE_SIZE = Math.max(1, parseInt(config.limit, 10) || 9);
  // Category filters. Left empty, the row offers every tag assigned to posts in Posts, most-used first.
  // To pin a fixed set and order instead, list their names here, e.g. ['Parts', 'Service', 'Fleet'].
  var preset = [];

  var state = { cat: '', page: 1 };
  var index = null;          // every post, for the chips and the counts
  var cats = [];             // [{ key, label, n }]
  var pageCache = {};        // 'cat|page' -> { posts, pageCount }
  var drawn = 0;             // ignores a slow response for a view that has since changed

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function slugify(s) { return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  function tagKey(t) {
    if (!t) return '';
    if (typeof t === 'string') return slugify(t);
    var m = String(t.href || '').match(/\/blog\/tag\/([^/?#]+)/);
    return m ? decodeURIComponent(m[1]).toLowerCase() : slugify(t.slug || t.label);
  }
  function tagLabel(t) { return typeof t === 'string' ? t : (t && (t.label || t.name)) || ''; }
  function hasTag(p, key) { return (p.tags || []).some(function (t) { return tagKey(t) === key; }); }
  function postHref(p) { return p.href || (p.slug ? '/blog/' + encodeURIComponent(p.slug) : '#'); }
  function shortDate(s) {
    var d = new Date(String(s).slice(0, 10) + 'T00:00:00Z');
    return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  }

  /* ---- the backend ------------------------------------------------------------------------ */
  function request(page, limit, tag) {
    var c = Object.assign({}, config, { page: page, limit: limit, urlTags: tag ? [tag] : [] });
    if (tag) c.tagSource = 'url';
    return fetch(API + '?page=' + page, {
      method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin',
      body: JSON.stringify({ config: c })
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (d) {
        if (!d || d.error) throw new Error((d && d.error) || 'empty response');
        return { posts: d.posts || [], pageCount: Math.max(1, parseInt(d.pageCount, 10) || 1), total: d.total };
      });
  }
  // One page of one category, straight from the feed. If the feed hands back a post outside the
  // category (a filter it does not support), the page is cut from the index instead.
  function loadPage(cat, page) {
    var k = cat + '|' + page;
    if (pageCache[k]) return Promise.resolve(pageCache[k]);
    return request(page, PAGE_SIZE, cat).then(function (d) {
      var honoured = !cat || d.posts.every(function (p) { return hasTag(p, cat); });
      var m = matching(cat);
      if (!honoured || (!d.posts.length && m && m.length > (page - 1) * PAGE_SIZE)) return fromIndex(cat, page);
      return (pageCache[k] = d);
    }, function (e) { if (index) return fromIndex(cat, page); throw e; });
  }
  function matching(cat) { return !index ? null : cat ? index.filter(function (p) { return hasTag(p, cat); }) : index; }
  function fromIndex(cat, page) {
    var m = matching(cat) || [];
    return { posts: m.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), pageCount: Math.max(1, Math.ceil(m.length / PAGE_SIZE)) };
  }
  // Every post, read in large pages; used for the chips and the counts only.
  function loadIndex() {
    var BIG = 100;
    return request(1, BIG, '').then(function (first) {
      var all = first.posts, rest = [];
      for (var n = 2; n <= Math.min(first.pageCount, 50); n++) rest.push(request(n, BIG, '').then(function (d) { return d.posts; }));
      return Promise.all(rest).then(function (pages) {
        pages.forEach(function (p) { all = all.concat(p); });
        var seen = {};
        return all.filter(function (p) { var id = p && (p.slug || p.href); if (!id || seen[id]) return false; seen[id] = 1; return true; });
      });
    });
  }
  function buildCats() {
    var found = {}, order = [];
    index.forEach(function (p) { (p.tags || []).forEach(function (t) {
      var k = tagKey(t); if (!k) return;
      if (!found[k]) { found[k] = { key: k, label: tagLabel(t) || k, n: 0 }; order.push(k); }
      found[k].n++;
    }); });
    if (preset.length) return preset.map(function (l) { return found[slugify(l)]; }).filter(Boolean);
    return order.map(function (k) { return found[k]; }).sort(function (a, b) { return b.n - a.n || order.indexOf(a.key) - order.indexOf(b.key); });
  }

  /* ---- the page --------------------------------------------------------------------------- */
  var chips = el('div', 'bl-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Filter posts by category');
  var count = el('span', 'bl-count'); count.setAttribute('aria-live', 'polite');
  var grid = el('ul', 'bl-grid');
  var empty = el('p', 'bl-empty', 'No posts in this category yet.'); empty.setAttribute('role', 'status'); empty.hidden = true;
  var pager = el('nav', 'bl-pager'); pager.setAttribute('aria-label', 'Blog pages');

  function card(p) {
    var li = el('li');
    var art = el('article', 'bl-card');
    var href = postHref(p);
    var media = el('a', 'bl-card__media'); media.href = href; media.tabIndex = -1; media.setAttribute('aria-hidden', 'true');
    var src = p.image && p.image.src;
    var img = el('img', 'bl-card__img');
    img.src = src || PLACEHOLDER; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
    if (!src) media.classList.add('is-placeholder');
    img.addEventListener('error', function () { if (img.getAttribute('src') !== PLACEHOLDER) { img.src = PLACEHOLDER; media.classList.add('is-placeholder'); } });
    media.appendChild(img); art.appendChild(media);
    var body = el('div', 'bl-card__body');
    var first = (p.tags || [])[0];
    var cat = state.cat ? ((p.tags || []).filter(function (t) { return tagKey(t) === state.cat; })[0] || first) : first;
    var dt = p.date ? shortDate(p.date) : '';
    if (cat || dt) {
      var meta = el('p', 'bl-card__meta');
      if (cat) meta.appendChild(el('span', 'bl-card__cat', tagLabel(cat)));
      if (dt) { var time = el('time', 'bl-card__date', dt); time.setAttribute('datetime', String(p.date).slice(0, 10)); meta.appendChild(time); }
      body.appendChild(meta);
    }
    var h = el('h3', 'bl-card__title'); var a = el('a', '', p.title || ''); a.href = href; h.appendChild(a); body.appendChild(h);
    if (p.excerpt) body.appendChild(el('p', 'bl-card__ex', p.excerpt));
    var more = el('a', 'bl-card__more', 'Read more'); more.appendChild(el('span', 'bl-card__arrow', '→'));
    more.href = href; more.setAttribute('aria-label', 'Read more: ' + (p.title || '')); body.appendChild(more);
    art.appendChild(body); li.appendChild(art); return li;
  }

  function urlFor(cat, page) {
    var q = new URLSearchParams(location.search); q.delete('category'); q.delete('page');
    if (cat) q.set('category', cat); if (page > 1) q.set('page', page);
    var s = q.toString(); return location.pathname + (s ? '?' + s : '');
  }
  function writeUrl(mode) {
    if (!mode) return;
    var next = urlFor(state.cat, state.page);
    if (next === location.pathname + location.search) return;
    try { history[mode === 'push' ? 'pushState' : 'replaceState']({ blog: 1 }, '', next + location.hash); } catch (e) { /* ignore */ }
  }
  function readUrl() {
    var q = new URLSearchParams(location.search);
    var want = slugify(q.get('category') || '');
    state.cat = want && (!index || cats.some(function (c) { return c.key === want; })) ? want : '';
    var pg = parseInt(q.get('page') || '1', 10); state.page = pg > 0 ? pg : 1;
  }
  // 1 … 4 5 6 … 12: first, last, the current page and its neighbours; gaps as an ellipsis.
  function pageItems(cur, total) {
    var set = {}; set[1] = 1; set[total] = 1;
    for (var i = cur - 1; i <= cur + 1; i++) if (i > 1 && i < total) set[i] = 1;
    if (cur <= 3) for (var a = 2; a <= Math.min(4, total - 1); a++) set[a] = 1;
    if (cur >= total - 2) for (var b = Math.max(2, total - 3); b < total; b++) set[b] = 1;
    var nums = Object.keys(set).map(Number).sort(function (x, y) { return x - y; }), out = [];
    nums.forEach(function (n, i) { if (i && n - nums[i - 1] > 1) out.push(0); out.push(n); });
    return out;
  }
  function renderPager(pages) {
    while (pager.firstChild) pager.removeChild(pager.firstChild);
    pager.hidden = pages <= 1; if (pages <= 1) return;
    function link(n, label, cls, aria) {
      var x = el('a', 'bl-pager__link ' + (cls || ''), label); x.href = urlFor(state.cat, n); x.setAttribute('data-page', n);
      if (aria) x.setAttribute('aria-label', aria); return x;
    }
    function off(label, cls) { var s = el('span', 'bl-pager__link is-disabled ' + cls, label); s.setAttribute('aria-disabled', 'true'); return s; }
    pager.appendChild(state.page > 1 ? link(state.page - 1, '← Previous', 'bl-pager__step bl-pager__prev', 'Previous page') : off('← Previous', 'bl-pager__step bl-pager__prev'));
    var mid = el('div', 'bl-pager__mid');
    var ul = el('ul', 'bl-pager__list');
    pageItems(state.page, pages).forEach(function (n) {
      var li = el('li');
      if (!n) li.appendChild(el('span', 'bl-pager__gap', '…'));
      else {
        var x = link(n, String(n), n === state.page ? 'is-current' : '', 'Page ' + n);
        if (n === state.page) x.setAttribute('aria-current', 'page');
        li.appendChild(x);
      }
      ul.appendChild(li);
    });
    mid.appendChild(ul);
    mid.appendChild(el('span', 'bl-pager__info', 'Page ' + state.page + ' of ' + pages));
    pager.appendChild(mid);
    pager.appendChild(state.page < pages ? link(state.page + 1, 'Next →', 'bl-pager__step bl-pager__next', 'Next page') : off('Next →', 'bl-pager__step bl-pager__next'));
  }
  function setCount(cat, data) {
    var m = matching(cat);
    var n = m ? m.length : (!cat && data.total != null ? data.total : null);
    count.textContent = n == null ? '' : n + (n === 1 ? ' article' : ' articles');
  }
  function syncChips() {
    [].forEach.call(chips.children, function (b) {
      var on = (b.getAttribute('data-cat') || '') === state.cat;
      b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  // mode: 'push' adds a history entry, 'replace' rewrites the current one, nothing leaves the address alone.
  function show(mode, scroll) {
    var ticket = ++drawn, cat = state.cat, page = state.page;
    syncChips();
    section.setAttribute('aria-busy', 'true');
    return loadPage(cat, page).then(function (d) {
      if (ticket !== drawn) return;
      if (page > d.pageCount) { state.page = d.pageCount; return show(mode || 'replace', scroll); }
      while (grid.firstChild) grid.removeChild(grid.firstChild);
      d.posts.forEach(function (p) { grid.appendChild(card(p)); });
      empty.hidden = d.posts.length > 0; grid.hidden = !d.posts.length;
      setCount(cat, d);
      renderPager(d.pageCount);
      writeUrl(mode);
      section.removeAttribute('aria-busy');
      if (scroll) window.scrollTo({ top: headBlock.getBoundingClientRect().top + window.pageYOffset - 24, behavior: 'smooth' });
    });
  }

  function chip(label, value) {
    var b = el('button', 'bl-chip', label); b.type = 'button'; b.setAttribute('data-cat', value); b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', function () { if (state.cat === value && state.page === 1) return; state.cat = value; state.page = 1; show('push'); });
    return b;
  }
  pager.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-page]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); state.page = parseInt(a.getAttribute('data-page'), 10) || 1; show('push', true);
  });
  window.addEventListener('popstate', function () { if (!section.hasAttribute('data-bl-ready')) return; readUrl(); show(null); });

  function mount() {
    headBlock.parentNode.insertBefore(chips, headBlock);
    (headBlock.querySelector('.bz-container') || headBlock).appendChild(count);
    widgetBlock.parentNode.insertBefore(grid, widgetBlock);
    widgetBlock.parentNode.insertBefore(empty, widgetBlock);
    widgetBlock.parentNode.insertBefore(pager, widgetBlock);
  }

  // The index (chips + counts) and the first page are asked for together; the page is drawn as
  // soon as both have answered, or with the page alone if the index cannot be read.
  var indexReady = loadIndex().then(function (list) { index = list; cats = buildCats(); }, function (e) {
    if (window.console) console.warn('Blog list: categories unavailable.', e && e.message);
  });
  indexReady.then(function () {
    readUrl();
    if (cats.length) {
      chips.appendChild(chip('All', ''));
      cats.forEach(function (c) { chips.appendChild(chip(c.label, c.key)); });
    }
    return show(null).then(function () {
      mount();
      section.setAttribute('data-bl-ready', '');
      writeUrl('replace');
    });
  }).catch(function (e) {
    if (window.console) console.warn('Blog list: using the platform list.', e && e.message);
  });
})();
