from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.config import CORS_ORIGINS
from app.db.errors import StoreError
from app.routes.documents import router as documents_router
from app.routes.fixes import router as fixes_router
from app.routes.history import router as history_router
from app.routes.jobs import router as jobs_router
from app.routes.languages import router as languages_router
from app.routes.projects import router as projects_router
from app.routes.review import router as review_router
from app.routes.versions import router as versions_router

app = FastAPI(title="Verify API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type", "X-Device-Id"],  # X-Device-Id counts guest reviews
    expose_headers=["Content-Disposition"],  # the name of an exported report
)
app.include_router(review_router)
app.include_router(history_router)
app.include_router(languages_router)
app.include_router(projects_router)
app.include_router(versions_router)
app.include_router(fixes_router)
app.include_router(documents_router)
app.include_router(jobs_router)


@app.exception_handler(StoreError)
def store_error(_: Request, exc: StoreError) -> JSONResponse:
    content = {"detail": exc.detail, **({"code": exc.code} if exc.code else {})}
    return JSONResponse(status_code=exc.status_code, content=content)


@app.get("/health")
def health():
    return {"status": "ok"}
