"""Start the local API and private runner with a shared, temporary token."""
import os
from pathlib import Path
import secrets
import socket
import subprocess
import time


def main():
    root = Path(__file__).resolve().parent.parent
    for port in (8000, 8001):
        with socket.socket() as connection:
            if connection.connect_ex(('127.0.0.1', port)) == 0:
                raise SystemExit(f'Port {port} is in use. Stop the existing project service with Ctrl+C first.')
    environment = os.environ.copy()
    environment['RUNNER_TOKEN'] = secrets.token_urlsafe(32)
    for folder in (Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs/DockerDesktop/resources/bin', Path('C:/Program Files/Docker/Docker/resources/bin')):
        if (folder / 'docker.exe').is_file():
            environment['PATH'] = str(folder) + os.pathsep + environment.get('PATH', '')
            break
    children = []
    try:
        for folder, module, port in [('execution-service','service:app',8001), ('backend','app.main:app',8000)]:
            python = root / folder / '.venv/Scripts/python.exe'
            if not python.is_file():
                raise RuntimeError(f'Create the virtual environment in {folder} first. See docs/EXECUTION.md.')
            child_environment = environment.copy()
            if folder == 'execution-service':
                # The private execution worker needs neither AI nor database credentials.
                for name in tuple(child_environment):
                    if name in {'GROQ_API_KEY','DATABASE_URL','DATABASE_URL_UNPOOLED'} or name.startswith('NEON_'):
                        child_environment.pop(name, None)
            children.append(subprocess.Popen([str(python), '-m', 'uvicorn', module, '--host', '127.0.0.1', '--port', str(port)], cwd=root/folder, env=child_environment, creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0))
        print('Starting API on port 8000 and private worker on port 8001. Keep this terminal open.', flush=True)
        print('The private connection token is generated for this session and is never printed or stored.', flush=True)
        while all(child.poll() is None for child in children):
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        for child in children:
            if child.poll() is None:
                if os.name == 'nt':
                    # Windows virtual-environment launchers spawn an interpreter
                    # child. Stop only this tracked service's process tree.
                    subprocess.run(['taskkill', '/PID', str(child.pid), '/T', '/F'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                else:
                    child.terminate()
        for child in children:
            child.wait(timeout=10)


if __name__ == '__main__':
    main()
