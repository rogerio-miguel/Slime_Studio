"""Lock de instância única do worker (ESPECIFICACAO.md §3B).

O kernel libera o lock automaticamente quando o processo morre — o PID escrito
no arquivo serve só para diagnóstico manual, nunca é lido pela lógica.

`tentar_travar`/`destravar` são o único ponto que conhece o mecanismo do SO
(`flock` no POSIX, `msvcrt.locking` no Windows); a API reusa os dois para
sondar se o worker está vivo.
"""

import os
import sys
from pathlib import Path
from typing import IO

from core.erros import WorkerJaEmExecucao

if sys.platform == "win32":
    import msvcrt

    # No Windows o lock é por faixa de bytes e obrigatório (bloqueia a leitura da
    # faixa por outros processos). Travar um byte além do fim do arquivo mantém
    # o PID legível por quem for diagnosticar.
    _POSICAO_DO_LOCK = 1 << 20

    def tentar_travar(arquivo: IO[str]) -> bool:
        arquivo.seek(_POSICAO_DO_LOCK)
        try:
            msvcrt.locking(arquivo.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            return False
        finally:
            arquivo.seek(0)
        return True

    def destravar(arquivo: IO[str]) -> None:
        arquivo.seek(_POSICAO_DO_LOCK)
        try:
            msvcrt.locking(arquivo.fileno(), msvcrt.LK_UNLCK, 1)
        finally:
            arquivo.seek(0)

else:
    import fcntl

    def tentar_travar(arquivo: IO[str]) -> bool:
        try:
            fcntl.flock(arquivo, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            return False
        return True

    def destravar(arquivo: IO[str]) -> None:
        fcntl.flock(arquivo, fcntl.LOCK_UN)


class BloqueioDeInstancia:
    def __init__(self, caminho: Path) -> None:
        self._caminho = caminho
        self._arquivo: IO[str] | None = None

    def __enter__(self) -> "BloqueioDeInstancia":
        self._caminho.parent.mkdir(parents=True, exist_ok=True)
        # "a", não "w": no Windows um segundo worker não pode truncar o PID de
        # quem já segura o lock antes de descobrir que perdeu a disputa.
        arquivo = open(self._caminho, "a")  # noqa: SIM115 — fechado em __exit__
        if not tentar_travar(arquivo):
            arquivo.close()
            raise WorkerJaEmExecucao(f"já existe um worker rodando (lock: {self._caminho})")

        arquivo.seek(0)
        arquivo.truncate()
        arquivo.write(str(os.getpid()))
        arquivo.flush()
        self._arquivo = arquivo
        return self

    def __exit__(self, *exc: object) -> None:
        if self._arquivo is not None:
            destravar(self._arquivo)
            self._arquivo.close()
            self._arquivo = None
