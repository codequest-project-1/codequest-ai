"""Real Docker checks: learner/example code never executes on this test host."""
import json
import os
import unittest
import urllib.request
from app.course import COURSE
from app.challenges import CHALLENGES
from app.solutions import SOLUTIONS


@unittest.skipUnless(os.getenv('RUN_LIVE_EXECUTION_TESTS')=='1','Requires API/worker/Docker')
class CourseLiveTests(unittest.TestCase):
    def post(self,path,body):
        request=urllib.request.Request('http://127.0.0.1:8000/api/practice/'+path,data=json.dumps(body).encode(),headers={'Content-Type':'application/json'})
        with urllib.request.urlopen(request,timeout=35) as response:
            return json.load(response)

    def test_all_24_references_pass_all_72_checks(self):
        for challenge in CHALLENGES:
            with self.subTest(challenge=challenge['id']):
                result=self.post('check',{'challenge_id':challenge['id'],'code':SOLUTIONS[challenge['id']]['code']})
                self.assertTrue(result['passed'],result)
                self.assertEqual(len(result['cases']),3)

    def test_all_24_worked_examples_inside_docker(self):
        examples=[]
        for lesson in COURSE:
            examples.append({'id':lesson['id'],'code':lesson['code'],'output':lesson['output']})
            examples.extend({'id':lesson['id']+'-extra','code':s['code'],'output':s['output']} for s in lesson['sections'])
        # The wrapper itself is also sent to Docker; exec is never used here.
        for start in range(0,len(examples),6):
            batch=examples[start:start+6]
            source='import json, io, contextlib\nexamples = '+repr(batch)+'''\nresults = []
for example in examples:
    output = io.StringIO()
    with contextlib.redirect_stdout(output):
        exec(compile(example["code"], "example.py", "exec"), {})
    results.append(output.getvalue().strip() == example["output"].strip())
print(json.dumps(results))
'''
            result=self.post('run',{'challenge_id':'variables','code':source})
            self.assertEqual(result['status'],'ok',result)
            self.assertEqual(json.loads(result['stdout']),[True]*len(batch),batch)

    def test_constant_answer_missing_input_errors_and_timeout(self):
        result=self.post('check',{'challenge_id':'variables','code':'score = 10\nprint(15)'})
        self.assertEqual([c['passed'] for c in result['cases']],[True,False,False])
        result=self.post('check',{'challenge_id':'variables','code':'print(15)'})
        self.assertTrue(all('top-level starting assignment' in c['error'] for c in result['cases']))
        result=self.post('check',{'challenge_id':'variables','code':'score = 10\nprint(missing)'})
        self.assertTrue(all('NameError' in c['error'] for c in result['cases']))
        result=self.post('check',{'challenge_id':'variables','code':'score = 10\nwhile True: pass'})
        self.assertFalse(result['passed'])
        self.assertEqual(result['cases'],[])
