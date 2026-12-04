"""Opt-in real Docker evidence, with account writes isolated in a temporary DB."""
from datetime import date, timedelta
import json
import os
from pathlib import Path
import tempfile
import unittest
import urllib.request
from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app
from app.weekly import quest
from app.solutions import SOLUTIONS


@unittest.skipUnless(os.getenv('RUN_LIVE_EXECUTION_TESTS')=='1','Requires running API and Docker')
class EngagementLiveTests(unittest.TestCase):
    def call(self,path,body=None):
        request=urllib.request.Request('http://127.0.0.1:8000/api/practice/'+path,
            data=json.dumps(body).encode() if body is not None else None,
            headers={'Content-Type':'application/json'})
        with urllib.request.urlopen(request,timeout=35) as response:
            return json.load(response)

    def test_four_weekly_templates_and_active_weekly_check_in_docker(self):
        for offset in range(4):
            with patch('app.engagement.today',return_value=date(2026,11,16)+timedelta(days=7*offset)):
                data=quest()
            # This wrapper and all AST substitution/execution run in Docker.
            # The test process only serializes trusted authored fixture data.
            source='import runpy, json\nentry = runpy.run_path("/opt/codequest/sandbox.py")\nprint(json.dumps(entry["check_program"]('+repr(data['solution']['code'])+', '+repr(data['tests'])+')))\n'
            result=self.call('run',{'challenge_id':'variables','code':source})
            self.assertEqual(result['status'],'ok',result)
            self.assertTrue(all(row['passed'] for row in json.loads(result['stdout'])['cases']),data['challenge']['title'])
        current=self.call('weekly')['challenge']
        solution=self.call('challenges/'+current['id']+'/solution')
        result=self.call('check',{'challenge_id':current['id'],'code':solution['code']})
        self.assertTrue(result['passed'],result)
        self.assertIsNone(result['reward'])

    def test_real_docker_results_feed_durable_rewards_without_writing_real_accounts(self):
        real_results={}
        for cid in ['variables','conditions','lists']:
            real_results[cid]=self.call('check',{'challenge_id':cid,'code':SOLUTIONS[cid]['code']})
            self.assertTrue(real_results[cid]['passed'])
        with tempfile.TemporaryDirectory(prefix='codequest-xp-live-') as directory:
            with patch.dict(os.environ,{'ACCOUNTS_DB':str(Path(directory)/'accounts.sqlite3'),'DATABASE_URL':'','DATABASE_SCHEMA':'codequest'}), TestClient(app,headers={'Origin':'http://127.0.0.1:5173'}) as client:
                registration=client.post('/api/auth/signup',json={'name':'Live XP fixture','email':'xp-live@example.test','password':'isolated-test-passphrase'})
                self.assertEqual(registration.status_code,201)
                client.headers['X-CodeQuest-Owner']=registration.json()['id']
                client.post('/api/practice/challenges/conditions/help')
                client.get('/api/practice/challenges/lists/solution')
                for cid,expected in [('variables',30),('conditions',25),('lists',5)]:
                    captured={'status':'ok','stdout':json.dumps({'cases':real_results[cid]['cases']}),'stderr':''}
                    # Replay the real result at the fixed runner transport seam.
                    # No source executes in this process and no token is copied.
                    with patch('app.practice.runner_call',return_value=captured):
                        body={'challenge_id':cid,'code':SOLUTIONS[cid]['code']}
                        self.assertEqual(client.post('/api/practice/check',json=body).json()['reward']['awarded'],expected)
                        self.assertEqual(client.post('/api/practice/check',json=body).json()['reward']['awarded'],0)
                self.assertEqual(client.get('/api/community/me').json()['coding_xp'],60)
