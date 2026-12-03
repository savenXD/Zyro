'use client';

import { useEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const clamp = gsap.utils.clamp(0, 1);
const art = [
  {
    file: 'free-forever-signal.webp',
    alt: 'A glass terminal floating in a dark ocean with luminous green cables and a pale moon.',
    note: 'Zyro Local is free to download and run on your own machine.',
  },
  {
    file: 'free-forever-receiver.webp',
    alt: 'An anime-style cyclist beneath a giant pink satellite receiver on a salt flat.',
    note: 'Connect your signed-in ChatGPT tab. Your account determines which models and usage limits apply.',
  },
];

function easeBetween(progress, start, end) {
  const time = clamp((progress - start) / (end - start));
  return time * time * (3 - 2 * time);
}

export function FreeForever() {
  const sectionRef = useRef(null);

  useEffect(() => {
    const section = sectionRef.current;
    const track = section.querySelector('.free-track');
    const intro = track.firstElementChild;
    const pairs = [...section.querySelectorAll('.free-pair')];
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();

    media.add('(prefers-reduced-motion: no-preference)', () => {
      section.setAttribute('data-scroll-reveal', '');
      let runway;
      let viewportHeight;
      let center;
      let radius;

      const measure = () => {
        viewportHeight = window.innerHeight;
        runway = track.offsetHeight - intro.offsetHeight;
        center = intro.offsetHeight * .58;
        radius = Math.ceil(Math.hypot(intro.offsetWidth / 2, center)) + 2;
        intro.style.setProperty('--free-radius', `${radius}px`);
      };

      const update = ({ progress, start, end }) => {
        const distance = end - start;
        const drift = runway * clamp((progress * distance - viewportHeight) / Math.max(1, distance - viewportHeight));
        const entrance = clamp((progress - .44) / .38);
        const opening = easeBetween(progress, 0, .71);
        const atTop = viewportHeight / distance;
        // Keep the upper edge round until the scene reaches the top of the viewport.
        const lift = Math.max(0, opening * radius - center) * (1 - easeBetween(progress, atTop, atTop + .12));
        intro.style.setProperty('--free-center', `${center + lift}px`);
        intro.style.setProperty('--free-progress', progress);
        intro.style.setProperty('--free-drift', `${drift}px`);
        intro.style.setProperty('--free-opening', opening);
        intro.style.setProperty('--free-heading', 1 - (1 - entrance) ** 2.2);
        intro.style.setProperty('--free-settle', easeBetween(progress, .68, 1));
      };

      measure();
      const trigger = ScrollTrigger.create({
        trigger: track,
        start: 'top bottom',
        end: 'bottom bottom',
        onUpdate: update,
        onRefresh: (state) => {
          measure();
          update(state);
        },
      });
      update(trigger);

      const pans = pairs.map((pair) => {
        const pan = ({ progress }) => pair.style.setProperty('--free-pan', progress);
        const trigger = ScrollTrigger.create({
          trigger: pair,
          start: 'top bottom',
          end: 'bottom top',
          onUpdate: pan,
          onRefresh: pan,
        });
        pan(trigger);
        return trigger;
      });

      return () => {
        trigger.kill();
        pans.forEach((pan) => pan.kill());
        section.removeAttribute('data-scroll-reveal');
        intro.removeAttribute('style');
        pairs.forEach((pair) => pair.style.removeProperty('--free-pan'));
      };
    });

    return () => media.revert();
  }, []);

  return (
    <section id="free-forever" className="free-forever" aria-labelledby="free-forever-heading" ref={sectionRef}>
      <div className="free-track">
        <div className="free-intro">
          <h2 id="free-forever-heading">Free forever.</h2>
        </div>
      </div>
      <div className="free-plates">
        {art.map(({ file, alt, note }) => (
          <div className="page-shell free-pair" key={file}>
            <p className="free-note">{note}</p>
            <figure className="free-art">
              <img src={`/assets/${file}`} width="840" height="1260" alt={alt} fetchPriority="low" decoding="async" />
              <span className="free-corners" aria-hidden="true">
                <i /><i /><i /><i />
              </span>
            </figure>
          </div>
        ))}
      </div>
    </section>
  );
}
