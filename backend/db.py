import os
import sqlite3
from datetime import date, datetime
from decimal import Decimal
from contextlib import contextmanager

from flask import g, has_request_context

from backend.config import Config

# psycopg2 is only needed when connecting to Supabase PostgreSQL online.
# Keeping the import optional lets the app run offline with zero extra packages.
try:
    import psycopg2
    from psycopg2.extras import RealDictCursor
except ImportError:
    psycopg2 = None
    RealDictCursor = None


def is_postgres():
    """Returns True when a Supabase/PostgreSQL connection string is configured."""
    url = Config.DATABASE_URL
    return url.startswith("postgres://") or url.startswith("postgresql://")


def _normalize_pg_url(url):
    """
    Supabase sometimes gives postgres:// URLs, while psycopg2 prefers postgresql://.
    Also safely URL-encodes raw '@' characters inside passwords if someone pasted an unescaped URI.
    """
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]

    scheme, sep, rest = url.partition("://")
    if sep and "@" in rest:
        # Everything after the last '@' is host:port/db; anything before is user:pass
        creds, host_part = rest.rsplit("@", 1)
        if ":" in creds:
            user, pwd = creds.split(":", 1)
            if "@" in pwd:
                pwd = pwd.replace("@", "%40")
            url = f"{scheme}://{user}:{pwd}@{host_part}"

    if "sslmode=" not in url:
        qsep = "&" if "?" in url else "?"
        url = f"{url}{qsep}sslmode=require"
    return url


def _translate_placeholders(sql):
    """
    We write queries with SQLite-style '?' placeholders everywhere to keep
    the codebase readable. When running against PostgreSQL, swap each
    placeholder outside string literals to '%s'.
    """
    if not is_postgres():
        return sql

    out = []
    in_single_quote = False
    i = 0
    length = len(sql)
    while i < length:
        ch = sql[i]
        if ch == "'":
            if in_single_quote and i + 1 < length and sql[i + 1] == "'":
                out.append("''")
                i += 2
                continue
            in_single_quote = not in_single_quote
            out.append(ch)
        elif ch == "?" and not in_single_quote:
            out.append("%s")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def _clean_value(val):
    """Convert Postgres Decimal/datetime types into clean JSON-friendly Python primitives."""
    if isinstance(val, Decimal):
        return float(val)
    if isinstance(val, (datetime, date)):
        return val.isoformat(sep=" ") if isinstance(val, datetime) else val.isoformat()
    return val


def _row_to_dict(row):
    if row is None:
        return None
    return {k: _clean_value(v) for k, v in dict(row).items()}


def _open_raw_connection():
    """Creates a fresh SQLite or PostgreSQL connection."""
    if is_postgres():
        if psycopg2 is None:
            raise RuntimeError(
                "DATABASE_URL is set for PostgreSQL, but psycopg2-binary is not installed. "
                "Run: pip install psycopg2-binary"
            )
        return psycopg2.connect(_normalize_pg_url(Config.DATABASE_URL), connect_timeout=8)

    db_dir = os.path.dirname(Config.SQLITE_PATH)
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)
    conn = sqlite3.connect(Config.SQLITE_PATH, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def close_request_connection(exception=None):
    """Closes the per-request shared DB connection cleanly when a Flask request ends."""
    conn = g.pop("_db_conn", None)
    if conn is not None:
        try:
            conn.close()
        except Exception:
            pass


@contextmanager
def get_connection():
    """
    Reuses a single DB connection across all queries inside one HTTP request
    (dramatically faster on Supabase PostgreSQL: 1 handshake instead of 8!).
    Outside an HTTP request (e.g. startup/CLI scripts), opens & closes cleanly.
    """
    if has_request_context():
        conn = g.get("_db_conn")
        # Re-open if missing or if Postgres connection was dropped
        if conn is None or (is_postgres() and getattr(conn, "closed", 0) != 0):
            conn = _open_raw_connection()
            g._db_conn = conn
        try:
            yield conn
            conn.commit()
        except Exception:
            try:
                conn.rollback()
            except Exception:
                pass
            raise
    else:
        conn = _open_raw_connection()
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def _cursor(conn):
    if is_postgres():
        return conn.cursor(cursor_factory=RealDictCursor)
    return conn.cursor()


def query_all(sql, params=()):
    """Run a SELECT query and return a list of dictionaries."""
    sql = _translate_placeholders(sql)
    with get_connection() as conn:
        cur = _cursor(conn)
        cur.execute(sql, params)
        rows = cur.fetchall()
        return [_row_to_dict(r) for r in rows]


def query_one(sql, params=()):
    """Run a SELECT query and return a single dictionary (or None)."""
    sql = _translate_placeholders(sql)
    with get_connection() as conn:
        cur = _cursor(conn)
        cur.execute(sql, params)
        row = cur.fetchone()
        return _row_to_dict(row)


def execute(sql, params=()):
    """Run an INSERT, UPDATE, or DELETE statement and return affected row count."""
    sql = _translate_placeholders(sql)
    with get_connection() as conn:
        cur = _cursor(conn)
        cur.execute(sql, params)
        return cur.rowcount


def insert_and_get_id(sql, params=(), pk_col="id"):
    """
    Insert a row and return its generated primary key across both SQLite and PostgreSQL.
    Postgres needs RETURNING <pk_col> whereas SQLite gives us cursor.lastrowid.
    """
    pg = is_postgres()
    query = _translate_placeholders(sql)
    if pg and "returning " not in query.lower():
        query = f"{query.rstrip('; ')} RETURNING {pk_col}"

    with get_connection() as conn:
        cur = _cursor(conn)
        cur.execute(query, params)
        if pg:
            row = cur.fetchone()
            return row[pk_col] if row else None
        return cur.lastrowid


def db_mode_label():
    """Helpful status string shown in /api/health and Admin Panel."""
    return "Supabase PostgreSQL (Online)" if is_postgres() else "SQLite (Offline Local)"
