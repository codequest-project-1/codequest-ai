import json
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app


class TraceTests(unittest.TestCase):
    def test_api_only_forwards_to_runner_and_validates_trace(self):
        data={'status':'ok','frames':[{'line':1,'variables':{'x':'1'},'changed':['x'],'stdout':'','explanation':'Stored x.'}],'stdout':'','message':'Program finished.','error':''}
        with TestClient(app) as client, patch('app.visualization.runner_call',return_value={'status':'ok','stdout':json.dumps(data)}) as call:
            response=client.post('/api/practice/trace',json={'code':'x = 1'})
            self.assertEqual(response.status_code,200)
            self.assertEqual(response.json()['frames'][0]['variables']['x'],'1')
            call.assert_called_once_with('/run',{'code':'x = 1','trace':True})

    def test_trace_infrastructure_and_malformed_responses_are_not_faked(self):
        with TestClient(app) as client:
            with patch('app.visualization.runner_call',return_value={'status':'timeout','stdout':''}):
                self.assertEqual(client.post('/api/practice/trace',json={'code':'x = 1'}).status_code,422)
            with patch('app.visualization.runner_call',return_value={'status':'ok','stdout':'invalid'}):
                self.assertEqual(client.post('/api/practice/trace',json={'code':'x = 1'}).status_code,502)
            self.assertEqual(client.post('/api/practice/trace',json={'code':'x'*12001}).status_code,422)
