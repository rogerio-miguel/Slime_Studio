// Dissolve da base do hero no preto da página, igual na Início e na página do anime: o hero
// termina fundido ao fundo em vez de acabar seco. Feito DENTRO do shader da cena (ver
// `fadeDaBase` em shaders.js), não em CSS sobre o canvas: assim a dissolução acontece antes
// da quantização de 8 bits e o grão da cena faz de dithering, sem os degraus que um degradê
// CSS forma sobre arte escura.
//
// Alcance da dissolução, em fração da altura do hero: maior = a arte fica escura por mais
// altura. Com 0,3, a ~14% da base sobra ~20% da arte, e acima de 60% ela está intacta.
export const ALCANCE_DO_FADE = 0.3;
// Já se tentou 0,09 na Início pra escurecer menos: a fusão sumia e o limite entre o hero e a
// seção de baixo aparecia. A fusão precisa dessa altura toda.

// Sem WebGL a arte é um <img> e a dissolução volta a ser CSS (mesma curva, menos suave).
export const FADE_DA_BASE_SEM_WEBGL =
  'linear-gradient(to top, #000 0%, rgba(0,0,0,0.55) 14%, transparent 45%)';
