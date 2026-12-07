const ROTULO_DO_STATUS = {
  em_lancamento: 'Em lançamento',
  finalizado: 'Finalizado',
  nao_lancado: 'Ainda não estreou',
  cancelado: 'Cancelado',
  hiato: 'Em hiato',
};

// Quantos episódios já saíram: a AniList informa o PRÓXIMO a ir ao ar, então os
// lançados são esse número menos 1. Só vale com o título em lançamento (num finalizado,
// o "próximo" já não existe) e com um próximo episódio >= 2 (o 1 ainda não estreou).
function episodiosLancados(item) {
  const proximo = item.proximo_ep_numero;
  if (item.status_lancamento !== 'em_lancamento' || proximo == null || proximo < 2) return null;
  return proximo - 1;
}

// "9 de 12" (lançados do total), "9 lançados" (sem total, séries longas) ou só o total.
function textoDeEpisodios(item) {
  const lancados = episodiosLancados(item);
  const total = item.total_episodios;
  if (lancados != null && total != null) return `${Math.min(lancados, total)} de ${total}`;
  if (lancados != null) return `${lancados} lançados`;
  return total != null ? String(total) : null;
}

// Linhas "rótulo/valor" do painel "Mais detalhes" de um destaque do feed `em-alta`
// (ConteudoDaSinopse, components/SinopseNaIlha.jsx). Só o que o hero NÃO mostra: ano,
// gêneros e próximo episódio já estão na linha de fatos dele (TextoDoDestaque.jsx) e
// não se repetem aqui. O que faltar no item simplesmente não vira linha; sem nenhuma, o
// painel cai pro formato "Sinopse" puro.
export function detalhesDoDestaque(item) {
  const episodios = textoDeEpisodios(item);
  return [
    episodios && { rotulo: 'Episódios', valor: episodios },
    ROTULO_DO_STATUS[item.status_lancamento] && {
      rotulo: 'Status',
      valor: ROTULO_DO_STATUS[item.status_lancamento],
    },
  ].filter(Boolean);
}
