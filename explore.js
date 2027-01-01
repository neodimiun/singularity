/* Explore: one chart at a time. The nav links are plain anchors to the chart sections; this script hides the sections
 * that are not chosen. Without it, or with explore.html?all, every chart shows and the links jump to them. */
(function () {
  'use strict';
  var nav = document.getElementById('xp-nav');
  if (!nav) return;
  var links = Array.prototype.slice.call(nav.querySelectorAll('a'));
  var views = links.map(function (a) { return document.getElementById(a.hash.slice(1)); });
  var data = document.getElementById('data');

  // phones: one menu in place of the list
  var pick = document.createElement('select');
  pick.className = 'xp-pick';
  pick.setAttribute('aria-label', 'Chart');
  nav.querySelectorAll('h2').forEach(function (h) {
    var g = document.createElement('optgroup');
    g.label = h.textContent;
    for (var n = h.nextElementSibling; n && n.tagName === 'A'; n = n.nextElementSibling) g.appendChild(new Option(n.textContent, n.hash));
    pick.appendChild(g);
  });
  pick.addEventListener('change', function () { location.hash = pick.value; });
  nav.appendChild(pick);
  nav.classList.add('xp-menu');
  if (/[?&]all\b/.test(location.search)) return;   // the menu jumps to a chart
  nav.classList.add('xp-one');

  function show() {
    // "#view=all" and "#view=ai" are the full chart's own links (main_chart.js)
    var hash = /^#view=/.test(location.hash) ? '#full-chart' : location.hash;
    var at = Math.max(0, links.findIndex(function (a) { return a.hash === hash; }));
    views.forEach(function (v, i) { if (v) v.classList.toggle('xp-off', i !== at); });
    links.forEach(function (a, i) { if (i === at) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    data.classList.toggle('xp-off', !data.contains(views[at]));
    pick.value = links[at].hash;
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', show);
  show();
})();
