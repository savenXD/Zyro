'use client';

import { useRef } from 'react';
import { ArrowDownToLine, X } from 'lucide-react';

const platforms = [
  { id: 'windows', name: 'Windows', detail: 'Start Zyro.cmd' },
  { id: 'macos', name: 'macOS', detail: 'Start Zyro.command' },
  { id: 'linux', name: 'Linux', detail: 'Start Zyro.sh' },
];

export function Download({ className, children }) {
  const dialog = useRef(null);
  return <>
    <button type="button" onClick={() => dialog.current.showModal()} className={className}>
      {children}<ArrowDownToLine size={17} aria-hidden />
    </button>
    <dialog ref={dialog} className="download-picker" aria-label="Download Zyro Local">
      <div className="download-picker-head">
        <div><h2>Download Zyro.</h2><p>Choose your operating system.</p></div>
        <button type="button" className="download-close" aria-label="Close download options" onClick={() => dialog.current.close()}><X size={21} /></button>
      </div>
      <div className="download-platforms">
        {platforms.map(platform => <a key={platform.id} href={'/downloads/zyro-local-' + platform.id + '.zip'} download onClick={() => dialog.current.close()}>
          <span><strong>{platform.name}</strong><small>{platform.detail}</small></span>
          <ArrowDownToLine size={20} aria-hidden />
        </a>)}
      </div>
      <p className="download-note">Includes the launcher, control panel and browser extension. Requires Node.js 22 or newer.</p>
    </dialog>
  </>;
}
