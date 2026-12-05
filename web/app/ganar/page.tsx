import { redirect } from "next/navigation";

// «Ganar dinero» now lives at the bottom of «Publicar».
export default function EarnPage() {
  redirect("/publicar#ganar");
}
