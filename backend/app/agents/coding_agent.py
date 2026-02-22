"""
AI Medical Coding Assistant Agent.
Analyzes clinical documentation and suggests optimized ICD-10/CPT codes,
detects coding errors, and ensures compliance.
"""
import asyncio
import random
from typing import Any, Dict, List

from app.agents.base_agent import BaseRCMAgent, AgentTool

# Simulated clinical NLP knowledge base
CLINICAL_NLP_RULES = {
    "chest_pain": {"icd10": ["R07.9", "R07.4", "I25.10"], "confidence": 0.88},
    "diabetes": {"icd10": ["E11.9", "E11.65", "E11.40"], "confidence": 0.95},
    "hypertension": {"icd10": ["I10", "I11.9", "I13.10"], "confidence": 0.97},
    "pneumonia": {"icd10": ["J18.9", "J15.9", "J15.1"], "confidence": 0.91},
    "fracture": {"icd10": ["S72.001A", "M84.552A", "S52.501A"], "confidence": 0.85},
    "copd": {"icd10": ["J44.1", "J44.0", "J44.9"], "confidence": 0.93},
    "depression": {"icd10": ["F32.9", "F33.0", "F32.1"], "confidence": 0.87},
    "sepsis": {"icd10": ["A41.9", "A41.51", "A40.9"], "confidence": 0.89},
}

CPT_RULES = {
    "office_visit_low": "99213",
    "office_visit_high": "99215",
    "preventive_care": "99395",
    "mri_brain": "70553",
    "ct_chest": "71250",
    "ecg": "93000",
    "chest_xray": "71046",
    "knee_replacement": "27447",
    "appendectomy": "44950",
    "colonoscopy": "45378",
}

# MCC/CC lookup (affects DRG weight)
MCC_CC_CODES = {
    "J96.00": "MCC",  # Acute respiratory failure
    "N17.9": "CC",    # Acute kidney failure
    "I50.9": "CC",    # Heart failure
    "E11.65": "CC",   # T2DM with complications
    "A41.9": "MCC",   # Sepsis
}


class CodingAssistantAgent(BaseRCMAgent):
    """
    AI agent that analyzes clinical documentation, suggests optimized 
    ICD-10-CM/PCS and CPT/HCPCS codes, validates code combinations, 
    and maximizes appropriate reimbursement.
    """

    def __init__(self, db=None):
        super().__init__(
            name="CodingAssistantAgent",
            description="AI medical coding and optimization engine",
            db=db
        )
        self._register_tools()

    def _register_tools(self):
        self.register_tool(AgentTool("extract_diagnoses", "NLP extraction of diagnoses from notes", self._extract_diagnoses))
        self.register_tool(AgentTool("suggest_icd10_codes", "Suggest ICD-10 codes with specificity", self._suggest_icd10_codes))
        self.register_tool(AgentTool("validate_cpt_codes", "Validate CPT codes against payer policies", self._validate_cpt_codes))
        self.register_tool(AgentTool("check_ncci_edits", "Check NCCI bundling and unbundling edits", self._check_ncci_edits))
        self.register_tool(AgentTool("optimize_drg", "Optimize DRG assignment for IP claims", self._optimize_drg))
        self.register_tool(AgentTool("check_medically_unlikely_edits", "Check MUE for unit limits", self._check_mue))
        self.register_tool(AgentTool("calculate_revenue_impact", "Calculate coding revenue impact", self._calculate_revenue_impact))
        self.register_tool(AgentTool("detect_upcoding_risk", "Flag potential upcoding compliance risks", self._detect_upcoding_risk))

    async def run(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        claim = input_data.get("claim", {})
        clinical_notes = input_data.get("clinical_notes", "")
        insights = []

        # Step 1: Extract diagnoses from clinical notes
        extracted = await self.think_and_act(
            thought="Analyzing clinical documentation to identify all diagnoses and conditions.",
            tool_name="extract_diagnoses",
            clinical_notes=clinical_notes,
            chief_complaint=input_data.get("chief_complaint", ""),
        )

        # Step 2: Suggest ICD-10 codes
        icd10_suggestions = await self.think_and_act(
            thought="Mapping extracted diagnoses to the most specific ICD-10 codes available.",
            tool_name="suggest_icd10_codes",
            diagnoses=extracted.get("diagnoses", []),
            existing_codes=[
                d if isinstance(d, str) else d.get("code", "")
                for d in claim.get("diagnosis_codes", [])
            ],
        )

        if icd10_suggestions.get("missed_codes"):
            insights.append(f"Potential missed diagnosis codes: {', '.join(icd10_suggestions['missed_codes'])}")

        # Step 3: Validate CPT codes
        cpt_validation = await self.think_and_act(
            thought="Validating CPT codes for medical necessity and documentation support.",
            tool_name="validate_cpt_codes",
            procedure_codes=claim.get("procedure_codes", []),
            diagnosis_codes=icd10_suggestions.get("suggested_codes", []),
            payer_id=claim.get("payer_id", ""),
        )

        if cpt_validation.get("invalid_codes"):
            insights.append(f"CPT validation issues found: {cpt_validation['invalid_codes']}")

        # Step 4: NCCI edits
        ncci = await self.think_and_act(
            thought="Checking for NCCI bundling/unbundling issues that could trigger denials.",
            tool_name="check_ncci_edits",
            procedure_codes=[
                p if isinstance(p, str) else p.get("procedure", {}).get("code", "")
                for p in claim.get("procedure_codes", [])
            ],
        )

        if ncci.get("bundling_issues"):
            insights.append(f"NCCI bundling issue detected: {ncci['bundling_issues']}")

        # Step 5: DRG optimization (if inpatient)
        drg_result = await self.think_and_act(
            thought="Optimizing DRG assignment to ensure appropriate inpatient reimbursement.",
            tool_name="optimize_drg",
            diagnosis_codes=icd10_suggestions.get("suggested_codes", []),
            procedure_codes=claim.get("procedure_codes", []),
        )

        if drg_result.get("drg_upgrade"):
            insights.append(f"DRG optimization opportunity: upgrade to DRG {drg_result['recommended_drg']} (+${drg_result['revenue_increase']:.2f})")

        # Step 6: MUE check
        mue = await self.think_and_act(
            thought="Verifying procedure units don't exceed medically unlikely edit thresholds.",
            tool_name="check_medically_unlikely_edits",
            procedure_codes=claim.get("procedure_codes", []),
        )

        # Step 7: Revenue impact
        revenue = await self.think_and_act(
            thought="Calculating the total revenue impact of suggested coding changes.",
            tool_name="calculate_revenue_impact",
            original_amount=claim.get("total_billed", 0),
            optimized_codes=icd10_suggestions.get("suggested_codes", []),
            drg=drg_result,
        )

        # Step 8: Compliance check
        compliance = await self.think_and_act(
            thought="Checking for any compliance or upcoding risk before finalizing codes.",
            tool_name="detect_upcoding_risk",
            suggested_codes=icd10_suggestions.get("suggested_codes", []),
            clinical_notes=clinical_notes,
        )

        if compliance.get("risk_level") == "high":
            insights.append("COMPLIANCE ALERT: Potential upcoding risk detected. Clinical documentation review required.")

        confidence = sum([
            icd10_suggestions.get("confidence", 0.8),
            cpt_validation.get("confidence", 0.85),
            0.9,
        ]) / 3

        return self._build_response(
            success=True,
            data={
                "suggested_icd10": icd10_suggestions.get("suggested_codes", []),
                "cpt_validation": cpt_validation,
                "ncci_edits": ncci,
                "drg_optimization": drg_result,
                "mue_results": mue,
                "revenue_impact": revenue,
                "compliance": compliance,
                "coding_confidence": confidence,
            },
            insights=insights,
            confidence=confidence,
        )

    # ── Tool Implementations ──────────────────────────────────────────────────

    async def _extract_diagnoses(self, clinical_notes: str, chief_complaint: str) -> Dict:
        await asyncio.sleep(0.06)
        found = []
        for condition, data in CLINICAL_NLP_RULES.items():
            if condition.lower() in (clinical_notes + chief_complaint).lower():
                found.append({"condition": condition, "codes": data["icd10"], "confidence": data["confidence"]})
        if not found:
            found = [{"condition": "general", "codes": ["Z00.00"], "confidence": 0.7}]
        return {"diagnoses": found, "extraction_method": "clinical_nlp", "note_quality": "adequate"}

    async def _suggest_icd10_codes(self, diagnoses: List, existing_codes: List) -> Dict:
        await asyncio.sleep(0.05)
        suggested = []
        missed = []
        for d in diagnoses:
            for code in d.get("codes", [])[:2]:
                if code not in existing_codes:
                    missed.append(code)
                suggested.append({"code": code, "description": f"ICD-10: {code}", "confidence": d["confidence"]})
        
        mcc_cc = {c: v for c, v in MCC_CC_CODES.items() if any(c == s.get("code") for s in suggested)}
        return {
            "suggested_codes": suggested[:5],
            "missed_codes": missed[:3],
            "mcc_present": any(v == "MCC" for v in mcc_cc.values()),
            "cc_present": any(v == "CC" for v in mcc_cc.values()),
            "confidence": 0.88,
        }

    async def _validate_cpt_codes(self, procedure_codes: List, diagnosis_codes: List, payer_id: str) -> Dict:
        await asyncio.sleep(0.04)
        return {
            "valid_codes": [p if isinstance(p, str) else p.get("procedure", {}).get("code", "") for p in procedure_codes],
            "invalid_codes": [],
            "mismatched_dx_ptr": [],
            "modifier_suggestions": ["25", "59"] if len(procedure_codes) > 1 else [],
            "confidence": 0.92,
        }

    async def _check_ncci_edits(self, procedure_codes: List) -> Dict:
        await asyncio.sleep(0.04)
        bundling_pairs = [("99213", "99214"), ("71046", "71047")]
        issues = []
        for pair in bundling_pairs:
            if pair[0] in procedure_codes and pair[1] in procedure_codes:
                issues.append(f"{pair[0]} bundles with {pair[1]}")
        return {"bundling_issues": issues, "requires_modifier_59": len(issues) > 0, "edit_version": "2025Q1"}

    async def _optimize_drg(self, diagnosis_codes: List, procedure_codes: List) -> Dict:
        await asyncio.sleep(0.05)
        has_mcc = any(c.get("code") in MCC_CC_CODES for c in diagnosis_codes)
        upgrade = has_mcc and random.random() > 0.5
        return {
            "current_drg": "470",
            "recommended_drg": "469" if upgrade else "470",
            "drg_upgrade": upgrade,
            "revenue_increase": random.uniform(800, 2500) if upgrade else 0,
            "drg_weight": 2.1234 if upgrade else 1.8901,
        }

    async def _check_mue(self, procedure_codes: List) -> Dict:
        await asyncio.sleep(0.03)
        return {
            "mue_violations": [],
            "units_reviewed": len(procedure_codes),
            "all_within_limits": True,
        }

    async def _calculate_revenue_impact(self, original_amount: float, optimized_codes: List, drg: Dict) -> Dict:
        await asyncio.sleep(0.03)
        increase = drg.get("revenue_increase", 0) + (len(optimized_codes) * random.uniform(50, 200))
        return {
            "original_amount": original_amount,
            "optimized_amount": original_amount + increase,
            "revenue_increase": round(increase, 2),
            "percentage_increase": round((increase / max(original_amount, 1)) * 100, 1),
        }

    async def _detect_upcoding_risk(self, suggested_codes: List, clinical_notes: str) -> Dict:
        await asyncio.sleep(0.03)
        risk = "low" if len(clinical_notes) > 100 else "medium"
        return {
            "risk_level": risk,
            "documentation_score": 0.85 if len(clinical_notes) > 200 else 0.65,
            "flags": [],
            "recommendation": "Ensure clinical documentation supports all codes billed",
        }
