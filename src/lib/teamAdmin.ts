import { prisma } from "@/lib/prisma";
import { cleanTeamName, normalizeInstagram, normalizeTeamName } from "@/lib/teamNames";

// Ações do painel /admin/equipes. Cada função devolve { error } com a mensagem para o organizador.
type Result = { ok: true } | { error: string };

// Logo guardada no banco como imagem pequena (o navegador reduz antes de enviar).
export const LOGO_MAX_CHARS = 200_000;
const LOGO_PATTERN = /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/;

export function isValidLogo(value: unknown): value is string {
  return typeof value === "string" && value.length <= LOGO_MAX_CHARS && LOGO_PATTERN.test(value);
}

function cleanCity(value: unknown) {
  const city = String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  return city || null;
}

async function nameTaken(normalizedName: string, exceptId?: string) {
  const other = await prisma.team.findUnique({ where: { normalizedName }, select: { id: true, name: true } });
  return other && other.id !== exceptId ? other : null;
}

export async function createTeam(input: { name?: unknown; city?: unknown; instagram?: unknown }): Promise<Result> {
  const name = cleanTeamName(input.name);
  const normalizedName = normalizeTeamName(name);
  if (normalizedName.length < 2) return { error: "Informe o nome da equipe." };
  const other = await nameTaken(normalizedName);
  if (other) return { error: `Já existe a equipe "${other.name}".` };
  await prisma.team.create({
    data: {
      name,
      normalizedName,
      city: cleanCity(input.city),
      instagram: normalizeInstagram(input.instagram) || null,
      status: "APPROVED",
    },
  });
  return { ok: true };
}

export async function updateTeam(
  id: string,
  input: { name?: unknown; city?: unknown; instagram?: unknown },
): Promise<Result> {
  const name = cleanTeamName(input.name);
  const normalizedName = normalizeTeamName(name);
  if (normalizedName.length < 2) return { error: "Informe o nome da equipe." };
  const other = await nameTaken(normalizedName, id);
  if (other) return { error: `Já existe a equipe "${other.name}". Use "Juntar" para unificar.` };
  const updated = await prisma.team.updateMany({
    where: { id, status: { not: "MERGED" } },
    data: {
      name,
      normalizedName,
      city: cleanCity(input.city),
      instagram: normalizeInstagram(input.instagram) || null,
    },
  });
  return updated.count === 1 ? { ok: true } : { error: "Equipe não encontrada." };
}

export async function approveTeam(id: string): Promise<Result> {
  const updated = await prisma.team.updateMany({ where: { id, status: "NEW" }, data: { status: "APPROVED" } });
  return updated.count === 1 ? { ok: true } : { error: "Equipe não encontrada ou já aprovada." };
}

export async function setTeamLogo(id: string, logo: unknown): Promise<Result> {
  if (logo !== null && !isValidLogo(logo)) return { error: "Imagem inválida ou grande demais." };
  const updated = await prisma.team.updateMany({
    where: { id, status: { not: "MERGED" }, isIndependent: false },
    data: { logoUrl: logo },
  });
  return updated.count === 1 ? { ok: true } : { error: "Equipe não encontrada." };
}

// Junta a duplicata (source) na equipe principal (target): os atletas passam para a principal,
// e a duplicata fica marcada como MERGED (inscrições que ainda apontem para ela seguem a principal).
export async function mergeTeams(sourceId: string, targetId: string): Promise<Result> {
  if (sourceId === targetId) return { error: "Escolha outra equipe." };
  const [source, target] = await Promise.all([
    prisma.team.findUnique({ where: { id: sourceId } }),
    prisma.team.findUnique({ where: { id: targetId } }),
  ]);
  if (!source || !target || source.status === "MERGED" || target.status === "MERGED") {
    return { error: "Equipe não encontrada." };
  }
  if (source.isIndependent) return { error: "Os Independentes não podem ser juntados a outra equipe." };

  await prisma.$transaction([
    prisma.participant.updateMany({ where: { teamId: source.id }, data: { teamId: target.id } }),
    prisma.team.update({
      where: { id: source.id },
      data: { status: "MERGED", mergedIntoId: target.id, couponCode: null },
    }),
    prisma.team.update({
      where: { id: target.id },
      data: {
        status: target.isIndependent ? target.status : "APPROVED",
        logoUrl: target.logoUrl ?? source.logoUrl,
        instagram: target.instagram ?? source.instagram,
        city: target.city ?? source.city,
        couponCode: target.couponCode ?? source.couponCode,
      },
    }),
  ]);
  return { ok: true };
}
