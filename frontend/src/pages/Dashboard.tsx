import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  DollarSign, TrendingUp, AlertTriangle, Clock,
  Bot, Brain, Target, ShieldCheck,
  ArrowUpRight, ArrowDownRight, Activity, Zap,
} from "lucide-react";
import {
  fetchDashboard, fetchRevenueTrend, fetchPayerPerformance,
  fetchDenialAnalysis, fetchARaging,
} from "@/lib/api";
import clsx from "clsx";

/* ── formatters ───────────────────────────────────────── */
const fmtUSD = (v: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1,
  }).format(v);
const fmtNum = (v: number) =>
  new Intl.NumberFormat("en-US", { notation: "compact" }).format(v);

/* ── chart palette ────────────────────────────────────── */
const PIE_COLORS = ["#10b981", "#3b82f6", "#8b5cf6", "#f59e0b", "#ef4444"];

/* ── custom tooltip ───────────────────────────────────── */
const Tip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: "#111318", border: "1px solid #2a2d35", borderRadius: 10,
      padding: "10px 14px", boxShadow: "0 12px 40px rgba(0,0,0,0.7)",
    }}>
      <p style={{ color: "#64748b", fontSize: 11, marginBottom: 8 }}>{label}</p>
      {payload.map((p: any) => (
        <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, marginBottom: 3 }}>
          <div style={{ width: 7, height: 7, borderRadius: "50%", background: p.color, flexShrink: 0 }} />
          <span style={{ color: "#94a3b8" }}>{p.name}:</span>
          <span style={{ color: "#fff", fontWeight: 700 }}>
            {typeof p.value === "number" && p.value > 10000 ? fmtUSD(p.value) : p.value}
          </span>
        </div>
      ))}
    </div>
  );
};

/* ── stat card ────────────────────────────────────────── */
interface StatCardProps {
  label: string;
  display: string;
  sub?: string;
  icon: React.ElementType;
  color: string;
  trend: string;
  trendUp: boolean;
  delay?: number;
}
function StatCard({ label, display, sub, icon: Icon, color, trend, trendUp, delay = 0 }: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      className="relative rounded-2xl p-6 overflow-hidden cursor-default"
      style={{
        background: "linear-gradient(145deg, #141820 0%, #0f1117 100%)",
        border: "1px solid #1e2230",
        boxShadow: "0 4px 24px rgba(0,0,0,0.3)",
      }}
      whileHover={{ y: -3, boxShadow: `0 20px 48px rgba(0,0,0,0.5), 0 0 0 1px ${color}40` } as any}
    >
      {/* Corner radial glow */}
      <div className="absolute top-0 right-0 w-40 h-40 pointer-events-none"
        style={{ background: `radial-gradient(circle at 100% 0%, ${color}20 0%, transparent 65%)` }} />
      {/* Top accent line */}
      <div className="absolute top-0 inset-x-0 h-px"
        style={{ background: `linear-gradient(90deg, transparent 0%, ${color}90 40%, ${color}90 60%, transparent 100%)` }} />

      <div className="relative z-10">
        <div className="flex items-start justify-between mb-5">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ background: `${color}18`, border: `1px solid ${color}35` }}>
            <Icon size={17} style={{ color }} />
          </div>
          <div className={clsx(
            "flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full",
            trendUp ? "text-emerald-400 bg-emerald-400/10" : "text-rose-400 bg-rose-400/10"
          )}>
            {trendUp ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
            {trend}
          </div>
        </div>

        <div className="text-[30px] font-black text-white leading-none tracking-tight mb-1">{display}</div>
        <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-widest mb-3">{label}</div>

        {sub && (
          <div className="flex items-center gap-1.5">
            <div className="w-1 h-1 rounded-full" style={{ background: color }} />
            <span className="text-[11px]" style={{ color: `${color}dd` }}>{sub}</span>
          </div>
        )}
      </div>
    </motion.div>
  );
}

/* ── main ─────────────────────────────────────────────── */
export default function Dashboard() {
  const { data: kpis, isLoading } = useQuery({
    queryKey: ["dashboard"], queryFn: fetchDashboard, refetchInterval: 30_000,
  });
  const { data: trend } = useQuery({
    queryKey: ["revenueTrend", 30], queryFn: () => fetchRevenueTrend(30),
  });
  const { data: payers  } = useQuery({ queryKey: ["payerPerf"],      queryFn: fetchPayerPerformance });
  const { data: denials } = useQuery({ queryKey: ["denialAnalysis"], queryFn: fetchDenialAnalysis });
  const { data: aging   } = useQuery({ queryKey: ["arAging"],        queryFn: fetchARaging });

  if (isLoading) return <LoadingSkeleton />;

  const claims = kpis?.claims      ?? {};
  const fin    = kpis?.financial   ?? {};
  const rpa    = kpis?.rpa         ?? {};
  const ai     = kpis?.ai_insights ?? {};

  const claimsBreakdown = [
    { label: "Paid",    value: claims.paid    ?? 0, color: "#10b981", pct: claims.total ? (claims.paid    / claims.total) * 100 : 0 },
    { label: "Pending", value: claims.pending ?? 0, color: "#f59e0b", pct: claims.total ? (claims.pending / claims.total) * 100 : 0 },
    { label: "Denied",  value: claims.denied  ?? 0, color: "#ef4444", pct: claims.total ? (claims.denied  / claims.total) * 100 : 0 },
  ];

  const aiStrip = [
    { label: "Tasks Today",       value: fmtNum(rpa.tasks_completed_today ?? 0), sub: `${rpa.hours_saved ?? 0}h saved`,              color: "#6366f1", icon: Bot,         bg: "rgba(99,102,241,0.1)"  },
    { label: "Denials Prevented", value: fmtNum(ai.denials_prevented ?? 0),      sub: fmtUSD(ai.revenue_recovered ?? 0) + " saved", color: "#10b981", icon: ShieldCheck,  bg: "rgba(16,185,129,0.1)"  },
    { label: "Coding Accuracy",   value: `${(ai.coding_accuracy ?? 0).toFixed(1)}%`,   sub: `${ai.prior_auth_approval_rate ?? 0}% auth`, color: "#3b82f6", icon: Brain,       bg: "rgba(59,130,246,0.1)"  },
    { label: "Automation Rate",   value: `${(rpa.automation_rate ?? 0).toFixed(1)}%`,  sub: `${rpa.tasks_running ?? 0} live now`,        color: "#f59e0b", icon: Target,      bg: "rgba(245,158,11,0.1)"  },
  ];

  return (
    <div className="dot-grid min-h-full">

      {/* PAGE HEADER ─────────────────────────────────── */}
      <div className="px-8 py-7"
        style={{ borderBottom: "1px solid #1a1d25", background: "linear-gradient(180deg, #131720 0%, transparent 100%)" }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-[22px] font-black text-white tracking-tight leading-none mb-2">
              Revenue Control Center
            </h1>
            <p className="text-[13px] text-slate-500 flex items-center gap-2">
              <Activity size={12} className="text-brand-500" />
              Healthcare RCM Intelligence Platform
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5 px-4 py-2 rounded-xl text-xs font-mono"
              style={{ background: "#131720", border: "1px solid #1e2230" }}>
              <span className="text-slate-500">{fmtNum(claims.total ?? 0)} total claims</span>
              <div className="w-px h-3 bg-slate-700" />
              <span className="font-bold" style={{ color: "#34d399" }}>{claims.clean_claim_rate ?? "—"}% clean</span>
            </div>
            <span className="badge-live">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              LIVE
            </span>
          </div>
        </div>
      </div>

      <div className="px-8 py-7 space-y-7">

        {/* HERO STATS ────────────────────────────────── */}
        <div className="grid grid-cols-4 gap-5">
          <StatCard label="Total Revenue"   display={fmtUSD(fin.total_collected ?? 0)}
            icon={DollarSign}    color="#10b981" trend="+12.4%" trendUp delay={0}
            sub={`${fmtUSD(fin.total_billed ?? 0)} billed`} />
          <StatCard label="Collection Rate" display={`${(fin.collection_rate ?? 0).toFixed(1)}%`}
            icon={TrendingUp}    color="#3b82f6" trend="+2.1%"  trendUp delay={0.08}
            sub="vs last 30 days" />
          <StatCard label="Denial Rate"     display={`${(claims.denial_rate ?? 0).toFixed(1)}%`}
            icon={AlertTriangle} color="#ef4444" trend="-0.8%"  trendUp={false} delay={0.16}
            sub={`${fmtNum(claims.denied ?? 0)} denied`} />
          <StatCard label="Avg Days in A/R" display={`${Math.round(fin.avg_days_in_ar ?? 0)}d`}
            icon={Clock}         color="#f59e0b" trend="-3 days" trendUp delay={0.24}
            sub="industry avg: 35d" />
        </div>

        {/* REVENUE CHART + CLAIMS ─────────────────────── */}
        <div className="grid grid-cols-3 gap-5">

          {/* Revenue Trend — 2/3 width */}
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
            className="col-span-2 rounded-2xl overflow-hidden"
            style={{ background: "linear-gradient(145deg, #141820 0%, #0f1117 100%)", border: "1px solid #1e2230" }}
          >
            <div className="h-px" style={{ background: "linear-gradient(90deg, transparent, rgba(59,130,246,0.6), transparent)" }} />
            <div className="p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <div className="text-[15px] font-bold text-white">Revenue Trend</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Billed vs. Collected · last 30 days</div>
                </div>
                <div className="flex items-center gap-4">
                  {[{ color: "#3b82f6", label: "Billed" }, { color: "#10b981", label: "Collected" }].map((l) => (
                    <div key={l.label} className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <div className="w-3 h-0.5 rounded" style={{ background: l.color }} />{l.label}
                    </div>
                  ))}
                </div>
              </div>
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={trend ?? []} margin={{ top: 5, right: 5, bottom: 0, left: 5 }}>
                  <defs>
                    <linearGradient id="gBilled" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%"   stopColor="#3b82f6" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gPaid" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%"   stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#475569" }} tickLine={false} axisLine={false}
                    tickFormatter={(v) => v.slice(5)} />
                  <YAxis tick={{ fontSize: 10, fill: "#475569" }} tickLine={false} axisLine={false}
                    tickFormatter={(v) => fmtUSD(v)} width={68} />
                  <Tooltip content={<Tip />} />
                  <Area type="monotone" dataKey="total_billed"  name="Billed"    stroke="#3b82f6" strokeWidth={2} fill="url(#gBilled)" dot={false} activeDot={{ r: 4, fill: "#3b82f6" }} />
                  <Area type="monotone" dataKey="total_paid"    name="Collected" stroke="#10b981" strokeWidth={2} fill="url(#gPaid)"   dot={false} activeDot={{ r: 4, fill: "#10b981" }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          {/* Claims Breakdown — 1/3 width */}
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.36 }}
            className="rounded-2xl overflow-hidden"
            style={{ background: "linear-gradient(145deg, #141820 0%, #0f1117 100%)", border: "1px solid #1e2230" }}
          >
            <div className="h-px" style={{ background: "linear-gradient(90deg, transparent, rgba(16,185,129,0.5), transparent)" }} />
            <div className="p-6 flex flex-col h-full">
              <div className="text-[15px] font-bold text-white mb-0.5">Claims Status</div>
              <div className="text-[11px] text-slate-500 mb-6">{fmtNum(claims.total ?? 0)} total processed</div>

              <div className="space-y-5 flex-1">
                {claimsBreakdown.map((item) => (
                  <div key={item.label}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full" style={{ background: item.color }} />
                        <span className="text-[12px] text-slate-400 font-medium">{item.label}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-bold text-white">{fmtNum(item.value)}</span>
                        <span className="text-[10px] text-slate-600 font-mono w-8 text-right">{item.pct.toFixed(0)}%</span>
                      </div>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden" style={{ background: "#1e2230" }}>
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${item.pct}%` }}
                        transition={{ duration: 1, delay: 0.5, ease: "easeOut" }}
                        className="h-full rounded-full"
                        style={{ background: `linear-gradient(90deg, ${item.color}99, ${item.color})` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 pt-5" style={{ borderTop: "1px solid #1e2230" }}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] text-slate-500 uppercase tracking-widest font-semibold">Clean Claim Rate</span>
                  <span className="text-2xl font-black" style={{ color: "#34d399" }}>{claims.clean_claim_rate ?? "—"}%</span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "#1e2230" }}>
                  <div className="h-full rounded-full"
                    style={{ width: `${claims.clean_claim_rate ?? 0}%`, background: "linear-gradient(90deg, #059669, #34d399)" }} />
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* AI / RPA STRIP ─────────────────────────────── */}
        <div>
          <div className="flex items-center gap-2 mb-4">
            <Zap size={12} className="text-brand-500" />
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Automation Intelligence</span>
          </div>
          <div className="grid grid-cols-4 gap-4">
            {aiStrip.map((s, i) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-xl p-5 relative overflow-hidden"
                style={{ background: s.bg, border: `1px solid ${s.color}28` }}
                whileHover={{ scale: 1.025 } as any}
              >
                <div className="absolute top-0 right-0 w-20 h-20 pointer-events-none"
                  style={{ background: `radial-gradient(circle at 100% 0%, ${s.color}18 0%, transparent 70%)` }} />
                <div className="relative z-10 flex items-start justify-between mb-3">
                  <s.icon size={18} style={{ color: s.color }} />
                  <span className="text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded"
                    style={{ background: `${s.color}22`, color: s.color }}>AI</span>
                </div>
                <div className="text-2xl font-black text-white leading-none mb-1">{s.value}</div>
                <div className="text-[10px] uppercase tracking-widest font-semibold mb-1.5"
                  style={{ color: `${s.color}cc` }}>{s.label}</div>
                <div className="text-[11px] text-slate-500">{s.sub}</div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* BOTTOM ROW ─────────────────────────────────── */}
        <div className="grid grid-cols-3 gap-5 pb-6">

          {/* Denial by Reason */}
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}
            className="rounded-2xl overflow-hidden"
            style={{ background: "linear-gradient(145deg, #141820 0%, #0f1117 100%)", border: "1px solid #1e2230" }}
          >
            <div className="h-px" style={{ background: "linear-gradient(90deg, transparent, rgba(239,68,68,0.5), transparent)" }} />
            <div className="p-6">
              <div className="text-[15px] font-bold text-white mb-0.5">Denial Breakdown</div>
              <div className="text-[11px] text-slate-500 mb-3">By reason code</div>
              <ResponsiveContainer width="100%" height={150}>
                <PieChart>
                  <Pie data={(denials?.denial_reasons ?? []).slice(0, 5)} dataKey="count" nameKey="reason"
                    cx="50%" cy="50%" innerRadius={38} outerRadius={65} paddingAngle={4}>
                    {(denials?.denial_reasons ?? []).slice(0, 5).map((_: any, idx: number) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} stroke="transparent" />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#111318", border: "1px solid #2a2d35", borderRadius: 8 }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 mt-3">
                {(denials?.denial_reasons ?? []).slice(0, 4).map((d: any, i: number) => (
                  <div key={d.reason} className="flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: PIE_COLORS[i] }} />
                    <span className="text-[11px] text-slate-400 truncate flex-1 capitalize">{d.reason?.replace(/_/g, " ")}</span>
                    <span className="text-[11px] font-bold text-white font-mono">{d.percentage}%</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>

          {/* AR Aging */}
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.66 }}
            className="rounded-2xl overflow-hidden"
            style={{ background: "linear-gradient(145deg, #141820 0%, #0f1117 100%)", border: "1px solid #1e2230" }}
          >
            <div className="h-px" style={{ background: "linear-gradient(90deg, transparent, rgba(245,158,11,0.5), transparent)" }} />
            <div className="p-6">
              <div className="text-[15px] font-bold text-white mb-0.5">A/R Aging</div>
              <div className="text-[11px] text-slate-500 mb-3">Outstanding by bucket</div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={aging ?? []} margin={{ top: 5, right: 5, bottom: 24, left: 5 }} barCategoryGap="32%">
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 9, fill: "#475569" }} tickLine={false} axisLine={false}
                    angle={-30} textAnchor="end" />
                  <YAxis tick={{ fontSize: 9, fill: "#475569" }} tickLine={false} axisLine={false}
                    tickFormatter={(v) => fmtUSD(v)} width={62} />
                  <Tooltip content={<Tip />} />
                  <Bar dataKey="amount" name="Outstanding" radius={[5, 5, 0, 0]}>
                    {(aging ?? []).map((_: any, i: number) => (
                      <Cell key={i} fill={i === 0 ? "#10b981" : i === 1 ? "#f59e0b" : i === 2 ? "#f97316" : "#ef4444"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </motion.div>

          {/* Top Payers */}
          <motion.div
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.72 }}
            className="rounded-2xl overflow-hidden"
            style={{ background: "linear-gradient(145deg, #141820 0%, #0f1117 100%)", border: "1px solid #1e2230" }}
          >
            <div className="h-px" style={{ background: "linear-gradient(90deg, transparent, rgba(59,130,246,0.5), transparent)" }} />
            <div className="p-6">
              <div className="text-[15px] font-bold text-white mb-0.5">Top Payers</div>
              <div className="text-[11px] text-slate-500 mb-5">Collection performance</div>
              <div className="space-y-4">
                {(payers ?? []).slice(0, 5).map((p: any, i: number) => {
                  const accent = PIE_COLORS[i % PIE_COLORS.length];
                  return (
                    <div key={i} className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center text-[10px] font-black"
                        style={{ background: `${accent}18`, border: `1px solid ${accent}30`, color: accent }}>
                        {p.payer_name.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[12px] font-semibold text-white truncate">{p.payer_name.split(" ")[0]}</span>
                          <span className="text-[11px] font-mono font-bold text-white">{fmtUSD(p.total_billed)}</span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "#1e2230" }}>
                          <div className="h-full rounded-full"
                            style={{ width: `${p.collection_rate}%`, background: `linear-gradient(90deg, ${accent}88, ${accent})` }} />
                        </div>
                        <div className="flex justify-between mt-1">
                          <span className="text-[10px] text-slate-600 font-mono">{p.collection_rate}% collected</span>
                          <span className={clsx("text-[10px] font-semibold", p.denial_rate > 10 ? "text-rose-400" : "text-emerald-400")}>
                            {p.denial_rate}% denied
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

/* ── Loading skeleton ─────────────────────────────────── */
function LoadingSkeleton() {
  return (
    <div className="dot-grid p-8 animate-pulse">
      <div className="flex justify-between items-start mb-8">
        <div>
          <div className="h-7 w-60 rounded-xl mb-2" style={{ background: "#141820" }} />
          <div className="h-3 w-44 rounded" style={{ background: "#141820" }} />
        </div>
        <div className="h-9 w-44 rounded-xl" style={{ background: "#141820" }} />
      </div>
      <div className="grid grid-cols-4 gap-5 mb-7">
        {[0,1,2,3].map((i) => (
          <div key={i} className="h-36 rounded-2xl shimmer-line" style={{ background: "#141820", border: "1px solid #1e2230" }} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-5 mb-7">
        <div className="col-span-2 h-80 rounded-2xl shimmer-line" style={{ background: "#141820", border: "1px solid #1e2230" }} />
        <div className="h-80 rounded-2xl shimmer-line" style={{ background: "#141820", border: "1px solid #1e2230" }} />
      </div>
      <div className="grid grid-cols-4 gap-4">
        {[0,1,2,3].map((i) => (
          <div key={i} className="h-28 rounded-xl shimmer-line" style={{ background: "#141820", border: "1px solid #1e2230" }} />
        ))}
      </div>
    </div>
  );
}

