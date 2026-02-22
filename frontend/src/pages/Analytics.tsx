import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, PieChart, Pie, Cell, Legend, LineChart, Line
} from "recharts";
import { TrendingUp, TrendingDown, DollarSign, Target, BarChart2 } from "lucide-react";
import { fetchRevenueTrend, fetchPayerPerformance, fetchDenialAnalysis, fetchARaging } from "@/lib/api";
import clsx from "clsx";

const COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"];
const TOOLTIP_STYLE = {
  contentStyle: { background: "rgba(15,23,42,0.97)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 10, fontSize: 11 },
  labelStyle: { color: "#94a3b8" },
};

function fmt(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n.toFixed(0)}`;
}

export default function Analytics() {
  const [days, setDays] = useState(30);
  const { data: revTrend = [] } = useQuery({ queryKey: ["revenueTrend", days], queryFn: () => fetchRevenueTrend(days) });
  const { data: payers = [] } = useQuery({ queryKey: ["payerPerf"], queryFn: fetchPayerPerformance });
  const { data: denials } = useQuery({ queryKey: ["denialAnalysis"], queryFn: fetchDenialAnalysis });
  const { data: aging = [] } = useQuery({ queryKey: ["arAging"], queryFn: fetchARaging });

  const totalBilled    = revTrend.reduce((s: number, d: any) => s + (d.total_billed ?? 0), 0);
  const totalCollected  = revTrend.reduce((s: number, d: any) => s + (d.total_paid ?? 0), 0);
  const collectionRate  = totalBilled > 0 ? (totalCollected / totalBilled) * 100 : 0;
  const denialCost = (denials?.top_denial_codes ?? []).reduce((s: number, d: any) => s + (d.cost ?? 0), 0);

  const fmtKpi = (v: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(v);

  return (
    <div className="dot-grid min-h-full">
      {/* PAGE HEADER */}
      <div className="px-8 py-7" style={{ borderBottom: "1px solid #1a1d25", background: "linear-gradient(180deg, #131720 0%, transparent 100%)" }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-[22px] font-black text-white tracking-tight leading-none mb-1">Analytics</h1>
            <p className="text-[13px] text-slate-500">Deep-dive revenue performance &amp; payer intelligence</p>
          </div>
          <div className="flex items-center gap-2">
            {[7, 30, 90].map((d) => (
              <button key={d} onClick={() => setDays(d)}
                className={clsx("px-4 py-2 rounded-xl text-xs font-bold transition-all",
                  days === d
                    ? "text-white" : "text-slate-500 hover:text-white")}
                style={days === d ? { background: "linear-gradient(135deg,#059669,#047857)", boxShadow: "0 2px 12px rgba(5,150,105,0.35)" } : { background: "#141820", border: "1px solid #1e2230" }}>
                {d}d
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="px-8 py-7 space-y-6">

      {/* Top KPIs */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: "Total Billed",    value: fmtKpi(totalBilled),             sub: `${days}-day period`,          accent: "#3b82f6", icon: DollarSign  },
          { label: "Total Collected", value: fmtKpi(totalCollected),          sub: `${collectionRate.toFixed(1)}% rate`, accent: "#10b981", icon: TrendingUp  },
          { label: "Collection Rate", value: `${collectionRate.toFixed(1)}%`, sub: "vs 82% benchmark",           accent: collectionRate > 82 ? "#10b981" : "#f59e0b", icon: Target },
          { label: "Denial Cost",     value: fmtKpi(denialCost),              sub: "top denial codes",            accent: "#ef4444", icon: TrendingDown },
        ].map((kpi, i) => (
          <motion.div key={kpi.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07 }}
            className="relative rounded-2xl p-5 overflow-hidden cursor-default"
            style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}
            whileHover={{ y: -2 } as any}>
            <div className="absolute top-0 right-0 w-32 h-32 pointer-events-none" style={{ background: `radial-gradient(circle at 100% 0%,${kpi.accent}1a 0%,transparent 65%)` }} />
            <div className="absolute top-0 inset-x-0 h-px" style={{ background: `linear-gradient(90deg,transparent,${kpi.accent}90,transparent)` }} />
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-4">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${kpi.accent}18`, border: `1px solid ${kpi.accent}35` }}>
                  <kpi.icon size={15} style={{ color: kpi.accent }} />
                </div>
              </div>
              <div className="text-[28px] font-black text-white leading-none tracking-tight mb-1">{kpi.value}</div>
              <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-widest mb-2">{kpi.label}</div>
              <div className="flex items-center gap-1.5"><div className="w-1 h-1 rounded-full" style={{ background: kpi.accent }} /><span className="text-[11px]" style={{ color: `${kpi.accent}cc` }}>{kpi.sub}</span></div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Revenue Trend */}
      <div className="rounded-2xl overflow-hidden" style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}>
        <div className="h-px" style={{ background: "linear-gradient(90deg,transparent,rgba(59,130,246,0.5),transparent)" }} />
        <div className="p-6">
        <div className="flex items-center justify-between mb-5">
          <div><div className="text-[15px] font-bold text-white">Revenue Trend — {days} Days</div><div className="text-[11px] text-slate-500 mt-0.5">Billed vs. Collected</div></div>
          <div className="flex items-center gap-4">{[{color:"#3b82f6",label:"Billed"},{color:"#10b981",label:"Collected"}].map(l=>(<div key={l.label} className="flex items-center gap-1.5 text-[11px] text-slate-400"><div className="w-3 h-0.5 rounded" style={{background:l.color}}/>{l.label}</div>))}</div>
        </div>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={revTrend} margin={{ left: 10, right: 10, top: 5, bottom: 0 }}>
            <defs>
              <linearGradient id="gBilled" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="gCollected" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22c55e" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#22c55e" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
            <XAxis dataKey="date" tick={{ fontSize: 9, fill: "#64748b" }} tickLine={false} axisLine={false}
              tickFormatter={(v) => v?.slice(5)} interval={Math.floor(revTrend.length / 6)} />
            <YAxis tick={{ fontSize: 9, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={fmt} width={55} />
            <Tooltip {...TOOLTIP_STYLE} formatter={(v: any) => [fmt(v)]} />
            <Legend iconType="circle" iconSize={6} wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
            <Area type="monotone" dataKey="total_billed" name="Billed" stroke="#3b82f6" fill="url(#gBilled)" strokeWidth={2} dot={false} />
            <Area type="monotone" dataKey="total_paid" name="Collected" stroke="#22c55e" fill="url(#gCollected)" strokeWidth={2} dot={false} />
          </AreaChart>
        </ResponsiveContainer>
        </div>
      </div>

      {/* Payer Performance + Denials */}
      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-2xl overflow-hidden" style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}>
          <div className="h-px" style={{ background: "linear-gradient(90deg,transparent,rgba(59,130,246,0.4),transparent)" }} />
          <div className="p-5">
          <div className="text-[15px] font-bold text-white mb-0.5">Payer Performance</div><div className="text-[11px] text-slate-500 mb-4">Collection rate &amp; volume by payer</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={payers} margin={{ left: -10, right: 10, top: 5, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="payer_name" tick={{ fontSize: 9, fill: "#94a3b8" }} tickLine={false} axisLine={false}
                tickFormatter={(v) => v?.split(" ")[0]} />
              <YAxis yAxisId="rate" orientation="right" tick={{ fontSize: 9, fill: "#64748b" }} tickLine={false} axisLine={false}
                tickFormatter={(v) => `${v}%`} domain={[0, 100]} width={35} />
              <YAxis yAxisId="claims" tick={{ fontSize: 9, fill: "#64748b" }} tickLine={false} axisLine={false} width={35} />
              <Tooltip {...TOOLTIP_STYLE} />
              <Bar yAxisId="claims" dataKey="total_claims" name="Claims" fill="#3b82f6" radius={[3, 3, 0, 0]} />
              <Bar yAxisId="rate" dataKey="collection_rate" name="Collection %" fill="#22c55e" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl overflow-hidden" style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}>
          <div className="h-px" style={{ background: "linear-gradient(90deg,transparent,rgba(239,68,68,0.4),transparent)" }} />
          <div className="p-5">
          <div className="text-[15px] font-bold text-white mb-0.5">Denial Breakdown</div><div className="text-[11px] text-slate-500 mb-4">By denial code type</div>
          <ResponsiveContainer width="100%" height={220}>
            <PieChart>
              <Pie
                data={denials?.top_denial_codes ?? []}
                dataKey="count"
                nameKey="reason"
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={85}
                paddingAngle={2}
              >
                {(denials?.top_denial_codes ?? []).map((_: any, i: number) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip {...TOOLTIP_STYLE} />
              <Legend iconType="circle" iconSize={6} wrapperStyle={{ fontSize: 10 }} />
            </PieChart>
          </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* AR Aging */}
      <div className="rounded-2xl overflow-hidden" style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}>
        <div className="h-px" style={{ background: "linear-gradient(90deg,transparent,rgba(245,158,11,0.5),transparent)" }} />
        <div className="p-5">
        <div className="text-[15px] font-bold text-white mb-0.5">A/R Aging Waterfall</div><div className="text-[11px] text-slate-500 mb-4">Outstanding by bucket</div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={aging} margin={{ left: 10, right: 20, top: 5, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
            <XAxis dataKey="bucket" tick={{ fontSize: 10, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 9, fill: "#64748b" }} tickLine={false} axisLine={false} tickFormatter={fmt} width={55} />
            <Tooltip {...TOOLTIP_STYLE} formatter={(v: any) => [fmt(v)]} />
            <Bar dataKey="total_amount" name="Outstanding" radius={[4, 4, 0, 0]}>
              {aging.map((_: any, i: number) => (
                <Cell key={i} fill={i === 0 ? "#22c55e" : i === 1 ? "#3b82f6" : i === 2 ? "#f59e0b" : i === 3 ? "#ef4444" : "#7f1d1d"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        <div className="flex gap-4 mt-3 justify-end">
          {["0-30", "31-60", "61-90", "91-120", ">120"].map((b, i) => (
            <div key={b} className="flex items-center gap-1.5 text-[10px] text-slate-400">
              <div className="w-2 h-2 rounded-full" style={{
                background: ["#22c55e", "#3b82f6", "#f59e0b", "#ef4444", "#7f1d1d"][i]
              }} />
              {b} days
            </div>
          ))}
        </div>
        </div>
      </div>
      </div>
    </div>
  );
}
