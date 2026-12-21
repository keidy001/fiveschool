export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'confetti-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  document.body.append(canvas);
  const ctx = canvas.getContext('2d')!;
  const colors = ['#fce38a', '#d4af37', '#f59e0b', '#ffffff', '#1f8a4d'];
  const pieces = Array.from({ length: 110 }, (_, i) => {
    const a = Math.random() * Math.PI * 2;
    const v = Math.random() * 11 + 4;
    return { x: canvas.width / 2, y: canvas.height * 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, s: Math.random() * 7 + 4, c: colors[i % colors.length], r: Math.random() * 6, vr: (Math.random() - 0.5) / 4, life: 1 };
  });
  const frame = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of pieces) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.28; p.vx *= 0.985; p.r += p.vr; p.life -= 0.014;
      if (p.life <= 0) continue;
      alive = true;
      ctx.save();
      ctx.globalAlpha = p.life;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
      ctx.restore();
    }
    if (alive) requestAnimationFrame(frame);
    else canvas.remove();
  };
  frame();
}
