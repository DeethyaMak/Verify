# Verify

An LLM-assisted chatbot that helps improve code quality, combining an LLM
pipeline with AST-based analysis. React frontend, FastAPI backend.

## Structure

- `frontend/` — React + TypeScript app (Vite)
- `backend/` — FastAPI app

## Getting Started

### Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # then fill in your OPENROUTER_API_KEY
uvicorn main:app --reload
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```
