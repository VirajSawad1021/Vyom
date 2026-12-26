"""Vyom's forecaster. It gets a list of daily totals and nothing else: no names, no dates, no files. It keeps nothing."""
from contextlib import asynccontextmanager
from fastapi import FastAPI
from pydantic import BaseModel, Field
from typing import Annotated
import models

@asynccontextmanager
async def warm(_):
    """Loading the models takes seconds the first time, so it happens before the first shop asks."""
    week = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0] * 8
    models.trained(week)
    models.pretrained([week])
    yield

app = FastAPI(title="Vyom forecast", lifespan=warm, docs_url=None, redoc_url=None, openapi_url=None)
Total = Annotated[float, Field(ge=0, le=1e12, allow_inf_nan=False)]

class Past(BaseModel):
    values: list[Total] = Field(min_length=models.ENOUGH, max_length=models.MOST)

@app.get("/")
def up():
    return {"ok": True}

@app.post("/")
def ahead(past: Past):
    return models.ahead(past.values)
