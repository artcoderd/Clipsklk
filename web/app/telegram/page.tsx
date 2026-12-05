import { redirect } from "next/navigation";

// The Telegram bot now lives inside «Publicar».
export default function TelegramPage() {
  redirect("/publicar#telegram");
}
