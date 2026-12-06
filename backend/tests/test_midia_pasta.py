"""Nome da pasta do anime em `media/`: curto fica como está, longo é encurtado com hash."""

from pathlib import Path

from captura.download import caminho_raw
from core.enums import TipoEpisodio, VersaoEpisodio
from core.midia import diretorio_do_anime, diretorio_do_episodio, nome_da_pasta_do_anime

_LONGO = (
    "tsuihou-sareta-cheat-fuyo-majutsushi-wa-kimama-na-second-life-wo-ouka-suru-ore-wa-"
    "buki-dake-ja-naku-arayuru-mono-ni-kyouka-point-wo-fuyo-dekiru-shi-ore-no-ishi-de-"
    "itsudemo-kouka-wo-kaijo-dekiru-kedo-nokotta-hitotachi-daijoubu"
)


def test_slug_que_cabe_vira_a_propria_pasta():
    slug = "kashita-maryoku-wa-revo-barai"

    assert nome_da_pasta_do_anime(slug) == slug


def test_slug_no_limite_nao_muda():
    slug = "a" * 150

    assert nome_da_pasta_do_anime(slug) == slug


def test_slug_longo_e_encurtado_de_forma_deterministica():
    pasta = nome_da_pasta_do_anime(_LONGO)

    assert len(_LONGO) > 150
    assert len(pasta) <= 150
    assert pasta == nome_da_pasta_do_anime(_LONGO)
    assert pasta.startswith("tsuihou-sareta-cheat")


def test_slugs_longos_com_o_mesmo_inicio_nao_colidem():
    assert nome_da_pasta_do_anime(_LONGO + "-1") != nome_da_pasta_do_anime(_LONGO + "-2")


def test_todos_os_caminhos_de_midia_usam_a_mesma_pasta_curta(tmp_path: Path):
    pasta = nome_da_pasta_do_anime(_LONGO)
    args = (1, TipoEpisodio.REGULAR, VersaoEpisodio.LEGENDADO)

    assert diretorio_do_episodio(tmp_path, _LONGO, *args).parent.name == pasta
    assert caminho_raw(tmp_path, _LONGO, *args).parent.name == pasta
    assert [p.name for p in diretorio_do_anime(tmp_path, _LONGO)] == [pasta, pasta]
