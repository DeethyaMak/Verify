from fastapi import FastAPI

from app.routes.review import router as review_router

app = FastAPI(title="Verify API")
app.include_router(review_router)


@app.get("/health")
def health():
    return {"status": "ok"}
