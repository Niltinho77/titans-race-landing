"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ParticipantFormState = {
  fullName: string;
  birthDate: string;
  tshirtSize: string;
  phone: string;
  city: string;
  state: string;
  emergencyName: string;
  emergencyPhone: string;
  healthInfo: string;
};

type TransferState = {
  fullName: string;
  cpf: string;
  birthDate: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  emergencyName: string;
  emergencyPhone: string;
  healthInfo: string;
  termsAccepted: boolean;
};

// dd/mm/aaaa enquanto digita
function formatBirthDate(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

export default function ParticipantPortalForm({
  participantId,
  initial,
  changesOpen,
  closesLabel,
  shirt,
}: {
  participantId: string;
  initial: ParticipantFormState;
  changesOpen: boolean;
  closesLabel: string;
  shirt: { open: boolean; closesLabel: string; sizes: string[]; hasShirt: boolean };
}) {
  const router = useRouter();
  const [form, setForm] = useState<ParticipantFormState>(() => ({ ...initial }));
  const [transfer, setTransfer] = useState<TransferState>({
    fullName: "",
    cpf: "",
    birthDate: "",
    phone: "",
    email: "",
    city: "",
    state: "",
    emergencyName: "",
    emergencyPhone: "",
    healthInfo: "",
    termsAccepted: false,
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setMessage(null);
    setError(null);

    try {
      const { tshirtSize, ...rest } = form;
      const res = await fetch(`/api/portal/participants/${participantId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(shirt.open ? { ...rest, tshirtSize } : rest),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "Falha ao salvar.");
      setMessage("Dados atualizados com sucesso.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function transferRegistration() {
    const confirmed = window.confirm(
      "Confirmar transferência? Seus dados serão substituídos pelos dados do novo participante."
    );
    if (!confirmed) return;

    setSaving(true);
    setMessage(null);
    setError(null);

    try {
      const res = await fetch(`/api/portal/participants/${participantId}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(transfer),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "Falha na transferência.");
      setMessage("Inscrição transferida. O novo participante receberá um e-mail para definir a senha.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha na transferência.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {!changesOpen && (
        <div className="border border-yellow-500/30 bg-yellow-500/10 p-4 text-xs text-yellow-100">
          O prazo para alterações pelo portal encerrou em {closesLabel}. Para corrigir algo, fale com a organização.
        </div>
      )}

      <section className="border border-white/10 bg-zinc-950 p-4 sm:p-5">
        <p className="text-[10px] uppercase tracking-[0.22em] text-zinc-500 sm:text-[11px] sm:tracking-[0.25em]">
          Meus dados
        </p>
        {changesOpen && (
          <p className="mt-2 text-xs text-zinc-400">
            Pode corrigir até {closesLabel}. CPF e e-mail só com a organização.
          </p>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Nome completo" value={form.fullName} onChange={(v) => setForm({ ...form, fullName: v })} />
          <Field
            label="Data de nascimento"
            value={form.birthDate}
            onChange={(v) => setForm({ ...form, birthDate: formatBirthDate(v) })}
            placeholder="dd/mm/aaaa"
            inputMode="numeric"
          />
          <Field label="Telefone / WhatsApp" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
          <Field label="Cidade" value={form.city} onChange={(v) => setForm({ ...form, city: v })} />
          <Field label="UF" value={form.state} onChange={(v) => setForm({ ...form, state: v.toUpperCase().slice(0, 2) })} />
          {shirt.open && changesOpen ? (
            <label className="block text-xs text-zinc-400">
              Tamanho da camiseta
              <select
                value={form.tshirtSize}
                onChange={(event) => setForm({ ...form, tshirtSize: event.target.value })}
                className="mt-1 w-full border border-white/10 bg-black/60 px-3 py-3 text-sm text-zinc-100 outline-none focus:border-orange-500 sm:py-2 sm:text-xs"
              >
                {!shirt.sizes.includes(form.tshirtSize) && <option value={form.tshirtSize}>{form.tshirtSize}</option>}
                {shirt.sizes.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-xs text-zinc-500">Troca liberada até {shirt.closesLabel}, quando as camisetas vão para a fábrica.</span>
            </label>
          ) : (
            <LockedShirtSize
              value={initial.tshirtSize}
              note={shirt.hasShirt ? `A troca de tamanho encerrou em ${shirt.closesLabel}, quando as camisetas foram para a fábrica.` : "Inscrição sem camiseta."}
            />
          )}
          <Field label="Contato de emergência" value={form.emergencyName} onChange={(v) => setForm({ ...form, emergencyName: v })} />
          <Field label="Telefone do contato" value={form.emergencyPhone} onChange={(v) => setForm({ ...form, emergencyPhone: v })} />
        </div>

        <label className="mt-3 block text-xs text-zinc-400">
          Condição de saúde relevante
          <textarea
            value={form.healthInfo}
            onChange={(event) => setForm({ ...form, healthInfo: event.target.value })}
            rows={3}
            className="mt-1 w-full border border-white/10 bg-black/60 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-orange-500"
          />
        </label>

        <button
          type="button"
          onClick={save}
          disabled={saving || !changesOpen}
          className="mt-5 w-full bg-orange-500 px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-black hover:bg-orange-400 disabled:opacity-60 sm:w-auto sm:px-5 sm:text-xs sm:tracking-[0.18em]"
        >
          {saving ? "Salvando..." : "Salvar alterações"}
        </button>
      </section>

      <section className="border border-white/10 bg-zinc-950 p-4 sm:p-5">
        <p className="text-[10px] uppercase tracking-[0.22em] text-zinc-500 sm:text-[11px] sm:tracking-[0.25em]">
          Transferência de inscrição
        </p>
        <p className="mt-2 text-xs text-zinc-400">
          Passe a sua vaga para outra pessoa. A transferência mantém pedido, modalidade, pagamento, extras e tamanho da camiseta. Os dados do participante atual são substituídos e a nova pessoa escolhe a equipe dela no ranking.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Nome completo" value={transfer.fullName} onChange={(v) => setTransfer({ ...transfer, fullName: v })} />
          <Field label="CPF" value={transfer.cpf} onChange={(v) => setTransfer({ ...transfer, cpf: v })} />
          <Field label="Data de nascimento" value={transfer.birthDate} onChange={(v) => setTransfer({ ...transfer, birthDate: formatBirthDate(v) })} placeholder="dd/mm/aaaa" inputMode="numeric" />
          <Field label="Telefone / WhatsApp" value={transfer.phone} onChange={(v) => setTransfer({ ...transfer, phone: v })} />
          <Field label="E-mail" value={transfer.email} onChange={(v) => setTransfer({ ...transfer, email: v })} type="email" />
          <Field label="Cidade" value={transfer.city} onChange={(v) => setTransfer({ ...transfer, city: v })} />
          <Field label="UF" value={transfer.state} onChange={(v) => setTransfer({ ...transfer, state: v.toUpperCase().slice(0, 2) })} />
          <LockedShirtSize value={form.tshirtSize} note="A camiseta segue a da inscrição. Para trocar o tamanho, use Meus dados antes de transferir." />
          <Field label="Contato de emergência" value={transfer.emergencyName} onChange={(v) => setTransfer({ ...transfer, emergencyName: v })} />
          <Field label="Telefone do contato" value={transfer.emergencyPhone} onChange={(v) => setTransfer({ ...transfer, emergencyPhone: v })} />
        </div>

        <label className="mt-3 block text-xs text-zinc-400">
          Condição de saúde relevante
          <textarea
            value={transfer.healthInfo}
            onChange={(event) => setTransfer({ ...transfer, healthInfo: event.target.value })}
            rows={3}
            className="mt-1 w-full border border-white/10 bg-black/60 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-orange-500"
          />
        </label>

        <label className="mt-4 flex items-start gap-2 text-xs text-zinc-300">
          <input
            type="checkbox"
            checked={transfer.termsAccepted}
            onChange={(event) => setTransfer({ ...transfer, termsAccepted: event.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-white/20 bg-black"
          />
          <span>
            O novo participante declara estar ciente e de acordo com o regulamento e termo de responsabilidade da Titans Race.
          </span>
        </label>

        <button
          type="button"
          onClick={transferRegistration}
          disabled={saving || !changesOpen}
          className="mt-5 w-full border border-red-500/40 bg-red-500/10 px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-red-100 hover:bg-red-500/15 disabled:opacity-60 sm:w-auto sm:px-5 sm:text-xs sm:tracking-[0.18em]"
        >
          Transferir inscrição
        </button>
      </section>

      {message && (
        <div className="border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200">
          {message}
        </div>
      )}
      {error && (
        <div className="border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200">
          {error}
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  inputMode?: "numeric" | "tel" | "email" | "text";
}) {
  return (
    <label className="block text-xs text-zinc-400">
      {label}
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        inputMode={inputMode}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full border border-white/10 bg-black/60 px-3 py-3 text-sm text-zinc-100 outline-none focus:border-orange-500 sm:py-2 sm:text-xs"
      />
    </label>
  );
}

function LockedShirtSize({ value, note }: { value: string; note: string }) {
  return (
    <div className="text-xs text-zinc-400">
      Tamanho da camiseta
      <p className="mt-1 border border-white/10 bg-black/60 px-3 py-3 text-sm text-zinc-100 sm:py-2 sm:text-xs">
        {value}
      </p>
      <p className="mt-1 text-xs text-zinc-500">{note}</p>
    </div>
  );
}
