"""The forecaster as a Vercel function, next to the app. It is the same service as `npm run forecast`."""
import sys
from pathlib import Path
from fastapi import FastAPI

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "forecast"))
import app as service

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.get("/api/ahead")(service.up)
app.post("/api/ahead")(service.ahead)
