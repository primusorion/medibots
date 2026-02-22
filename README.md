# MediFlow RCM — AI-Powered Healthcare Revenue Cycle Management

> Enterprise-grade Revenue Cycle Management platform driven by AI Agents and Robotic Process Automation, built with FastAPI + React + MongoDB + Docker.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│  React 18 + TypeScript + Vite  (Glass-morphism Dark UI)             │
│  Framer Motion · Recharts · TanStack Query · Tailwind CSS           │
└────────────────────────────┬────────────────────────────────────────┘
                             │ REST API  /api/v1/*
┌────────────────────────────▼────────────────────────────────────────┐
│  FastAPI + Python 3.11  (async, uvicorn)                            │
│                                                                     │
│  ┌──── AI Agents (ReAct pattern) ───────────────────────────────┐  │
│  │  EligibilityAgent  │  CodingAgent  │  DenialAgent  │  PAAgent│  │
│  └──────────────────────────────────────────────────────────────┘  │
│                                                                     │
│  ┌──── RPA Engine ──────────────────────────────────────────────┐  │
│  │  5 async workers · priority queue · exponential-backoff retry│  │
│  │  Bots: eligibility_check · claim_submission · payment_posting│  │
│  │        prior_auth_request · denial_appeal · ar_follow_up     │  │
│  └──────────────────────────────────────────────────────────────┘  │
└──────────────────┬────────────────────────────────┬────────────────┘
                   │ Motor (async)                  │ aioredis
         ┌─────────▼──────────┐           ┌─────────▼──────────┐
         │   MongoDB 7.0       │           │   Redis 7          │
         │  mediflow_rcm DB    │           │   task cache       │
         └─────────────────────┘           └────────────────────┘
```

---

## Features

| Module | Capability |
|--------|-----------|
| **Eligibility Agent** | Real-time insurance verification, COB detection, patient responsibility calculation |
| **Medical Coding Agent** | ICD-10/CPT extraction, NCCI edit checks, DRG optimization, upcoding risk detection |
| **Denial Prediction Agent** | ML-based denial probability, root cause analysis, automated appeal letter generation |
| **Prior Auth Agent** | Auth requirement lookup, RPA portal submission, outcome prediction |
| **RPA Engine** | 5 concurrent workers, priority-weighted queue, auto-retry with exponential backoff |
| **Analytics** | Real-time KPIs, revenue trends, payer performance, A/R aging, denial analysis |
| **Claims Management** | Full lifecycle tracking, AI risk scoring, one-click submit/appeal |
| **Patient Registry** | Insurance verification badges, eligibility status, claims history |

---

## Quick Start

### Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- [Docker Compose](https://docs.docker.com/compose/) (bundled with Docker Desktop)

### 1. Clone & configure

```bash
git clone <repo-url> && cd healthcare-rcm
cp .env.example .env
# Edit .env and add your OPENAI_API_KEY (optional — agents work without it)
```

### 2. Start all services

```bash
docker compose up --build -d
```

This starts: **MongoDB → Redis → Backend API → Frontend**

### 3. Seed demo data (optional but recommended)

```bash
docker compose --profile seed up seed
```

Generates: 200 patients · 500 claims · payment records · 150 RPA tasks

### 4. Open the app

| Service | URL |
|---------|-----|
| Frontend | http://localhost:5173 |
| API Docs (Swagger) | http://localhost:8000/docs |
| API Docs (Redoc) | http://localhost:8000/redoc |
| MongoDB | localhost:27017 |

---

## Project Structure

```
healthcare-rcm/
├── backend/
│   ├── app/
│   │   ├── agents/          # AI ReAct agents
│   │   │   ├── base_agent.py
│   │   │   ├── eligibility_agent.py
│   │   │   ├── coding_agent.py
│   │   │   ├── denial_agent.py
│   │   │   └── prior_auth_agent.py
│   │   ├── api/             # FastAPI routers
│   │   ├── models/          # Pydantic models
│   │   ├── rpa/             # RPA engine + bots
│   │   │   ├── engine.py
│   │   │   └── tasks.py
│   │   ├── services/        # Business logic
│   │   ├── config.py
│   │   ├── database.py
│   │   └── main.py
│   ├── seed.py
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/      # Layout, shared UI
│   │   ├── pages/           # Dashboard, Claims, Patients, RPAMonitor, AIAgents, Analytics
│   │   └── lib/api.ts       # Axios API client
│   ├── tailwind.config.js
│   ├── vite.config.ts
│   └── Dockerfile
├── docker-compose.yml
└── .env.example
```

---

## API Reference

### AI Agents
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/agents/eligibility/verify` | Run eligibility verification |
| POST | `/api/v1/agents/coding/analyze` | Analyze and optimize medical codes |
| POST | `/api/v1/agents/denial/predict` | Predict denial probability |
| POST | `/api/v1/agents/denial/appeal` | Generate appeal strategy |
| POST | `/api/v1/agents/prior-auth/process` | Process prior auth request |

### Claims
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/claims/` | List claims with filters |
| POST | `/api/v1/claims/` | Create new claim |
| POST | `/api/v1/claims/{claim_number}/submit` | Submit to payer via RPA |
| POST | `/api/v1/claims/{claim_number}/appeal` | Appeal denied claim |

### RPA
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/v1/rpa/tasks` | List RPA tasks |
| GET | `/api/v1/rpa/engine/stats` | Engine status & worker metrics |

---

## Tech Stack

**Backend:** Python 3.11 · FastAPI · Motor (async MongoDB) · Pydantic v2 · APScheduler · colorlog

**AI/ML:** Scikit-learn · LangChain · OpenAI (optional) · Custom ReAct agent framework

**Frontend:** React 18 · TypeScript · Vite 5 · Tailwind CSS 3.4 · Framer Motion · Recharts · TanStack Query v5

**Infrastructure:** MongoDB 7.0 · Redis 7 · Docker · Docker Compose
