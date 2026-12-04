"""Reward ownership, privacy, clock and repeat-safety tests with temporary accounts.

Execution is mocked here; real Docker checks live in the opt-in suite.
"""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import json
import os
import unittest
from unittest.mock import AsyncMock, patch
import test_accounts
from test_tutor import groq_response
from app.accounts import connect
from app.challenges import get_tests, CHALLENGES
from app.engagement import summary
from app.weekly import quest


class EngagementTests(unittest.TestCase):
    setUp = test_accounts.AccountTests.setUp
    tearDown = test_accounts.AccountTests.tearDown
    signup = test_accounts.AccountTests.signup

    def join(self):
        user=self.signup().json()
        self.owner=user['id']
        self.client.headers['X-CodeQuest-Owner']=self.owner
        return user

    def check(self, challenge='variables', passed=True, forged=False):
        rows=[{'stdout':case['expected'] if passed else 'wrong','error':'','passed':True if forged else passed} for case in get_tests(challenge)]
        response={'status':'ok','stdout':json.dumps({'cases':rows}),'stderr':''}
        with patch('app.practice.runner_call',return_value=response):
            return self.client.post('/api/practice/check',json={'challenge_id':challenge,'code':'# mocked execution, never run on host','xp':9999,'passed':True})

    def test_rewards_use_help_history_once_and_preserve_lesson_xp(self):
        self.join()
        self.assertEqual(self.check().json()['reward']['awarded'],30)
        self.assertEqual(self.check().json()['reward']['awarded'],0)
        self.assertEqual(self.client.post('/api/practice/challenges/conditions/help').status_code,200)
        self.assertEqual(self.check('conditions').json()['reward']['awarded'],25)
        self.assertEqual(self.client.get('/api/practice/challenges/lists/solution').status_code,200)
        # Closing/resetting the editor or requesting a smaller hint cannot
        # erase earlier reference help, including across a new session.
        self.client.post('/api/auth/signout',json={})
        self.client.post('/api/auth/signin',json={'email':'learner@example.test','password':'a-unique-test-passphrase'})
        self.client.post('/api/practice/challenges/lists/help')
        result=self.check('lists').json()['reward']
        self.assertEqual((result['awarded'],result['mode']),(5,'reference'))
        for event in [{'read':True},{'question':0,'answer':0},{'question':1,'answer':1}]:
            self.assertEqual(self.client.post('/api/auth/progress',json={'lesson_id':'first-program',**event}).status_code,200)
        stats=self.client.get('/api/community/me').json()
        self.assertEqual((stats['xp'],stats['coding_xp'],stats['lesson_xp']),(100,60,40))
        self.assertEqual((stats['independent_solves'],stats['assisted_solves'],stats['reference_solves']),(1,1,1))
        self.client.get('/api/practice/challenges/variables/solution')
        self.assertEqual(self.check().json()['reward']['awarded'],0)
        self.assertEqual(self.client.get('/api/auth/rewards').json()['xp'],100)

    def test_concurrent_successes_cannot_duplicate_xp(self):
        self.join()
        rows=[{'stdout':case['expected'],'error':'','passed':True} for case in get_tests('variables')]
        with patch('app.practice.runner_call',return_value={'status':'ok','stdout':json.dumps({'cases':rows}),'stderr':''}):
            with ThreadPoolExecutor(max_workers=2) as pool:
                results=list(pool.map(lambda _:self.client.post('/api/practice/check',json={'challenge_id':'variables','code':'# mock only'}).json()['reward']['awarded'],range(2)))
        self.assertEqual(sorted(results),[0,30])
        self.assertEqual(summary(self.owner)['coding_xp'],30)

    def test_failed_or_forged_flags_do_not_award_and_stale_identity_is_rejected(self):
        self.join()
        response=self.check(passed=False,forged=True).json()
        self.assertFalse(response['passed'])
        self.assertEqual(response['reward']['awarded'],0)
        self.assertEqual(summary(self.owner)['xp'],0)
        self.client.headers['X-CodeQuest-Owner']='someone-else'
        with patch('app.practice.runner_call') as worker:
            self.assertEqual(self.check().status_code,409)
            self.assertEqual(self.client.post('/api/practice/challenges/variables/help').status_code,409)
            self.assertEqual(self.client.get('/api/practice/challenges/variables/solution').status_code,409)
            worker.assert_not_called()
        self.client.headers['X-CodeQuest-Owner']=self.owner
        self.assertEqual(self.client.post('/api/practice/challenges/variables/help',headers={'Origin':'https://untrusted.test'}).status_code,403)
        self.client.post('/api/auth/signout',json={})
        self.client.headers.pop('X-CodeQuest-Owner')
        self.assertIsNone(self.check().json()['reward'])

    def test_ai_help_counts_only_after_a_successful_advice_response(self):
        self.join()
        with patch.dict(os.environ,{'GROQ_API_KEY':'test-provider-key'}):
            with patch('app.tutor.reserve'), patch('app.tutor.httpx.AsyncClient.post',new_callable=AsyncMock,return_value=groq_response()):
                self.assertEqual(self.client.post('/api/tutor/hint',json={'challenge_id':'variables','code':'score = 10','level':1}).status_code,200)
        self.assertEqual(self.check().json()['reward']['awarded'],25)
        with patch.dict(os.environ,{'GROQ_API_KEY':''}):
            self.assertEqual(self.client.post('/api/tutor/hint',json={'challenge_id':'conditions','code':'coins = 8'}).status_code,503)
        self.assertEqual(self.check('conditions').json()['reward']['awarded'],30)

    def test_mastery_requires_reading_quiz_and_both_exercises(self):
        self.join()
        for event in [{'read':True},{'question':0,'answer':0},{'question':1,'answer':1}]:
            self.client.post('/api/auth/progress',json={'lesson_id':'first-program',**event})
        self.check('first-program')
        chapter=summary(self.owner)['chapters'][0]
        self.assertEqual((chapter['solved'],chapter['mastered']),(1,False))
        self.check('first-program-practice')
        stats=summary(self.owner)
        self.assertTrue(stats['chapters'][0]['mastered'])
        self.assertTrue(stats['daily_goal']['done'])
        self.assertEqual(stats['xp'],100)

    def test_expired_guest_cookies_do_not_block_practice_or_public_rankings(self):
        self.join()
        self.client.post('/api/auth/signout',json={})
        self.client.headers.pop('X-CodeQuest-Owner')
        self.client.cookies.set('codequest_session','expired-test-session')
        self.assertEqual(self.client.get('/api/community/leaderboard').status_code,200)
        self.assertIsNone(self.check().json()['reward'])
        self.client.headers['X-CodeQuest-Owner']=self.owner
        self.assertEqual(self.check().status_code,401)

    def test_streaks_respect_calendar_days_and_repeats_never_farm_xp(self):
        self.join()
        end=date(2026,11,22)
        for delta in [2,1,0]:
            with patch('app.engagement.today',return_value=end-timedelta(days=delta)):
                self.check(passed=False)
                self.check(passed=False)
        with patch('app.engagement.today',return_value=end):
            stats=summary(self.owner)
            self.assertEqual((stats['streak'],stats['longest_streak'],stats['xp']),(3,3,0))
            self.assertTrue(stats['daily_goal']['done'])
        with patch('app.engagement.today',return_value=end+timedelta(days=1)):
            self.assertEqual(summary(self.owner)['streak'],3)
            self.assertFalse(summary(self.owner)['daily_goal']['done'])
        with patch('app.engagement.today',return_value=end+timedelta(days=2)):
            self.assertEqual(summary(self.owner)['streak'],0)
        with connect() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) AS total FROM learning_activity WHERE user_id=?',(self.owner,)).fetchone()['total'],3)

    def test_leaderboard_defaults_on_after_naming_and_returns_top_three_and_own_rank(self):
        self.join()
        self.assertEqual(self.client.get('/api/community/leaderboard').json()['entries'],[])
        self.assertEqual(self.client.post('/api/community/profile',json={'owner_id':self.owner,'alias':'private@example.test','visible':True}).status_code,422)
        self.assertEqual(self.client.post('/api/community/profile',json={'owner_id':self.owner,'alias':'Learner','visible':True}).status_code,200)
        with connect() as db:
            for index in range(25):
                uid='fixture-'+str(index)
                db.execute('INSERT INTO users(id,name,email,salt,password_hash) VALUES(?,?,?,?,?)',(uid,'Private Account Name','private-'+str(index)+'@example.test','',''))
                db.execute('INSERT INTO public_profiles VALUES(?,?,1)',(uid,'Explorer '+str(index)))
                xp=300 if index<2 else (30-index)*10
                db.execute('INSERT INTO coding_progress(user_id,challenge_id,xp) VALUES(?,?,?)',(uid,'variables',xp))
        board=self.client.get('/api/community/leaderboard')
        data=board.json()
        self.assertEqual([row['rank'] for row in data['entries'][:3]],[1,1,3])
        self.assertEqual(len(data['entries']),3)
        self.assertEqual(data['me']['rank'],26)
        for private in ['email','user_id','Private Account Name','@example.test']:
            self.assertNotIn(private,board.text)
        self.assertEqual(board.headers['cache-control'],'no-store')
        self.client.post('/api/community/profile',json={'owner_id':self.owner,'alias':'Learner','visible':False})
        self.assertEqual(self.client.get('/api/community/leaderboard').json()['me']['rank'],26)
        self.assertEqual(self.client.get('/api/community/leaderboard').json()['total'],26)

    def test_display_name_is_chosen_after_signup_and_resumes_after_reload(self):
        user=self.join()
        self.assertTrue(user['needs_display_name'])
        self.assertTrue(self.client.get('/api/auth/me').json()['needs_display_name'])
        self.assertEqual(self.client.get('/api/community/leaderboard').json()['entries'],[])
        response=self.client.post('/api/community/profile',json={'owner_id':self.owner,'alias':'Public Explorer'})
        self.assertEqual(response.status_code,200)
        self.assertTrue(response.json()['visible'])
        self.assertFalse(self.client.get('/api/auth/me').json()['needs_display_name'])
        board=self.client.get('/api/community/leaderboard').json()
        self.assertEqual(board['me']['name'],'Public Explorer')
        self.assertNotIn('learner@example.test',json.dumps(board))
        with connect() as db:
            db.execute('UPDATE public_profiles SET visible=0 WHERE user_id=?',(self.owner,))
        self.assertTrue(self.client.get('/api/auth/me').json()['needs_display_name'])

    def test_weekly_quests_change_on_monday_and_offer_one_fresh_reward(self):
        self.join()
        start=date(2026,11,16)
        ids=set()
        for offset in range(4):
            with patch('app.engagement.today',return_value=start+timedelta(days=7*offset)):
                data=quest()
                cid=data['challenge']['id']
                ids.add(cid)
                public=self.client.get('/api/practice/weekly').json()
                self.assertNotIn('solution',public)
                self.assertNotIn('tests',public)
                self.assertEqual(len(get_tests(cid)),3)
                self.assertEqual(self.check(cid).json()['reward']['awarded'],30)
                self.assertEqual(self.check(cid).json()['reward']['awarded'],0)
                self.assertEqual(len(self.client.get('/api/practice/challenges').json()),len(CHALLENGES))
        self.assertEqual(len(ids),4)
        with patch('app.engagement.today',return_value=start+timedelta(days=28)):
            old='weekly-'+start.isoformat()
            self.assertEqual(self.check_stale(old).status_code,404)

    def check_stale(self,cid):
        return self.client.post('/api/practice/check',json={'challenge_id':cid,'code':'print(1)'})
