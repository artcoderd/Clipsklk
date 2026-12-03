import type { Metadata } from "next";
import Link from "next/link";

import { Icon3D, type IconKind } from "@/components/brand/Icon3D";
import { Brand } from "@/components/brand/LogoMark";
import { FloatingWhatsApp } from "@/components/landing/FloatingWhatsApp";
import { FlowShowcase } from "@/components/landing/FlowShowcase";
import { LazyVideo } from "@/components/landing/LazyVideo";
import { LiveHero } from "@/components/landing/LiveHero";
import { LangToggle } from "@/lib/i18n";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { waLink, WhatsAppIcon } from "@/lib/whatsapp";
import { DesktopOfferCard } from "@/components/desktop/DesktopOfferCard";
import type { DesktopOffer } from "@/lib/desktop";

// Rebuilt in the background at most once a minute (fast for visitors); plans and
// contact details come from the API, so changes in the panel show up within a minute.
export const revalidate = 60;

const TITLE = "Clipeo — convierte videos y directos en clips verticales con subtítulos";
const DESCRIPTION =
  "Pega el link de YouTube, Twitch, Kick, TikTok o Facebook (o sube tu video) y recibe clips verticales con subtítulos animados, " +
  "encuadre que sigue a quien habla y los mejores momentos elegidos con IA. Listos para TikTok, Reels y Shorts.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", title: TITLE, description: DESCRIPTION, siteName: SITE_NAME, locale: "es_ES",
               images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Clipeo — clips verticales con subtítulos" }] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/opengraph-image"] },
};

type Plan = { id: string; name: string; price_label: string; monthly_minutes: number; unlimited?: boolean; live: boolean; ai: boolean; voice_ai?: boolean; max_active_jobs: number };

type Info = { plans: Plan[]; whatsapp: string | null; card: boolean; hero_video: string; desktop?: DesktopOffer };

async function getInfo(): Promise<Info> {
  const base = process.env.API_URL ?? "http://localhost:8000";
  const info: Info = { plans: [], whatsapp: null, card: false, hero_video: "" };
  try {
    const r = await fetch(`${base}/billing/plans`, { next: { revalidate: 60 } });
    if (r.ok) Object.assign(info, await r.json());
  } catch {}
  try {
    const r = await fetch(`${base}/site/info`, { next: { revalidate: 60 } });
    if (r.ok) info.hero_video = (await r.json()).hero_video || "";
  } catch {}
  return info;
}

const FEATURE_ICONS: IconKind[] = ["magic", "live", "style", "frame", "music", "video", "publish", "projects"];
const FEATURES = [
  ["Editor automático", "Sube tus clips y recibe un video terminado: sin silencios, con música, subtítulos, título gancho y efectos."],
  ["Directos en vivo", "Varios a la vez, clips automáticos en risas, gritos y peleas, palabras clave y el chat en pantalla."],
  ["Subtítulos Flow", "El «revuelo de letras» de los creadores grandes: tamaños mezclados y palabras clave en color."],
  ["Plantillas y marcos editables", "Cambia los textos y colores de cada marco y guarda tus plantillas para siempre."],
  ["Música que juega con la voz", "25 canciones (dembow, bachata, trap, épica…) que bajan al hablar y suben en las pausas."],
  ["Vertical perfecto", "La cámara sigue a quien habla, filtros de color, modo espejo, pantalla dividida y gameplay."],
  ["Publica y programa", "TikTok, Reels, Facebook y Telegram: publica ahora o reparte tus clips en la semana."],
  ["Pega un link y listo", "YouTube, Twitch, Kick, TikTok y Facebook, o sube el archivo desde tu móvil o compu."],
];

const FAQ = [
  ["¿Qué es Clipeo?", "Una app web (se instala en el móvil como app) que convierte videos largos y directos en clips cortos verticales con subtítulos."],
  ["¿De qué plataformas acepta videos?", "YouTube, Twitch, Kick, TikTok y Facebook, además de archivos que subes tú (MP4, MOV, MKV, WEBM)."],
  ["¿Cómo se cobran los minutos?", "Cada plan incluye minutos al mes de video procesado. Si se acaban, puedes comprar minutos extra que no caducan."],
  ["¿Cómo compro mi acceso?", "Escríbenos por WhatsApp con el plan que quieres. Te decimos cómo pagar y en cuanto se confirme te enviamos tu invitación y activamos tu plan."],
  ["¿Necesito instalar algo?", "No. Funciona en el navegador del móvil o la compu; todo el trabajo pesado se hace en nuestros servidores con GPU."],
];

export default async function Landing() {
  const { plans, whatsapp, card, hero_video, desktop } = await getInfo();
  // Without a WhatsApp number configured, buttons fall back to the login page.
  const buy = (what: string) => (whatsapp ? waLink(whatsapp, `Hola, quiero comprar ${what} de Clipeo.`) : "/login");
  const ext = whatsapp ? { target: "_blank", rel: "noopener" } : {};
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: SITE_NAME,
      url: SITE_URL,
      applicationCategory: "MultimediaApplication",
      operatingSystem: "Web, Android, iOS",
      description: DESCRIPTION,
      inLanguage: "es",
      ...(plans.length && {
        offers: plans.map((p) => ({ "@type": "Offer", name: p.name, description: p.unlimited ? "Minutos ilimitados" : `${p.monthly_minutes} minutos al mes`,
          priceCurrency: "USD", price: (p.price_label.match(/[\d.]+/)?.[0] ?? "0") })),
      }),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ];

  return (
    <div className="mx-auto min-h-dvh max-w-5xl px-4 pb-12 pt-[max(1rem,env(safe-area-inset-top))]">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <header className="flex items-center justify-between py-2">
        <Brand />
        <nav className="flex items-center gap-2 text-sm">
          <LangToggle />
          <Link href="/soporte" className="hidden rounded-xl px-3 py-2 text-white/70 hover:text-white sm:block">Soporte</Link>
          <a href="#planes" className="hidden rounded-xl px-3 py-2 text-white/70 hover:text-white sm:block">Planes</a>
          {whatsapp && (
            <a href={buy("acceso")} {...ext} className="hidden items-center gap-1.5 rounded-xl bg-emerald-500/15 px-3 py-2 font-medium text-emerald-200 hover:bg-emerald-500/25 sm:flex">
              <WhatsAppIcon className="h-4 w-4" /> WhatsApp
            </a>
          )}
          <Link href="/login" className="rounded-xl bg-white/10 px-4 py-2 font-medium hover:bg-white/15">Entrar</Link>
        </nav>
      </header>

      <main>
        <section className="grid items-center gap-8 py-6 lg:grid-cols-[1fr_1.1fr] lg:gap-10 lg:py-16">
          <div className="text-center lg:text-left">
            <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-white/70">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> Clips de videos y directos en vivo
            </span>
            <h1 className="text-4xl font-black leading-[1.05] sm:text-6xl">
              Tus videos y directos, convertidos en <span className="bg-gradient-to-r from-fuchsia-400 via-pink-400 to-amber-300 bg-clip-text text-transparent">clips virales</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-white/70 lg:mx-0">
              Pega un link o sube un video. Clipeo encuentra los mejores momentos, los pone en vertical siguiendo a quien habla y les
              añade subtítulos animados. Listos para TikTok, Reels y Shorts.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3 lg:justify-start">
            {whatsapp ? (
              <a href={buy("acceso")} {...ext} className="flex items-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3.5 font-semibold text-emerald-950 shadow-lg shadow-emerald-500/20 hover:bg-emerald-400">
                <WhatsAppIcon /> Comprar acceso por WhatsApp
              </a>
            ) : (
              <Link href="/login" className="rounded-2xl bg-gradient-to-r from-fuchsia-500 to-violet-500 px-6 py-3.5 font-semibold shadow-lg shadow-fuchsia-500/20">
                Empezar
              </Link>
            )}
            <a href="#como-funciona" className="rounded-2xl border border-white/15 px-6 py-3.5 font-semibold text-white/80 hover:bg-white/5">
              Cómo funciona
            </a>
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3 text-xs text-white/50 lg:justify-start">
              Funciona con
              {(["youtube", "tiktok", "instagram", "facebook", "telegram"] as IconKind[]).map((k) => <Icon3D key={k} kind={k} size={30} />)}
              <span className="rounded-lg bg-[#53fc18] px-1.5 py-0.5 font-black text-black">KICK</span>
              <span className="rounded-lg bg-[#9146ff] px-1.5 py-0.5 font-black text-white">twitch</span>
            </div>
          </div>
          <div className="order-first lg:order-none"><LiveHero video={hero_video || undefined} /></div>
        </section>

        <section aria-labelledby="dentro-h" className="grid items-center gap-8 py-10 lg:grid-cols-[auto_1fr]">
          <LazyVideo src="/recorrido.mp4" poster="/recorrido-poster.jpg" label="Recorrido por Clipeo" />
          <div>
            <p className="mb-2 inline-block rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200">● Grabación real de la app</p>
            <h2 id="dentro-h" className="mb-3 text-3xl font-black sm:text-4xl">Míralo por dentro en 30 segundos</h2>
            <p className="max-w-xl text-white/70">
              Así se ve Clipeo en el móvil: subes un video, Clipeo encuentra los mejores momentos y en minutos tienes tus
              clips con subtítulos, listos para publicar. Dale play con sonido 🔊
            </p>
          </div>
        </section>

        <section aria-labelledby="auto-h" className="grid items-center gap-8 py-10 lg:grid-cols-[1fr_auto]">
          <div>
            <p className="mb-2 inline-block rounded-full bg-fuchsia-500/20 px-3 py-1 text-xs font-bold text-fuchsia-200">✨ Nuevo</p>
            <h2 id="auto-h" className="mb-3 text-3xl font-black sm:text-4xl">Editor automático 🪄</h2>
            <p className="mb-4 max-w-xl text-white/70">
              Sube tus clips y Clipeo los mira: escucha si hay risas, gritos o conversación, entiende de qué trata y lo edita
              solo, con el estilo, la música y el ritmo que mejor le quedan. Si no te convence, cámbialo en un toque.
            </p>
            <ul className="mb-6 grid max-w-xl gap-2 text-sm text-white/80 sm:grid-cols-2">
              {["Quita silencios y elige lo mejor", "Subtítulos Flow animados", "Música que sube en las pausas",
                "Efectos y tomas de apoyo", "Siempre en vertical 9:16", "Título gancho al inicio"].map((x) => (
                <li key={x} className="flex items-center gap-2"><span className="text-fuchsia-300">✓</span>{x}</li>
              ))}
            </ul>
            <h3 className="mb-3 text-sm font-semibold text-white/70">10 estilos de subtítulos Flow</h3>
            <FlowShowcase />
          </div>
          <LazyVideo src="/promo.mp4" poster="/promo-poster.jpg" loop label="Subtítulos Flow y editor automático" />
        </section>

        <section id="como-funciona" aria-labelledby="como-h" className="py-10">
          <h2 id="como-h" className="mb-6 text-center text-2xl font-bold sm:text-3xl">Todo lo que necesitas para clipear</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(([t, d], i) => (
              <article key={t} className="group glass rounded-3xl p-5">
                <Icon3D kind={FEATURE_ICONS[i]} size={44} className="mb-3" />
                <h3 className="mb-1.5 font-semibold">{t}</h3>
                <p className="text-sm text-white/60">{d}</p>
              </article>
            ))}
          </div>
        </section>

        <section aria-labelledby="pasos-h" className="py-10">
          <h2 id="pasos-h" className="mb-6 text-center text-2xl font-bold sm:text-3xl">En tres pasos</h2>
          <ol className="grid gap-3 sm:grid-cols-3">
            {["Pega el link de tu video o directo, o sube tus clips al Editor automático.", "Elige una plantilla (o deja que Clipeo elija todo por ti).",
              "Revisa, ajusta en un toque y descarga o publica en tus redes."].map((s, i) => (
              <li key={i} className="glass rounded-3xl p-5">
                <span className="mb-2 block text-3xl font-black text-fuchsia-300">{i + 1}</span>
                <span className="text-white/80">{s}</span>
              </li>
            ))}
          </ol>
        </section>

        {plans.length > 0 && (
          <section id="planes" aria-labelledby="planes-h" className="py-10">
            <h2 id="planes-h" className="mb-2 text-center text-2xl font-bold sm:text-3xl">Planes</h2>
            <p className="mb-6 text-center text-white/60">
              {whatsapp && !card ? "Escríbenos por WhatsApp con el plan que quieres y te damos acceso en cuanto se confirme el pago."
                : whatsapp ? "Paga con tarjeta o por WhatsApp. Cancela cuando quieras." : "Cancela cuando quieras."}
            </p>
            <div className={`grid gap-3 sm:grid-cols-2 ${plans.length > 3 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
              {plans.map((p) => (
                <article key={p.id} className="glass flex flex-col rounded-3xl p-6">
                  <h3 className="text-lg font-semibold">{p.name}</h3>
                  <p className="my-2 text-3xl font-black">{p.price_label}</p>
                  <ul className="flex-1 space-y-1.5 text-sm text-white/70">
                    <li>{p.unlimited ? <b className="text-fuchsia-200">♾️ Minutos ilimitados: saca todos los clips que quieras</b> : `${p.monthly_minutes.toLocaleString("es")} minutos de video al mes`}</li>
                    <li>{p.live ? "Clips de directos en vivo" : "Videos grabados"}</li>
                    <li>{p.ai ? "Selección de momentos con IA" : "Selección automática"}</li>
                    {p.voice_ai && <li>🎙️ Voz IA: voz limpia y narrador</li>}
                    <li>{p.max_active_jobs} {p.max_active_jobs === 1 ? "video" : "videos"} a la vez</li>
                  </ul>
                  {whatsapp ? (
                    <a href={buy(`el plan ${p.name}`)} {...ext} className="mt-5 flex items-center justify-center gap-2 rounded-2xl bg-emerald-500/15 py-3 font-medium text-emerald-200 hover:bg-emerald-500/25">
                      <WhatsAppIcon /> {p.id === "free" || /gratis/i.test(p.price_label) ? "Pedir acceso" : "Comprar por WhatsApp"}
                    </a>
                  ) : (
                    <Link href="/login" className="mt-5 rounded-2xl bg-white/10 py-3 text-center font-medium hover:bg-white/15">Elegir</Link>
                  )}
                </article>
              ))}
            </div>
            {desktop && (
              <DesktopOfferCard offer={desktop} className="mt-4" buy={
                <a href={whatsapp ? buy("Clipeo para PC y Mac") : "/descargar"} {...ext} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500/15 px-5 py-3 font-medium text-emerald-200 hover:bg-emerald-500/25">
                  {whatsapp && <WhatsAppIcon />} {whatsapp ? "Comprar por WhatsApp" : "Ver la app"}
                </a>} />
            )}
          </section>
        )}

        <section aria-labelledby="faq-h" className="mx-auto max-w-3xl py-10">
          <h2 id="faq-h" className="mb-6 text-center text-2xl font-bold sm:text-3xl">Preguntas frecuentes</h2>
          <div className="space-y-2">
            {FAQ.map(([q, a]) => (
              <details key={q} className="glass rounded-2xl p-4">
                <summary className="cursor-pointer font-medium">{q}</summary>
                <p className="mt-2 text-sm text-white/70">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      {whatsapp && <FloatingWhatsApp href={buy("acceso")} external />}

      <footer className="mt-8 flex flex-wrap justify-between gap-3 border-t border-white/10 pt-6 text-sm text-white/50">
        <p>© {new Date().getFullYear()} Clipeo. Todos los derechos reservados.</p>
        <nav className="flex gap-4">
          <Link href="/descargar" className="hover:text-white">💻 App para PC y Mac</Link>
          <Link href="/terminos" className="hover:text-white">Términos</Link>
          <Link href="/privacidad" className="hover:text-white">Privacidad</Link>
        </nav>
      </footer>
    </div>
  );
}
