"""Read service-specific secret files; never log values or execute learner code."""
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit


def main():
    mode = sys.argv[1]
    if mode not in {'api', 'worker'}:
        raise SystemExit('Unknown deployment service.')
    names = ['RUNNER_TOKEN', 'GROQ_API_KEY'] if mode == 'api' else ['RUNNER_TOKEN']
    for name in names:
        if file := os.getenv(name + '_FILE'):
            os.environ[name] = Path(file).read_text(encoding='utf-8').strip()
    if os.getenv('APP_ENV') != 'production' or len(os.getenv('RUNNER_TOKEN', '')) < 32:
        raise SystemExit('Production mode and a private runner token of at least 32 characters are required.')
    if mode == 'api':
        if not os.getenv('RUNNER_URL'):
            raise SystemExit('Set RUNNER_URL to the private execution worker before starting the API.')
        origin = urlsplit(os.getenv('APP_ORIGIN', ''))
        if origin.scheme != 'https' or not origin.hostname or origin.path or origin.query or origin.fragment or origin.username or origin.password or os.getenv('COOKIE_SECURE') != '1':
            raise SystemExit('Set APP_ORIGIN to the exact HTTPS site origin and COOKIE_SECURE=1.')
        sys.path.insert(0, str(Path.cwd()))
        from app.deployment import runner_url
        runner_url()
        module, port = 'app.main:app', '8000'
        proxy = ['--proxy-headers', '--forwarded-allow-ips=*']
    else:
        for name in tuple(os.environ):
            if name in {'GROQ_API_KEY','DATABASE_URL','DATABASE_URL_UNPOOLED'} or name.startswith('NEON_'):
                os.environ.pop(name, None)
        if os.getenv('RUNNER_RUNTIME') != 'runsc':
            raise SystemExit('The online worker requires RUNNER_RUNTIME=runsc. No fallback runtime is allowed.')
        module, port, proxy = 'service:app', '8001', ['--no-proxy-headers']
    # One process keeps existing in-process account/tutor throttles coherent.
    os.execvp(sys.executable, [sys.executable, '-m', 'uvicorn', module, '--host', '0.0.0.0', '--port', port,
                             '--workers', '1', '--limit-concurrency', '64', '--timeout-keep-alive', '5',
                             '--no-server-header', *proxy])


if __name__ == '__main__':
    main()
