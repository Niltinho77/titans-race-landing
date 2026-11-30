"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { TeamCrest } from "@/components/ranking/TeamCrest";

export type AdminTeam = {
  id: string;
  name: string;
  city: string | null;
  instagram: string | null;
  logoUrl: string | null;
  status: string;
  isIndependent: boolean;
  couponCode: string | null;
  createdAt: string;
  counted: number;
  pending: number;
  members: { id: string; name: string; counts: boolean; pending: boolean }[];
};

const field = "w-full rounded-lg border border-white/20 bg-zinc-900 px-3 py-2 text-sm text-white";
const button = "rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-white/5 disabled:opacity-50";
const LOGO_SIZE = 160;
const LOGO_MAX_CHARS = 200_000;

// Reduz a imagem no navegador (máx. 160 px) e devolve como data URL para guardar no banco.
function resizeLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, LOGO_SIZE / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const webp = canvas.toDataURL("image/webp", 0.9);
      const data = webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
      if (data.length > LOGO_MAX_CHARS) reject(new Error("Imagem grande demais mesmo reduzida."));
      else resolve(data);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível ler a imagem."));
    };
    img.src = url;
  });
}

async function send(payload: Record<string, unknown>) {
  const response = await fetch("/api/admin/teams", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || "Não foi possível salvar.");
}

function TeamCard({ team, others, busy, run }: {
  team: AdminTeam;
  others: AdminTeam[];
  busy: boolean;
  run: (payload: Record<string, unknown>) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(team.name);
  const [city, setCity] = useState(team.city ?? "");
  const [instagram, setInstagram] = useState(team.instagram ?? "");
  const [mergeTarget, setMergeTarget] = useState("");
  const [logoError, setLogoError] = useState("");

  async function uploadLogo(file: File | undefined) {
    if (!file) return;
    setLogoError("");
    try {
      await run({ action: "logo", id: team.id, logo: await resizeLogo(file) });
    } catch (error) {
      setLogoError(error instanceof Error ? error.message : "Falha ao enviar a logo.");
    }
  }

  return (
    <li className={`rounded-xl border p-4 ${team.status === "NEW" ? "border-orange-500/50 bg-orange-500/5" : "border-white/10 bg-zinc-950"}`}>
      <div className="flex flex-wrap items-center gap-3">
        <TeamCrest name={team.name} logoUrl={team.logoUrl} size={44} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-semibold text-white">
            {team.name}
            {team.status === "NEW" && <span className="rounded bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-black">Nova</span>}
            {team.isIndependent && <span className="rounded bg-zinc-700 px-1.5 py-0.5 text-[10px] uppercase text-zinc-200">Fora da disputa</span>}
            {team.couponCode && <span className="rounded border border-white/20 px-1.5 py-0.5 text-[10px] text-zinc-300">Cupom {team.couponCode}</span>}
          </p>
          <p className="text-xs text-zinc-400">
            {team.city || "Cidade não informada"}
            {team.instagram && (
              <>
                {" · "}
                <a href={`https://instagram.com/${team.instagram}`} target="_blank" rel="noopener noreferrer" className="text-orange-300 underline">
                  @{team.instagram}
                </a>
              </>
            )}
          </p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold text-white">{team.counted}</p>
          <p className="text-[11px] text-zinc-500">no ranking{team.pending > 0 ? ` · ${team.pending} pendente${team.pending > 1 ? "s" : ""}` : ""}</p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {team.status === "NEW" && (
          <button type="button" disabled={busy} onClick={() => run({ action: "approve", id: team.id })} className="rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-bold text-black disabled:opacity-50">
            Aprovar
          </button>
        )}
        {!team.isIndependent && (
          <>
            <button type="button" disabled={busy} onClick={() => setEditing(!editing)} className={button}>
              {editing ? "Cancelar edição" : "Editar"}
            </button>
            <label className={`${button} cursor-pointer`}>
              {team.logoUrl ? "Trocar logo" : "Subir logo"}
              <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(event) => uploadLogo(event.target.files?.[0])} />
            </label>
            {team.logoUrl && (
              <button type="button" disabled={busy} onClick={() => run({ action: "logo", id: team.id, logo: null })} className={button}>
                Remover logo
              </button>
            )}
          </>
        )}
      </div>
      {logoError && <p className="mt-2 text-xs text-red-400">{logoError}</p>}

      {editing && (
        <form
          className="mt-3 grid gap-2 md:grid-cols-[2fr_1.5fr_1.5fr_auto]"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await run({ action: "update", id: team.id, name, city, instagram })) setEditing(false);
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nome" className={field} />
          <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Cidade" className={field} />
          <input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@instagram" className={field} />
          <button type="submit" disabled={busy} className="rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold text-black disabled:opacity-50">Salvar</button>
        </form>
      )}

      {!team.isIndependent && others.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
          <span>É duplicata? Juntar com:</span>
          <select value={mergeTarget} onChange={(e) => setMergeTarget(e.target.value)} className="rounded-lg border border-white/20 bg-zinc-900 px-2 py-1.5 text-xs text-white">
            <option value="">Escolha a equipe principal</option>
            {others.map((other) => (
              <option key={other.id} value={other.id}>{other.name}</option>
            ))}
          </select>
          {mergeTarget && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                if (await run({ action: "merge", id: team.id, targetId: mergeTarget })) setMergeTarget("");
              }}
              className="rounded-lg border border-red-400/60 px-3 py-1.5 font-semibold text-red-200 hover:bg-red-500/10 disabled:opacity-50"
            >
              Confirmar: passar {team.members.length} atleta{team.members.length === 1 ? "" : "s"} para {others.find((o) => o.id === mergeTarget)?.name}
            </button>
          )}
        </div>
      )}

      {team.members.length > 0 && (
        <details className="mt-3 text-xs">
          <summary className="cursor-pointer text-zinc-400">Ver atletas ({team.members.length})</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {team.members.map((member) => (
              <li key={member.id}>
                <Link href={`/portal/admin/participante/${member.id}`} className="text-zinc-200 hover:text-orange-300">
                  {member.name}
                </Link>
                {member.pending && <span className="text-zinc-500"> · pagamento pendente</span>}
                {!member.counts && !member.pending && <span className="text-zinc-500"> · não conta (cortesia)</span>}
              </li>
            ))}
          </ol>
        </details>
      )}
    </li>
  );
}

export default function TeamManager({ teams }: { teams: AdminTeam[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [newName, setNewName] = useState("");
  const [newCity, setNewCity] = useState("");
  const [newInstagram, setNewInstagram] = useState("");

  async function run(payload: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      await send(payload);
      router.refresh();
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível salvar.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  const fresh = teams.filter((team) => team.status === "NEW");
  const approved = teams.filter((team) => team.status !== "NEW");
  const mergeOptions = (team: AdminTeam) =>
    teams.filter((other) => other.id !== team.id).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  return (
    <div className="space-y-8">
      <form
        className="grid gap-2 rounded-xl border border-white/10 bg-zinc-950 p-4 md:grid-cols-[2fr_1.5fr_1.5fr_auto]"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await run({ action: "create", name: newName, city: newCity, instagram: newInstagram })) {
            setNewName("");
            setNewCity("");
            setNewInstagram("");
          }
        }}
      >
        <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nova equipe: nome" className={field} />
        <input value={newCity} onChange={(e) => setNewCity(e.target.value)} placeholder="Cidade" className={field} />
        <input value={newInstagram} onChange={(e) => setNewInstagram(e.target.value)} placeholder="@instagram" className={field} />
        <button type="submit" disabled={busy || !newName.trim()} className="rounded-lg bg-orange-500 px-4 py-2 text-xs font-bold text-black disabled:opacity-50">
          Cadastrar
        </button>
      </form>

      {message && <p role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-200">{message}</p>}

      {fresh.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold text-orange-300">Novas para revisar ({fresh.length})</h2>
          <ul className="space-y-3">
            {fresh.map((team) => (
              <TeamCard key={team.id} team={team} others={mergeOptions(team)} busy={busy} run={run} />
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold text-white">Equipes ({approved.length})</h2>
        <ul className="space-y-3">
          {approved.map((team) => (
            <TeamCard key={team.id} team={team} others={mergeOptions(team)} busy={busy} run={run} />
          ))}
        </ul>
      </section>
    </div>
  );
}
