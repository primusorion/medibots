import axios from "axios";

const BASE_URL = import.meta.env.VITE_API_URL || "/api/v1";

export const api = axios.create({
  baseURL: BASE_URL,
  timeout: 30_000,
  headers: { "Content-Type": "application/json" },
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    console.error("API Error:", err.response?.data || err.message);
    return Promise.reject(err);
  }
);

// ── Analytics ──────────────────────────────────────────────────────────────
export const fetchDashboard = () => api.get("/analytics/dashboard").then((r) => r.data);
export const fetchRevenueTrend = (days = 30) => api.get(`/analytics/revenue-trend?days=${days}`).then((r) => r.data);
export const fetchPayerPerformance = () => api.get("/analytics/payer-performance").then((r) => r.data);
export const fetchDenialAnalysis = () => api.get("/analytics/denial-analysis").then((r) => r.data);
export const fetchARaging = () => api.get("/analytics/ar-aging").then((r) => r.data);
export const fetchAgentInsights = () => api.get("/analytics/agent-insights").then((r) => r.data);

// ── Patients ───────────────────────────────────────────────────────────────
export const fetchPatients = (params?: Record<string, string | number>) =>
  api.get("/patients/", { params }).then((r) => r.data);
export const fetchPatient = (mrn: string) => api.get(`/patients/${mrn}`).then((r) => r.data);
export const createPatient = (payload: unknown) => api.post("/patients/", payload).then((r) => r.data);
export const updatePatient = (mrn: string, payload: unknown) => api.put(`/patients/${mrn}`, payload).then((r) => r.data);
export const fetchPatientClaims = (mrn: string) => api.get(`/patients/${mrn}/claims`).then((r) => r.data);
export const analyzeSymptoms = (mrn: string, symptoms: string[], symptomText = "") =>
  api.post(`/patients/${mrn}/analyze-symptoms`, { symptoms, symptom_text: symptomText }).then((r) => r.data);
export const createClaimFromDiagnosis = (mrn: string) =>
  api.post(`/patients/${mrn}/create-claim-from-diagnosis`).then((r) => r.data);

// ── Claims ─────────────────────────────────────────────────────────────────
export const fetchClaims = (params?: Record<string, string | number>) =>
  api.get("/claims/", { params }).then((r) => r.data);
export const fetchClaim = (claimNumber: string) => api.get(`/claims/${claimNumber}`).then((r) => r.data);
export const createClaim = (payload: unknown) => api.post("/claims/", payload).then((r) => r.data);
export const submitClaim = (claimNumber: string) => api.post(`/claims/${claimNumber}/submit`).then((r) => r.data);
export const updateClaim = (claimNumber: string, payload: unknown) => api.put(`/claims/${claimNumber}`, payload).then((r) => r.data);
export const appealClaim = (claimNumber: string, reason: string) =>
  api.post(`/claims/${claimNumber}/appeal?appeal_reason=${encodeURIComponent(reason)}`).then((r) => r.data);
export const fetchClaimsSummary = () => api.get("/claims/stats/summary").then((r) => r.data);

// ── RPA ────────────────────────────────────────────────────────────────────
export const fetchRPATasks = (params?: Record<string, string | number>) =>
  api.get("/rpa/tasks", { params }).then((r) => r.data);
export const fetchRPAStats = () => api.get("/rpa/stats/summary").then((r) => r.data);
export const fetchEngineStats = () => api.get("/rpa/engine/stats").then((r) => r.data);

// ── Automation ─────────────────────────────────────────────────────────────
export const fetchAutomationFeed = (since = 0) =>
  api.get(`/automation/feed?since=${since}`).then((r) => r.data);
export const fetchAutomationRuns = (limit = 20) =>
  api.get(`/automation/runs?limit=${limit}`).then((r) => r.data);
export const triggerAutomation = (batchSize = 100) =>
  api.post(`/automation/trigger?batch_size=${batchSize}`).then((r) => r.data);
export const fetchAutomationStatus = () =>
  api.get("/automation/status").then((r) => r.data);

// ── Payments ───────────────────────────────────────────────────────────────
export const fetchPayments = (params?: Record<string, string | number>) =>
  api.get("/payments/", { params }).then((r) => r.data);
export const fetchPayment = (paymentId: string) =>
  api.get(`/payments/${paymentId}`).then((r) => r.data);
