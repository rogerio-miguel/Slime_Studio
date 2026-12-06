"""Leitura de variáveis booleanas do `.env`."""

import sys

import pytest

from core import config as modulo_config
from core.config import (
    _extrair_caminho_banco,
    _ler_booleano,
    _ler_modo_de_journal,
    _url_com_caminho,
)
from core.erros import ErroDeConfiguracao


@pytest.mark.parametrize(
    ("valor", "esperado"),
    [("true", True), ("TRUE", True), ("1", True), ("false", False), (" 0 ", False)],
)
def test_ler_booleano_aceita_true_false_0_1(valor, esperado):
    assert _ler_booleano("X", valor, padrao=not esperado) is esperado


@pytest.mark.parametrize("valor", [None, "", "   "])
def test_ler_booleano_ausente_usa_o_padrao(valor):
    assert _ler_booleano("X", valor, padrao=True) is True
    assert _ler_booleano("X", valor, padrao=False) is False


def test_ler_booleano_invalido_levanta_com_o_nome_da_variavel():
    with pytest.raises(ErroDeConfiguracao, match="ZELADOR_ATIVO"):
        _ler_booleano("ZELADOR_ATIVO", "talvez", padrao=True)


@pytest.mark.skipif(sys.platform != "win32", reason="caminho POSIX só é inválido no Windows")
def test_caminho_de_banco_posix_no_windows_e_recusado():
    with pytest.raises(ErroDeConfiguracao, match="sem letra de drive"):
        _extrair_caminho_banco("sqlite+aiosqlite:////home/x/a.db")


@pytest.mark.skipif(sys.platform != "win32", reason="letra de drive só existe no Windows")
def test_caminho_de_banco_com_drive_no_windows_e_aceito():
    caminho = _extrair_caminho_banco("sqlite+aiosqlite:///C:/x/a.db")

    assert caminho.drive == "C:"


def test_carregar_config_cria_a_pasta_do_banco(tmp_path, monkeypatch):
    pasta = tmp_path / "ainda" / "nao" / "existe"
    env = tmp_path / ".env"
    url = f"sqlite+aiosqlite:///{(pasta / 'x.db').as_posix()}"
    env.write_text(f"DATABASE_URL={url}\nMEDIA_ROOT={tmp_path / 'media'}\n")
    monkeypatch.setattr(modulo_config.shutil, "which", lambda nome: f"/fake/{nome}")
    monkeypatch.setattr(modulo_config, "_extrair_caminho_banco", lambda _url: pasta / "x.db")

    config = modulo_config.carregar_config(env)

    assert pasta.is_dir()
    assert config.caminho_lock == pasta / "worker.lock"


@pytest.mark.parametrize(
    ("valor", "esperado"),
    [(None, "WAL"), ("  ", "WAL"), ("delete", "DELETE"), (" Truncate ", "TRUNCATE")],
)
def test_modo_de_journal_normaliza_e_tem_wal_como_padrao(valor, esperado):
    assert _ler_modo_de_journal(valor) == esperado


@pytest.mark.parametrize("valor", ["OFF", "MEMORY", "WAL; DROP TABLE anime"])
def test_modo_de_journal_fora_da_lista_levanta(valor):
    with pytest.raises(ErroDeConfiguracao, match="SQLITE_JOURNAL_MODE"):
        _ler_modo_de_journal(valor)


def test_url_relativa_vira_absoluta_a_partir_da_raiz_do_repo():
    caminho = _extrair_caminho_banco("sqlite+aiosqlite:///data/x.db")

    url = _url_com_caminho("sqlite+aiosqlite:///data/x.db", caminho)

    assert caminho.is_absolute()
    assert url == f"sqlite+aiosqlite:///{caminho.as_posix()}"
    assert _extrair_caminho_banco(url) == caminho
