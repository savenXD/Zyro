import { Playground } from '../interactions';
import { SiteFrame } from '../site-frame';
import './playground.css';

export const metadata = { title: 'Playground · Zyro Local', description: 'Chat through your local Zyro relay.' };

export default function PlaygroundPage() {
  return <SiteFrame current="/playground/"><Playground /></SiteFrame>;
}
