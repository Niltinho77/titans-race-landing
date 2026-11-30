import { redirect } from "next/navigation";

// A escolha de equipe agora fica no Portal do Atleta. Mantém o endereço antigo funcionando.
export default function MinhaEquipePage() {
  redirect("/portal/minhas-inscricoes");
}
