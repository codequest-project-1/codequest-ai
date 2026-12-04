import os
from pathlib import Path
import tempfile
import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from app.main import app
from app.accounts import attempts, connect, COOKIE
import database_fixture

ORIGIN = {'Origin':'http://127.0.0.1:5173'}


class AccountTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.database_settings = database_fixture.environment(self.directory.name)
        self.environment = patch.dict(os.environ, self.database_settings)
        self.environment.start()
        attempts.clear()
        self.client = TestClient(app, headers=ORIGIN)

    def tearDown(self):
        self.client.close()
        database_fixture.cleanup(self.database_settings)
        self.environment.stop()
        self.directory.cleanup()

    def signup(self, email='learner@example.test'):
        return self.client.post('/api/auth/signup',json={'name':'Learner','email':email,'password':'a-unique-test-passphrase'})

    def test_signup_hashes_password_and_cookie_session_restores(self):
        response=self.signup()
        self.assertEqual(response.status_code,201)
        self.assertNotIn('password',response.text)
        cookie=response.headers['set-cookie'].lower()
        self.assertIn('httponly',cookie)
        self.assertIn('samesite=strict',cookie)
        self.assertEqual(response.headers['cache-control'],'no-store')
        with connect() as db:
            row=db.execute('SELECT * FROM users').fetchone()
            self.assertNotEqual(row['password_hash'],'a-unique-test-passphrase')
            token=db.execute('SELECT token_hash FROM sessions').fetchone()['token_hash']
            self.assertNotEqual(token,self.client.cookies.get(COOKIE))
        self.assertEqual(self.client.get('/api/auth/me').json()['name'],'Learner')
        with TestClient(app) as other:
            self.assertEqual(other.get('/api/auth/me').status_code,401)

    def test_signin_duplicate_email_and_signout_revokes_token(self):
        self.signup('Learner@Example.test')
        self.assertEqual(self.signup().status_code,409)
        old_cookie=self.client.cookies.get(COOKIE)
        self.assertEqual(self.client.post('/api/auth/signout',json={}).status_code,200)
        self.assertEqual(self.client.get('/api/auth/me').status_code,401)
        with TestClient(app, cookies={COOKIE:old_cookie}) as stolen:
            self.assertEqual(stolen.get('/api/auth/me').status_code,401)
        wrong=self.client.post('/api/auth/signin',json={'email':'learner@example.test','password':'incorrect-long-password'})
        self.assertEqual(wrong.status_code,401)
        good=self.client.post('/api/auth/signin',json={'email':'LEARNER@example.test','password':'a-unique-test-passphrase'})
        self.assertEqual(good.status_code,200)

    def test_progress_is_scoped_to_current_account_and_survives_login(self):
        self.signup()
        for event in [{'lesson_id':'first-program','read':True}, {'lesson_id':'first-program','question':0,'answer':0}, {'lesson_id':'first-program','question':1,'answer':1}]:
            self.assertEqual(self.client.post('/api/auth/progress', json=event).status_code,200)
        for body in [{'lesson_id':'variables','read':True},{'lesson_id':'variables','question':0,'answer':1},{'lesson_id':'variables','question':1,'answer':2},{'lesson_id':'variables','question':1,'answer':2}]:
            self.assertEqual(self.client.post('/api/auth/progress',json=body).status_code,200)
        self.assertEqual(self.client.get('/api/auth/progress').json()['variables'],{'read':True,'passed':[0,1]})
        self.client.post('/api/auth/signout',json={})
        self.signup('other@example.test')
        self.assertEqual(self.client.get('/api/auth/progress').json(),{})
        self.client.post('/api/auth/signout',json={})
        self.client.post('/api/auth/signin',json={'email':'learner@example.test','password':'a-unique-test-passphrase'})
        self.assertEqual(self.client.get('/api/auth/progress').json()['variables']['passed'],[0,1])

    def test_expired_sessions_and_invalid_requests_are_rejected(self):
        self.assertEqual(self.client.post('/api/auth/progress',json={'lesson_id':'variables'}).status_code,401)
        invalid = self.client.post('/api/auth/signup',json={'name':'A','email':'bad','password':'short'})
        self.assertEqual(invalid.status_code,422)
        self.assertNotIn('short',invalid.text)
        self.signup()
        self.assertEqual(self.client.post('/api/auth/progress',json={'lesson_id':'missing'}).status_code,422)
        self.assertEqual(self.client.post('/api/auth/progress',json={'lesson_id':'variables','question':2}).status_code,422)
        with connect() as db:
            db.execute('UPDATE sessions SET expires=?',(time.time()-1,))
        self.assertEqual(self.client.get('/api/auth/me').status_code,401)

    def test_origin_checks_and_throttle(self):
        blocked=self.client.post('/api/auth/signup',headers={'Origin':'https://untrusted.example'},json={'name':'A','email':'a@example.test','password':'a-long-passphrase'})
        self.assertEqual(blocked.status_code,403)
        attempts['testclient']=[time.time()]*20
        self.assertEqual(self.signup().status_code,429)

    def test_rewards_unlocks_and_repeat_answers_do_not_duplicate_xp(self):
        self.signup()
        self.assertEqual(self.client.get('/api/auth/rewards').json()['xp'],0)
        locked=self.client.post('/api/auth/progress',json={'lesson_id':'conditions','read':True})
        self.assertEqual(locked.status_code,403)
        wrong=self.client.post('/api/auth/progress',json={'lesson_id':'first-program','question':0,'answer':2})
        self.assertEqual(wrong.status_code,422)
        self.assertEqual(self.client.post('/api/auth/progress',json={'lesson_id':'first-program','question':0}).status_code,422)
        from app.rewards import ORDER, ANSWERS
        for index,lesson in enumerate(ORDER):
            self.assertEqual(self.client.post('/api/auth/progress',json={'lesson_id':lesson,'read':True}).status_code,200)
            for _ in range(2):
                for question,answer in enumerate(ANSWERS[lesson]):
                    self.assertEqual(self.client.post('/api/auth/progress',json={'lesson_id':lesson,'question':question,'answer':answer}).status_code,200)
            reward=self.client.get('/api/auth/rewards').json()
            self.assertEqual(reward['xp'],(index+1)*40)
            self.assertEqual(reward['level'],1+((index+1)*40)//80)
            if index<4:
                self.assertIn(ORDER[index+1],reward['unlocked'])
        self.assertTrue(all(badge['earned'] for badge in reward['badges']))


if __name__=='__main__':
    unittest.main()
