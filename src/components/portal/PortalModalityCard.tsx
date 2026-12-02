"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Flag } from "lucide-react";
import type { ModalityChange } from "@/lib/registrationChanges";

// Resumo de cada modalidade (igual ao regulamento).
const SUMMARY: Record<string, string> = {
  competicao: "Cronometrada, com punições e classificação. 16+ anos.",
  diversao: "Sem cronometragem, obstáculos opcionais. Pela experiência.",
  duplas: "Dupla cronometrada, com punições e classificação.",
  equipes: "Quarteto cronometrado, com no mínimo 1 mulher.",
  kids: "Pista exclusiva de cerca de 1 km, 2 a 13 anos.",
};

const WHATSAPP = "https://wa.me/5555992234690";

type Props = {
  participantId: string;
  modality: { id: string; name: string };
  change: ModalityChange;
  open: boolean;
  closesLabel: string;
};

// Cartão "Modalidade" do Portal do Atleta: mostra a modalidade e permite a troca Solo <-> Diversão.
export default function PortalModalityCard({ participantId, modality, change, open, closesLabel }: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const options = change.allowed ? change.options : [];
  const chosen = options.find((option) => option.id === target) ?? null;

  async function save() {
    if (!chosen || chosen.blockedReason) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/portal/participants/${participantId}/modality`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ modalityId: chosen.id }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Não foi possível trocar agora.");
      setSaved(`${modality.name} → ${data?.modality?.name ?? chosen.name}`);
      setEditing(false);
      setTarget(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível trocar agora.");
    } finally {
      setSaving(false);
    }
  }

  const whatsappHref = `${WHATSAPP}?text=${encodeURIComponent(
    `Olá! Quero trocar a modalidade da minha inscrição na Titans Race (hoje: ${modality.name}).`,
  )}`;

  return (
    <section className="border border-white/10 bg-zinc-950 p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center border border-orange-500/40 bg-orange-500/10">
            <Flag className="h-5 w-5 text-orange-400" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.22em] text-zinc-500 sm:text-[11px]">Modalidade</p>
            <p className="heading-adventure mt-1 text-2xl leading-none text-white sm:text-3xl">{modality.name}</p>
            {SUMMARY[modality.id] && <p className="mt-2 text-xs text-zinc-400">{SUMMARY[modality.id]}</p>}
          </div>
        </div>

        {change.allowed && open && !editing && (
          <button
            type="button"
            onClick={() => {
              setEditing(true);
              setSaved(null);
              setTarget(options.length === 1 ? options[0].id : null);
            }}
            className="w-full shrink-0 border border-orange-500/50 px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-orange-200 transition hover:bg-orange-500/10 sm:w-auto"
          >
            Trocar modalidade
          </button>
        )}
      </div>

      {saved && (
        <p className="mt-4 border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          Modalidade trocada: {saved}. Valor, camiseta e extras continuam iguais.
        </p>
      )}

      {editing && (
        <div className="mt-5 border-t border-white/10 pt-4">
          <p className="text-xs text-zinc-300">
            Mesmo preço: a troca não tem custo e não muda pagamento, camiseta nem extras. Dá para trocar até {closesLabel}.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {options.map((option) => (
              <button
                key={option.id}
                type="button"
                disabled={Boolean(option.blockedReason)}
                onClick={() => setTarget(option.id)}
                aria-pressed={target === option.id}
                className={`border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  target === option.id ? "border-orange-500 bg-orange-500/10" : "border-white/15 hover:border-white/40"
                }`}
              >
                <span className="block text-sm font-semibold text-white">{option.name}</span>
                <span className="mt-1 block text-xs text-zinc-400">{option.blockedReason ?? SUMMARY[option.id]}</span>
              </button>
            ))}
          </div>
          {error && (
            <p role="alert" className="mt-3 text-sm text-red-400">
              {error}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={save}
              disabled={saving || !chosen || Boolean(chosen.blockedReason)}
              className="bg-orange-500 px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-black transition hover:bg-orange-400 disabled:opacity-50"
            >
              {saving ? "Trocando..." : chosen ? `Confirmar: ir para ${chosen.name}` : "Escolha a modalidade"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setTarget(null);
                setError(null);
              }}
              className="border border-white/15 px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-300 transition hover:border-white/40 hover:text-white"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {!change.allowed && open && (
        <p className="mt-4 text-xs text-zinc-400">
          {change.reason}{" "}
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="font-semibold text-orange-300 hover:text-orange-200">
            Chamar no WhatsApp
          </a>
        </p>
      )}
      {!open && (
        <p className="mt-4 text-xs text-yellow-100">A troca de modalidade pelo portal encerrou em {closesLabel}.</p>
      )}
    </section>
  );
}
