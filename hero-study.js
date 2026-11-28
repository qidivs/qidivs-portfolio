// Decorative studies have their own lifecycle, independent of portfolio navigation.
(() => {
  const study = document.querySelector('.hero-study');
  const canvas = study.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const cols = 40, rows = 16;
  const tau = Math.PI * 2;
  const vertices = [];
  const edges = [];
  for (let col = 0; col < cols; col++) {
    const u = tau * col / cols;
    for (let row = 0; row < rows; row++) {
      const v = tau * row / rows;
      const rim = 64 + 29 * Math.cos(v);
      vertices.push([rim * Math.cos(u), rim * Math.sin(u), 29 * Math.sin(v)]);
      const index = col * rows + row;
      edges.push([index, ((col + 1) % cols) * rows + row, row === 2]);
      edges.push([index, col * rows + (row + 1) % rows, col === 8]);
    }
  }

  let visible = false, running = false, frame = 0, last = 0, phase = .55;
  let aimX = 0, aimY = 0, tiltX = 0, tiltY = 0;
  function paint() {
    const size = canvas.clientWidth;
    if (!size || !ctx) return;
    const scale = Math.min(devicePixelRatio || 1, 2);
    const width = Math.round(size * scale), height = Math.round(canvas.clientHeight * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(width / 320, 0, 0, height / 260, 0, 0);
    ctx.clearRect(0, 0, 320, 260);
    const a = phase + tiltX, b = .69 + tiltY;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const points = vertices.map(([x,y,z]) => {
      const axis = x * sa + y * ca;
      const depth = axis * sb + z * cb;
      const lens = 1.52 * 450 / (450 - depth);
      const px = (x * ca - y * sa) * lens;
      const py = (axis * cb - z * sb) * lens;
      // Tilt the circular silhouette diagonally in the image plane.
      return [160 + px * .94 - py * .342, 124 + px * .342 + py * .94, depth];
    });
    // Far edges recede, as in an editor's wireframe viewport.
    edges.sort((a,b) => (points[a[0]][2] + points[a[1]][2]) - (points[b[0]][2] + points[b[1]][2]));
    for (const [from,to,selected] of edges) {
      const p = points[from], q = points[to];
      const depth = Math.max(0, Math.min(1, .5 + (p[2] + q[2]) / 250));
      ctx.globalAlpha = selected ? .52 + .48 * depth : .10 + .70 * depth * depth;
      ctx.strokeStyle = selected ? '#ff3844' : '#eeeae6';
      ctx.lineWidth = selected ? 1.65 : .85;
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo(q[0], q[1]);
      ctx.stroke();
    }
  }

  function tick(now) {
    if (!last || now - last >= 1000 / 32) {
      if (last) phase += Math.min(now - last, 100) * .00014;
      last = now;
      tiltX += (aimX - tiltX) * .11;
      tiltY += (aimY - tiltY) * .11;
      paint();
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    const active = visible && !document.hidden && !document.querySelector('dialog[open]');
    study.classList.toggle('is-visible', active);
    const mesh = active && !document.body.classList.contains('mode-art') && ctx;
    const animate = Boolean(mesh && !reduced.matches);
    if (running !== animate) {
      running = animate;
      cancelAnimationFrame(frame);
      last = 0;
      if (running) frame = requestAnimationFrame(tick);
    }
    if (mesh && !animate) paint();
  }
  function aim(x, y) {
    aimX = x * .22;
    aimY = y * .16;
    study.style.setProperty('--pen-x', (4 * x) + 'px');
    study.style.setProperty('--pen-y', (3 * y) + 'px');
  }
  study.addEventListener('pointermove', event => {
    if (reduced.matches || event.pointerType === 'touch') return;
    const rect = study.getBoundingClientRect();
    aim(2 * (event.clientX - rect.left) / rect.width - 1, 2 * (event.clientY - rect.top) / rect.height - 1);
  });
  study.addEventListener('pointerleave', () => aim(0, 0));
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(study);
  new ResizeObserver(sync).observe(study);
  new MutationObserver(sync).observe(document.body, {attributes: true, attributeFilter: ['class']});
  const dialogChanges = new MutationObserver(sync);
  document.querySelectorAll('dialog').forEach(dialog => dialogChanges.observe(dialog, {attributes: true, attributeFilter: ['open']}));
  reduced.addEventListener('change', () => { aim(0, 0); tiltX = tiltY = 0; sync(); });
  document.addEventListener('visibilitychange', sync);
})();
