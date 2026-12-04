"""Run backend contracts against a disposable, TLS-verified LOCAL PostgreSQL.

Uses fresh synthetic credentials and a temporary schema per test. It cannot
target Neon or the real local account DB. Requires Docker and OpenSSL.
"""
from pathlib import Path
import os
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import uuid

import psycopg

root = Path(__file__).resolve().parents[1]
openssl = shutil.which('openssl')
if not openssl:
    candidate = Path(os.environ.get('ProgramFiles', 'C:/Program Files')) / 'Git/usr/bin/openssl.exe'
    if candidate.is_file():
        openssl = str(candidate)
if not openssl or not shutil.which('docker'):
    raise SystemExit('This isolated test requires Docker and OpenSSL (Git for Windows includes OpenSSL).')

temporary_root = root / 'tmp'
temporary_root.mkdir(exist_ok=True)
name = 'codequest-db-test-' + uuid.uuid4().hex
with tempfile.TemporaryDirectory(prefix='postgres-contract-', dir=temporary_root) as directory:
    work = Path(directory).resolve()
    if not work.is_relative_to(temporary_root.resolve()):
        raise SystemExit('Unsafe temporary test directory rejected.')
    certificate, key = work / 'server.crt', work / 'server.key'
    subprocess.run([openssl, 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
                    '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost,IP:127.0.0.1',
                    '-keyout', str(key), '-out', str(certificate)], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    with socket.socket() as listener:
        listener.bind(('127.0.0.1', 0))
        port = listener.getsockname()[1]
    password = secrets.token_urlsafe(32)
    environment = os.environ.copy()
    environment['POSTGRES_PASSWORD'] = password
    setup = '''cp /bootstrap/server.key /tmp/server.key
cp /bootstrap/server.crt /tmp/server.crt
chown postgres:postgres /tmp/server.key /tmp/server.crt
chmod 600 /tmp/server.key
exec docker-entrypoint.sh postgres -c ssl=on -c ssl_cert_file=/tmp/server.crt -c ssl_key_file=/tmp/server.key'''
    command = ['docker', 'run', '-d', '--name', name, '--label', 'com.codequest.test=postgres-contract',
               '-p', f'127.0.0.1:{port}:5432', '--memory=512m', '--cpus=1', '--pids-limit=128',
               '--tmpfs', '/var/lib/postgresql/data:rw,size=256m',
               '-v', work.as_posix() + ':/bootstrap:ro',
               '-e', 'POSTGRES_USER=codequest_test', '-e', 'POSTGRES_DB=codequest_test',
               '-e', 'POSTGRES_PASSWORD', '--entrypoint', 'sh', 'postgres:17-alpine', '-ec', setup]
    try:
        subprocess.run(command, env=environment, check=True, stdout=subprocess.DEVNULL)
        url = f'postgresql://codequest_test:{password}@127.0.0.1:{port}/codequest_test'
        for attempt in range(40):
            try:
                with psycopg.connect(url, connect_timeout=1, sslmode='verify-full', sslrootcert=str(certificate)) as db:
                    db.execute('SELECT 1')
                break
            except psycopg.Error:
                time.sleep(0.5)
        else:
            raise SystemExit('The isolated TLS PostgreSQL test service did not become ready.')
        environment.update(DATABASE_URL='', DATABASE_URL_UNPOOLED='', APP_ENV='',
                           DATABASE_SCHEMA='codequest', DATABASE_SSLROOTCERT=str(certificate),
                           CODEQUEST_TEST_DATABASE_URL=url)
        print('Running backend contracts against isolated local PostgreSQL with certificate verification.', flush=True)
        result = subprocess.run([sys.executable, '-m', 'unittest', 'discover', '-s', 'tests', '-v'],
                                cwd=root / 'backend', env=environment)
        exit_code = result.returncode
    finally:
        inspect = subprocess.run(['docker', 'inspect', '--format', '{{index .Config.Labels "com.codequest.test"}}', name],
                                 capture_output=True, text=True)
        if inspect.returncode == 0 and inspect.stdout.strip() == 'postgres-contract':
            subprocess.run(['docker', 'rm', '-f', '-v', name], stdout=subprocess.DEVNULL, check=True)
    raise SystemExit(exit_code)
