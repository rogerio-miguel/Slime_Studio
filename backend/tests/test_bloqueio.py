import os

import pytest

from core.erros import WorkerJaEmExecucao
from worker.bloqueio import BloqueioDeInstancia, destravar, tentar_travar


def test_segundo_worker_na_mesma_instalacao_e_recusado(tmp_path):
    caminho = tmp_path / "worker.lock"

    with BloqueioDeInstancia(caminho), pytest.raises(WorkerJaEmExecucao):
        with BloqueioDeInstancia(caminho):
            pass


def test_lock_e_liberado_ao_sair_do_contexto(tmp_path):
    caminho = tmp_path / "worker.lock"

    with BloqueioDeInstancia(caminho):
        pass

    with BloqueioDeInstancia(caminho):
        pass


def test_pid_fica_legivel_enquanto_o_lock_esta_preso(tmp_path):
    caminho = tmp_path / "worker.lock"

    with BloqueioDeInstancia(caminho):
        assert caminho.read_text() == str(os.getpid())


def test_sonda_somente_leitura_enxerga_o_lock_sem_apagar_o_pid(tmp_path):
    """A rota `/api/admin/worker` sonda o mesmo lock abrindo o arquivo em `"r"`."""
    caminho = tmp_path / "worker.lock"

    with BloqueioDeInstancia(caminho):
        with open(caminho) as sonda:
            assert tentar_travar(sonda) is False
        assert caminho.read_text() == str(os.getpid())

    with open(caminho) as sonda:
        assert tentar_travar(sonda) is True
        destravar(sonda)
