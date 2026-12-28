/* Review notes: the arrows move one note at a time. Without JS the row still swipes and scrolls. */
(function () {
  var track = document.querySelector('.hr-track');
  var prev = document.querySelector('.hr-prev');
  var next = document.querySelector('.hr-next');
  if (!track || !prev || !next || track.children.length < 2) return;
  function step(d) {
    var smooth = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    track.scrollBy({ left: d * (track.children[1].offsetLeft - track.children[0].offsetLeft), behavior: smooth });
  }
  function update() {
    prev.disabled = track.scrollLeft < 8;
    next.disabled = track.scrollLeft > track.scrollWidth - track.clientWidth - 8;
  }
  prev.addEventListener('click', function () { step(-1); });
  next.addEventListener('click', function () { step(1); });
  track.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
})();
