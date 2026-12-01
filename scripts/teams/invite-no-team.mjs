// Convite para os atletas pagos (3ª edição) sem equipe escolherem a equipe no Portal do Atleta.
//   node scripts/teams/invite-no-team.mjs preview   -> conta destinatários e gera .tmp/team-invite/preview.html
//   node scripts/teams/invite-no-team.mjs send      -> envia (pula quem já recebeu ou já escolheu equipe)
// Lista e registro de envios ficam em .tmp/team-invite/ (fora do git: têm dados pessoais).
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { setTimeout as delay } from "node:timers/promises";

const require = createRequire(import.meta.url);
const { PrismaClient } = require("@prisma/client");
const { Resend } = require("resend");

const mode = process.argv[2];
if (!["preview", "send"].includes(mode)) {
  console.error("Use: preview | send");
  process.exit(1);
}

const env = parseEnv(await readFile(".env", "utf8"));
const db = new PrismaClient({ datasources: { db: { url: env.DATABASE_URL } } });
const DIR = ".tmp/team-invite";
const SENT = `${DIR}/sent.json`;
const SITE = "https://www.titansrace.com.br";
const EDITION3_LOTS = ["preVendaVeteranos", "blackWeek", "lote1", "lote2", "loteFinal", "loteExtra"];
const SUBJECT = "Escolha sua equipe no ranking da Titans Race";
const C = { orange: "#F97316", bg: "#0A0A0A", card: "#141414", border: "#2A2A2A", text: "#F5F5F5", muted: "#A3A3A3", faint: "#737373" };

const escape = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const firstName = (name) => name.trim().split(/\s+/)[0] || name;
const listNames = (names) => (names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} e ${names.at(-1)}`);

async function retry(fn) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= 5 || !/reach database|timed out/i.test(String(error?.message))) throw error;
      await delay(4000);
    }
  }
}

// Um e-mail por endereço; quem tem mais de uma inscrição sem equipe (ex.: pai + filho) recebe uma só.
async function recipients() {
  const rows = await retry(() =>
    db.participant.findMany({
      where: {
        teamId: null,
        order: { status: "PAID", lotId: { in: EDITION3_LOTS }, NOT: { asaasPaymentStatus: "COMPLIMENTARY" } },
      },
      select: { fullName: true, email: true },
      orderBy: { fullName: "asc" },
    }),
  );
  const byEmail = new Map();
  for (const row of rows) {
    const email = row.email.trim().toLowerCase();
    if (!email.includes("@")) continue;
    const names = byEmail.get(email) ?? [];
    names.push(row.fullName.trim());
    byEmail.set(email, names);
  }
  return Array.from(byEmail, ([email, names]) => ({ email, names }));
}

function render({ names }) {
  const first = escape(firstName(names[0]));
  const athletes = names.length > 1 ? `As inscrições de ${escape(listNames(names.map(firstName)))} ainda estão` : "Sua inscrição ainda está";
  const step = (n, html) =>
    `<p style="margin: 0 0 10px 0; font-size: 14px; line-height: 1.6; color: ${C.text};"><span style="color: ${C.orange}; font-weight: 800;">${n}.</span> ${html}</p>`;
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="dark" />
<title>${SUBJECT}</title>
</head>
<body style="margin: 0; padding: 0; background: ${C.bg};">
<div style="display: none; max-height: 0; overflow: hidden;">As 3 equipes com mais atletas ganham troféu e área reservada na arena.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background: ${C.bg};">
<tr><td align="center" style="padding: 24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; background: ${C.bg}; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: ${C.text};">

  <tr><td align="center" style="padding: 8px 28px 0 28px;">
    <img src="${SITE}/pwa/icon-192.png" width="72" height="72" alt="Titans Race" style="display: block; border-radius: 16px; border: 0;" />
    <p style="margin: 14px 0 0 0; font-size: 22px; font-weight: 900; letter-spacing: 0.22em; color: ${C.text};">TITANS RACE</p>
    <p style="margin: 4px 0 0 0; font-size: 11px; font-weight: 700; letter-spacing: 0.3em; color: ${C.orange};">CORRA • SUPERE • VENÇA</p>
  </td></tr>

  <tr><td style="padding: 28px 28px 24px 28px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background: linear-gradient(135deg, #1F1209 0%, #141414 60%); background-color: #1A120B; border: 1px solid rgba(249,115,22,0.45); border-radius: 18px;">
      <tr><td style="padding: 28px 24px; text-align: center;">
        <span style="display: inline-block; background: rgba(249,115,22,0.14); color: ${C.orange}; border: 1px solid rgba(249,115,22,0.45); border-radius: 999px; padding: 6px 14px; font-size: 11px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase;">🏆 Ranking de equipes</span>
        <h1 style="margin: 18px 0 8px 0; font-size: 28px; line-height: 1.2; font-weight: 900; color: ${C.text};">${first}, qual é a sua equipe?</h1>
        <p style="margin: 0; font-size: 15px; line-height: 1.6; color: ${C.muted};">As <strong style="color: ${C.text};">3 academias, boxes ou grupos</strong> com mais atletas inscritos ganham <strong style="color: ${C.text};">troféu e área reservada</strong> para montar a tenda no dia da prova.</p>
      </td></tr>
    </table>
  </td></tr>

  <tr><td style="padding: 0 28px 20px 28px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background: ${C.card}; border: 1px solid ${C.border}; border-radius: 14px;">
      <tr><td style="padding: 20px 22px;">
        <p style="margin: 0 0 12px 0; font-size: 11px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: ${C.orange};">Leva 1 minuto</p>
        <p style="margin: 0 0 14px 0; font-size: 14px; line-height: 1.6; color: ${C.muted};">${athletes} sem equipe. Escolha pelo Portal do Atleta:</p>
        ${step(1, "Entre no portal com o e-mail da inscrição.")}
        ${step(2, "No cartão <strong>Minha equipe</strong>, procure a sua. Se ela ainda não existir, cadastre.")}
        ${step(3, "Treina sozinho? Escolha <strong>Independente</strong>.")}
        <p style="margin: 18px 0 16px 0;"><a href="${SITE}/portal" style="display: inline-block; background: ${C.orange}; color: #0A0A0A; font-size: 13px; font-weight: 800; text-decoration: none; border-radius: 999px; padding: 13px 24px; text-transform: uppercase; letter-spacing: 0.08em;">Escolher minha equipe</a></p>
        <p style="margin: 0; font-size: 12px; line-height: 1.6; color: ${C.faint};">Não lembra a senha? Na tela de login, use <strong>Definir ou recuperar senha</strong>. Dá para escolher ou trocar de equipe até 28/02.</p>
      </td></tr>
    </table>
  </td></tr>

  <tr><td align="center" style="padding: 0 28px 24px 28px;">
    <a href="${SITE}/ranking" style="font-size: 13px; font-weight: 700; color: ${C.orange}; text-decoration: none;">Ver o ranking agora →</a>
  </td></tr>

  <tr><td align="center" style="padding: 8px 28px 8px 28px;">
    <p style="margin: 0 0 6px 0; font-size: 12px; line-height: 1.6; color: ${C.faint};">Dúvidas? Responda este e-mail ou fale com a organização pelo WhatsApp (55) 99223-4690.</p>
    <p style="margin: 0 0 24px 0; font-size: 11px; color: #525252;">Titans Race · Alegrete/RS · Você recebeu este e-mail porque está inscrito na 3ª edição.</p>
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    `${firstName(names[0])}, qual é a sua equipe?`,
    ``,
    `As 3 academias, boxes ou grupos com mais atletas inscritos ganham troféu e área reservada para montar a tenda no dia da prova.`,
    ``,
    `${names.length > 1 ? `As inscrições de ${listNames(names.map(firstName))} ainda estão` : "Sua inscrição ainda está"} sem equipe. Escolha pelo Portal do Atleta:`,
    `1. Entre em ${SITE}/portal com o e-mail da inscrição.`,
    `2. No cartão "Minha equipe", procure a sua. Se ela ainda não existir, cadastre.`,
    `3. Treina sozinho? Escolha "Independente".`,
    ``,
    `Não lembra a senha? Na tela de login, use "Definir ou recuperar senha". Dá para escolher ou trocar até 28/02.`,
    `Ranking: ${SITE}/ranking`,
    ``,
    `Dúvidas? Responda este e-mail ou chame no WhatsApp (55) 99223-4690.`,
  ].join("\n");
  return { html, text };
}

await mkdir(DIR, { recursive: true });
const list = await recipients();
const sent = new Set(JSON.parse(await readFile(SENT, "utf8").catch(() => "[]")));
const pending = list.filter((r) => !sent.has(r.email));
console.log(`sem equipe: ${list.length} e-mails · já enviados: ${list.length - pending.length} · a enviar: ${pending.length}`);

if (mode === "preview") {
  await writeFile(`${DIR}/preview.html`, render({ names: ["Atleta Exemplo"] }).html);
  await writeFile(`${DIR}/preview-multi.html`, render({ names: ["Maria Exemplo", "Pedro Exemplo"] }).html);
  console.log(`prévia em ${DIR}/preview.html`);
} else {
  const resend = new Resend(env.RESEND_API_KEY);
  let ok = 0;
  for (const recipient of pending) {
    const { html, text } = render(recipient);
    const result = await resend.emails.send({ from: env.RESEND_FROM, to: recipient.email, subject: SUBJECT, html, text });
    if (result.error) {
      console.error(`falhou: ${recipient.email} -> ${result.error.message}`);
    } else {
      sent.add(recipient.email);
      ok += 1;
      await writeFile(SENT, JSON.stringify([...sent], null, 1));
    }
    await delay(600); // respeita o limite do Resend
  }
  console.log(`enviados agora: ${ok} de ${pending.length}`);
}
await db.$disconnect();
