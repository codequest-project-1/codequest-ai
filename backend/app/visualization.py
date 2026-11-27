from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, ValidationError
from .practice import runner_call
from .deployment import execution_access

router = APIRouter(prefix='/api/practice', tags=['visualization'])


class TraceRequest(BaseModel):
    code: str = Field(min_length=1, max_length=12000)


class Frame(BaseModel):
    line: int = Field(ge=1, le=12000)
    variables: dict[str, str]
    changed: list[str]
    stdout: str = Field(max_length=2000)
    explanation: str = Field(max_length=2000)


class Trace(BaseModel):
    status: Literal['ok', 'error', 'unsupported', 'limit']
    frames: list[Frame] = Field(max_length=60)
    message: str = Field(max_length=2000)
    stdout: str = Field(max_length=2000)
    error: str = Field(max_length=2000)


@router.post('/trace', dependencies=[Depends(execution_access)])
def trace(body: TraceRequest):
    result = runner_call('/run', {'code':body.code, 'trace':True})
    if result.get('status') != 'ok':
        raise HTTPException(422, 'Visualization reached an execution limit or could not start. Try a smaller supported program.')
    try:
        return Trace.model_validate_json(result['stdout']).model_dump()
    except (KeyError, ValueError, ValidationError) as exc:
        raise HTTPException(502, 'The trace could not be read. Check that the Phase 5 runner image has been built.') from exc
