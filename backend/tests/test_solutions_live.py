"""Opt-in verification through the real API and restricted Docker worker."""
import json
import os
import unittest
import urllib.request


@unittest.skipUnless(os.getenv('RUN_LIVE_EXECUTION_TESTS')=='1','Requires running API, Docker and private worker')
class ReferenceSolutionLiveTests(unittest.TestCase):
    def test_all_five_reference_solutions_match_their_challenge_output(self):
        base='http://127.0.0.1:8000'
        with urllib.request.urlopen(base+'/api/practice/challenges',timeout=10) as response:
            challenges=json.load(response)
        for challenge in challenges:
            with urllib.request.urlopen(base+'/api/practice/challenges/'+challenge['id']+'/solution',timeout=10) as response:
                solution=json.load(response)
            request=urllib.request.Request(base+'/api/practice/run',data=json.dumps({'challenge_id':challenge['id'],'code':solution['code']}).encode(),headers={'Content-Type':'application/json'})
            with urllib.request.urlopen(request,timeout=35) as response:
                result=json.load(response)
            self.assertEqual(result['status'],'ok',challenge['id'])
            self.assertTrue(result['passed'],challenge['id'])
            self.assertEqual(result['stdout'].strip(),challenge['expected'])
