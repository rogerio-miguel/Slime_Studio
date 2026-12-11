import AnimeCard from '../components/AnimeCard.jsx';
import FileiraDeCards from './FileiraDeCards.jsx';
import GenerosDoApoio from './GenerosDoApoio.jsx';

// Top 10 em fileira rolável (`FileiraDeCards`, mesmo card `pequeno` das outras fileiras),
// sem nada sobre o pôster: o ranking vai na linha de apoio da legenda.

// Linha de apoio no padrão do card de "Acabou de sair": fatos soltos separados por espaço
// (sem "•"). `#N` faz o papel do `EP.n`.
function ApoioDoTop10({ item, posicao }) {
  return (
    <>
      <span className="tabular-nums">{`#${posicao}`}</span>
      {item.ano_estreia != null && <span>{item.ano_estreia}</span>}
      <GenerosDoApoio generos={item.generos} />
    </>
  );
}

export default function FileiraTop10({ itens, chaveDoItem, aoAtivar, desabilitado }) {
  return (
    <FileiraDeCards
      semCabecalho
      titulo="Lista do Top 10 em alta"
      itens={itens}
      tamanho="pequeno"
      comSombra={false}
      chaveDoItem={chaveDoItem}
      renderItem={(item, indice) => (
        <AnimeCard
          anime={item}
          aoAtivar={() => aoAtivar(item)}
          desabilitado={desabilitado}
          semTagEpisodios
          legendaDaHome
          apoio={<ApoioDoTop10 item={item} posicao={indice + 1} />}
        />
      )}
    />
  );
}
