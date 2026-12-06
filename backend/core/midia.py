"""Convenções de caminho de mídia de anime/episódio (ESPECIFICACAO.md §3D/§4) e
poda dos diretórios de anime que ficaram vazios.

`diretorio_do_episodio`/`diretorio_do_anime` são funções puras (só montam
`Path`, sem I/O) — moram aqui, fora de `worker/`, porque
`api/servicos/catalogo.py` precisa do mesmo caminho para apagar o diretório ao
remover um episódio, e API/worker só podem se comunicar via a tabela `Job`
(CLAUDE.md §2) — `api/` nunca importa de `worker/`.

`podar_diretorios_do_anime` é a exceção que toca o filesystem: chamada no mesmo
ponto de convergência, remove os diretórios de nível de anime só quando já estão
vazios (nunca recursivo).
"""

import hashlib
from pathlib import Path

from core.enums import TipoEpisodio, VersaoEpisodio

# Teto do nome da pasta do anime em disco. Título de light novel vira slug de 200+
# caracteres, e o caminho completo (`media/hls/<pasta>/<ep>.tmp/1080p/seg_00000.m4s`)
# estoura o MAX_PATH de 260 do Windows (sem LongPathsEnabled) e o limite de 255 por
# componente do ext4/NTFS. 150 deixa folga p/ a raiz do projeto + o resto do caminho.
_MAX_NOME_PASTA = 150
_TAMANHO_DO_HASH = 10


def nome_da_pasta_do_anime(slug: str) -> str:
    """Nome da pasta do anime em `media/`: o próprio slug quando cabe; senão o começo
    do slug + hash dele (determinístico e distinto entre títulos com o mesmo início).
    `Anime.slug` no banco não muda — só o nome em disco, e só quando passa do teto."""
    if len(slug) <= _MAX_NOME_PASTA:
        return slug
    hash_do_slug = hashlib.sha256(slug.encode("utf-8")).hexdigest()[:_TAMANHO_DO_HASH]
    inicio = slug[: _MAX_NOME_PASTA - _TAMANHO_DO_HASH - 1].rstrip("-")
    return f"{inicio}-{hash_do_slug}"


def diretorio_do_episodio(
    media_root: Path,
    anime_slug: str,
    numero: int,
    tipo: TipoEpisodio,
    versao: VersaoEpisodio,
) -> Path:
    nome_pasta = f"{numero:03d}-{tipo.value}-{versao.value}"
    return media_root / "hls" / nome_da_pasta_do_anime(anime_slug) / nome_pasta


def diretorio_do_anime(media_root: Path, slug: str) -> tuple[Path, Path]:
    """Os dois diretórios de nível de anime, nesta ordem: `hls/<slug>` (raiz das
    subpastas de episódio empacotadas) e `raw/<slug>` (arquivos `.mkv` brutos)."""
    pasta = nome_da_pasta_do_anime(slug)
    return media_root / "hls" / pasta, media_root / "raw" / pasta


def podar_diretorios_do_anime(media_root: Path, slug: str) -> None:
    """Remove `hls/<slug>` e `raw/<slug>` se — e somente se — estiverem vazios.

    `Path.rmdir()` levanta `OSError` tanto quando o diretório ainda tem conteúdo
    quanto quando não existe: os dois são casos esperados aqui (a poda roda a
    cada episódio removido e só "vinga" quando a última subpasta sai), não erro.
    Melhor esforço, igual a `remover_arquivos_do_episodio`: um diretório que
    resista (permissão, I/O) fica para limpeza manual em vez de abortar a
    remoção — por isso o `except` engloba `OSError`, mas nada além dele."""
    for diretorio in diretorio_do_anime(media_root, slug):
        try:
            diretorio.rmdir()
        except OSError:
            pass
