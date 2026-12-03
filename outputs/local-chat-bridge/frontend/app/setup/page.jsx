import { ArrowDown, ArrowUpRight, CircleCheck, FolderOpen, FolderUp, ToggleRight } from 'lucide-react';
import { CopyButton, Reveal } from '../interactions';
import { completionUrl } from '../local-api';
import { Download, SiteFrame } from '../site-frame';
import './setup.css';

export const metadata = {
  title: 'Set up Zyro Local',
  description: 'Download Zyro, install the browser extension, and copy your API URL.',
};

const browsers = [
  { name: 'Google Chrome', logo: 'chrome', address: 'chrome://extensions/' },
  { name: 'Microsoft Edge', logo: 'edge', address: 'edge://extensions/' },
  { name: 'Brave', logo: 'brave', address: 'brave://extensions/' },
];

export default function SetupPage() {
  return <SiteFrame current="/setup/">
    <div className="setup-flow">
      <div className="page-shell">
        <Reveal className="setup-hero">
          <div>
            <h1>Get your<br /><em>Zyro API.</em></h1>
            <p>Install Zyro and connect your apps to ChatGPT.</p>
            <a href="#download-zyro" className="setup-start">Start setup <ArrowDown size={17} aria-hidden /></a>
          </div>
          <div className="setup-art" aria-hidden="true">
            <div className="setup-art-back" />
            <div className="setup-art-middle" />
            <div className="setup-art-window"><span>{'{ }'}</span></div>
          </div>
        </Reveal>

        <ol className="setup-steps" role="list">
          <Reveal as="li" className="setup-step setup-download" id="download-zyro">
            <h2><span className="setup-number" aria-hidden="true">01</span> Download the ZIP</h2>
            <p>The ZIP contains the local relay and the browser extension.</p>
            <Download className="setup-download-button">Download Zyro Local</Download>
          </Reveal>

          <Reveal as="li" className="setup-step setup-extract">
            <h2><span className="setup-number" aria-hidden="true">02</span> Extract and start Zyro</h2>
            <p>Extract the ZIP. Open a terminal inside <strong>local-chat-bridge</strong> and run the command below. Keep that terminal open.</p>
            <div className="setup-command">
              <code>node server.mjs</code>
              <CopyButton value="node server.mjs" label="relay command" />
            </div>
            <p className="setup-requirement">Requires <a href="https://nodejs.org/en/download" target="_blank" rel="noopener noreferrer">Node.js 22 or newer <ArrowUpRight size={14} aria-hidden /></a>.</p>
          </Reveal>

          <Reveal as="li" className="setup-step setup-browsers">
            <h2><span className="setup-number" aria-hidden="true">03</span> Open Manage Extensions</h2>
            <p>Use your browser’s Extensions menu, or copy its address and paste it into a new tab.</p>
            <ul className="setup-browser-list" role="list">
              {browsers.map(({ name, logo, address }) => <li className="setup-browser" key={logo}>
                <img src={`/assets/${logo}-logo.png`} alt="" width="36" height="36" />
                <div>
                  <h3>{name}</h3>
                  <code>{address}</code>
                </div>
                <CopyButton value={address} label={`${name} extensions address`} iconOnly />
              </li>)}
            </ul>
          </Reveal>

          <Reveal as="li" className="setup-step setup-install">
            <div>
              <h2><span className="setup-number" aria-hidden="true">04</span> Load the extension</h2>
              <p>In Manage Extensions, follow these steps once for the browser profile where you use ChatGPT.</p>
            </div>
            <ol className="setup-install-list" role="list">
              <li><ToggleRight size={23} aria-hidden /><span>Turn on <strong>Developer mode</strong></span></li>
              <li><FolderUp size={23} aria-hidden /><span>Click <strong>Load unpacked</strong></span></li>
              <li>
                <FolderOpen size={23} aria-hidden />
                <span>Choose <strong>Zyro Browser Extension</strong><small>Inside the extracted local-chat-bridge folder</small></span>
              </li>
            </ol>
          </Reveal>

          <Reveal as="li" className="setup-step setup-finish">
            <div>
              <h2><span className="setup-number" aria-hidden="true">05</span> Copy your API</h2>
              <p>Sign in to <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT <ArrowUpRight size={15} aria-hidden /></a> in the same browser. Open <strong>Zyro Local</strong> from the Extensions menu and click <strong>Copy API URL</strong>.</p>
              <a className="setup-docs" href="/docs/#api-settings">See API examples <ArrowUpRight size={16} aria-hidden /></a>
            </div>
            <div className="setup-popup-preview" role="group" aria-label="Example Zyro Local extension popup">
              <div className="setup-popup-top">
                <div><img src="/assets/zyro-extension-icon.png" width="32" height="32" alt="" /><strong>Zyro Local</strong></div>
                <span>Preview</span>
              </div>
              <div className="setup-popup-status">
                <CircleCheck size={19} aria-hidden />
                <div><strong>ChatGPT connected</strong><span>Your local API is ready to use.</span></div>
              </div>
              <div className="setup-popup-endpoint">
                <div className="setup-endpoint-title"><strong>Your local API</strong><span>POST</span></div>
                <code>{completionUrl}</code>
                <CopyButton value={completionUrl} label="API URL" buttonText="Copy API URL" />
              </div>
            </div>
          </Reveal>
        </ol>
      </div>
    </div>
  </SiteFrame>;
}
