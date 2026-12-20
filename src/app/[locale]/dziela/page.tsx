import { redirect } from "next/navigation";
import { localizedPath } from "@/lib/locale-routing";
import { getRequestPreferences } from "@/lib/i18n.server";

export const dynamic = "force-dynamic";

export default async function DzielaPage() {
  const { language } = await getRequestPreferences();
  redirect(localizedPath("/katalogi", language.code));
}
