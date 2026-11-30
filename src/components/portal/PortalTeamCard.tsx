"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Shield, Trophy } from "lucide-react";
import { TeamCrest } from "@/components/ranking/TeamCrest";
import { TeamPicker, type TeamPickerValue } from "@/components/ranking/TeamPicker";

const INDEPENDENT_LOGO = "/pwa/icon-192.png";

export type PortalTeam = { name: string; logoUrl: string | null; isIndependent: boolean };

type Props = {
  participantId: string;
  /** Nome do atleta: aparece quando o mesmo e-mail tem mais de uma inscrição. */
  athleteName?: string;
  team: PortalTeam | null;
  open: boolean;
  closesLabel: string;
  podium: number;
};

const logoOf = (team: PortalTeam) => team.logoUrl ?? (team.isIndependent ? INDEPENDENT_LOGO : null);

// Cartão "Minha equipe" do Portal do Atleta: mostra a equipe com o brasão e permite escolher ou trocar.
export default function PortalTeamCard({ participantId, athleteName, team: initialTeam, open, closesLabel, podium }: Props) {
  const router = useRouter();
  const [team, setTeam] = useState(initialTeam);
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState<TeamPickerValue | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  function cancel() {
    setEditing(false);
    setChoice(null);
    setError(null);
  }

  async function save() {
    if (!choice) {
      setError("Escolha a sua equipe.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/portal/participants/${participantId}/team`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ team: choice.choice }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Não foi possível salvar agora.");
      setTeam({
        name: data?.team?.name ?? choice.label,
        logoUrl: data?.team?.logoUrl ?? choice.logoUrl ?? null,
        isIndependent: "independent" in choice.choice,
      });
      setEditing(false);
      setChoice(null);
      setJustSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar agora.");
    } finally {
      setSaving(false);
    }
  }

  const label = athleteName ? (
    <p className="mb-3 truncate text-[10px] uppercase tracking-[0.22em] text-zinc-500 sm:text-[11px]">{athleteName}</p>
  ) : null;

  // Escolhendo / trocando
  if (editing) {
    return (
      <div className="border border-orange-500/40 bg-zinc-950 p-4 sm:p-5">
        {label}
        <p className="heading-adventure text-2xl text-white sm:text-3xl">
          {team ? "Trocar equipe" : "Escolher equipe"}
        </p>
        <div className="mt-4">
          <TeamPicker value={choice} onChange={setChoice} />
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
            disabled={saving || !choice}
            className="bg-orange-500 px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-black transition hover:bg-orange-400 disabled:opacity-50"
          >
            {saving ? "Salvando..." : "Salvar equipe"}
          </button>
          <button
            type="button"
            onClick={cancel}
            className="border border-white/15 px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-300 transition hover:border-white/40 hover:text-white"
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  // Sem equipe: chamada para escolher
  if (!team) {
    return (
      <div className="relative overflow-hidden border border-orange-500/50 bg-[linear-gradient(120deg,rgba(249,115,22,0.18),rgba(0,0,0,0.9)_60%)] p-4 sm:p-6">
        <Shield className="pointer-events-none absolute -right-6 -top-6 h-36 w-36 text-orange-500/10" aria-hidden="true" />
        {label}
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-orange-300 sm:text-[11px]">
              Você ainda está sem equipe
            </p>
            <h3 className="heading-adventure mt-2 text-3xl leading-none text-white sm:text-4xl">
              Qual equipe você vai defender?
            </h3>
            <p className="mt-3 text-sm leading-6 text-zinc-300">
              Escolha a sua academia, box ou grupo e ajude a subir no ranking. As {podium} primeiras equipes ganham{" "}
              <strong className="text-white">troféu e área reservada</strong> na arena.
            </p>
          </div>
          {open ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="w-full shrink-0 bg-orange-500 px-6 py-3 text-[11px] font-bold uppercase tracking-[0.16em] text-black transition hover:bg-orange-400 sm:w-auto"
            >
              Escolher minha equipe
            </button>
          ) : (
            <p className="text-xs text-zinc-400">A escolha de equipe encerrou em {closesLabel}.</p>
          )}
        </div>
      </div>
    );
  }

  // Com equipe
  return (
    <div className="relative overflow-hidden border border-white/10 bg-zinc-950 p-4 sm:p-6">
      <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(circle_at_80%_50%,rgba(249,115,22,0.14),transparent_65%)]" />
      {label}
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <TeamCrest name={team.name} logoUrl={logoOf(team)} size={72} />
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-orange-300 sm:text-[11px]">
              {justSaved ? "Equipe salva! Você defende" : "Você defende"}
            </p>
            <h3 className="heading-adventure mt-1 break-words text-3xl leading-none text-white sm:text-4xl">{team.name}</h3>
            {open && (
              <p className="mt-2 text-xs text-zinc-500">Dá para trocar até {closesLabel}.</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link
            href="/ranking"
            className="inline-flex items-center gap-2 bg-orange-500 px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-black transition hover:bg-orange-400"
          >
            <Trophy className="h-4 w-4" aria-hidden="true" />
            Ver ranking
          </Link>
          {open && (
            <button
              type="button"
              onClick={() => {
                setJustSaved(false);
                setEditing(true);
              }}
              className="border border-white/15 px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] text-zinc-300 transition hover:border-orange-500 hover:text-white"
            >
              Trocar equipe
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
