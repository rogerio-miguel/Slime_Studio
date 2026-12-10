import { fbm, mistura, suavePasso } from './ruido.js';

// A gosma original: limiar sobre ruído fractal, com borda luminosa na cor neon, nascendo em
// pontos aleatórios. Serve à troca de destaques e à saída por scroll (sobe de baixo pra cima
// engolindo a arte até o preto da página, empurrando os pixels perto da borda).
const glsl = /* glsl */ `
void main() {
  vec2 uv = vUv;
  float ruidoDaTroca = fbm(uv * vec2(uAspectoTela, 1.0) * 2.2 + vec2(0.0, uTempo * 0.04));

  // A frente varre só a faixa onde o ruído de fato existe (~0.06 a 0.94): fora dela a
  // troca ficaria parada, sem nada acontecendo na tela, no começo e no fim.
  float limiar = mix(0.06, 0.94, uProgresso);
  float mascaraB = 1.0 - smoothstep(limiar - 0.035, limiar + 0.035, ruidoDaTroca);
  float borda = 1.0 - smoothstep(0.0, 0.05, abs(ruidoDaTroca - limiar));
  borda *= step(0.001, uProgresso) * step(uProgresso, 0.999);

  // Campo da saída por scroll (a gosma subindo e engolindo a arte): calculado aqui em cima
  // porque a borda dele deforma a imagem igual à da troca de destaque.
  float campo = 0.55 * fbm(uv * vec2(uAspectoTela, 1.0) * 1.6 + vec2(3.1, uTempo * 0.03)) + 0.45 * uv.y;
  float limiarSaida = mix(-0.02, 0.95, uSaida);
  float bordaSaida = (1.0 - smoothstep(0.0, 0.05, abs(campo - limiarSaida))) * step(0.001, uSaida) * step(uSaida, 0.999);

  // A gosma também empurra os pixels perto da borda, como líquido se esticando — tanto a
  // da troca de destaque quanto a da saída por scroll.
  float tensao = sin(uProgresso * 3.14159265);
  float tensaoSaida = sin(uSaida * 3.14159265);
  vec2 empurrao = (vec2(ruido(uv * 5.0 + uTempo * 0.2), ruido(uv * 5.0 - 9.0)) - 0.5)
    * 0.05 * (tensao * borda + tensaoSaida * bordaSaida);

  float zoom = 1.07 - 0.07 * uEntrada + 0.06 * uSaida;
  vec2 desloc = uPonteiro * vec2(-0.012, 0.008);
  float aberracao = 0.004 * length(uPonteiro) + 0.012 * max(tensao, tensaoSaida);

  vec3 a = amostrar(uTexA, uv + empurrao, uv + empurrao, uAspectoA, uDesfoqueA, uCorA, zoom, desloc, aberracao);
  vec3 b = amostrar(uTexB, uv + empurrao, uv + empurrao, uAspectoB, uDesfoqueB, uCorB, zoom, desloc, aberracao);
  vec3 cor = mix(a, b, mascaraB);

  cor += uNeon * borda * 0.9;

  // Grão fino, sem vinheta (pedido do usuário); o escurecimento atrás do texto é CSS (HeroImersivo).
  cor +=(grao(uv * 900.0 + fract(uTempo)) - 0.5) * 0.035;
  // Depois do grão: na base o preto é exato (igual ao da página), sem ruído sobrando.
  cor *= 1.0 - fadeDaBase(uv.y, uFadeBase);

  // Saída por scroll: a mesma gosma sobe de baixo pra cima e engole a arte até o preto
  // da página, com a borda acesa em neon. O texto em DOM replica este campo em JS
  // (as máscaras em JS deste arquivo): manter os dois iguais.
  float coberto = 1.0 - smoothstep(limiarSaida - 0.03, limiarSaida + 0.03, campo);
  cor = mix(cor, vec3(0.0), coberto) + uNeon * bordaSaida * 0.9;

  gl_FragColor = vec4(cor * uEntrada, 1.0);
}
`;

// `u`/`v`: posição na tela em 0..1, com v crescendo pra CIMA (o `vUv` do shader).
// Devolve 1 onde a arte NOVA já cobriu e 0 onde ainda é a antiga.
function mascaraDaTroca(u, v, { progresso, tempo, aspecto }) {
  const n = fbm(u * aspecto * 2.2, v * 2.2 + tempo * 0.04);
  const limiar = mistura(0.06, 0.94, progresso);
  return 1 - suavePasso(limiar - 0.035, limiar + 0.035, n);
}

// Saída por scroll (`campo` do shader): 1 onde a arte ainda está visível e 0 onde já foi engolida.
function mascaraDaSaida(u, v, { saida, tempo, aspecto }) {
  const campo = 0.55 * fbm(u * aspecto * 1.6 + 3.1, v * 1.6 + tempo * 0.03) + 0.45 * v;
  const limiar = mistura(-0.02, 0.95, saida);
  return suavePasso(limiar - 0.03, limiar + 0.03, campo);
}

export const gosma = {
  glsl,
  saidaPorScroll: true,
  duracaoDaTrocaS: 2.4,
  progressoLinear: false,
  escurecimentoSomeNaSaida: false,
  mascaraDaTroca,
  mascaraDaSaida,
  // O texto do hero segue o mesmo campo da gosma.
  mascaraDoTextoNaSaida: mascaraDaSaida,
};
