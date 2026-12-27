import React, { useState } from "react";
import {
  Activity,
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  Flame,
  Lock,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
  Zap,
} from "lucide-react";
import { api, AuthUser } from "../api";
import InteractiveCube3D from "./InteractiveCube3D";

interface LandingPageProps {
  onAuth: (user: AuthUser, notice?: string) => void;
}

const CODE_TABS: Record<
  string,
  { label: string; filename: string; lines: Array<{ num: number; tokens: Array<{ t: string; c: string }> }> }
> = {
  python: {
    label: "Python",
    filename: "send_event.py",
    lines: [
      { num: 1, tokens: [{ t: "import ", c: "#FF801F" }, { t: "httpx", c: "#FCFDFF" }] },
      { num: 2, tokens: [{ t: "", c: "" }] },
      { num: 3, tokens: [{ t: "resp", c: "#FCFDFF" }, { t: " = ", c: "#A1A4A5" }, { t: "httpx.post(", c: "#00A3FF" }] },
      { num: 4, tokens: [{ t: '    "https://api.hookpulse.dev/api/events"', c: "#11FF99" }, { t: ",", c: "#A1A4A5" }] },
      { num: 5, tokens: [{ t: "    headers", c: "#FCFDFF" }, { t: "={", c: "#A1A4A5" }, { t: '"X-API-Key"', c: "#FFC53D" }, { t: ": ", c: "#A1A4A5" }, { t: '"hp_live_..."', c: "#11FF99" }, { t: "},", c: "#A1A4A5" }] },
      { num: 6, tokens: [{ t: "    json", c: "#FCFDFF" }, { t: "={", c: "#A1A4A5" }] },
      { num: 7, tokens: [{ t: '        "event_type"', c: "#FFC53D" }, { t: ": ", c: "#A1A4A5" }, { t: '"payment.succeeded"', c: "#11FF99" }, { t: ",", c: "#A1A4A5" }] },
      { num: 8, tokens: [{ t: '        "priority"', c: "#FFC53D" }, { t: ": ", c: "#A1A4A5" }, { t: '"high"', c: "#00A3FF" }, { t: ",", c: "#A1A4A5" }] },
      { num: 9, tokens: [{ t: '        "idempotency_key"', c: "#FFC53D" }, { t: ": ", c: "#A1A4A5" }, { t: '"ord_8f91a2"', c: "#11FF99" }, { t: ",", c: "#A1A4A5" }] },
      { num: 10, tokens: [{ t: '        "payload"', c: "#FFC53D" }, { t: ": { ", c: "#A1A4A5" }, { t: '"amount"', c: "#FFC53D" }, { t: ": ", c: "#A1A4A5" }, { t: "4990", c: "#FF801F" }, { t: ", ", c: "#A1A4A5" }, { t: '"currency"', c: "#FFC53D" }, { t: ": ", c: "#A1A4A5" }, { t: '"INR"', c: "#11FF99" }, { t: " }", c: "#A1A4A5" }] },
      { num: 11, tokens: [{ t: "    },", c: "#A1A4A5" }] },
      { num: 12, tokens: [{ t: ")", c: "#A1A4A5" }] },
    ],
  },
  node: {
    label: "Node.js",
    filename: "dispatch.ts",
    lines: [
      { num: 1, tokens: [{ t: "const ", c: "#FF801F" }, { t: "res", c: "#FCFDFF" }, { t: " = ", c: "#A1A4A5" }, { t: "await ", c: "#FF801F" }, { t: "fetch(", c: "#00A3FF" }, { t: '"/api/events"', c: "#11FF99" }, { t: ", {", c: "#A1A4A5" }] },
      { num: 2, tokens: [{ t: "  method", c: "#FCFDFF" }, { t: ": ", c: "#A1A4A5" }, { t: '"POST"', c: "#11FF99" }, { t: ",", c: "#A1A4A5" }] },
      { num: 3, tokens: [{ t: "  headers", c: "#FCFDFF" }, { t: ": { ", c: "#A1A4A5" }, { t: '"X-API-Key"', c: "#FFC53D" }, { t: ": ", c: "#A1A4A5" }, { t: "process.env.HP_KEY", c: "#00A3FF" }, { t: " },", c: "#A1A4A5" }] },
      { num: 4, tokens: [{ t: "  body", c: "#FCFDFF" }, { t: ": ", c: "#A1A4A5" }, { t: "JSON.stringify({", c: "#00A3FF" }] },
      { num: 5, tokens: [{ t: "    event_type", c: "#FFC53D" }, { t: ": ", c: "#A1A4A5" }, { t: '"order.paid"', c: "#11FF99" }, { t: ",", c: "#A1A4A5" }] },
      { num: 6, tokens: [{ t: "    priority", c: "#FFC53D" }, { t: ": ", c: "#A1A4A5" }, { t: '"high"', c: "#00A3FF" }, { t: ",", c: "#A1A4A5" }] },
      { num: 7, tokens: [{ t: "    payload", c: "#FFC53D" }, { t: ": { ", c: "#A1A4A5" }, { t: "order_id", c: "#FFC53D" }, { t: ": ", c: "#A1A4A5" }, { t: '"ord_091"', c: "#11FF99" }, { t: ", ", c: "#A1A4A5" }, { t: "amount", c: "#FFC53D" }, { t: ": ", c: "#A1A4A5" }, { t: "2499", c: "#FF801F" }, { t: " }", c: "#A1A4A5" }] },
      { num: 8, tokens: [{ t: "  })", c: "#A1A4A5" }] },
      { num: 9, tokens: [{ t: "});", c: "#A1A4A5" }] },
    ],
  },
  verify: {
    label: "Verify HMAC",
    filename: "verify.py",
    lines: [
      { num: 1, tokens: [{ t: "import ", c: "#FF801F" }, { t: "hmac, hashlib, time", c: "#FCFDFF" }] },
      { num: 2, tokens: [{ t: "", c: "" }] },
      { num: 3, tokens: [{ t: "def ", c: "#FF801F" }, { t: "verify_signature", c: "#00A3FF" }, { t: "(raw_body, header, secret):", c: "#FCFDFF" }] },
      { num: 4, tokens: [{ t: "    parts", c: "#FCFDFF" }, { t: " = dict(p.split(", c: "#A1A4A5" }, { t: '"="', c: "#11FF99" }, { t: ", 1) ", c: "#A1A4A5" }, { t: "for ", c: "#FF801F" }, { t: "p ", c: "#FCFDFF" }, { t: "in ", c: "#FF801F" }, { t: "header.split(", c: "#A1A4A5" }, { t: '","', c: "#11FF99" }, { t: "))", c: "#A1A4A5" }] },
      { num: 5, tokens: [{ t: "    if ", c: "#FF801F" }, { t: "abs(time.time() - int(parts[", c: "#A1A4A5" }, { t: '"t"', c: "#FFC53D" }, { t: "])) > ", c: "#A1A4A5" }, { t: "300", c: "#FF801F" }, { t: ":", c: "#A1A4A5" }] },
      { num: 6, tokens: [{ t: "        return ", c: "#FF801F" }, { t: "False  ", c: "#FF2047" }, { t: "# replay shield", c: "#52595B" }] },
      { num: 7, tokens: [{ t: "    sig", c: "#FCFDFF" }, { t: " = hmac.new(secret.encode(), ", c: "#A1A4A5" }, { t: "f\"{parts['t']}.\"", c: "#11FF99" }, { t: ".encode() + raw_body, hashlib.sha256).hexdigest()", c: "#A1A4A5" }] },
      { num: 8, tokens: [{ t: "    return ", c: "#FF801F" }, { t: "hmac.compare_digest(sig, parts[", c: "#11FF99" }, { t: '"v1"', c: "#FFC53D" }, { t: "])", c: "#11FF99" }] },
    ],
  },
  curl: {
    label: "cURL",
    filename: "terminal",
    lines: [
      { num: 1, tokens: [{ t: "curl ", c: "#00A3FF" }, { t: "-X POST ", c: "#FF801F" }, { t: "http://localhost:8000/api/events \\", c: "#FCFDFF" }] },
      { num: 2, tokens: [{ t: "  -H ", c: "#A1A4A5" }, { t: '"Content-Type: application/json" \\', c: "#11FF99" }] },
      { num: 3, tokens: [{ t: "  -H ", c: "#A1A4A5" }, { t: '"X-API-Key: hp_live_••••••••" \\', c: "#FFC53D" }] },
      { num: 4, tokens: [{ t: "  -d ", c: "#A1A4A5" }, { t: '\'{"endpoint_id":"ep_01","event_type":"order.paid","priority":"high","payload":{"amount":499}}\'', c: "#11FF99" }] },
      { num: 5, tokens: [{ t: "", c: "" }] },
      { num: 6, tokens: [{ t: "# ← 202 Accepted  ", c: "#11FF99" }, { t: '{"status":"queued","idempotent":false}', c: "#A1A4A5" }] },
    ],
  },
};

export default function LandingPage({ onAuth }: LandingPageProps) {
  const [codeTab, setCodeTab] = useState<string>("python");
  const [copied, setCopied] = useState(false);
  const [previewMode, setPreviewMode] = useState<"healthy" | "slow" | "flaky" | "dead">("healthy");
  const [authModal, setAuthModal] = useState<"login" | "register" | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  };

  const launchDemo = async () => {
    setLoading(true);
    setAuthError("");
    const demoEmail = `studio_${Math.floor(Math.random() * 100000)}@hookpulse.dev`;
    try {
      const res = await api.register(demoEmail, "Anusuya Studio", "demo1234");
      onAuth(res, "Instant demo workspace ready with Chaos Simulator");
    } catch (err) {
      setAuthError((err as Error).message);
      setAuthModal("login");
    } finally {
      setLoading(false);
    }
  };

  const submitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAuthError("");
    try {
      const res =
        authModal === "register"
          ? await api.register(email, name, password)
          : await api.login(email, password);
      onAuth(res);
    } catch (err) {
      setAuthError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const copyCode = () => {
    const text = CODE_TABS[codeTab].lines.map((l) => l.tokens.map((tk) => tk.t).join("")).join("\n");
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const previewLogs =
    previewMode === "healthy"
      ? [
          { code: "200", color: "#11FF99", event: "payment.succeeded", ms: "38ms", state: "CLOSED" },
          { code: "200", color: "#11FF99", event: "order.paid", ms: "44ms", state: "CLOSED" },
          { code: "200", color: "#11FF99", event: "invoice.created", ms: "31ms", state: "CLOSED" },
        ]
      : previewMode === "slow"
      ? [
          { code: "200", color: "#FFC53D", event: "payment.succeeded", ms: "2,491ms", state: "CLOSED" },
          { code: "200", color: "#FFC53D", event: "order.paid", ms: "2,512ms", state: "CLOSED" },
          { code: "200", color: "#FFC53D", event: "subscription.renewed", ms: "2,468ms", state: "CLOSED" },
        ]
      : previewMode === "flaky"
      ? [
          { code: "500", color: "#FF801F", event: "payment.succeeded", ms: "Retry #1 in 2.4s", state: "CLOSED" },
          { code: "200", color: "#11FF99", event: "order.paid", ms: "49ms", state: "CLOSED" },
          { code: "500", color: "#FF801F", event: "order.fulfilled", ms: "Retry #2 in 4.7s", state: "HALF_OPEN" },
        ]
      : [
          { code: "500", color: "#FF2047", event: "payment.succeeded", ms: "Circuit Tripped", state: "OPEN" },
          { code: "DLQ", color: "#FF2047", event: "order.paid", ms: "Max retries hit", state: "OPEN" },
          { code: "HOLD", color: "#FF801F", event: "user.upgraded", ms: "Paused 20s", state: "OPEN" },
        ];

  return (
    <div className="min-h-screen resend-stage text-[#FCFDFF] relative">
      <div className="film-grain" />

      {/* Minimalist Resend-style top navbar */}
      <header className="sticky top-0 z-40 border-b border-[rgba(214,235,253,0.07)] bg-black/75 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-white via-[#c8d4df] to-[#52595b] flex items-center justify-center text-black font-mono text-[10px] font-bold">
              H
            </div>
            <span className="font-sans text-[15px] font-medium tracking-tight text-[#FCFDFF]">HookPulse</span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-[13px] text-[#A1A4A5]">
            <a href="#integrate" className="hover:text-[#FCFDFF] transition">Integrate</a>
            <a href="#chaos-preview" className="hover:text-[#FCFDFF] transition">Chaos Lab</a>
            <a href="#capabilities" className="hover:text-[#FCFDFF] transition">Capabilities</a>
          </nav>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setAuthModal("login")}
              className="text-[13px] text-[#A1A4A5] hover:text-[#FCFDFF] px-3 py-1.5 transition"
            >
              Log in
            </button>
            <button
              onClick={launchDemo}
              disabled={loading}
              className="btn-resend-primary rounded-full px-4 py-1.5 text-[13px] font-medium flex items-center gap-1.5"
            >
              Get Started
              <ChevronRight className="w-3.5 h-3.5 opacity-70" />
            </button>
          </div>
        </div>
      </header>

      {/* Asymmetrical Split Hero (Exact Resend Stage + 3D Obsidian Cube) */}
      <section className="max-w-6xl mx-auto px-6 pt-16 pb-20 lg:pt-24 lg:pb-28 grid grid-cols-1 lg:grid-cols-12 items-center gap-12">
        <div className="lg:col-span-6 space-y-7 relative z-10">
          <button
            onClick={launchDemo}
            className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[12px] text-[#C8CCD0] border border-[rgba(214,235,253,0.16)] bg-white/[0.03] hover:bg-white/[0.06] transition"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#11FF99]" />
            HookPulse v1.0 · Kafka, Redis &amp; Chaos Lab
            <ChevronRight className="w-3.5 h-3.5 text-[#52595B]" />
          </button>

          <h1 className="font-serif font-normal text-[64px] sm:text-[80px] lg:text-[92px] leading-[0.92] tracking-[-0.025em] headline-metallic">
            Webhooks for
            <br />
            developers
          </h1>

          <p className="text-[#A1A4A5] text-[17px] leading-[1.6] max-w-[440px] font-normal">
            The quiet way to deliver events to real services instead of losing them to downtime. Built with priority queues, circuit breakers, and replay.
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              onClick={launchDemo}
              disabled={loading}
              className="btn-resend-primary rounded-full px-6 py-2.5 text-[14px] font-medium flex items-center gap-2"
            >
              {loading ? "Starting workspace..." : "Get Started"}
              <ChevronRight className="w-4 h-4 opacity-70" />
            </button>
            <button
              onClick={() => setAuthModal("register")}
              className="btn-resend-secondary rounded-full px-5 py-2.5 text-[14px] font-normal flex items-center gap-2"
            >
              Create Account
              <ChevronRight className="w-4 h-4 text-[#63696E]" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 flex items-center justify-center relative">
          <div className="relative w-full max-w-[500px] aspect-square flex items-center justify-center">
            <div className="absolute inset-10 rounded-full bg-[#00A3FF]/[0.05] blur-3xl pointer-events-none" />
            <InteractiveCube3D mode={previewMode} className="w-full h-full" />
            <span className="absolute bottom-3 text-[11px] font-mono text-[#52595B] pointer-events-none">
              drag to spin · live webhook arcs (cobe)
            </span>
          </div>
        </div>
      </section>

      {/* Monochrome Infrastructure Bar */}
      <section className="border-y border-[rgba(214,235,253,0.08)] py-10">
        <div className="max-w-5xl mx-auto px-6 text-center space-y-6">
          <p className="text-[13px] text-[#63696E]">
            Engineered on the reliability stack trusted by modern backend teams.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4 font-sans text-[15px] tracking-tight font-medium text-[#70767B]">
            <span>FastAPI</span>
            <span>Apache Kafka</span>
            <span>Redis</span>
            <span>PostgreSQL</span>
            <span>Prometheus</span>
            <span>Grafana</span>
            <span>Docker</span>
          </div>
        </div>
      </section>

      {/* Resend-Style Interactive Code Workbench */}
      <section id="integrate" className="max-w-5xl mx-auto px-6 py-24 space-y-10">
        <div className="text-center space-y-4 max-w-2xl mx-auto">
          <div className="icon-squircle w-14 h-14 rounded-2xl mx-auto flex items-center justify-center">
            <Terminal className="w-6 h-6 text-[#FFC53D]" />
          </div>
          <h2 className="font-serif font-normal text-[44px] sm:text-[54px] leading-[1.05] tracking-[-0.03em] headline-metallic">
            Integrate this afternoon
          </h2>
          <p className="text-[#A1A4A5] text-[16px]">
            A clean REST API with idempotency keys, JSON Schema enforcement, and HMAC-SHA256 signing out of the box.
          </p>
        </div>

        <div
          onMouseMove={handleMouseMove}
          className="resend-card spotlight-card rounded-2xl overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[rgba(214,235,253,0.09)] flex flex-wrap items-center justify-between gap-3 bg-[#07080A]">
            <div className="flex items-center gap-1.5">
              {Object.entries(CODE_TABS).map(([key, cfg]) => (
                <button
                  key={key}
                  onClick={() => setCodeTab(key)}
                  className={`px-3 py-1 rounded-lg text-[12px] font-medium transition ${
                    codeTab === key
                      ? "bg-white/[0.08] text-[#FCFDFF] border border-[rgba(214,235,253,0.16)]"
                      : "text-[#70767B] hover:text-[#C8CCD0] border border-transparent"
                  }`}
                >
                  {cfg.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-mono text-[#52595B]">{CODE_TABS[codeTab].filename}</span>
              <button
                onClick={copyCode}
                className="p-1.5 rounded-md text-[#70767B] hover:text-[#FCFDFF] hover:bg-white/[0.06] transition"
                title="Copy snippet"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#11FF99]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="p-6 overflow-x-auto bg-[#040506]">
            <pre className="font-mono text-[13px] leading-[1.8]">
              {CODE_TABS[codeTab].lines.map((line) => (
                <div key={line.num} className="flex">
                  <span className="w-8 shrink-0 text-[#3B4045] select-none text-right pr-4">{line.num}</span>
                  <span>
                    {line.tokens.map((tk, i) => (
                      <span key={i} style={{ color: tk.c || "#FCFDFF" }}>
                        {tk.t}
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </pre>
          </div>
        </div>
      </section>

      {/* First-Class Chaos Experience & Real-Time Log Pair */}
      <section id="chaos-preview" className="max-w-6xl mx-auto px-6 py-16 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-serif font-normal text-[44px] sm:text-[52px] leading-[1.06] tracking-[-0.03em] headline-metallic">
              First-class
              <br />
              resilience experience
            </h2>
            <p className="text-[#A1A4A5] text-[16px] max-w-lg leading-relaxed">
              Test how your webhooks survive real outages without spinning up a second server. Flip the Chaos Simulator below and watch retries, circuit breakers, and dead-letter queues respond instantly.
            </p>
          </div>
          <div className="lg:col-span-5 flex justify-center">
            <img
              src="/glass-prism.jpg"
              alt="Smoked glass prism sculpture"
              className="w-64 h-64 object-contain studio-art-mask select-none pointer-events-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Interactive Chaos Mode Control Card */}
          <div onMouseMove={handleMouseMove} className="resend-card spotlight-card rounded-2xl p-7 space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Flame className="w-4 h-4 text-[#FF801F]" />
                <span className="text-[14px] font-medium text-[#FCFDFF]">Chaos Mode Preview</span>
              </div>
              <span className="text-[11px] font-mono text-[#63696E]">LIVE SIMULATION</span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: "healthy", label: "Healthy", sub: "200 OK · ~40ms", dot: "#11FF99" },
                  { id: "slow", label: "Slow", sub: "2.5s latency spike", dot: "#FFC53D" },
                  { id: "flaky", label: "Flaky", sub: "50% random 500s", dot: "#FF801F" },
                  { id: "dead", label: "Dead", sub: "100% outage · Trip CB", dot: "#FF2047" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setPreviewMode(m.id)}
                  className={`p-3.5 rounded-xl border text-left transition ${
                    previewMode === m.id
                      ? "bg-white/[0.06] border-[rgba(214,235,253,0.28)]"
                      : "bg-black/40 border-[rgba(214,235,253,0.08)] hover:border-[rgba(214,235,253,0.18)]"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: m.dot }} />
                    <span className="text-[13px] font-medium text-[#FCFDFF]">{m.label}</span>
                  </div>
                  <div className="text-[11px] font-mono text-[#70767B]">{m.sub}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Live Trace Output Card */}
          <div onMouseMove={handleMouseMove} className="resend-card spotlight-card rounded-2xl p-7 flex flex-col justify-between space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Activity className="w-4 h-4 text-[#00A3FF]" />
                <span className="text-[14px] font-medium text-[#FCFDFF]">Delivery Trace</span>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md border border-[rgba(214,235,253,0.14)] text-[#A1A4A5]">
                CB: {previewLogs[0].state}
              </span>
            </div>

            <div className="space-y-2.5">
              {previewLogs.map((log, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-black/60 border border-[rgba(214,235,253,0.08)] font-mono text-[12px]"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="px-1.5 py-0.5 rounded text-[11px] font-medium"
                      style={{ color: log.color, backgroundColor: `${log.color}1A` }}
                    >
                      {log.code}
                    </span>
                    <span className="text-[#E4E7EA]">{log.event}</span>
                  </div>
                  <span className="text-[#70767B]">{log.ms}</span>
                </div>
              ))}
            </div>

            <button
              onClick={launchDemo}
              className="text-[13px] text-[#00A3FF] hover:text-[#3B9EFF] inline-flex items-center gap-1 transition"
            >
              Try it with real events in the workspace <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Clean Editorial Capabilities Strip */}
      <section id="capabilities" className="max-w-6xl mx-auto px-6 py-24 border-t border-[rgba(214,235,253,0.07)]">
        <h2 className="font-serif font-normal text-[40px] sm:text-[48px] tracking-[-0.03em] headline-metallic mb-14">
          Reach endpoints,
          <br />
          not dead-letter queues
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-x-10 gap-y-12">
          {[
            {
              icon: Zap,
              color: "#00A3FF",
              title: "Priority event lanes",
              desc: "Critical payment webhooks travel on a dedicated high-priority lane so analytics bursts never stall them.",
            },
            {
              icon: ShieldCheck,
              color: "#11FF99",
              title: "Idempotency & Schema Gate",
              desc: "Deduplicates accidental double-sends automatically and rejects malformed JSON before it ever touches the queue.",
            },
            {
              icon: Lock,
              color: "#FFC53D",
              title: "HMAC-SHA256 Signatures",
              desc: "Every delivery is timestamp-signed to block replay attacks, with ready-to-copy Python and Node verifiers.",
            },
          ].map((feat) => (
            <div key={feat.title} className="space-y-3">
              <div className="icon-squircle w-10 h-10 rounded-xl flex items-center justify-center">
                <feat.icon className="w-4 h-4" style={{ color: feat.color }} />
              </div>
              <h3 className="text-[15px] font-medium text-[#FCFDFF]">{feat.title}</h3>
              <p className="text-[14px] leading-relaxed text-[#A1A4A5]">{feat.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Minimal Footer */}
      <footer className="border-t border-[rgba(214,235,253,0.07)] py-10">
        <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-[12px] text-[#52595B]">
          <span>HookPulse — Built by Anusuya M</span>
          <span className="font-mono">FastAPI · Kafka · Redis · PostgreSQL · React</span>
        </div>
      </footer>

      {/* Auth Modal */}
      {authModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center px-4">
          <div className="resend-card rounded-2xl w-full max-w-sm p-7 space-y-5 relative">
            <button
              onClick={() => setAuthModal(null)}
              className="absolute top-4 right-4 text-[#70767B] hover:text-[#FCFDFF]"
            >
              <X className="w-4 h-4" />
            </button>
            <div>
              <h3 className="font-serif text-3xl text-[#FCFDFF]">
                {authModal === "login" ? "Welcome back" : "Create workspace"}
              </h3>
              <p className="text-[13px] text-[#A1A4A5] mt-1">
                {authModal === "login" ? "Sign in to your HookPulse studio." : "Provision a free workspace with Chaos Simulator."}
              </p>
            </div>

            <button
              onClick={launchDemo}
              disabled={loading}
              className="w-full btn-resend-primary rounded-full py-2.5 text-[13px] font-medium flex items-center justify-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Instant Demo Workspace
            </button>

            <div className="flex items-center gap-3 text-[11px] font-mono text-[#52595B]">
              <div className="flex-1 h-px bg-white/10" />
              OR
              <div className="flex-1 h-px bg-white/10" />
            </div>

            <form onSubmit={submitAuth} className="space-y-3">
              {authModal === "register" && (
                <input
                  type="text"
                  placeholder="Workspace name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-[rgba(214,235,253,0.14)] text-[13px] focus:outline-none focus:border-[#00A3FF]"
                />
              )}
              <input
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-[rgba(214,235,253,0.14)] text-[13px] focus:outline-none focus:border-[#00A3FF]"
              />
              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl bg-black border border-[rgba(214,235,253,0.14)] text-[13px] focus:outline-none focus:border-[#00A3FF]"
              />
              {authError && <p className="text-[12px] font-mono text-[#FF2047]">{authError}</p>}
              <button
                type="submit"
                disabled={loading}
                className="w-full btn-resend-secondary rounded-full py-2.5 text-[13px] font-medium"
              >
                {authModal === "login" ? "Sign In" : "Create Account"}
              </button>
            </form>

            <p className="text-center text-[12px] text-[#70767B]">
              {authModal === "login" ? "No account yet?" : "Already registered?"}{" "}
              <button
                onClick={() => setAuthModal(authModal === "login" ? "register" : "login")}
                className="text-[#00A3FF] hover:underline"
              >
                {authModal === "login" ? "Sign up" : "Log in"}
              </button>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
