import Link from "next/link";
import { TeamCrest } from "@/components/ranking/TeamCrest";
import Marquee from "@/components/Marquee";
import { EVENT } from "@/config/event";
import { getRanking } from "@/lib/ranking";

// Faixa da página inicial com os 3 primeiros do ranking (cidades ou equipes, a aba principal do momento).
export async function RankingStrip() {
  let ranking;
  try {
    ranking = await getRanking();
  } catch (error) {
    console.error("Erro ao montar a faixa do ranking:", error);
    return null;
  }
  const byCity = ranking.mainTab === "cidades";
  const top = (byCity ? ranking.cities : ranking.teams).slice(0, 3);
  if (top.length < 3) return null;

  return (
    <>
    <Marquee words={[`RANKING ${EVENT.editionLabel.toUpperCase()}`]} />
    <section id="ranking" className="border-y border-white/10 bg-black px-4 py-10 md:py-14">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="md:max-w-xs">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-orange-400">Ranking · {EVENT.editionLabel}</p>
          <h2 className="heading-adventure mt-2 text-3xl leading-none text-white md:text-4xl">
            Qual {byCity ? "cidade" : "equipe"} leva mais <span className="text-orange-500">Titans</span>?
          </h2>
        </div>

        <ol className="grid grid-cols-3 gap-2 md:flex-1 md:gap-3">
          {top.map((row) => (
            <li
              key={row.id}
              className={`flex flex-col items-center rounded-2xl border px-2 py-4 text-center ${
                row.position === 1 ? "border-orange-500/60 bg-orange-500/[0.08]" : "border-white/10 bg-zinc-950"
              }`}
            >
              <span
                className={`mb-2 flex h-6 w-6 items-center justify-center rounded-md text-xs font-bold ${
                  row.position === 1 ? "bg-orange-500 text-black" : "bg-zinc-800 text-zinc-200"
                }`}
              >
                {row.position}
              </span>
              <TeamCrest name={row.name} logoUrl={row.logoUrl} size={48} />
              <span className="mt-2 line-clamp-2 min-h-[2.5em] text-xs font-semibold leading-tight text-white md:text-sm">
                {row.name}
              </span>
              <span className="heading-adventure mt-1 text-2xl leading-none text-white md:text-3xl">{row.athletes}</span>
              <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-500">atletas</span>
            </li>
          ))}
        </ol>

        <Link
          href="/ranking"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-orange-500 px-6 text-xs font-bold uppercase tracking-[0.16em] text-orange-300 transition hover:bg-orange-500 hover:text-black"
        >
          Ver ranking completo
        </Link>
      </div>
    </section>
    </>
  );
}
