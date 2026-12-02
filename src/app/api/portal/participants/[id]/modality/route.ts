import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getModalityById } from "@/config/checkout";
import { changesAreOpen, normalizeEmail, requirePortalUser } from "@/lib/portalAuth";
import { PORTAL_EDITS, modalityChangeOptions } from "@/lib/registrationChanges";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ id: string }> };

// Atleta troca a própria modalidade (Solo <-> Diversão, mesmo preço) pelo Portal do Atleta.
// Muda só Order.modalityId; valores, lote, pagamento, extras e camiseta ficam como estão.
export async function POST(req: Request, { params }: Ctx) {
  const user = await requirePortalUser();

  if (!changesAreOpen() && user.role !== "ADMIN") {
    return NextResponse.json(
      { error: `A troca de modalidade pelo portal encerrou em ${PORTAL_EDITS.closesLabel}.` },
      { status: 403 },
    );
  }

  try {
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const target = typeof body?.modalityId === "string" ? body.modalityId : "";

    const participant = await prisma.participant.findFirst({
      where: {
        id,
        order: { status: "PAID" },
        ...(user.role === "ADMIN" ? {} : { email: normalizeEmail(user.email) }),
      },
      select: {
        id: true,
        birthDate: true,
        order: { select: { id: true, modalityId: true, lotId: true, _count: { select: { participants: true } } } },
      },
    });
    if (!participant) {
      return NextResponse.json({ error: "Inscrição não encontrada." }, { status: 404 });
    }

    const { order } = participant;
    const change = modalityChangeOptions({
      modalityId: order.modalityId,
      lotId: order.lotId,
      participantsInOrder: order._count.participants,
      birthDate: participant.birthDate,
    });
    if (!change.allowed) {
      return NextResponse.json({ error: change.reason }, { status: 400 });
    }
    const option = change.options.find((item) => item.id === target);
    if (!option) {
      return NextResponse.json({ error: "Escolha uma das modalidades disponíveis." }, { status: 400 });
    }
    if (option.blockedReason) {
      return NextResponse.json({ error: option.blockedReason }, { status: 400 });
    }

    // Só troca se a modalidade ainda for a que o atleta viu (evita dois cliques simultâneos).
    const from = order.modalityId;
    const changed = await prisma.$transaction(async (tx) => {
      const result = await tx.order.updateMany({
        where: { id: order.id, modalityId: from },
        data: { modalityId: option.id },
      });
      if (result.count !== 1) return false;
      await tx.participantChangeLog.create({
        data: {
          participantId: participant.id,
          actorUserId: user.id,
          action: "MODALITY_CHANGE",
          beforeJson: { modalityId: from },
          afterJson: {
            modalityId: option.id,
            reason: user.role === "ADMIN" ? "Pela organização, no Portal do Atleta" : "Pelo próprio atleta, no Portal do Atleta",
          },
        },
      });
      return true;
    });
    if (!changed) {
      return NextResponse.json({ error: "A inscrição mudou enquanto você editava. Recarregue a página." }, { status: 409 });
    }

    return NextResponse.json({ ok: true, modality: { id: option.id, name: getModalityById(option.id)?.name ?? option.id } });
  } catch (error) {
    console.error("Erro ao trocar modalidade pelo portal:", error);
    return NextResponse.json({ error: "Não foi possível trocar agora. Tente de novo." }, { status: 500 });
  }
}
