import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  ColorManagement,
  DataTexture,
  DoubleSide,
  Group,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  WebGLRenderer,
} from 'three';
import {
  FRAGMENTO_CARTAO,
  FRAGMENTO_FUNDO,
  FRAGMENTO_HALO,
  VERTICE_CARTAO,
  VERTICE_FUNDO,
} from './shaders.js';
import { ANIMACAO } from './animacoes/index.js';

// Cores e texturas passam cruas pelo shader (o canvas já é sRGB); com o gerenciamento
// de cor ligado o `Color` converteria hex pra linear e tudo sairia escuro.
ColorManagement.enabled = false;

const DURACAO_DA_TROCA_S = ANIMACAO.duracaoDaTrocaS;
// O HeroImersivo adianta o auto-avanço por esse tempo, pra a troca terminar quando a barra enche.
export const DURACAO_DA_TROCA_MS = DURACAO_DA_TROCA_S * 1000;
const DURACAO_DA_ENTRADA_S = 1.2;
const ACELERACAO_COM_PEDIDO_NA_FILA = 6;
const TAXA_DE_SEGUIR_A_SAIDA = 9;
// Passo máximo por quadro: alto o bastante pra a troca durar o tempo real mesmo em quadros
// lentos (GPU fraca, aba voltando do segundo plano), baixo o bastante pra não pular a animação.
const TETO_DO_PASSO_S = 0.2;
const DISTANCIA_DA_CAMERA = 10;
const CAMPO_DE_VISAO = 30;
const NEON_PADRAO = '#2080f0';
const COR_PADRAO = '#14161b';
const LARGURA_MINIMA_COM_CARTAO = 900;
// Banner `original` do TMDB chega em 3840×2160 (~44 MB de GPU com mipmaps): reduzido a
// 2560 de largura já cobre uma tela 1440p sem custo e carrega bem mais rápido.
const LARGURA_MAXIMA_DA_TEXTURA = 2560;
const LIMITE_DE_TEXTURAS_EM_CACHE = 10;
const HOST_TMDB = 'image.tmdb.org';

// Curva da troca (e do giro do cartão): mais branda que a cúbica da entrada.
const suavizarSuave = (t) => t * t * (3 - 2 * t);
const suavizar = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function criarTexturaVazia() {
  const textura = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  textura.needsUpdate = true;
  return textura;
}

// O CDN do TMDB não manda cabeçalho CORS, e o WebGL só lê pixel de imagem que o navegador
// deixa ler: essas imagens vêm pelo proxy da própria API (`/api/thumb`, same-origin). Se
// o `original` passar do teto do proxy (404), tenta o `w1280`. AniList manda CORS aberto.
function urlsDaTextura(url) {
  if (new URL(url, window.location.href).host !== HOST_TMDB) return [url];
  const viaProxy = (alvo) => `/api/thumb?url=${encodeURIComponent(alvo)}`;
  const menor = url.replace('/original/', '/w1280/');
  return menor === url ? [viaProxy(url)] : [viaProxy(url), viaProxy(menor)];
}

function reduzirTextura(textura) {
  const { width, height } = textura.image;
  if (width <= LARGURA_MAXIMA_DA_TEXTURA) return textura;
  const canvas = document.createElement('canvas');
  canvas.width = LARGURA_MAXIMA_DA_TEXTURA;
  canvas.height = Math.round((height * LARGURA_MAXIMA_DA_TEXTURA) / width);
  canvas.getContext('2d').drawImage(textura.image, 0, 0, canvas.width, canvas.height);
  textura.dispose();
  return new CanvasTexture(canvas);
}

function lerCorNeon() {
  const valor = getComputedStyle(document.documentElement).getPropertyValue('--color-neon').trim();
  return new Color(valor || NEON_PADRAO);
}

// Cena WebGL do hero da Início: banner em tela cheia com parallax e troca por gosma,
// capa como cartão 3D inclinável (só pra destaque sem banner). Imperativa de propósito —
// React só entrega o canvas, os destaques e o ponteiro; o laço de desenho não passa
// por estado (60 quadros/s em setState seria desperdício).
//
// Modo `estatico` (prefers-reduced-motion): sem laço contínuo, sem
// ponteiro e troca instantânea — desenha só quando algo muda.
// `fadeDaBase`: alcance (fração da altura) da dissolução da base no preto da página, no
// próprio shader (ver `fadeDaBase` em shaders.js); 0 desliga.
export class CenaDoHero {
  constructor(canvas, { estatico = false, fadeDaBase = 0 } = {}) {
    // Lança se o navegador não tem WebGL; quem chama cai no fallback em <img>.
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.canvas = canvas;
    this.estatico = estatico;
    this.fadeDaBase = fadeDaBase;
    // Tamanho do buffer de desenho em pixels: o cartão e o halo (camada da frente) acham
    // a altura na tela por `gl_FragCoord`, então precisam dele pra dissolver junto do fundo.
    this.resolucao = new Vector2(1, 1);
    this.visivel = true;
    this.destruido = false;
    this.rafId = 0;
    this.ultimoQuadro = 0;
    this.tempo = 0;
    this.entrada = estatico ? 1 : 0;
    this.saida = 0;
    this.saidaAlvo = 0;
    // Chamado a cada quadro em que a saída por scroll muda, ANTES do desenho: o texto e a
    // seção em DOM atualizam no mesmo quadro que o shader, sem ficar à frente dele.
    this.aoQuadroDaSaida = null;
    this.saidaEnviada = -1;

    this.ponteiroAlvo = new Vector2();
    this.ponteiro = new Vector2();
    this.posicaoBaseDoCartao = new Vector2();

    this.atual = null;
    this.proximo = null;
    this.progressoBruto = 0;
    this.capaTrocada = false;
    this.chamadas = null;
    this.pendente = null;

    this.texturas = new Map();
    this.carregador = new TextureLoader();
    this.carregador.setCrossOrigin('anonymous');
    this.texturaVazia = criarTexturaVazia();
    this.neon = lerCorNeon();

    this.#montarFundo();
    this.#montarPrimeiroPlano();

    // Trocar o tema no menu muda `data-tema` na hora: a cor neon da cena acompanha sem
    // esperar o próximo destaque.
    this.observadorDeTema = new MutationObserver(() => {
      this.#sincronizarNeon();
      this.#agendar();
    });
    this.observadorDeTema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

    this.aoPerderContexto = (evento) => evento.preventDefault();
    this.aoRestaurarContexto = () => this.#agendar();
    canvas.addEventListener('webglcontextlost', this.aoPerderContexto);
    canvas.addEventListener('webglcontextrestored', this.aoRestaurarContexto);

    this.redimensionar();
  }

  #montarFundo() {
    this.cenaFundo = new Scene();
    this.cameraFundo = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.materialFundo = new ShaderMaterial({
      vertexShader: VERTICE_FUNDO,
      fragmentShader: FRAGMENTO_FUNDO,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTexA: { value: this.texturaVazia },
        uTexB: { value: this.texturaVazia },
        uProgresso: { value: 0 },
        uTempo: { value: 0 },
        uEntrada: { value: this.entrada },
        uSaida: { value: 0 },
        uPonteiro: { value: this.ponteiro },
        uAspectoTela: { value: 1 },
        uAspectoA: { value: 1 },
        uAspectoB: { value: 1 },
        uDesfoqueA: { value: 0 },
        uDesfoqueB: { value: 0 },
        uCorA: { value: new Color(COR_PADRAO) },
        uCorB: { value: new Color(COR_PADRAO) },
        uNeon: { value: this.neon },
        uFadeBase: { value: this.fadeDaBase },
        uPixel: { value: new Vector2(1 / 1280, 1 / 720) },
      },
    });
    this.cenaFundo.add(new Mesh(new PlaneGeometry(2, 2), this.materialFundo));
  }

  #montarPrimeiroPlano() {
    this.cenaFrente = new Scene();
    this.cameraFrente = new PerspectiveCamera(CAMPO_DE_VISAO, 1, 0.1, 50);
    this.cameraFrente.position.set(0, 0, DISTANCIA_DA_CAMERA);

    // `grupo` recebe a inclinação do ponteiro; `cartao` recebe só o giro da troca.
    this.grupoDoCartao = new Group();
    this.materialDoCartao = new ShaderMaterial({
      vertexShader: VERTICE_CARTAO,
      fragmentShader: FRAGMENTO_CARTAO,
      transparent: true,
      side: DoubleSide,
      uniforms: {
        uCapa: { value: this.texturaVazia },
        uPonteiro: { value: this.ponteiro },
        uOpacidade: { value: 0 },
        uAspecto: { value: 2 / 3 },
        uNeon: { value: this.neon },
        uFadeBase: { value: this.fadeDaBase },
        uResolucao: { value: this.resolucao },
      },
    });
    this.cartao = new Mesh(new PlaneGeometry(1, 1), this.materialDoCartao);

    this.materialDoHalo = new ShaderMaterial({
      vertexShader: VERTICE_CARTAO,
      fragmentShader: FRAGMENTO_HALO,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: {
        uCor: { value: new Color(COR_PADRAO) },
        uOpacidade: { value: 0 },
        uFadeBase: { value: this.fadeDaBase },
        uResolucao: { value: this.resolucao },
      },
    });
    this.halo = new Mesh(new PlaneGeometry(1, 1), this.materialDoHalo);
    this.halo.position.z = -0.4;

    this.grupoDoCartao.add(this.halo, this.cartao);
    this.cenaFrente.add(this.grupoDoCartao);
  }

  // Baixa as imagens do destaque e devolve o pacote que `mostrar` consome. Nunca
  // rejeita: imagem que falha (rede, ou CDN sem CORS) vira textura vazia e a cena
  // segue só com a cor dominante.
  // `url` é a arte do destaque (banner, ou a capa quando `semBanner`). Só baixa UMA
  // imagem: com banner a capa nem é usada, e esperar por ela atrasaria a troca.
  async preparar({ url, semBanner, cor }) {
    const arte = await this.#textura(url);
    return {
      fundo: arte?.textura ?? this.texturaVazia,
      aspectoDoFundo: arte?.aspecto ?? 1,
      desfocar: semBanner || !arte,
      // O cartão 3D só entra quando o fundo é a própria capa.
      capa: semBanner ? (arte?.textura ?? null) : null,
      cor: new Color(cor || COR_PADRAO),
    };
  }

  #textura(url) {
    if (!url) return Promise.resolve(null);
    const existente = this.texturas.get(url);
    if (existente) {
      // Reinsere pra o mais usado ficar por último (ordem de despejo do cache).
      this.texturas.delete(url);
      this.texturas.set(url, existente);
      return existente;
    }
    const promessa = this.#carregar(urlsDaTextura(url));
    this.texturas.set(url, promessa);
    this.#despejarExcesso();
    return promessa;
  }

  async #carregar([url, ...alternativas]) {
    const textura = await new Promise((resolver) => {
      this.carregador.load(url, resolver, undefined, () => resolver(null));
    });
    if (!textura) return alternativas.length > 0 ? this.#carregar(alternativas) : null;
    const { width, height } = textura.image;
    const final = reduzirTextura(textura);
    final.minFilter = LinearMipmapLinearFilter;
    final.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    return { textura: final, aspecto: width / height };
  }

  // Cache por URL com teto: as texturas de destaques já vistos são descartadas (voltar a
  // um deles só rebaixa a imagem). `dispose()` libera a GPU; se algum pacote ainda a
  // referenciar, o three simplesmente a reenvia no próximo quadro.
  #despejarExcesso() {
    while (this.texturas.size > LIMITE_DE_TEXTURAS_EM_CACHE) {
      const [chave, promessa] = this.texturas.entries().next().value;
      this.texturas.delete(chave);
      promessa.then((entrada) => entrada?.textura.dispose());
    }
  }

  // Ganchos do texto em DOM, que acompanha a cena (ver as máscaras de animacoes/): `aoIniciar`
  // quando a troca começa, `aoQuadro` a cada quadro dela (ler `estadoDaTroca()`),
  // `aoMeio` no meio dela (o texto novo já aparece; a pílula do hero troca aqui) e
  // `aoConcluir` quando o destino vira o destaque atual (também na primeira imagem e no
  // modo estático, onde não há troca animada). Pedido que chega com uma troca em
  // andamento espera a vez (só o último fica): interromper no meio faria a arte saltar
  // pro destino de uma vez.
  mostrar(pacote, chamadas = {}) {
    if (this.destruido) return;
    this.#sincronizarNeon();

    if (!this.atual) {
      this.atual = pacote;
      this.#aplicarNoFundo('A', pacote);
      this.#aplicarNoFundo('B', pacote);
      this.#aplicarNoCartao(pacote);
      chamadas.aoConcluir?.();
      this.#agendar();
      return;
    }
    if (this.proximo) {
      this.pendente = { pacote, chamadas };
      return;
    }
    this.proximo = pacote;
    this.chamadas = chamadas;
    this.progressoBruto = 0;
    this.capaTrocada = false;
    this.#aplicarNoFundo('B', pacote);
    if (this.estatico) {
      this.#concluirTroca();
    } else {
      chamadas.aoIniciar?.();
    }
    this.#agendar();
  }

  #sincronizarNeon() {
    this.neon = lerCorNeon();
    this.materialFundo.uniforms.uNeon.value = this.neon;
    this.materialDoCartao.uniforms.uNeon.value = this.neon;
  }

  // Valores do quadro atual da troca, os mesmos que o shader usa.
  estadoDaTroca() {
    return {
      progresso: this.materialFundo.uniforms.uProgresso.value,
      tempo: this.tempo,
      aspecto: this.materialFundo.uniforms.uAspectoTela.value,
    };
  }

  #aplicarNoFundo(lado, pacote) {
    const u = this.materialFundo.uniforms;
    u[`uTex${lado}`].value = pacote.fundo;
    u[`uAspecto${lado}`].value = pacote.aspectoDoFundo;
    u[`uDesfoque${lado}`].value = pacote.desfocar ? 1 : 0;
    u[`uCor${lado}`].value = pacote.cor;
  }

  #aplicarNoCartao(pacote) {
    this.materialDoCartao.uniforms.uCapa.value = pacote.capa ?? this.texturaVazia;
    this.materialDoHalo.uniforms.uCor.value = pacote.cor;
    this.cartao.visible = Boolean(pacote.capa);
    this.halo.visible = this.cartao.visible;
  }

  // Fecha a troca em andamento: o destino vira o destaque atual e o giro volta a 0
  // (a volta com UV espelhada no verso é idêntica ao quadro inicial).
  #concluirTroca() {
    if (!this.proximo) return;
    this.atual = this.proximo;
    this.proximo = null;
    this.progressoBruto = 0;
    this.#aplicarNoFundo('A', this.atual);
    this.#aplicarNoCartao(this.atual);
    this.materialFundo.uniforms.uProgresso.value = 0;
    this.cartao.rotation.y = 0;
    const { aoConcluir } = this.chamadas ?? {};
    this.chamadas = null;
    aoConcluir?.();
  }

  // Quanto o scroll já engoliu o hero (0..1); vem do HeroImersivo.
  definirSaida(alvo) {
    this.saidaAlvo = alvo;
    this.#agendar();
  }

  // Segue o alvo suavizado (o scroll em degraus de roda não vira degraus na tela) e avisa
  // o DOM com o valor que o shader vai usar neste quadro.
  #atualizarSaida(dt) {
    const diferenca = this.saidaAlvo - this.saida;
    this.saida =
      this.estatico || Math.abs(diferenca) < 0.0005
        ? this.saidaAlvo
        : this.saida + diferenca * (1 - Math.exp(-dt * TAXA_DE_SEGUIR_A_SAIDA));
    this.materialFundo.uniforms.uSaida.value = this.saida;
    this.#avisarSaida();
  }

  #avisarSaida() {
    if (!this.aoQuadroDaSaida || this.saida === this.saidaEnviada) return;
    this.saidaEnviada = this.saida;
    this.aoQuadroDaSaida({ saida: this.saida, tempo: this.tempo });
  }

  definirPonteiro(x, y) {
    if (this.estatico) return;
    this.ponteiroAlvo.set(x, y);
    this.#agendar();
  }

  definirVisivel(visivel) {
    if (this.visivel === visivel) return;
    this.visivel = visivel;
    this.ultimoQuadro = 0;
    if (!visivel) {
      // Sem quadros fora da tela: assenta a saída no alvo, senão a seção ficaria
      // parcialmente escondida pra sempre depois de uma rolagem rápida.
      this.saida = this.saidaAlvo;
      this.materialFundo.uniforms.uSaida.value = this.saida;
      this.#avisarSaida();
    }
    this.#agendar();
  }

  redimensionar() {
    const { clientWidth: largura, clientHeight: altura } = this.canvas;
    if (largura === 0 || altura === 0) return;
    const proporcao = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(proporcao);
    this.renderer.setSize(largura, altura, false);
    this.renderer.getDrawingBufferSize(this.resolucao);
    this.materialFundo.uniforms.uPixel.value.set(1 / this.resolucao.x, 1 / this.resolucao.y);

    const aspecto = largura / altura;
    this.materialFundo.uniforms.uAspectoTela.value = aspecto;
    this.cameraFrente.aspect = aspecto;
    this.cameraFrente.updateProjectionMatrix();

    const alturaVisivel = 2 * Math.tan((CAMPO_DE_VISAO * Math.PI) / 360) * DISTANCIA_DA_CAMERA;
    const larguraVisivel = alturaVisivel * aspecto;
    const comCartao = largura >= LARGURA_MINIMA_COM_CARTAO;
    const alturaDoCartao = alturaVisivel * 0.62;
    this.grupoDoCartao.visible = comCartao;
    this.cartao.scale.set(alturaDoCartao * (2 / 3), alturaDoCartao, 1);
    this.halo.scale.setScalar(alturaDoCartao * 1.9);
    this.posicaoBaseDoCartao = new Vector2(larguraVisivel * 0.27, -alturaVisivel * 0.02);
    this.grupoDoCartao.position.set(this.posicaoBaseDoCartao.x, this.posicaoBaseDoCartao.y, 0);
    this.#agendar();
  }

  #agendar() {
    if (this.rafId || this.destruido || !this.visivel) return;
    this.rafId = requestAnimationFrame(this.#quadro);
  }

  #quadro = (agora) => {
    this.rafId = 0;
    const dt = this.ultimoQuadro ? Math.min(TETO_DO_PASSO_S, (agora - this.ultimoQuadro) / 1000) : 0.016;
    this.ultimoQuadro = agora;
    this.#atualizar(dt);
    this.#desenhar();
    if (!this.estatico || this.#emAnimacao()) this.#agendar();
  };

  #emAnimacao() {
    return (
      Boolean(this.proximo) ||
      (Boolean(this.atual) && this.entrada < 1) ||
      this.saida !== this.saidaAlvo
    );
  }

  #atualizar(dt) {
    this.tempo += dt;

    if (this.estatico) {
      this.ponteiro.set(0, 0);
    } else {
      // Balanço suave por cima do ponteiro: a cena respira mesmo com o mouse parado.
      const k = 1 - Math.exp(-dt * 4);
      const alvoX = this.ponteiroAlvo.x + Math.sin(this.tempo * 0.35) * 0.18;
      const alvoY = this.ponteiroAlvo.y + Math.cos(this.tempo * 0.27) * 0.1;
      this.ponteiro.set(this.ponteiro.x + (alvoX - this.ponteiro.x) * k, this.ponteiro.y + (alvoY - this.ponteiro.y) * k);
    }

    // A entrada só conta depois da primeira imagem: antes disso o quadro é preto e o fade seria gasto à toa.
    if (this.atual && this.entrada < 1) this.entrada = Math.min(1, this.entrada + dt / DURACAO_DA_ENTRADA_S);

    let giro = 0;
    if (this.proximo) {
      // Com outro pedido esperando (setas em sequência), a troca em curso termina rápido
      // em vez de segurar o próximo por até a duração inteira.
      const passo = this.pendente ? dt * ACELERACAO_COM_PEDIDO_NA_FILA : dt;
      this.progressoBruto = Math.min(1, this.progressoBruto + passo / DURACAO_DA_TROCA_S);
      const p = suavizarSuave(this.progressoBruto);
      // Algumas animações têm as curvas próprias e pedem o progresso linear no tempo.
      this.materialFundo.uniforms.uProgresso.value = ANIMACAO.progressoLinear ? this.progressoBruto : p;
      giro = p * Math.PI;
      if (!this.capaTrocada && this.progressoBruto >= 0.5) {
        this.capaTrocada = true;
        this.chamadas?.aoMeio?.();
        this.materialDoCartao.uniforms.uCapa.value = this.proximo.capa ?? this.texturaVazia;
        this.materialDoHalo.uniforms.uCor.value = this.proximo.cor;
        this.cartao.visible = Boolean(this.proximo.capa);
        this.halo.visible = this.cartao.visible;
      }
      if (this.progressoBruto >= 1) {
        this.#concluirTroca();
        if (this.pendente) {
          const { pacote, chamadas } = this.pendente;
          this.pendente = null;
          this.mostrar(pacote, chamadas);
        }
      }
    }
    this.cartao.rotation.y = giro;

    const { x, y } = this.ponteiro;
    this.grupoDoCartao.rotation.set(-y * 0.22, x * 0.35, Math.sin(this.tempo * 0.5) * 0.012);
    this.grupoDoCartao.position.y = this.posicaoBaseDoCartao.y + Math.sin(this.tempo * 0.9) * 0.07;
    this.cameraFrente.position.set(x * 0.35, y * 0.2, DISTANCIA_DA_CAMERA);
    this.cameraFrente.lookAt(0, 0, 0);

    this.materialFundo.uniforms.uTempo.value = this.tempo;
    this.#atualizarSaida(dt);
    // Depois de `uProgresso`/`uTempo`: o texto precisa ver o mesmo quadro que o shader.
    if (this.proximo) this.chamadas?.aoQuadro?.();
    this.materialFundo.uniforms.uEntrada.value = suavizar(this.entrada);
    // O cartão 3D está na camada da frente, fora do shader do fundo: some junto com a gosma.
    const aparecer =
      suavizar(Math.min(1, Math.max(0, (this.entrada - 0.35) / 0.65))) * Math.max(0, 1 - this.saida * 1.6);
    this.materialDoCartao.uniforms.uOpacidade.value = aparecer;
    this.materialDoHalo.uniforms.uOpacidade.value = aparecer;
  }

  #desenhar() {
    this.renderer.clear();
    this.renderer.render(this.cenaFundo, this.cameraFundo);
    this.renderer.clearDepth();
    this.renderer.render(this.cenaFrente, this.cameraFrente);
  }

  destruir() {
    this.destruido = true;
    this.observadorDeTema.disconnect();
    cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('webglcontextlost', this.aoPerderContexto);
    this.canvas.removeEventListener('webglcontextrestored', this.aoRestaurarContexto);
    this.texturas.forEach((promessa) => promessa.then((entrada) => entrada?.textura.dispose()));
    this.texturas.clear();
    this.texturaVazia.dispose();
    [this.materialFundo, this.materialDoCartao, this.materialDoHalo].forEach((m) => m.dispose());
    [this.cartao, this.halo].forEach((o) => o.geometry.dispose());
    this.cenaFundo.children.forEach((o) => o.geometry.dispose());
    // Sem forceContextLoss: no StrictMode o canvas é reaproveitado e um contexto perdido não volta.
    this.renderer.dispose();
  }
}
