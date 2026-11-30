import { redirect } from "next/navigation";

// Endereço curto para divulgar (titansrace.com.br/portal). Sem login, cai na tela de acesso.
export default function PortalHome() {
  redirect("/portal/minhas-inscricoes");
}
