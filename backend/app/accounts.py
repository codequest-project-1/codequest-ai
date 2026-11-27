"""Local SQLite accounts. Never store passwords or raw session tokens."""
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import threading
import time
from contextlib import contextmanager

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from .rewards import ANSWERS, complete, rewards, unlocked

router = APIRouter(prefix='/api/auth', tags=['accounts'])
COOKIE = 'codequest_session'
LIFETIME = 7 * 86400
LESSONS = set(ANSWERS)
attempts: dict[str, list[float]] = {}
attempt_lock = threading.Lock()


@contextmanager
def connect():
    path = Path(os.getenv('ACCOUNTS_DB', str(Path(__file__).resolve().parents[1] / 'data/accounts.sqlite3')))
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    db.executescript('''
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
          salt TEXT NOT NULL, password_hash TEXT NOT NULL, progress TEXT NOT NULL DEFAULT '{}');
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires REAL NOT NULL);
        CREATE TABLE IF NOT EXISTS drafts (
          user_id TEXT NOT NULL REFERENCES users(id), challenge_id TEXT NOT NULL,
          code TEXT NOT NULL, updated_at REAL NOT NULL,
          PRIMARY KEY(user_id, challenge_id));
        CREATE TABLE IF NOT EXISTS coding_progress (
          user_id TEXT NOT NULL REFERENCES users(id), challenge_id TEXT NOT NULL,
          help_level INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0,
          solve_mode TEXT, completed_on TEXT, checks INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY(user_id, challenge_id));
        CREATE TABLE IF NOT EXISTS learning_activity (
          user_id TEXT NOT NULL REFERENCES users(id), activity_key TEXT NOT NULL,
          day TEXT NOT NULL, PRIMARY KEY(user_id, activity_key));
        CREATE TABLE IF NOT EXISTS public_profiles (
          user_id TEXT PRIMARY KEY REFERENCES users(id), alias TEXT NOT NULL DEFAULT '',
          visible INTEGER NOT NULL DEFAULT 1);
    ''')
    try:
        with db:
            yield db
    finally:
        db.close()


def origin_check(request: Request):
    allowed = set() if os.getenv('APP_ENV') == 'production' else {'http://localhost:5173', 'http://127.0.0.1:5173'}
    if os.getenv('APP_ORIGIN'):
        allowed.add(os.environ['APP_ORIGIN'])
    if request.headers.get('origin') not in allowed:
        raise HTTPException(403, 'This request must come from CodeQuest.')


def throttle(request: Request):
    key = request.client.host if request.client else 'local'
    now = time.time()
    with attempt_lock:
        for ip in list(attempts):
            attempts[ip] = [stamp for stamp in attempts[ip] if stamp > now - 300]
            if not attempts[ip]:
                del attempts[ip]
        if len(attempts) >= 2048 or len(attempts.get(key, [])) >= 20:
            raise HTTPException(429, 'Too many account attempts. Please wait five minutes.')
        attempts.setdefault(key, []).append(now)


def password_hash(password: str, salt: str):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=32768, r=8, p=3, maxmem=64 * 1024 * 1024).hex()


def public_user(row):
    with connect() as db:
        profile = db.execute('SELECT alias,visible FROM public_profiles WHERE user_id=?', (row['id'],)).fetchone()
    ready = bool(profile and profile['visible'] and re.fullmatch(r'[\w -]{2,24}', profile['alias']))
    return {'id': row['id'], 'name': row['name'], 'email': row['email'], 'needs_display_name':not ready}


def session_hash(token: str):
    return hashlib.sha256(token.encode()).hexdigest()


def current_user(request: Request):
    token = request.cookies.get(COOKIE, '')
    if not token or len(token) > 128:
        raise HTTPException(401, 'Please sign in again.')
    with connect() as db:
        row = db.execute('SELECT users.* FROM users JOIN sessions ON users.id=sessions.user_id WHERE sessions.token_hash=? AND sessions.expires>?', (session_hash(token), time.time())).fetchone()
    if not row:
        raise HTTPException(401, 'Please sign in again.')
    return row


def start_session(response: Response, user_id: str):
    token = secrets.token_urlsafe(32)
    with connect() as db:
        db.execute('DELETE FROM sessions WHERE expires < ?', (time.time(),))
        db.execute('INSERT INTO sessions VALUES (?, ?, ?)', (session_hash(token), user_id, time.time() + LIFETIME))
    response.set_cookie(COOKIE, token, max_age=LIFETIME, httponly=True, secure=os.getenv('COOKIE_SECURE') == '1', samesite='strict', path='/')
    response.headers['Cache-Control'] = 'no-store'


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=10, max_length=128)


class Registration(Credentials):
    name: str = Field(min_length=1, max_length=60)


def normalize_email(email: str):
    email = email.strip().casefold()
    if not re.fullmatch(r'[^@\s]{1,64}@[^@\s.]+(?:\.[^@\s.]+)+', email):
        raise HTTPException(422, 'Enter a valid email address.')
    return email


@router.post('/signup', dependencies=[Depends(origin_check), Depends(throttle)], status_code=201)
def signup(body: Registration, response: Response):
    email = normalize_email(body.email)
    name = body.name.strip()
    if not name:
        raise HTTPException(422, 'Enter your name.')
    user_id, salt = secrets.token_hex(16), secrets.token_hex(16)
    hashed = password_hash(body.password, salt)
    try:
        with connect() as db:
            db.execute('INSERT INTO users(id,name,email,salt,password_hash) VALUES (?,?,?,?,?)', (user_id, name, email, salt, hashed))
            db.execute('INSERT INTO public_profiles(user_id,alias,visible) VALUES(?,?,1)', (user_id, ''))
    except sqlite3.IntegrityError as exc:
        raise HTTPException(409, 'An account with this email already exists. Please sign in.') from exc
    start_session(response, user_id)
    return public_user({'id':user_id,'name':name,'email':email})


@router.post('/signin', dependencies=[Depends(origin_check), Depends(throttle)])
def signin(body: Credentials, response: Response):
    email = normalize_email(body.email)
    with connect() as db:
        row = db.execute('SELECT * FROM users WHERE email=?', (email,)).fetchone()
    # Do comparable hashing work for unknown users to reduce timing differences.
    hashed = password_hash(body.password, row['salt'] if row else '00' * 16)
    if not row or not hmac.compare_digest(hashed, row['password_hash']):
        raise HTTPException(401, 'Email or password is incorrect.')
    start_session(response, row['id'])
    return public_user(row)


@router.get('/me')
def me(response: Response, user=Depends(current_user)):
    response.headers['Cache-Control'] = 'no-store'
    return public_user(user)


@router.post('/signout', dependencies=[Depends(origin_check)])
def signout(request: Request, response: Response):
    with connect() as db:
        db.execute('DELETE FROM sessions WHERE token_hash=?', (session_hash(request.cookies.get(COOKIE, '')),))
    response.delete_cookie(COOKIE, path='/')
    return {'status': 'signed_out'}


@router.get('/progress')
def progress(response: Response, user=Depends(current_user)):
    response.headers['Cache-Control'] = 'no-store'
    return json.loads(user['progress'])


class ProgressEvent(BaseModel):
    lesson_id: str = Field(max_length=30)
    read: bool = False
    question: int | None = Field(default=None, ge=0, le=1)
    answer: int | None = Field(default=None, ge=0, le=2)


@router.post('/progress', dependencies=[Depends(origin_check)])
def update_progress(body: ProgressEvent, user=Depends(current_user)):
    if body.lesson_id not in LESSONS:
        raise HTTPException(422, 'Unknown lesson.')
    with connect() as db:
        # Serialize read/merge/write so simultaneous lesson updates are not lost.
        db.execute('BEGIN IMMEDIATE')
        data = json.loads(db.execute('SELECT progress FROM users WHERE id=?', (user['id'],)).fetchone()['progress'])
        was_complete = complete(body.lesson_id, data)
        if not unlocked(body.lesson_id, data):
            raise HTTPException(403, 'Complete the previous mission to unlock this lesson.')
        if body.question is not None and (body.question >= len(ANSWERS[body.lesson_id]) or body.answer != ANSWERS[body.lesson_id][body.question]):
            raise HTTPException(422, 'That answer is not correct. Try the checkpoint again.')
        item = data.setdefault(body.lesson_id, {'read': False, 'passed': []})
        item['read'] = item['read'] or body.read
        if body.question is not None:
            item['passed'] = sorted(set(item['passed'] + [body.question]))
        db.execute('UPDATE users SET progress=? WHERE id=?', (json.dumps(data), user['id']))
        if not was_complete and complete(body.lesson_id, data):
            from .engagement import activity, today
            activity(db, user['id'], 'lesson:' + body.lesson_id, today())
    return data


@router.get('/rewards')
def account_rewards(response: Response, user=Depends(current_user)):
    response.headers['Cache-Control'] = 'no-store'
    from .engagement import summary
    return summary(user['id'])


class Draft(BaseModel):
    owner_id: str = Field(max_length=64)
    code: str = Field(max_length=12000)


@router.get('/drafts')
def drafts(response: Response, owner_id: str, user=Depends(current_user)):
    if owner_id != user['id']:
        raise HTTPException(409, 'Your account changed. Reload before saving code.')
    response.headers['Cache-Control'] = 'no-store'
    with connect() as db:
        return {row['challenge_id']: row['code'] for row in db.execute('SELECT challenge_id,code FROM drafts WHERE user_id=?', (user['id'],))}


@router.post('/drafts/{challenge_id}', dependencies=[Depends(origin_check)])
def save_draft(challenge_id: str, body: Draft, user=Depends(current_user)):
    from .challenges import get_challenge
    if body.owner_id != user['id']:
        raise HTTPException(409, 'Your account changed. Reload before saving code.')
    if get_challenge(challenge_id) is None:
        raise HTTPException(422, 'Unknown challenge.')
    with connect() as db:
        db.execute('INSERT INTO drafts(user_id,challenge_id,code,updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id,challenge_id) DO UPDATE SET code=excluded.code,updated_at=excluded.updated_at',
                   (user['id'], challenge_id, body.code, time.time()))
    return {'status':'saved'}
