import React, { useState } from 'react';

interface HeroProps {
  onAttack: (payload: string) => void;
}

export const Hero: React.FC<HeroProps> = ({ onAttack }) => {
  const [query, setQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onAttack(query);
  };

  return (
    <section className="text-center pt-5 pb-1.5">
      <h1 className="text-[clamp(2rem,4.6vw,3.2rem)] font-semibold tracking-tight leading-[1.08] m-0 text-cf-text">
        I cook too much, and I write it all down.
      </h1>
      <p className="mt-3.5 mx-auto max-w-[560px] text-[1.02rem] text-cf-text-muted leading-relaxed">
        Hi, I'm Luuk. Mostly Brazilian food, a bit of everything else. Search my recipes:
      </p>
      
      <form onSubmit={handleSearch} className="flex gap-2.5 max-w-[520px] mx-auto mt-5">
        <input 
          type="url"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Enter a URL to scrape recipes from…"
          className="flex-1 text-[15px] px-4 py-3 rounded-lg bg-cf-bg-200 border border-cf-border text-cf-text outline-none focus:border-cf-orange focus:ring-3 focus:ring-cf-orange-light"
          spellCheck={false}
        />
        <button type="submit" className="text-sm font-semibold text-white bg-cf-orange rounded-lg px-5 hover:brightness-105 transition-[filter]">
          Launch Worker
        </button>
      </form>

      <div className="flex items-center gap-2.5 justify-center flex-wrap mt-3.5">
        <span className="font-mono text-[11px] text-cf-text-faint tracking-wide">or send the Cloud Worker to an example URL:</span>
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => onAttack('https://cloudflare.com/recipe-page')} className="font-mono text-[11px] px-3 py-1.5 rounded-full bg-cf-bg-300 border border-cf-border text-cf-text hover:border-cf-text-muted transition-colors">cloudflare recipe</button>
          <button onClick={() => onAttack('https://kth.edu/cloud-kitchen')} className="font-mono text-[11px] px-3 py-1.5 rounded-full bg-cf-bg-300 border border-cf-border text-cf-text hover:border-cf-text-muted transition-colors">kth demo</button>
          <button onClick={() => onAttack('https://chef.example.com/lookup')} className="font-mono text-[11px] px-3 py-1.5 rounded-full bg-cf-bg-300 border border-cf-border text-cf-text hover:border-cf-text-muted transition-colors">sample scrape</button>
        </div>
      </div>
    </section>
  );
};