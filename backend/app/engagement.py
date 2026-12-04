"""Durable, account-owned learning rewards. No student source is executed here."""
from datetime import date, datetime, timedelta, timezone
import json
import re

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from .accounts import COOKIE, connect, current_user, origin_check
from .challenges import CHALLENGES
from .course import COURSE
from .rewards import complete, rewards

router = APIRouter(prefix='/api/community', tags=['learning rewards'])
IST = timezone(timedelta(hours=5, minutes=30))


def today():
    return datetime.now(IST).date()


def actor(request: Request):
    """Reject stale identity headers rather than crediting another account."""
    owner = request.headers.get('X-CodeQuest-Owner')
    if not owner:
        if not request.cookies.get(COOKIE):
            return None
        try:
            current_user(request)
        except HTTPException as exc:
            if exc.status_code == 401:
                return None  # An expired cookie must not block guest practice.
            raise
        raise HTTPException(409, 'Your account changed. Reload before continuing.')
    user = current_user(request)
    if owner != user['id']:
        raise HTTPException(409, 'Your account changed. Reload before continuing.')
    if request.method != 'GET':
        origin_check(request)
    return user


def activity(db, user_id, key, day):
    db.execute('INSERT INTO learning_activity VALUES(?,?,?) ON CONFLICT DO NOTHING', (user_id, key, day.isoformat()))


def record_help(user_id, challenge_id, level):
    with connect(write=True) as db:
        db.execute('INSERT INTO coding_progress(user_id,challenge_id,help_level) VALUES(?,?,?) ON CONFLICT(user_id,challenge_id) DO UPDATE SET help_level=CASE WHEN coding_progress.help_level>excluded.help_level THEN coding_progress.help_level ELSE excluded.help_level END',
                   (user_id, challenge_id, level))


def record_check(user_id, challenge_id, passed):
    day = today()
    with connect(write=True) as db:
        db.execute('INSERT INTO coding_progress(user_id,challenge_id) VALUES(?,?) ON CONFLICT DO NOTHING', (user_id, challenge_id))
        row = db.execute('SELECT * FROM coding_progress WHERE user_id=? AND challenge_id=?', (user_id, challenge_id)).fetchone()
        award = 0
        mode = row['solve_mode']
        if passed and row['completed_on'] is None:
            mode, award = [('independent',30),('assisted',25),('reference',5)][row['help_level']]
            db.execute('UPDATE coding_progress SET xp=?,solve_mode=?,completed_on=? WHERE user_id=? AND challenge_id=?',
                       (award, mode, day.isoformat(), user_id, challenge_id))
        db.execute('UPDATE coding_progress SET checks=checks+1 WHERE user_id=? AND challenge_id=?', (user_id, challenge_id))
        # A real, fully returned check is meaningful practice even when it fails.
        # Repeated checks can maintain a daily habit but never duplicate XP.
        activity(db, user_id, 'check:' + challenge_id + ':' + day.isoformat(), day)
        total = db.execute('SELECT COALESCE(SUM(xp),0) AS total FROM coding_progress WHERE user_id=?', (user_id,)).fetchone()['total']
    message = f'+{award} XP saved.' if award else (
        'No XP yet. Pass all three checks to earn this exercise\'s first-solve reward.' if mode is None else
        'No additional XP. Keep practising; each challenge rewards its first successful check only.')
    return {'awarded':award, 'mode':mode, 'coding_xp':total,'message':message}


def summary(user_id):
    with connect() as db:
        user = db.execute('SELECT progress FROM users WHERE id=?', (user_id,)).fetchone()
        rows = [dict(row) for row in db.execute('SELECT challenge_id,help_level,xp,solve_mode,completed_on,checks FROM coding_progress WHERE user_id=?', (user_id,))]
        days = [date.fromisoformat(row['day']) for row in db.execute('SELECT DISTINCT day FROM learning_activity WHERE user_id=? ORDER BY day', (user_id,))]
        profile = db.execute('SELECT alias,visible FROM public_profiles WHERE user_id=?', (user_id,)).fetchone()
    progress = json.loads(user['progress'])
    base = rewards(progress)
    coding_xp = sum(row['xp'] for row in rows)
    xp = base['xp'] + coding_xp
    by_id = {row['challenge_id']:row for row in rows}
    chapters = []
    for lesson in COURSE:
        exercises = [item for item in CHALLENGES if item['chapter_id']==lesson['id']]
        solved = sum(bool(by_id.get(item['id'],{}).get('completed_on')) for item in exercises)
        assisted = any(by_id.get(item['id'],{}).get('solve_mode') in {'assisted','reference'} or
                       (not by_id.get(item['id'],{}).get('completed_on') and by_id.get(item['id'],{}).get('help_level',0)>0) for item in exercises)
        read_quiz = complete(lesson['id'], progress)
        chapters.append({'id':lesson['id'],'title':lesson['title'],'solved':solved,'total':len(exercises),
                         'mastered':read_quiz and solved==len(exercises),
                         'revisit':assisted or (read_quiz and solved<len(exercises))})
    longest = run = 0
    previous = None
    for day in days:
        run = run+1 if previous and day==previous+timedelta(days=1) else 1
        longest = max(longest, run)
        previous = day
    now = today()
    current = 0
    if days and days[-1] >= now-timedelta(days=1):
        expected = days[-1]
        for day in reversed(days):
            if day != expected: break
            current += 1
            expected -= timedelta(days=1)
    return {**base, 'xp':xp,'level':1+xp//80,'level_xp':xp%80,
            'lesson_xp':base['xp'],'coding_xp':coding_xp,'coding':rows,'chapters':chapters,
            'independent_solves':sum(row['solve_mode']=='independent' for row in rows),
            'assisted_solves':sum(row['solve_mode']=='assisted' for row in rows),
            'reference_solves':sum(row['solve_mode']=='reference' for row in rows),
            'streak':current,'longest_streak':longest,
            'daily_goal':{'day':now.isoformat(),'done':now in days,'target':1,'timezone':'IST',
                          'description':'Complete a chapter or check one program today.'},
            'profile':dict(profile) if profile else {'alias':'','visible':0}}


class Profile(BaseModel):
    owner_id: str = Field(max_length=64)
    alias: str = Field(max_length=24)


@router.get('/me')
def my_summary(user=Depends(current_user)):
    return summary(user['id'])


@router.post('/profile', dependencies=[Depends(origin_check)])
def update_profile(body: Profile, user=Depends(current_user)):
    if body.owner_id != user['id']:
        raise HTTPException(409, 'Your account changed. Reload before saving.')
    alias = body.alias.strip()
    if not re.fullmatch(r'[\w -]{2,24}', alias):
        raise HTTPException(422, 'Choose a display name with 2–24 letters, numbers, spaces, underscores or hyphens. Do not use an email address.')
    with connect(write=True) as db:
        db.execute('INSERT INTO public_profiles VALUES(?,?,1) ON CONFLICT(user_id) DO UPDATE SET alias=excluded.alias,visible=1', (user['id'], alias))
    return {'alias':alias,'visible':True}


@router.get('/leaderboard')
def leaderboard(request: Request):
    # Accounts join automatically after choosing a display name. Never expose IDs,
    # real account names, emails, source code or help history.
    viewer = None
    if request.cookies.get(COOKIE):
        try:
            viewer = current_user(request)
        except HTTPException as exc:
            if exc.status_code != 401: raise
    with connect() as db:
        rows = db.execute("SELECT users.id,users.progress,public_profiles.alias,COALESCE(SUM(coding_progress.xp),0) AS coding_xp FROM users JOIN public_profiles ON users.id=public_profiles.user_id LEFT JOIN coding_progress ON users.id=coding_progress.user_id WHERE public_profiles.visible=1 AND LENGTH(TRIM(public_profiles.alias))>=2 GROUP BY users.id,users.progress,public_profiles.alias").fetchall()
    entries = [{'user_id':row['id'],'name':row['alias'],'xp':rewards(json.loads(row['progress']))['xp']+row['coding_xp']} for row in rows]
    entries.sort(key=lambda item:(-item['xp'],item['name'].casefold(),item['user_id']))
    ranked, previous_xp, rank = [], None, 0
    me = None
    for index, item in enumerate(entries, 1):
        if item['xp'] != previous_xp: rank = index
        previous_xp = item['xp']
        public = {'rank':rank,'name':item['name'],'xp':item['xp'],'level':1+item['xp']//80,'is_me':bool(viewer and viewer['id']==item['user_id'])}
        if public['is_me']: me = public
        if index <= 3: ranked.append(public)
    return {'entries':ranked,'me':me,'total':len(entries),'period':'all_time','ties':'Equal XP shares a rank.'}
