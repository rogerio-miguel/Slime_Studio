import { fbm, hash, suavePasso } from './ruido.js';

// Pixelado: a troca de destaques é o "upscale pixelado" do texto da ilha na imagem (a antiga vira
// pixel grosso e some, a nova chega em pixel grosso e ganha nitidez), começando em pontos
// aleatórios (ladrilhos de 32 px com atraso sorteado por ruído fractal). Na saída por scroll a
// própria arte pixela e, depois, cada célula vira preto em ordem aleatória.

// Lado da célula do preto da saída por scroll, em fração da altura da tela (células quadradas,
// grade ancorada no canto inferior esquerdo).
export const CELULA_DA_SAIDA = 0.052;

const glsl = /* glsl */ `
// Pixelado de verdade: lê a imagem em blocos de k x k pixels da tela (k potência de 2 na
// troca, então os blocos de tamanhos diferentes se encaixam na mesma grade). Só recebe
// valores por bloco/uniforms, e o gradiente do mipmap vem do uv da tela (amostrar).
vec2 pixelar(vec2 uv, float k) {
  if (k <= 1.0) return uv;
  vec2 passo = k * uPixel;
  return (floor(uv / passo) + 0.5) * passo;
}

// Maior bloco (em pixels da tela) do pixelado da troca; também o tamanho do ladrilho em que
// o atraso aleatório é sorteado, pra todo o ladrilho estar no mesmo ponto da animação.
const float BLOCO_MAXIMO = 32.0;

void main() {
  vec2 uv = vUv;
  float s = uSaida;

  // Troca de destaque: o "upscale pixelado" do texto da ilha (components/ilha/pixelarTroca.js)
  // na imagem. A arte antiga vira pixel grosso e some; a nova chega em pixel grosso e ganha
  // nitidez, com os mesmos tempos e curvas da ilha (0.9 e 0.35/0.5 de 1.35 do total). Cada
  // ladrilho tem o seu atraso, sorteado por ruído fractal: a troca nasce em pontos
  // aleatórios e se espalha, em vez de começar em tudo ao mesmo tempo. Tem que bater com
  // as máscaras em JS deste arquivo.
  vec2 ladrilho = BLOCO_MAXIMO * uPixel;
  vec2 uvLadrilho = (floor(uv / ladrilho) + 0.5) * ladrilho;
  float atraso = clamp((fbm(uvLadrilho * vec2(uAspectoTela, 1.0) * 2.2 + vec2(0.0, uTempo * 0.04)) - 0.06) / 0.88, 0.0, 1.0);
  float tau = clamp((uProgresso - 0.55 * atraso) / 0.45, 0.0, 1.0);
  float pSai = clamp(tau * 1.35 / 0.9, 0.0, 1.0);
  float pEntra = clamp(tau * 1.35 - 0.35, 0.0, 1.0);
  float opEntra = clamp((tau * 1.35 - 0.35) / 0.5, 0.0, 1.0);
  // Tamanho do bloco arredondado pra potência de 2 mais próxima (1, 2, 4, ... 32 px).
  float blocoA = exp2(floor(log2(mix(1.0, BLOCO_MAXIMO, pSai * pSai)) + 0.5));
  float blocoB = exp2(floor(log2(mix(BLOCO_MAXIMO, 1.0, 1.0 - (1.0 - pEntra) * (1.0 - pEntra)))  + 0.5));

  // Saída por scroll: a própria arte vai pixelando até a célula final (s 0..0.45) e aí cada
  // célula vira preto, em ordem aleatória, até a página inteira (s 0.45..1). O texto em DOM
  // faz a mesma conta nas máscaras em JS deste arquivo.
  float pPixelar = clamp(s / 0.45, 0.0, 1.0);
  float blocoSaida = mix(1.0, ${CELULA_DA_SAIDA.toFixed(3)} / uPixel.y, pPixelar * pPixelar);

  float zoom = 1.07 - 0.07 * uEntrada + 0.06 * s;
  vec2 desloc = uPonteiro * vec2(-0.012, 0.008);
  float aberracao = 0.004 * length(uPonteiro);

  vec3 a = amostrar(uTexA, pixelar(uv, max(blocoA, blocoSaida)), uv, uAspectoA, uDesfoqueA, uCorA, zoom, desloc, aberracao);
  vec3 b = amostrar(uTexB, pixelar(uv, max(blocoB, blocoSaida)), uv, uAspectoB, uDesfoqueB, uCorB, zoom, desloc, aberracao);
  // Como as duas camadas de texto da ilha: a nova por cima, a antiga sobre o preto.
  vec3 cor = b * opEntra + (1.0 - opEntra) * a * (1.0 - pSai);

  // Grão fino, sem vinheta (pedido do usuário); o escurecimento atrás do texto é CSS (HeroImersivo).
  cor +=(grao(uv * 900.0 + fract(uTempo)) - 0.5) * 0.035;
  // Depois do grão: na base o preto é exato (igual ao da página), sem ruído sobrando.
  cor *= 1.0 - fadeDaBase(uv.y, uFadeBase);

  if (s > 0.001) {
    // Célula a célula, o preto exato da página, igual ao fundo da folha.
    vec2 g = floor(uv / vec2(${CELULA_DA_SAIDA.toFixed(3)} / uAspectoTela, ${CELULA_DA_SAIDA.toFixed(3)}));
    float inicio = 0.45 + 0.5 * hash(g + 17.0);
    cor = mix(cor, vec3(0.0), smoothstep(inicio, inicio + 0.05, s));
  }

  gl_FragColor = vec4(cor * uEntrada, 1.0);
}
`;

const celulaDoPonto = (u, v, aspecto) => [
  Math.floor(u / (CELULA_DA_SAIDA / aspecto)),
  Math.floor(v / CELULA_DA_SAIDA),
];

// `progresso` é linear no tempo. 1 onde a arte NOVA já tomou o lugar, 0 onde ainda é a antiga.
// Cada ponto tem o seu atraso (o mesmo ruído do shader, que o sorteia por ladrilho de 32 px;
// aqui o ponto não é quantizado, o texto é grande demais pra isso importar).
function mascaraDaTroca(u, v, { progresso, tempo, aspecto }) {
  const atraso = Math.min(1, Math.max(0, (fbm(u * aspecto * 2.2, v * 2.2 + tempo * 0.04) - 0.06) / 0.88));
  const tau = Math.min(1, Math.max(0, (progresso - 0.55 * atraso) / 0.45));
  return suavePasso(0.3, 0.6, tau);
}

// Cada célula da grade vira preto numa hora própria (a ordem é um hash por célula, o mesmo do
// shader). 1 onde a arte ainda está à mostra, 0 onde já é a página.
function mascaraDaSaida(u, v, { saida, aspecto }) {
  const [gx, gy] = celulaDoPonto(u, v, aspecto);
  const inicio = 0.45 + 0.5 * hash(gx + 17, gy + 17);
  return 1 - suavePasso(inicio, inicio + 0.05, saida);
}

// Texto do hero: cada peça some numa hora própria enquanto a arte pixela, bem antes de as
// células começarem a virar preto.
function mascaraDoTextoNaSaida(u, v, { saida, aspecto }) {
  const [gx, gy] = celulaDoPonto(u, v, aspecto);
  const inicio = 0.03 + 0.2 * hash(gx + 17, gy + 17);
  return 1 - suavePasso(inicio, inicio + 0.12, saida);
}

export const pixelado = {
  glsl,
  saidaPorScroll: true,
  duracaoDaTrocaS: 2.0,
  progressoLinear: true,
  escurecimentoSomeNaSaida: false,
  mascaraDaTroca,
  mascaraDaSaida,
  mascaraDoTextoNaSaida,
};
