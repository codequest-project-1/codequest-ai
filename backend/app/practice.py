import json
import os
import urllib.error
import urllib.request
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from .challenges import CHALLENGES, TESTS, get_challenge, get_tests
from .solutions import SOLUTIONS
from .engagement import actor, record_help, record_check

router = APIRouter(prefix="/api/practice", tags=["practice"])


class Submission(BaseModel):
    challenge_id: str = Field(max_length=40)
    code: str = Field(min_length=1, max_length=12000)


class RunResult(BaseModel):
    status: Literal["ok", "error", "timeout", "output_limit"]
    stdout: str = Field(max_length=20000)
    stderr: str = Field(max_length=20000)
    exit_code: int | None = None


def runner_call(path: str, payload: dict | None = None):
    token = os.getenv("RUNNER_TOKEN")
    if not token:
        raise HTTPException(503, "Execution setup required: configure the separate Docker runner. See docs/EXECUTION.md.")
    # Fixed loopback address: clients cannot choose a URL or access arbitrary services.
    request = urllib.request.Request(
        "http://127.0.0.1:8001" + path,
        data=json.dumps(payload).encode() if payload is not None else None,
        headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.loads(response.read(400000))
    except urllib.error.HTTPError as exc:
        try:
            detail = json.loads(exc.read(4096)).get('detail', {})
            error_code = detail.get('code') if isinstance(detail, dict) else None
        except (ValueError, AttributeError):
            error_code = None
        if exc.code in {401,403}:
            message = 'The backend and execution worker connection does not match. Restart both together with python scripts/start_execution.py.'
        elif exc.code == 429:
            message = 'The execution worker is running another submission. Wait a moment, then try again.'
        else:
            message = {
                'docker_missing':'Docker could not be found. Start the project using python scripts/start_execution.py.',
                'docker_offline':'Docker is not ready. Open Docker Desktop, wait for Engine running, then try again.',
                'image_missing':'The Python runner image is missing. Build it with docker build -t codequest-python:phase5 ./execution-service.',
                'cleanup_pending':'Docker cleanup is still pending. Wait for Docker to recover and retry; restart the project services if it persists.',
            }.get(error_code, 'The execution worker could not complete the request. Check Docker Desktop and restart the project services if needed.')
        raise HTTPException(429 if exc.code == 429 else 503, message) from exc
    except (OSError, ValueError) as exc:
        raise HTTPException(503, "Execution worker is offline. Start it using docs/EXECUTION.md.") from exc


@router.get("/challenges")
def challenges():
    return CHALLENGES


@router.get('/status')
def execution_status():
    return runner_call('/health')


@router.get('/challenges/{challenge_id}/solution')
def solution(challenge_id: str, request: Request):
    challenge = get_challenge(challenge_id)
    if challenge is None:
        raise HTTPException(404, 'No reference solution for this challenge.')
    user = actor(request)
    if user: record_help(user['id'], challenge_id, 2)
    if challenge_id.startswith('weekly-'):
        from .weekly import quest
        reference = quest()['solution']
    else:
        reference = SOLUTIONS[challenge_id]
    return {'challenge_id':challenge_id,'title':challenge['title'],'expected_output':challenge['expected'],'source':'authored_reference',**reference}


@router.get('/weekly')
def weekly():
    from .weekly import quest
    data = quest()
    return {key:value for key,value in data.items() if key not in {'tests','solution'}}


@router.post('/challenges/{challenge_id}/help')
def written_help(challenge_id: str, request: Request):
    if get_challenge(challenge_id) is None:
        raise HTTPException(404, 'Unknown challenge.')
    user = actor(request)
    if user: record_help(user['id'], challenge_id, 1)
    return {'status':'recorded'}


@router.post("/run")
def run(submission: Submission):
    challenge = get_challenge(submission.challenge_id)
    if not challenge:
        raise HTTPException(404, "The weekly quest changed. Reload to open the current quest." if submission.challenge_id.startswith('weekly-') else "Unknown challenge")
    result = RunResult(**runner_call("/run", {"code": submission.code}))
    return {**result.model_dump(), "passed": result.status == "ok" and result.stdout.strip() == challenge["expected"]}


@router.get('/challenges/{challenge_id}/tests')
def test_cases(challenge_id: str):
    if get_challenge(challenge_id) is None:
        raise HTTPException(404, 'Unknown challenge')
    return get_tests(challenge_id)


class CaseResult(BaseModel):
    stdout: str = Field(max_length=2000)
    error: str = Field(max_length=1000)
    passed: bool


@router.post('/check')
def check(submission: Submission, request: Request):
    if get_challenge(submission.challenge_id) is None:
        raise HTTPException(404, 'The weekly quest changed. Reload to open the current quest.' if submission.challenge_id.startswith('weekly-') else 'Unknown challenge')
    user = actor(request)
    cases = get_tests(submission.challenge_id)
    result = RunResult(**runner_call('/run', {'code':submission.code, 'cases':cases}))
    if result.status != 'ok':
        return {'status':result.status,'passed':False,'cases':[], 'message':'Check stopped at the execution limit or a runner error. No complete test result is available. Try Run code to inspect your program.'}
    try:
        rows = json.loads(result.stdout)['cases']
        if len(rows) != len(cases):
            raise ValueError()
        validated = [CaseResult(**row).model_dump() for row in rows]
    except (ValueError, TypeError, KeyError) as exc:
        raise HTTPException(502, 'The checker could not read a complete result. Try Run code to inspect your program.') from exc
    # Grade in the API from the trusted expected output, not a browser/worker
    # supplied passed flag. These public educational checks are not anti-cheating.
    for spec,row in zip(cases,validated):
        row['passed'] = not row['error'] and row['stdout'].strip() == spec['expected'].strip()
    passed = all(row['passed'] for row in validated)
    reward = record_check(user['id'], submission.challenge_id, passed) if user else None
    return {'status':'ok','passed':passed,'reward':reward,'cases':[{**spec, **row} for spec,row in zip(cases,validated)], 'message':'Review all inputs, expected output and your output. These checks do not prove correctness for every possible input.'}
