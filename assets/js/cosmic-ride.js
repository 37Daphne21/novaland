import { t } from './locales.js';

const duration = 5000;
const chargeAt = 1700;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

export function createSparkRide(stage, caption, onFinish) {
  const canvas = stage.querySelector('[data-cosmic-ride]');
  const replay = stage.querySelector('[data-cosmic-replay]');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    onFinish?.();
    return () => {};
  }
  let start;
  let frame;
  let currentKey;
  canvas.hidden = false;

  function stroke(points, color, width = 1, glow = 0) {
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.shadowColor = color;
    ctx.shadowBlur = glow;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  function draw(ms) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const horizon = h * .46;
    const time = ms / 1000;
    const charge = Math.max(0, time - chargeAt / 1000);
    const bend = Math.min(1, charge / 2.5);
    const travel = time * 1.4 + charge * charge * .85;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#05091b');
    sky.addColorStop(.48, '#211b3e');
    sky.addColorStop(1, '#080c16');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    for (let i = 1; i <= 95; i++) {
      ctx.fillStyle = i % 8 ? '#a1bbd85c' : '#e7eaff';
      ctx.fillRect((i * 107.13) % w, (i * 31.53) % horizon, i % 8 ? 1 : 2, 1);
    }
    for (let i = 0; i < 36; i++) {
      const x = i * w / 35;
      const height = (9 + (i * 19 % 53)) * h / 720;
      ctx.fillStyle = '#111425';
      ctx.fillRect(x, horizon - height, w / 46, height + 7);
      stroke([[x + 3, horizon - height + 4], [x + 3, horizon - height + 7]], i > 20 ? '#eb75bd' : '#ffd88a');
    }

    const towerX = w * (.26 - bend * .21);
    const towerY = horizon - h * .31;
    stroke([[towerX - w * .045, horizon], [towerX, towerY], [towerX + w * .045, horizon]], '#ffae54', 3, 14);
    for (let i = 1; i < 7; i++) {
      const span = w * .045 * i / 7;
      const y = towerY + (h * .31 * i / 7);
      stroke([[towerX - span, y], [towerX + span, y]], '#ffbf63', 1, 8);
    }

    const wheelX = w * (.82 - bend * .16);
    const wheelY = horizon - h * .1;
    const radius = Math.min(w * .09, h * .14) * (.52 + bend * .48);
    ctx.beginPath();
    ctx.arc(wheelX, wheelY, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#fa80c4';
    ctx.shadowColor = '#fa80c4';
    ctx.shadowBlur = 13;
    ctx.stroke();
    ctx.shadowBlur = 0;
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4 + time * .19;
      stroke([[wheelX, wheelY], [wheelX + Math.cos(angle) * radius, wheelY + Math.sin(angle) * radius]], '#aa538b');
    }

    const point = (z, side) => [
      w * (.5 + bend * .22 * (1 - z) ** 2 + side * (.008 + .28 * z)),
      horizon + h * .57 * z
    ];
    for (let i = 18; i >= 0; i--) {
      const z = ((i + travel % 1) / 19) ** 2;
      stroke([point(z, -1.2), point(z, 1.2)], '#354264', 1 + 6 * z);
    }
    for (const side of [-1, 1]) {
      const rail = Array.from({ length: 22 }, (_, i) => point(i / 21, side));
      stroke(rail, '#48516d', 7);
      stroke(rail, charge ? '#ffbd66' : '#8a8dfa', 2, 10);
      if (charge && charge < .85) {
        const pulse = Math.min(.94, charge / .85);
        stroke([point(Math.max(0, pulse - .13), side), point(pulse, side)], '#fff1c9', 5, 22);
      }
    }
    const deck = [[w * .31, h], [w * .39, h * .89], [w * .61, h * .89], [w * .69, h], [w * .31, h]];
    ctx.fillStyle = '#101728';
    ctx.beginPath();
    deck.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.fill();
    stroke(deck, charge ? '#ac7543' : '#4d5981', 2);
    for (let i = 0; i < 5; i++) {
      const x = w * (.45 + i * .025);
      stroke([[x - 3, h * .93], [x + 3, h * .93]], charge ? '#ffc86f' : '#747eb0', 2, charge ? 8 : 0);
    }
  }

  function tick(now) {
    start ??= now;
    const elapsed = Math.min(duration, now - start);
    const key = elapsed < chargeAt ? 'rideApproach' : elapsed < 3200 ? 'rideCharge' : 'rideWonder';
    if (key !== currentKey) {
      caption.textContent = t('cosmic.voyage.' + key);
      currentKey = key;
      if (reducedMotion.matches) draw(elapsed);
    }
    if (!reducedMotion.matches || elapsed === duration) draw(elapsed);
    if (elapsed < duration) frame = window.requestAnimationFrame(tick);
    else if (onFinish) onFinish();
    else replay.hidden = false;
  }

  function play() {
    window.cancelAnimationFrame(frame);
    start = undefined;
    currentKey = undefined;
    replay.hidden = true;
    frame = window.requestAnimationFrame(tick);
  }

  const resize = () => draw(start === undefined ? 0 : Math.min(duration, performance.now() - start));
  if (!onFinish) replay.addEventListener('click', play);
  window.addEventListener('resize', resize);
  play();
  return () => {
    window.cancelAnimationFrame(frame);
    window.removeEventListener('resize', resize);
    replay.removeEventListener('click', play);
    canvas.hidden = true;
  };
}
