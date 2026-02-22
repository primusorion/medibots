import { Outlet, NavLink, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutDashboard, FileText, Users, Bot, Brain, BarChart3,
  ChevronRight, Shield, Zap, Activity,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { fetchEngineStats } from "@/lib/api";
import clsx from "clsx";

const NAV_GROUPS = [
  {
    label: "Core",
    items: [
      { to: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
      { to: "/claims",    icon: FileText,        label: "Claims"    },
      { to: "/patients",  icon: Users,           label: "Patients"  },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { to: "/agents", icon: Brain, label: "AI Agents"   },
      { to: "/rpa",    icon: Bot,   label: "RPA Monitor" },
    ],
  },
  {
    label: "Reporting",
    items: [
      { to: "/analytics", icon: BarChart3, label: "Analytics" },
    ],
  },
];

export default function Layout() {
  const location = useLocation();

  const { data: engineStats } = useQuery({
    queryKey: ["engineStats"],
    queryFn: fetchEngineStats,
    refetchInterval: 30_000,
  });

  const currentLabel = NAV_GROUPS
    .flatMap((g) => g.items)
    .find((n) => location.pathname.startsWith(n.to))?.label ?? "";

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: "#0b0e14" }}>

      {/* ── Sidebar ── */}
      <aside
        className="w-60 flex-shrink-0 flex flex-col"
        style={{
          background: "linear-gradient(180deg, #12151c 0%, #0f1117 100%)",
          borderRight: "1px solid #1e2230",
        }}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-5 py-[18px]" style={{ borderBottom: "1px solid #1e2230" }}>
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 relative"
            style={{
              background: "linear-gradient(135deg, #059669, #047857)",
              boxShadow: "0 0 20px rgba(5,150,105,0.4), 0 2px 8px rgba(0,0,0,0.4)",
            }}
          >
            <Activity size={17} className="text-white" />
            {/* glow ring */}
            <div className="absolute inset-0 rounded-xl" style={{ boxShadow: "0 0 0 1px rgba(16,185,129,0.4)" }} />
          </div>
          <div>
            <div className="text-[15px] font-black text-white leading-none tracking-tight">
              Medi<span style={{ color: "#34d399" }}>Bots</span>
            </div>
            <div className="text-[9px] text-slate-600 mt-0.5 font-mono uppercase tracking-[0.15em]">RCM Platform</div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-5 overflow-y-auto space-y-6">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <div className="flex items-center gap-2 px-2 mb-2">
                <span className="text-[9px] font-bold text-slate-600 uppercase tracking-[0.15em]">{group.label}</span>
                <div className="flex-1 h-px" style={{ background: "#1e2230" }} />
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = location.pathname.startsWith(item.to);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={clsx(
                        "flex items-center gap-3 pl-3 pr-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 relative group",
                        active ? "text-white" : "text-slate-500 hover:text-slate-200 hover:bg-white/[0.04]"
                      )}
                      style={active ? {
                        background: "linear-gradient(135deg, rgba(5,150,105,0.18) 0%, rgba(5,150,105,0.06) 100%)",
                        border: "1px solid rgba(16,185,129,0.2)",
                      } : {}}
                    >
                      {active && (
                        <div
                          className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-full"
                          style={{ background: "linear-gradient(180deg, #34d399, #059669)", boxShadow: "0 0 8px rgba(52,211,153,0.8)" }}
                        />
                      )}
                      <item.icon
                        size={15}
                        className="flex-shrink-0"
                        style={{ color: active ? "#34d399" : undefined }}
                      />
                      <span className="font-semibold">{item.label}</span>
                      {active && (
                        <ChevronRight size={12} className="ml-auto" style={{ color: "#34d399", opacity: 0.6 }} />
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="px-3 pb-4" style={{ borderTop: "1px solid #1e2230", paddingTop: 12 }}>
          {/* Automation live chip */}
          <div
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl mb-1"
            style={{ background: "rgba(5,150,105,0.08)", border: "1px solid rgba(16,185,129,0.15)" }}
          >
            <div className="relative flex-shrink-0">
              <div className="w-2 h-2 rounded-full" style={{ background: "#10b981" }} />
              <div className="absolute inset-0 rounded-full animate-ping" style={{ background: "#10b981", opacity: 0.4 }} />
            </div>
            <span className="text-[11px] font-semibold" style={{ color: "#34d399" }}>Automation Live</span>
            <span className="ml-auto text-[11px] font-mono font-bold" style={{ color: "#10b981" }}>
              {engineStats?.workers ?? 5} workers
            </span>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 text-slate-600">
            <Shield size={11} />
            <span className="text-[10px]">HIPAA Compliant</span>
            <span className="ml-auto text-[10px]" style={{ color: "#10b981" }}>✓ Active</span>
          </div>
        </div>
      </aside>

      {/* ── Main ── */}
      <div className="flex-1 flex flex-col overflow-hidden">

        {/* Topbar */}
        <header
          className="flex-shrink-0 flex items-center px-7 gap-4"
          style={{
            height: 56,
            background: "linear-gradient(180deg, #131720 0%, #0f121a 100%)",
            borderBottom: "1px solid #1e2230",
          }}
        >
          {/* Breadcrumb */}
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-slate-600">mediflow</span>
            <ChevronRight size={11} className="text-slate-700" />
            <span className="text-[13px] font-bold text-slate-200">{currentLabel}</span>
          </div>

          <div className="ml-auto flex items-center gap-3">
            {/* Queue pill */}
            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-mono"
              style={{ background: "#1a1d24", border: "1px solid #1e2230" }}
            >
              <Zap size={11} className="text-amber-400" />
              <span className="text-slate-500">queue</span>
              <span className="text-white font-bold">{engineStats?.queue_size ?? 0}</span>
            </div>

            {/* Separator */}
            <div className="w-px h-5" style={{ background: "#1e2230" }} />

            {/* Avatar */}
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-black cursor-pointer select-none"
              style={{
                background: "linear-gradient(135deg, #059669, #0284c7)",
                boxShadow: "0 2px 8px rgba(5,150,105,0.3)",
              }}
            >
              AD
            </div>
          </div>
        </header>

        {/* Page */}
        <main className="flex-1 overflow-y-auto" style={{ background: "#0b0e14" }}>
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="min-h-full"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
