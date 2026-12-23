import { redirect } from "next/navigation";
import { localizedPath } from "@/lib/locale-routing";

export default async function DzielaPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect(localizedPath("/katalogi", locale));
}
