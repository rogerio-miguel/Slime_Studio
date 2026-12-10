import { ANIMACAO } from './animacoes/index.js';

// Saída do hero por scroll, no estilo do Silver Palace: a gosma sobe de baixo pra cima e,
// ATRÁS dela, a próxima "página" já está no lugar, parada. Nada de conteúdo subindo junto.
//
// Como fica de pé: o hero é `sticky` por `FOLGA_DA_SAIDA_SVH` de rolagem (a folga), e a
// "folha" (a área de seções da página) é puxada pra cima por margem negativa até ficar
// com o topo em `TOPO_DA_FOLHA_REM` já no começo da página. Durante a folga ela é
// empurrada de volta pra baixo na mesma proporção da rolagem (`.folha-fixa` em
// index.css), então fica parada na tela; acabada a folga, o empurrão para e ela passa a
// rolar normalmente, sem salto. As peças dela só aparecem onde a gosma já passou
// (useFolhaDoHero.js).
// A saída por scroll inteira (hero fixo + folha parada atrás) depende da animação escolhida em
// animacoes/index.js: com 'nenhuma' o hero rola junto com a página, sem animação.
export const SAIDA_POR_SCROLL = ANIMACAO.saidaPorScroll;
export const FOLGA_DA_SAIDA_SVH = 100;
export const TOPO_DA_FOLHA_REM = 5;

// Altura do hero + a folga: o que a página reserva (também no `Suspense`, pra a
// página não pular quando o hero termina de carregar).
export const ALTURA_DO_HERO_COM_FOLGA = `calc(100svh + ${FOLGA_DA_SAIDA_SVH}svh)`;

// Estilo da folha. Sem compensar o fim da página: o `translateY` do empurrão já estende a
// área rolável do documento pelo mesmo tanto (um padding extra deixaria uma faixa preta
// inteira depois do último bloco).
export const ESTILO_DA_FOLHA = {
  marginTop: `calc(-1 * ${ALTURA_DO_HERO_COM_FOLGA} + ${TOPO_DA_FOLHA_REM}rem)`,
  '--folga-do-hero': `${FOLGA_DA_SAIDA_SVH}svh`,
};

// Quantos px de rolagem a folga vale agora.
export const folgaEmPx = () => (window.innerHeight * FOLGA_DA_SAIDA_SVH) / 100;

// Rolagem que deixa `elemento` (dentro da folha) a `margem` px do topo. Descontar o
// empurrão atual é necessário: o `top` medido já o inclui e ele muda com a rolagem.
// Antes do fim da folga a folha é parada, então nenhuma seção "chega" antes dele.
export function rolagemParaSecao(elemento, margem = 100) {
  const folga = folgaEmPx();
  const empurraoAtual = Math.min(window.scrollY, folga);
  const posicaoNaPagina = elemento.getBoundingClientRect().top + window.scrollY - empurraoAtual;
  return Math.max(posicaoNaPagina + folga - margem, folga);
}
