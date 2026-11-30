import type { CSSProperties } from "react";
import Link from "next/link";
import { ChevronRight, Trophy } from "lucide-react";
import { TeamCrest } from "@/components/ranking/TeamCrest";
import { EVENT } from "@/config/event";
import { RANKING } from "@/config/ranking";
import { getRanking } from "@/lib/ranking";

const SHOWN = 5; // quantos colocados passam na faixa
const SECONDS_PER_ITEM = 6; // velocidade da faixa: quanto maior, mais devagar

// Faixa rolante discreta da página inicial com os primeiros do ranking
// (cidades ou equipes, a aba principal do momento). A faixa inteira leva para /ranking.
export async function RankingStrip() {
  let ranking;
  try {
    ranking = await getRanking();
  } catch (error) {
    console.error("Erro ao montar a faixa do ranking:", error);
    return null;
  }
  const byCity = ranking.mainTab === "cidades";
  const top = (byCity ? ranking.cities : ranking.teams).slice(0, SHOWN);
  if (top.length < 3) return null;

  const summary = top.map((row) => `${row.position}º ${row.name}, ${row.athletes} atletas`).join("; ");
  // Cada volta da faixa repete a lista 2x para cobrir telas largas mesmo com poucos colocados.
  const itemsPerLoop = (top.length + 1) * 2;
  const trackStyle = { "--marquee-duration": `${itemsPerLoop * SECONDS_PER_ITEM}s` } as CSSProperties;

  const items = (
    <>
      {top.map((row) => (
        <span key={row.id} className="flex items-center gap-2.5 px-5 md:px-7">
          <span className={`text-sm font-bold ${row.position === 1 ? "text-orange-400" : "text-zinc-500"}`}>
            {row.position}º
          </span>
          <TeamCrest name={row.name} logoUrl={row.logoUrl} size={22} />
          <span className="text-sm font-semibold text-white">{row.name}</span>
          <span className="text-xs text-zinc-500">{row.athletes} atletas</span>
        </span>
      ))}
      <span className="flex items-center gap-2 px-5 text-xs uppercase tracking-[0.16em] text-zinc-400 md:px-7">
        <Trophy className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
        Top {RANKING.podium} equipes ganham troféu
      </span>
    </>
  );

  return (
    <Link
      id="ranking"
      href="/ranking"
      aria-label={`Ranking ${EVENT.editionLabel} por ${byCity ? "cidade" : "equipe"}: ${summary}. Ver ranking completo.`}
      className="group marquee-pausable flex items-stretch border-y border-white/10 bg-zinc-950"
    >
      <span className="flex shrink-0 items-center gap-2 border-r border-white/10 px-4 py-3 md:px-6">
        <Trophy className="h-4 w-4 text-orange-400" aria-hidden="true" />
        <span className="flex flex-col leading-tight">
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-white">Ranking</span>
          <span className="text-[10px] uppercase tracking-[0.16em] text-orange-400">{EVENT.editionLabel}</span>
        </span>
      </span>

      <span
        className="marquee-scrollable relative flex min-w-0 flex-1 items-center overflow-hidden py-3 [mask-image:linear-gradient(to_right,transparent,black_32px,black_calc(100%-32px),transparent)]"
        aria-hidden="true"
      >
        <span className="marquee-track items-center" style={trackStyle}>
          {[0, 1, 2, 3].map((copy) => (
            // data-dup: cópias que só existem para a animação (somem quando ela está desligada).
            <span key={copy} data-dup={copy > 0 || undefined} className="flex shrink-0 items-center">
              {items}
            </span>
          ))}
        </span>
      </span>

      <span className="hidden shrink-0 items-center gap-1 border-l border-white/10 px-6 text-[11px] font-bold uppercase tracking-[0.16em] text-orange-300 transition group-hover:text-orange-200 md:flex">
        Ver completo
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </span>
    </Link>
  );
}
