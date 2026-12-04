from pathlib import Path
import os
from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parents[1] / '.env', override=False)

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .practice import router as practice_router
from .accounts import router as account_router
from .tutor import router as tutor_router
from .visualization import router as visualization_router
from .engagement import router as engagement_router
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import request_validation_exception_handler
from fastapi.responses import JSONResponse
from .deployment import BodyLimitMiddleware, mount_frontend
from .storage import DatabaseUnavailable

app = FastAPI(
    title="CodeQuest AI API",
    version="0.5.0",
    description="Learning API. Student code is forwarded only to a separate isolated runner.",
)
app.add_middleware(BodyLimitMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.environ.get('APP_ORIGIN', '')] if os.getenv('APP_ENV') == 'production' else ["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-CodeQuest-Owner"],
)

app.include_router(practice_router)
app.include_router(account_router)
app.include_router(tutor_router)
app.include_router(visualization_router)
app.include_router(engagement_router)


@app.exception_handler(DatabaseUnavailable)
async def storage_unavailable(request, exception):
    return JSONResponse(status_code=503, content={'detail': 'Account storage is temporarily unavailable. Please retry shortly.'}, headers={'Cache-Control': 'no-store'})


@app.exception_handler(RequestValidationError)
async def redact_account_validation(request, exception):
    if request.url.path.startswith('/api/community/'):
        return JSONResponse(status_code=422, content={'detail':'Check your display name and account, then retry.'})
    if request.url.path.startswith('/api/auth/drafts'):
        return JSONResponse(status_code=422, content={'detail':'Drafts need a valid account and at most 12,000 code characters.'})
    if request.url.path.startswith('/api/tutor/'):
        return JSONResponse(status_code=422, content={'detail': 'Check the challenge, code length, hint level (1–3), and execution context.'})
    if request.url.path.startswith(('/api/auth/', '/api/tutor/', '/api/community/')):
        # Default validation details can echo input, including passwords.
        return JSONResponse(status_code=422, content={'detail': 'Check your fields. Use a valid email, a name up to 60 characters, and a password of 10–128 characters.'})
    return await request_validation_exception_handler(request, exception)


@app.middleware('http')
async def account_cache_control(request, call_next):
    response = await call_next(request)
    if request.url.path.startswith(('/api/auth/', '/api/tutor/', '/api/community/', '/api/practice/')):
        response.headers['Cache-Control'] = 'no-store'
    return response


@app.get("/api/health", tags=["system"])
def health_check() -> dict[str, str]:
    """Return service status. Keep this service separate from future code execution."""
    return {"status": "ok", "phase": "5", "message": "Learning API is ready."}


mount_frontend(app)
