#!/bin/bash
# =============================================================================
# StudyGuide AI - Local Development Startup Script
# Runs all three services natively (no Docker required)
# =============================================================================

set -e

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}╔═══════════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║          StudyGroup AI - Local Development Startup               ║${NC}"
echo -e "${BLUE}╚═══════════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Check for .env.local
if [ ! -f .env.local ]; then
    echo -e "${YELLOW}⚠️  .env.local not found. Copying from .env.local.example...${NC}"
    cp .env.local.example .env.local
    echo -e "${YELLOW}   Please edit .env.local with your API keys before continuing.${NC}"
    echo ""
    read -p "Press Enter after editing .env.local, or Ctrl+C to exit..."
fi

# Load environment
export $(grep -v '^#' .env.local | xargs)

echo -e "${GREEN}Starting services...${NC}"
echo ""

# Terminal 1: Frontend (Vite)
echo -e "${BLUE}━━━ Terminal 1: Frontend (React + Vite) ━━━${NC}"
echo "  cd client && npm run dev"
echo "  → http://localhost:3000"
echo ""

# Terminal 2: API Gateway (Node/Express)
echo -e "${BLUE}━━━ Terminal 2: API Gateway (Node + Express) ━━━${NC}"
echo "  cd server && npm run dev"
echo "  → http://localhost:4000"
echo ""

# Terminal 3: AI Service (Python/FastAPI)
echo -e "${BLUE}━━━ Terminal 3: AI Service (Python + FastAPI) ━━━${NC}"
echo "  cd ai-service && uvicorn app.main:app --reload --port 8000"
echo "  → http://localhost:8000 (docs at /docs)"
echo ""

# Optional: Local databases
echo -e "${BLUE}━━━ Optional: Local Databases (Docker) ━━━${NC}"
echo "  docker run -d -p 27017:27017 --name mongodb mongo:7"
echo "  docker run -d -p 6333:6333 -p 6334:6334 --name qdrant qdrant/qdrant:v1.9.0"
echo "  docker run -d -p 6379:6379 --name redis redis:7-alpine"
echo ""

echo -e "${GREEN}✅ Setup complete! Open 3 terminals and run the commands above.${NC}"
echo ""
echo -e "${YELLOW}Note: For AI features, you need at least one LLM API key in .env.local${NC}"
echo -e "${YELLOW}      For web research, add TAVILY_API_KEY and JINA_API_KEY${NC}"
echo -e "${YELLOW}      For dynamic scraping, add BROWSERLESS_TOKEN${NC}"