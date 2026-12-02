// Regras do que o atleta pode alterar sozinho no Portal do Atleta (3ª edição).
// Tudo o que mexe em preço, número de atletas do pedido ou faixa etária fica com a organização.

import { MODALITIES, TSHIRT_SIZES, getModalityById, type ModalityId } from "@/config/checkout";
import { EVENT } from "@/config/event";
import { LOTS, NO_SHIRT_LABEL, getLotById, getTicketPrice } from "@/config/lots";

const lastLot = LOTS[LOTS.length - 1];
const lastShirtLot = [...LOTS].reverse().find((lot) => lot.includesShirt) ?? lastLot;

export const PORTAL_EDITS = {
  // Dados, modalidade e transferência: até o fechamento do último lote.
  closesAt: lastLot.endsAt,
  closesLabel: lastLot.lastDayLabel,
  // Tamanho da camiseta: até o último lote com camiseta (o pedido à fábrica sai no dia seguinte).
  shirtClosesAt: lastShirtLot.endsAt,
  shirtClosesLabel: lastShirtLot.lastDayLabel,
};

// Trocas que o próprio atleta faz: modalidades individuais de adulto, mesmo preço.
export const SELF_SERVICE_MODALITIES: readonly ModalityId[] = ["competicao", "diversao"];
export const SOLO_MIN_AGE = 16;
export { TSHIRT_SIZES };

export function portalEditsAreOpen(now = Date.now()) {
  return now < Date.parse(PORTAL_EDITS.closesAt);
}

// Só pedidos da edição atual (lote conhecido) podem ser alterados pelo portal.
export function isCurrentEditionOrder(lotId?: string | null) {
  return getLotById(lotId) !== null;
}

export function shirtChangeIsOpen(
  order: { lotId?: string | null },
  tshirtSize: string,
  now = Date.now(),
) {
  const lot = getLotById(order.lotId);
  return (
    lot !== null &&
    lot.includesShirt &&
    tshirtSize !== NO_SHIRT_LABEL &&
    now < Date.parse(PORTAL_EDITS.shirtClosesAt)
  );
}

// "dd/mm/aaaa" -> idade completa no dia da prova (null se a data não for válida).
export function ageOnRaceDay(birthDate: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(birthDate.trim());
  if (!match) return null;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const [raceYear, raceMonth, raceDay] = EVENT.startsAtIso.slice(0, 10).split("-").map(Number);
  let age = raceYear - year;
  if (raceMonth < month || (raceMonth === month && raceDay < day)) age -= 1;
  return age;
}

export function isValidBirthDate(birthDate: string) {
  const age = ageOnRaceDay(birthDate);
  return age !== null && age >= 1 && age <= 100;
}

export type ModalityOption = { id: ModalityId; name: string; blockedReason?: string };

export type ModalityChange =
  | { allowed: true; options: ModalityOption[] }
  | { allowed: false; reason: string };

// Para onde esta inscrição pode trocar sozinha pelo portal.
export function modalityChangeOptions(input: {
  modalityId: string;
  lotId?: string | null;
  participantsInOrder: number;
  birthDate: string;
}): ModalityChange {
  const lot = getLotById(input.lotId);
  if (!lot) return { allowed: false, reason: "Inscrição de edição anterior." };

  const current = input.modalityId as ModalityId;
  if (!SELF_SERVICE_MODALITIES.includes(current)) {
    const name = getModalityById(current)?.name ?? current;
    return {
      allowed: false,
      reason: `Inscrições de ${name} trocam de modalidade só com a organização, porque envolvem outros atletas ou outro preço.`,
    };
  }
  if (input.participantsInOrder !== 1) {
    return {
      allowed: false,
      reason: "Esta inscrição foi paga junto com a de outro atleta. Para trocar a modalidade, fale com a organização.",
    };
  }

  const age = ageOnRaceDay(input.birthDate);
  const options = MODALITIES.filter(
    (modality) =>
      modality.id !== current &&
      SELF_SERVICE_MODALITIES.includes(modality.id) &&
      getTicketPrice(modality.id, lot) === getTicketPrice(current, lot),
  ).map((modality): ModalityOption => {
    if (modality.id === "competicao" && age !== null && age < SOLO_MIN_AGE) {
      return { id: modality.id, name: modality.name, blockedReason: `O Solo é para atletas com ${SOLO_MIN_AGE} anos ou mais no dia da prova.` };
    }
    return { id: modality.id, name: modality.name };
  });

  if (options.length === 0) return { allowed: false, reason: "Não há outra modalidade com o mesmo preço." };
  return { allowed: true, options };
}

// Rótulos do histórico de alterações (portal e admin).
const ACTION_LABELS: Record<string, string> = {
  PARTICIPANT_UPDATE: "Dados atualizados",
  PARTICIPANT_TRANSFER: "Inscrição transferida",
  MODALITY_CHANGE: "Modalidade alterada",
  TEAM_CHANGE: "Equipe alterada",
};

const FIELD_LABELS: Record<string, string> = {
  fullName: "nome",
  birthDate: "nascimento",
  phone: "telefone",
  city: "cidade",
  state: "UF",
  tshirtSize: "camiseta",
  emergencyName: "contato de emergência",
  emergencyPhone: "telefone de emergência",
  healthInfo: "saúde",
  email: "e-mail",
  cpf: "CPF",
};

const asRecord = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

export function describeChange(log: { action: string; beforeJson: unknown; afterJson: unknown }) {
  const title = ACTION_LABELS[log.action] ?? log.action;
  const before = asRecord(log.beforeJson);
  const after = asRecord(log.afterJson);

  if (log.action === "MODALITY_CHANGE") {
    const from = getModalityById(String(before.modalityId ?? ""))?.name ?? String(before.modalityId ?? "?");
    const to = getModalityById(String(after.modalityId ?? ""))?.name ?? String(after.modalityId ?? "?");
    return { title, detail: `${from} → ${to}` };
  }
  if (log.action === "PARTICIPANT_UPDATE") {
    const changed = Object.keys(after).filter(
      (key) => key in FIELD_LABELS && String(after[key] ?? "") !== String(before[key] ?? ""),
    );
    const parts = changed.map((key) =>
      key === "tshirtSize" ? `camiseta ${String(before.tshirtSize ?? "?")} → ${String(after.tshirtSize ?? "?")}` : FIELD_LABELS[key],
    );
    return { title, detail: parts.join(", ") };
  }
  if (log.action === "PARTICIPANT_TRANSFER") {
    return { title, detail: `${String(before.fullName ?? "?")} → ${String(after.fullName ?? "?")}` };
  }
  return { title, detail: "" };
}
