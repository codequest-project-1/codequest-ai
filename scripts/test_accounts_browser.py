"""Exercise real account APIs in the browser without writing test users to the app database."""
import os
from pathlib import Path
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.request

root = Path(__file__).resolve().parent.parent
with socket.socket() as connection:
    if connection.connect_ex(('127.0.0.1',8002)) == 0:
        raise SystemExit('Test port 8002 is in use. Stop the old test API before retrying.')
with tempfile.TemporaryDirectory(prefix='codequest-auth-test-') as temporary:
    environment = os.environ.copy()
    environment['ACCOUNTS_DB'] = str(Path(temporary)/'accounts.sqlite3')
    environment['DATABASE_URL'] = ''
    environment['DATABASE_URL_UNPOOLED'] = ''
    environment['DATABASE_SCHEMA'] = 'codequest'
    environment['AUTH_TEST_API'] = 'http://127.0.0.1:8002'
    server = subprocess.Popen([str(root/'backend/.venv/Scripts/python.exe'),'-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8002'], cwd=root/'backend',env=environment,creationflags=subprocess.CREATE_NO_WINDOW if os.name=='nt' else 0)
    try:
        for _ in range(50):
            if server.poll() is not None:
                raise RuntimeError('Isolated test API failed to start')
            try:
                urllib.request.urlopen(environment['AUTH_TEST_API']+'/api/health',timeout=1).close()
                break
            except OSError:
                time.sleep(0.1)
        else:
            raise RuntimeError('Test API did not become ready')
        result=subprocess.run([shutil.which('npx.cmd') or 'npx','playwright','test','tests/accounts.spec.ts','--workers=1','--reporter=line'],cwd=root/'frontend',env=environment)
    finally:
        if os.name=='nt':
            subprocess.run(['taskkill','/PID',str(server.pid),'/T','/F'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        else:
            server.terminate()
        server.wait(timeout=10)
raise SystemExit(result.returncode)
