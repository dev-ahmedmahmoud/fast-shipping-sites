/* Scroll-controlled "before -> after" motion.
   Scroll DOWN = the transformation plays forward, scroll UP = it plays backward.
   No libraries. Usage:
     <div class="scrub" data-frames="media/tanta/transformations/frames/01-central-garden/"
          data-count="79" data-poster="media/tanta/transformations/01-central-garden-before.webp"></div>
     <script src="scroll-scrub.js" defer></script>
   Options (data- attributes): data-pattern (default "f%03d.webp"), data-start (default 1),
   data-from / data-to (viewport positions in %, default 85 -> 25: the block centre travels from 85% to 25% of the screen height),
   data-ease (0..1 smoothing, default 0.18). */
(function () {
  function pad(n, w) { n = String(n); while (n.length < w) n = '0' + n; return n; }
  function fname(pattern, i) { return pattern.replace(/%0?(\d*)d/, function (_, w) { return pad(i, +w || 1); }); }
  function init(el) {
    var dir = el.dataset.frames, pattern = el.dataset.pattern || 'f%03d.webp';
    var count = +el.dataset.count, start = +(el.dataset.start || 1);
    var from = +(el.dataset.from || 85) / 100, to = +(el.dataset.to || 25) / 100, ease = +(el.dataset.ease || 0.18);
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var canvas = document.createElement('canvas'); canvas.style.cssText = 'display:block;width:100%;height:auto;border-radius:inherit';
    var ctx = canvas.getContext('2d'); el.appendChild(canvas);
    var imgs = [], loaded = 0, cur = 0, target = 0, raf = 0, started = false;
    function draw(i) {
      var k = i; while (k >= 0 && !(imgs[k] && imgs[k].complete && imgs[k].naturalWidth)) k--;      // nearest loaded frame
      if (k < 0) { k = i; while (k < count && !(imgs[k] && imgs[k].complete && imgs[k].naturalWidth)) k++; }
      var im = imgs[k]; if (!im || !im.naturalWidth) return;
      if (canvas.width !== im.naturalWidth) { canvas.width = im.naturalWidth; canvas.height = im.naturalHeight; }
      ctx.drawImage(im, 0, 0);
    }
    function load() {
      if (started) return; started = true;
      for (var i = 0; i < count; i++) { var im = new Image(); im.decoding = 'async'; im.src = dir + fname(pattern, start + i); imgs.push(im); if (i === 0) im.onload = function () { draw(0); }; }
    }
    function progress() {
      var r = el.getBoundingClientRect(), vh = window.innerHeight, cy = r.top + r.height / 2;
      return Math.min(1, Math.max(0, (from * vh - cy) / ((from - to) * vh)));
    }
    function tick() {
      raf = 0; target = progress(); cur += (target - cur) * ease; if (Math.abs(target - cur) < 0.002) cur = target;
      draw(Math.round(cur * (count - 1))); if (cur !== target) raf = requestAnimationFrame(tick);
    }
    function onScroll() { if (!raf) raf = requestAnimationFrame(tick); }
    if (el.dataset.poster) { var p = new Image(); p.src = el.dataset.poster; p.onload = function () { if (!loaded) { canvas.width = p.naturalWidth; canvas.height = p.naturalHeight; ctx.drawImage(p, 0, 0); } }; }
    if (reduce) { load(); imgs[count - 1] && (imgs[count - 1].onload = function () { draw(count - 1); }); return; }
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { if (es[0].isIntersecting) { load(); onScroll(); } }, { rootMargin: '600px 0px' }) : null;
    if (io) io.observe(el); else load();
    window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', onScroll);
    onScroll();
  }
  function boot() { Array.prototype.forEach.call(document.querySelectorAll('.scrub'), init); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
