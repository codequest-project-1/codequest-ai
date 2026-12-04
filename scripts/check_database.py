"""Validate configured account storage without printing credentials or account rows."""
from pathlib import Path
import os
import sys

from dotenv import load_dotenv

root = Path(__file__).resolve().parents[1]
load_dotenv(root / 'backend/.env', override=False)
sys.path.insert(0, str(root / 'backend'))
from app.storage import connect, DatabaseUnavailable

try:
    with connect() as database:
        assert database.execute('SELECT 1 AS ready').fetchone()['ready'] == 1
        for table in ('users','sessions','drafts','coding_progress','learning_activity','public_profiles','execution_usage'):
            # Only fixed, trusted table identifiers; never read account contents.
            database.execute('SELECT 1 FROM ' + table + ' LIMIT 0')
except DatabaseUnavailable:
    raise SystemExit('Database check failed. Check private backend settings and network access; no credentials were displayed.')
print('Database connection and application schema verified (' + ('PostgreSQL' if os.getenv('DATABASE_URL') else 'SQLite') + '). No account contents or credentials were displayed.')
