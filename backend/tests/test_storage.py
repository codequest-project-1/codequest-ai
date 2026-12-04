"""Run the same storage/security contracts on SQLite and isolated PostgreSQL."""
from concurrent.futures import ThreadPoolExecutor
import os
from unittest.mock import patch
import unittest

import psycopg
import test_accounts
from app.main import app
from app.rewards import ANSWERS
from app.storage import connect, _postgres_options
from fastapi.testclient import TestClient


class StorageTests(unittest.TestCase):
    setUp = test_accounts.AccountTests.setUp
    tearDown = test_accounts.AccountTests.tearDown
    signup = test_accounts.AccountTests.signup

    def test_values_are_bound_and_sql_literal_question_marks_are_preserved(self):
        value = "print('hello?'); DROP TABLE users; -- 100%"
        with connect() as db:
            row = db.execute("SELECT ? AS value, '?' AS literal, '100%' AS percent", (value,)).fetchone()
            self.assertEqual(row['value'], value)
            self.assertEqual(row['literal'], '?')
            self.assertEqual(row['percent'], '100%')
            self.assertEqual(db.execute('SELECT COUNT(*) AS total FROM users').fetchone()['total'], 0)

    def test_failed_write_rolls_back_without_harming_next_transaction(self):
        with self.assertRaises(RuntimeError):
            with connect(write=True) as db:
                db.execute('INSERT INTO users(id,name,email,salt,password_hash) VALUES(?,?,?,?,?)',
                           ('rollback-test', 'Fixture', 'rollback@example.test', '00', 'unused-test-hash'))
                raise RuntimeError('Abort this test transaction')
        with connect() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) AS total FROM users').fetchone()['total'], 0)
        self.assertEqual(self.signup().status_code, 201)

    def test_concurrent_lesson_updates_merge_without_losing_answers(self):
        self.assertEqual(self.signup().status_code, 201)
        self.client.post('/api/auth/progress', json={'lesson_id': 'first-program', 'read': True})
        def answer(question):
            return self.client.post('/api/auth/progress', json={
                'lesson_id': 'first-program', 'question': question, 'answer': ANSWERS['first-program'][question],
            }).status_code
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(list(pool.map(answer, [0, 1])), [200, 200])
        self.assertEqual(self.client.get('/api/auth/progress').json()['first-program']['passed'], [0, 1])
        self.assertEqual(self.client.get('/api/auth/rewards').json()['xp'], 40)

    def test_bad_postgres_configuration_fails_closed_without_sqlite_or_secret_leak(self):
        with patch.dict(os.environ, {'DATABASE_URL': 'postgresql://fixture:private-sentinel@127.0.0.1:1/unavailable'}), \
             patch('app.storage.psycopg.connect', side_effect=psycopg.OperationalError('private-sentinel')), \
             patch('app.storage.sqlite3.connect') as local:
            response = self.signup()
            self.assertEqual(response.status_code, 503)
            self.assertNotIn('private-sentinel', response.text)
            self.assertNotIn('postgresql://', response.text)
            local.assert_not_called()

    def test_production_cannot_disable_tls_or_server_certificate_verification(self):
        with patch.dict(os.environ, {'APP_ENV': 'production'}):
            options = _postgres_options('postgresql://fixture@127.0.0.1:5432/fixture?sslmode=disable')
            self.assertEqual(options['sslmode'], 'verify-full')
            self.assertTrue(options['sslrootcert'])
