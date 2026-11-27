"""Create ignored deployment secrets without displaying them or overwriting a token."""
import argparse
import getpass
import os
from pathlib import Path
import secrets

parser = argparse.ArgumentParser()
parser.add_argument('--directory', type=Path, default=Path(__file__).parent / 'secrets')
parser.add_argument('--set-groq', action='store_true')
args = parser.parse_args()
args.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
if os.name != 'nt':
    args.directory.chmod(0o700)
for name, value in [('runner_token', secrets.token_urlsafe(48)), ('groq_api_key', '')]:
    path = args.directory / name
    try:
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
    except FileExistsError:
        continue
    with os.fdopen(descriptor, 'w', encoding='utf-8') as output:
        output.write(value)
    if os.name != 'nt':
        # Compose bind-mounts only this file; the host parent remains private.
        path.chmod(0o644)
if args.set_groq:
    value = getpass.getpass('Groq key (hidden; leave empty for written teaching only): ').strip()
    (args.directory / 'groq_api_key').write_text(value, encoding='utf-8')
print('Deployment secret files are ready. No values were displayed; existing runner token was preserved.')
