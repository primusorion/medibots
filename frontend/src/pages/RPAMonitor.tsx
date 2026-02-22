import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Bot, CheckCircle, XCircle, Clock, RefreshCw, Zap, Activity, AlertTriangle } from "lucide-react";
import { fetchRPATasks, fetchRPAStats, fetchEngineStats } from "@/lib/api";
import clsx from "clsx";

const TASK_COLORS: Record<string, string> = {
  eligibility_check: "#3b82f6",
  claim_submission: "#22c55e",
  payment_posting: "#8b5cf6",
  prior_auth_request: "#f59e0b",
  denial_appeal: "#ef4444",
  ar_follow_up: "#06b6d4",
};

const STATUS_CONFIG: Record<string, { icon: any; badge: string; label: string }> = {
  completed: { icon: CheckCircle, badge: "badge-success", label: "Completed" },
  running: { icon: RefreshCw, badge: "badge-info", label: "Running" },
  queued: { icon: Clock, badge: "badge-neutral", label: "Queued" },
  failed: { icon: XCircle, badge: "badge-danger", label: "Failed" },
  retrying: { icon: AlertTriangle, badge: "badge-warning", label: "Retrying" },
};

export default function RPAMonitor() {
  const { data: tasks, isLoading } = useQuery({
    queryKey: ["rpaTasks"],
    queryFn: () => fetchRPATasks({ limit: 20 }),
    refetchInterval: 3000,
  });
  const { data: stats } = useQuery({ queryKey: ["rpaStats"], queryFn: fetchRPAStats, refetchInterval: 5000 });
  const { data: engine } = useQuery({ queryKey: ["engineStats"], queryFn: fetchEngineStats, refetchInterval: 3000 });

  const taskList = tasks?.tasks ?? [];
  const byType = stats?.by_type ?? [];
  const byStatus = stats?.by_status ?? [];

  const summary = byStatus.reduce(
    (acc: any, s: any) => { acc[s.status] = s.count; return acc; },
    {} as Record<string, number>
  );

  return (
    <div className="dot-grid min-h-full">
      <div className="px-8 py-7" style={{ borderBottom: "1px solid #1a1d25", background: "linear-gradient(180deg,#131720 0%,transparent 100%)" }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-[22px] font-black text-white tracking-tight leading-none mb-1">RPA Monitor</h1>
            <p className="text-[13px] text-slate-500">Real-time robotic process automation dashboard</p>
          </div>
          <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl" style={engine?.engine_running
            ? { background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.25)" }
            : { background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)" }}>
            <div className="relative w-2 h-2">
              <div className={clsx("w-2 h-2 rounded-full", engine?.engine_running ? "bg-emerald-400" : "bg-red-400")} />
              {engine?.engine_running && <div className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-60" />}
            </div>
            <span className={clsx("text-xs font-bold uppercase tracking-widest", engine?.engine_running ? "text-emerald-400" : "text-red-400")}>
              Engine {engine?.engine_running ? "Running" : "Stopped"}
            </span>
          </div>
        </div>
      </div>
      <div className="px-8 py-7 space-y-6">

      {/* Engine Stats */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: "Workers",        value: engine?.workers ?? 0,                   accent: "#3b82f6", icon: Bot      },
          { label: "Queue Size",     value: engine?.queue_size ?? 0,                accent: "#f59e0b", icon: Clock    },
          { label: "Running Tasks",  value: engine?.running_tasks ?? 0,             accent: "#10b981", icon: Zap      },
          { label: "Registered Bots",value: engine?.registered_bots?.length ?? 0,  accent: "#8b5cf6", icon: Activity },
        ].map((m, i) => (
          <motion.div key={m.label} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
            className="relative rounded-2xl p-5 overflow-hidden cursor-default"
            style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}
            whileHover={{ y: -2 } as any}>
            <div className="absolute top-0 right-0 w-28 h-28 pointer-events-none" style={{ background: `radial-gradient(circle at 100% 0%,${m.accent}1a 0%,transparent 65%)` }} />
            <div className="absolute top-0 inset-x-0 h-px" style={{ background: `linear-gradient(90deg,transparent,${m.accent}80,transparent)` }} />
            <div className="relative z-10">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-4" style={{ background: `${m.accent}18`, border: `1px solid ${m.accent}35` }}>
                <m.icon size={16} style={{ color: m.accent }} />
              </div>
              <div className="text-[28px] font-black text-white leading-none mb-1">{m.value}</div>
              <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-widest">{m.label}</div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Bot Performance + Task Distribution */}
      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-2xl overflow-hidden" style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}>
          <div className="h-px" style={{ background: "linear-gradient(90deg,transparent,rgba(59,130,246,0.4),transparent)" }} />
          <div className="p-5">
          <div className="text-[15px] font-bold text-white mb-1">Task Distribution</div><div className="text-[11px] text-slate-500 mb-4">By task type</div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={byType} layout="vertical" margin={{ left: 20, right: 20, top: 5, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 9, fill: "#64748b" }} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="type" tick={{ fontSize: 9, fill: "#94a3b8" }} tickLine={false} axisLine={false} width={120}
                tickFormatter={(v) => v.replace(/_/g, " ").replace(/\b\w/g, (c: string) => c.toUpperCase())} />
              <Tooltip contentStyle={{ background: "rgba(15,23,42,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8 }} />
              <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                {byType.map((entry: any, i: number) => (
                  <Cell key={i} fill={TASK_COLORS[entry.type] ?? "#475569"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl overflow-hidden" style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}>
          <div className="h-px" style={{ background: "linear-gradient(90deg,transparent,rgba(16,185,129,0.4),transparent)" }} />
          <div className="p-5">
          <div className="text-[15px] font-bold text-white mb-1">Bot Status Overview</div><div className="text-[11px] text-slate-500 mb-4">Live task breakdown</div>
          <div className="space-y-3">
            {byStatus.map((s: any, i: number) => {
              const conf = STATUS_CONFIG[s.status] ?? STATUS_CONFIG.queued;
              const total = byStatus.reduce((acc: number, x: any) => acc + x.count, 0);
              const pct = total > 0 ? (s.count / total) * 100 : 0;
              return (
                <div key={i}>
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className={conf.badge}><conf.icon size={9} />{conf.label}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-slate-400">avg {s.avg_duration_seconds?.toFixed(1) ?? 0}s</span>
                      <span className="text-white font-semibold">{s.count}</span>
                    </div>
                  </div>
                  <div className="h-1.5 bg-surface-600 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.7, delay: i * 0.1 }}
                      className="h-full rounded-full"
                      style={{ background: s.status === "completed" ? "#22c55e" : s.status === "failed" ? "#ef4444" : s.status === "running" ? "#3b82f6" : "#64748b" }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          </div>
        </div>
      </div>

      {/* Task Feed */}
      <div className="rounded-2xl overflow-hidden" style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}>
        <div className="h-px" style={{ background: "linear-gradient(90deg,transparent,rgba(16,185,129,0.4),transparent)" }} />
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid #1a1d25" }}>
          <div className="text-[15px] font-bold text-white">Live Task Feed</div>
          <span className="badge-live"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />auto-refresh 3s</span>
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-line bg-surface-800">
              {["Task ID", "Type", "Entity", "Priority", "Status", "Duration", "Created"].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-slate-500 font-medium text-[11px] uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading
              ? Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-b border-white/5">
                    {Array.from({ length: 7 }).map((_, j) => (
                      <td key={j} className="px-4 py-3"><div className="h-3 bg-surface-600 rounded animate-pulse" /></td>
                    ))}
                  </tr>
                ))
              : taskList.map((task: any, i: number) => {
                  const conf = STATUS_CONFIG[task.status] ?? STATUS_CONFIG.queued;
                  const created = new Date(task.created_at).toLocaleTimeString();
                  return (
                    <motion.tr key={task.task_id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.02 }} className="table-row">
                      <td className="px-4 py-3 font-mono text-brand-400 text-[11px]">{task.task_id}</td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-1 rounded-lg text-[10px] font-medium"
                          style={{ background: (TASK_COLORS[task.task_type] ?? "#475569") + "22", color: TASK_COLORS[task.task_type] ?? "#94a3b8" }}>
                          {task.task_type?.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-400 font-mono text-[11px]">{task.entity_id?.slice(0, 18)}</td>
                      <td className="px-4 py-3">
                        <span className={clsx("text-[10px] font-semibold capitalize",
                          task.priority === "critical" ? "text-red-400" : task.priority === "high" ? "text-orange-400" : "text-slate-400"
                        )}>{task.priority}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={clsx(conf.badge, "flex items-center gap-1 w-fit",
                          task.status === "running" && "animate-pulse"
                        )}>
                          <conf.icon size={9} className={task.status === "running" ? "animate-spin" : ""} />
                          {conf.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-400 font-mono">
                        {task.duration_seconds != null ? `${task.duration_seconds.toFixed(1)}s` : "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-500">{created}</td>
                    </motion.tr>
                  );
                })}
          </tbody>
        </table>
      </div>
      </div>
    </div>
  );
}
