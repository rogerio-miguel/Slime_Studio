"""A sessão do TMDB só conecta por IPv4 (ver `_AdaptadorSoIPv4`)."""

from integrations import tmdb


def test_sessao_do_tmdb_so_usa_ipv4_nos_dois_hosts():
    for url in (f"{tmdb._URL_BASE}/search/tv", f"{tmdb._URL_IMAGEM}/w780/x.jpg"):
        adaptador = tmdb._SESSAO.get_adapter(url)

        assert isinstance(adaptador, tmdb._AdaptadorSoIPv4)
        assert adaptador.poolmanager.connection_pool_kw["source_address"] == ("0.0.0.0", 0)  # noqa: S104


def test_pool_comporta_os_downloads_paralelos_do_feed():
    adaptador = tmdb._SESSAO.get_adapter(f"{tmdb._URL_IMAGEM}/w780/x.jpg")

    assert adaptador._pool_maxsize >= 32
