import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentPortalUser } from "@/lib/portalAuth";
import { approveTeam, createTeam, mergeTeams, setTeamLogo, updateTeam } from "@/lib/teamAdmin";

// Painel /admin/equipes. Toda ação atualiza o /ranking na hora.
export async function POST(req: Request) {
  const user = await getCurrentPortalUser();
  if (user?.role !== "ADMIN") return NextResponse.json({ error: "Não autorizado." }, { status: 403 });

  const body = await req.json().catch(() => null);
  const action = body?.action;
  const id = typeof body?.id === "string" ? body.id : "";

  try {
    const result =
      action === "create" ? await createTeam(body) :
      !id ? { error: "Equipe inválida." } :
      action === "update" ? await updateTeam(id, body) :
      action === "approve" ? await approveTeam(id) :
      action === "logo" ? await setTeamLogo(id, body.logo ?? null) :
      action === "merge" && typeof body.targetId === "string" ? await mergeTeams(id, body.targetId) :
      { error: "Ação inválida." };

    if ("error" in result) return NextResponse.json(result, { status: 400 });
    revalidatePath("/ranking");
    return NextResponse.json(result);
  } catch (error) {
    console.error("Erro no painel de equipes:", error);
    return NextResponse.json({ error: "Não foi possível salvar. Tente de novo." }, { status: 500 });
  }
}
