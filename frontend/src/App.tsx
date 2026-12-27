import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Code2,
  Command,
  Copy,
  Eye,
  Flame,
  KeyRound,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { api, AuthUser, Endpoint, EventSchema, SimulatorState, Stats, WebhookEvent } from "./api";
import DaggerMenu, { SectionId } from "./components/DaggerMenu";
import InteractiveCube3D from "./components/InteractiveCube3D";
import LandingPage from "./components/LandingPage";

const STATUS_META: Record<string, { color: string; bg: string; label: string }> = {
  delivered: { color: "#11FF99", bg: "rgba(17,255,153,0.1)", label: "Delivered" },
  retrying: { color: "#FFC53D", bg: "rgba(255,197,61,0.12)", label: "Retrying" },
  dlq: { color: "#FF2047", bg: "rgba(255,32,71,0.14)", label: "DLQ" },
  queued: { color: "#00A3FF", bg: "rgba(0,163,255,0.12)", label: "Queued" },
  delivering: { color: "#3B9EFF", bg: "rgba(59,158,255,0.14)", label: "Delivering" },
};

const CHAOS_COLOR: Record<SimulatorState["mode"], string> = {
  healthy: "#11FF99",
  slow: "#FFC53D",
  flaky: "#FF801F",
  dead: "#FF2047",
};

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(() => {
    const raw = localStorage.getItem("hp_user");
    return raw ? JSON.parse(raw) : null;
  });
  const [showLandingPreview, setShowLandingPreview] = useState(false);
  const [activeSection, setActiveSection] = useState<SectionId>("studio");
  const [stats, setStats] = useState<Stats>({ total: 0, delivered: 0, retrying: 0, dlq: 0, queued: 0, success_rate: 100 });
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [events, setEvents] = useState<WebhookEvent[]>([]);
  const [schemas, setSchemas] = useState<EventSchema[]>([]);
  const [sim, setSim] = useState<SimulatorState>({ mode: "healthy", delay_ms: 2500, failure_rate: 0.5 });
  const [selectedEvent, setSelectedEvent] = useState<WebhookEvent | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [cmdOpen, setCmdOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Endpoint creation
  const [epName, setEpName] = useState("");
  const [epUrl, setEpUrl] = useState("http://localhost:8000/api/simulator/receive");
  const [epRate, setEpRate] = useState(25);
  const [epTransform, setEpTransform] = useState("");
  const [snippets, setSnippets] = useState<{ python: string; node: string } | null>(null);

  // Schema creation
  const [scType, setScType] = useState("order.paid");
  const [scJson, setScJson] = useState(
    JSON.stringify(
      {
        type: "object",
        required: ["order_id", "amount"],
        properties: { order_id: { type: "string" }, amount: { type: "number" } },
      },
      null,
      2
    )
  );

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const scrollToSection = (id: SectionId) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const refreshAll = useCallback(async () => {
    if (!user?.access_token) return;
    try {
      const [s, eps, evs, scs, simCfg] = await Promise.all([
        api.getStats(user.access_token),
        api.getEndpoints(user.access_token),
        api.getEvents(user.access_token, statusFilter === "all" ? undefined : statusFilter),
        api.getSchemas(user.access_token),
        api.getSimulator(),
      ]);
      setStats(s);
      setEndpoints(eps);
      setEvents(evs);
      setSchemas(scs);
      setSim(simCfg);
    } catch {
      // ignore transient errors
    }
  }, [user?.access_token, statusFilter]);

  useEffect(() => {
    refreshAll();
    const id = setInterval(refreshAll, 3000);
    return () => clearInterval(id);
  }, [refreshAll]);

  useEffect(() => {
    if (!user?.access_token) return;
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${proto}://${window.location.host}/ws/events?token=${user.access_token}`);
    ws.onmessage = () => refreshAll();
    return () => ws.close();
  }, [user?.access_token, refreshAll]);

  // Track which section is currently in view while scrolling
  useEffect(() => {
    if (!user || showLandingPreview) return;
    const ids: SectionId[] = ["studio", "endpoints", "schemas", "chaos"];
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id as SectionId);
        }
      },
      { rootMargin: "-25% 0px -45% 0px", threshold: [0.1, 0.35, 0.6] }
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [user, showLandingPreview]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
        setSelectedEvent(null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const handleAuth = (u: AuthUser, notice?: string) => {
    setUser(u);
    setShowLandingPreview(false);
    localStorage.setItem("hp_user", JSON.stringify(u));
    if (notice) notify(notice);
  };

  const fireTestEvent = async (priority: "high" | "normal", count = 1) => {
    if (!user || endpoints.length === 0) return;
    const target = endpoints[0];
    try {
      for (let i = 0; i < count; i++) {
        await api.ingestEvent(user.access_token, {
          endpoint_id: target.id,
          event_type: priority === "high" ? "payment.succeeded" : "order.paid",
          priority,
          payload: {
            order_id: `ord_${Math.random().toString(36).slice(2, 8)}`,
            amount: Math.floor(Math.random() * 2500) + 199,
            currency: "INR",
          },
        });
      }
      notify(`Dispatched ${count} ${priority}-priority event${count > 1 ? "s" : ""}`);
      refreshAll();
    } catch (err) {
      notify((err as Error).message);
    }
  };

  const setChaosMode = async (mode: SimulatorState["mode"]) => {
    const updated = await api.setSimulator({ ...sim, mode });
    setSim(updated);
    notify(`Receiver switched to ${mode.toUpperCase()}`);
  };

  const primaryCircuit = useMemo(() => endpoints[0]?.circuit_state || "CLOSED", [endpoints]);
  const cubeMode = primaryCircuit === "OPEN" ? "dead" : sim.mode;

  if (!user || showLandingPreview) {
    return (
      <div className="relative">
        {user && (
          <button
            onClick={() => setShowLandingPreview(false)}
            className="fixed bottom-6 left-6 z-50 btn-resend-primary rounded-full px-4 py-2 text-[12px] font-medium shadow-2xl"
          >
            Back to Studio →
          </button>
        )}
        <LandingPage onAuth={handleAuth} />
      </div>
    );
  }

  return (
    <div className="min-h-screen resend-stage text-[#FCFDFF] pb-28 relative">
      <div className="film-grain" />

      {/* Hover Dagger Navigation Menu (fixed centered, pops out all 4 section anchors) */}
      <DaggerMenu activeSection={activeSection} onNavigate={scrollToSection} />

      {/* Minimal Top Brand & Utilities Bar */}
      <header className="sticky top-0 z-30 h-20 px-6 lg:px-10 max-w-6xl mx-auto flex items-center justify-between pointer-events-none">
        <button
          onClick={() => scrollToSection("studio")}
          className="flex items-center gap-2.5 pointer-events-auto"
        >
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-white via-[#c8d4df] to-[#52595b] flex items-center justify-center text-black font-mono text-[10px] font-bold">
            H
          </div>
          <span className="text-[14px] font-medium tracking-tight text-[#FCFDFF]">HookPulse</span>
        </button>

        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            onClick={() => setShowLandingPreview(true)}
            className="hidden sm:inline-flex items-center gap-1.5 text-[12px] text-[#A1A4A5] hover:text-[#FCFDFF] px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-[rgba(214,235,253,0.1)] transition"
            title="Preview landing showcase"
          >
            <Eye className="w-3.5 h-3.5" /> Showcase
          </button>
          <button
            onClick={() => setCmdOpen(true)}
            className="p-2 rounded-full bg-black/60 backdrop-blur-md border border-[rgba(214,235,253,0.1)] text-[#A1A4A5] hover:text-[#FCFDFF] transition"
            title="Command palette (Ctrl+K)"
          >
            <Command className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              localStorage.removeItem("hp_user");
              setUser(null);
            }}
            className="p-2 rounded-full bg-black/60 backdrop-blur-md border border-[rgba(214,235,253,0.1)] text-[#A1A4A5] hover:text-[#FF2047] transition"
            title="Sign out"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 lg:px-10">
        {/* SECTION 1: STUDIO — Live Interactive 3D Hero Stage + Delivery Timeline */}
        <section id="studio" className="scroll-mt-24 pt-6 pb-20 border-b border-[rgba(214,235,253,0.08)] space-y-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-10">
            <div className="lg:col-span-7 space-y-8">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2.5 text-[12px] font-mono text-[#A1A4A5]">
                  <span
                    className="w-2 h-2 rounded-full animate-pulse"
                    style={{ backgroundColor: CHAOS_COLOR[cubeMode] }}
                  />
                  <span>
                    {primaryCircuit === "OPEN"
                      ? "CIRCUIT OPEN — DELIVERY PAUSED"
                      : `RECEIVER ${sim.mode.toUpperCase()} · CIRCUIT ${primaryCircuit}`}
                  </span>
                </div>

                <h1 className="font-serif font-normal text-[60px] sm:text-[78px] leading-[0.94] tracking-[-0.025em] headline-metallic">
                  Quiet delivery
                  <br />
                  under any storm.
                </h1>

                <p className="text-[#A1A4A5] text-[16px] max-w-md leading-relaxed font-normal">
                  Drag the global delivery network to spin it. Switch chaos modes below to watch delivery arcs pulse, slow down, or halt when a circuit trips open.
                </p>
              </div>

              {/* Open Typographic Numerals */}
              <div className="flex flex-wrap items-baseline gap-x-10 gap-y-4 pt-1">
                {[
                  { label: "Total", val: stats.total, color: "#FCFDFF" },
                  { label: "Delivered", val: stats.delivered, color: "#11FF99" },
                  { label: "Retrying", val: stats.retrying, color: "#FFC53D" },
                  { label: "Dead-Letter", val: stats.dlq, color: stats.dlq > 0 ? "#FF2047" : "#63696E" },
                ].map((m) => (
                  <div key={m.label}>
                    <div className="font-serif text-[48px] leading-none tracking-tight" style={{ color: m.color }}>
                      {m.val}
                    </div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#52595B] mt-1.5">
                      {m.label}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  onClick={() => fireTestEvent("high", 1)}
                  className="btn-resend-primary rounded-full px-5 py-2.5 text-[13px] font-medium flex items-center gap-2"
                >
                  <Zap className="w-3.5 h-3.5" /> Send Priority Event
                </button>
                <button
                  onClick={() => fireTestEvent("normal", 10)}
                  className="btn-resend-secondary rounded-full px-4 py-2.5 text-[13px] flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5 text-[#A1A4A5]" /> Burst 10
                </button>
                {stats.dlq > 0 && (
                  <button
                    onClick={async () => {
                      const r = await api.replayEvents(user.access_token, {});
                      notify(`Replayed ${r.replayed_count} DLQ events`);
                      refreshAll();
                    }}
                    className="rounded-full px-4 py-2.5 text-[13px] border border-[#FF2047]/40 bg-[#FF2047]/10 text-[#FF2047] flex items-center gap-1.5 hover:bg-[#FF2047]/20 transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Replay DLQ ({stats.dlq})
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono text-[#52595B] uppercase tracking-wider mr-1">Chaos:</span>
                {(["healthy", "slow", "flaky", "dead"] as const).map((m) => {
                  const active = sim.mode === m;
                  return (
                    <button
                      key={m}
                      onClick={() => setChaosMode(m)}
                      className={`px-3 py-1 rounded-full text-[12px] font-mono capitalize flex items-center gap-1.5 border transition ${
                        active
                          ? "bg-white/[0.08] text-[#FCFDFF] border-[rgba(214,235,253,0.28)]"
                          : "text-[#63696E] border-transparent hover:text-[#C8CCD0]"
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: CHAOS_COLOR[m] }} />
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Real Interactive 3D WebGL Obsidian Cube (built in Three.js from scratch) */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center relative">
              <div
                className="absolute inset-8 rounded-full blur-3xl opacity-20 pointer-events-none transition-colors duration-700"
                style={{ backgroundColor: CHAOS_COLOR[cubeMode] }}
              />
              <InteractiveCube3D mode={cubeMode} className="w-full max-w-[420px] aspect-square relative z-10" />
              <span className="text-[11px] font-mono text-[#52595B] mt-1">
                drag to spin · live webhook arcs (cobe)
              </span>
            </div>
          </div>

          {/* Delivery Timeline right inside Studio */}
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="font-serif text-[38px] font-normal tracking-tight text-[#FCFDFF]">
                Delivery Timeline
              </h2>
              <div className="flex items-center gap-1.5">
                {["all", "delivered", "retrying", "dlq", "queued"].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1 rounded-full text-[12px] capitalize transition ${
                      statusFilter === st
                        ? "bg-white/[0.08] text-[#FCFDFF] border border-[rgba(214,235,253,0.16)]"
                        : "text-[#63696E] hover:text-[#FCFDFF] border border-transparent"
                    }`}
                  >
                    {st}
                  </button>
                ))}
                <button onClick={refreshAll} className="p-1.5 text-[#63696E] hover:text-[#FCFDFF]">
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {events.length === 0 ? (
              <div className="py-16 text-center border-y border-[rgba(214,235,253,0.08)] space-y-2">
                <p className="font-serif text-[32px] text-[#70767B]">Silence on the wire.</p>
                <p className="text-[13px] text-[#52595B]">
                  Send a priority event above—or switch Chaos to <span className="font-mono text-[#FF2047]">dead</span> first to watch the cube fracture.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[rgba(214,235,253,0.07)] border-y border-[rgba(214,235,253,0.08)]">
                {events.map((ev) => {
                  const meta = STATUS_META[ev.status] || { color: "#A1A4A5", bg: "rgba(255,255,255,0.06)", label: ev.status };
                  const lastLatency = ev.attempts.length > 0 ? ev.attempts[ev.attempts.length - 1].latency_ms : null;
                  return (
                    <div
                      key={ev.id}
                      onClick={() => setSelectedEvent(ev)}
                      className="py-4 px-2 -mx-2 rounded-xl hover:bg-white/[0.03] cursor-pointer flex flex-wrap items-center justify-between gap-4 transition group"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: meta.color, boxShadow: `0 0 12px ${meta.color}80` }}
                        />
                        <div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono text-[13px] text-[#FCFDFF]">{ev.event_type}</span>
                            {ev.priority === "high" && (
                              <span className="text-[10px] font-mono text-[#00A3FF]">PRIORITY</span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-[#52595B] mt-0.5">
                            {meta.label} · {ev.attempt_count} attempt{ev.attempt_count === 1 ? "" : "s"} · {ev.id.slice(0, 8)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-5">
                        {lastLatency !== null && (
                          <div className="hidden sm:flex items-center gap-2">
                            <div className="w-20 h-1 rounded-full bg-white/[0.06] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.min(100, Math.max(8, lastLatency / 25))}%`,
                                  backgroundColor: meta.color,
                                }}
                              />
                            </div>
                            <span className="font-mono text-[12px] text-[#A1A4A5] w-14 text-right">
                              {lastLatency}ms
                            </span>
                          </div>
                        )}
                        <ArrowUpRight className="w-4 h-4 text-[#52595B] group-hover:text-[#FCFDFF] transition" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* SECTION 2: ENDPOINTS & HMAC VERIFICATION */}
        <section id="endpoints" className="scroll-mt-24 py-24 border-b border-[rgba(214,235,253,0.08)] space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#00A3FF]">02 · Destinations</div>
              <h2 className="font-serif text-[48px] sm:text-[56px] font-normal leading-none headline-metallic">
                Endpoints &amp; Signing
              </h2>
            </div>
            <button
              onClick={async () => {
                const r = await api.rotateKey(user.access_token);
                navigator.clipboard.writeText(r.api_key);
                notify("API key rotated & copied");
              }}
              className="btn-resend-secondary rounded-full px-4 py-2 text-[12px] font-mono text-[#00A3FF] flex items-center gap-1.5"
            >
              <KeyRound className="w-3.5 h-3.5" /> Rotate API Key
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                let parsedTransform = null;
                if (epTransform.trim()) {
                  try {
                    parsedTransform = JSON.parse(epTransform);
                  } catch {
                    notify("Invalid JSON in transform template");
                    return;
                  }
                }
                await api.createEndpoint(user.access_token, {
                  name: epName,
                  url: epUrl,
                  rate_limit_per_sec: epRate,
                  transform_template: parsedTransform,
                });
                setEpName("");
                notify("Endpoint registered with HMAC secret");
                refreshAll();
              }}
              className="lg:col-span-5 space-y-3"
            >
              <input
                value={epName}
                onChange={(e) => setEpName(e.target.value)}
                placeholder="Endpoint name (e.g., Billing API)"
                required
                className="w-full px-4 py-2.5 rounded-xl bg-black border border-[rgba(214,235,253,0.14)] text-[13px] focus:outline-none focus:border-[#00A3FF]"
              />
              <input
                value={epUrl}
                onChange={(e) => setEpUrl(e.target.value)}
                placeholder="https://..."
                required
                className="w-full px-4 py-2.5 rounded-xl bg-black border border-[rgba(214,235,253,0.14)] text-[13px] font-sans focus:outline-none focus:border-[#00A3FF]"
              />
              <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-black border border-[rgba(214,235,253,0.14)]">
                <span className="text-[12px] text-[#70767B]">Egress rate cap (req/s)</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={epRate}
                  onChange={(e) => setEpRate(Number(e.target.value))}
                  className="w-20 text-right bg-transparent text-[13px] font-sans tabular-nums focus:outline-none"
                />
              </div>
              <textarea
                value={epTransform}
                onChange={(e) => setEpTransform(e.target.value)}
                rows={3}
                placeholder='Optional Transform JSON: {"text": "Order {{payload.order_id}}"}'
                className="w-full px-4 py-2.5 rounded-xl bg-black border border-[rgba(214,235,253,0.14)] text-[13px] font-sans focus:outline-none focus:border-[#00A3FF]"
              />
              <button
                type="submit"
                className="btn-resend-primary rounded-full px-5 py-2 text-[13px] font-medium inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Add Endpoint
              </button>
            </form>

            <div className="lg:col-span-7 space-y-4">
              <div className="divide-y divide-[rgba(214,235,253,0.08)] border-y border-[rgba(214,235,253,0.08)]">
                {endpoints.map((ep) => (
                  <div key={ep.id} className="py-5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-medium text-[#FCFDFF]">{ep.name}</span>
                      <div className="flex items-center gap-3.5">
                        <span
                          className="text-[12px] font-sans font-medium tracking-wide"
                          style={{ color: ep.circuit_state === "OPEN" ? "#FF2047" : "#11FF99" }}
                        >
                          CB: {ep.circuit_state}
                        </span>
                        <button
                          onClick={async () => {
                            const s = await api.getSnippets(user.access_token, ep.id);
                            setSnippets(s);
                          }}
                          className="text-[12px] text-[#00A3FF] hover:underline flex items-center gap-1"
                        >
                          <Code2 className="w-3.5 h-3.5" /> Verify
                        </button>
                        <button
                          onClick={async () => {
                            await api.deleteEndpoint(user.access_token, ep.id);
                            refreshAll();
                          }}
                          className="text-[#52595B] hover:text-[#FF2047]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <span className="text-[13px] font-sans text-[#A1A4A5] truncate">{ep.url}</span>
                    <span className="text-[12px] font-sans text-[#63696E] tabular-nums">
                      {ep.secret.slice(0, 14)}••• · cap {ep.rate_limit_per_sec} req/s
                    </span>
                  </div>
                ))}
              </div>

              {snippets && (
                <div className="resend-card rounded-2xl p-5 space-y-3 mt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium">HMAC-SHA256 Verification</span>
                    <button onClick={() => setSnippets(null)} className="text-[#63696E] hover:text-white">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <pre className="p-4 rounded-xl bg-black border border-[rgba(214,235,253,0.08)] text-[11px] font-mono text-[#A1A4A5] overflow-x-auto">
                    {snippets.python}
                  </pre>
                  <pre className="p-4 rounded-xl bg-black border border-[rgba(214,235,253,0.08)] text-[11px] font-mono text-[#A1A4A5] overflow-x-auto">
                    {snippets.node}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* SECTION 3: SCHEMA GATE */}
        <section id="schemas" className="scroll-mt-24 py-24 border-b border-[rgba(214,235,253,0.08)] space-y-10">
          <div className="space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#FFC53D]">03 · Validation</div>
            <h2 className="font-serif text-[48px] sm:text-[56px] font-normal leading-none headline-metallic">
              Schema Gate
            </h2>
            <p className="text-[14px] text-[#A1A4A5] max-w-lg pt-1">
              Reject malformed JSON payloads with HTTP 422 at the gate—before they ever enter Kafka or waste worker retries.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-6 space-y-3">
              <input
                value={scType}
                onChange={(e) => setScType(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-black border border-[rgba(214,235,253,0.14)] text-[13px] font-mono"
              />
              <textarea
                value={scJson}
                onChange={(e) => setScJson(e.target.value)}
                rows={9}
                className="w-full px-4 py-3 rounded-xl bg-black border border-[rgba(214,235,253,0.14)] text-[12px] font-mono text-[#E4E7EA]"
              />
              <button
                onClick={async () => {
                  try {
                    await api.upsertSchema(user.access_token, {
                      event_type: scType,
                      json_schema: JSON.parse(scJson),
                      description: "Schema validation rule",
                    });
                    notify(`Saved schema rule for ${scType}`);
                    refreshAll();
                  } catch (err) {
                    notify((err as Error).message);
                  }
                }}
                className="btn-resend-primary rounded-full px-5 py-2 text-[13px] font-medium"
              >
                Save Schema
              </button>
            </div>

            <div className="lg:col-span-6 space-y-4">
              <h3 className="text-[12px] font-mono uppercase tracking-wider text-[#63696E]">Active Rules</h3>
              {schemas.length === 0 ? (
                <p className="text-[13px] text-[#52595B]">No schemas registered yet.</p>
              ) : (
                <div className="space-y-3">
                  {schemas.map((s) => (
                    <div key={s.id} className="resend-card rounded-2xl p-5 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[12px] text-[#FFC53D]">{s.event_type}</span>
                        <button
                          onClick={async () => {
                            await api.deleteSchema(user.access_token, s.id);
                            refreshAll();
                          }}
                          className="text-[#52595B] hover:text-[#FF2047]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <pre className="text-[11px] font-mono text-[#A1A4A5] overflow-x-auto">
                        {JSON.stringify(s.json_schema, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* SECTION 4: CHAOS LAB */}
        <section id="chaos" className="scroll-mt-24 py-24 space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#FF801F]">04 · Resilience</div>
              <h2 className="font-serif text-[48px] sm:text-[56px] font-normal leading-none headline-metallic">
                Chaos Lab
              </h2>
              <p className="text-[14px] text-[#A1A4A5] max-w-lg pt-1">
                Break the built-in receiver on command and scroll back up—or glance at the glowing status beacons—to watch backoff and circuit breakers work live.
              </p>
            </div>
            <button
              onClick={() => fireTestEvent("normal", 10)}
              className="btn-resend-primary rounded-full px-5 py-2 text-[12px] font-medium"
            >
              Fire 10 Events
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(
              [
                { id: "healthy", label: "Healthy", desc: "200 OK · calm emerald core", icon: CheckCircle2, color: "#11FF99" },
                { id: "slow", label: "Slow", desc: "2.5s delay · amber glow", icon: Activity, color: "#FFC53D" },
                { id: "flaky", label: "Flaky", desc: "50% random 500s", icon: AlertTriangle, color: "#FF801F" },
                { id: "dead", label: "Dead", desc: "Outage · fractures cube", icon: Flame, color: "#FF2047" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                onClick={() => setChaosMode(m.id)}
                className={`p-5 rounded-2xl border text-left transition ${
                  sim.mode === m.id
                    ? "bg-white/[0.06] border-[rgba(214,235,253,0.3)]"
                    : "bg-black border-[rgba(214,235,253,0.09)] hover:border-[rgba(214,235,253,0.2)]"
                }`}
              >
                <m.icon className="w-5 h-5 mb-3" style={{ color: m.color }} />
                <div className="text-[15px] font-medium text-[#FCFDFF]">{m.label}</div>
                <div className="text-[12px] font-mono text-[#70767B] mt-0.5">{m.desc}</div>
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <h3 className="text-[12px] font-mono uppercase tracking-wider text-[#63696E]">
              Recent Receiver Hits
            </h3>
            <div className="border-y border-[rgba(214,235,253,0.08)] divide-y divide-[rgba(214,235,253,0.06)] max-h-80 overflow-y-auto">
              {(sim.recent_deliveries || []).length === 0 ? (
                <div className="py-12 text-center text-[13px] text-[#52595B]">No receiver requests recorded yet.</div>
              ) : (
                (sim.recent_deliveries || []).map((d, i) => (
                  <div key={i} className="py-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px]">
                    <span className="text-[#FCFDFF]">{d.event}</span>
                    <span style={{ color: d.outcome.startsWith("200") ? "#11FF99" : "#FF2047" }}>{d.outcome}</span>
                    <span className="text-[#63696E] truncate max-w-xs">{d.payload_preview}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Slide-over Event Inspector */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-lg bg-[#050608] border-l border-[rgba(214,235,253,0.12)] h-full p-7 overflow-y-auto space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-[12px] text-[#00A3FF]">{selectedEvent.event_type}</div>
                <h4 className="font-serif text-[38px] text-[#FCFDFF] leading-tight">Event Inspector</h4>
              </div>
              <button onClick={() => setSelectedEvent(null)} className="p-1.5 text-[#70767B] hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <span
                className="px-2.5 py-1 rounded-md text-[12px] font-mono"
                style={{
                  color: STATUS_META[selectedEvent.status]?.color || "#A1A4A5",
                  backgroundColor: STATUS_META[selectedEvent.status]?.bg || "rgba(255,255,255,0.06)",
                }}
              >
                {selectedEvent.status}
              </span>
              <button
                onClick={async () => {
                  await api.replayEvents(user.access_token, { event_ids: [selectedEvent.id] });
                  notify("Re-queued event for immediate replay");
                  setSelectedEvent(null);
                  refreshAll();
                }}
                className="btn-resend-primary rounded-full px-3.5 py-1 text-[12px] font-medium flex items-center gap-1"
              >
                <Play className="w-3 h-3" /> Replay Now
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12px] font-mono text-[#70767B]">
                <span>Payload</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(JSON.stringify(selectedEvent.payload, null, 2));
                    notify("Copied payload");
                  }}
                  className="hover:text-[#FCFDFF] inline-flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" /> Copy
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-black border border-[rgba(214,235,253,0.09)] text-[12px] font-mono text-[#E4E7EA] overflow-x-auto">
                {JSON.stringify(selectedEvent.payload, null, 2)}
              </pre>
            </div>

            {selectedEvent.transformed_payload && (
              <div className="space-y-1.5">
                <div className="text-[12px] font-mono text-[#70767B]">Transformed Payload</div>
                <pre className="p-4 rounded-xl bg-black border border-[#00A3FF]/25 text-[12px] font-mono text-[#00A3FF] overflow-x-auto">
                  {JSON.stringify(selectedEvent.transformed_payload, null, 2)}
                </pre>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[12px] font-mono text-[#70767B]">Delivery Timeline</div>
              <div className="space-y-2">
                {selectedEvent.attempts.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-xl bg-black border border-[rgba(214,235,253,0.09)] font-mono text-[12px] space-y-1"
                  >
                    <div className="flex justify-between">
                      <span className="text-[#A1A4A5]">Attempt #{a.attempt_number}</span>
                      <span style={{ color: a.status_code && a.status_code < 300 ? "#11FF99" : "#FF2047" }}>
                        {a.status_code ? `HTTP ${a.status_code}` : "Error"} · {a.latency_ms}ms
                      </span>
                    </div>
                    {a.error_message && <div className="text-[11px] text-[#FF801F]">{a.error_message}</div>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Command Palette */}
      {cmdOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center pt-28 px-4">
          <div className="resend-card rounded-2xl w-full max-w-md p-3 space-y-1">
            <div className="px-3 py-2 text-[11px] font-mono text-[#63696E] border-b border-[rgba(214,235,253,0.08)]">
              Commands · Esc to close
            </div>
            {[
              { label: "Jump to Studio & 3D Core", run: () => scrollToSection("studio") },
              { label: "Jump to Endpoints & Signing", run: () => scrollToSection("endpoints") },
              { label: "Jump to Schema Gate", run: () => scrollToSection("schemas") },
              { label: "Jump to Chaos Lab", run: () => scrollToSection("chaos") },
              { label: "Send High-Priority Event", run: () => fireTestEvent("high", 1) },
              { label: "Chaos: Switch receiver to DEAD", run: () => setChaosMode("dead") },
              { label: "Chaos: Switch receiver to HEALTHY", run: () => setChaosMode("healthy") },
              { label: "Preview Landing Showcase", run: () => setShowLandingPreview(true) },
            ].map((c) => (
              <button
                key={c.label}
                onClick={() => {
                  c.run();
                  setCmdOpen(false);
                }}
                className="w-full px-3 py-2.5 rounded-xl text-left text-[13px] text-[#E4E7EA] hover:bg-white/[0.06] flex items-center justify-between"
              >
                {c.label}
                <ArrowUpRight className="w-3.5 h-3.5 text-[#52595B]" />
              </button>
            ))}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 right-6 z-50 resend-card rounded-full px-4 py-2 text-[12px] font-mono text-[#FCFDFF]">
          {toast}
        </div>
      )}
    </div>
  );
}
