"""Deployment boundaries; learner source is never executed by this module."""
import ipaddress
import os
from pathlib import Path
import time
from urllib.parse import urlsplit

from fastapi import HTTPException, Request
from starlette.responses import JSONResponse
from starlette.staticfiles import StaticFiles

from .accounts import connect, current_user, origin_check


def production():
    return os.getenv('APP_ENV') == 'production'


def runner_url():
    """Only server configuration selects the worker, never browser input."""
    value = os.getenv('RUNNER_URL', 'http://127.0.0.1:8001').rstrip('/')
    try:
        parsed = urlsplit(value)
        valid = parsed.scheme in {'http', 'https'} and parsed.hostname and parsed.port
        valid = valid and not (parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path)
        if valid and production() and parsed.scheme == 'http':
            try:
                address = ipaddress.ip_address(parsed.hostname)
                valid = address.is_private and not address.is_link_local and not address.is_unspecified
            except ValueError:
                valid = parsed.hostname in {'localhost', 'runner'} or parsed.hostname.endswith('.internal')
        if not valid:
            raise ValueError()
    except ValueError as exc:
        raise HTTPException(503, 'The private execution worker address needs deployment configuration.') from exc
    return value


def require_online_account(request: Request):
    if not production():
        return None
    if request.method not in {'GET', 'HEAD'}:
        origin_check(request)
    try:
        return current_user(request)
    except HTTPException as exc:
        if exc.status_code != 401:
            raise
        raise HTTPException(401, 'Please sign in to run code or use AI online. Lessons and written hints remain available as a guest.') from exc


def execution_access(request: Request):
    user = require_online_account(request)
    if user is None:
        return
    now = int(time.time())
    ip = request.client.host if request.client else 'unknown'
    limits = [(f'user:{user["id"]}', 60, 12), (f'user:{user["id"]}', 86400, 200),
              (f'ip:{ip}', 60, 30), ('all', 60, 60), ('all', 86400, 1000)]
    with connect() as db:
        db.execute('CREATE TABLE IF NOT EXISTS execution_usage (owner TEXT, period INTEGER, bucket INTEGER, count INTEGER NOT NULL, PRIMARY KEY(owner,period,bucket))')
        db.execute('BEGIN IMMEDIATE')
        db.execute('DELETE FROM execution_usage WHERE bucket * period < ?', (now - 172800,))
        for owner, period, limit in limits:
            bucket = now // period
            row = db.execute('SELECT count FROM execution_usage WHERE owner=? AND period=? AND bucket=?', (owner, period, bucket)).fetchone()
            if row and row['count'] >= limit:
                raise HTTPException(429, 'Online practice limit reached. Review your lesson and retry after the cooldown.',
                                    headers={'Retry-After': str(period - now % period)})
        for owner, period, _ in limits:
            db.execute('INSERT INTO execution_usage VALUES(?,?,?,1) ON CONFLICT(owner,period,bucket) DO UPDATE SET count=count+1',
                       (owner, period, now // period))


class BodyLimitMiddleware:
    """Bound HTTP bodies, including chunked uploads, before JSON parsing."""
    def __init__(self, app, limit=131072):
        self.app, self.limit = app, limit

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            return await self.app(scope, receive, send)
        data = bytearray()
        while True:
            message = await receive()
            if message['type'] == 'http.disconnect':
                return
            chunk = message.get('body', b'')
            if len(data) + len(chunk) > self.limit:
                response = JSONResponse({'detail': 'Request is too large. Use a smaller code sample.'}, status_code=413)
                return await response(scope, receive, send)
            data.extend(chunk)
            if not message.get('more_body', False):
                break
        delivered = False

        async def bounded_receive():
            nonlocal delivered
            if not delivered:
                delivered = True
                return {'type': 'http.request', 'body': bytes(data), 'more_body': False}
            return await receive()

        await self.app(scope, bounded_receive, send)


def mount_frontend(app):
    directory = os.getenv('FRONTEND_DIST')
    if directory:
        path = Path(directory)
        if not (path / 'index.html').is_file():
            raise RuntimeError('Build the frontend before starting the deployment image.')
        # Register after API routes so /api is never rewritten to the website.
        app.mount('/', StaticFiles(directory=path, html=True), name='frontend')
