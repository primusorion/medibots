"""
MediFlow RCM - AI-Powered Healthcare Revenue Cycle Management
FastAPI Application Entry Point
"""
import logging
import colorlog
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import connect_db, close_db
from app.rpa.engine import rpa_engine
from app.rpa.tasks import RCMTaskHandlers
from app.models.rpa_task import TaskType
from app.api import analytics, patients, claims, rpa, agents, automation, payments
from app.automation import start_scheduler, stop_scheduler

# ── Logging Setup ─────────────────────────────────────────────────────────────
handler = colorlog.StreamHandler()
handler.setFormatter(colorlog.ColoredFormatter(
    "%(log_color)s%(levelname)-8s%(reset)s %(blue)s%(name)s%(reset)s - %(message)s",
    log_colors={
        "DEBUG": "cyan", "INFO": "green", "WARNING": "yellow",
        "ERROR": "red", "CRITICAL": "bold_red",
    },
))
logging.basicConfig(level=logging.INFO, handlers=[handler])
logger = logging.getLogger("mediflow")


# ── Lifespan ──────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("=" * 60)
    logger.info(f"  {settings.APP_NAME}")
    logger.info(f"  Version: {settings.APP_VERSION}")
    logger.info("=" * 60)

    # Connect to MongoDB
    await connect_db()

    # Register RPA bots
    rpa_engine.register_bot(TaskType.ELIGIBILITY_CHECK, RCMTaskHandlers.handle_eligibility_check)
    rpa_engine.register_bot(TaskType.CLAIM_SUBMISSION, RCMTaskHandlers.handle_claim_submission)
    rpa_engine.register_bot(TaskType.PAYMENT_POSTING, RCMTaskHandlers.handle_payment_posting)
    rpa_engine.register_bot(TaskType.PRIOR_AUTH_REQUEST, RCMTaskHandlers.handle_prior_auth_request)
    rpa_engine.register_bot(TaskType.DENIAL_APPEAL, RCMTaskHandlers.handle_denial_appeal)
    rpa_engine.register_bot(TaskType.AR_FOLLOW_UP, RCMTaskHandlers.handle_ar_follow_up)

    # Start RPA engine
    await rpa_engine.start()
    logger.info("RPA Engine started with 6 bots registered.")

    # Start automation scheduler (10-min pipeline)
    start_scheduler()

    yield

    # Shutdown
    stop_scheduler()
    await rpa_engine.stop()
    await close_db()
    logger.info("MediFlow RCM shutdown complete.")


# ── FastAPI App ───────────────────────────────────────────────────────────────
app = FastAPI(
    redirect_slashes=False,
    title=settings.APP_NAME,
    description="""
## MediFlow RCM — AI-Powered Healthcare Revenue Cycle Management

### Features
- **AI Agents**: Eligibility verification, medical coding, denial prediction, prior authorization
- **RPA Automation**: Automated claim submission, payment posting, A/R follow-up
- **ML Analytics**: Real-time KPI dashboard, revenue trends, denial pattern analysis
- **MongoDB**: High-performance async data layer with optimized indexes

### AI Agents
| Agent | Description |
|-------|-------------|
| EligibilityVerificationAgent | Verifies insurance, COB, patient responsibility |
| CodingAssistantAgent | ICD-10/CPT optimization, NCCI edits, DRG optimization |
| DenialManagementAgent | ML denial prediction, appeal generation |
| PriorAuthorizationAgent | Automated auth submission and tracking |

### RPA Bots
| Bot | Description |
|-----|-------------|
| EligibilityBot | Real-time 270/271 transactions |
| ClaimSubmissionBot | 837P/837I EDI clearinghouse submission |
| PaymentPostingBot | 835 ERA auto-posting and reconciliation |
| PriorAuthBot | Portal-based auth submission |
| DenialAppealBot | Automated appeal filing |
| ARFollowUpBot | Accounts receivable follow-up |
    """,
    version=settings.APP_VERSION,
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# ── Middleware ─────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1000)


# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(analytics.router, prefix="/api/v1")
app.include_router(patients.router, prefix="/api/v1")
app.include_router(claims.router, prefix="/api/v1")
app.include_router(rpa.router, prefix="/api/v1")
app.include_router(agents.router, prefix="/api/v1")
app.include_router(automation.router, prefix="/api/v1")
app.include_router(payments.router, prefix="/api/v1")


# ── Root Endpoints ─────────────────────────────────────────────────────────────
@app.get("/", include_in_schema=False)
async def root():
    return {
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "operational",
        "docs": "/docs",
        "rpa_engine": rpa_engine.get_engine_stats(),
    }


@app.get("/health", include_in_schema=False)
async def health():
    return {
        "status": "healthy",
        "service": "mediflow-rcm-api",
        "rpa_engine": "running" if rpa_engine._running else "stopped",
    }


@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    logger.error(f"Unhandled exception: {exc}")
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error", "type": type(exc).__name__},
    )
