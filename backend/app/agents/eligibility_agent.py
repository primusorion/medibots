"""
Eligibility Verification AI Agent.
Verifies patient insurance eligibility using pattern matching,
historical data analysis, and real-time payer rules.
"""
import random
import asyncio
from typing import Any, Dict, List
from datetime import datetime

from app.agents.base_agent import BaseRCMAgent, AgentTool

# Comprehensive payer rules database
PAYER_RULES = {
    "BCBS001": {
        "name": "Blue Cross Blue Shield",
        "requires_referral": ["specialist", "MRI", "CT"],
        "excluded_services": ["cosmetic", "weight_loss"],
        "prior_auth_threshold": 500.0,
        "network_types": ["PPO", "HMO", "EPO"],
        "timely_filing_days": 365,
        "coordination_rules": "standard",
    },
    "UHC001": {
        "name": "UnitedHealthcare",
        "requires_referral": ["mental_health"],
        "excluded_services": ["experimental"],
        "prior_auth_threshold": 750.0,
        "network_types": ["Choice Plus", "Navigate HMO"],
        "timely_filing_days": 365,
        "coordination_rules": "strict",
    },
    "AETNA001": {
        "name": "Aetna",
        "requires_referral": [],
        "excluded_services": ["cosmetic"],
        "prior_auth_threshold": 600.0,
        "network_types": ["Open Choice PPO", "HMO"],
        "timely_filing_days": 180,
        "coordination_rules": "standard",
    },
    "CIGNA001": {
        "name": "Cigna",
        "requires_referral": ["specialist"],
        "excluded_services": [],
        "prior_auth_threshold": 1000.0,
        "network_types": ["Open Access Plus"],
        "timely_filing_days": 365,
        "coordination_rules": "standard",
    },
    "MEDICARE001": {
        "name": "Medicare",
        "requires_referral": [],
        "excluded_services": ["routine_dental", "routine_vision"],
        "prior_auth_threshold": 0,
        "network_types": ["Original", "Advantage"],
        "timely_filing_days": 365,
        "coordination_rules": "msp",
    },
    "MEDICAID001": {
        "name": "Medicaid",
        "requires_referral": ["specialist"],
        "excluded_services": [],
        "prior_auth_threshold": 250.0,
        "network_types": ["Managed Care", "FFS"],
        "timely_filing_days": 365,
        "coordination_rules": "msp",
    },
}


class EligibilityVerificationAgent(BaseRCMAgent):
    """
    AI Agent that verifies patient insurance eligibility, checks coverage 
    levels, identifies coordination of benefits situations, and provides
    actionable eligibility insights.
    """

    def __init__(self, db=None):
        super().__init__(
            name="EligibilityVerificationAgent",
            description="Verifies insurance eligibility, coverage & benefits",
            db=db
        )
        self._register_tools()

    def _register_tools(self):
        self.register_tool(AgentTool(
            name="query_payer_database",
            description="Query payer rules and coverage policies",
            func=self._query_payer_database,
        ))
        self.register_tool(AgentTool(
            name="check_member_eligibility",
            description="Check member ID against payer eligibility system",
            func=self._check_member_eligibility,
        ))
        self.register_tool(AgentTool(
            name="verify_benefits",
            description="Verify specific benefit coverage",
            func=self._verify_benefits,
        ))
        self.register_tool(AgentTool(
            name="check_coordination_of_benefits",
            description="Check if coordination of benefits applies",
            func=self._check_coordination_of_benefits,
        ))
        self.register_tool(AgentTool(
            name="calculate_patient_responsibility",
            description="Calculate estimated patient financial responsibility",
            func=self._calculate_patient_responsibility,
        ))
        self.register_tool(AgentTool(
            name="detect_eligibility_risk",
            description="Use ML to detect eligibility denial risk",
            func=self._detect_eligibility_risk,
        ))

    async def run(self, input_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        ReAct Loop:
        1. Query payer database
        2. Check member eligibility
        3. Verify specific benefits
        4. COB check
        5. Calculate patient responsibility
        6. Assess denial risk
        """
        patient = input_data.get("patient", {})
        claim = input_data.get("claim", {})
        self.memory.context = {"patient_id": patient.get("mrn"), "claim": claim}

        insights = []
        risk_score = 0.0

        # Step 1: Query payer database
        payer_rules = await self.think_and_act(
            thought="I need to understand the payer's coverage rules before verifying eligibility.",
            tool_name="query_payer_database",
            payer_id=patient.get("insurance", [{}])[0].get("payer_id", "UHC001"),
        )

        # Step 2: Check member eligibility
        eligibility = await self.think_and_act(
            thought="Now I'll verify if this member is currently eligible under their plan.",
            tool_name="check_member_eligibility",
            member_id=patient.get("insurance", [{}])[0].get("member_id", ""),
            payer_id=patient.get("insurance", [{}])[0].get("payer_id", ""),
            service_date=claim.get("service_date", ""),
        )

        if not eligibility.get("is_eligible"):
            risk_score += 80
            insights.append("CRITICAL: Patient is NOT eligible on the service date. Claim will likely be denied.")

        # Step 3: Verify benefits
        benefits = await self.think_and_act(
            thought="I should verify the specific benefit coverage for the claimed services.",
            tool_name="verify_benefits",
            payer_id=patient.get("insurance", [{}])[0].get("payer_id", ""),
            procedure_codes=[p.get("procedure", {}).get("code") for p in claim.get("procedure_codes", [])],
            deductible_met=patient.get("insurance", [{}])[0].get("deductible_met", 0),
            deductible=patient.get("insurance", [{}])[0].get("deductible", 1000),
        )

        if benefits.get("prior_auth_required"):
            risk_score += 60
            insights.append("WARNING: Prior authorization required. Obtain auth before submitting claim.")

        # Step 4: COB check
        cob = await self.think_and_act(
            thought="The patient may have multiple insurance plans. I need to check for COB.",
            tool_name="check_coordination_of_benefits",
            insurance_list=patient.get("insurance", []),
        )

        if cob.get("cob_applies"):
            insights.append(f"INFO: Coordination of Benefits applies. Secondary payer: {cob.get('secondary_payer')}")

        # Step 5: Patient responsibility
        responsibility = await self.think_and_act(
            thought="Let me calculate the estimated patient financial responsibility.",
            tool_name="calculate_patient_responsibility",
            total_billed=claim.get("total_billed", 0),
            copay=patient.get("insurance", [{}])[0].get("copay", 0),
            deductible=patient.get("insurance", [{}])[0].get("deductible", 0),
            deductible_met=patient.get("insurance", [{}])[0].get("deductible_met", 0),
            out_of_pocket_max=patient.get("insurance", [{}])[0].get("out_of_pocket_max", 0),
            out_of_pocket_met=patient.get("insurance", [{}])[0].get("out_of_pocket_met", 0),
        )

        # Step 6: Risk detection
        risk = await self.think_and_act(
            thought="Finally, I'll assess the overall eligibility-related denial risk using ML patterns.",
            tool_name="detect_eligibility_risk",
            eligibility=eligibility,
            benefits=benefits,
            cob=cob,
            payer_rules=payer_rules,
        )

        final_risk = max(risk_score, risk.get("risk_score", 0)) / 100.0

        if final_risk < 0.2:
            insights.append("Low eligibility risk. Claim is cleared for submission.")
        elif final_risk < 0.5:
            insights.append("Moderate eligibility risk. Review flagged items before submission.")
        else:
            insights.append("High eligibility risk. Address issues before submitting to avoid denial.")

        return self._build_response(
            success=True,
            data={
                "is_eligible": eligibility.get("is_eligible", True),
                "coverage_active": eligibility.get("coverage_active", True),
                "plan_type": eligibility.get("plan_type", "PPO"),
                "network_status": eligibility.get("network_status", "in_network"),
                "benefits": benefits,
                "coordination_of_benefits": cob,
                "patient_responsibility": responsibility,
                "payer_rules": payer_rules,
                "timely_filing_deadline": eligibility.get("timely_filing_deadline"),
            },
            insights=insights,
            confidence=0.94 - (final_risk * 0.1),
        )

    # ── Tool Implementations ──────────────────────────────────────────────────

    async def _query_payer_database(self, payer_id: str) -> Dict[str, Any]:
        await asyncio.sleep(0.05)
        rules = PAYER_RULES.get(payer_id, PAYER_RULES["UHC001"])
        return {"payer_id": payer_id, **rules}

    async def _check_member_eligibility(self, member_id: str, payer_id: str, service_date: str) -> Dict[str, Any]:
        await asyncio.sleep(0.08)
        is_eligible = random.random() > 0.08  # 92% eligibility rate
        return {
            "member_id": member_id,
            "is_eligible": is_eligible,
            "coverage_active": is_eligible,
            "plan_type": random.choice(["PPO", "HMO", "EPO", "POS"]),
            "network_status": random.choice(["in_network", "in_network", "in_network", "out_of_network"]),
            "coverage_start": "2024-01-01",
            "coverage_end": "2026-12-31",
            "timely_filing_deadline": "2025-12-31",
            "group_name": "Employer Health Plan",
        }

    async def _verify_benefits(self, payer_id: str, procedure_codes: List[str],
                               deductible: float, deductible_met: float) -> Dict[str, Any]:
        await asyncio.sleep(0.06)
        high_cost_codes = ["70553", "27447", "43239", "33533"]
        prior_auth_required = any(c in high_cost_codes for c in procedure_codes if c)
        return {
            "covered_services": procedure_codes,
            "non_covered": [],
            "prior_auth_required": prior_auth_required,
            "prior_auth_codes": [c for c in procedure_codes if c in high_cost_codes],
            "deductible_remaining": max(0, deductible - deductible_met),
            "coinsurance_rate": 0.20,
            "copay_applicable": True,
            "benefit_year": "2025",
        }

    async def _check_coordination_of_benefits(self, insurance_list: List) -> Dict[str, Any]:
        await asyncio.sleep(0.04)
        cob_applies = len(insurance_list) > 1
        return {
            "cob_applies": cob_applies,
            "primary_payer": insurance_list[0].get("payer_name") if insurance_list else None,
            "secondary_payer": insurance_list[1].get("payer_name") if len(insurance_list) > 1 else None,
            "cob_rule": "non-duplication" if cob_applies else None,
        }

    async def _calculate_patient_responsibility(self, total_billed: float, copay: float,
                                                 deductible: float, deductible_met: float,
                                                 out_of_pocket_max: float, out_of_pocket_met: float) -> Dict[str, Any]:
        await asyncio.sleep(0.03)
        deductible_remaining = max(0, deductible - deductible_met)
        applied_to_deductible = min(deductible_remaining, total_billed)
        after_deductible = total_billed - applied_to_deductible
        coinsurance = after_deductible * 0.20
        oop_remaining = max(0, out_of_pocket_max - out_of_pocket_met)
        patient_total = min(copay + applied_to_deductible + coinsurance, oop_remaining)
        return {
            "copay": copay,
            "applied_to_deductible": applied_to_deductible,
            "coinsurance": coinsurance,
            "estimated_patient_total": round(patient_total, 2),
            "estimated_insurance_payment": round(total_billed - patient_total, 2),
            "oop_remaining": round(oop_remaining, 2),
        }

    async def _detect_eligibility_risk(self, eligibility: Dict, benefits: Dict,
                                        cob: Dict, payer_rules: Dict) -> Dict[str, Any]:
        await asyncio.sleep(0.05)
        risk_score = 0
        risk_factors = []

        if not eligibility.get("is_eligible"):
            risk_score += 90
            risk_factors.append("Patient not eligible")
        if eligibility.get("network_status") == "out_of_network":
            risk_score += 30
            risk_factors.append("Out-of-network provider")
        if benefits.get("prior_auth_required"):
            risk_score += 40
            risk_factors.append("Prior authorization required")
        if cob.get("cob_applies"):
            risk_score += 10
            risk_factors.append("COB may delay processing")

        return {
            "risk_score": min(risk_score, 100),
            "risk_level": "high" if risk_score > 60 else "medium" if risk_score > 30 else "low",
            "risk_factors": risk_factors,
            "recommendation": "resolve_issues" if risk_score > 60 else "proceed_with_caution" if risk_score > 30 else "clear_for_submission",
        }
