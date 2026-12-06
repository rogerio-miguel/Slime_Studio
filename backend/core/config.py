"""Configuração de runtime do Slime Studio — bootstrap/infraestrutura, não domínio
puro (faz I/O: lê `.env` via `python-dotenv`, cria diretório, sonda gravabilidade,
resolve binários no PATH).

Lê `.env` ancorado na raiz do repositório (nunca no cwd — o worker e a API podem
ser invocados de diretórios diferentes) e resolve os caminhos/ferramentas que o
resto do sistema depende, falhando cedo e explicitamente se algo estiver faltando.
"""

import shutil
import sys
from dataclasses import dataclass
from pathlib import Path

from dotenv import dotenv_values

from core.erros import ErroDeConfiguracao

# backend/core/config.py -> parents[0]=core, [1]=backend, [2]=raiz do repo.
_RAIZ_REPO = Path(__file__).resolve().parents[2]

_NOME_ARQUIVO_LOCK = "worker.lock"

# WAL é o padrão (API e worker leem e escrevem ao mesmo tempo). DELETE (diário de
# rollback) é pro banco que fica numa pasta compartilhada entre Linux e Windows: o
# WAL depende de `mmap` do `-shm`, que o driver NTFS do Linux só emula.
_MODOS_DE_JOURNAL = ("WAL", "DELETE", "TRUNCATE")


@dataclass(frozen=True, slots=True)
class Config:
    database_url: str
    media_root: Path
    raiz_repo: Path
    ffmpeg: Path
    ffprobe: Path
    caminho_lock: Path
    # Token do TMDB (provedor padrão de arte — capa/banner/thumb de episódio,
    # ver PLANO_ARTE_TMDB.md). Default `None` obrigatório: ausência é DEGRADE
    # pra AniList (D2 do plano), nunca `ErroDeConfiguracao` — ao contrário de
    # `database_url`/`ffmpeg`/`ffprobe` acima, que são hard-fail. Campo NOVO
    # no fim da dataclass pra não quebrar as construções por keyword já
    # existentes em `tests/conftest.py` e outros arquivos de teste.
    tmdb_token: str | None = None
    # Liga o zelador de fontes (`api/servicos/zelador.py`). Ligado por padrão;
    # `ZELADOR_ATIVO=false` no .env o desliga (vale no próximo start da API).
    zelador_ativo: bool = True
    sqlite_journal_mode: str = "WAL"


def carregar_config(env_path: Path | None = None) -> Config:
    """Carrega e valida a configuração. Levanta `ErroDeConfiguracao` com mensagem
    explícita se algo obrigatório faltar ou for inválido."""
    caminho_env = env_path if env_path is not None else _RAIZ_REPO / ".env"
    valores = dict(dotenv_values(caminho_env)) if caminho_env.exists() else {}

    database_url = valores.get("DATABASE_URL")
    if not database_url:
        raise ErroDeConfiguracao(
            f"DATABASE_URL não definida (esperada em {caminho_env})."
        )

    media_root = _resolver_media_root(valores.get("MEDIA_ROOT") or "./media")
    ffmpeg = _localizar_ferramenta("ffmpeg")
    ffprobe = _localizar_ferramenta("ffprobe")
    caminho_banco = _extrair_caminho_banco(database_url)
    # URL relativa (`sqlite:///data/x.db`) é resolvida aqui contra a raiz do repo; o
    # SQLAlchemy a leria contra o cwd, e API/worker/alembic rodam de `backend/`.
    database_url = _url_com_caminho(database_url, caminho_banco)
    pasta_do_banco = caminho_banco.parent
    # O SQLite cria o arquivo, não a pasta: sem isto o `alembic upgrade head` de um
    # clone novo falha com "unable to open database file".
    pasta_do_banco.mkdir(parents=True, exist_ok=True)
    caminho_lock = pasta_do_banco / _NOME_ARQUIVO_LOCK
    tmdb_token = valores.get("TMDB_READ_ACCESS_TOKEN") or None

    return Config(
        database_url=database_url,
        media_root=media_root,
        raiz_repo=_RAIZ_REPO,
        ffmpeg=ffmpeg,
        ffprobe=ffprobe,
        caminho_lock=caminho_lock,
        tmdb_token=tmdb_token,
        zelador_ativo=_ler_booleano("ZELADOR_ATIVO", valores.get("ZELADOR_ATIVO"), padrao=True),
        sqlite_journal_mode=_ler_modo_de_journal(valores.get("SQLITE_JOURNAL_MODE")),
    )


def _url_com_caminho(database_url: str, caminho: Path) -> str:
    esquema = database_url.split("://", 1)[0]
    return f"{esquema}:///{caminho.as_posix()}"


def _ler_modo_de_journal(valor: str | None) -> str:
    if valor is None or not valor.strip():
        return "WAL"
    normalizado = valor.strip().upper()
    if normalizado not in _MODOS_DE_JOURNAL:
        raise ErroDeConfiguracao(
            f"SQLITE_JOURNAL_MODE deve ser {' / '.join(_MODOS_DE_JOURNAL)}, "
            f"recebido {valor!r}."
        )
    return normalizado


def _ler_booleano(nome: str, valor: str | None, *, padrao: bool) -> bool:
    if valor is None or not valor.strip():
        return padrao
    normalizado = valor.strip().lower()
    if normalizado in ("1", "true"):
        return True
    if normalizado in ("0", "false"):
        return False
    raise ErroDeConfiguracao(f"{nome} deve ser true ou false, recebido {valor!r}.")


def _resolver_media_root(valor: str) -> Path:
    caminho = Path(valor)
    if not caminho.is_absolute():
        caminho = _RAIZ_REPO / caminho
    caminho = caminho.resolve()

    caminho.mkdir(parents=True, exist_ok=True)
    if not _diretorio_gravavel(caminho):
        raise ErroDeConfiguracao(f"MEDIA_ROOT não é gravável: {caminho}")
    return caminho


def _diretorio_gravavel(caminho: Path) -> bool:
    sonda = caminho / ".escrita_sonda"
    try:
        sonda.touch()
    except OSError:
        return False
    else:
        sonda.unlink()
        return True


def _localizar_ferramenta(nome: str) -> Path:
    encontrado = shutil.which(nome)
    if not encontrado:
        raise ErroDeConfiguracao(f"'{nome}' não encontrado no PATH.")
    return Path(encontrado)


def _extrair_caminho_banco(database_url: str) -> Path:
    """Extrai o caminho de arquivo de uma `DATABASE_URL` sqlite (`sqlite[+driver]://...`).

    Convenção sqlite: `sqlite:///relativo.db` (3 barras, relativo) vs.
    `sqlite:////absoluto.db` (4 barras, absoluto).
    """
    if "://" not in database_url:
        raise ErroDeConfiguracao(f"DATABASE_URL inválida: {database_url!r}")
    sufixo = database_url.split("://", 1)[1]
    if sufixo.startswith("//"):
        caminho = Path(sufixo[1:])  # absoluto: mantém a barra restante
    else:
        caminho = Path(sufixo.lstrip("/"))  # relativo ao cwd de invocação
        if not caminho.is_absolute():
            caminho = _RAIZ_REPO / caminho
    if sys.platform == "win32" and not caminho.drive:
        # Sem esta checagem, `/home/fulano/x.db` viraria uma pasta na raiz do disco
        # atual, criada em silêncio pelo worker.
        raise ErroDeConfiguracao(
            f"DATABASE_URL aponta para um caminho sem letra de drive ({database_url!r}),"
            " que não existe no Windows. Use um caminho relativo à raiz do repositório"
            " (sqlite+aiosqlite:///data/slime_studio.db) ou com drive"
            " (sqlite+aiosqlite:///C:/Users/voce/slime_studio.db)."
        )
    return caminho
