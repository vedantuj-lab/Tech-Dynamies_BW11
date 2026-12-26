"""Database engine, session lifecycle, and PostgreSQL Row-Level Security (RLS) context helpers."""

from __future__ import annotations

import os
from collections.abc import Generator
from typing import Optional

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker


def get_database_url(explicit_url: Optional[str] = None) -> str:
    url = (explicit_url or os.getenv("DATABASE_URL", "")).strip()
    if not url:
        raise RuntimeError(
            "DATABASE_URL environment variable must be set before opening a database connection."
        )
    return url


def create_db_engine(explicit_url: Optional[str] = None, echo: bool = False) -> Engine:
    url = get_database_url(explicit_url)
    connect_args = {}
    if url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
    return create_engine(
        url,
        echo=echo,
        pool_pre_ping=True,
        future=True,
        connect_args=connect_args,
    )


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def set_rls_context(
    session: Session,
    *,
    tenant_org_id: Optional[str],
    actor_role: str,
    actor_user_id: Optional[str] = None,
) -> None:
    """Bind tenant and RBAC actor context locally to the active PostgreSQL transaction.

    Uses parameterized `set_config(..., is_local => true)` so settings automatically reset
    on transaction commit/rollback and cannot suffer SQL injection.
    """
    dialect = session.bind.dialect.name if session.bind is not None else ""
    if dialect != "postgresql":
        return

    session.execute(
        text("SELECT set_config('app.current_tenant_org_id', :org_id, true)"),
        {"org_id": tenant_org_id or ""},
    )
    session.execute(
        text("SELECT set_config('app.current_role', :role, true)"),
        {"role": actor_role},
    )
    session.execute(
        text("SELECT set_config('app.current_user_id', :user_id, true)"),
        {"user_id": actor_user_id or ""},
    )


def clear_rls_context(session: Session) -> None:
    dialect = session.bind.dialect.name if session.bind is not None else ""
    if dialect != "postgresql":
        return
    session.execute(text("SELECT set_config('app.current_tenant_org_id', '', true)"))
    session.execute(text("SELECT set_config('app.current_role', '', true)"))
    session.execute(text("SELECT set_config('app.current_user_id', '', true)"))


def get_db() -> Generator[Session, None, None]:
    engine = create_db_engine()
    session_local = create_session_factory(engine)
    db = session_local()
    try:
        yield db
    finally:
        db.close()
