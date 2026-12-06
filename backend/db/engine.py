"""Engine/sessionmaker assíncronos do SQLAlchemy, com os pragmas do SQLite fixados
por conexão (ESPECIFICACAO.md §4)."""

import sqlite3

from sqlalchemy import event
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from core.config import Config


def criar_engine(config: Config) -> AsyncEngine:
    # `hide_parameters`: um erro de SQL não despeja os valores dos parâmetros no log/traceback.
    engine = create_async_engine(config.database_url, hide_parameters=True)

    @event.listens_for(engine.sync_engine, "connect")
    def _fixar_pragmas(conexao_dbapi: sqlite3.Connection, _registro) -> None:
        cursor = conexao_dbapi.cursor()
        # busy_timeout antes do journal_mode: trocar o modo pede lock exclusivo, e API e
        # worker conectam juntos no start.
        cursor.execute("PRAGMA busy_timeout=5000")
        modo = config.sqlite_journal_mode
        cursor.execute(f"PRAGMA journal_mode={modo}")  # noqa: S608 — validado em core.config
        # NORMAL só é seguro com WAL; no diário de rollback, queda de energia corrompe.
        cursor.execute(f"PRAGMA synchronous={'NORMAL' if modo == 'WAL' else 'FULL'}")
        cursor.execute("PRAGMA foreign_keys=ON")
        # Schema de banco alterado por outro processo não executa função/trigger; e página
        # corrompida vira erro em vez de leitura fora dos limites (sqlite.org/security).
        cursor.execute("PRAGMA trusted_schema=OFF")
        cursor.execute("PRAGMA cell_size_check=ON")
        cursor.close()

    return engine


def criar_sessionmaker(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(engine, expire_on_commit=False)


def url_sincrona(database_url: str) -> str:
    """`sqlite+aiosqlite://...` -> `sqlite://...`, para uso do Alembic (engine síncrono)."""
    return database_url.replace("sqlite+aiosqlite://", "sqlite://", 1)
