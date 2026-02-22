import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
} from "recharts";
import {
  Brain, Shield, Code2, FileX, CheckCircle, AlertTriangle,
  Activity, TrendingUp, Clock, Cpu,
} from "lucide-react";
import { fetchAgentInsights, fetchDashboard } from "@/lib/api";
import clsx from "clsx";

const fmtCurrency = (v: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 }).format(v ?? 0);

const RISK_COLORS: Record<string, string> = {
  submitted:  "bg-blue-500/10   text-blue-400   border-blue-500/20",
  paid:       "bg-green-500/10  text-green-400  border-green-500/20",
  denied:     "bg-red-500/10    text-red-400    border-red-500/20",
  in_process: "bg-blue-500/10   text-blue-400   border-blue-500/20",
  appealed:   "bg-purple-500/10 text-purple-400 border-purple-500/20",
  pending:    "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  draft:      "bg-slate-500/10  text-slate-400  border-slate-500/20",
};

const TOOLTIP_STYLE = {
  contentStyle: { background: "rgba(15,23,42,0.97)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, fontSize: 11 },
  labelStyle: { color: "#94a3b8" },
};

function RiskBar({ value }: { value: number }) {
  const color = value > 0.75 ? "bg-red-500" : value > 0.5 ? "bg-orange-400" : value > 0.25 ? "bg-yellow-400" : "bg-green-500";
  return (
    <div className="flex items-center gap-2 w-full">
      <div className="flex-1 h-1.5 bg-surface-600 rounded-full overflow-hidden">
        <div className={clsx("h-full rounded-full", color)} style={{ width: `${value * 100}%` }} />
      </div>
      <span className={clsx("text-[11px] font-bold w-8 text-right",
        value > 0.75 ? "text-red-400" : value > 0.5 ? "text-orange-400" : value > 0.25 ? "text-yellow-400" : "text-green-400"
      )}>{(value * 100).toFixed(0)}%</span>
    </div>
  );
}

export default function AIAgents() {
  const { data: insights, isLoading } = useQuery({
    queryKey: ["agentInsights"],
    queryFn: fetchAgentInsights,
    refetchInterval: 60_000,
  });
  const { data: kpis } = useQuery({ queryKey: ["dashboard"], queryFn: fetchDashboard });

  const ai = kpis?.ai_insights ?? {};
  const dist = insights?.risk_distribution ?? [];
  const highRisk = insights?.high_risk_claims ?? [];
  const riskFactors = insights?.top_risk_factors ?? [];
  const coding = insights?.coding ?? {};
  const priorAuth = insights?.prior_auth ?? {};
  const elig = insights?.eligibility ?? {};

  const statCards = [
    {
      label: "Claims AI-Scored",
      value: insights?.total_scored ?? 0,
      sub: "denial risk scored",
      icon: Brain,
      color: "text-brand-400",
      bg: "from-brand-500/20 to-brand-600/10",
    },
    {
      label: "Denials Prevented",
      value: ai.denials_prevented ?? 0,
      sub: "high-risk, still active",
      icon: Shield,
      color: "text-green-400",
      bg: "from-green-500/20 to-green-600/10",
    },
    {
      label: "Coding Confidence",
      value: `${coding.avg_confidence ?? 0}%`,
      sub: `${(coding.claims_coded ?? 0).toLocaleString()} claims coded`,
      icon: Code2,
      color: "text-purple-400",
      bg: "from-brand-500/20 to-brand-600/10",
    },
    {
      label: "Eligibility Verified",
      value: `${elig.rate ?? 0}%`,
      sub: `${(elig.verified ?? 0).toLocaleString()} of ${(elig.total ?? 0).toLocaleString()}`,
      icon: CheckCircle,
      color: "text-cyan-400",
      bg: "from-cyan-500/20 to-cyan-600/10",
    },
    {
      label: "Prior Auth Pass Rate",
      value: `${priorAuth.pass_rate ?? 0}%`,
      sub: `${priorAuth.required ?? 0} required auth`,
      icon: FileX,
      color: "text-yellow-400",
      bg: "from-yellow-500/20 to-yellow-600/10",
    },
    {
      label: "Coding Accuracy",
      value: `${ai.coding_accuracy ?? 0}%`,
      sub: "avg agent confidence",
      icon: TrendingUp,
      color: "text-emerald-400",
      bg: "from-emerald-500/20 to-emerald-600/10",
    },
  ];

  return (
    <div className="dot-grid min-h-full">
      <div className="px-8 py-7" style={{ borderBottom: "1px solid #1a1d25", background: "linear-gradient(180deg,#131720 0%,transparent 100%)" }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-[22px] font-black text-white tracking-tight leading-none mb-1">AI Intelligence</h1>
            <p className="text-[13px] text-slate-500">Live results from denial, coding, eligibility &amp; prior-auth agents</p>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl" style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.25)" }}>
            <div className="relative w-2 h-2">
              <div className="w-2 h-2 rounded-full bg-emerald-400" />
              <div className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-60" />
            </div>
            <span className="text-xs font-bold text-emerald-400 uppercase tracking-widest">Agents Active</span>
          </div>
        </div>
      </div>
      <div className="px-8 py-7 space-y-6">

      {/* KPI Cards */}
      <div className="grid grid-cols-3 gap-4">
        {statCards.map((s, i) => {
          const hex = s.color.replace("text-","").replace("-400","");
          const accentMap: Record<string,string> = {"brand":"#10b981","green":"#22c55e","purple":"#8b5cf6","cyan":"#06b6d4","yellow":"#f59e0b","emerald":"#10b981"};
          const accent = accentMap[hex] ?? "#10b981";
          return (
          <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
            className="relative rounded-2xl p-5 overflow-hidden cursor-default"
            style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}
            whileHover={{ y: -2 } as any}>
            <div className="absolute top-0 right-0 w-32 h-32 pointer-events-none" style={{ background: `radial-gradient(circle at 100% 0%,${accent}1a 0%,transparent 65%)` }} />
            <div className="absolute top-0 inset-x-0 h-px" style={{ background: `linear-gradient(90deg,transparent,${accent}80,transparent)` }} />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-4">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${accent}18`, border: `1px solid ${accent}35` }}>
                  <s.icon size={15} style={{ color: accent }} />
                </div>
                <span className="text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded" style={{ background: `${accent}22`, color: accent }}>AI</span>
              </div>
              <div className="text-[26px] font-black text-white leading-none tracking-tight mb-1">{isLoading ? "—" : s.value}</div>
              <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-widest mb-2">{s.label}</div>
              <div className="text-[11px]" style={{ color: `${accent}cc` }}>{s.sub}</div>
            </div>
          </motion.div>
        )})}
      </div>

      <div className="grid grid-cols-2 gap-5">
        {/* Risk Distribution */}
        <div className="rounded-2xl overflow-hidden" style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}>
          <div className="h-px" style={{ background: "linear-gradient(90deg,transparent,rgba(16,185,129,0.4),transparent)" }} />
          <div className="p-5">
          <p className="text-[14px] font-bold text-white mb-4 flex items-center gap-2">
            <Activity size={13} className="text-brand-400" /> Denial Risk Distribution
          </p>
          {isLoading ? (
            <div className="h-40 bg-surface-700 rounded-lg animate-pulse" />
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={dist} barCategoryGap="30%">
                <XAxis dataKey="label" tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#64748b", fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip {...TOOLTIP_STYLE} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {dist.map((d: any, i: number) => <Cell key={i} fill={d.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
          </div>
        </div>

        {/* Top Risk Factors */}
        <div className="rounded-2xl overflow-hidden" style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}>
          <div className="h-px" style={{ background: "linear-gradient(90deg,transparent,rgba(245,158,11,0.4),transparent)" }} />
          <div className="p-5">
          <p className="text-[14px] font-bold text-white mb-4 flex items-center gap-2">
            <AlertTriangle size={13} className="text-yellow-400" /> Top Denial Risk Factors
          </p>
          {isLoading ? (
            <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-6 bg-surface-600 rounded animate-pulse" />)}</div>
          ) : riskFactors.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">No risk factors recorded yet</p>
          ) : (
            <div className="space-y-2.5">
              {riskFactors.map((r: any, i: number) => {
                const max = riskFactors[0]?.count ?? 1;
                const pct = r.count / max;
                return (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-[11px] text-slate-400 w-36 truncate capitalize">{r.factor?.replace(/_/g, " ")}</span>
                    <div className="flex-1 h-1.5 bg-surface-600 rounded-full overflow-hidden">
                      <div className="h-full bg-yellow-500/70 rounded-full" style={{ width: `${pct * 100}%` }} />
                    </div>
                    <span className="text-[11px] text-slate-500 w-6 text-right">{r.count}</span>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </div>
      </div>

      {/* High-Risk Claims Table */}
      <div className="rounded-2xl overflow-hidden" style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}>
        <div className="h-px" style={{ background: "linear-gradient(90deg,transparent,rgba(239,68,68,0.5),transparent)" }} />
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid #1a1d25" }}>
          <p className="text-[14px] font-bold text-white flex items-center gap-2">
            <AlertTriangle size={13} className="text-red-400" />
            High-Risk Claims
            <span className="text-[10px] font-normal text-slate-500 ml-1">denial probability &gt; 50%</span>
          </p>
          <span className="text-[11px] text-slate-500">{highRisk.length} claims</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-white/5">
                {["Claim #", "Patient", "Payer", "Billed", "Status", "Denial Risk", "Coding Conf.", "Auth", "Eligibility"].map(h => (
                  <th key={h} className="px-4 py-2.5 text-left text-[10px] font-medium text-slate-500 uppercase tracking-wide whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isLoading
                ? Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i} className="border-b border-white/5">
                      {Array.from({ length: 9 }).map((_, j) => (
                        <td key={j} className="px-4 py-3"><div className="h-3 bg-surface-600 rounded animate-pulse" /></td>
                      ))}
                    </tr>
                  ))
                : highRisk.length === 0
                ? (
                  <tr><td colSpan={9} className="py-10 text-center text-xs text-slate-500">No high-risk claims found</td></tr>
                )
                : highRisk.map((c: any) => (
                  <motion.tr key={c.claim_number} initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    className="border-b border-line hover:bg-surface-700 transition-colors">
                    <td className="px-4 py-3 font-mono text-[11px] text-brand-400">{c.claim_number}</td>
                    <td className="px-4 py-3 text-xs text-slate-300">{c.patient_id}</td>
                    <td className="px-4 py-3 text-xs text-slate-400">{c.payer_name}</td>
                    <td className="px-4 py-3 text-xs font-medium text-white">{fmtCurrency(c.total_billed)}</td>
                    <td className="px-4 py-3">
                      <span className={clsx("text-[10px] font-medium px-2 py-0.5 rounded-lg border capitalize",
                        RISK_COLORS[c.status] ?? RISK_COLORS.draft)}>
                        {c.status?.replace("_", " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 w-32"><RiskBar value={c.denial_probability} /></td>
                    <td className="px-4 py-3">
                      <span className={clsx("text-xs font-medium",
                        c.coding_confidence > 0.7 ? "text-green-400" : c.coding_confidence > 0.4 ? "text-yellow-400" : "text-red-400")}>
                        {c.coding_confidence > 0 ? `${(c.coding_confidence * 100).toFixed(0)}%` : "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {c.prior_auth_required
                        ? <span className="text-[10px] text-orange-400 flex items-center gap-1"><AlertTriangle size={9} /> Required</span>
                        : <span className="text-[10px] text-slate-500">Not needed</span>}
                    </td>
                    <td className="px-4 py-3">
                      {c.eligibility_verified
                        ? <span className="text-[10px] text-green-400 flex items-center gap-1"><CheckCircle size={9} /> Verified</span>
                        : <span className="text-[10px] text-slate-500 flex items-center gap-1"><Clock size={9} /> Pending</span>}
                    </td>
                  </motion.tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
      </div>
    </div>
  );
}
