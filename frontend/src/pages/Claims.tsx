import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import {
  Search, Filter, RefreshCw, Send, Scale,
  IndianRupee, AlertCircle, CheckCircle2, Clock, XCircle, Plus, X, Loader2,
} from "lucide-react";
import { fetchClaims, submitClaim, appealClaim, createClaim, fetchPatients, updateClaim } from "@/lib/api";
import clsx from "clsx";

const STATUS_CONFIG: Record<string, { label: string; badge: string; icon: any }> = {
  paid: { label: "Paid", badge: "badge-success", icon: CheckCircle2 },
  submitted: { label: "Submitted", badge: "badge-info", icon: Send },
  pending: { label: "Pending", badge: "badge-warning", icon: Clock },
  in_process: { label: "In Process", badge: "badge-info", icon: RefreshCw },
  denied: { label: "Denied", badge: "badge-danger", icon: XCircle },
  appealed: { label: "Appealed", badge: "badge-warning", icon: Scale },
  approved: { label: "Approved", badge: "badge-success", icon: CheckCircle2 },
  draft: { label: "Draft", badge: "badge-neutral", icon: AlertCircle },
};

const PAYERS = [
  { id: "BCBS001", name: "Blue Cross Blue Shield" },
  { id: "UHC001", name: "UnitedHealthcare" },
  { id: "AETNA001", name: "Aetna" },
  { id: "CIGNA001", name: "Cigna" },
  { id: "MEDICARE001", name: "Medicare" },
  { id: "MEDICAID001", name: "Medicaid" },
];
const STATUSES = ["All Status", "paid", "submitted", "pending", "denied", "appealed", "approved"];

const fmtCurrency = (v: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v ?? 0);

function NewClaimModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { data: patientsData } = useQuery({ queryKey: ["patients", { limit: 100 }], queryFn: () => fetchPatients({ limit: 100 }) });
  const patients = patientsData?.patients ?? [];

  const [form, setForm] = useState({
    patient_id: "", payer_id: "UHC001", payer_name: "UnitedHealthcare",
    insurance_member_id: "", service_date: new Date().toISOString().slice(0, 10),
    facility: "City Medical Center", billing_provider: "Dr. Sarah Mitchell", rendering_provider: "Dr. Sarah Mitchell",
    diagnosis_code: "E11.9", diagnosis_desc: "Type 2 diabetes mellitus without complications",
    procedure_code: "99214", procedure_desc: "Office visit, moderate complexity",
    unit_charge: "5000",
  });

  const mutation = useMutation({
    mutationFn: () => {
      const payer = PAYERS.find((p) => p.id === form.payer_id)!;
      return createClaim({
        patient_id: form.patient_id,
        encounter_id: `ENC-${Math.random().toString(36).substring(2, 10).toUpperCase()}`,
        facility: form.facility,
        billing_provider: form.billing_provider,
        rendering_provider: form.rendering_provider,
        payer_id: payer.id,
        payer_name: payer.name,
        insurance_member_id: form.insurance_member_id,
        service_date: form.service_date,
        diagnosis_codes: [{ code: form.diagnosis_code, description: form.diagnosis_desc, type: "principal" }],
        procedure_codes: [{
          line_number: 1,
          procedure: { code: form.procedure_code, description: form.procedure_desc, quantity: 1, unit_charge: Number(form.unit_charge), modifiers: [], service_date: form.service_date, rendering_provider: form.rendering_provider, place_of_service: "11" },
          diagnosis_pointers: ["1"],
          billed_amount: Number(form.unit_charge),
          allowed_amount: null, paid_amount: null, status: "draft",
        }],
        total_billed: Number(form.unit_charge),
      });
    },
    onSuccess: (data) => {
      toast.success(`Claim created! #${data.claim_number}`);
      qc.invalidateQueries({ queryKey: ["claims"] });
      onClose();
    },
    onError: (e: any) => toast.error(e?.response?.data?.detail ?? "Failed to create claim"),
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="relative card w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/5">
          <h2 className="text-sm font-bold text-white">Create New Claim</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors"><X size={16} /></button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); mutation.mutate(); }} className="p-6 space-y-5">
          {/* Patient + Payer */}
          <div>
            <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide mb-3">Patient & Payer</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="form-label">Patient (MRN) *</label>
                <select required className="input-field w-full text-sm" value={form.patient_id} onChange={set("patient_id")}>
                  <option value="">Select patient…</option>
                  {patients.map((p: any) => (
                    <option key={p.mrn} value={p.mrn}>{p.first_name} {p.last_name} — {p.mrn}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">Payer</label>
                <select className="input-field w-full text-sm" value={form.payer_id}
                  onChange={(e) => { const p = PAYERS.find(p => p.id === e.target.value)!; setForm(f => ({ ...f, payer_id: p.id, payer_name: p.name })); }}>
                  {PAYERS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div><label className="form-label">Member ID</label><input className="input-field w-full text-sm" value={form.insurance_member_id} onChange={set("insurance_member_id")} placeholder="MBR123456" /></div>
              <div><label className="form-label">Service Date *</label><input required type="date" className="input-field w-full text-sm" value={form.service_date} onChange={set("service_date")} /></div>
              <div><label className="form-label">Facility</label><input className="input-field w-full text-sm" value={form.facility} onChange={set("facility")} /></div>
            </div>
          </div>

          {/* Diagnosis */}
          <div>
            <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide mb-3">Diagnosis & Procedure</p>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="form-label">ICD-10 Code *</label><input required className="input-field w-full text-sm" value={form.diagnosis_code} onChange={set("diagnosis_code")} placeholder="E11.9" /></div>
              <div><label className="form-label">Diagnosis Description</label><input className="input-field w-full text-sm" value={form.diagnosis_desc} onChange={set("diagnosis_desc")} /></div>
              <div><label className="form-label">CPT Code *</label><input required className="input-field w-full text-sm" value={form.procedure_code} onChange={set("procedure_code")} placeholder="99214" /></div>
              <div><label className="form-label">Billed Amount (₹) *</label><input required type="number" className="input-field w-full text-sm" value={form.unit_charge} onChange={set("unit_charge")} /></div>
            </div>
          </div>

          {/* Provider */}
          <div>
            <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide mb-3">Provider</p>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="form-label">Billing Provider</label><input className="input-field w-full text-sm" value={form.billing_provider} onChange={set("billing_provider")} /></div>
              <div><label className="form-label">Rendering Provider</label><input className="input-field w-full text-sm" value={form.rendering_provider} onChange={set("rendering_provider")} /></div>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-ghost flex-1 text-sm py-2.5">Cancel</button>
            <button type="submit" disabled={mutation.isPending} className="btn-primary flex-1 text-sm py-2.5 flex items-center justify-center gap-2">
              {mutation.isPending ? <><Loader2 size={13} className="animate-spin" /> Creating...</> : <><Plus size={13} /> Create Claim</>}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

export default function Claims() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [page, setPage] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const limit = 15;
  const qc = useQueryClient();

  const queryParams: Record<string, string | number> = { skip: page * limit, limit };
  if (statusFilter !== "All Status") queryParams.status = statusFilter;
  if (search.trim()) queryParams.search = search.trim();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["claims", queryParams],
    queryFn: () => fetchClaims(queryParams),
  });

  const submitMutation = useMutation({
    mutationFn: (cn: string) => submitClaim(cn),
    onSuccess: () => {
      toast.success("Claim submitted via RPA bot!");
      qc.invalidateQueries({ queryKey: ["claims"] });
    },
    onError: () => toast.error("Submission failed"),
  });

  const appealMutation = useMutation({
    mutationFn: ({ cn, reason }: { cn: string; reason: string }) => appealClaim(cn, reason),
    onSuccess: () => {
      toast.success("AI appeal initiated!");
      qc.invalidateQueries({ queryKey: ["claims"] });
    },
    onError: () => toast.error("Appeal failed"),
  });

  const markPaidMutation = useMutation({
    mutationFn: (cn: string) => updateClaim(cn, { status: "paid" }),
    onSuccess: () => { toast.success("Claim marked as paid!"); qc.invalidateQueries({ queryKey: ["claims"] }); },
    onError: () => toast.error("Failed to mark paid"),
  });

  const claims = data?.claims ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="dot-grid min-h-full">
      <AnimatePresence>{showModal && <NewClaimModal onClose={() => setShowModal(false)} />}</AnimatePresence>

      {/* Premium Header */}
      <div className="px-8 py-6" style={{ borderBottom: "1px solid #1a1d25", background: "linear-gradient(180deg,#131720 0%,transparent 100%)" }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-[22px] font-black text-white tracking-tight leading-none mb-1">Claims Management</h1>
            <p className="text-[13px] text-slate-500">{total.toLocaleString()} total claims · real-time billing intelligence</p>
          </div>
          <div className="flex gap-3">
            <button onClick={() => refetch()} className="btn-secondary text-xs flex items-center gap-1.5">
              <RefreshCw size={13} /> Refresh
            </button>
            <button onClick={() => setShowModal(true)} className="btn-primary text-xs flex items-center gap-1.5">
              <Plus size={13} /> New Claim
            </button>
          </div>
        </div>
      </div>

      <div className="px-8 py-6 space-y-5">
      {/* Filters */}
      <div className="flex gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            className="input-field pl-9 text-sm py-2"
            placeholder="Search claim number, patient..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          />
        </div>
        <select
          className="input-field w-40 text-sm py-2"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}
        >
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-2xl overflow-hidden" style={{ border: "1px solid #1e2230", background: "linear-gradient(145deg,#141820,#0f1117)" }}>
        <table className="w-full text-xs">
          <thead>
            <tr style={{ borderBottom: "1px solid #1a1d25", background: "#0f1117" }}>
              {["Claim #", "Patient", "Payer", "Service Date", "Billed", "Paid", "Balance", "Status", "Risk", "Actions"].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-[10px] font-bold uppercase tracking-[0.1em] text-slate-500">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={i} className="border-b border-white/5">
                  {Array.from({ length: 10 }).map((_, j) => (
                    <td key={j} className="px-4 py-3">
                      <div className="h-3 bg-surface-600 rounded animate-pulse" style={{ width: `${40 + j * 5}%` }} />
                    </td>
                  ))}
                </tr>
              ))
            ) : claims.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-12 text-center text-slate-500">
                  No claims found
                </td>
              </tr>
            ) : (
              claims.map((claim: any, i: number) => {
                const statusConf = STATUS_CONFIG[claim.status] ?? STATUS_CONFIG.draft;
                const riskVal = claim.ai_analysis?.denial_probability ?? claim.denial_risk_score ?? 0;
                const riskPct = (riskVal * 100).toFixed(0);
                const riskColor = Number(riskPct) > 50 ? "text-red-400" : Number(riskPct) > 25 ? "text-yellow-400" : "text-green-400";
                const balance = (claim.total_billed ?? 0) - (claim.total_paid ?? 0);
                const patientDisplay = claim.patient_id ?? claim.patient_mrn ?? "—";

                return (
                  <motion.tr
                    key={claim.claim_number}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: i * 0.03 }}
                    className="table-row"
                  >
                    <td className="px-4 py-3">
                      <span className="font-mono text-brand-400 text-[11px]">{claim.claim_number}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-slate-300 font-mono text-[11px]">{patientDisplay}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-400 max-w-[120px] truncate">{claim.payer_name}</td>
                    <td className="px-4 py-3 text-slate-400">{claim.service_date}</td>
                    <td className="px-4 py-3 text-white font-semibold">{fmtCurrency(claim.total_billed)}</td>
                    <td className="px-4 py-3 text-green-400 font-semibold">{fmtCurrency(claim.total_paid)}</td>
                    <td className="px-4 py-3">
                      <span className={clsx("font-semibold", balance > 0 ? "text-yellow-400" : "text-slate-500")}>
                        {fmtCurrency(balance)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={statusConf.badge}>
                        <statusConf.icon size={9} />
                        {statusConf.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={clsx("font-mono font-bold", riskColor)}>{riskPct}%</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        {(claim.status === "draft" || claim.status === "pending") && (
                          <button
                            onClick={() => submitMutation.mutate(claim.claim_number)}
                            className="px-2 py-1 rounded-lg bg-brand-600/20 text-brand-400 hover:bg-brand-600/40 text-[10px] font-medium transition-colors flex items-center gap-1"
                          >
                            <Send size={9} /> Submit
                          </button>
                        )}
                        {claim.status === "denied" && (
                          <button
                            onClick={() => appealMutation.mutate({ cn: claim.claim_number, reason: "AI appeal" })}
                            className="px-2 py-1 rounded-lg bg-purple-600/20 text-purple-400 hover:bg-purple-600/40 text-[10px] font-medium transition-colors flex items-center gap-1"
                          >
                            <Scale size={9} /> Appeal
                          </button>
                        )}
                        {(claim.status === "submitted") && (
                          <button
                            onClick={() => markPaidMutation.mutate(claim.claim_number)}
                            className="px-2 py-1 rounded-lg bg-green-600/20 text-green-400 hover:bg-green-600/40 text-[10px] font-medium transition-colors flex items-center gap-1"
                          >
                            <CheckCircle2 size={9} /> Mark Paid
                          </button>
                        )}
                        {claim.status === "in_process" && (
                          <span className="px-2 py-1 rounded bg-surface-600 text-slate-500 text-[10px] flex items-center gap-1">
                            <RefreshCw size={9} /> Processing
                          </span>
                        )}
                        {claim.status === "paid" && (
                          <span className="px-2 py-1 rounded-lg bg-green-500/10 text-green-400 text-[10px] flex items-center gap-1">
                            <CheckCircle2 size={9} /> Settled
                          </span>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* Pagination */}
        <div className="flex items-center justify-between px-4 py-3 border-t border-white/5">
          <span className="text-xs text-slate-500">
            Showing {page * limit + 1}–{Math.min((page + 1) * limit, total)} of {total}
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="px-3 py-1 rounded bg-surface-600 border border-line text-xs text-slate-400 disabled:opacity-30 hover:bg-surface-500 transition-colors"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => p + 1)}
              disabled={(page + 1) * limit >= total}
              className="px-3 py-1 rounded bg-surface-600 border border-line text-xs text-slate-400 disabled:opacity-30 hover:bg-surface-500 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
