# AutoForge ⚡

A visual workflow automation engine with a drag-and-drop DAG builder. Design multi-step automation pipelines that connect webhooks, email, messaging, and AI — then execute them with real-time SSE monitoring.

## Architecture

```
autoforge/
├── backend/              Fastify + Prisma + BullMQ + PostgreSQL + Redis
│   ├── src/
│   │   ├── routes/        REST API routes (/api/v1/*)
│   │   ├── connectors/    Gmail, WhatsApp, Discord, LLM, Webhook
│   │   ├── engine/        Workflow execution engine (DAG resolver)
│   │   ├── queue/         BullMQ job queue & worker
│   │   ├── security/      AES-256-GCM credential encryption
│   │   ├── middleware/    Multi-tenant x-workspace-id header
│   │   └── services/      Business logic (billing, credentials, etc.)
│   ├── prisma/
│   │   ├── schema.prisma  Database schema
│   │   └── migrations/    SQL migrations (auto-applied in Docker)
│   └── Dockerfile
│
├── frontend/             React 18 + Vite + TypeScript + Tailwind CSS
│   ├── src/
│   │   ├── pages/         Dashboard, Workflows, Executions, Credentials, Billing, Settings
│   │   ├── components/    Sidebar, Modal, Toast, Workflow Editor
│   │   ├── api.ts         Axios API client (matches backend routes exactly)
│   │   └── types.ts       TypeScript types (matches Prisma models)
│   └── Dockerfile         Vite build → nginx with API proxy
│
├── docker-compose.yml    Postgres + Redis + Backend + Frontend
├── .env.example          Docker environment variables
└── package.json          Monorepo workspace root
```

## Tech Stack

### Backend
- **Fastify** v4 — high-performance HTTP server
- **Prisma** — PostgreSQL ORM with type-safe queries
- **BullMQ** — Redis-backed job queue for async execution
- **Zod** — runtime request validation
- **AES-256-GCM** — encrypted credential storage
- **SSE (Server-Sent Events)** — real-time execution streaming
- **Payoneer** — payment integration for billing

### Frontend
- **React 18** + **TypeScript** — type-safe UI
- **Vite** — fast dev server with HMR + proxy to backend
- **Tailwind CSS** v3 — utility-first styling
- **React Router** v6 — client-side routing
- **Axios** — HTTP client with x-workspace-id header injection
- **Lucide React** — icon library

---

## Quick Start (Docker — Recommended)

### One Command
```bash
git clone https://github.com/deepeshmaheshwary124-blip/autoforge.git
cd autoforge
cp .env.example .env    # Fill in SUPABASE_URL, SUPABASE_SERVICE_KEY, SUPABASE_ANON_KEY
docker-compose up --build
```

That's it. The stack starts:
- **PostgreSQL** → `localhost:5432`
- **Redis** → `localhost:6379`
- **Backend API** → `http://localhost:3000`
- **Frontend** → `http://localhost:5173`

The backend auto-runs `prisma migrate deploy` on startup, so the database schema is created automatically.

### First Run Setup
1. Open `http://localhost:5173`
2. Go to **Settings** → enter backend URL (`http://localhost:3000`) and click **Create Default Workspace**
3. The workspace ID is saved — all API requests use the `x-workspace-id` header

---

## Quick Start (Manual / Development)

### Prerequisites
- Node.js 20+
- PostgreSQL
- Redis

### 1. Clone & Install
```bash
git clone https://github.com/deepeshmaheshwary124-blip/autoforge.git
cd autoforge
npm install
```

### 2. Backend Setup
```bash
cd backend
cp .env.example .env   # Configure DATABASE_URL, SUPABASE_*, REDIS_*, ENCRYPTION_MASTER_KEY
npx prisma generate
npx prisma migrate dev
npm run dev
```
Backend runs on `http://localhost:3000`

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Frontend runs on `http://localhost:5173` (Vite proxies `/api` and `/health` to backend)

### 4. Seed & Connect
1. Open the frontend at `http://localhost:5173`
2. Go to **Settings** → enter your backend URL and click **Create Default Workspace**
3. The workspace ID is saved — all API requests use the `x-workspace-id` header

---

## API Routes

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| POST | `/api/v1/seed` | Create/seed default workspace |
| GET | `/api/v1/workflows` | List all workflows |
| POST | `/api/v1/workflows` | Create a workflow |
| GET | `/api/v1/workflows/:id` | Get workflow details |
| POST | `/api/v1/workflows/:id/mutate` | Mutate workflow DSL (add/delete/update nodes) |
| POST | `/api/v1/workflows/:id/execute` | Trigger workflow execution |
| GET | `/api/v1/workflows/:id/executions` | List workflow executions |
| POST | `/api/v1/webhooks/:workflowId` | Public webhook trigger (no workspace header) |
| GET | `/api/v1/executions/:id` | Get execution details with steps |
| GET | `/api/v1/executions/:id/stream` | SSE stream for live execution monitoring |
| GET | `/api/v1/credentials` | List credentials |
| POST | `/api/v1/credentials` | Add credential (encrypted) |
| DELETE | `/api/v1/credentials/:id` | Delete credential |
| POST | `/api/v1/payments/checkout-session` | Create Payoneer checkout session |
| GET | `/api/v1/payments/history` | Get billing history |
| POST | `/api/v1/payments/payoneer-webhook` | Payoneer webhook receiver |

## Connectors

| Type | Label | Config Fields |
|------|-------|---------------|
| `webhook_trigger` | Webhook Trigger | URL, method, body, headers |
| `gmail` | Gmail | to, subject, body, cc, bcc |
| `whatsapp` | WhatsApp | recipientPhone, messageType, text, template |
| `discord` | Discord | webhookUrl, content, username |
| `llm` | LLM (AI) | provider, model, prompt, systemPrompt, temperature, maxTokens, jsonMode |

## Workflow DSL

```json
{
  "version": 1,
  "nodes": [
    {
      "id": "trigger_1",
      "type": "webhook_trigger",
      "name": "Webhook Trigger",
      "dependsOn": [],
      "position": { "x": 100, "y": 100 },
      "config": { "isTrigger": true }
    },
    {
      "id": "step_2",
      "type": "llm",
      "name": "Summarize Email",
      "dependsOn": ["trigger_1"],
      "position": { "x": 340, "y": 100 },
      "config": {
        "provider": "openai",
        "prompt": "Summarize: {{ trigger.body.text }}"
      }
    }
  ]
}
```

## Docker Services

| Service | Port | Description |
|---------|------|-------------|
| `postgres` | 5432 | PostgreSQL 16 database |
| `redis` | 6379 | Redis 7 for BullMQ job queue |
| `backend` | 3000 | Fastify API server (auto-migrates on startup) |
| `frontend` | 5173 | nginx serving Vite build + proxying /api to backend |

## License

MIT
