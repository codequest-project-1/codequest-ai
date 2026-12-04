"""Every DB test uses temporary SQLite or a verified local test-only Postgres."""
import ipaddress
import os
from pathlib import Path
import re
import secrets
from urllib.parse import urlsplit

import psycopg
from psycopg import sql


def environment(directory):
    url = os.getenv('CODEQUEST_TEST_DATABASE_URL', '')
    schema = 'codequest'
    if url:
        parsed = urlsplit(url)
        try:
            local = parsed.hostname == 'localhost' or ipaddress.ip_address(parsed.hostname).is_loopback
        except ValueError:
            local = False
        if not local or parsed.path != '/codequest_test':
            raise RuntimeError('Database tests require the isolated local codequest_test database.')
        schema = 'codequest_test_' + secrets.token_hex(12)
    return {'DATABASE_URL': url, 'DATABASE_URL_UNPOOLED': '', 'DATABASE_SCHEMA': schema,
            'ACCOUNTS_DB': str(Path(directory) / 'accounts.sqlite3')}


def cleanup(settings):
    if not settings['DATABASE_URL']:
        return
    schema = settings['DATABASE_SCHEMA']
    if not re.fullmatch(r'codequest_test_[0-9a-f]{24}', schema):
        raise RuntimeError('Refusing to remove a non-test schema.')
    with psycopg.connect(settings['DATABASE_URL'], sslmode='verify-full',
                         sslrootcert=os.environ['DATABASE_SSLROOTCERT'], autocommit=True) as connection:
        connection.execute(sql.SQL('DROP SCHEMA IF EXISTS {} CASCADE').format(sql.Identifier(schema)))
