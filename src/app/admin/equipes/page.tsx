import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireAdminUser } from "@/lib/portalAuth";
import PortalHeader from "@/components/portal/PortalHeader";
import { countsForRanking } from "@/lib/ranking";
import TeamManager, { type AdminTeam } from "./TeamManager";

export const dynamic = "force-dynamic";

export default async function TeamsAdminPage() {
  const user = await requireAdminUser();
  const [teams, participants, mergedCount] = await Promise.all([
    prisma.team.findMany({
      where: { status: { not: "MERGED" } },
      select: { id: true, name: true, city: true, instagram: true, logoUrl: true, status: true, isIndependent: true, couponCode: true, createdAt: true },
    }),
    prisma.participant.findMany({
      where: { teamId: { not: null }, order: { status: { in: ["PAID", "PENDING"] } } },
      select: {
        id: true,
        fullName: true,
        teamId: true,
        order: { select: { status: true, asaasPaymentStatus: true, paidAt: true, createdAt: true } },
      },
      orderBy: { fullName: "asc" },
    }),
    prisma.team.count({ where: { status: "MERGED" } }),
  ]);

  const list: AdminTeam[] = teams
    .map((team) => {
      const members = participants
        .filter((participant) => participant.teamId === team.id)
        .map((participant) => ({
          id: participant.id,
          name: participant.fullName,
          counts: countsForRanking(participant.order),
          pending: participant.order.status === "PENDING",
        }));
      return {
        ...team,
        createdAt: team.createdAt.toISOString(),
        counted: members.filter((member) => member.counts).length,
        pending: members.filter((member) => member.pending).length,
        members,
      };
    })
    .sort((a, b) => b.counted - a.counted || a.name.localeCompare(b.name, "pt-BR"));

  return (
    <main className="min-h-screen bg-black text-zinc-100">
      <PortalHeader email={user.email} role={user.role} />
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h1 className="text-3xl font-bold">Equipes do ranking</h1>
          <Link href="/ranking" target="_blank" className="text-sm text-orange-300 underline">
            Ver o ranking público
          </Link>
        </div>
        <p className="mb-8 mt-3 text-zinc-400">
          {list.length} equipes · {list.filter((team) => team.status === "NEW").length} novas para revisar
          {mergedCount > 0 ? ` · ${mergedCount} duplicatas já juntadas` : ""}
        </p>
        <TeamManager teams={list} />
      </div>
    </main>
  );
}
