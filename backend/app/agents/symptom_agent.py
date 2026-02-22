"""
Symptom Analysis AI Agent.
Takes patient-reported symptoms → identifies probable diagnoses (ICD-10) →
recommends procedures (CPT) → estimates bill → assigns triage urgency.
"""
import re
import logging
from typing import Any, Dict, List, Tuple
from datetime import datetime

from app.agents.base_agent import BaseRCMAgent, AgentTool

log = logging.getLogger("agent.symptom")

# ── Symptom → Diagnostic Knowledge Base ──────────────────────────────────────
# Each entry: keyword → {dx: [(icd10, description)], urgency, procs: [cpt_codes], flags}
SYMPTOM_KB: Dict[str, Dict] = {
    # Cardiovascular
    "chest pain": {
        "dx": [("I20.9", "Unstable angina"), ("R07.9", "Chest pain, unspecified")],
        "urgency": "emergency",
        "procs": ["99285", "93000", "71046", "82553"],
        "flags": ["prior_auth_risk", "high_cost"],
    },
    "palpitation": {
        "dx": [("R00.2", "Palpitations"), ("I49.9", "Cardiac arrhythmia")],
        "urgency": "urgent",
        "procs": ["93000", "99284", "93040"],
        "flags": [],
    },
    "shortness of breath": {
        "dx": [("J44.1", "COPD with acute exacerbation"), ("J18.9", "Unspecified pneumonia")],
        "urgency": "urgent",
        "procs": ["99284", "71046", "94640", "94010"],
        "flags": [],
    },
    "breathlessness": {
        "dx": [("J44.1", "COPD with acute exacerbation"), ("R06.00", "Dyspnoea")],
        "urgency": "urgent",
        "procs": ["99284", "71046", "94010"],
        "flags": [],
    },
    "hypertension": {
        "dx": [("I10", "Essential hypertension")],
        "urgency": "routine",
        "procs": ["99213", "93000", "80053"],
        "flags": [],
    },
    "high blood pressure": {
        "dx": [("I10", "Essential hypertension")],
        "urgency": "routine",
        "procs": ["99213", "93000"],
        "flags": [],
    },
    # Neurological
    "headache": {
        "dx": [("G43.909", "Migraine, unspecified"), ("R51", "Headache")],
        "urgency": "routine",
        "procs": ["99213", "70553"],
        "flags": [],
    },
    "migraine": {
        "dx": [("G43.909", "Migraine, unspecified")],
        "urgency": "routine",
        "procs": ["99214", "70553"],
        "flags": [],
    },
    "dizziness": {
        "dx": [("H81.10", "Benign paroxysmal vertigo"), ("R42", "Dizziness and giddiness")],
        "urgency": "routine",
        "procs": ["99213", "92540"],
        "flags": [],
    },
    "seizure": {
        "dx": [("G40.909", "Epilepsy, unspecified"), ("R56.9", "Unspecified convulsions")],
        "urgency": "emergency",
        "procs": ["99285", "70553", "95819", "80156"],
        "flags": ["prior_auth_risk"],
    },
    "stroke": {
        "dx": [("I63.9", "Cerebral infarction, unspecified")],
        "urgency": "emergency",
        "procs": ["99285", "70553", "93971"],
        "flags": ["prior_auth_risk", "high_cost"],
    },
    # Metabolic
    "diabetes": {
        "dx": [("E11.9", "Type 2 diabetes mellitus")],
        "urgency": "routine",
        "procs": ["99214", "83036", "82947", "83721"],
        "flags": [],
    },
    "blood sugar": {
        "dx": [("E11.9", "Type 2 diabetes mellitus"), ("R73.09", "Hyperglycaemia")],
        "urgency": "routine",
        "procs": ["99213", "82947", "83036"],
        "flags": [],
    },
    "fatigue": {
        "dx": [("R53.83", "Other fatigue"), ("D50.9", "Iron deficiency anaemia")],
        "urgency": "routine",
        "procs": ["99213", "85025", "80053"],
        "flags": [],
    },
    "weight loss": {
        "dx": [("R63.4", "Abnormal weight loss"), ("E41", "Nutritional marasmus")],
        "urgency": "routine",
        "procs": ["99214", "80053", "84443"],
        "flags": [],
    },
    # Gastrointestinal
    "abdominal pain": {
        "dx": [("R10.9", "Unspecified abdominal pain"), ("K35.80", "Acute appendicitis")],
        "urgency": "urgent",
        "procs": ["99284", "74177", "81001"],
        "flags": [],
    },
    "nausea": {
        "dx": [("R11.0", "Nausea"), ("K21.0", "GORD with oesophagitis")],
        "urgency": "routine",
        "procs": ["99213", "91132"],
        "flags": [],
    },
    "vomiting": {
        "dx": [("R11.10", "Vomiting, unspecified")],
        "urgency": "routine",
        "procs": ["99213"],
        "flags": [],
    },
    "diarrhoea": {
        "dx": [("K59.1", "Functional diarrhoea"), ("A09", "Gastroenteritis")],
        "urgency": "routine",
        "procs": ["99213", "87046"],
        "flags": [],
    },
    "diarrhea": {
        "dx": [("K59.1", "Functional diarrhoea"), ("A09", "Gastroenteritis")],
        "urgency": "routine",
        "procs": ["99213", "87046"],
        "flags": [],
    },
    # Respiratory
    "fever": {
        "dx": [("R50.9", "Fever, unspecified"), ("J06.9", "Acute upper respiratory infection")],
        "urgency": "routine",
        "procs": ["99213", "87880"],
        "flags": [],
    },
    "cough": {
        "dx": [("J06.9", "Acute upper respiratory infection"), ("J22", "Acute lower respiratory infection")],
        "urgency": "routine",
        "procs": ["99213", "71046"],
        "flags": [],
    },
    "pneumonia": {
        "dx": [("J18.9", "Unspecified pneumonia")],
        "urgency": "urgent",
        "procs": ["99284", "71046", "87481"],
        "flags": [],
    },
    # Musculoskeletal
    "back pain": {
        "dx": [("M54.5", "Low back pain")],
        "urgency": "routine",
        "procs": ["99213", "72148"],
        "flags": [],
    },
    "joint pain": {
        "dx": [("M25.50", "Pain in unspecified joint"), ("M06.9", "Rheumatoid arthritis")],
        "urgency": "routine",
        "procs": ["99213", "73721"],
        "flags": [],
    },
    "fracture": {
        "dx": [("S82.001A", "Fracture"), ("M84.552A", "Pathological fracture")],
        "urgency": "urgent",
        "procs": ["99284", "73600", "27814"],
        "flags": ["prior_auth_risk"],
    },
    # Mental health
    "anxiety": {
        "dx": [("F41.1", "Generalised anxiety disorder")],
        "urgency": "routine",
        "procs": ["99214", "96130"],
        "flags": [],
    },
    "depression": {
        "dx": [("F32.9", "Major depressive disorder"), ("F41.1", "Generalised anxiety disorder")],
        "urgency": "routine",
        "procs": ["99214", "96130", "96136"],
        "flags": [],
    },
    # Renal / Urological
    "kidney": {
        "dx": [("N18.3", "Chronic kidney disease stage 3")],
        "urgency": "routine",
        "procs": ["99214", "80053", "81001"],
        "flags": [],
    },
    "urinary": {
        "dx": [("N39.0", "Urinary tract infection"), ("R30.0", "Dysuria")],
        "urgency": "routine",
        "procs": ["99213", "81001", "87086"],
        "flags": [],
    },
    # General
    "pain": {
        "dx": [("R52", "Pain, unspecified")],
        "urgency": "routine",
        "procs": ["99213"],
        "flags": [],
    },
    "swelling": {
        "dx": [("R60.9", "Oedema, unspecified")],
        "urgency": "routine",
        "procs": ["99213", "76536"],
        "flags": [],
    },
    "rash": {
        "dx": [("L50.9", "Urticaria"), ("R21", "Rash")],
        "urgency": "routine",
        "procs": ["99213", "95004"],
        "flags": [],
    },
    "allergy": {
        "dx": [("J30.9", "Allergic rhinitis"), ("T78.40XA", "Allergy")],
        "urgency": "routine",
        "procs": ["99213", "95004"],
        "flags": [],
    },
}

# CPT charge lookup
CPT_CHARGES: Dict[str, Tuple[str, float]] = {
    "99213": ("Office visit - low complexity",        185.0),
    "99214": ("Office visit - moderate complexity",   285.0),
    "99215": ("Office visit - high complexity",       425.0),
    "99284": ("ED visit - moderate",                  520.0),
    "99285": ("ED visit - high severity",             780.0),
    "71046": ("Chest X-ray 2 views",                  320.0),
    "93000": ("Electrocardiogram",                    145.0),
    "93040": ("Rhythm ECG with interpretation",       120.0),
    "70553": ("MRI brain with contrast",             2800.0),
    "74177": ("CT abdomen & pelvis with contrast",   1850.0),
    "82553": ("Troponin",                              95.0),
    "83036": ("Hemoglobin A1c",                        55.0),
    "82947": ("Blood glucose",                         45.0),
    "83721": ("LDL cholesterol",                       55.0),
    "80053": ("Comprehensive metabolic panel",         85.0),
    "85025": ("CBC with differential",                 55.0),
    "84443": ("TSH",                                   75.0),
    "87880": ("Rapid strep test",                      35.0),
    "87046": ("Stool culture",                         65.0),
    "87086": ("Urine culture",                         55.0),
    "87481": ("Respiratory pathogen panel",           180.0),
    "81001": ("Urinalysis",                            35.0),
    "94640": ("Nebuliser treatment",                  125.0),
    "94010": ("Spirometry",                           145.0),
    "95819": ("EEG",                                  450.0),
    "80156": ("Carbamazepine level",                   65.0),
    "92540": ("Vestibular function test",             220.0),
    "91132": ("Endoscopy - upper GI",                 950.0),
    "96130": ("Psychological test admin",             220.0),
    "96136": ("Psychological test eval",              185.0),
    "72148": ("MRI lumbar spine",                    1600.0),
    "73721": ("MRI joint",                           1400.0),
    "73600": ("X-ray ankle",                           220.0),
    "27814": ("Open reduction ankle fracture",       4200.0),
    "95004": ("Allergy skin testing",                 185.0),
    "76536": ("Ultrasound head/neck",                 350.0),
    "93971": ("Extremity duplex scan",                480.0),
}

URGENCY_PRIORITY = {"emergency": 3, "urgent": 2, "routine": 1}


class SymptomAnalysisAgent(BaseRCMAgent):
    """
    AI Agent: Patient symptoms → ICD-10 diagnoses → CPT procedures → bill estimate.
    Also assigns triage urgency and flags prior-auth risks.
    """

    def __init__(self, db=None):
        super().__init__(
            name="SymptomAnalysisAgent",
            description="Symptom-to-diagnosis mapping with automatic billing code generation",
            db=db,
        )
        self.register_tool(AgentTool("parse_symptoms", "Extract symptom keywords from text", self._parse_symptoms))
        self.register_tool(AgentTool("map_to_diagnoses", "Map symptoms to ICD-10 codes", self._map_to_diagnoses))
        self.register_tool(AgentTool("recommend_procedures", "Recommend CPT codes and charges", self._recommend_procedures))
        self.register_tool(AgentTool("assess_triage", "Assess urgency / triage level", self._assess_triage))

    # ── Tool Implementations ──────────────────────────────────────────────────

    async def _parse_symptoms(self, text: str, tags: List[str] = None) -> List[str]:
        """Extract matched symptom keywords from free-text + tag list."""
        combined = (text or "").lower()
        if tags:
            combined += " " + " ".join(t.lower() for t in tags)
        matched = []
        for keyword in SYMPTOM_KB:
            if re.search(r"\b" + re.escape(keyword) + r"\b", combined):
                matched.append(keyword)
        # De-duplicate and sort by urgency descending
        matched = sorted(set(matched), key=lambda k: URGENCY_PRIORITY.get(SYMPTOM_KB[k]["urgency"], 1), reverse=True)
        return matched

    async def _map_to_diagnoses(self, symptoms: List[str]) -> List[Dict]:
        """Return deduplicated ICD-10 codes for matched symptoms."""
        seen = set()
        diagnoses = []
        for sym in symptoms:
            entry = SYMPTOM_KB.get(sym)
            if not entry:
                continue
            for code, desc in entry["dx"]:
                if code not in seen:
                    seen.add(code)
                    diagnoses.append({
                        "code": code,
                        "description": desc,
                        "type": "principal" if not diagnoses else "secondary",
                        "source_symptom": sym,
                    })
        return diagnoses

    async def _recommend_procedures(self, symptoms: List[str], diagnoses: List[Dict]) -> List[Dict]:
        """Return deduplicated CPT codes with charges."""
        seen_cpts = set()
        procs = []
        for sym in symptoms:
            entry = SYMPTOM_KB.get(sym)
            if not entry:
                continue
            for cpt in entry["procs"]:
                if cpt not in seen_cpts:
                    seen_cpts.add(cpt)
                    desc, charge = CPT_CHARGES.get(cpt, (f"CPT {cpt}", 150.0))
                    procs.append({"code": cpt, "description": desc, "charge": charge})
        # cap at 5 procedures to avoid inflated bills
        return procs[:5]

    async def _assess_triage(self, symptoms: List[str]) -> str:
        """Return the highest urgency level across matched symptoms."""
        if not symptoms:
            return "routine"
        best = max(
            (SYMPTOM_KB[s]["urgency"] for s in symptoms if s in SYMPTOM_KB),
            key=lambda u: URGENCY_PRIORITY.get(u, 1),
            default="routine",
        )
        return best

    # ── Main run ─────────────────────────────────────────────────────────────

    async def run(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        symptom_text: str = input_data.get("symptom_text", "")
        symptom_tags: List[str] = input_data.get("symptom_tags", [])
        patient_id: str = input_data.get("patient_id", "")

        insights: List[str] = []

        # Step 1 — parse
        matched_symptoms = await self.think_and_act(
            "Parsing symptom text and tags to identify known clinical keywords.",
            "parse_symptoms",
            text=symptom_text,
            tags=symptom_tags,
        )
        if not matched_symptoms:
            # Fallback: generic visit
            matched_symptoms = ["pain"]
        insights.append(f"Identified {len(matched_symptoms)} clinical symptom(s)")

        # Step 2 — diagnoses
        diagnoses = await self.think_and_act(
            "Mapping symptoms to ICD-10 diagnostic codes.",
            "map_to_diagnoses",
            symptoms=matched_symptoms,
        )
        insights.append(f"Mapped to {len(diagnoses)} probable diagnosis code(s)")

        # Step 3 — procedures
        procedures = await self.think_and_act(
            "Recommending CPT procedure codes based on diagnosis.",
            "recommend_procedures",
            symptoms=matched_symptoms,
            diagnoses=diagnoses,
        )

        # Step 4 — triage
        triage = await self.think_and_act(
            "Assessing triage urgency level from symptom severity.",
            "assess_triage",
            symptoms=matched_symptoms,
        )
        insights.append(f"Triage level: {triage.upper()}")

        # Aggregate flags
        all_flags = []
        for sym in matched_symptoms:
            all_flags.extend(SYMPTOM_KB.get(sym, {}).get("flags", []))
        all_flags = list(set(all_flags))

        total_billed = round(sum(p["charge"] for p in procedures), 2)

        confidence = round(
            min(0.95, 0.60 + len(matched_symptoms) * 0.07), 2
        )

        result = {
            "patient_id": patient_id,
            "matched_symptoms": matched_symptoms,
            "diagnoses": diagnoses,
            "procedures": procedures,
            "triage_level": triage,
            "estimated_bill": total_billed,
            "flags": all_flags,
            "prior_auth_risk": "prior_auth_risk" in all_flags,
            "high_cost": "high_cost" in all_flags,
            "confidence": confidence,
            "analyzed_at": datetime.utcnow().isoformat(),
        }

        high_cost_threshold = 2000
        if total_billed > high_cost_threshold:
            insights.append(f"⚠ High-cost visit — estimated ₹{total_billed:,.0f}")
        if "prior_auth_risk" in all_flags:
            insights.append("⚠ Prior authorisation likely required before admission")
        if triage == "emergency":
            insights.append("🚨 Emergency: patient should be seen immediately")

        self.logger.info(
            f"SymptomAgent [{patient_id}] — {triage.upper()} | "
            f"{len(diagnoses)} dx | {len(procedures)} procs | ₹{total_billed:,.0f}"
        )

        return self._build_response(
            success=True,
            data=result,
            insights=insights,
            confidence=confidence,
        )
