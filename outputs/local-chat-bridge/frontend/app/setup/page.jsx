import { ArrowDown, ArrowUpRight, FolderOpen, MonitorPlay, Puzzle } from 'lucide-react';
import { CopyButton, Reveal } from '../interactions';
import { controlOrigin, localOrigin } from '../local-api';
import { Download, SiteFrame } from '../site-frame';
import './setup.css';

export const metadata = {
  title: 'Set up Zyro Local',
  description: 'Download the Zyro desktop control panel and follow the guided setup.',
};

const browsers = [
  { name: 'Google Chrome', logo: 'chrome', address: 'chrome://extensions/' },
  { name: 'Microsoft Edge', logo: 'edge', address: 'edge://extensions/' },
  { name: 'Brave', logo: 'brave', address: 'brave://extensions/' },
];
const steps = [
  { icon: FolderOpen, title: 'Download & extract', description: 'Choose your operating system and unzip the Zyro Local folder.' },
  { icon: MonitorPlay, title: 'Open Start Zyro', description: 'Launch the app and click Set up Zyro. Choose the browser you use for ChatGPT.' },
  { icon: Puzzle, title: 'Connect your browser', description: 'Enable Developer mode in Extensions, choose Load unpacked, and select “Load this folder in Extensions.” Then open ChatGPT and sign in.' },
];

export default function SetupPage() {
  return <SiteFrame current="/setup/">
    <div className="setup-flow">
      <div className="page-shell">
        <section className="setup-hero" aria-labelledby="setup-title">
          <Reveal className="setup-intro">
            <h1 id="setup-title">Get your<br />Zyro API.</h1>
            <p>One download. A guided setup. Your local ChatGPT API, ready to use from a small desktop window.</p>
            <Download className="setup-primary-download">Download Zyro Local</Download>
            <div className="setup-requirements"><span>Windows · macOS · Linux</span><span>Requires <a href="https://nodejs.org/en/download" target="_blank" rel="noopener noreferrer">Node.js 22+</a></span></div>
          </Reveal>
          <Reveal className="setup-preview" delay={.1}>
            <div className="setup-window-bar" aria-hidden="true"><span><i /><i /><i /></span><span>Zyro Local</span><span /></div>
            <img src="/assets/zyro-app-preview.webp" alt="Zyro's desktop dashboard with the API status, usage chart, and integration prompt." width="780" height="540" />
          </Reveal>
        </section>

        <section className="setup-guide" id="install-extension" aria-labelledby="guide-title">
          <div className="setup-guide-intro"><h2 id="guide-title">Three simple steps.</h2><a href="#setup-help" className="setup-help-link">Need help? <ArrowDown size={15} aria-hidden /></a></div>
          <ol className="setup-steps" role="list">
            {steps.map(({ icon: Icon, title, description }, index) => <Reveal as="li" key={title} delay={index * .055} className="setup-step">
              <div className="setup-step-top"><Icon size={29} strokeWidth={1.65} aria-hidden /><span>{String(index+1).padStart(2,'0')}</span></div>
              <h3>{title}</h3><p>{description}</p>
            </Reveal>)}
          </ol>
        </section>

        <section className="setup-final" id="start-api" aria-labelledby="start-api-title">
          <div><h2 id="start-api-title">Start the API</h2><p>Open Start Zyro and click <strong>Start API</strong>. Keep your browser open with the extension enabled, then check the connection in the <a href={localOrigin + '/playground/'}>local Playground</a>.</p></div>
          <a className="setup-open" href={controlOrigin + '/'}>Open Zyro Local <ArrowUpRight size={16} aria-hidden /></a>
        </section>
        <details className="setup-help" id="setup-help">
          <summary>Manual setup & troubleshooting <ArrowDown size={17} aria-hidden /></summary>
          <div className="setup-help-body">
            <div>
              <h3>Open the app manually</h3>
              <p>Double-click Start Zyro on Windows or macOS. On Linux, open a terminal in the extracted folder and run <code>sh "Start Zyro.sh"</code>.</p>
              <p>If the launcher cannot open, run:</p>
              <div className="setup-command"><code>node "Zyro Runtime/desktop.mjs"</code><CopyButton value={'node "Zyro Runtime/desktop.mjs"'} label="relay command" /></div>
            </div>
            <div>
              <h3>Load the browser extension</h3>
              <p>In the browser where you already use ChatGPT, open Extensions, turn on <strong>Developer mode</strong>, and choose <strong>Load unpacked</strong>. Select <strong>Zyro Local / Load this folder in Extensions</strong> from your extracted download.</p>
              <ul className="setup-browser-list" role="list">
                {browsers.map(({ name, logo, address }) => <li className="setup-browser" key={logo}>
                  <img src={`/assets/${logo}-logo.png`} width="25" height="25" alt="" />
                  <div><strong>{name}</strong><code>{address}</code></div>
                  <CopyButton value={address} label={`${name} extensions address`} iconOnly />
                </li>)}
              </ul>
            </div>
            <div className="setup-lifecycle"><h3>Using Zyro every day</h3><p>Keep your browser open in the background so Zyro can answer API requests. You can minimize the browser and close the Zyro control window.</p><a href="/docs/">API documentation <ArrowUpRight size={15} aria-hidden /></a></div>
          </div>
        </details>
      </div>
    </div>
  </SiteFrame>;
}
