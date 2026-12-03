export function ChatGptCoin({ className }) {
  return <svg className={className} viewBox="0 0 128 128" width="128" height="128" focusable="false" aria-hidden="true">
        <g stroke="#131412" strokeWidth="2.7" strokeLinejoin="round">
          <path d="M12 51v13c0 24 23 44 52 44s52-20 52-44V51Z" fill="#35986e" />
          <path d="M24 76v13m12-5v13m13-8v13m15-11v13m15-15v13m14-17v13m12-21v12" fill="none" strokeWidth="1.4" opacity=".7" />
          <ellipse cx="64" cy="51" rx="52" ry="43" fill="#84e6b0" />
          <ellipse cx="64" cy="51" rx="43" ry="35" fill="#52bd91" strokeWidth="1.6" />
          <path d="M28 44c5-12 16-20 29-22m31 54c6-4 11-10 14-17" fill="none" stroke="#cbffdc" strokeWidth="2.2" strokeLinecap="round" />
        </g>
        <image href="/assets/openai-blossom.svg" x="5" y="-8" width="118" height="118" />
        <path d="M106 10c1.5 7 3 8.5 10 10-7 1.5-8.5 3-10 10-1.5-7-3-8.5-10-10 7-1.5 8.5-3 10-10Z" fill="#f8ffed" stroke="#131412" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>;
}

export function SparkSticker({ className }) {
  return <svg className={className} viewBox="0 0 72 72" width="72" height="72" focusable="false">
        <path d="M40 10c4 16 9 22 25 26l-5 6C44 46 39 51 35 67l-7-5c-4-16-9-21-25-25l6-6C25 27 30 22 34 6Z" fill="#ad77eb" stroke="#161416" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M34 6c4 16 9 21 25 25-16 4-21 9-25 25-4-16-9-21-25-25C25 27 30 22 34 6Z" fill="#efceff" stroke="#161416" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M34 19v12l-12 3" fill="none" stroke="#fff5ff" strokeWidth="2" strokeLinecap="round" />
      </svg>;
}
