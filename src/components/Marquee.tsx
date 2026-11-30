import type { ReactNode } from "react";

/** Faixa laranja rolante (ex.: CORRA • SUPERE • VENÇA). Aceita texto ou elementos. */
export default function Marquee({ items, repeat = 8 }: { items: ReactNode[]; repeat?: number }) {
  const all = Array.from({ length: repeat }, () => items).flat();
  return (
    <div className="relative overflow-hidden border-y border-orange-500/30 bg-orange-500 py-3" aria-hidden="true">
      <div className="marquee-track">
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 items-center">
            {all.map((item, index) => (
              <span
                key={index}
                className="heading-adventure flex items-center whitespace-nowrap px-6 text-xl text-black md:text-2xl"
              >
                {item} <span className="pl-6">•</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
