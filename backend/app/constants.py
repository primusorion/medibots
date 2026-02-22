"""
Shared reference data for MediFlow RCM.
Used by the automation pipeline, seed script, and any agent that needs
standardised payer/provider/clinical lookup tables.
"""

PAYERS = [
    {"id": "BCBS001",    "name": "Blue Cross Blue Shield"},
    {"id": "UHC001",     "name": "UnitedHealthcare"},
    {"id": "AETNA001",   "name": "Aetna"},
    {"id": "CIGNA001",   "name": "Cigna"},
    {"id": "MEDICARE001","name": "Medicare"},
    {"id": "MEDICAID001","name": "Medicaid"},
]

PROVIDERS = [
    "Dr. Sarah Mitchell",
    "Dr. James Rodriguez",
    "Dr. Emily Chen",
    "Dr. Michael Thompson",
    "Dr. Priya Patel",
]

FACILITIES = [
    "City Medical Center",
    "Regional Health System",
    "Community Hospital",
    "Specialty Care Clinic",
]

# 'description' is the canonical long form used in claim documents.
DIAGNOSES = [
    {"code": "E11.9",  "description": "Type 2 diabetes mellitus without complications"},
    {"code": "I10",    "description": "Essential hypertension"},
    {"code": "J44.1",  "description": "COPD with acute exacerbation"},
    {"code": "M54.5",  "description": "Low back pain"},
    {"code": "F41.1",  "description": "Generalized anxiety disorder"},
    {"code": "I25.10", "description": "Atherosclerotic heart disease"},
    {"code": "J18.9",  "description": "Unspecified pneumonia"},
    {"code": "N18.3",  "description": "Chronic kidney disease, stage 3"},
    {"code": "I21.9",  "description": "Acute myocardial infarction"},
    {"code": "G35",    "description": "Multiple sclerosis"},
]

# 'desc' is the short label used inside procedure_codes sub-documents.
PROCEDURES = [
    {"code": "99213", "desc": "Office visit – low complexity",      "charge": 185.0},
    {"code": "99214", "desc": "Office visit – moderate complexity", "charge": 285.0},
    {"code": "99215", "desc": "Office visit – high complexity",     "charge": 425.0},
    {"code": "71046", "desc": "Chest X-ray 2 views",               "charge": 320.0},
    {"code": "93000", "desc": "Electrocardiogram",                 "charge": 145.0},
    {"code": "70553", "desc": "MRI brain with contrast",           "charge": 2800.0},
    {"code": "45378", "desc": "Colonoscopy",                       "charge": 1850.0},
    {"code": "92928", "desc": "Coronary stent placement",          "charge": 12000.0},
    {"code": "27447", "desc": "Total knee replacement",            "charge": 18500.0},
]

SYMPTOM_SCENARIOS = [
    ["chest pain", "shortness of breath"],
    ["diabetes", "fatigue", "weight loss"],
    ["hypertension", "headache", "dizziness"],
    ["back pain", "joint pain"],
    ["fever", "cough", "shortness of breath"],
    ["anxiety", "fatigue", "headache"],
    ["abdominal pain", "nausea", "vomiting"],
    ["dizziness", "headache"],
    ["chest pain", "palpitation"],
    ["fatigue", "dizziness"],
    ["fever", "cough"],
    ["diabetes", "hypertension"],
    ["back pain", "fatigue"],
    ["nausea", "abdominal pain"],
    ["anxiety", "depression"],
    ["shortness of breath", "cough", "fever"],
    ["headache", "migraine"],
    ["urinary", "fever"],
    ["rash", "allergy"],
    ["joint pain", "swelling"],
]

# Canonical denial reason labels used in analytics grouping.
DENIAL_REASONS = [
    "medical_necessity",
    "coding_error",
    "prior_auth_required",
    "eligibility_issue",
    "timely_filing",
    "documentation_incomplete",
]
