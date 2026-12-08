// Adapta o anime catalogado (`AnimeDetalheSaida`) ao formato de destaque do feed `em-alta`,
// que o texto do hero (TextoDoDestaque.jsx), o "Mais detalhes" e a cena esperam. Os
// títulos chegam já tratados pela página (marcador de temporada cortado quando há
// seletor); `urlDoBanner` leva a prévia do "Trocar banner" na frente do banner salvo.
export function destaqueDoAnime(anime, { titulo, tituloSecundario, urlDoBanner }) {
  return {
    anime_id: anime.id,
    titulo_romaji: titulo,
    titulo_ingles: tituloSecundario,
    sinopse: anime.sinopse,
    ano_estreia: anime.ano,
    generos: anime.generos,
    status_lancamento: anime.status_lancamento,
    proximo_ep_numero: anime.proximo_ep_numero,
    proximo_ep_em: anime.proximo_ep_em,
    total_episodios: anime.total_episodios_anilist ?? null,
    banner_url: urlDoBanner ?? anime.banner_path,
    capa_url: anime.capa_path,
    capa_cor: anime.capa_cor,
  };
}
