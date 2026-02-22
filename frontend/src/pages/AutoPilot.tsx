import { useState, useEffect, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Zap, Play, RefreshCw, Clock, Users, FileText, Brain, AlertTriangle,
  CheckCircle, XCircle, Activity, TrendingUp,
} from "lucide-react";
import { fetchAutomationFeed, fetchAutomationRuns, triggerAutomation, fetchAutomationStatus } from "@/lib/api";
import clsx from "clsx";
import toast from "react-hot-toast";

// ── Event type config ─────────────────────────────────────────────────────────
const EVENT_CONFIG: Record<string, { icon: React.ElementType; color: string; bg: string }> = {
  run_start:     { icon: Zap,           color: "text-brand-400",  bg: "bg-brand-500/20"  },
  patient_created:{ icon: Users,        color: "text-blue-400",   bg: "bg-blue-500/20"   },
  claim_submitted:{ icon: FileText,     color: "text-purple-400", bg: "bg-purple-500/20" },
  agent_result:  { icon: Brain,         color: "text-cyan-400",   bg: "bg-cyan-500/20"   },
  run_complete:  { icon: CheckCircle,   color: "text-green-400",  bg: "bg-green-500/20"  },
  error:         { icon: XCircle,       color: "text-red-400",    bg: "bg-red-500/20"    },
};

function EventRow({ event, index }: { event: any; index: number }) {
  const cfg = EVENT_CONFIG[event.type] ?? { icon: Activity, color: "text-slate-400", bg: "bg-slate-500/20" };
  const Icon = cfg.icon;
  return (
    <motion.div
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.02, 0.3) }}
      className="flex items-start gap-3 py-2 border-b border-white/5 last:border-0"
    >
      <div className={clsx("w-6 h-6 rounded-lg flex items-center justify-center flex-none mt-0.5", cfg.bg)}>
        <Icon size={12} className={cfg.color} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-slate-200 leading-relaxed">{event.message}</p>
        <p className="text-[10px] text-slate-600 mt-0.5">
          {new Date(event.ts).toLocaleTimeString()}
        </p>
      </div>
    </motion.div>
  );
}

function StatCard({ icon: Icon, label, value, color, sub }:
  { icon: React.ElementType; label: string; value: number | string; color: string; sub?: string }) {
  return (
    <div className="glass-card p-4 flex items-center gap-3">
      <div className={clsx("w-10 h-10 rounded-xl flex items-center justify-center flex-none", `${color}/20`)}>
        <Icon size={18} className={`text-${color.replace("bg-", "")}`} />
      </div>
      <div>
        <div className="text-xl font-bold text-white">{typeof value === "number" ? value.toLocaleString() : value}</div>
        <div className="text-[11px] text-slate-500">{label}</div>
        {sub && <div className="text-[10px] text-slate-600 mt-0.5">{sub}</div>}
      </div>
    </div>
  );
}

function CountdownTimer({ nextRun }: { nextRun: string | null }) {
  const [remaining, setRemaining] = useState("");

  useEffect(() => {
    if (!nextRun) { setRemaining("—"); return; }
    const update = () => {
      const diff = new Date(nextRun).getTime() - Date.now();
      if (diff <= 0) { setRemaining("Now"); return; }
      const m = Math.floor(diff / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setRemaining(`${m}:${s.toString().padStart(2, "0")}`);
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [nextRun]);

  return <span className="font-mono text-brand-400 text-sm font-bold">{remaining}</span>;
}

export default function AutoPilot() {
  const [eventIndex, setEventIndex] = useState(0);
  const [allEvents, setAllEvents] = useState<any[]>([]);
  const [currentRun, setCurrentRun] = useState<any>(null);
  const feedRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);

  // Poll live feed every 2 seconds
  useEffect(() => {
    const poll = async () => {
      try {
        const data = await fetchAutomationFeed(eventIndex);
        if (data.events?.length > 0) {
          setAllEvents((prev) => [...prev, ...data.events]);
          setEventIndex(data.total);
        }
        if (data.current_run) setCurrentRun(data.current_run);
      } catch {}
    };
    poll();
    const t = setInterval(poll, 2000);
    return () => clearInterval(t);
  }, [eventIndex]);

  // Auto-scroll feed
  useEffect(() => {
    if (autoScroll && feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [allEvents, autoScroll]);

  const { data: runsData, refetch: refetchRuns } = useQuery({
    queryKey: ["automation-runs"],
    queryFn: () => fetchAutomationRuns(15),
    refetchInterval: 15000,
  });

  const { data: statusData } = useQuery({
    queryKey: ["automation-status"],
    queryFn: fetchAutomationStatus,
    refetchInterval: 30000,
  });

  const triggerMutation = useMutation({
    mutationFn: () => triggerAutomation(100),
    onSuccess: () => {
      toast.success("Automation pipeline triggered!");
      refetchRuns();
    },
    onError: () => toast.error("Failed to trigger pipeline"),
  });

  const runs: any[] = runsData?.runs ?? [];
  const nextRun = statusData?.jobs?.find((j: any) => j.id === "recurring_pipeline")?.next_run ?? null;
  const isRunning = currentRun?.status === "running";

  // Summarise current run stats (or last completed run)
  const displayRun = currentRun ?? runs[0] ?? {};

  const denialPercent = displayRun.claims_submitted > 0
    ? ((displayRun.denials_predicted / displayRun.claims_submitted) * 100).toFixed(1)
    : "0";

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Zap size={18} className="text-brand-400" /> AutoPilot
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Automated pipeline: 100 patients → claims → 4 AI agents · every 10 minutes
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-400 glass-card px-3 py-2">
            <Clock size={12} />
            Next run: <CountdownTimer nextRun={nextRun} />
          </div>
          <button
            onClick={() => triggerMutation.mutate()}
            disabled={triggerMutation.isPending || isRunning}
            className="btn-primary text-xs py-2 flex items-center gap-1.5"
          >
            {triggerMutation.isPending || isRunning
              ? <RefreshCw size={13} className="animate-spin" />
              : <Play size={13} />}
            {isRunning ? "Running…" : "Run Now"}
          </button>
        </div>
      </div>

      {/* Status banner when running */}
      <AnimatePresence>
        {isRunning && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="glass-card p-4 border border-brand-500/30 flex items-center gap-4"
          >
            <div className="relative flex-none">
              <div className="w-3 h-3 rounded-full bg-brand-400 animate-ping absolute" />
              <div className="w-3 h-3 rounded-full bg-brand-400" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-white">Pipeline running — {currentRun?.run_id}</p>
              <div className="flex gap-4 mt-1 text-xs text-slate-400">
                <span>👤 {currentRun?.patients_created ?? 0} patients</span>
                <span>📋 {currentRun?.claims_submitted ?? 0} claims</span>
                <span>🤖 {currentRun?.agents_completed ?? 0} agent runs</span>
                <span>🔴 {currentRun?.denials_predicted ?? 0} high-risk</span>
              </div>
            </div>
            {/* Progress bar */}
            <div className="w-40 flex-none">
              <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-gradient-to-r from-brand-500 to-purple-500 rounded-full"
                  animate={{ width: [`${Math.min((currentRun?.agents_completed ?? 0), 100)}%`, "100%"] }}
                  transition={{ duration: 1, repeat: Infinity, repeatType: "reverse" }}
                />
              </div>
              <p className="text-[10px] text-slate-500 mt-1 text-right">
                {currentRun?.agents_completed ?? 0} / {currentRun?.claims_submitted ?? 0} claims processed
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard icon={Users}         label="Patients Created"  value={displayRun.patients_created ?? 0}  color="bg-blue-500" />
        <StatCard icon={FileText}      label="Claims Submitted"  value={displayRun.claims_submitted ?? 0}  color="bg-purple-500" />
        <StatCard icon={Brain}         label="Agent Runs"        value={displayRun.agents_completed ?? 0}  color="bg-cyan-500" />
        <StatCard icon={AlertTriangle} label="High-Risk Denials" value={displayRun.denials_predicted ?? 0}
          color="bg-red-500" sub={`${denialPercent}% of claims`} />
      </div>

      {/* Main two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Live event feed — 2/3 width */}
        <div className="lg:col-span-2 glass-card overflow-hidden flex flex-col" style={{ maxHeight: "520px" }}>
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/5 flex-none">
            <div className="flex items-center gap-2">
              <Activity size={13} className="text-brand-400" />
              <span className="text-xs font-semibold text-white">Live Event Feed</span>
              <span className="text-[10px] text-slate-500 font-mono">{allEvents.length} events</span>
            </div>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
              <input type="checkbox" checked={autoScroll} onChange={(e) => setAutoScroll(e.target.checked)}
                className="w-3 h-3 accent-brand-500" />
              Auto-scroll
            </label>
          </div>
          <div
            ref={feedRef}
            className="flex-1 overflow-y-auto px-4 py-2 space-y-0"
            style={{ scrollBehavior: "smooth" }}
          >
            {allEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-slate-600 text-xs py-12 gap-3">
                <Zap size={32} className="opacity-30" />
                <p>Waiting for pipeline to start…</p>
                <p className="text-[11px]">First run begins in ~5 seconds after startup</p>
              </div>
            ) : (
              [...allEvents].reverse().map((ev, i) => (
                <EventRow key={`${ev.ts}-${i}`} event={ev} index={i} />
              ))
            )}
          </div>
        </div>

        {/* Run history — 1/3 width */}
        <div className="glass-card overflow-hidden flex flex-col" style={{ maxHeight: "520px" }}>
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/5 flex-none">
            <div className="flex items-center gap-2">
              <TrendingUp size={13} className="text-purple-400" />
              <span className="text-xs font-semibold text-white">Run History</span>
            </div>
            <button onClick={() => refetchRuns()} className="text-slate-500 hover:text-white transition-colors">
              <RefreshCw size={11} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {runs.length === 0 ? (
              <div className="text-xs text-slate-600 text-center py-8">No completed runs yet</div>
            ) : (
              runs.map((run) => (
                <div key={run.run_id} className="px-4 py-3 hover:bg-white/[0.02] transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono text-brand-400">{run.run_id}</span>
                    <span className={clsx("text-[10px] font-medium px-1.5 py-0.5 rounded",
                      run.status === "complete" ? "bg-green-500/15 text-green-400"
                      : run.status === "error"  ? "bg-red-500/15 text-red-400"
                      : "bg-yellow-500/15 text-yellow-400")}>
                      {run.status}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 mt-2 text-[10px] text-slate-500">
                    <span>👤 {run.patients_created} patients</span>
                    <span>📋 {run.claims_submitted} claims</span>
                    <span>🤖 {run.agents_completed} agents</span>
                    <span>🔴 {run.denials_predicted} denials</span>
                  </div>
                  <div className="flex items-center justify-between mt-2 text-[10px] text-slate-600">
                    <span>₹{(run.total_billed ?? 0).toLocaleString("en-IN")} billed</span>
                    <span>{run.duration_seconds?.toFixed(1)}s</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>


    </div>
  );
}
