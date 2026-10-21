from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import CORS_ORIGINS
from app.routes.review import router as review_router

app = FastAPI(title="Verify API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
)
app.include_router(review_router)


@app.get("/health")
def health():
    return {"status": "ok"}
