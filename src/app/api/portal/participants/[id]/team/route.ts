import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeEmail, requirePortalUser } from "@/lib/portalAuth";
import { RANKING, teamChangeIsOpen } from "@/config/ranking";
import { parseTeamChoice } from "@/lib/teamNames";
import { resolveTeamChoice } from "@/lib/teams";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

// Atleta logado no Portal escolhe (ou troca) a equipe que defende no ranking.
// Tem prazo próprio (RANKING.closesAt), independente do bloqueio dos demais dados do Portal.
export async function PUT(req: Request, { params }: Ctx) {
  const user = await requirePortalUser();

  if (!teamChangeIsOpen() && user.role !== "ADMIN") {
    return NextResponse.json(
      { error: `A escolha de equipe encerrou em ${RANKING.closesLabel}.` },
      { status: 403 },
    );
  }

  try {
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const choice = parseTeamChoice(body?.team);
    if (!choice) {
      return NextResponse.json({ error: "Escolha a sua equipe." }, { status: 400 });
    }

    const participant = await prisma.participant.findFirst({
      where: {
        id,
        order: { status: "PAID" },
        ...(user.role === "ADMIN" ? {} : { email: normalizeEmail(user.email) }),
      },
      select: { id: true, teamId: true },
    });
    if (!participant) {
      return NextResponse.json({ error: "Inscrição não encontrada." }, { status: 404 });
    }

    const teamId = await resolveTeamChoice(choice);
    if (!teamId) {
      return NextResponse.json({ error: "Equipe não encontrada. Tente de novo." }, { status: 400 });
    }
    const team = await prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true, name: true, logoUrl: true },
    });

    if (participant.teamId !== teamId) {
      await prisma.$transaction([
        prisma.participant.update({
          where: { id: participant.id },
          data: { teamId, teamJoinedAt: new Date() },
        }),
        prisma.participantChangeLog.create({
          data: {
            participantId: participant.id,
            actorUserId: user.id,
            action: "TEAM_CHANGE",
            beforeJson: { teamId: participant.teamId },
            afterJson: { teamId },
          },
        }),
      ]);
    }

    return NextResponse.json({ team });
  } catch (error) {
    console.error("Erro ao escolher equipe pelo portal:", error);
    return NextResponse.json({ error: "Não foi possível salvar agora. Tente de novo." }, { status: 500 });
  }
}
