from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import IndexModel, ASCENDING, DESCENDING
import logging

from app.config import settings

logger = logging.getLogger(__name__)

client: AsyncIOMotorClient = None
db = None


async def connect_db():
    global client, db
    logger.info("Connecting to MongoDB...")
    client = AsyncIOMotorClient(settings.MONGODB_URL)
    db = client[settings.MONGODB_DB]
    await create_indexes()
    logger.info("MongoDB connected successfully.")


async def close_db():
    global client
    if client:
        client.close()
        logger.info("MongoDB connection closed.")


async def create_indexes():
    """Create optimized database indexes for performance."""
    # Patients
    await db.patients.create_indexes([
        IndexModel([("mrn", ASCENDING)], unique=True),
        IndexModel([("insurance.member_id", ASCENDING)]),
        IndexModel([("last_name", ASCENDING), ("first_name", ASCENDING)]),
        IndexModel([("created_at", DESCENDING)]),
    ])

    # Claims — single-field + compound indexes for all common query patterns
    await db.claims.create_indexes([
        IndexModel([("claim_number", ASCENDING)], unique=True),
        IndexModel([("patient_id", ASCENDING)]),
        IndexModel([("status", ASCENDING)]),
        IndexModel([("payer_id", ASCENDING)]),
        IndexModel([("service_date", DESCENDING)]),
        IndexModel([("created_at", DESCENDING)]),
        IndexModel([("denial_reason", ASCENDING)]),
        # Compound: speeds up list_claims filters, AR aging, analytics
        IndexModel([("status", ASCENDING), ("created_at", DESCENDING)]),
        IndexModel([("patient_id", ASCENDING), ("status", ASCENDING)]),
        IndexModel([("payer_id", ASCENDING), ("status", ASCENDING)]),
        IndexModel([("ai_analysis.denial_probability", DESCENDING)]),
        IndexModel([("created_by", ASCENDING), ("created_at", DESCENDING)]),
    ])

    # Payments
    await db.payments.create_indexes([
        IndexModel([("claim_id", ASCENDING)]),
        IndexModel([("payment_date", DESCENDING)]),
        IndexModel([("payer_id", ASCENDING)]),
    ])

    # RPA Tasks
    await db.rpa_tasks.create_indexes([
        IndexModel([("task_type", ASCENDING)]),
        IndexModel([("status", ASCENDING)]),
        IndexModel([("scheduled_at", ASCENDING)]),
        IndexModel([("created_at", DESCENDING)]),
        IndexModel([("task_type", ASCENDING), ("status", ASCENDING)]),
    ])

    # Automation run logs
    await db.automation_runs.create_indexes([
        IndexModel([("started_at", DESCENDING)]),
    ])

    # AI Insights
    await db.ai_insights.create_indexes([
        IndexModel([("entity_id", ASCENDING)]),
        IndexModel([("insight_type", ASCENDING)]),
        IndexModel([("created_at", DESCENDING)]),
    ])

    # Audit Logs
    await db.audit_logs.create_indexes([
        IndexModel([("entity_type", ASCENDING), ("entity_id", ASCENDING)]),
        IndexModel([("action", ASCENDING)]),
        IndexModel([("timestamp", DESCENDING)]),
    ])

    logger.info("Database indexes created.")


def get_db():
    return db
