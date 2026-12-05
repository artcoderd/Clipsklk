/** The Clipeo mark: a glossy 3D tile with a "play + cut" glyph. */
export function LogoMark({ size = 36, intro = false }: { size?: number; intro?: boolean }) {
  const layers = 7;
  const depth = size / 36;
  return (
    <span className="logo3d" style={{ ["--s" as string]: `${size}px` }} aria-hidden="true">
      <span className={`logo3d-inner ${intro ? "logo3d-spin" : "logo3d-idle"}`}>
        {Array.from({ length: layers }, (_, i) => (
          <span key={i} className="logo3d-layer"
                style={{ transform: `translateZ(${-(i + 1) * depth}px)`, filter: `brightness(${0.85 - i * 0.07})` }} />
        ))}
        <span className="logo3d-face">
          <svg viewBox="0 0 40 40" width="62%" height="62%">
            {/* clip brackets */}
            <path d="M11 7h-2a5 5 0 0 0-5 5v16a5 5 0 0 0 5 5h2" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
            <path d="M29 7h2a5 5 0 0 1 5 5v16a5 5 0 0 1-5 5h-2" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
            {/* play */}
            <path d="M16 12.5v15a1.6 1.6 0 0 0 2.4 1.4l11.5-7.5a1.6 1.6 0 0 0 0-2.8L18.4 11.1A1.6 1.6 0 0 0 16 12.5z" fill="#fff" />
          </svg>
        </span>
      </span>
    </span>
  );
}

export function Brand({ size = 34 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="text-2xl font-black tracking-tight">
        <span className="bg-gradient-to-r from-fuchsia-400 via-pink-400 to-orange-300 bg-clip-text text-transparent">Clipeo</span>
      </span>
    </span>
  );
}
