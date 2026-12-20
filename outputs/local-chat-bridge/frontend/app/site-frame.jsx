import { ArrowDownToLine, ArrowUpRight } from 'lucide-react';
import { SmoothScroll } from './interactions';

const download = '/downloads/zyro-local.zip';
const links = [['/', 'Overview'], ['/playground/', 'Playground'], ['/docs/', 'Docs']];

function Wordmark() {
  return <a href="/" aria-label="Zyro Local home" className="wordmark">
    <img src="/assets/zyro-wordmark.webp" alt="zyro." width="105" height="37" />
  </a>;
}

export function Download({ className, children }) {
  return <a href={download} download="zyro-local.zip" className={className}>{children}<ArrowDownToLine size={17} aria-hidden /></a>;
}

export function StealApiLink({ current }) {
  return <a className="steal-api" href="/setup/" aria-current={current === '/setup/' ? 'page' : undefined}>
    <ArrowUpRight size={15} aria-hidden /> Steal API
  </a>;
}

export function SiteFrame({ current, children }) {
  return <>
    <SmoothScroll coast={current === '/'} />
    <a href="#main" className="skip-link">Skip to content</a>
    <header className="site-header">
      <nav className="page-shell top-nav" aria-label="Main navigation">
        <Wordmark />
        <div className="nav-links">
          {links.map(([href, label]) => <a key={href} href={href} aria-current={current === href ? 'page' : undefined}>{label}</a>)}
        </div>
        <StealApiLink current={current} />
      </nav>
    </header>
    <main id="main">{children}</main>
    <footer className="site-footer-shell">
      <div className="page-shell site-footer">
        <Wordmark />
        <a href="/playground/">Playground <ArrowUpRight size={15} aria-hidden /></a>
        <a href="/docs/">Docs <ArrowUpRight size={15} aria-hidden /></a>
        <Download className="footer-download">Download</Download>
      </div>
    </footer>
  </>;
}
