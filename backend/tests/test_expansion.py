"""Course contracts and ownership/check-routing regressions. No learner execution here."""
import json
from unittest.mock import patch
import unittest
import test_accounts
from app.course import COURSE, ORDER, ANSWERS
from app.challenges import CHALLENGES, TESTS
from app.rewards import complete, rewards, unlocked
from fastapi.testclient import TestClient
from app.main import app


class ExpansionTests(unittest.TestCase):
    setUp = test_accounts.AccountTests.setUp
    tearDown = test_accounts.AccountTests.tearDown
    signup = test_accounts.AccountTests.signup
    def test_course_shape_and_legacy_progress(self):
        self.assertEqual(len(COURSE),12)
        self.assertEqual(len(CHALLENGES),24)
        self.assertEqual(len(set(ORDER)),12)
        for lesson in COURSE:
            self.assertEqual(len(lesson['sections']),1)
            self.assertEqual(len([c for c in CHALLENGES if c['chapter_id']==lesson['id']]),2)
            for question in lesson['questions']:
                self.assertTrue(0 <= question['correct'] < len(question['options']))
        legacy={key:{'read':True,'passed':[0,1]} for key in ['variables','conditions','loops','functions','lists']}
        self.assertEqual(rewards(legacy)['xp'],200)
        self.assertTrue(all(unlocked(key,legacy) and complete(key,legacy) for key in legacy))
        self.assertEqual(ANSWERS['variables'],[1,2])

    def test_drafts_are_owned_bounded_and_survive_signin(self):
        one=self.signup().json()['id']
        url='/api/auth/drafts/variables'
        self.assertEqual(self.client.post(url,json={'owner_id':one,'code':''}).status_code,200)
        self.assertEqual(self.client.post(url,json={'owner_id':one,'code':'score = 10'}).status_code,200)
        self.assertEqual(self.client.get('/api/auth/drafts',params={'owner_id':one}).json(),{'variables':'score = 10'})
        self.assertEqual(self.client.post(url,json={'owner_id':one,'code':'x'*12001}).status_code,422)
        self.assertEqual(self.client.post('/api/auth/drafts/missing',json={'owner_id':one,'code':'x'}).status_code,422)
        self.assertEqual(self.client.post(url,headers={'Origin':'https://evil.test'},json={'owner_id':one,'code':'x'}).status_code,403)
        self.client.post('/api/auth/signout',json={})
        two=self.signup('two@example.test').json()['id']
        self.assertEqual(self.client.get('/api/auth/drafts',params={'owner_id':two}).json(),{})
        self.assertEqual(self.client.get('/api/auth/drafts',params={'owner_id':one}).status_code,409)
        self.assertEqual(self.client.post(url,json={'owner_id':one,'code':'stale write'}).status_code,409)
        self.client.post('/api/auth/signout',json={})
        self.client.post('/api/auth/signin',json={'email':'learner@example.test','password':'a-unique-test-passphrase'})
        self.assertEqual(self.client.get('/api/auth/drafts',params={'owner_id':one}).json()['variables'],'score = 10')
        self.assertEqual(self.client.get('/api/auth/drafts',params={'owner_id':one}).headers['cache-control'],'no-store')
        self.assertEqual(self.client.get('/api/auth/progress').json(),{})

    def test_checker_uses_server_cases_and_handles_incomplete_results(self):
        with TestClient(app) as client:
            self.assertEqual(client.get('/api/practice/challenges/variables/tests').json(),TESTS['variables'])
            rows=[{'passed':True,'stdout':case['expected'],'error':''} for case in TESTS['variables']]
            with patch('app.practice.runner_call',return_value={'status':'ok','stdout':json.dumps({'cases':rows}),'stderr':''}) as worker:
                result=client.post('/api/practice/check',json={'challenge_id':'variables','code':'print(15)','cases':[],'expected':'anything'})
                self.assertTrue(result.json()['passed'])
                self.assertEqual(worker.call_args.args[1]['cases'],TESTS['variables'])
            with patch('app.practice.runner_call',return_value={'status':'timeout','stdout':'','stderr':''}):
                result=client.post('/api/practice/check',json={'challenge_id':'variables','code':'while True: pass'}).json()
                self.assertFalse(result['passed'])
                self.assertEqual(result['cases'],[])
            with patch('app.practice.runner_call',return_value={'status':'ok','stdout':'{}','stderr':''}):
                self.assertEqual(client.post('/api/practice/check',json={'challenge_id':'variables','code':'x'}).status_code,502)
