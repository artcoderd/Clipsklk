"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { LogoMark } from "@/components/brand/LogoMark";
import { LangToggle } from "@/lib/i18n";
import { Button, Card, ErrorText, Field, Logo } from "@/components/ui";
import { api, ApiError, errorMessage } from "@/lib/api";
import { waLink, WhatsAppIcon } from "@/lib/whatsapp";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [needCode, setNeedCode] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [publicSignup, setPublicSignup] = useState(false);
  const [whatsapp, setWhatsapp] = useState<string | null>(null);

  useEffect(() => {
    api<{ public_signup: boolean; whatsapp: string | null }>("/auth/config")
      .then((c) => {
        setPublicSignup(c.public_signup);
        setWhatsapp(c.whatsapp);
      })
      .catch(() => {});
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/auth/login", { method: "POST", json: { email, password, totp_code: needCode ? code : undefined } });
      router.replace("/");
    } catch (err) {
      if (err instanceof ApiError && err.code === "totp_required") setNeedCode(true);
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative grid min-h-dvh place-items-center px-4">
      <LangToggle className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))]" />
      <Card className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <span className="flex flex-col items-center gap-3"><LogoMark size={64} /><Logo size="text-4xl" /></span>
          <p className="mt-2 text-sm text-white/60">Tus mejores momentos, en vertical.</p>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Correo" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Field label="Contraseña" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          {needCode && (
            <Field
              label="Código de verificación (6 dígitos)"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          )}
          <ErrorText>{error}</ErrorText>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Entrando…" : "Entrar"}
          </Button>
        </form>
        <p className="mt-5 text-center text-sm text-white/50">
          {publicSignup ? (
            <Link href="/register" className="text-fuchsia-300">Crear cuenta</Link>
          ) : (
            "El acceso es solo por invitación."
          )}
        </p>
        {whatsapp && !publicSignup && (
          <a href={waLink(whatsapp, "Hola, quiero comprar acceso a Clipeo.")} target="_blank" rel="noopener"
            className="mt-3 flex items-center justify-center gap-2 rounded-2xl bg-emerald-500/15 px-4 py-3 text-sm font-medium text-emerald-200 hover:bg-emerald-500/25">
            <WhatsAppIcon /> ¿Aún no tienes acceso? Escríbenos
          </a>
        )}
      </Card>
    </main>
  );
}
