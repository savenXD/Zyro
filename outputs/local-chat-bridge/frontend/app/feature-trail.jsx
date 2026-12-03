'use client';

import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

function trailPath(width, secondTop, thirdTop, bottom, padding) {
  const entry = padding + (secondTop - padding * 2) * .31;
  const secondHeight = thirdTop - secondTop;
  const thirdHeight = bottom - thirdTop;
  const exit = bottom - padding * .58;

  return `M 0 ${entry - 32}
    C ${width * .32} ${entry - 45}, ${width * .89} ${entry + 29}, ${width * .92} ${secondTop * .72}
    C ${width * .97} ${secondTop + secondHeight * .2}, ${width * .16} ${secondTop + secondHeight * .43}, ${width * .16} ${thirdTop}
    C ${width * .16} ${thirdTop + thirdHeight * .56}, ${width * .52} ${exit - 34}, ${width + 84} ${exit}`;
}

function scrollStops(path) {
  const samples = 160;
  const length = path.getTotalLength();
  const start = path.getPointAtLength(0).y;
  const end = path.getPointAtLength(length).y;
  let lowest = start;

  // Tie the tip to its vertical position, with a little slack for sideways bends.
  return Array.from({ length: samples + 1 }, (_, index) => {
    const fraction = index / samples;
    lowest = Math.max(lowest, path.getPointAtLength(fraction * length).y);
    return .94 * Math.min(1, (lowest - start) / (end - start)) + .06 * fraction;
  });
}

export function FeatureTrail() {
  const svgRef = useRef(null);

  useEffect(() => {
    const svg = svgRef.current;
    const scene = svg.parentElement;
    const [first, second, third] = scene.querySelectorAll(':scope > .feature-row');
    const paths = svg.querySelectorAll('path');
    const body = paths[1];
    const progress = { value: 0 };
    let stops;
    let entry;
    let exit;
    const draw = () => {
      const next = stops.findIndex((stop) => stop > progress.value);
      const fraction = next < 0 ? 1
        : (next - 1 + (progress.value - stops[next - 1]) / (stops[next] - stops[next - 1])) / (stops.length - 1);
      paths.forEach((segment) => segment.setAttribute('stroke-dashoffset', 1 - fraction));
    };
    const measure = () => {
      const width = scene.clientWidth;
      const height = scene.clientHeight;
      const padding = parseFloat(getComputedStyle(first).paddingBlockStart);
      const path = trailPath(width, second.offsetTop, third.offsetTop, third.offsetTop + third.offsetHeight, padding);
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      paths.forEach((segment) => segment.setAttribute('d', path));
      stops = scrollStops(body);
      entry = body.getPointAtLength(0).y;
      exit = body.getPointAtLength(body.getTotalLength()).y;
      draw();
    };

    measure();
    gsap.registerPlugin(ScrollTrigger);
    const motion = gsap.matchMedia();
    motion.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.to(progress, {
        value: 1,
        ease: 'none',
        onUpdate: draw,
        scrollTrigger: {
          trigger: scene,
          start: () => `top+=${entry} 62%`,
          end: () => `top+=${exit} 62%`,
          scrub: true,
        },
      });
    });

    const resize = new ResizeObserver(measure);
    resize.observe(scene);
    resize.observe(first);
    resize.observe(second);
    resize.observe(third);
    return () => {
      resize.disconnect();
      motion.revert();
    };
  }, []);

  return <svg ref={svgRef} className="feature-trail" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="feature-trail-color" x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#494949" />
        <stop offset=".53" stopColor="#303030" />
        <stop offset="1" stopColor="#454545" />
      </linearGradient>
    </defs>
    {['shadow', 'body', 'glint'].map((layer) => (
      <path key={layer} className={`feature-trail-${layer}`} pathLength="1" strokeDasharray="1" strokeDashoffset="1" />
    ))}
  </svg>;
}
