import { Page } from "@playwright/test";

// ── Mock payloads ─────────────────────────────────────────────────────────

// Dashboard API returns a nested structure matching fetchDashboard()
export const MOCK_DASHBOARD = {
  claims: {
    total: 8430,
    paid: 6100,
    pending: 1720,
    denied: 610,
    denial_rate: 4.8,
    clean_claim_rate: 91.5,
  },
  financial: {
    total_collected: 2_355_000,
    total_billed: 2_500_000,
    collection_rate: 94.2,
    avg_days_in_ar: 22.3,
  },
  rpa: {
    tasks_completed_today: 312,
    hours_saved: 48,
    automation_rate: 88.0,
    tasks_running: 8,
  },
  ai_insights: {
    denials_prevented: 210,
    revenue_recovered: 420_000,
    coding_accuracy: 96.7,
    prior_auth_approval_rate: 89.2,
  },
};

// Analytics.tsx reads: total_billed, total_paid from revenue trend
export const MOCK_REVENUE_TREND = Array.from({ length: 30 }, (_, i) => ({
  date: `2026-01-${String(i + 1).padStart(2, "0")}`,
  total_billed: 80_000 + Math.random() * 40_000,
  total_paid: 70_000 + Math.random() * 30_000,
  claims: 200 + Math.floor(Math.random() * 80),
}));

// Analytics.tsx reads: payer_name, total_claims, collection_rate
export const MOCK_PAYER_PERF = [
  { payer_name: "Blue Cross Blue Shield", total_claims: 2100, collection_rate: 94.3, denial_rate: 5.7 },
  { payer_name: "UnitedHealthcare",       total_claims: 1850, collection_rate: 88.7, denial_rate: 7.6 },
  { payer_name: "Aetna",                  total_claims: 1430, collection_rate: 92.1, denial_rate: 5.6 },
  { payer_name: "Medicare",               total_claims: 1680, collection_rate: 96.4, denial_rate: 3.6 },
];

export const MOCK_PATIENTS = {
  patients: [
    { mrn: "MRN-001", first_name: "Alice", last_name: "Johnson", date_of_birth: "1975-03-12", gender: "F", insurance_provider: "Blue Cross", triage_level: "moderate", symptoms: ["chest pain", "fatigue"] },
    { mrn: "MRN-002", first_name: "Bob",   last_name: "Williams", date_of_birth: "1960-07-22", gender: "M", insurance_provider: "Medicare",    triage_level: "high",     symptoms: ["shortness of breath"] },
    { mrn: "MRN-003", first_name: "Carol", last_name: "Smith",    date_of_birth: "1988-11-30", gender: "F", insurance_provider: "Aetna",        triage_level: "low",      symptoms: ["headache"] },
  ],
  total: 3,
  page: 1,
  page_size: 20,
};

// Claims table shows patient_id/mrn (not full name); include both for safety
export const MOCK_CLAIMS = {
  claims: [
    { claim_number: "CLM-0001", patient_id: "MRN-001", patient_mrn: "MRN-001", status: "paid",    total_billed: 4500, total_paid: 4200, payer_name: "Blue Cross",  service_date: "2026-01-15" },
    { claim_number: "CLM-0002", patient_id: "MRN-002", patient_mrn: "MRN-002", status: "pending", total_billed: 2850, total_paid: 0,    payer_name: "Medicare",    service_date: "2026-01-16" },
    { claim_number: "CLM-0003", patient_id: "MRN-003", patient_mrn: "MRN-003", status: "denied",  total_billed: 1850, total_paid: 0,    payer_name: "Aetna",       service_date: "2026-01-17" },
  ],
  total: 3,
  page: 1,
  page_size: 20,
};

export const MOCK_CLAIMS_SUMMARY = {
  total_claims: 8430,
  paid: 6100,
  pending: 1720,
  denied: 610,
  total_billed: 2_500_000,
  total_collected: 2_355_000,
};

// Agent insights structure matches what AIAgents.tsx actually reads
export const MOCK_AGENT_INSIGHTS = {
  total_scored: 8430,
  risk_distribution: [
    { label: "Low",    count: 6200, color: "#10b981" },
    { label: "Medium", count: 1800, color: "#f59e0b" },
    { label: "High",   count: 430,  color: "#ef4444" },
  ],
  high_risk_claims: [
    { claim_number: "CLM-0003", patient_id: "MRN-003", denial_probability: 0.78, coding_confidence: 0.81, risk_factors: ["coding_error"], recommendation: "Review coding", status: "denied" },
    { claim_number: "CLM-0010", patient_id: "MRN-010", denial_probability: 0.65, coding_confidence: 0.88, risk_factors: ["prior_auth"],   recommendation: "Verify auth",  status: "pending" },
  ],
  top_risk_factors: [
    { factor: "Coding Error", count: 210 },
    { factor: "Prior Auth",   count: 145 },
  ],
  coding: { avg_confidence: 96.7, claims_coded: 8100 },
  eligibility: { rate: 91.4, verified: 7680, total: 8430 },
  prior_auth: { pass_rate: 89.2, required: 1240 },
};

// RPA engine stats match what RPAMonitor.tsx reads from fetchEngineStats()
export const MOCK_ENGINE_STATS = {
  engine_running: true,
  workers: 4,
  queue_size: 12,
  running_tasks: 8,
  registered_bots: ["EligibilityBot", "ClaimScrubber", "DenialPredictor", "PriorAuthBot"],
};

// RPA stats match what RPAMonitor.tsx reads from fetchRPAStats() (by_type / by_status)
export const MOCK_RPA_STATS = {
  by_type: [
    { type: "eligibility_check",  count: 430 },
    { type: "claim_submission",    count: 320 },
    { type: "denial_appeal",       count: 185 },
    { type: "prior_auth_request",  count: 145 },
  ],
  by_status: [
    { status: "completed", count: 1080, avg_duration_seconds: 4.2 },
    { status: "running",   count: 8,    avg_duration_seconds: 2.1 },
    { status: "failed",    count: 22,   avg_duration_seconds: 0.0 },
    { status: "queued",    count: 90,   avg_duration_seconds: 0.0 },
  ],
};

// Analytics.tsx reads: bucket, total_amount
export const MOCK_AR_AGING = [
  { bucket: "0-30 days",  total_amount: 420_000, claims: 980 },
  { bucket: "31-60 days", total_amount: 180_000, claims: 420 },
  { bucket: "61-90 days", total_amount: 85_000,  claims: 195 },
  { bucket: "90+ days",   total_amount: 42_000,  claims: 98  },
];

// Analytics.tsx reads: denials?.top_denial_codes (wrapped object, not bare array)
export const MOCK_DENIAL_ANALYSIS = {
  top_denial_codes: [
    { reason: "Medical Necessity",  count: 210, cost: 42_000 },
    { reason: "Prior Auth Missing", count: 145, cost: 29_000 },
    { reason: "Coding Error",       count: 98,  cost: 19_600 },
    { reason: "Eligibility",        count: 75,  cost: 15_000 },
    { reason: "Timely Filing",      count: 82,  cost: 16_400 },
  ],
};

// ── Route mock setup ─────────────────────────────────────────────────────
// Important: Playwright resolves routes in LIFO order (last registered wins).
// Register general globs first, specific paths last, so specifics take priority.

export async function mockAllRoutes(page: Page) {
  // General catch-alls first (lowest priority)
  await page.route("**/api/v1/rpa/**",             (r) => r.fulfill({ json: { tasks: [], total: 0 } }));
  await page.route("**/api/v1/claims/**",           (r) => r.fulfill({ json: MOCK_CLAIMS }));
  await page.route("**/api/v1/patients/**",         (r) => r.fulfill({ json: MOCK_PATIENTS }));
  await page.route("**/api/v1/patients",            (r) => r.fulfill({ json: MOCK_PATIENTS }));
  await page.route("**/api/v1/automation/**",       (r) => r.fulfill({ json: { events: [] } }));

  // Specific routes last (highest priority)
  await page.route("**/api/v1/analytics/dashboard",        (r) => r.fulfill({ json: MOCK_DASHBOARD }));
  await page.route("**/api/v1/analytics/revenue-trend**",  (r) => r.fulfill({ json: MOCK_REVENUE_TREND }));
  await page.route("**/api/v1/analytics/payer-performance",(r) => r.fulfill({ json: MOCK_PAYER_PERF }));
  await page.route("**/api/v1/analytics/denial-analysis",  (r) => r.fulfill({ json: MOCK_DENIAL_ANALYSIS }));
  await page.route("**/api/v1/analytics/ar-aging",         (r) => r.fulfill({ json: MOCK_AR_AGING }));
  await page.route("**/api/v1/analytics/agent-insights",   (r) => r.fulfill({ json: MOCK_AGENT_INSIGHTS }));
  await page.route("**/api/v1/claims/stats/summary",       (r) => r.fulfill({ json: MOCK_CLAIMS_SUMMARY }));
  await page.route("**/api/v1/rpa/stats/summary",          (r) => r.fulfill({ json: MOCK_RPA_STATS }));
  await page.route("**/api/v1/rpa/engine/stats",           (r) => r.fulfill({ json: MOCK_ENGINE_STATS }));
  await page.route("**/api/v1/rpa/tasks",                  (r) => r.fulfill({ json: { tasks: [], total: 0 } }));
}
