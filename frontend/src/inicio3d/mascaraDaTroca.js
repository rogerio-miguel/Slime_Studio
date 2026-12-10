// Porte em JS das máscaras de `FRAGMENTO_FUNDO` (shaders.js) que o texto em DOM segue: a troca
// de destaque (crossfade) e a saída por scroll (tinta de mangá inundando de baixo pra cima).
// Mexeu na conta de um lado, mexa no outro.

function suavePasso(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Troca de destaque: crossfade, sem dependência da posição (o carrossel antes do hero WebGL
// fazia o mesmo com opacity). `progresso` é o `uProgresso` já suavizado; devolve 1 quando
// a arte NOVA já tomou o lugar e 0 enquanto é a antiga. `u`/`v` ficam na assinatura pra
// HeroImersivo chamar igual à da saída.
export function mascaraDaTroca(_u, _v, { progresso }) {
  return progresso;
}

// Quanto a tinta já inundou o ponto (0..1): sobe de baixo pra cima (v cresce pra CIMA, como o
// `vUv` do shader), com uma ondulação larga. Mesma conta do `inundacao` do shader.
function inundacao(u, v, saida, aspecto) {
  const altura = v + 0.05 * Math.sin(u * aspecto * 6 + 1.3);
  return Math.min(1, Math.max(0, (saida - 0.3 - 0.3 * altura) / 0.35));
}

// Folha da página: 1 onde a arte ainda está à mostra, 0 onde já é tinta preta (a folha só
// aparece quando o ponto está preto de verdade).
export function mascaraDaSaida(u, v, { saida, aspecto }) {
  return 1 - suavePasso(0.6, 0.95, inundacao(u, v, saida, aspecto));
}

// Texto do hero: branco sobre a arte, então some enquanto o papel clareia (começa pelo
// topo), antes de a tinta chegar.
export function mascaraDoTextoNaSaida(_u, v, { saida }) {
  const inicio = 0.02 + 0.1 * v;
  return 1 - suavePasso(inicio, inicio + 0.15, saida);
}
