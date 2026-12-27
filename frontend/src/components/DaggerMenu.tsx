import { useRef, useState } from "react";
import { Activity, Flame, ShieldCheck, Webhook } from "lucide-react";

export type SectionId = "studio" | "endpoints" | "schemas" | "chaos";

interface DaggerMenuProps {
  activeSection: SectionId;
  onNavigate: (id: SectionId) => void;
}

const ITEMS: Array<{ id: SectionId; label: string; hint: string; color: string; icon: typeof Activity }> = [
  { id: "studio", label: "Studio", hint: "3D Core & Feed", color: "#11FF99", icon: Activity },
  { id: "endpoints", label: "Endpoints", hint: "Routes & HMAC", color: "#00A3FF", icon: Webhook },
  { id: "schemas", label: "Schema Gate", hint: "JSON Validation", color: "#FFC53D", icon: ShieldCheck },
  { id: "chaos", label: "Chaos Lab", hint: "Fault Simulator", color: "#FF801F", icon: Flame },
];

export default function DaggerMenu({ activeSection, onNavigate }: DaggerMenuProps) {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<number | null>(null);

  const handleEnter = () => {
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setOpen(true);
  };

  const handleLeave = () => {
    closeTimer.current = window.setTimeout(() => setOpen(false), 180);
  };

  return (
    <div
      className="fixed left-1/2 -translate-x-1/2 top-5 z-50 flex flex-col items-center"
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
    >
      {/* Sculpted Minimalist Silver Dagger Trigger */}
      <button
        type="button"
        aria-label="Navigation dagger menu"
        onClick={() => setOpen((v) => !v)}
        className={`group relative flex items-center gap-2.5 px-4 py-2 rounded-full border transition-all duration-300 backdrop-blur-xl ${
          open
            ? "bg-[#0B0C0E]/95 border-[rgba(214,235,253,0.32)] shadow-[0_0_32px_rgba(214,235,253,0.12)]"
            : "bg-black/75 border-[rgba(214,235,253,0.16)] hover:border-[rgba(214,235,253,0.32)]"
        }`}
      >
        <svg
          width="18"
          height="20"
          viewBox="0 0 24 28"
          fill="none"
          className={`transition-transform duration-500 ${open ? "rotate-180" : "group-hover:translate-y-0.5"}`}
        >
          {/* Pommel */}
          <circle cx="12" cy="3" r="2" fill="#E4E7EA" />
          {/* Hilt */}
          <rect x="11" y="4.5" width="2" height="5.5" rx="0.8" fill="#A1A4A5" />
          {/* Crossguard */}
          <path d="M5.5 10.2H18.5" stroke="#FCFDFF" strokeWidth="1.6" strokeLinecap="round" />
          {/* Sleek Tapered Blade */}
          <path
            d="M12 10.8L14.2 12.2L12 25.5L9.8 12.2L12 10.8Z"
            fill="url(#daggerBlade)"
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="0.4"
          />
          <line x1="12" y1="11.5" x2="12" y2="23.5" stroke="rgba(255,255,255,0.55)" strokeWidth="0.5" />
          <defs>
            <linearGradient id="daggerBlade" x1="12" y1="10.8" x2="12" y2="25.5" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="55%" stopColor="#C8D0D8" />
              <stop offset="100%" stopColor="#464A4D" />
            </linearGradient>
          </defs>
        </svg>
        <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#C8CCD0]">
          {ITEMS.find((i) => i.id === activeSection)?.label || "Navigate"}
        </span>
      </button>

      {/* Hover Pop-Out Panel with 4 Anchored Section Links */}
      <div
        className={`pt-2.5 transition-all duration-300 origin-top ${
          open
            ? "opacity-100 scale-100 translate-y-0 pointer-events-auto"
            : "opacity-0 scale-95 -translate-y-2 pointer-events-none"
        }`}
      >
        <div className="w-[268px] rounded-2xl border border-[rgba(214,235,253,0.16)] bg-[#07080A]/95 backdrop-blur-2xl p-2 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.95)] space-y-1">
          {ITEMS.map((item, idx) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onNavigate(item.id);
                  setOpen(false);
                }}
                style={{ transitionDelay: open ? `${idx * 35}ms` : "0ms" }}
                className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between text-left transition-all duration-200 ${
                  active
                    ? "bg-white/[0.08] border border-[rgba(214,235,253,0.18)]"
                    : "border border-transparent hover:bg-white/[0.045]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center border border-white/10"
                    style={{ backgroundColor: `${item.color}14` }}
                  >
                    <item.icon className="w-3.5 h-3.5" style={{ color: item.color }} />
                  </div>
                  <div>
                    <div className="text-[13px] font-medium text-[#FCFDFF] leading-tight">{item.label}</div>
                    <div className="text-[11px] font-mono text-[#63696E]">{item.hint}</div>
                  </div>
                </div>
                <span
                  className={`w-1.5 h-1.5 rounded-full transition-opacity ${active ? "opacity-100" : "opacity-25"}`}
                  style={{ backgroundColor: item.color }}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
