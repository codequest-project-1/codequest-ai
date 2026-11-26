import os
import unittest
import io
import json
import urllib.error
from unittest.mock import patch

from fastapi.testclient import TestClient
from app.main import app


class PracticeTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_challenge_catalog_and_validation(self):
        items = self.client.get('/api/practice/challenges').json()
        self.assertEqual(len(items), 24)
        self.assertEqual(len({item['id'] for item in items}), 24)
        for item in items:
            self.assertEqual(len(item['hints']), 2)
        self.assertEqual(self.client.post('/api/practice/run', json={'challenge_id': 'missing', 'code': 'print(1)'}).status_code, 404)
        self.assertEqual(self.client.post('/api/practice/run', json={'challenge_id': 'variables', 'code': 'x'*12001}).status_code, 422)

    def test_no_runner_means_no_execution(self):
        with patch.dict(os.environ, {'RUNNER_TOKEN': ''}):
            response = self.client.post('/api/practice/run', json={'challenge_id':'variables','code':'print(15)'})
        self.assertEqual(response.status_code, 503)
        self.assertIn('setup required', response.json()['detail'])

    def test_reference_solutions_have_line_explanations_and_do_not_execute_code(self):
        with patch('app.practice.runner_call') as worker:
            catalog=self.client.get('/api/practice/challenges').json()
            for challenge in catalog:
                response=self.client.get('/api/practice/challenges/'+challenge['id']+'/solution')
                self.assertEqual(response.status_code,200)
                solution=response.json()
                self.assertEqual(solution['source'],'authored_reference')
                self.assertEqual(solution['expected_output'],challenge['expected'])
                self.assertNotEqual(solution['code'],challenge['starter'])
                for step in solution['steps']:
                    self.assertTrue(1<=step['line']<=len(solution['code'].splitlines()))
                    self.assertTrue(step['text'].strip())
            self.assertEqual(self.client.get('/api/practice/challenges/missing/solution').status_code,404)
            worker.assert_not_called()

    def test_server_grades_output_and_never_accepts_client_expected_value(self):
        for output, status, passed in [('15\n','ok',True), ('10\n','ok',False), ('15\n','error',False), ('15\n','timeout',False)]:
            with patch('app.practice.runner_call', return_value={'status':status,'stdout':output,'stderr':'','exit_code':0}):
                response = self.client.post('/api/practice/run', json={'challenge_id':'variables','code':'# not executed in this unit test','expected':'10'})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()['passed'], passed)

    def test_worker_errors_are_distinct_and_do_not_expose_internal_details(self):
        cases=[(401,'authentication_failed',503,'does not match'),(429,'worker_busy',429,'another submission'),(503,'docker_offline',503,'Engine running'),(503,'image_missing',503,'image is missing'),(503,'cleanup_pending',503,'cleanup is still pending')]
        for upstream,code,status,message in cases:
            exception=urllib.error.HTTPError('http://127.0.0.1:8001/run',upstream,'internal',{},io.BytesIO(json.dumps({'detail':{'code':code,'message':'private internals'}}).encode()))
            with patch.dict(os.environ,{'RUNNER_TOKEN':'local-test-token'}), patch('app.practice.urllib.request.urlopen',side_effect=exception):
                response=self.client.post('/api/practice/run',json={'challenge_id':'variables','code':'print(15)'})
                self.assertEqual(response.status_code,status)
                self.assertIn(message,response.json()['detail'])
                self.assertNotIn('private internals',response.text)


if __name__ == '__main__':
    unittest.main()
