import { useState } from "react";

type CardImageProps = {
  imageUrl?: string | null;
  name: string;
  set?: string;
  type?: string;
  className?: string;
};

type CardKind = {
  emoji: string;
  label: string;
  bg: string;
  accent: string;
  textColor: string;
};

function detectKind(set = "", type = ""): CardKind {
  const s = set.toLowerCase();
  const t = type.toLowerCase();
  const isSports =
    s.includes("topps") || s.includes("panini") || s.includes("bowman") ||
    s.includes("upper deck") || s.includes("prizm") || s.includes("donruss") ||
    s.includes("fleer") || s.includes("score") || s.includes("mosaic") ||
    s.includes("leaf") || s.includes("pinnacle") || s.includes("pacific");

  if (isSports) {
    if (t.includes("baseball")) return { emoji: "⚾", label: "Baseball", bg: "linear-gradient(135deg, #0a1628 0%, #1e3a5f 50%, #c8102e 100%)", accent: "#d4a017", textColor: "#fff" };
    if (t.includes("basketball")) return { emoji: "🏀", label: "Basketball", bg: "linear-gradient(135deg, #0d1b36 0%, #1d428a 50%, #c9430a 100%)", accent: "#fdb927", textColor: "#fff" };
    if (t.includes("football")) return { emoji: "🏈", label: "Football", bg: "linear-gradient(135deg, #011627 0%, #013369 50%, #7a3600 100%)", accent: "#d4af37", textColor: "#fff" };
    if (t.includes("hockey")) return { emoji: "🏒", label: "Hockey", bg: "linear-gradient(135deg, #050a14 0%, #000080 50%, #1a1a2e 100%)", accent: "#a2aaad", textColor: "#fff" };
    if (t.includes("soccer")) return { emoji: "⚽", label: "Soccer", bg: "linear-gradient(135deg, #051a05 0%, #1e5c1e 50%, #0a3a0a 100%)", accent: "#22c55e", textColor: "#fff" };
    if (t.includes("golf")) return { emoji: "⛳", label: "Golf", bg: "linear-gradient(135deg, #0a1a05 0%, #2d5016 50%, #1a3a0a 100%)", accent: "#f5e642", textColor: "#fff" };
    if (t.includes("tennis")) return { emoji: "🎾", label: "Tennis", bg: "linear-gradient(135deg, #051a05 0%, #1a5c1a 50%, #0a2a0a 100%)", accent: "#e8d44d", textColor: "#fff" };
    return { emoji: "🏆", label: "Sports Card", bg: "linear-gradient(135deg, #0a0a1e 0%, #1a1a3e 50%, #2a0a0a 100%)", accent: "#e94560", textColor: "#fff" };
  }

  const isMTG = t.includes("creature") || t.includes("instant") || t.includes("sorcery") ||
    t.includes("planeswalker") || t.includes("enchantment") || t.includes("artifact") || t.includes("land");
  if (isMTG) return { emoji: "✨", label: "MTG", bg: "linear-gradient(135deg, #0a0514 0%, #1a0a2e 50%, #2a1464 100%)", accent: "#9b59b6", textColor: "#fff" };

  const isYGO = t.includes("monster") || t.includes("trap") || t.includes("spell card") ||
    t.includes("fusion") || t.includes("synchro") || t.includes("xyz") || t.includes("link");
  if (isYGO) return { emoji: "🌟", label: "Yu-Gi-Oh!", bg: "linear-gradient(135deg, #0a0a05 0%, #1e1e0a 50%, #3a3414 100%)", accent: "#f39c12", textColor: "#fff" };

  return { emoji: "⚡", label: "Pokémon", bg: "linear-gradient(135deg, #0a0a1e 0%, #1a0a2e 50%, #3a0000 100%)", accent: "#e74c3c", textColor: "#fff" };
}

function parseName(fullName: string) {
  const match = fullName.match(/^(.+?)\s*\((.+)\)$/);
  if (match) return { playerName: match[1].trim(), variant: match[2].trim() };
  return { playerName: fullName, variant: null };
}

function parseSetYear(set: string) {
  const yearMatch = set.match(/^(\d{4})\s+(.+)$/);
  if (yearMatch) return { year: yearMatch[1], setName: yearMatch[2] };
  return { year: null, setName: set };
}

export function CardImage({ imageUrl, name, set = "", type = "", className = "" }: CardImageProps) {
  const [errored, setErrored] = useState(false);

  if (imageUrl && !errored) {
    return (
      <img
        src={imageUrl}
        alt={name}
        className={`w-full h-full object-cover ${className}`}
        onError={() => setErrored(true)}
      />
    );
  }

  const kind = detectKind(set, type);
  const { playerName, variant } = parseName(name);
  const { year, setName } = parseSetYear(set);

  return (
    <div
      className={`w-full h-full flex flex-col relative overflow-hidden select-none ${className}`}
      style={{ background: kind.bg }}
    >
      <div
        className="absolute inset-0 opacity-20"
        style={{
          background: "repeating-linear-gradient(45deg, transparent, transparent 2px, rgba(255,255,255,0.03) 2px, rgba(255,255,255,0.03) 4px)",
        }}
      />
      <div
        className="absolute top-0 left-0 right-0 h-1"
        style={{ background: kind.accent }}
      />

      <div className="flex-1 flex flex-col items-center justify-center p-2 text-center relative z-10">
        <span className="text-2xl mb-1 leading-none">{kind.emoji}</span>
        <p
          className="font-bold leading-tight text-white break-words w-full"
          style={{ fontSize: "clamp(9px, 2.5cqw, 13px)", fontFamily: "monospace", textShadow: `0 0 8px ${kind.accent}60` }}
        >
          {playerName}
        </p>
        {variant && (
          <span
            className="mt-1 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase tracking-wider"
            style={{ background: `${kind.accent}30`, color: kind.accent, border: `1px solid ${kind.accent}50` }}
          >
            {variant}
          </span>
        )}
      </div>

      <div
        className="px-2 py-1.5 relative z-10"
        style={{ background: "rgba(0,0,0,0.4)", borderTop: `1px solid ${kind.accent}30` }}
      >
        <p className="text-[8px] font-mono text-white/60 truncate leading-tight">
          {year ? <span style={{ color: kind.accent }}>{year} </span> : null}
          {setName}
        </p>
        <p className="text-[7px] font-mono uppercase tracking-wider" style={{ color: `${kind.accent}80` }}>
          {kind.label}
        </p>
      </div>
    </div>
  );
}
