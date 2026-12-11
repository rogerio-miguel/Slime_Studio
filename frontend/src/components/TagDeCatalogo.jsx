// Tag do canto superior esquerdo do pôster que diz que o anime está no catálogo
// ("Já no catálogo" no `AnimeCard`, "Salvo no catálogo" no `CartaoDeEstreia`): só
// texto, sem ícone, sobre fundo escuro translúcido pra ler em qualquer capa. Fonte
// única do visual dos dois cards.
//
// `visivel` liga/desliga com fade + leve escala em vez de montar/desmontar: o
// `CartaoDeEstreia` alterna salvo/removido com o card já na tela, e desmontar pularia
// a transição. Quem só exibe a tag fixa (`AnimeCard`) deixa o default. Vai DENTRO da
// div `relative overflow-hidden` da capa (posição exata, transbordo recortado).
// `...resto` repassa `id`/`aria-*` (o `AnimeCard` a referencia em `aria-labelledby`).
export default function TagDeCatalogo({ visivel = true, ocupado = false, children, ...resto }) {
  return (
    <span
      className={`absolute left-2 top-2 z-10 whitespace-nowrap rounded-full bg-black/60 px-3 py-1.5 text-sm font-semibold uppercase tracking-wide text-white backdrop-blur-sm transition-all duration-300 ease-out motion-reduce:transition-none ${
        visivel ? 'scale-100 opacity-100' : 'scale-90 opacity-0'
      } ${ocupado ? 'opacity-50' : ''}`}
      {...resto}
    >
      {children}
    </span>
  );
}
