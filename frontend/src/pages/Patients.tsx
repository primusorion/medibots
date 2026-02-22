import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search, UserPlus, ChevronRight, CheckCircle, Clock, User, X, Loader2,
  Shield, FileText, Phone, Mail, MapPin, Calendar, Building2, CreditCard,
  AlertTriangle, Activity, Brain, Stethoscope, Zap, PlusCircle,
} from "lucide-react";
import { fetchPatients, createPatient, updatePatient, fetchPatientClaims, analyzeSymptoms, createClaimFromDiagnosis } from "@/lib/api";
import toast from "react-hot-toast";
import clsx from "clsx";

const PAYERS = [
  { id: "BCBS001", name: "Blue Cross Blue Shield" },
  { id: "UHC001", name: "UnitedHealthcare" },
  { id: "AETNA001", name: "Aetna" },
  { id: "CIGNA001", name: "Cigna" },
  { id: "MEDICARE001", name: "Medicare" },
  { id: "MEDICAID001", name: "Medicaid" },
];

const fmtCurrency = (v: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v ?? 0);

const CLAIM_STATUS_COLORS: Record<string, string> = {
  paid: "bg-green-500/10 text-green-400 border-green-500/20",
  submitted: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  pending: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  in_process: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  denied: "bg-red-500/10 text-red-400 border-red-500/20",
  appealed: "bg-purple-500/10 text-purple-400 border-purple-500/20",
  draft: "bg-slate-500/10 text-slate-400 border-slate-500/20",
  approved: "bg-green-500/10 text-green-400 border-green-500/20",
};

const TRIAGE_COLORS: Record<string, string> = {
  emergency: "bg-red-500/10 text-red-400 border-red-500/20",
  urgent:    "bg-orange-500/10 text-orange-400 border-orange-500/20",
  routine:   "bg-green-500/10 text-green-400 border-green-500/20",
};

const COMMON_SYMPTOMS = [
  "chest pain", "shortness of breath", "headache", "back pain",
  "fever", "fatigue", "dizziness", "nausea", "abdominal pain",
  "diabetes", "hypertension", "anxiety",
];

/* ── PatientDrawer ─────────────────────────────────────────── */
function PatientDrawer({ patient, onClose }: { patient: any; onClose: () => void }) {
  const qc = useQueryClient();
  const insurance = typeof patient.insurance?.[0] === "object" ? patient.insurance?.[0] : null;

  const { data: claimsData, isLoading: claimsLoading } = useQuery({
    queryKey: ["patient-claims", patient.mrn],
    queryFn: () => fetchPatientClaims(patient.mrn),
  });
  const claims: any[] = claimsData?.claims ?? [];
  const totalBilled = claims.reduce((s: number, c: any) => s + (c.total_billed ?? 0), 0);
  const totalPaid   = claims.reduce((s: number, c: any) => s + (c.total_paid   ?? 0), 0);

  const verifyMutation = useMutation({
    mutationFn: () => {
      const updatedIns = (patient.insurance ?? []).map((ins: any, i: number) =>
        i === 0 ? { ...ins, verified: true } : ins
      );
      return updatePatient(patient.mrn, { insurance: updatedIns });
    },
    onSuccess: () => { toast.success("Insurance verified!"); qc.invalidateQueries({ queryKey: ["patients"] }); onClose(); },
    onError: () => toast.error("Verification failed"),
  });

  const deactivateMutation = useMutation({
    mutationFn: () => updatePatient(patient.mrn, { is_active: false }),
    onSuccess: () => { toast.success("Patient deactivated"); qc.invalidateQueries({ queryKey: ["patients"] }); onClose(); },
    onError: () => toast.error("Failed to deactivate"),
  });

  // AI Diagnosis mutations
  const [drawerPatient, setDrawerPatient] = useState(patient);

  const analyzeMutation = useMutation({
    mutationFn: () => analyzeSymptoms(drawerPatient.mrn, drawerPatient.symptoms ?? []),
    onSuccess: (res) => {
      toast.success(`Analysis complete — ${res.triage_level?.toUpperCase() ?? "ROUTINE"} triage`);
      setDrawerPatient((p: any) => ({ ...p, triage_level: res.triage_level, ai_diagnosis: res }));
      qc.invalidateQueries({ queryKey: ["patients"] });
    },
    onError: () => toast.error("Symptom analysis failed"),
  });

  const createClaimMutation = useMutation({
    mutationFn: () => createClaimFromDiagnosis(drawerPatient.mrn),
    onSuccess: (res) => {
      toast.success(`Claim ${res.claim_number} created — $${res.total_billed?.toLocaleString()}`);
      qc.invalidateQueries({ queryKey: ["patient-claims", drawerPatient.mrn] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.detail ?? "Claim creation failed"),
  });

  const aiDx = drawerPatient.ai_diagnosis;
  const triage = drawerPatient.triage_level;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-black/70" onClick={onClose} />

      {/* Drawer */}
      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "spring", stiffness: 320, damping: 34 }}
        className="fixed right-0 top-0 h-full z-50 w-[480px] flex flex-col bg-[#0e1117] border-l border-white/10 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-line bg-surface-800 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-md bg-brand-600/30 flex items-center justify-center border border-brand-500/20">
              <User size={18} className="text-brand-300" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">{patient.first_name} {patient.last_name}</p>
              <p className="text-[11px] text-brand-400 font-mono">{patient.mrn}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors p-1">
            <X size={16} />
          </button>
        </div>

        {/* Stats bar */}
        <div className="grid grid-cols-3 divide-x divide-white/5 border-b border-white/5 flex-shrink-0">
          {[
            { label: "Claims", value: claims.length, icon: <FileText size={13} /> },
            { label: "Total Billed", value: fmtCurrency(totalBilled), icon: <CreditCard size={13} /> },
            { label: "Total Paid", value: fmtCurrency(totalPaid), icon: <Activity size={13} /> },
          ].map(({ label, value, icon }) => (
            <div key={label} className="flex flex-col items-center py-3 gap-1">
              <div className="text-slate-500">{icon}</div>
              <div className="text-sm font-bold text-white">{value}</div>
              <div className="text-[10px] text-slate-500">{label}</div>
            </div>
          ))}
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">

          {/* Personal Info */}
          <section>
            <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide mb-3">Personal Information</p>
            <div className="grid grid-cols-2 gap-3">
              {[
                { icon: <Calendar size={12} />, label: "Date of Birth", value: patient.date_of_birth },
                { icon: <User size={12} />,     label: "Gender",        value: patient.gender },
                { icon: <Phone size={12} />,    label: "Phone",         value: patient.phone },
                { icon: <Mail size={12} />,     label: "Email",         value: patient.email ?? "—" },
                { icon: <MapPin size={12} />,   label: "City",          value: patient.address?.city ?? "—" },
                { icon: <Building2 size={12} />,label: "Facility",      value: patient.facility ?? "—" },
              ].map(({ icon, label, value }) => (
                <div key={label} className="bg-surface-700 rounded-lg p-3 border border-line">
                  <div className="flex items-center gap-1.5 text-slate-500 mb-1">{icon}<span className="text-[10px] uppercase tracking-wide">{label}</span></div>
                  <div className="text-xs font-medium text-slate-200 truncate">{value}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Insurance */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide">Insurance</p>
              {insurance && !insurance.verified && (
                <button
                  onClick={() => verifyMutation.mutate()}
                  disabled={verifyMutation.isPending}
                  className="flex items-center gap-1 text-[11px] bg-green-500/10 text-green-400 border border-green-500/20 px-2.5 py-1 rounded-lg hover:bg-green-500/20 transition-colors disabled:opacity-50"
                >
                  {verifyMutation.isPending ? <Loader2 size={10} className="animate-spin" /> : <Shield size={10} />}
                  Verify Insurance
                </button>
              )}
              {insurance?.verified && (
                <span className="flex items-center gap-1 text-[11px] bg-green-500/10 text-green-400 border border-green-500/20 px-2.5 py-1 rounded-lg">
                  <CheckCircle size={10} /> Verified
                </span>
              )}
            </div>
            {insurance ? (
              <div className="bg-surface-700 rounded-lg border border-line p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">{insurance.payer_name}</span>
                  <span className="text-xs text-slate-400">{insurance.plan_name}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div><span className="text-slate-500">Member ID: </span><span className="text-slate-200">{insurance.member_id}</span></div>
                  <div><span className="text-slate-500">Group: </span><span className="text-slate-200">{insurance.group_number}</span></div>
                  <div><span className="text-slate-500">Copay: </span><span className="text-slate-200">{fmtCurrency(insurance.copay ?? 0)}</span></div>
                  <div><span className="text-slate-500">Deductible: </span><span className="text-slate-200">{fmtCurrency(insurance.deductible ?? 0)}</span></div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 bg-surface-800 rounded-lg border border-line p-4 text-center">No insurance on file</div>
            )}
          </section>

          {/* AI Diagnosis */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide flex items-center gap-1.5">
                <Brain size={11} /> AI Diagnosis
              </p>
              {triage && (
                <span className={clsx("text-[10px] font-bold px-2 py-0.5 rounded-lg border capitalize", TRIAGE_COLORS[triage] ?? TRIAGE_COLORS.routine)}>
                  {triage === "emergency" ? "🚨" : triage === "urgent" ? "⚠" : "✓"} {triage}
                </span>
              )}
            </div>

            {aiDx ? (
              <div className="space-y-3">
                {/* Diagnoses */}
                {aiDx.diagnoses && aiDx.diagnoses.length > 0 && (
                  <div className="bg-surface-700 rounded-lg border border-line p-4">
                    <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wide mb-2 flex items-center gap-1"><Stethoscope size={10} /> Probable Diagnoses</p>
                    <div className="space-y-1.5">
                      {aiDx.diagnoses.map((d: any) => (
                        <div key={d.code} className="flex items-start justify-between gap-2">
                          <span className="text-xs text-slate-200 flex-1">{d.description}</span>
                          <span className="font-mono text-[10px] text-brand-400 bg-brand-500/10 px-1.5 py-0.5 rounded flex-shrink-0">{d.code}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Procedures + Bill */}
                {aiDx.procedures && aiDx.procedures.length > 0 && (
                  <div className="bg-surface-700 rounded-lg border border-line p-4">
                    <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wide mb-2 flex items-center gap-1"><Zap size={10} /> Recommended Procedures</p>
                    <div className="space-y-1.5">
                      {aiDx.procedures.map((p: any) => (
                        <div key={p.code} className="flex items-center justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <span className="font-mono text-[10px] text-green-400">{p.code}</span>
                            <span className="text-[10px] text-slate-400 ml-2 truncate">{p.description}</span>
                          </div>
                          <span className="text-xs font-semibold text-white">₹{p.charge?.toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 pt-3 border-t border-white/5 flex items-center justify-between">
                      <span className="text-xs text-slate-400">Est. Total</span>
                      <span className="text-sm font-bold text-white">{fmtCurrency(aiDx.estimated_bill ?? 0)}</span>
                    </div>
                  </div>
                )}

                {/* Flags */}
                {aiDx.flags && aiDx.flags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {aiDx.flags.map((f: string) => (
                      <span key={f} className="text-[10px] bg-yellow-500/10 text-yellow-400 border border-yellow-500/20 px-2 py-0.5 rounded-lg">
                        ⚠ {f.replace(/_/g, " ")}
                      </span>
                    ))}
                  </div>
                )}

                {/* Create Claim Button */}
                <button
                  onClick={() => createClaimMutation.mutate()}
                  disabled={createClaimMutation.isPending}
                  className="w-full flex items-center justify-center gap-2 text-xs bg-brand-500/10 text-brand-400 border border-brand-500/20 px-4 py-2.5 rounded-xl hover:bg-brand-500/20 transition-colors disabled:opacity-50"
                >
                  {createClaimMutation.isPending ? <Loader2 size={11} className="animate-spin" /> : <PlusCircle size={11} />}
                  Create Claim from Diagnosis
                </button>
              </div>
            ) : (
              <div className="bg-surface-800 rounded-lg border border-line p-4 flex flex-col items-center gap-3">
                {(drawerPatient.symptoms ?? []).length > 0 ? (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      {(drawerPatient.symptoms as string[]).map((s: string) => (
                        <span key={s} className="text-[10px] bg-surface-600 text-slate-300 border border-line px-2 py-0.5 rounded capitalize">{s}</span>
                      ))}
                    </div>
                    <button
                      onClick={() => analyzeMutation.mutate()}
                      disabled={analyzeMutation.isPending}
                      className="flex items-center gap-2 text-xs bg-purple-500/10 text-purple-400 border border-purple-500/20 px-4 py-2 rounded-xl hover:bg-purple-500/20 transition-colors disabled:opacity-50"
                    >
                      {analyzeMutation.isPending ? <Loader2 size={11} className="animate-spin" /> : <Brain size={11} />}
                      {analyzeMutation.isPending ? "Analysing…" : "Run AI Symptom Analysis"}
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-slate-500 text-center">No symptoms recorded. Register patient with symptoms to enable AI diagnosis.</p>
                )}
              </div>
            )}
          </section>

          {/* Claims History */}
          <section>
            <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide mb-3">Claims History</p>
            {claimsLoading ? (
              <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-12 bg-surface-700 rounded-lg animate-pulse" />)}</div>
            ) : claims.length === 0 ? (
              <div className="text-xs text-slate-500 bg-surface-800 rounded-lg border border-line p-4 text-center">No claims found</div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {claims.map((c: any) => {
                  const risk = c.ai_analysis?.denial_probability ?? c.denial_risk_score ?? 0;
                  const statusKey = c.status ?? "draft";
                  return (
                    <div key={c.claim_number} className="flex items-center gap-3 bg-surface-700 rounded-lg border border-line px-3 py-2.5">
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-mono text-brand-400 truncate">{c.claim_number}</p>
                        <p className="text-[10px] text-slate-500">{c.service_date_from?.slice(0, 10) ?? "—"} · {fmtCurrency(c.total_billed ?? 0)}</p>
                      </div>
                      <span className={clsx("text-[10px] font-medium px-2 py-0.5 rounded-lg border capitalize", CLAIM_STATUS_COLORS[statusKey] ?? CLAIM_STATUS_COLORS.draft)}>
                        {statusKey}
                      </span>
                      {risk > 0 && (
                        <span className={clsx("text-[10px] font-medium", risk > 0.6 ? "text-red-400" : risk > 0.3 ? "text-yellow-400" : "text-green-400")}>
                          {(risk * 100).toFixed(0)}%
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 px-5 py-4 border-t border-white/5 flex-shrink-0">
          <button
            onClick={() => deactivateMutation.mutate()}
            disabled={deactivateMutation.isPending || patient.is_active === false}
            className="flex items-center gap-1.5 text-xs bg-red-500/10 text-red-400 border border-red-500/20 px-3 py-2 rounded-lg hover:bg-red-500/20 transition-colors disabled:opacity-50"
          >
            {deactivateMutation.isPending ? <Loader2 size={11} className="animate-spin" /> : <AlertTriangle size={11} />}
            {patient.is_active === false ? "Deactivated" : "Deactivate"}
          </button>
          <button onClick={onClose} className="flex-1 py-2 text-xs bg-surface-600 border border-line text-slate-300 rounded-md hover:bg-surface-500 transition-colors">
            Close
          </button>
        </div>
      </motion.div>
    </>
  );
}

/* ── RegisterPatientModal ──────────────────────────────────── */
function RegisterPatientModal({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [form, setForm] = useState({
    first_name: "", last_name: "", date_of_birth: "", gender: "Male",
    phone: "", email: "", ssn_last4: "",
    street: "", city: "", state: "", zip_code: "",
    payer_id: "UHC001", plan_name: "PPO Gold", group_number: "GRP00001",
    member_id: "", copay: "30", deductible: "1500",
    primary_provider: "Dr. Sarah Mitchell", facility: "City Medical Center",
  });
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [customSymptom, setCustomSymptom] = useState("");

  const toggleSymptom = (s: string) =>
    setSelectedSymptoms((prev) => prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]);

  const addCustomSymptom = () => {
    const trimmed = customSymptom.trim().toLowerCase();
    if (trimmed && !selectedSymptoms.includes(trimmed)) {
      setSelectedSymptoms((p) => [...p, trimmed]);
    }
    setCustomSymptom("");
  };

  const mutation = useMutation({
    mutationFn: () => {
      const payer = PAYERS.find((p) => p.id === form.payer_id)!;
      return createPatient({
        first_name: form.first_name, last_name: form.last_name,
        date_of_birth: form.date_of_birth, gender: form.gender,
        phone: form.phone, email: form.email || undefined,
        ssn_last4: form.ssn_last4 || "0000",
        address: { street: form.street, city: form.city, state: form.state, zip_code: form.zip_code, country: "IN" },
        insurance: form.member_id ? [{
          payer_name: payer.name, payer_id: payer.id,
          plan_name: form.plan_name, group_number: form.group_number,
          member_id: form.member_id, insurance_type: "primary",
          copay: Number(form.copay), deductible: Number(form.deductible),
          deductible_met: 0, out_of_pocket_max: 5000, out_of_pocket_met: 0,
          effective_date: new Date().toISOString().slice(0, 10), verified: false,
        }] : [],
        primary_provider: form.primary_provider, facility: form.facility,
        symptoms: selectedSymptoms,
      });
    },
    onSuccess: (data) => {
      toast.success(`Patient registered! MRN: ${data.mrn}`);
      qc.invalidateQueries({ queryKey: ["patients"] });
      onClose();
    },
    onError: (e: any) => toast.error(e?.response?.data?.detail ?? "Registration failed"),
  });

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleSubmit = (e: React.FormEvent) => { e.preventDefault(); mutation.mutate(); };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="relative card w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <h2 className="text-sm font-bold text-white">Register New Patient</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors"><X size={16} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Personal */}
          <div>
            <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide mb-3">Personal Information</p>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="form-label">First Name *</label><input required className="input-field w-full text-sm" value={form.first_name} onChange={set("first_name")} placeholder="Aarav" /></div>
              <div><label className="form-label">Last Name *</label><input required className="input-field w-full text-sm" value={form.last_name} onChange={set("last_name")} placeholder="Sharma" /></div>
              <div><label className="form-label">Date of Birth *</label><input required type="date" className="input-field w-full text-sm" value={form.date_of_birth} onChange={set("date_of_birth")} /></div>
              <div><label className="form-label">Gender</label>
                <select className="input-field w-full text-sm" value={form.gender} onChange={set("gender")}>
                  {["Male","Female","Other"].map(g => <option key={g}>{g}</option>)}
                </select>
              </div>
              <div><label className="form-label">Phone *</label><input required className="input-field w-full text-sm" value={form.phone} onChange={set("phone")} placeholder="+91 98765 43210" /></div>
              <div><label className="form-label">Email</label><input type="email" className="input-field w-full text-sm" value={form.email} onChange={set("email")} placeholder="patient@email.com" /></div>
            </div>
          </div>

          {/* Address */}
          <div>
            <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide mb-3">Address</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><label className="form-label">Street</label><input className="input-field w-full text-sm" value={form.street} onChange={set("street")} placeholder="123 MG Road" /></div>
              <div><label className="form-label">City *</label><input required className="input-field w-full text-sm" value={form.city} onChange={set("city")} placeholder="Mumbai" /></div>
              <div><label className="form-label">State</label><input className="input-field w-full text-sm" value={form.state} onChange={set("state")} placeholder="MH" /></div>
              <div><label className="form-label">PIN Code</label><input className="input-field w-full text-sm" value={form.zip_code} onChange={set("zip_code")} placeholder="400001" /></div>
            </div>
          </div>

          {/* Insurance */}
          <div>
            <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide mb-3">Insurance (optional)</p>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="form-label">Payer</label>
                <select className="input-field w-full text-sm" value={form.payer_id} onChange={set("payer_id")}>
                  {PAYERS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div><label className="form-label">Member ID</label><input className="input-field w-full text-sm" value={form.member_id} onChange={set("member_id")} placeholder="MBR123456" /></div>
              <div><label className="form-label">Copay (₹)</label><input type="number" className="input-field w-full text-sm" value={form.copay} onChange={set("copay")} /></div>
              <div><label className="form-label">Deductible (₹)</label><input type="number" className="input-field w-full text-sm" value={form.deductible} onChange={set("deductible")} /></div>
            </div>
          </div>

          {/* Symptoms */}
          <div>
            <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide mb-3 flex items-center gap-1.5">
              <Stethoscope size={10} /> Presenting Symptoms (optional)
            </p>
            <div className="flex flex-wrap gap-2 mb-3">
              {COMMON_SYMPTOMS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleSymptom(s)}
                  className={clsx(
                    "text-[11px] px-2.5 py-1 rounded-lg border transition-colors capitalize",
                    selectedSymptoms.includes(s)
                      ? "bg-brand-500/20 text-brand-300 border-brand-500/40"
                      : "bg-surface-600 text-slate-400 border-line hover:bg-surface-500"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                className="input-field flex-1 text-sm"
                placeholder="Add custom symptom…"
                value={customSymptom}
                onChange={(e) => setCustomSymptom(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustomSymptom(); } }}
              />
              <button type="button" onClick={addCustomSymptom} className="px-3 py-1.5 text-xs bg-surface-600 text-slate-300 rounded-md hover:bg-surface-500 transition-colors border border-line">
                Add
              </button>
            </div>
            {selectedSymptoms.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2">
                {selectedSymptoms.map((s) => (
                  <span key={s} className="inline-flex items-center gap-1 text-[10px] bg-brand-500/10 text-brand-400 border border-brand-500/20 px-2 py-0.5 rounded-lg capitalize">
                    {s}
                    <button type="button" onClick={() => toggleSymptom(s)} className="text-brand-600 hover:text-brand-300"><X size={9} /></button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Provider */}
          <div>
            <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide mb-3">Provider</p>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="form-label">Primary Provider</label><input className="input-field w-full text-sm" value={form.primary_provider} onChange={set("primary_provider")} /></div>
              <div><label className="form-label">Facility</label><input className="input-field w-full text-sm" value={form.facility} onChange={set("facility")} /></div>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-ghost flex-1 text-sm py-2.5">Cancel</button>
            <button type="submit" disabled={mutation.isPending} className="btn-primary flex-1 text-sm py-2.5 flex items-center justify-center gap-2">
              {mutation.isPending ? <><Loader2 size={13} className="animate-spin" /> Registering...</> : <><UserPlus size={13} /> Register Patient</>}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

export default function Patients() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<any>(null);
  const limit = 20;

  const queryParams: Record<string, string | number> = { skip: page * limit, limit };
  if (search) queryParams.search = search;

  const { data, isLoading } = useQuery({
    queryKey: ["patients", queryParams],
    queryFn: () => fetchPatients(queryParams),
  });

  const patients = data?.patients ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="dot-grid min-h-full">
      {showModal && <RegisterPatientModal onClose={() => setShowModal(false)} />}
      <AnimatePresence>
        {selectedPatient && <PatientDrawer patient={selectedPatient} onClose={() => setSelectedPatient(null)} />}
      </AnimatePresence>

      <div className="px-8 py-6" style={{ borderBottom: "1px solid #1a1d25", background: "linear-gradient(180deg,#131720 0%,transparent 100%)" }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-[22px] font-black text-white tracking-tight leading-none mb-1">Patient Registry</h1>
            <p className="text-[13px] text-slate-500">{total.toLocaleString()} patients · AI-powered clinical intelligence</p>
          </div>
          <button onClick={() => setShowModal(true)} className="btn-primary flex items-center gap-2">
            <UserPlus size={14} /> Register Patient
          </button>
        </div>
      </div>

      <div className="px-8 py-6 space-y-4">
      <div className="relative max-w-sm">
        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input
          className="input-field pl-9 text-sm py-2"
          placeholder="Search by name or MRN..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
        />
      </div>

      <div className="grid grid-cols-1 gap-3">
        {isLoading
          ? Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-20 bg-surface-700 rounded-lg animate-pulse" />
            ))
          : patients.map((p: any, i: number) => {
              const insurance = typeof p.insurance?.[0] === "object" ? p.insurance?.[0] : null;
              const verified = insurance?.verified;
              return (
                <motion.div
                  key={p.mrn}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.03 }}
                  className="rounded-xl p-4 flex items-center gap-4 cursor-pointer group transition-all duration-200 hover:border-emerald-500/20"
                  style={{ background: "linear-gradient(145deg,#141820,#0f1117)", border: "1px solid #1e2230" }}
                  onClick={() => setSelectedPatient(p)}
                >
                  <div className="w-10 h-10 rounded-md bg-brand-600/30 flex items-center justify-center flex-shrink-0 border border-brand-500/20">
                    <User size={16} className="text-brand-300" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{p.first_name} {p.last_name}</span>
                      <span className="font-mono text-[10px] text-brand-400 bg-brand-500/10 px-1.5 py-0.5 rounded">{p.mrn}</span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                      <span>DOB: {p.date_of_birth}</span>
                      <span>•</span>
                      <span>{p.gender}</span>
                      <span>•</span>
                      <span>{p.facility}</span>
                    </div>
                  </div>
                  <div className="text-right mr-4">
                    <div className="text-xs font-medium text-white">{insurance?.payer_name ?? "No Insurance"}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{insurance?.plan_name ?? "—"}</div>
                  </div>
                  <div className={clsx("flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border",
                    verified ? "bg-green-500/10 text-green-400 border-green-500/20" : "bg-yellow-500/10 text-yellow-400 border-yellow-500/20"
                  )}>
                    {verified ? <CheckCircle size={11} /> : <Clock size={11} />}
                    {verified ? "Verified" : "Pending"}
                  </div>
                  {p.triage_level && (
                    <span className={clsx("text-[10px] font-bold px-2 py-1 rounded-lg border capitalize", TRIAGE_COLORS[p.triage_level] ?? TRIAGE_COLORS.routine)}>
                      {p.triage_level === "emergency" ? "🚨" : p.triage_level === "urgent" ? "⚠" : "✓"} {p.triage_level}
                    </span>
                  )}
                  <ChevronRight size={14} className="text-slate-600 group-hover:text-slate-300 flex-shrink-0 transition-colors" />
                </motion.div>
              );
            })}
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500">
          Showing {page * limit + 1}–{Math.min((page + 1) * limit, total)} of {total}
        </span>
        <div className="flex gap-2">
          <button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0}
            className="px-3 py-1 rounded bg-surface-600 border border-line text-xs text-slate-400 disabled:opacity-30 hover:bg-surface-500 transition-colors">
            Previous
          </button>
          <button onClick={() => setPage((p) => p + 1)} disabled={(page + 1) * limit >= total}
            className="px-3 py-1 rounded bg-surface-600 border border-line text-xs text-slate-400 disabled:opacity-30 hover:bg-surface-500 transition-colors">
            Next
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}




