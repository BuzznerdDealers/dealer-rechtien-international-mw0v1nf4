/* Blog listing: category filters, "Latest posts" heading with a live article count, and the card
   grid, all built from the posts in the Posts section.

   The platform draws the blog page's post list into a "post-feed" widget, one page at a time.
   This asks that same widget API for every page of posts (page 1, then 2 ... up to its page count),
   so the filters and the count cover every published post rather than the first page. Each card is
   that post's own title, featured image, category, date and excerpt, linked to its own address.
   Categories are the tags assigned to the posts in the Posts section. The filters offered are every tag the
   posts carry, or the names listed in `preset` below when it is filled in. Nothing about a post is written in here.
   If the posts cannot be loaded, the platform's own list is left on screen. */
(function () {
  var section = document.querySelector('[data-bz-node="bl-latest"]');
  if (!section || !window.fetch) return;
  var widget = section.querySelector('.bz-widget--post-feed');
  var headBlock = section.querySelector('[data-bz-node="bl-latest-h"]');
  var widgetBlock = widget && (widget.closest('[data-bz-node="widget"]') || widget);
  if (!widget || !headBlock) return;

  var PAGE_SIZE = 9;
  var API = '/store/widgets/post-feed';
  var PLACEHOLDER = '/images/post-placeholder.svg';
  var config = {};
  try { config = JSON.parse(widget.getAttribute('data-bz-config') || '{}') || {}; } catch (e) { config = {}; }
  // Category filters. Left empty, the row offers every tag assigned to posts in Posts (most-used first).
  // To pin a fixed set and order instead, list the names here, e.g. ['Service', 'Parts', 'Fleet'].
  var preset = [];

  var posts = [];
  var state = { cat: '', page: 1 };

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function shortDate(s) {
    var d = new Date(s + 'T00:00:00');
    return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  function labels(p) { return (p.tags || []).map(function (t) { return t.label; }).filter(Boolean); }
  function key(s) { return String(s).trim().toLowerCase(); }

  function fetchPage(n) {
    return fetch(API + '?page=' + n, {
      method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', cache: 'no-store',
      body: JSON.stringify({ config: Object.assign({}, config, { page: n, urlTags: [] }) })
    }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function loadAll() {
    return fetchPage(1).then(function (first) {
      var all = (first && first.posts) || [];
      var count = (first && first.pageCount) || 1;
      var rest = [];
      for (var n = 2; n <= count; n++) rest.push(fetchPage(n).then(function (d) { return (d && d.posts) || []; }));
      return Promise.all(rest).then(function (pages) {
        pages.forEach(function (p) { all = all.concat(p); });
        var seen = {};
        return all.filter(function (p) { if (!p || !p.slug || seen[p.slug]) return false; seen[p.slug] = 1; return true; });
      });
    });
  }

  function categories() {
    var found = {}, tally = {}, order = [];
    posts.forEach(function (p) { labels(p).forEach(function (l) {
      var k = key(l);
      if (!found[k]) { found[k] = l; tally[k] = 0; order.push(k); }
      tally[k]++;
    }); });
    var out = [], used = {};
    if (!preset.length) {
      // No list given: offer every tag the posts carry, most-used first.
      return order.slice().sort(function (a, b) { return tally[b] - tally[a] || order.indexOf(a) - order.indexOf(b); })
        .map(function (k) { return found[k]; });
    }
    preset.forEach(function (l) { if (!used[key(l)]) { used[key(l)] = 1; out.push(found[key(l)] || l); } });
    return out;
  }
  function filtered() {
    if (!state.cat) return posts;
    return posts.filter(function (p) { return labels(p).some(function (l) { return key(l) === key(state.cat); }); });
  }

  var chips = el('div', 'bl-chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Filter posts by category');
  var count = el('span', 'bl-count'); count.setAttribute('aria-live', 'polite');
  var grid = el('ul', 'bl-grid');
  var empty = el('p', 'bl-empty', 'No posts in this category yet.'); empty.setAttribute('role', 'status'); empty.hidden = true;
  var pager = el('nav', 'bl-pager'); pager.setAttribute('aria-label', 'Blog pages');
  var older = el('button', 'bl-pager__btn', '← Older entries'); older.type = 'button';
  var info = el('span', 'bl-pager__info');
  var newer = el('button', 'bl-pager__btn', 'Next entries →'); newer.type = 'button';
  pager.appendChild(older); pager.appendChild(info); pager.appendChild(newer);

  function card(p) {
    var li = el('li');
    var art = el('article', 'bl-card');
    var imgLink = el('a'); imgLink.href = p.href; imgLink.tabIndex = -1; imgLink.setAttribute('aria-hidden', 'true');
    var img = el('img', 'bl-card__img');
    img.src = (p.image && p.image.src) || PLACEHOLDER; img.alt = (p.image && p.image.alt) || p.title || '';
    img.loading = 'lazy'; img.decoding = 'async';
    img.addEventListener('error', function () { if (img.getAttribute('src') !== PLACEHOLDER) img.src = PLACEHOLDER; });
    imgLink.appendChild(img); art.appendChild(imgLink);
    var body = el('div', 'bl-card__body');
    var cat = labels(p)[0], dt = p.date ? shortDate(p.date) : '';
    if (cat || dt) {
      var meta = el('p', 'bl-card__meta');
      if (cat) meta.appendChild(el('span', 'bl-card__cat', cat));
      if (dt) meta.appendChild(el('span', 'bl-card__date', dt));
      body.appendChild(meta);
    }
    var h = el('h3', 'bl-card__title'); var a = el('a', '', p.title); a.href = p.href; h.appendChild(a); body.appendChild(h);
    if (p.excerpt) body.appendChild(el('p', 'bl-card__ex', p.excerpt));
    var more = el('a', 'bl-card__more', 'Read more'); more.appendChild(el('span', 'bl-card__arrow', '→')); more.href = p.href; more.setAttribute('aria-label', 'Read more: ' + p.title); body.appendChild(more);
    art.appendChild(body); li.appendChild(art); return li;
  }

  function writeUrl() {
    var q = []; if (state.cat) q.push('category=' + encodeURIComponent(state.cat)); if (state.page > 1) q.push('page=' + state.page);
    try { history.replaceState(null, '', location.pathname + (q.length ? '?' + q.join('&') : '') + location.hash); } catch (e) { /* ignore */ }
  }
  function render(scroll) {
    var list = filtered(); var pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (state.page > pages) state.page = pages; if (state.page < 1) state.page = 1;
    var slice = list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    while (grid.firstChild) grid.removeChild(grid.firstChild);
    slice.forEach(function (p) { grid.appendChild(card(p)); });
    empty.hidden = list.length > 0; grid.hidden = list.length === 0;
    count.textContent = list.length + (list.length === 1 ? ' article' : ' articles');
    [].forEach.call(chips.children, function (b) { var on = (b.getAttribute('data-cat') || '') === state.cat; b.classList.toggle('is-active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    pager.hidden = pages <= 1; info.textContent = 'Page ' + state.page + ' of ' + pages;
    older.disabled = state.page >= pages; newer.disabled = state.page <= 1;
    writeUrl();
    if (scroll) window.scrollTo({ top: headBlock.getBoundingClientRect().top + window.pageYOffset - 24, behavior: 'smooth' });
  }
  function chip(label, value) {
    var b = el('button', 'bl-chip', label); b.type = 'button'; b.setAttribute('data-cat', value); b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', function () { state.cat = value; state.page = 1; render(false); });
    return b;
  }
  older.addEventListener('click', function () { state.page++; render(true); });
  newer.addEventListener('click', function () { state.page--; render(true); });

  loadAll().then(function (list) {
    if (!list.length) return;
    posts = list;
    var cats = categories();
    if (cats.length) {
      chips.appendChild(chip('All', ''));
      cats.forEach(function (c) { chips.appendChild(chip(c, c)); });
    }
    var q = new URLSearchParams(location.search);
    var want = q.get('category');
    if (want) { var hit = categories().filter(function (c) { return key(c) === key(want); })[0]; if (hit) state.cat = hit; }
    var pg = parseInt(q.get('page') || '1', 10); if (pg > 0) state.page = pg;
    if (cats.length) headBlock.parentNode.insertBefore(chips, headBlock);
    (headBlock.querySelector('.bz-container') || headBlock).appendChild(count);
    widgetBlock.parentNode.insertBefore(grid, widgetBlock);
    widgetBlock.parentNode.insertBefore(empty, widgetBlock);
    widgetBlock.parentNode.insertBefore(pager, widgetBlock);
    section.setAttribute('data-bl-ready', '');
    render(false);
  }).catch(function (e) { if (window.console) console.warn('Blog list: using the platform list.', e && e.message); });
})();
