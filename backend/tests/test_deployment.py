import json
import os
from pathlib import Path
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest.mock import patch

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from app.accounts import attempts
from app.deployment import mount_frontend, runner_url
from app.main import app
from app.practice import runner_call
import database_fixture


ORIGIN = 'https://codequest.example.test'
SOURCE = {'challenge_id': 'variables', 'code': 'print(15)'}
RESULT = {'status': 'ok', 'stdout': '15\n', 'stderr': '', 'exit_code': 0}


class DeploymentTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.database_settings = database_fixture.environment(self.directory.name)
        self.environment = patch.dict(os.environ, {
            'APP_ENV': 'production', 'APP_ORIGIN': ORIGIN, 'COOKIE_SECURE': '1',
            **self.database_settings,
        })
        self.environment.start()
        attempts.clear()
        self.client = TestClient(app, base_url=ORIGIN, headers={'Origin': ORIGIN})

    def tearDown(self):
        self.client.close()
        database_fixture.cleanup(self.database_settings)
        self.environment.stop()
        self.directory.cleanup()

    def signup(self):
        response = self.client.post('/api/auth/signup', json={
            'name': 'Test Learner', 'email': 'learner@example.test', 'password': 'synthetic-test-passphrase',
        })
        self.assertEqual(response.status_code, 201, response.text)
        self.assertIn('secure', response.headers['set-cookie'].lower())

    def test_online_execution_and_ai_require_session_and_exact_origin(self):
        with patch('app.practice.runner_call', return_value=RESULT) as worker:
            for route, payload in [('run', SOURCE), ('check', SOURCE), ('trace', {'code': 'print(15)'})]:
                self.assertEqual(self.client.post('/api/practice/' + route, json=payload).status_code, 401)
            self.assertEqual(self.client.post('/api/tutor/hint', json=SOURCE).status_code, 401)
            worker.assert_not_called()
            self.assertEqual(self.client.get('/api/health').status_code, 200)
            self.assertEqual(self.client.get('/api/practice/challenges').status_code, 200)
            self.signup()
            blocked = self.client.post('/api/practice/run', json=SOURCE, headers={'Origin': 'http://localhost:5173'})
            self.assertEqual(blocked.status_code, 403)
            self.assertEqual(self.client.post('/api/practice/run', json=SOURCE).status_code, 200)
            self.assertEqual(worker.call_count, 1)

    def test_online_execution_quota_survives_new_client_and_does_not_call_worker(self):
        self.signup()
        clock = int(time.time() // 60 * 60 + 5)
        with patch('app.deployment.time.time', return_value=clock), patch('app.practice.runner_call', return_value=RESULT) as worker:
            for _ in range(12):
                response = self.client.post('/api/practice/run', json=SOURCE)
                self.assertEqual(response.status_code, 200, response.text)
            with TestClient(app, base_url=ORIGIN, headers={'Origin': ORIGIN}, cookies=self.client.cookies) as second:
                blocked = second.post('/api/practice/run', json=SOURCE)
                self.assertEqual(blocked.status_code, 429)
                self.assertTrue(blocked.headers['retry-after'].isdigit())
            self.assertEqual(worker.call_count, 12)

    def test_large_and_chunked_bodies_are_rejected_before_execution(self):
        self.signup()
        with patch('app.practice.runner_call') as worker:
            for content in [b'x' * 131073, iter([b'x' * 70000, b'x' * 70000])]:
                response = self.client.post('/api/practice/run', content=content, headers={'Content-Type': 'application/json'})
                self.assertEqual(response.status_code, 413)
            worker.assert_not_called()

    def test_only_configured_private_http_or_https_worker_addresses_are_accepted(self):
        for value in ['http://10.0.1.10:8001', 'http://runner:8001', 'https://worker.example.test:443']:
            with patch.dict(os.environ, {'RUNNER_URL': value}):
                self.assertEqual(runner_url(), value)
        for value in ['http://8.8.8.8:8001', 'http://169.254.169.254:80', 'http://0.0.0.0:8001',
                      'http://worker.example.test:8001', 'https://user:password@worker:443',
                      'http://runner:8001/path', 'http://runner:8001?redirect=1', 'http://runner:8001#fragment']:
            with patch.dict(os.environ, {'RUNNER_URL': value}), self.assertRaises(HTTPException):
                runner_url()

    def test_worker_redirect_does_not_forward_token_to_redirect_target(self):
        paths = []

        class RedirectWorker(BaseHTTPRequestHandler):
            def do_GET(self):
                paths.append(self.path)
                self.send_response(302)
                self.send_header('Location', '/credential-target')
                self.end_headers()

            def log_message(self, *args):
                pass

        server = ThreadingHTTPServer(('127.0.0.1', 0), RedirectWorker)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with patch.dict(os.environ, {'RUNNER_URL': f'http://127.0.0.1:{server.server_port}',
                                         'RUNNER_TOKEN': 'synthetic-worker-token-for-redirect-test'}):
                with self.assertRaises(HTTPException):
                    runner_call('/health')
            self.assertEqual(paths, ['/health'])
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)

    def test_production_frontend_and_api_share_origin_without_hiding_api_404(self):
        directory = Path(self.directory.name) / 'dist'
        directory.mkdir()
        (directory / 'index.html').write_text('<main>CodeQuest deployment fixture</main>', encoding='utf-8')
        site = FastAPI()
        site.add_api_route('/api/health', lambda: {'status': 'ok'})
        with patch.dict(os.environ, {'FRONTEND_DIST': str(directory)}):
            mount_frontend(site)
        with TestClient(site) as client:
            self.assertIn('CodeQuest deployment fixture', client.get('/').text)
            self.assertEqual(client.get('/api/health').json(), {'status': 'ok'})
            self.assertEqual(client.get('/api/not-found').status_code, 404)
            self.assertNotIn('deployment fixture', client.get('/api/not-found').text)
