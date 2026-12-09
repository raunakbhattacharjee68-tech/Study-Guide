# StudyGroup AI

**A dual-mode, multi-agent AI study platform** that combines a grounded peer-study chat room with an on-demand exam & past-paper (PYQ) practice arena.

Runs with lightweight native processes and free cloud tiers; no container runtime is required.

---

## 🏗 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    FRONTEND (React + Vite on Vercel)                    │
│   ┌───────────────────────────────┐ ┌───────────────────────────────┐   │
│   │     Mode 1: Study Room        │ │   Mode 2: Quiz & PYQ Arena    │   │
│   │  • Tutor & Skeptic Chat (SSE) │ │  • PYQ Priority Dashboard     │   │
│   │  • On-Demand Summarizer       │ │  • Timed/Untimed Drills       │   │
│   └───────────────┬───────────────┘ └───────────────┬───────────────┘   │
└───────────────────┼─────────────────────────────────┼───────────────────┘
                    │ REST (Auth/CRUD)                │ SSE Stream (Chat/Quiz)
                    ▼                                 ▼
┌────────────────────────────────────┐   ┌────────────────────────────────┐
│   API GATEWAY (Node.js + Express)  │   │  AI ENGINE (Python + FastAPI)  │
│  • JWT Auth & User Isolation       │   │  • LangGraph State Machine     │
│  • File Upload & Project Metadata  │   │  • Hybrid RAG & Verifier Node  │
└───────────────────┬────────────────┘   │  • FastAPI BackgroundTasks     │
                    │                    └───────┬───────┬───────┬────────┘
                    ▼                            │       │       │
          ┌──────────────────┐                   │       │       │
          │  MongoDB Atlas   │◄──────────────────┘       │       │
          │  (Cloud Free)    │                           ▼       ▼
          │ • User Profiles  │               ┌──────────────┐ ┌───────────────────┐
          │ • Mastery Graph  │               │ Qdrant Cloud │ │ Hybrid Web Layer  │
          │ • Session Logs   │               │ (Cloud Free) │ │ • Tavily/Jina 95% │
          └──────────────────┘               │ • Dense+BM25 │ │ • Playwright+CDP5%│
                                             └──────────────┘ └───────────────────┘
```

---

## 🎯 Core Modes

### Mode 1 — Study Room (Conversational Concept Building)
| Agent | Role |
|-------|------|
| **Tutor** | Explains concepts grounded in uploaded PDFs with exact page/section citations |
| **Skeptic** | Two-tier pushback: Socratic questions for incomplete explanations, **hard corrections only after Verifier confirms contradiction** |
| **Researcher** (Silent) | Triggers when retrieval confidence < 0.65 to fill syllabus gaps from approved web sources |
| **Summarizer** (On-Demand) | Generates 1-page cheat sheet, mistake log, flashcards via "Wrap Up Session" button |

### Mode 2 — Exam & Quiz Arena (On-Demand Drills)
| Component | Role |
|-----------|------|
| **PYQ Ranker** | Maps past papers to syllabus; ranks topics via prerequisite-boosted priority formula |
| **Quizmaster** | Generates timed/untimed drills (MCQ, numerical, derivations) from notes + PYQs + scraped banks |
| **Verifier** | Instant grading with exact page citations; enables "Discuss Mistakes in Study Room" handoff |

---

## 🌐 Hybrid Web Automation (95% API / 5% Browser)

| Path | Technology | Use Case | Latency |
|------|------------|----------|---------|
| **Fast (95%)** | **Tavily Search + Jina Reader API** | Verifier fact-checking, Researcher gap-filling | <1s |
| **Deep (5%)** | **Playwright + Browserless.io (CDP)** | Multi-step JS practice portals (LeetCode, Codeforces, etc.) | ~10-30s |

> **Key**: Playwright connects to `wss://chrome.browserless.io` via CDP — **no local Chromium binary** runs on your server.

---

## 📦 Tech Stack & Free Tiers

| Layer | Technology | Hosting | Free Tier |
|-------|------------|---------|-----------|
| **Frontend** | React 18, Vite, TypeScript, Tailwind, KaTeX | **Vercel** | Unlimited personal |
| **API Gateway** | Node.js, Express, JWT, Multer | **Render / Railway** | 750 hrs/mo |
| **AI Service** | Python 3.11, FastAPI, LangGraph, LangChain | **Render / Railway** | 750 hrs/mo |
| **Vector DB** | Qdrant Cloud (dense + BM25 sparse) | **Qdrant Cloud** | 1 GB RAM |
| **Main DB** | MongoDB Atlas | **MongoDB Atlas** | 512 MB |
| **Fast Web** | Tavily Search + Jina Reader | Direct API | 1k credits / 10M tokens |
| **Browser** | Playwright + Browserless.io | Direct API | 1k units (~8 hrs) |

---

## 🚀 Quick Start (Local Development)

### Prerequisites
- Node.js 20+
- Python 3.11+
- MongoDB Atlas and Qdrant Cloud accounts for database services

### 1. Clone & Install
```bash
git clone <repo> && cd Study-Guide

# Install the root task runner
npm install

# Install each JavaScript app independently
cd client && npm install && cd ..
cd server && npm install && cd ..

# Install the AI service
cd ai-service && pip install -r requirements.txt && cd ..
```

### 2. Configure Environment
```bash
cp .env.local.example .env.local
# Edit .env.local with your API keys (at minimum ANTHROPIC_API_KEY)
```

To enable Google sign-in, create a Google OAuth web client ID and add `http://localhost:3000` as an authorized JavaScript origin. Set the same client ID for `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` in the root `.env.local`. If you keep separate env files, put `VITE_GOOGLE_CLIENT_ID` in `client/.env` and `GOOGLE_CLIENT_ID` in `server/.env`; the IDs must match. Add your production frontend origin to the Google client as well. The server verifies Google ID tokens, so no client secret is exposed to the browser.

Set `MONGODB_URI` to a reachable MongoDB Atlas connection string and configure `QDRANT_URL` and `QDRANT_API_KEY` from Qdrant Cloud. The API gateway requires MongoDB to start; the AI service uses Qdrant for retrieval.

### 3. Start Services (3 terminals)

**Terminal 1 — Frontend:**
```bash
cd client && npm run dev
# → http://localhost:3000
```

**Terminal 2 — API Gateway:**
```bash
cd server && npm run dev
# → http://localhost:<PORT> (4000 by default; set in server/.env)
```

**Terminal 3 — AI Service:**
```bash
cd ai-service && uvicorn app.main:app --reload --port 8000
# → http://localhost:8000 (docs at /docs)
```

### 4. Configure Cloud Databases
Use MongoDB Atlas and Qdrant Cloud; set their connection values in `.env.local` before starting the services. The example file uses placeholders that must be replaced with your actual cloud connection values.

Run the startup helper to print the commands for the three application services:
```bash
./start-dev.sh
```

---

## ☁️ Production Deployment

### Frontend → Vercel
```bash
cd client
vercel --prod
# Set VITE_API_URL, VITE_AI_API_URL in Vercel dashboard
```

### API Gateway → Render/Railway
```bash
# Connect GitHub repo, set:
# - Build: npm install
# - Start: npm start
# - Env vars: MONGODB_URI, QDRANT_URL, JWT_SECRET, FRONTEND_URL, AI_SERVICE_URL
```

### AI Service → Render/Railway
```bash
# Connect GitHub repo, set:
# - Build: pip install -r requirements.txt && playwright install chromium
# - Start: uvicorn app.main:app --host 0.0.0.0 --port $PORT
# - Env vars: All from .env.example (MongoDB, Qdrant, LLM keys, Tavily, Jina, Browserless)
```

> **Note**: `playwright install chromium` is only needed in CI/build for the Deep Path worker. The runtime connects to Browserless via CDP.

---

## 📁 Project Structure

```
Study-Guide/
├── client/                    # React + Vite Frontend (Vercel)
│   ├── src/
│   │   ├── components/        # UI components (Layout, KatexRenderer, etc.)
│   │   ├── context/           # AuthContext, ThemeContext
│   │   ├── pages/             # Dashboard, StudyRoom, QuizArena, Auth
│   │   ├── services/          # API clients (axios)
│   │   └── styles/            # Tailwind + global CSS
│   ├── vite.config.js
│   └── package.json
│
├── server/                    # Node.js/Express API Gateway (Render/Railway)
│   ├── src/
│   │   ├── config/            # MongoDB connection
│   │   ├── middleware/        # Auth, validation, errors
│   │   ├── models/            # Mongoose models (User, Course, Quiz, etc.)
│   │   ├── routes/            # REST endpoints
│   │   └── index.js           # Express API entry
│   └── package.json
│
├── ai-service/                # Python FastAPI AI Engine (Render/Railway)
│   ├── app/
│   │   ├── core/              # Config, logging, database, web_clients
│   │   ├── api/v1/
│   │   │   ├── routers.py
│   │   │   └── endpoints/     # ingestion, retrieval, agents, graphs, mastery, verification
│   │   ├── agents/            # tutor, skeptic, quizmaster, summarizer, researcher, verifier, pyq_ranker
│   │   ├── graphs/            # LangGraph workflows (study_room, quiz_arena, ingestion, mastery_update)
│   │   ├── retrieval/         # hybrid_rag, dense, sparse, reranker
│   │   ├── ingestion/         # pdf_parser, latex_parser, chunker, embedder, indexer
│   │   ├── verification/      # structured_verifier, citation_checker
│   │   └── mastery/           # graph_updater, weakness_analyzer, prerequisite_booster
│   ├── requirements.txt
│   └── pyproject.toml
│
├── .env.example               # Production environment template
├── .env.local.example         # Local development template
├── start-dev.sh               # Local startup helper
└── package.json               # Root workspace (client + server)
```

---

## 🔑 Key Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ANTHROPIC_API_KEY` | Yes | Claude for frontier reasoning (Tutor/Skeptic/Quizmaster) |
| `OPENAI_API_KEY` | Alternative | GPT alternative |
| `MONGODB_URI` | Yes | MongoDB Atlas connection string |
| `QDRANT_URL` | Yes | Qdrant Cloud URL |
| `QDRANT_API_KEY` | Yes | Qdrant Cloud API key |
| `JWT_SECRET` | Yes | 32+ char secret for tokens |
| `TAVILY_API_KEY` | Recommended | Fast web search for Verifier/Researcher |
| `JINA_API_KEY` | Recommended | Clean article extraction |
| `BROWSERLESS_TOKEN` | Optional | Dynamic scraping for practice portals |

---

## 📖 API Reference

### API Gateway (Node/Express) — `http://localhost:4000/api`
| Endpoint | Description |
|----------|-------------|
| `POST /auth/register` | Register new user |
| `POST /auth/login` | Login, returns JWT |
| `GET /auth/me` | Get current user |
| `GET/POST /courses` | CRUD for courses/syllabi |
| `POST /documents/upload` | Upload PDF/LaTeX/DOCX |
| `POST /quizzes` | Generate quiz (triggers AI service) |
| `POST /quizzes/:id/submit` | Submit answers, get graded results |
| `GET /mastery/overview/:courseId` | Mastery stats + weakest topics |
| `GET /mastery/exam-priority/:courseId` | PYQ Ranker priority scores |

### AI Service (Python/FastAPI) — `http://localhost:8000/api/v1`
| Endpoint | Description |
|----------|-------------|
| `POST /ingestion/upload` | Queue document processing |
| `POST /retrieval/search` | Hybrid RAG search (dense + sparse) |
| `POST /agents/tutor` | Tutor agent response |
| `POST /agents/skeptic` | Skeptic challenge (2-tier) |
| `POST /agents/quizmaster` | Generate quiz questions |
| `POST /agents/summarizer` | Session wrap-up summary |
| `POST /graphs/study-room/run` | Execute Study Room LangGraph |
| `POST /graphs/quiz-arena/run` | Execute Quiz Arena LangGraph |
| `POST /verification/verify` | Structured fact verification |

---

## 🧪 Development Roadmap

- [x] **Scaffold & Cloud Wiring** — Folder structure, configs, cloud connections
- [ ] **Auth & Layout-Aware PDF Ingestion** — JWT + PyMuPDF chunking → Qdrant dense+sparse
- [ ] **Mode 1 — Study Room** — LangGraph: Router → Retriever → Verifier → Tutor/Skeptic + Summarizer
- [ ] **Mastery Graph & Background Sync** — MongoDB prerequisite DAG + FastAPI BackgroundTasks
- [ ] **Mode 2 — Quiz Arena + PYQ Ranker** — Priority formula + Quizmaster + "Discuss Mistakes" handoff
- [ ] **Hybrid Web Layer** — Tavily/Jina in Verifier/Researcher + Playwright worker for whitelisted portals
- [ ] **Evaluation Benchmarks** — Retrieval ablation, Skeptic false-correction rate, PYQ alignment

---

## 📄 License

MIT License — feel free to use for learning or production.

---

## 🤝 Contributing

1. Fork the repo
2. Create a feature branch
3. Make your changes
4. Run tests: `npm test` (client/server) + `pytest` (ai-service)
5. Submit a PR

---

**Built for students who want AI that actually knows their course material.**