# Verify

A web app with a React frontend and a FastAPI backend.

## Structure

- `frontend/` — React app
- `backend/` — FastAPI app

## Getting Started

### Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

### Frontend

```bash
cd frontend
npm install
npm start
```
