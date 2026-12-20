'use client';

import { useEffect, useRef } from 'react';

const WIDTH = 1000;
const HEIGHT = 416;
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

function softLight(ctx, x, y, radius, stops) {
  ctx.fillStyle = gradient(ctx, x, y, radius, stops);
  ctx.fillRect(-180, -180, 360, 360);
}

function jellyPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-124, 42);
  ctx.bezierCurveTo(-143, -15, -129, -86, -86, -121);
  ctx.bezierCurveTo(-52, -150, 12, -155, 58, -135);
  ctx.bezierCurveTo(113, -112, 140, -60, 136, 3);
  ctx.bezierCurveTo(133, 73, 101, 133, 38, 143);
  ctx.bezierCurveTo(-29, 160, -105, 112, -124, 42);
  ctx.closePath();
}

function drawBody(ctx, lookX, lookY, blink, squash, happy) {
  ctx.save();
  ctx.scale(1 + squash, 1 - squash * .7);
  jellyPath(ctx);
  ctx.fillStyle = gradient(ctx, -56, -101, 290, [
    [0, '#a9adb2ee'], [.26, '#777b82dc'], [.5, '#494d54d9'],
    [.74, '#202328ea'], [.9, '#7b8188ed'], [1, '#c5c9cd'],
  ]);
  ctx.shadowColor = '#a3abb125';
  ctx.shadowBlur = 28;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.clip();

  // Transmitted light gathers around the lower, thicker part of the jelly.
  softLight(ctx, 26, 124, 153, [
    [0, '#afb9ba50'], [.29, '#b5bbc03c'], [.6, '#7d868a18'], [1, '#7d868a00'],
  ]);
  softLight(ctx, -75, -93, 108, [
    [0, '#e5e8eb55'], [.45, '#c3c8cc22'], [1, '#ffffff00'],
  ]);
  softLight(ctx, 100, 4, 98, [
    [0, '#c0c6ca28'], [.47, '#9ca3ac12'], [1, '#9ca3ac00'],
  ]);

  softLight(ctx, -14, 140, 112, [
    [0, '#bec9c555'], [.55, '#abb3b624'], [1, '#abb3b600'],
  ]);

  // A double edge and curved reflections make the material read as molded glass.
  jellyPath(ctx);
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#b8c0c46b';
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#e4e8eb91';
  ctx.stroke();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-111, -42);
  ctx.bezierCurveTo(-105, -84, -78, -114, -38, -127);
  ctx.strokeStyle = '#eef1f4a8';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(79, 109);
  ctx.bezierCurveTo(104, 84, 117, 55, 120, 18);
  ctx.strokeStyle = '#d1d8d57a';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.save();
  ctx.translate(-54, -91);
  ctx.rotate(-.38);
  ellipse(ctx, 0, 0, 36, 18, gradient(ctx, -7, -8, 48, [
    [0, '#ffffff'], [.68, '#e9ecefe1'], [1, '#ccd1d76b'],
  ]));
  ellipse(ctx, 43, 0, 8, 5, '#f0f2f3af');
  ctx.restore();

  // The gaze melts into upward-curved happy eyes as the dance takes over.
  ctx.translate(lookX * 12, lookY * 9);
  for (const x of [-43, 43]) {
    ctx.save();
    ctx.translate(x, -4);

    if (happy < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - happy;
      ctx.scale(1, blink * (1 - happy * .64));
      ellipse(ctx, 0, 0, 24, 34, '#b1b5be44');
      ellipse(ctx, 0, 0, 21, 31, gradient(ctx, -8, -12, 45, [
        [0, '#252930'], [.42, '#0e1014'], [1, '#08090b'],
      ]));
      ellipse(ctx, -6 + lookX * 2, -12 + lookY * 2, 7, 10, '#fafbfc');
      ellipse(ctx, 8, 12, 3.8, 5.5, '#adb7c0ac');
      ctx.restore();
    }

    if (happy > 0) {
      ctx.globalAlpha = happy;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-21, 9);
      ctx.bezierCurveTo(-11, -16, 11, -16, 21, 9);
      ctx.lineWidth = 12;
      ctx.strokeStyle = '#b1b5be55';
      ctx.stroke();
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#101216';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-13, -3);
      ctx.quadraticCurveTo(-5, -10, 3, -7);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fafbfc45';
      ctx.stroke();
    }

    ctx.restore();
  }
  ctx.restore();
}

function drawBracket(ctx, x, y, direction, rotation) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(direction, 1);
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(43, -104);
    ctx.lineTo(-48, 0);
    ctx.lineTo(43, 104);
  };
  const material = ctx.createLinearGradient(-65, -100, 65, 110);
  material.addColorStop(0, '#b2b8bd');
  material.addColorStop(.2, '#858b91e0');
  material.addColorStop(.48, '#40454bd9');
  material.addColorStop(.72, '#555c62dc');
  material.addColorStop(1, '#909a97');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  shape();
  ctx.lineWidth = 58;
  ctx.strokeStyle = '#9da6ac7f';
  ctx.shadowColor = '#aebbc020';
  ctx.shadowBlur = 20;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 54;
  ctx.strokeStyle = material;
  ctx.stroke();
  ctx.lineWidth = 43;
  ctx.strokeStyle = '#292e3441';
  ctx.stroke();
  ctx.lineWidth = 34;
  ctx.strokeStyle = '#d5dadd24';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(34, -112);
  ctx.lineTo(-62, -2);
  ctx.lineTo(40, 114);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#d4dadd9c';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(37, -119);
  ctx.lineTo(46, -127);
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#e9ecefe1';
  ctx.stroke();
  ctx.restore();
}

function drawDroplet(ctx, x, y, r) {
  ellipse(ctx, x, y, r, r, gradient(ctx, x - r * .4, y - r * .5, r * 1.7, [
    [0, '#ecf0f1'], [.22, '#9ca4ab'], [.55, '#4d545b'], [.86, '#343a40'], [1, '#b5bfbd'],
  ]));
  ellipse(ctx, x - r * .3, y - r * .4, r * .24, r * .11, '#f0f3f4');
}

function paint(ctx, time, lookX, lookY, proximity, blink, dancePhase) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  const step = Math.sin(dancePhase);
  const bounce = (1 - Math.cos(dancePhase * 2)) / 2;
  const hop = -17 * bounce * proximity;
  const sway = step * 19 * proximity;
  const bob = Math.sin(time * 1.65) * 9 * (1 - proximity);
  const squash = Math.sin(time * 2.1) * .019 * (1 - proximity)
    + (.067 - .127 * bounce) * proximity;
  ctx.save();
  ctx.translate(500, 198 + bob + lookY * 8 + proximity * 8);
  ctx.scale(1.12, 1.12);

  // A very soft shadow anchors the otherwise weightless character.
  ctx.save();
  ctx.scale(1, .18);
  ellipse(ctx, 0, 990 - bob * 4, 310, 310, gradient(ctx, 0, 990 - bob * 4, 310, [
    [0, '#05060788'], [.43, '#12141539'], [1, '#12141500'],
  ]));
  ctx.restore();

  // The drops bounce to the rhythm while the character dances between them.
  ctx.save();
  ctx.translate(0, hop * .3);
  drawDroplet(ctx, -303, -101 + Math.sin(time * 1.4) * 9, 10);
  drawDroplet(ctx, 268, -123 + Math.cos(time * 1.6) * 8, 16);
  drawDroplet(ctx, 324, 57 + Math.sin(time * 1.3) * 12, 8);
  drawDroplet(ctx, -248, 126 + Math.cos(time * 1.2) * 8, 15);
  ctx.restore();

  const spread = proximity * (9 + bounce * 9);
  const bracketWiggle = Math.sin(dancePhase + .65) * proximity;
  ctx.translate(sway * .32, hop * .55);
  drawBracket(ctx, -227 - spread + lookX * 5,
    3 + Math.sin(time * 1.5 + 1) * 5 - bracketWiggle * 15,
    1, -.09 + lookX * .035 - bracketWiggle * .14);
  drawBracket(ctx, 227 + spread + lookX * 5,
    -2 + Math.sin(time * 1.5 + 3) * 5 + bracketWiggle * 15,
    -1, .09 + lookX * .035 - bracketWiggle * .14);
  ctx.translate(lookX * 17 + sway * .68, hop * .45);
  ctx.rotate(lookX * .069 + Math.sin(time * 1.35) * .028 * (1 - proximity) + step * .15 * proximity);
  const expression = clamp((proximity - .12) / .68, 0, 1);
  const happy = expression * expression * (3 - 2 * expression);
  drawBody(ctx, lookX, lookY, blink, squash, happy);
  ctx.restore();
}

export function JellyMascot() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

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
    let proximity = 0;
    let dancePhase = 0;

    function render() {
      paint(ctx, time, lookX, lookY, proximity,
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
      const dt = previous ? Math.min((now - previous) / 1000, .05) : 0;
      previous = now;
      time += dt;
      blinkAge += dt;
      if (time >= nextBlink) {
        blinkAge = 0;
        nextBlink = time + 3.4 + Math.random() * 2;
      }
      const ease = 1 - Math.exp(-7 * dt);
      lookX += (targetX - lookX) * ease;
      lookY += (targetY - lookY) * ease;
      proximity += (targetProximity - proximity) * (1 - Math.exp(-5 * dt));
      dancePhase += dt * Math.PI * 2 * .82;
      render();
      frame = requestAnimationFrame(tick);
    }

    function updateAnimation() {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
      if (visible && !document.hidden && !reducedMotion.matches) frame = requestAnimationFrame(tick);
      else if (reducedMotion.matches) {
        time = 0;
        lookX = lookY = proximity = dancePhase = 0;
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
      if (nearby > .2 && targetProximity <= .2 && blinkAge > .3) {
        blinkAge = 0;
        nextBlink = time + 4;
      }
      targetProximity = nearby;
    }

    function resetPointer(event) {
      if (event.type === 'pointerout' && event.relatedTarget) return;
      targetX = targetY = targetProximity = 0;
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
    resize();
    updateAnimation();

    return () => {
      cancelAnimationFrame(frame);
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
    role="img" aria-label="A floating smoky charcoal jelly mascot framed by glass coding brackets." />;
}
