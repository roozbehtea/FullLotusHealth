/* Review slider: arrows scroll the track one card at a time. Without JS the track still swipes and scrolls. */
(function () {
  document.querySelectorAll('[data-rv]').forEach(function (root) {
    var track = root.querySelector('.rv-track');
    var prev = root.querySelector('.rv-prev');
    var next = root.querySelector('.rv-next');
    if (!track || !prev || !next) return;
    root.classList.add('rv-js');
    var smooth = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    function step() {
      var card = track.querySelector('.rv-card');
      var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      return card ? card.getBoundingClientRect().width + gap : track.clientWidth;
    }
    function update() {
      var max = track.scrollWidth - track.clientWidth - 2;
      prev.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= max;
    }
    prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: smooth }); });
    next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: smooth }); });
    track.addEventListener('scroll', function () { window.requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', update);
    update();
    track.querySelectorAll('.rv-card').forEach(function (card) {
      var p = card.querySelector('blockquote p');
      if (!p || p.scrollHeight <= p.clientHeight + 2) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'rv-more'; b.textContent = 'Read more'; b.setAttribute('aria-expanded', 'false');
      b.addEventListener('click', function () {
        var open = card.classList.toggle('rv-open');
        b.textContent = open ? 'Show less' : 'Read more';
        b.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      p.parentNode.insertAdjacentElement('afterend', b);
    });
  });
})();
