/** Faixa laranja rolante (ex.: CORRA • SUPERE • VENÇA). */
export default function Marquee({ words, repeat = 8 }: { words: string[]; repeat?: number }) {
  const items = Array.from({ length: repeat }, () => words).flat();
  return (
    <div className="relative overflow-hidden border-y border-orange-500/30 bg-orange-500 py-3" aria-hidden="true">
      <div className="marquee-track">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0">
            {items.map((word, index) => (
              <span key={index} className="heading-adventure whitespace-nowrap px-6 text-xl text-black md:text-2xl">
                {word} <span className="pl-6">•</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
