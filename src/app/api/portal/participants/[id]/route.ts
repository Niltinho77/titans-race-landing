import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  changesAreOpen,
  normalizeEmail,
  requirePortalUser,
} from "@/lib/portalAuth";
import {
  PORTAL_EDITS,
  TSHIRT_SIZES,
  isCurrentEditionOrder,
  isValidBirthDate,
  shirtChangeIsOpen,
} from "@/lib/registrationChanges";

export const runtime = "nodejs";

const onlyDigits = (value: string) => (value ?? "").replace(/\D/g, "");

type Ctx = {
  params: Promise<{ id: string }>;
};

// CPF, e-mail, modalidade, pedido e extras nunca mudam por aqui.
function editableData(body: unknown, shirtOpen: boolean) {
  const input = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const data: Record<string, string | null> = {};

  if (typeof input.fullName === "string") {
    const fullName = input.fullName.trim().replace(/\s+/g, " ");
    if (fullName.length < 3) return { error: "Informe o nome completo." };
    data.fullName = fullName;
  }
  if (typeof input.birthDate === "string") {
    const birthDate = input.birthDate.trim();
    if (!isValidBirthDate(birthDate)) return { error: "Informe a data de nascimento no formato dd/mm/aaaa." };
    data.birthDate = birthDate;
  }
  if (typeof input.phone === "string") data.phone = onlyDigits(input.phone).slice(0, 11);
  if (typeof input.city === "string") data.city = input.city.trim() || null;
  if (typeof input.state === "string") data.state = input.state.trim().toUpperCase().slice(0, 2) || null;
  // Camiseta: só até o pedido à fábrica e só tamanhos da lista. Fora disso o campo é ignorado.
  if (shirtOpen && typeof input.tshirtSize === "string" && TSHIRT_SIZES.includes(input.tshirtSize)) {
    data.tshirtSize = input.tshirtSize;
  }
  if (typeof input.emergencyName === "string") data.emergencyName = input.emergencyName.trim() || null;
  if (typeof input.emergencyPhone === "string") {
    data.emergencyPhone = onlyDigits(input.emergencyPhone).slice(0, 11) || null;
  }
  if (typeof input.healthInfo === "string") data.healthInfo = input.healthInfo.trim() || null;

  return { data };
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const user = await requirePortalUser();
  const isAdmin = user.role === "ADMIN";

  if (!changesAreOpen() && !isAdmin) {
    return NextResponse.json(
      { error: `O prazo para alterações pelo portal encerrou em ${PORTAL_EDITS.closesLabel}.` },
      { status: 403 }
    );
  }

  const { id } = await params;
  const body = await req.json().catch(() => null);

  const participant = await prisma.participant.findFirst({
    where: {
      id,
      order: { status: "PAID" },
      ...(isAdmin ? {} : { email: normalizeEmail(user.email) }),
    },
    include: { order: { select: { lotId: true } } },
  });

  if (!participant) {
    return NextResponse.json({ error: "Inscrição não encontrada." }, { status: 404 });
  }
  if (!isAdmin && !isCurrentEditionOrder(participant.order.lotId)) {
    return NextResponse.json({ error: "Inscrições de edições anteriores não podem ser alteradas." }, { status: 403 });
  }

  const parsed = editableData(body, shirtChangeIsOpen(participant.order, participant.tshirtSize));
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const { data } = parsed;

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: "Nenhum campo permitido informado." }, { status: 400 });
  }

  const beforeJson = {
    fullName: participant.fullName,
    birthDate: participant.birthDate,
    phone: participant.phone,
    city: participant.city,
    state: participant.state,
    tshirtSize: participant.tshirtSize,
    emergencyName: participant.emergencyName,
    emergencyPhone: participant.emergencyPhone,
    healthInfo: participant.healthInfo,
  };

  const [updated] = await prisma.$transaction([
    prisma.participant.update({
      where: { id },
      data,
    }),
    prisma.participantChangeLog.create({
      data: {
        participantId: id,
        actorUserId: user.id,
        action: "PARTICIPANT_UPDATE",
        beforeJson,
        afterJson: data,
      },
    }),
  ]);

  return NextResponse.json({
    ok: true,
    participant: {
      id: updated.id,
      fullName: updated.fullName,
      birthDate: updated.birthDate,
      phone: updated.phone,
      city: updated.city,
      state: updated.state,
      tshirtSize: updated.tshirtSize,
      emergencyName: updated.emergencyName,
      emergencyPhone: updated.emergencyPhone,
      healthInfo: updated.healthInfo,
    },
  });
}
