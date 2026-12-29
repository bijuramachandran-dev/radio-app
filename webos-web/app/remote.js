// LG remote: arrows move focus, colour and media keys control playback, Back returns or exits.
(function () {
  var header = document.querySelector('header'), main = document.querySelector('main'), last = null;
  function id(x) { return document.getElementById(x); }
  function fit() { main.style.paddingTop = header.offsetHeight + 'px'; }
  function items() {
    return Array.prototype.filter.call(document.querySelectorAll('button,input:not([type=range]),select,.st'), function (n) {
      return !n.disabled && n.offsetWidth > 0 && n.offsetHeight > 0;
    });
  }
  function focusOn(el) {
    el.focus();
    if (header.contains(el)) return;
    var r = el.getBoundingClientRect(), top = header.getBoundingClientRect().bottom + 10;
    if (r.top < top) window.scrollBy(0, r.top - top);
    else if (r.bottom > window.innerHeight - 10) window.scrollBy(0, r.bottom - window.innerHeight + 10);
  }
  function move(dir) {
    var from = document.activeElement, list = items(), best = null, bestScore = Infinity;
    if (list.indexOf(from) < 0) { focusOn(document.querySelector('.st') || id('t-browse')); return; }
    var a = from.getBoundingClientRect();
    list.forEach(function (n) {
      if (n === from) return;
      // up and down go station to station, not onto a star
      if ((dir === 'up' || dir === 'down') && n.classList.contains('star') && !from.classList.contains('star')) return;
      var b = n.getBoundingClientRect(), horizontal = dir === 'left' || dir === 'right';
      var gap = dir === 'left' ? a.left - b.right : dir === 'right' ? b.left - a.right : dir === 'up' ? a.top - b.bottom : b.top - a.bottom;
      // the favourite star sits inside its card, so allow moving into and out of it
      var inside = from.contains(n) ? dir === 'right' : n.contains(from) ? dir === 'left' : false;
      if (!inside && (from.contains(n) || n.contains(from) || gap < -2)) return;
      var side = horizontal ? Math.abs((b.top + b.height / 2) - (a.top + a.height / 2))
                            : Math.abs((b.left + b.width / 2) - (a.left + a.width / 2));
      var score = inside ? 0 : Math.max(gap, 0) + side * (horizontal ? 4 : 1);
      if (score < bestScore) { bestScore = score; best = n; }
    });
    if (best) focusOn(best);
  }
  // Lists are redrawn after OK, so remember what was focused and put focus back.
  function key(el) {
    if (el.id) return '#' + el.id;
    var names = ['data-i', 'data-f', 'data-g', 'data-l'];
    for (var i = 0; i < names.length; i++) {
      var v = el.getAttribute(names[i]);
      if (v !== null) return '[' + names[i] + '="' + v + '"]';
    }
    return null;
  }
  document.addEventListener('focus', function (e) { if (e.target.getAttribute) last = key(e.target) || last; }, true);
  new MutationObserver(function () {
    fit();
    if (document.activeElement === document.body && last) {
      var el = document.querySelector(last);
      if (el) el.focus();
    }
  }).observe(document.body, { childList: true, subtree: true });

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode, el = document.activeElement, dir = { 37: 'left', 38: 'up', 39: 'right', 40: 'down' }[k];
    if (dir) {
      if (el.tagName === 'INPUT' && ((k === 37 && el.selectionStart > 0) || (k === 39 && el.selectionEnd < el.value.length))) return;
      e.preventDefault(); move(dir); return;
    }
    if (k === 461) {
      e.preventDefault();
      if (el.tagName === 'INPUT' || el.tagName === 'SELECT') focusOn(id('t-browse'));
      else if (id('t-browse').getAttribute('aria-selected') !== 'true') { id('t-browse').click(); focusOn(id('t-browse')); }
      else window.close();
    } else if (k === 403) id('favNow').click();
    else if (k === 404) { id('t-favs').click(); focusOn(id('t-favs')); }
    else if (k === 405) id('play').click();
    else if (k === 415) { if (id('audio').paused) id('play').click(); }
    else if (k === 19 || k === 413) id('audio').pause();
    else if (k === 406) {
      var cards = document.querySelectorAll('.st');
      if (cards.length) cards[Math.floor(Math.random() * cards.length)].click();
    }
  });
  window.addEventListener('load', fit);
  fit();
  focusOn(id('t-browse'));
})();
