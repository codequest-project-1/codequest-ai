"""SQLite locally or TLS PostgreSQL when DATABASE_URL is configured.

Only trusted application SQL belongs here. Learner code is stored as a bound
value, never interpreted or executed by either database adapter.
"""
from contextlib import contextmanager
from functools import lru_cache
import hashlib
import ipaddress
import os
from pathlib import Path
import re
import sqlite3
import threading

import certifi
import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict
from psycopg.rows import dict_row


class DatabaseUnavailable(Exception):
    """Safe to report without the connection string or driver error details."""


class IntegrityError(Exception):
    """Portable constraint failure; private field values are not propagated."""


SCHEMA = '''
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
 salt TEXT NOT NULL, password_hash TEXT NOT NULL, progress TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires DOUBLE PRECISION NOT NULL);
CREATE TABLE IF NOT EXISTS drafts (
 user_id TEXT NOT NULL REFERENCES users(id), challenge_id TEXT NOT NULL,
 code TEXT NOT NULL, updated_at DOUBLE PRECISION NOT NULL, PRIMARY KEY(user_id, challenge_id));
CREATE TABLE IF NOT EXISTS coding_progress (
 user_id TEXT NOT NULL REFERENCES users(id), challenge_id TEXT NOT NULL,
 help_level INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0,
 solve_mode TEXT, completed_on TEXT, checks INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(user_id, challenge_id));
CREATE TABLE IF NOT EXISTS learning_activity (
 user_id TEXT NOT NULL REFERENCES users(id), activity_key TEXT NOT NULL,
 day TEXT NOT NULL, PRIMARY KEY(user_id, activity_key));
CREATE TABLE IF NOT EXISTS public_profiles (
 user_id TEXT PRIMARY KEY REFERENCES users(id), alias TEXT NOT NULL DEFAULT '', visible INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS execution_usage (
 owner TEXT, period INTEGER, bucket INTEGER, count INTEGER NOT NULL, PRIMARY KEY(owner,period,bucket));
'''
_initialized = set()
_initialize_lock = threading.Lock()
# Separate transaction-level locks are safe with Neon's transaction pooler.
_SCHEMA_LOCK, _WRITE_LOCK = 1740132041, 1740132042
_SQL_LITERALS = re.compile(r"('(?:''|[^'])*'|\"(?:\"\"|[^\"])*\"|--[^\n]*(?:\n|$)|/\*[\s\S]*?\*/)")


@lru_cache(maxsize=256)
def postgres_parameters(statement):
    """Adapt trusted qmark SQL without substituting inside literals/comments."""
    parts = _SQL_LITERALS.split(statement)
    return ''.join(part.replace('%', '%%') if i % 2 else part.replace('%', '%%').replace('?', '%s')
                   for i, part in enumerate(parts))


class PostgresConnection:
    def __init__(self, connection):
        self.connection = connection

    def execute(self, statement, parameters=()):
        if parameters:
            return self.connection.execute(postgres_parameters(statement), parameters)
        return self.connection.execute(statement)


def _postgres_options(url):
    if not url.startswith(('postgresql://', 'postgres://')):
        raise DatabaseUnavailable('The configured account database address is invalid.')
    settings = conninfo_to_dict(url)
    hosts = settings.get('host', '').split(',')
    local = bool(hosts and all(host == 'localhost' or _loopback(host) for host in hosts))
    options = {'connect_timeout': 10, 'row_factory': dict_row, 'prepare_threshold': None,
               'application_name': 'codequest-ai'}
    if os.getenv('APP_ENV') == 'production' or not local or os.getenv('DATABASE_SSLROOTCERT'):
        # Authenticate the server as well as encrypting the connection.
        options.update(sslmode='verify-full', sslrootcert=os.getenv('DATABASE_SSLROOTCERT') or certifi.where())
    return options


def _loopback(host):
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def _schema_name():
    name = os.getenv('DATABASE_SCHEMA', 'codequest')
    if not re.fullmatch(r'[a-z][a-z0-9_]{0,62}', name):
        raise DatabaseUnavailable('The configured account database schema is invalid.')
    return name


def _postgres_schema(connection, url, schema):
    key = (hashlib.sha256(url.encode()).digest(), schema)
    with _initialize_lock:
        if key not in _initialized:
            direct = os.getenv('DATABASE_URL_UNPOOLED', '').strip()
            migration = connection
            try:
                if direct and direct != url:
                    original, target = conninfo_to_dict(url), conninfo_to_dict(direct)
                    def endpoint(settings):
                        host = settings.get('host', '').lower().split('.')
                        host[0] = host[0].removesuffix('-pooler')
                        return ('.'.join(host), settings.get('port', '5432'), settings.get('dbname'))
                    if endpoint(original) != endpoint(target):
                        raise DatabaseUnavailable('The pooled and direct database settings must refer to the same database.')
                    migration = psycopg.connect(direct, **_postgres_options(direct))
                with migration.transaction():
                    migration.execute('SELECT pg_advisory_xact_lock(%s)', (_SCHEMA_LOCK,))
                    migration.execute(sql.SQL('CREATE SCHEMA IF NOT EXISTS {}').format(sql.Identifier(schema)))
                    migration.execute(sql.SQL('SET LOCAL search_path TO {}').format(sql.Identifier(schema)))
                    for statement in SCHEMA.split(';'):
                        if statement.strip():
                            migration.execute(statement)
            finally:
                if migration is not connection:
                    migration.close()
            _initialized.add(key)


@contextmanager
def connect(write=False):
    """Commit/rollback one short transaction, then close its connection.

    A configured but unavailable PostgreSQL database never falls back to SQLite.
    Explicit write transactions serialize read/merge/write operations just as
    SQLite's existing BEGIN IMMEDIATE does, including once-only XP and quotas.
    """
    url = os.getenv('DATABASE_URL', '').strip()
    connection = None
    try:
        if url:
            schema = _schema_name()
            connection = psycopg.connect(url, **_postgres_options(url))
            _postgres_schema(connection, url, schema)
            with connection.transaction():
                connection.execute(sql.SQL('SET LOCAL search_path TO {}').format(sql.Identifier(schema)))
                connection.execute("SET LOCAL statement_timeout = '15000ms'")
                connection.execute("SET LOCAL lock_timeout = '10000ms'")
                if write:
                    connection.execute('SELECT pg_advisory_xact_lock(%s)', (_WRITE_LOCK,))
                yield PostgresConnection(connection)
        else:
            path = Path(os.getenv('ACCOUNTS_DB', str(Path(__file__).resolve().parents[1] / 'data/accounts.sqlite3')))
            path.parent.mkdir(parents=True, exist_ok=True)
            connection = sqlite3.connect(path, timeout=10)
            connection.row_factory = sqlite3.Row
            connection.execute('PRAGMA foreign_keys=ON')
            connection.executescript(SCHEMA)
            with connection:
                if write:
                    connection.execute('BEGIN IMMEDIATE')
                yield connection
    except (sqlite3.IntegrityError, psycopg.IntegrityError):
        raise IntegrityError('Database constraint rejected the change.') from None
    except (sqlite3.Error, psycopg.Error, ValueError):
        raise DatabaseUnavailable('Account storage is temporarily unavailable. Please retry shortly.') from None
    finally:
        if connection is not None:
            connection.close()
