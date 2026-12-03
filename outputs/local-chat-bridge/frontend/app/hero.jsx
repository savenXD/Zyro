import { Fragment } from 'react';
import { completionPath } from './local-api';
import { ChatGptCoin } from './site-art';
import { StealApiLink } from './site-frame';

const heroTitle = ['Turn your ChatGPT', 'into an API.'];

function HeroWords({ text }) {
  return text.split(' ').map((word, index) => (
    <Fragment key={index}>
      {index > 0 && ' '}
      <span className="hero-word">
        {Array.from(word, (letter, position) => (
          <span className="hero-letter" key={position}><span>{letter}</span></span>
        ))}
      </span>
    </Fragment>
  ));
}

export function Hero() {
  return <section id="overview" className="hero-studio" aria-labelledby="hero-title">
    <div className="hero-copy">
      <h1 id="hero-title" aria-label={heroTitle.join(' ')}>
        <span aria-hidden="true">
          <HeroWords text={heroTitle[0]} />{' '}
          <span className="hero-title-accent"><HeroWords text={heroTitle[1]} /></span>
        </span>
      </h1>
      <p className="hero-description">Send prompts from your code and get replies from your signed-in ChatGPT session through a local, OpenAI-compatible endpoint.</p>
      <div className="hero-endpoint">
        <svg className="hero-glass-filter" width="0" height="0" aria-hidden="true">
          <filter id="hero-glass-refraction" x="-10%" y="-50%" width="120%" height="200%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency=".011 .024" numOctaves="1" seed="8" result="ripples" />
            <feDisplacementMap in="SourceGraphic" in2="ripples" scale="30" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </svg>
        <div className="hero-endpoint-address">
          <span className="hero-endpoint-logo">
            <img src="/assets/openai-blossom.svg" width="44" height="44" alt="ChatGPT" />
          </span>
          <code><span className="hero-endpoint-prefix">https://…</span>{completionPath}</code>
        </div>
        <StealApiLink />
      </div>
    </div>
    <div className="hero-art">
      <img className="hero-artwork" src="/assets/zyro-terminal-skater.webp" width="1650" height="687" fetchPriority="high"
        alt="A lavender terminal on roller skates follows a lime cable to a ChatGPT speech bubble." />
      <img className="hero-sticker hero-rocket" src="/assets/zyro-rocket.svg" width="124" height="158" alt="" />
      <ChatGptCoin className="hero-sticker hero-coin" />
    </div>
  </section>;
}
