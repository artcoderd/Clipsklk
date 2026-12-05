"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";

import { LogoMark } from "@/components/brand/LogoMark";
import { LangToggle } from "@/lib/i18n";
import { Button, Card, ErrorText, Field, Logo } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";

function RegisterForm() {
  const router = useRouter();
  const token = useSearchParams().get("token");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [inviteOk, setInviteOk] = useState<boolean | null>(token ? null : true);
  const [gift, setGift] = useState("");
  const [lockedEmail, setLockedEmail] = useState(false);

  useEffect(() => {
    if (!token) return;
    api<{ email: string | null; gift?: string }>(`/auth/invitations/${encodeURIComponent(token)}`)
      .then((inv) => {
        if (inv.email) setEmail(inv.email);
        setLockedEmail(!!inv.email);
        setGift(inv.gift ?? "");
        setInviteOk(true);
      })
      .catch(() => setInviteOk(false));
  }, [token]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/auth/register", { method: "POST", json: { email, name, password, invitation_token: token ?? undefined } });
      router.replace("/");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (inviteOk === false) {
    return <p className="text-center text-white/70">Esta invitación no es válida, ya se usó o caducó. Pide una nueva.</p>;
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {gift && (
        <p className="rounded-2xl bg-emerald-500/10 p-3 text-sm text-emerald-200">
          {`🎁 Tu invitación incluye de regalo ${gift}. Se activa al crear tu cuenta.`}
        </p>
      )}
      <Field label="Correo" type="email" required readOnly={lockedEmail} value={email} onChange={(e) => setEmail(e.target.value)} />
      <Field label="Nombre" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      <Field label="Contraseña (mínimo 10 caracteres)" type="password" autoComplete="new-password" minLength={10} required value={password} onChange={(e) => setPassword(e.target.value)} />
      <ErrorText>{error}</ErrorText>
      <Button type="submit" disabled={busy || inviteOk === null} className="w-full">
        {busy ? "Creando cuenta…" : "Crear cuenta"}
      </Button>
    </form>
  );
}

export default function RegisterPage() {
  return (
    <main className="relative grid min-h-dvh place-items-center px-4">
      <LangToggle className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))]" />
      <Card className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <span className="flex flex-col items-center gap-3"><LogoMark size={64} /><Logo size="text-4xl" /></span>
          <p className="mt-2 text-sm text-white/60">Te invitaron a Clipeo</p>
        </div>
        <Suspense>
          <RegisterForm />
        </Suspense>
      </Card>
    </main>
  );
}
