import {
  ArrowUpRight, Gauge, Infinity as InfinityIcon,
} from 'lucide-react';
import { LegacyLandingLinks, Reveal } from './interactions';
import { FeatureTrail } from './feature-trail';
import { FreeForever } from './free-forever';
import { Hero } from './hero';
import { ChatGptCoin, SparkSticker } from './site-art';
import { Download, SiteFrame } from './site-frame';
import { UseCases } from './use-cases';

function ModelArtwork() {
  return <div className="model-collage">
    <div className="model-orbit" aria-hidden />
    <div className="model-cards">
      <div className="model-card sol"><strong>GPT 6.2 Sol</strong></div>
      <div className="model-card luna"><strong>GPT 6 Luna</strong></div>
    </div>
  </div>;
}

function RelayArtwork() {
  return <div className="relay-collage">
    <div className="relay-dash relay-dash-top" aria-hidden />
    <div className="relay-dash relay-dash-bottom" aria-hidden />
    <div className="relay-sticker relay-quota">
      <InfinityIcon size={38} strokeWidth={1.95} aria-hidden />
      <strong>No call quota</strong>
    </div>
    <div className="relay-sticker relay-pace">
      <Gauge size={31} strokeWidth={1.85} aria-hidden />
      <strong>No rate limiter</strong>
    </div>
  </div>;
}

function GetZyro() {
  const colors = [['lime', 'blue', 'peach', 'lavender', 'paper'], ['rose', 'mint', 'gold', 'blue', 'lime']];
  return <section id="get-zyro" className="get-zyro" aria-labelledby="get-heading">
    <Reveal className="get-ribbons" aria-hidden="true">
      <div className="get-tilt">
        {colors.map((row, index) => <div className={`get-track get-track-${index}`} key={index}>
          {[0, 1].map((group) => <div key={group} className="get-group">
            {row.map((color) => <span key={color} className={`get-tile tile-${color}`}>GET ZYRO</span>)}
          </div>)}
        </div>)}
      </div>
      <img className="get-cutout get-rocket" src="/assets/zyro-rocket.svg" width="124" height="158" alt="" />
      <ChatGptCoin className="get-cutout get-chatgpt" />
      <SparkSticker className="get-cutout get-spark" />
    </Reveal>
    <Reveal className="page-shell get-bottom" delay={.05}>
      <div><h2 id="get-heading">Get Zyro.</h2><p>Chrome extension and local relay in one ZIP.</p></div>
      <Download className="action action-solid">Download Zyro Local</Download>
    </Reveal>
  </section>;
}

export default function Home() {
  return <SiteFrame current="/">
    <LegacyLandingLinks />
    <Hero />

    <div className="marketing">
      <FeatureTrail />
      <section className="page-shell feature-row">
        <Reveal className="feature-visual"><ModelArtwork /></Reveal>
        <Reveal className="feature-copy" delay={.045}>
          <h2>Frontier<br />models.</h2>
          <p>Use the models available to your signed-in ChatGPT account. Pick one in Chrome and Zyro sends prompts to that tab.</p>
          <a className="text-link" href="/playground/">Try a prompt <ArrowUpRight size={16} aria-hidden /></a>
        </Reveal>
      </section>
      <section id="local-api" className="page-shell feature-row feature-row-reverse">
        <Reveal className="feature-visual"><RelayArtwork /></Reveal>
        <Reveal className="feature-copy" delay={.045}>
          <h2>Unlimited<br />API calls.</h2>
          <p>Zyro runs one request at a time. Your ChatGPT account limits still apply.</p>
          <a className="text-link" href="/docs/#api-settings">See the API settings <ArrowUpRight size={16} aria-hidden /></a>
        </Reveal>
      </section>
      <section id="quick-setup" className="page-shell feature-row" aria-labelledby="quick-setup-heading">
        <Reveal className="feature-visual">
          <img className="setup-artwork" src="/assets/zyro-setup.svg" alt="" width="640" height="416" loading="lazy" />
        </Reveal>
        <Reveal className="feature-copy" delay={.045}>
          <h2 id="quick-setup-heading">1 minute<br />setup.</h2>
          <p>With Chrome and Node.js 22+ ready, unzip Zyro, start the relay, and load the extension.</p>
          <a className="text-link" href="/setup/">Follow the setup guide <ArrowUpRight size={16} aria-hidden /></a>
        </Reveal>
      </section>
    </div>
    <UseCases />
    <FreeForever />
    <GetZyro />
  </SiteFrame>;
}
