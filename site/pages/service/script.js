/* Star ratings: the testimonials block draws "★★★★★" in a <p aria-label="5 out of 5">. A paragraph
   cannot carry a name, so screen readers skip the label and read the star glyphs one by one.
   Give each rating the image role and the full phrase, "5 out of 5 stars". Nothing visual changes.
   (Without script the stars are still there, read as plain text.) */
(function () {
  document.querySelectorAll('[data-bz-node="voices-list"] .bz-stars').forEach(function (el) {
    var m = /(\d)\s*out of\s*5/i.exec(el.getAttribute('aria-label') || '');
    var n = m ? m[1] : String((el.textContent.match(/★/g) || []).length || 5);
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', n + ' out of 5 stars');
  });
})();
