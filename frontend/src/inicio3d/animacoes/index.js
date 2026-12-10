import { gosma } from './gosma.js';
import { linhaDagua } from './linhaDagua.js';
import { manga } from './manga.js';
import { pixelado } from './pixelado.js';

// Animações do hero da Início (e da troca de arte do hero da página do anime). Cada uma é um
// pacote completo: o shader, as máscaras em JS que o texto em DOM segue e os ajustes da cena.
// Pra trocar de animação, mude só `ANIMACAO_DO_HERO` abaixo:
//   'nenhuma'    – o hero rola junto com a página (sem saída por scroll); troca em crossfade.
//   'manga'      – scroll: a arte vira página de mangá e a tinta inunda até o preto; troca em crossfade.
//   'gosma'      – a gosma original (ruído fractal com borda neon), na troca e no scroll.
//   'linhaDagua' – linha d'água que sobe no scroll; frente em pontos aleatórios com traço neon na troca.
//   'pixelado'   – troca pixelada como a da ilha; no scroll a arte pixela e some célula a célula.
const ANIMACOES = {
  nenhuma: { ...manga, saidaPorScroll: false },
  manga,
  gosma,
  linhaDagua,
  pixelado,
};

export const ANIMACAO_DO_HERO = 'nenhuma';

export const ANIMACAO = ANIMACOES[ANIMACAO_DO_HERO];
export const { mascaraDaTroca, mascaraDaSaida, mascaraDoTextoNaSaida } = ANIMACAO;
