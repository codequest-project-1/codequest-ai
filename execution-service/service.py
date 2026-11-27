"""Private local runner. Only this process has Docker access; never the learning API."""
import asyncio
import hmac
import os
import shutil
import uuid
import json

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(title="CodeQuest private execution worker")
busy = asyncio.Lock()
IMAGE = "codequest-python:phase5"
OUTPUT_LIMIT = 16000
pending_cleanup: set[str] = set()


class Source(BaseModel):
    code: str = Field(min_length=1, max_length=12000)
    trace: bool = False
    cases: list[dict] | None = Field(default=None, min_length=1, max_length=3)


def authenticate(authorization: str | None):
    token = os.getenv("RUNNER_TOKEN", "")
    if len(token) < 32 or not hmac.compare_digest(authorization or "", "Bearer " + token):
        raise HTTPException(401, {'code':'authentication_failed','message':'Worker authentication required'})


async def docker(*args, timeout=4):
    process = await asyncio.create_subprocess_exec("docker", *args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
    try:
        out, err = await asyncio.wait_for(process.communicate(), timeout)
        return process.returncode, out, err
    except asyncio.TimeoutError:
        process.kill()
        await process.wait()
        raise


def command(name):
    runtime = os.getenv('RUNNER_RUNTIME', '')
    if runtime not in {'', 'runsc'} or (os.getenv('APP_ENV') == 'production' and runtime != 'runsc'):
        raise HTTPException(503, {'code':'runtime_missing','message':'The required sandbox runtime is not configured'})
    return ["docker", "run", *(['--runtime=runsc'] if runtime else []), "--rm", "--pull=never", "-i", "--name", name,
            "--network=none", "--read-only", "--cap-drop=ALL",
            "--security-opt=no-new-privileges", "--user=10001:10001",
            "--memory=128m", "--memory-swap=128m", "--cpus=0.5", "--pids-limit=32",
            "--ulimit", "cpu=2:2", "--ulimit", "nofile=64:64",
            "--tmpfs", "/tmp:rw,noexec,nosuid,size=16m", IMAGE]


async def remove_container(name):
    """Only remove this worker's recorded UUID; confirm removal with Docker."""
    try:
        code, _, error = await docker('rm', '-f', name)
        if code and b'No such container' not in error:
            return False
        code, _, error = await docker('container', 'inspect', name)
        return code != 0 and b'No such container' in error
    except (OSError, asyncio.TimeoutError):
        return False


async def docker_ready():
    if not shutil.which('docker'):
        raise HTTPException(503, {'code':'docker_missing','message':'Docker is not installed'})
    try:
        code, _, _ = await docker('info', '--format', '{{.OSType}}')
        if code:
            raise HTTPException(503, {'code':'docker_offline','message':'Docker engine is not ready'})
        command('codequest-readiness-check')  # Validate the configured runtime without launching code.
        if os.getenv('RUNNER_RUNTIME') == 'runsc':
            code, runtimes, _ = await docker('info', '--format', '{{json .Runtimes}}')
            if code or 'runsc' not in json.loads(runtimes):
                raise HTTPException(503, {'code':'runtime_missing','message':'Install the required sandbox runtime first'})
        code, _, _ = await docker('image', 'inspect', IMAGE)
        if code:
            raise HTTPException(503, {'code':'image_missing','message':'Build the execution image first'})
    except (OSError, ValueError, TypeError, asyncio.TimeoutError) as exc:
        raise HTTPException(503, {'code':'docker_offline','message':'Docker engine is not ready'}) from exc


@app.get('/health')
async def health(authorization: str | None = Header(default=None)):
    authenticate(authorization)
    await docker_ready()
    return {'status':'busy' if busy.locked() else 'cleanup_pending' if pending_cleanup else 'ready'}


@app.post("/run")
async def run(source: Source, authorization: str | None = Header(default=None)):
    authenticate(authorization)
    if busy.locked():
        raise HTTPException(429, {'code':'worker_busy','message':'Worker busy; retry shortly'})
    async with busy:
        await docker_ready()
        for old_name in tuple(pending_cleanup):
            if await remove_container(old_name):
                pending_cleanup.discard(old_name)
        if pending_cleanup:
            raise HTTPException(503, {'code':'cleanup_pending','message':'Docker cleanup needs attention before another run'})
        name = "codequest-" + uuid.uuid4().hex
        process = None
        chunks = [bytearray(), bytearray()]
        total = 0
        overflow = asyncio.Event()
        readers = None
        overflow_wait = None
        output_limit = 64000 if source.trace or source.cases else OUTPUT_LIMIT

        async def collect(stream, index):
            nonlocal total
            while data := await stream.read(1024):
                remaining = max(0, output_limit - total)
                chunks[index].extend(data[:remaining])
                total += len(data)
                if total > output_limit:
                    overflow.set()

        async def execute():
            nonlocal readers, overflow_wait
            process.stdin.write(json.dumps({'code':source.code, 'trace':source.trace, 'cases':source.cases}).encode())
            await process.stdin.drain()
            process.stdin.close()
            readers = asyncio.gather(collect(process.stdout, 0), collect(process.stderr, 1), process.wait())
            overflow_wait = asyncio.create_task(overflow.wait())
            await asyncio.wait([readers, overflow_wait], return_when=asyncio.FIRST_COMPLETED)
            if overflow.is_set():
                raise OverflowError
            await readers

        status = "error"
        try:
            process = await asyncio.create_subprocess_exec(*command(name), stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
            # Keep draining pipes while cleanup stops the container. Cancelling
            # readers on timeout can deadlock subprocess.wait on full pipes.
            await asyncio.wait_for(execute(), timeout=5)
            status = "ok" if process.returncode == 0 else "error"
        except asyncio.TimeoutError:
            status = "timeout"
        except OverflowError:
            status = "output_limit"
        except (OSError, BrokenPipeError):
            status = "error"
        finally:
            # Killing the CLI alone does not stop a running container.
            # Remove only the generated name for this submission.
            if not await remove_container(name):
                pending_cleanup.add(name)
            if process and process.returncode is None:
                process.kill()
            try:
                if readers:
                    await asyncio.wait_for(readers, timeout=3)
                elif process:
                    await process.communicate()
            except asyncio.TimeoutError:
                pending_cleanup.add(name)
            finally:
                if status != 'ok':
                    # A slow Docker create may finish after the first rm saw
                    # no container. Recheck this exact UUID after the CLI exits.
                    if status == 'timeout':
                        await asyncio.sleep(1)
                    if await remove_container(name):
                        pending_cleanup.discard(name)
                    else:
                        pending_cleanup.add(name)
            if overflow_wait:
                overflow_wait.cancel()
        return {"status": status, "stdout": chunks[0].decode(errors="replace"), "stderr": chunks[1].decode(errors="replace"), "exit_code": process.returncode if process else None}
