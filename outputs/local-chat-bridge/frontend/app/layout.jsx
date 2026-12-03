import './globals.css';

export const metadata = {
  title: 'Zyro Local · Your ChatGPT. Your API.',
  description: 'Connect your ChatGPT tab to apps, scripts, and agents through a local API.',
};

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
