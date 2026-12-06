"""Pragmas que `db/engine.py::criar_engine` fixa por conexão."""

from pathlib import Path

import pytest
from sqlalchemy import text

from core.config import Config
from db.engine import criar_engine


def _config(tmp_path: Path, modo: str) -> Config:
    return Config(
        database_url=f"sqlite+aiosqlite:///{tmp_path / 'test.db'}",
        media_root=tmp_path,
        raiz_repo=tmp_path,
        ffmpeg=Path("ffmpeg"),
        ffprobe=Path("ffprobe"),
        caminho_lock=tmp_path / "worker.lock",
        sqlite_journal_mode=modo,
    )


@pytest.mark.parametrize(
    ("modo", "journal", "synchronous"),
    [("WAL", "wal", 1), ("DELETE", "delete", 2)],  # synchronous: 1=NORMAL, 2=FULL
)
async def test_modo_de_journal_e_synchronous_seguem_a_config(tmp_path, modo, journal, synchronous):
    engine = criar_engine(_config(tmp_path, modo))
    try:
        async with engine.connect() as conexao:
            assert (await conexao.execute(text("PRAGMA journal_mode"))).scalar() == journal
            assert (await conexao.execute(text("PRAGMA synchronous"))).scalar() == synchronous
    finally:
        await engine.dispose()


async def test_banco_em_wal_volta_para_delete_ao_mudar_a_config(tmp_path):
    """Banco copiado do Linux vem em WAL; na pasta compartilhada precisa virar DELETE."""
    for modo, esperado in (("WAL", "wal"), ("DELETE", "delete")):
        engine = criar_engine(_config(tmp_path, modo))
        try:
            async with engine.connect() as conexao:
                assert (await conexao.execute(text("PRAGMA journal_mode"))).scalar() == esperado
        finally:
            await engine.dispose()
