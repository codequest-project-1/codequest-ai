import os
import unittest
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient
import service

TOKEN = 'test-only-token-32-characters-long'


class WorkerTests(unittest.TestCase):
    def setUp(self):
        service.pending_cleanup.clear()

    def test_online_mode_requires_gvisor_without_fallback(self):
        from fastapi import HTTPException
        with patch.dict(os.environ, {'APP_ENV':'production', 'RUNNER_RUNTIME':''}), self.assertRaises(HTTPException):
            service.command('codequest-test')
        with patch.dict(os.environ, {'APP_ENV':'production', 'RUNNER_RUNTIME':'runsc'}):
            self.assertIn('--runtime=runsc', service.command('codequest-test'))
            with patch('service.shutil.which',return_value='docker'), patch('service.docker',new_callable=AsyncMock,side_effect=[(0,b'linux',b''),(0,b'{"runc":{}}',b'')]):
                with patch.dict(os.environ, {'RUNNER_TOKEN':TOKEN}), TestClient(service.app) as client:
                    response=client.post('/run',headers={'Authorization':'Bearer '+TOKEN},json={'code':'print(1)'})
                    self.assertEqual(response.status_code,503)
                    self.assertEqual(response.json()['detail']['code'],'runtime_missing')

    def test_cleanup_failure_blocks_safely_without_invalidating_auth_and_can_recover(self):
        name='codequest-local-regression-test'
        service.pending_cleanup.add(name)
        with patch.dict(os.environ, {'RUNNER_TOKEN':TOKEN}), TestClient(service.app) as client, patch('service.docker_ready',new_callable=AsyncMock):
            with patch('service.remove_container',new_callable=AsyncMock,return_value=False):
                blocked=client.post('/run',headers={'Authorization':'Bearer '+TOKEN},json={'code':'print(1)'})
                self.assertEqual(blocked.status_code,503)
                self.assertEqual(blocked.json()['detail']['code'],'cleanup_pending')
                self.assertEqual(os.environ['RUNNER_TOKEN'],TOKEN)
            with patch('service.remove_container',new_callable=AsyncMock,return_value=True), patch('service.asyncio.create_subprocess_exec',new_callable=AsyncMock,side_effect=OSError('mock launch failure')):
                # No program or Docker command is launched in this regression test.
                recovered=client.post('/run',headers={'Authorization':'Bearer '+TOKEN},json={'code':'print(1)'})
                self.assertEqual(recovered.status_code,200)
                self.assertEqual(recovered.json()['status'],'error')
                self.assertFalse(service.pending_cleanup)
                self.assertEqual(os.environ['RUNNER_TOKEN'],TOKEN)

    def test_rejects_missing_authentication(self):
        with patch.dict(os.environ, {'RUNNER_TOKEN': TOKEN}):
            self.assertEqual(TestClient(service.app).post('/run',json={'code':'print(1)'}).status_code,401)

    def test_missing_docker_fails_closed(self):
        with patch.dict(os.environ, {'RUNNER_TOKEN': TOKEN}), patch('service.shutil.which',return_value=None):
            result = TestClient(service.app).post('/run',headers={'Authorization':'Bearer '+TOKEN},json={'code':'print(1)'})
        self.assertEqual(result.status_code,503)

    def test_container_command_has_no_host_mounts_or_secrets(self):
        args = service.command('codequest-test')
        for flag in ['--network=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user=10001:10001','--memory=128m','--pids-limit=32','--pull=never']:
            self.assertIn(flag,args)
        for flag in ['--privileged','-v','--volume','--mount','-e','--env']:
            self.assertNotIn(flag,args)


# Explicit opt-in: these tests run only against the disposable Docker image.
@unittest.skipUnless(os.getenv('RUN_DOCKER_TESTS') == '1', 'Docker integration has not been enabled')
class DockerIntegrationTests(unittest.TestCase):
    def test_while_traces_show_conditions_updates_and_bounded_failure(self):
        import json
        def trace(client,source):
            response=client.post('/run',headers={'Authorization':'Bearer '+TOKEN},json={'code':source,'trace':True})
            self.assertEqual(response.status_code,200,response.text)
            result=response.json()
            self.assertEqual(result['status'],'ok',result)
            return json.loads(result['stdout'])
        with patch.dict(os.environ,{'RUNNER_TOKEN':TOKEN}), TestClient(service.app) as client:
            data=trace(client,'count = 3\nwhile count > 0:\n    print(count)\n    count -= 1\nprint("Go!")')
            self.assertEqual(data['status'],'ok',data)
            self.assertEqual(data['stdout'],'3\n2\n1\nGo!\n')
            conditions=[frame['explanation'] for frame in data['frames'] if frame['line']==2]
            self.assertEqual(len(conditions),4)
            self.assertTrue(all('True' in text for text in conditions[:3]))
            self.assertIn('False',conditions[-1])
            self.assertEqual([frame['variables']['count'] for frame in data['frames'] if frame['line']==4],['2','1','0'])
            data=trace(client,'count = 0\nwhile count > 0:\n    print(count)\n    count -= 1\nprint("Go!")')
            self.assertEqual(data['stdout'],'Go!\n')
            self.assertNotIn(3,[frame['line'] for frame in data['frames']])
            self.assertIn('False',data['frames'][1]['explanation'])
            data=trace(client,'energy = 2\nwhile energy < 5:\n    energy += 1\nprint(energy)')
            self.assertEqual(data['stdout'],'5\n')
            data=trace(client,'count = 0\nwhile True:\n    count += 1')
            self.assertEqual(data['status'],'limit',data)
            self.assertEqual(len(data['frames']),60)
            data=trace(client,'count = 1\nwhile count > 0:\n    print(missing)')
            self.assertEqual(data['status'],'error',data)
            self.assertIn('NameError',data['error'])
            self.assertEqual(data['frames'][-1]['line'],3)
            for source in ['count = 1\nwhile count:\n    break','count = 1\nwhile count:\n    count -= 1\nelse:\n    print("done")']:
                self.assertEqual(trace(client,source)['status'],'unsupported')

    def test_real_traces_and_supported_subset(self):
        import json
        def trace(client, code):
            response=client.post('/run',headers={'Authorization':'Bearer '+TOKEN},json={'code':code,'trace':True})
            self.assertEqual(response.status_code,200)
            result=response.json()
            self.assertEqual(result['status'],'ok',result)
            return json.loads(result['stdout'])
        with patch.dict(os.environ, {'RUNNER_TOKEN':TOKEN}), TestClient(service.app) as client:
            data=trace(client,'score = 10\nscore = score + 5\nprint(score)')
            self.assertEqual([frame['line'] for frame in data['frames']],[1,2,3])
            self.assertEqual([frame['variables']['score'] for frame in data['frames']],['10','15','15'])
            self.assertEqual(data['frames'][-1]['stdout'],'15\n')
            data=trace(client,'x = 2\nif x > 5:\n    print("large")\nelse:\n    print("small")')
            self.assertEqual(data['stdout'],'small\n')
            self.assertIn('False',data['frames'][1]['explanation'])
            self.assertNotIn(3,[frame['line'] for frame in data['frames']])
            data=trace(client,'total = 0\nfor n in range(1, 4):\n    total += n\nprint(total)')
            self.assertEqual(data['stdout'],'6\n')
            self.assertEqual([frame['variables']['total'] for frame in data['frames'] if frame['line']==3],['1','3','6'])
            for code in ['import os','while True:\n    pass','def f():\n    return 1','x = [1, 2]','if True: print(1)']:
                self.assertEqual(trace(client,code)['status'],'unsupported')
            data=trace(client,'x = 1\nprint(missing)')
            self.assertEqual(data['status'],'error')
            self.assertIn('NameError',data['error'])
            self.assertEqual(data['frames'][-1]['line'],2)
            data=trace(client,'for n in range(1000):\n    x = n')
            self.assertEqual(data['status'],'limit')
            self.assertLessEqual(len(data['frames']),60)
            data=trace(client,'label = "a" * 90')
            self.assertTrue(data['frames'][0]['variables']['label'].endswith('...'))

    def test_effective_resource_limits_and_cleanup(self):
        import subprocess
        source = 'from pathlib import Path\nassert int(Path("/sys/fs/cgroup/memory.max").read_text()) == 134217728\nassert int(Path("/sys/fs/cgroup/pids.max").read_text()) == 32\nquota, period = Path("/sys/fs/cgroup/cpu.max").read_text().split()\nassert int(quota) / int(period) == 0.5\nprint("limits verified")'
        with patch.dict(os.environ, {'RUNNER_TOKEN':TOKEN}), TestClient(service.app) as client:
            result = client.post('/run', headers={'Authorization':'Bearer '+TOKEN}, json={'code':source}).json()
            self.assertEqual(result['status'], 'ok', result)
            self.assertEqual(result['stdout'].strip(), 'limits verified')
            result = client.post('/run', headers={'Authorization':'Bearer '+TOKEN}, json={'code':'import time; time.sleep(60)'}).json()
            self.assertEqual(result['status'], 'timeout')
        remaining = subprocess.run(['docker','ps','-aq','--filter','name=codequest-'], capture_output=True, text=True, check=True)
        self.assertEqual(remaining.stdout.strip(), '', 'A submission container was not cleaned up')

    def test_real_execution_limits_and_isolation(self):
        with patch.dict(os.environ, {'RUNNER_TOKEN':TOKEN}), TestClient(service.app) as client:
            for source, expected in [('print(15)','ok'),('print(missing)','error'),('while True: pass','timeout'),('while True: print("x"*1000)','output_limit')]:
                result=client.post('/run',headers={'Authorization':'Bearer '+TOKEN},json={'code':source})
                self.assertEqual(result.status_code,200)
                # CPU ulimit may stop infinite work before the wall timeout.
                self.assertIn(result.json()['status'], ['timeout','error'] if expected=='timeout' else [expected])
            source='import os, socket\nassert os.getuid() == 10001\nassert "RUNNER_TOKEN" not in os.environ\ntry:\n open("/etc/probe", "w")\nexcept OSError:\n pass\nelse:\n raise AssertionError("root filesystem writable")\ns=socket.socket()\ns.settimeout(1)\ntry:\n s.connect(("1.1.1.1",443))\nexcept OSError:\n pass\nelse:\n raise AssertionError("network available")\nprint("isolated")'
            result=client.post('/run',headers={'Authorization':'Bearer '+TOKEN},json={'code':source}).json()
            self.assertEqual(result['status'],'ok')
            self.assertEqual(result['stdout'].strip(),'isolated')


if __name__ == '__main__':
    unittest.main()
