from pathlib import Path
from fastapi.responses import Response
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from diverge import InvalidWords, Unavailable, analyze

app = FastAPI(docs_url=None, redoc_url=None)


class Submission(BaseModel):
    words: list[str]


def evaluate(words, validate_only):
    try:
        return analyze(words, validate_only=validate_only)
    except InvalidWords as exc:
        raise HTTPException(422, detail=exc.errors) from exc
    except Unavailable as exc:
        raise HTTPException(503, detail=str(exc)) from exc


@app.get("/api/v1/health")
async def health():
    evaluate("apple gravity democracy volcano silence telescope nostalgia oxygen pyramid algorithm".split(), False)
    return {"ready": True}


@app.post("/api/v1/validate")
async def validate(body: Submission):
    return evaluate(body.words, True)


@app.post("/api/v1/analyze")
async def analyze_submission(body: Submission):
    return evaluate(body.words, False)



WEB = Path(__file__).resolve().parent / "web"


@app.get("/")
async def home():
    return Response((WEB / "index.html").read_bytes(), media_type="text/html")


@app.get("/assets/{name}")
async def asset(name: str):
    types = {"explore.js": "text/javascript", "style.css": "text/css", "app.js": "text/javascript", "planet.svg": "image/svg+xml"}
    if name not in types:
        raise HTTPException(404)
    return Response((WEB / name).read_bytes(), media_type=types[name])
