'use client';

import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Reveal } from './interactions';

const useCases = [
  {
    title: ['Hackathon', 'prototype'],
    tone: 'honey',
    description: 'Turn a demo transcript into a recap your team can share.',
    illustration: 'trophy-watercolor.png',
  },
  {
    title: ['Passion', 'project'],
    tone: 'rose',
    description: 'Build a reading journal that finds connections across your notes.',
    illustration: 'laptop-watercolor.png',
  },
  {
    title: ['Workflow', 'automation'],
    tone: 'sage',
    description: 'Turn a week of Git commits into a draft changelog.',
    illustration: 'coffee-watercolor.png',
  },
  {
    title: ['Study', 'companion'],
    tone: 'lilac',
    description: 'Turn your lecture notes into a practice quiz with answer explanations.',
    illustration: 'study-watercolor.webp',
  },
  {
    title: ['Inbox', 'helper'],
    tone: 'peach',
    description: 'Turn a long email thread into a summary and draft a reply to review.',
    illustration: 'inbox-watercolor.webp',
  },
  {
    title: ['Data', 'explorer'],
    tone: 'sky',
    description: 'Summarize a CSV and suggest patterns or outliers to investigate.',
    illustration: 'data-watercolor.webp',
  },
  {
    title: ['Code', 'reviewer'],
    tone: 'iris',
    description: 'Flag edge cases in a diff and suggest tests to run.',
    illustration: 'code-review-watercolor.webp',
  },
  {
    title: ['Meeting', 'notes'],
    tone: 'mint',
    description: 'Turn a meeting transcript into decisions and next steps.',
    illustration: 'meeting-notes-watercolor.webp',
  },
];

const caption = [
  'Bring ChatGPT into the tools you build.',
  'From quick prototypes to everyday workflows, use the same local API to put your ideas to work.',
];
const captionWords = caption.map(line => line.split(' '));
const captionWordCount = captionWords[0].length + captionWords[1].length;
const orbitPreference = '(min-width: 761px) and (min-height: 580px) and (prefers-reduced-motion: no-preference)';
const clamp = gsap.utils.clamp(0, 1);
const slices = 10;
const stripBleed = 1.3;
const finalScroll = 4.85;
const scrollSteps = useCases.length + finalScroll;

function smooth(value) {
  return value * value * (3 - 2 * value);
}

function bezier(start, first, second, end, progress) {
  const rest = 1 - progress;
  return rest ** 3 * start + 3 * rest ** 2 * progress * first +
    3 * rest * progress ** 2 * second + progress ** 3 * end;
}

// Keep one semantic card in the list. Its visual copy is divided into strips
// tangent to a cylinder so the artwork, lettering and stamp edges all bend.
function buildSurface(card) {
  const paper = card.firstElementChild;
  const surface = document.createElement('div');
  surface.className = 'case-surface';
  surface.setAttribute('aria-hidden', 'true');
  const strips = Array.from({ length: slices }, () => {
    const strip = document.createElement('div');
    strip.className = 'case-strip';
    for (const side of ['front', 'back']) {
      const face = document.createElement('div');
      face.className = `case-face case-face-${side}`;
      face.append(paper.cloneNode(true));
      strip.append(face);
    }
    surface.append(strip);
    return strip;
  });
  card.append(surface);
  return { card, surface, strips };
}

function fitSurface(mesh) {
  const { card, surface, strips } = mesh;
  const width = card.offsetWidth;
  if (width === mesh.width) return;
  mesh.width = width;
  mesh.arc = undefined;
  const stripWidth = width / slices;
  surface.style.setProperty('--paper-width', `${width}px`);
  surface.style.setProperty('--strip-width', `${stripWidth + 2 * stripBleed}px`);
  strips.forEach((strip, index) => {
    strip.style.setProperty('--strip-offset', `${stripBleed + index * stripWidth}px`);
    strip.style.setProperty('--reverse-offset', `${stripBleed + (slices - 1 - index) * stripWidth}px`);
  });
}

function bendSurface(mesh, bend) {
  // Subpixel arc steps avoid repeated strip writes during the wheel coast.
  const arc = Math.round(bend * 200) / 200;
  if (mesh.arc === arc) return;
  mesh.arc = arc;
  const { width, strips } = mesh;
  const radius = arc ? width / arc : 0;
  strips.forEach((strip, index) => {
    const across = (index + .5) / slices - .5;
    const angle = across * arc;
    const x = arc ? radius * Math.sin(angle) : width * across;
    // A subpixel depth bias keeps overlapping strip edges from fighting.
    const z = radius * (Math.cos(angle) - 1) + (index - (slices - 1) / 2) * .17;
    strip.style.transform = `translate3d(${x.toFixed(3)}px,0,${z.toFixed(3)}px) rotateY(${angle.toFixed(5)}rad)`;
  });
}

function cardPose(offset, { edge, radius, depth, rise, step }, count) {
  const degrees = step * 180 / Math.PI;
  if (offset < 0) {
    const t = offset + 1;
    const approach = 1 - smooth(t);
    return {
      x: bezier(-edge, -edge * .72, -radius * step / 3, 0, t),
      y: rise * .85 * approach,
      z: -90 * approach,
      yaw: bezier(-37, -37, -degrees / 3, 0, t),
      roll: bezier(-5, -5, -step, 0, t),
      turn: approach,
      bend: .62 * smooth(clamp((t - .35) / .28)) * (1 - smooth(clamp((t - .68) / .32))),
    };
  }
  if (offset > count) {
    const t = offset - count;
    const drift = smooth(t);
    return {
      x: bezier(0, radius * step / 3, edge * .72, edge, t),
      y: 0,
      z: -145 * drift,
      yaw: 360 + bezier(0, degrees / 3, 155, 148, t),
      roll: bezier(0, step, 6, 6, t),
      turn: drift,
      bend: drift,
    };
  }
  const angle = offset * step;
  const side = Math.sin(angle);
  const distance = 1 - Math.cos(angle);
  // Let the card swing out sideways before it starts moving into the distance.
  const recede = Math.max(0, distance - .2);
  const rear = smooth(clamp((distance - .5) / 1.5));
  const turn = smooth(clamp(distance / .85));
  return {
    x: side * radius,
    y: -distance * rise,
    z: -(recede ** 2 / (recede + .18) + .65 * rear) * depth,
    yaw: offset * degrees,
    roll: side * 3,
    turn,
    bend: smooth(clamp(Math.abs(Math.sin(angle / 2)) / .5)),
  };
}

function orbitPosition(progress, count) {
  const travel = progress * scrollSteps - 1;
  const last = count - 1;
  const closing = clamp((travel - last) / finalScroll);
  // Ease through the readable position at a nonzero speed, then accelerate the finale.
  const centerPace = 1 - smooth(clamp((travel - last) / .65));
  return travel - .07 * Math.sin(travel * 2 * Math.PI) * centerPace +
    (count + 1 - finalScroll) * smooth(closing);
}

function renderOrbit(surfaces, geometry, progress) {
  const count = surfaces.length;
  const position = orbitPosition(progress, count);

  surfaces.forEach((mesh, index) => {
    const { card, surface } = mesh;
    const offset = position - index;
    const outside = offset <= -1 || offset >= count + 1;
    if (surface.hidden !== outside) surface.hidden = outside;
    if (outside) return;

    const { x, y, z, yaw, roll, turn, bend } = cardPose(offset, geometry, count);
    // A positive bend draws both edges inward once the card starts its turn.
    bendSurface(mesh, .64 * bend);
    const scale = 1 - .12 * turn;
    card.style.transform = `translate3d(${x}px,${y}px,${z}px) rotateZ(${roll}deg) rotateY(${yaw}deg) scale(${scale})`;
    // The caption sits between the front sweep and the back of the orbit.
    card.style.zIndex = Math.round(z + geometry.depth * .65);
  });
}

export function UseCases() {
  const trackRef = useRef(null);
  const galleryRef = useRef(null);
  const stageRef = useRef(null);

  useEffect(() => {
    const track = trackRef.current;
    const gallery = galleryRef.current;
    const stage = stageRef.current;
    const cards = [...stage.querySelectorAll(':scope > .case-card')];
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();

    media.add(orbitPreference, () => {
      track.dataset.orbit = '';
      const surfaces = cards.map(buildSurface);
      let geometry;

      const measure = () => {
        surfaces.forEach(fitSurface);
        geometry = {
          edge: (document.documentElement.clientWidth / 2 + cards[0].offsetWidth * .65) * 1.16,
          radius: Math.min(document.documentElement.clientWidth * .46, stage.clientWidth * .65, 940),
          depth: Math.min(stage.clientWidth * .41, 540),
          rise: stage.clientHeight * .36,
          step: 2 * Math.PI / cards.length,
        };
      };
      // Use the same scroll position for the gallery and the orbit so that
      // the cards follow the wheel easing without another layer of animation.
      const update = ({ progress }) => {
        renderOrbit(surfaces, geometry, progress);
        gallery.style.setProperty('--case-flow', progress);
        gallery.style.setProperty('--case-progress', progress);
      };
      measure();
      const trigger = ScrollTrigger.create({
        trigger: track,
        start: 'top 13%',
        end: 'bottom 88%',
        onUpdate: update,
        onRefresh: (trigger) => {
          measure();
          update(trigger);
        },
      });
      update(trigger);

      return () => {
        trigger.kill();
        surfaces.forEach(({ surface }) => surface.remove());
        delete track.dataset.orbit;
        gallery.style.removeProperty('--case-progress');
        gallery.style.removeProperty('--case-flow');
        cards.forEach((card) => card.removeAttribute('style'));
      };
    });

    return () => media.revert();
  }, []);

  return <section id="use-cases" className="use-cases" aria-labelledby="use-cases-heading">
    <div className="case-track" style={{ '--case-steps': scrollSteps }} ref={trackRef}>
      <div className="page-shell case-gallery" ref={galleryRef}>
        <Reveal as="h2" id="use-cases-heading">Use in your next -</Reveal>
        <ul className="case-grid" role="list" ref={stageRef}>
          <li className="case-caption" role="presentation">
            <p>
              <span className="sr-only">{caption.join(' ')}</span>
              {captionWords.map((words, lineIndex) => (
                <span aria-hidden="true" className="case-caption-line" key={caption[lineIndex]}>
                  {words.map((word, index) => {
                    const sequence = index + (lineIndex === 0 ? 0 : captionWords[0].length);
                    const start = .23 + .35 * sequence / (captionWordCount - 1);
                    return (
                      <span className="case-caption-word" key={index} style={{ '--word-start': start }}>
                        {word}{index < words.length - 1 ? ' ' : ''}
                      </span>
                    );
                  })}
                </span>
              ))}
            </p>
          </li>
          {useCases.map(({ title, tone, description, illustration }) => (
            <li className={`case-card case-${tone}`} key={tone}>
              <div className="case-paper">
                <div className="case-art">
                  <img src={`/assets/use-cases/${illustration}`} alt="" fetchPriority="low" decoding="async" />
                </div>
                <div className="case-copy">
                  <h3>{title[0]} <span>{title[1]}</span></h3>
                  <p>{description}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
        <div className="case-progress" aria-hidden="true" />
      </div>
    </div>
  </section>;
}
