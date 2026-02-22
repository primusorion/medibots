"""Payments API — list and retrieve payment records."""
from fastapi import APIRouter, HTTPException, Query
from typing import Optional
from app.database import get_db

router = APIRouter(prefix="/payments", tags=["Payments"])


@router.get("/")
async def list_payments(
    claim_id: Optional[str] = Query(None, description="Filter by claim ID"),
    payer_id: Optional[str] = Query(None, description="Filter by payer ID"),
    status: Optional[str] = Query(None, description="Filter by payment status (posted/reconciled/unposted/reversed)"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
):
    """List payment records, optionally filtered by claim, payer or status."""
    db = get_db()
    query: dict = {}
    if claim_id:
        query["claim_id"] = claim_id
    if payer_id:
        query["payer_id"] = payer_id
    if status:
        query["status"] = status

    cursor = (
        db.payments.find(query, {"_id": 0})
        .skip(skip)
        .limit(limit)
        .sort("payment_date", -1)
    )
    payments = await cursor.to_list(length=limit)
    total = await db.payments.count_documents(query)
    return {"data": payments, "total": total, "skip": skip, "limit": limit}


@router.get("/{payment_id}")
async def get_payment(payment_id: str):
    """Retrieve a single payment by payment_id."""
    db = get_db()
    payment = await db.payments.find_one({"payment_id": payment_id}, {"_id": 0})
    if not payment:
        raise HTTPException(status_code=404, detail=f"Payment {payment_id!r} not found")
    return payment
