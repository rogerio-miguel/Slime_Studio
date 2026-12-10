import { fbm, mistura, suavePasso } from './ruido.js';

// Linha d'água: na saída por scroll ela sobe de baixo pra cima (arte em traço neon acima da
// linha, preto da página abaixo); na troca de destaques a frente nasce em pontos aleatórios
// (ruído fractal), com a arte antiga em traço neon perto dela e espuma na linha.
const glsl = /* glsl */ `
// Traço da arte (diferença central em cruz, ~1,6 px): vira o desenho em linhas brancas que
// a arte ganha perto da linha d'água. Fica fora de ramo não uniforme (quem chama testa só
// uniforms), senão o mipmap automático quebraria na fronteira do ramo.
float bordasDaArte(sampler2D tex, vec2 uv, float aspecto, float zoom, vec2 desloc) {
  vec2 d = uPixel * 1.6;
  float esq = luminancia(texture2D(tex, cobrirComoNoCarrossel(uv - vec2(d.x, 0.0), aspecto, zoom, desloc)).rgb);
  float dir = luminancia(texture2D(tex, cobrirComoNoCarrossel(uv + vec2(d.x, 0.0), aspecto, zoom, desloc)).rgb);
  float cima = luminancia(texture2D(tex, cobrirComoNoCarrossel(uv + vec2(0.0, d.y), aspecto, zoom, desloc)).rgb);
  float baixo = luminancia(texture2D(tex, cobrirComoNoCarrossel(uv - vec2(0.0, d.y), aspecto, zoom, desloc)).rgb);
  return smoothstep(0.035, 0.2, length(vec2(dir - esq, cima - baixo)));
}

void main() {
  vec2 uv = vUv;

  // Saída por scroll: linha d'água que sobe (quase só a altura, com ondulação larga e
  // achatada na vertical); o preto da página fica abaixo dela. Tem que bater com
  // as máscaras em JS deste arquivo (texto em DOM); a irregularidade fina (fino) é só visual.
  float campo = 0.8 * uv.y + 0.2 * fbm(vec2(uv.x * uAspectoTela * 1.4 + 3.1 + uTempo * 0.03, uv.y * 0.9));
  float fino = ruido(uv * vec2(uAspectoTela, 1.0) * 55.0 + vec2(uTempo * 0.8, 0.0));
  float irregular = campo + (fino - 0.5) * 0.05;
  // A faixa de varredura vai um pouco além do campo (-0.04..1.02) pra a linha entrar e sair
  // da tela sem tempo parado.
  float limiarSaida = mix(-0.04, 1.02, uSaida);
  float ativaSaida = step(0.001, uSaida) * step(uSaida, 0.999);
  float acimaSaida = irregular - limiarSaida;   // > 0: arte, < 0: preto da página

  // Troca de destaque: limiar sobre ruído fractal puro, sem direção. A arte NOVA nasce nos
  // pontos de menor ruído (espalhados pela tela) e cresce até se encontrarem; a antiga resta
  // nos picos. A varredura cobre só a faixa onde o ruído existe (~0.06 a 0.94): fora dela a
  // troca ficaria parada. Tem que bater com as máscaras em JS deste arquivo.
  float ruidoDaTroca = fbm(uv * vec2(uAspectoTela, 1.0) * 2.2 + vec2(0.0, uTempo * 0.04));
  float limiarTroca = mix(0.06, 0.94, uProgresso);
  float ativaTroca = step(0.001, uProgresso) * step(uProgresso, 0.999);
  float acimaTroca = ruidoDaTroca + (fino - 0.5) * 0.03 - limiarTroca;   // > 0: arte antiga, < 0: arte nova
  float mascaraB = 1.0 - smoothstep(-0.035, 0.035, ruidoDaTroca - limiarTroca);

  // A frente também empurra os pixels perto dela, como refração na superfície da água.
  float tensao = sin(uProgresso * 3.14159265);
  float tensaoSaida = sin(uSaida * 3.14159265);
  float proximidadeTroca = (1.0 - smoothstep(0.0, 0.06, abs(ruidoDaTroca - limiarTroca))) * ativaTroca;
  float proximidadeSaida = (1.0 - smoothstep(0.0, 0.08, abs(campo - limiarSaida))) * ativaSaida;
  vec2 empurrao = (vec2(ruido(uv * 5.0 + uTempo * 0.2), ruido(uv * 5.0 - 9.0)) - 0.5)
    * (0.04 * tensao * proximidadeTroca + 0.03 * tensaoSaida * proximidadeSaida);

  float zoom = 1.07 - 0.07 * uEntrada + 0.06 * uSaida;
  vec2 desloc = uPonteiro * vec2(-0.012, 0.008);
  float aberracao = 0.004 * length(uPonteiro) + 0.012 * max(tensao, tensaoSaida);

  vec3 a = amostrar(uTexA, uv + empurrao, uv + empurrao, uAspectoA, uDesfoqueA, uCorA, zoom, desloc, aberracao);
  vec3 b = amostrar(uTexB, uv + empurrao, uv + empurrao, uAspectoB, uDesfoqueB, uCorB, zoom, desloc, aberracao);
  vec3 cor = mix(a, b, mascaraB);

  // Alcance do traço além da frente: o da troca é fixo; o da saída cresce com a rolagem.
  float larguraSaida = mix(0.12, 0.38, smoothstep(0.0, 0.7, uSaida));
  // A faixa é só um anel em volta da frente (arte antiga à frente, uma borda curta atrás):
  // sem o corte do lado novo, toda a arte nova ficava traçada até o fim do progresso.
  float faixaTroca = ativaTroca * (1.0 - smoothstep(0.0, 0.1, max(acimaTroca, 0.0))) * smoothstep(-0.06, 0.0, acimaTroca);
  float faixaSaida = ativaSaida * (1.0 - smoothstep(0.0, larguraSaida, max(acimaSaida, 0.0)));
  float faixa = max(faixaTroca, faixaSaida);

  if ((uSaida > 0.001 && uSaida < 0.999) || (uProgresso > 0.001 && uProgresso < 0.999)) {
    float traco = 0.0;
    if (uDesfoqueA < 0.5) traco = bordasDaArte(uTexA, uv + empurrao, uAspectoA, zoom, desloc);
    if (uProgresso > 0.001) {
      float tracoB = 0.0;
      if (uDesfoqueB < 0.5) tracoB = bordasDaArte(uTexB, uv + empurrao, uAspectoB, zoom, desloc);
      traco = mix(traco, tracoB, mascaraB);
    }
    // Perto da linha a arte escurece (e perde um pouco de cor); só os contornos ficam
    // acesos, na cor do tema com um toque de branco pra não ficar chapado.
    cor = mix(cor, vec3(luminancia(cor)), 0.25 * faixa) * (1.0 - 0.5 * faixa);
    cor = mix(cor, mix(uNeon, vec3(1.0), 0.2), clamp(traco * faixa * 1.4, 0.0, 1.0));
  }

  // Grão fino, sem vinheta (pedido do usuário); o escurecimento atrás do texto é CSS (HeroImersivo).
  cor +=(grao(uv * 900.0 + fract(uTempo)) - 0.5) * 0.035;
  // Depois do grão: na base o preto é exato (igual ao da página), sem ruído sobrando.
  cor *= 1.0 - fadeDaBase(uv.y, uFadeBase);

  // Espuma na linha (ruído suave, sem blocos).
  float bolhas = smoothstep(0.3, 0.6, ruido(uv * vec2(uAspectoTela, 1.0) * 28.0 + vec2(0.0, uTempo * 0.5)));
  float espuma = ativaTroca * (1.0 - smoothstep(0.0, 0.03, abs(acimaTroca - 0.008))) * bolhas;
  vec3 branco = mix(uNeon, vec3(1.0), 0.35) * espuma;

  // Abaixo da linha de saída é o preto exato da página, igual ao fundo da folha.
  float coberto = 1.0 - smoothstep(-0.012, 0.012, acimaSaida);
  cor = mix(cor, vec3(0.0), coberto) + branco;

  gl_FragColor = vec4(cor * uEntrada, 1.0);
}
`;

// Troca: 1 onde a arte NOVA já cobriu e 0 onde ainda é a antiga; ela nasce nos pontos de menor
// ruído, espalhados pela tela. `u`/`v`: posição em 0..1, com v crescendo pra CIMA.
function mascaraDaTroca(u, v, { progresso, tempo, aspecto }) {
  const n = fbm(u * aspecto * 2.2, v * 2.2 + tempo * 0.04);
  const limiar = mistura(0.06, 0.94, progresso);
  return 1 - suavePasso(limiar - 0.035, limiar + 0.035, n);
}

// Saída por scroll (`campo` do shader): linha d'água que sobe, quase só a altura com ondulação
// larga. Varre de -0.04 a 1.02 conforme `saida`. 1 onde a arte ainda está visível, 0 onde foi coberta.
function mascaraDaSaida(u, v, { saida, tempo, aspecto }) {
  const campo = 0.8 * v + 0.2 * fbm(u * aspecto * 1.4 + 3.1 + tempo * 0.03, v * 0.9);
  const limiar = mistura(-0.04, 1.02, saida);
  return suavePasso(limiar - 0.03, limiar + 0.03, campo);
}

export const linhaDagua = {
  glsl,
  saidaPorScroll: true,
  duracaoDaTrocaS: 2.4,
  progressoLinear: false,
  escurecimentoSomeNaSaida: false,
  mascaraDaTroca,
  mascaraDaSaida,
  mascaraDoTextoNaSaida: mascaraDaSaida,
};
