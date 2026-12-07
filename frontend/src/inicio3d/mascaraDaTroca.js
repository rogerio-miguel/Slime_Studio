// Porte em JS da máscara da troca por "gosma" de `FRAGMENTO_FUNDO` (shaders.js): dado um
// ponto da tela, diz se a arte NOVA já o cobriu (1) ou se ainda é a antiga (0). O texto
// em DOM usa isso pra sumir/aparecer exatamente quando a borda da gosma passa por cima
// dele, em vez de ficar parado por cima da animação.
//
// Tem que ficar idêntico ao GLSL (hash de Hoskins, sem `sin`, justamente porque `sin` de
// 32 bits na GPU e de 64 bits aqui divergiriam): mexeu num lado, mexa no outro.

const fract = (x) => x - Math.floor(x);

function hash(x, y) {
  let a = fract(x * 0.1031);
  let b = fract(y * 0.1031);
  let c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fract((a + b) * c);
}

const mistura = (a, b, t) => a + (b - a) * t;

function ruido(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  return mistura(
    mistura(hash(ix, iy), hash(ix + 1, iy), ux),
    mistura(hash(ix, iy + 1), hash(ix + 1, iy + 1), ux),
    uy,
  );
}

function fbm(x, y) {
  let soma = 0;
  let amplitude = 0.5;
  let px = x;
  let py = y;
  for (let i = 0; i < 4; i += 1) {
    soma += amplitude * ruido(px, py);
    px = px * 2.03 + 11.7;
    py = py * 2.03 + 11.7;
    amplitude *= 0.5;
  }
  return soma;
}

function suavePasso(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Saída por scroll (campo `campo` do shader): a gosma sobe de baixo pra cima. Devolve
// 1 onde a arte ainda está visível e 0 onde já foi engolida.
export function mascaraDaSaida(u, v, { saida, tempo, aspecto }) {
  const campo = 0.55 * fbm(u * aspecto * 1.6 + 3.1, v * 1.6 + tempo * 0.03) + 0.45 * v;
  const limiar = mistura(-0.02, 0.95, saida);
  return suavePasso(limiar - 0.03, limiar + 0.03, campo);
}

// `u`/`v`: posição na tela em 0..1, com v crescendo pra CIMA (o `vUv` do shader).
// `progresso`: o `uProgresso` já suavizado; `tempo`: o `uTempo`; `aspecto`: largura/altura.
export function mascaraDaTroca(u, v, { progresso, tempo, aspecto }) {
  const n = fbm(u * aspecto * 2.2, v * 2.2 + tempo * 0.04);
  const limiar = mistura(0.06, 0.94, progresso);
  return 1 - suavePasso(limiar - 0.035, limiar + 0.035, n);
}
