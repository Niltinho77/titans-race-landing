import Link from "next/link";
import Marquee from "@/components/Marquee";
import { TeamCrest } from "@/components/ranking/TeamCrest";
import { EVENT } from "@/config/event";
import { RANKING } from "@/config/ranking";
import { getRanking } from "@/lib/ranking";

const SHOWN = 5; // quantos colocados passam na faixa

// Faixa rolante da página inicial com os primeiros do ranking (cidades ou equipes, a aba principal do momento).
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

  return (
    <Link
      id="ranking"
      href="/ranking"
      className="block transition hover:brightness-110"
      aria-label={`Ranking ${EVENT.editionLabel} por ${byCity ? "cidade" : "equipe"}: ${summary}. Ver ranking completo.`}
    >
      <Marquee
        repeat={3}
        items={[
          `Ranking ${EVENT.editionLabel}`,
          ...top.map((row) => (
            <span key={row.id} className="flex items-center gap-2">
              {row.position}º
              <TeamCrest name={row.name} logoUrl={row.logoUrl} size={26} />
              {row.name}
              <span className="text-base opacity-70 md:text-lg">{row.athletes} atletas</span>
            </span>
          )),
          `Top ${RANKING.podium} equipes ganham troféu`,
          "Ver ranking completo →",
        ]}
      />
    </Link>
  );
}
