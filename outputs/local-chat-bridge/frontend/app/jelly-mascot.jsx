'use client';

import { useEffect, useRef } from 'react';

const WIDTH = 1000;
const HEIGHT = 416;
const SPRITE_WIDTH = 768;
const SPRITE_HEIGHT = 896;
const SPRITE_SCALE = 1 / 2.4;
const FUR_SPRITES = '/assets/zyro-mascot-fur.webp';
const GLASS_SPRITES = '/assets/zyro-mascot-glass.webp';
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function gradient(ctx, x, y, radius, stops) {
  const fill = ctx.createRadialGradient(x, y, 0, x, y, radius);
  for (const [at, color] of stops) fill.addColorStop(at, color);
  return fill;
}

function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawSprite(ctx, sprites, column) {
  const width = SPRITE_WIDTH * SPRITE_SCALE;
  const height = SPRITE_HEIGHT * SPRITE_SCALE;
  ctx.drawImage(sprites, column * SPRITE_WIDTH, 0, SPRITE_WIDTH, SPRITE_HEIGHT,
    -width / 2, -height / 2, width, height);
}

function drawBody(ctx, sprites, turn, lookY, blink, squash, happy) {
  ctx.save();
  ctx.transform(1 + squash - Math.abs(turn) * .018, 0, -turn * .025, 1 - squash * .82, 0, 0);
  drawSprite(ctx, sprites, 1);

  // Bend the same eye outline into the dance expression as the lids close.
  const corner = 9 * happy;
  const top = -31 + 21 * happy;
  const bottom = 31 - 34 * happy;
  const upperHandle = corner + (top - corner) * .55;
  const lowerHandle = corner + 17 - 14 * happy;
  ctx.translate(turn * 17, lookY * 8);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 40 * (1 - Math.abs(turn) * .09), 5);
    ctx.scale(1 - side * turn * .13, blink);

    ctx.beginPath();
    ctx.moveTo(-21, corner);
    ctx.bezierCurveTo(-21, upperHandle, -12, top, 0, top);
    ctx.bezierCurveTo(12, top, 21, upperHandle, 21, corner);
    ctx.bezierCurveTo(21, lowerHandle, 12, bottom, 0, bottom);
    ctx.bezierCurveTo(-12, bottom, -21, lowerHandle, -21, corner);
    ctx.closePath();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ccc5';
    ctx.stroke();
    ctx.fillStyle = gradient(ctx, -8, -12, 45, [
      [0, '#292929'], [.42, '#101010'], [1, '#090909'],
    ]);
    ctx.fill();

    ctx.clip();
    ctx.globalAlpha = 1 - happy;
    ctx.scale(1, 1 - happy * .64);
    ellipse(ctx, -7 + turn * 2, -13 + lookY * 2, 6, 8, '#f4f4f4');
    ellipse(ctx, 7, 12, 3, 4, '#bdbdbd8a');

    ctx.restore();
  }
  ctx.restore();
}

function drawBracket(ctx, sprites, column, x, y, rotation, turn) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(1 - turn * .08, 1);
  drawSprite(ctx, sprites, column);
  ctx.restore();
}

function drawDroplet(ctx, x, y, r) {
  ellipse(ctx, x, y, r, r, gradient(ctx, x - r * .4, y - r * .5, r * 1.7, [
    [0, '#eee'], [.22, '#a3a3a3'], [.55, '#555'], [.86, '#373737'], [1, '#b9b9b9'],
  ]));
  ellipse(ctx, x - r * .3, y - r * .4, r * .24, r * .11, '#eee');
}

function paint(ctx, sprites, time, lookX, lookY, proximity, blink, dancePhase) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  if (!sprites.complete || !sprites.naturalWidth) return;

  const step = Math.sin(dancePhase);
  const bounce = (1 - Math.cos(dancePhase * 2)) / 2;
  const hop = -16 * bounce * proximity;
  const sway = step * 12 * proximity;
  const bob = Math.sin(time * 1.45) * 6;
  const landing = (1 - bounce) ** 3;
  const squash = Math.sin(time * 1.45 - .7) * .005 + (.027 * landing - .018 * bounce) * proximity;
  const turn = lookX * .8 + step * .24 * proximity;

  // The shadow stays in place as the character lifts away from it.
  ctx.save();
  ctx.translate(500 + lookX * 5, 366);
  ctx.scale(1, .14);
  const shadowSize = 338 - hop * 2;
  ellipse(ctx, 0, 0, shadowSize, shadowSize, gradient(ctx, 0, 0, shadowSize, [
    [0, '#040404a0'], [.47, '#09090942'], [1, '#09090900'],
  ]));
  ctx.restore();

  ctx.save();
  ctx.translate(500, 202 + bob + lookY * 5);
  ctx.scale(1.12, 1.12);
  ctx.save();
  ctx.translate(0, hop * .24);
  ctx.globalAlpha = .68;
  drawDroplet(ctx, -312, -100 + Math.sin(time * 1.4) * 7, 8);
  drawDroplet(ctx, 269, -116 + Math.cos(time * 1.6) * 6, 12);
  drawDroplet(ctx, 322, 62 + Math.sin(time * 1.3) * 9, 6);
  drawDroplet(ctx, -258, 118 + Math.cos(time * 1.2) * 6, 10);
  ctx.restore();

  // The brackets follow the body a fraction of a beat later.
  const follow = Math.sin(dancePhase - .55) * proximity;
  const spread = proximity * (5 + bounce * 7);
  ctx.translate(sway * .3, hop * .48);
  drawBracket(ctx, sprites, 0, -225 - spread + lookX * 4,
    3 + Math.sin(time * 1.45 - .45) * 4 - follow * 9,
    lookX * .026 - follow * .085, turn);
  drawBracket(ctx, sprites, 2, 225 + spread + lookX * 4,
    -2 + Math.sin(time * 1.45 - 1) * 4 + follow * 9,
    lookX * .026 - follow * .085, -turn);

  ctx.translate(lookX * 10 + sway * .55, hop * .52 + squash * 82);
  ctx.rotate(lookX * .04 + Math.sin(time * 1.25) * .015 + step * .064 * proximity);
  const expression = clamp((proximity - .17) / .72, 0, 1);
  const happy = expression * expression * (3 - 2 * expression) * .85;
  drawBody(ctx, sprites, turn, lookY, blink, squash, happy);
  ctx.restore();
}

export function JellyMascot() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sprites = new Image();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let visible = true;
    let time = 0;
    let previous = 0;
    let nextBlink = 3.1;
    let blinkAge = 1;
    let targetX = 0;
    let targetY = 0;
    let targetProximity = 0;
    let lookX = 0;
    let lookY = 0;
    let velocityX = 0;
    let velocityY = 0;
    let proximity = 0;
    let dancePhase = 0;

    function render() {
      paint(ctx, sprites, time, lookX, lookY, proximity,
        Math.max(.08, 1 - Math.sin(Math.min(blinkAge / .23, 1) * Math.PI)), dancePhase);
    }

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(bounds.width * ratio));
      canvas.height = Math.max(1, Math.round(bounds.height * ratio));
      ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
      render();
    }

    function tick(now) {
      frame = 0;
      const dt = previous ? Math.min((now - previous) / 1000, 1 / 30) : 0;
      previous = now;
      time += dt;
      blinkAge += dt;
      if (time >= nextBlink) {
        blinkAge = 0;
        nextBlink = time + 3.4 + Math.random() * 2;
      }
      const damping = Math.exp(-15 * dt);
      velocityX = (velocityX + (targetX - lookX) * 98 * dt) * damping;
      velocityY = (velocityY + (targetY - lookY) * 98 * dt) * damping;
      lookX += velocityX * dt;
      lookY += velocityY * dt;
      proximity += (targetProximity - proximity) * (1 - Math.exp(-4.5 * dt));
      dancePhase += dt * Math.PI * 2 * (.48 + proximity * .16);
      render();
      frame = requestAnimationFrame(tick);
    }

    function updateAnimation() {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
      if (visible && !document.hidden && !reducedMotion.matches && sprites.naturalWidth) {
        frame = requestAnimationFrame(tick);
      } else if (reducedMotion.matches) {
        time = 0;
        nextBlink = 3.1;
        lookX = lookY = velocityX = velocityY = proximity = dancePhase = 0;
        blinkAge = 1;
        render();
      }
    }

    function pointerMove(event) {
      if (event.pointerType === 'touch') return;
      const bounds = canvas.getBoundingClientRect();
      targetX = clamp((event.clientX - bounds.left - bounds.width / 2) / (bounds.width * .43), -1, 1);
      targetY = clamp((event.clientY - bounds.top - bounds.height * .47) / (bounds.height * .85), -1, 1);
      const horizontalDistance = (event.clientX - bounds.left - bounds.width / 2) / (bounds.width * .4);
      const verticalDistance = (event.clientY - bounds.top - bounds.height * .48) / (bounds.height * .55);
      const distance = Math.hypot(horizontalDistance, verticalDistance);
      const nearby = clamp((1.35 - distance) / .45, 0, 1);
      targetProximity = nearby;
    }

    function resetPointer(event) {
      if (event.type === 'pointerout' && event.relatedTarget) return;
      targetX = targetY = targetProximity = 0;
    }

    function spritesLoaded() {
      render();
      updateAnimation();
    }

    function loadFallback() {
      sprites.src = GLASS_SPRITES;
    }

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      updateAnimation();
    });
    intersectionObserver.observe(canvas);
    window.addEventListener('pointermove', pointerMove, { passive: true });
    window.addEventListener('pointerout', resetPointer);
    window.addEventListener('blur', resetPointer);
    document.addEventListener('visibilitychange', updateAnimation);
    reducedMotion.addEventListener('change', updateAnimation);
    sprites.addEventListener('load', spritesLoaded);
    sprites.addEventListener('error', loadFallback, { once: true });
    sprites.src = FUR_SPRITES;
    resize();
    updateAnimation();

    return () => {
      cancelAnimationFrame(frame);
      sprites.removeEventListener('load', spritesLoaded);
      sprites.removeEventListener('error', loadFallback);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      window.removeEventListener('pointermove', pointerMove);
      window.removeEventListener('pointerout', resetPointer);
      window.removeEventListener('blur', resetPointer);
      document.removeEventListener('visibilitychange', updateAnimation);
      reducedMotion.removeEventListener('change', updateAnimation);
    };
  }, []);

  return <canvas ref={canvasRef} className="hero-artwork jelly-mascot" width={1000} height={416}
    role="img" aria-label="A round, charcoal-furred mascot framed by furry code brackets." />;
}
