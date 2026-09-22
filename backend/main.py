from fastapi import FastAPI

app = FastAPI(title="Verify API")


@app.get("/health")
def health():
    return {"status": "ok"}
