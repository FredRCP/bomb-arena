// Texto dos superpoderes (nome, o que faz e uma historinha), mostrado em Opções -> Controles. Só dados, sem Phaser.
// Os números valem de src/config/powers.ts: se mudar um poder lá, mude o texto aqui.

export interface PowerInfo {
  /** Nome do poder, como aparece em cima do jogador quando ele o usa. */
  name: string;
  /** O que ele faz (uma linha). */
  what: string;
  /** Historinha curta. */
  story: string;
}

export const POWER_INFO: Readonly<Record<string, PowerInfo>> = {
  fred: { name: 'TELEPORTE', what: 'Aparece num lugar livre da arena e fica invencível por 10 s.', story: 'O doutor da turma: com o estetoscópio ouve o perigo chegar e some antes da bomba.' },
  vanessa: { name: 'CONGELAR', what: 'Congela as bombas dos outros por 10 s e os jogadores por 5 s.', story: 'Com um sopro gelado, a Van deixa a bagunça toda em câmera lenta.' },
  'ana-julia': { name: 'ELEFANTE', what: 'Um elefantinho corre em linha reta e quebra todos os blocos do caminho.', story: 'O elefantinho de estimação da Ana atravessa tudo para abrir caminho.' },
  lucas: { name: 'AVIÃO', what: 'Um avião sobrevoa a arena em 4 voltas e larga 7 bombas.', story: 'O piloto mirim decola do próprio brinquedo e bombardeia lá de cima.' },
  filippe: { name: 'FANTASMA', what: 'Atravessa blocos por 10 s, com um halo de 3 casas onde ninguém entra.', story: 'Quando o Filippe brilha, até as paredes viram fumaça.' },
  waleska: { name: 'CEGONHA', what: 'Uma cegonha entrega 4 itens bons e dá escudo por 5 s.', story: 'A Wal chama a cegonha da família, que sempre chega cheia de presentes.' },
  glaucio: { name: 'CONFUSÃO', what: 'Inverte os controles de todos os outros por 10 s.', story: 'Ninguém sabe como, mas perto do Glauceste a esquerda vira direita.' },
  pipoca: { name: 'SÓSIAS', what: '4 sósias andam pela arena por 10 s; acertar uma só dá pontos.', story: 'A Pipoca estoura em quatro e ninguém sabe qual é a de verdade.' },
  bolt: { name: 'TURBO', what: 'Corre na velocidade máxima por 10 s e dá choque em quem está a 5 casas.', story: 'Um raio com pernas: quando dispara, o chão faz faísca e todo mundo para.' },
  ceci: { name: 'HIPNOSE', what: 'Canta e hipnotiza quem está a 6 casas: ficam paradinhos por 4 s.', story: 'A Ceci solta a voz e todo mundo esquece até de correr.' },
  musgo: { name: 'GOSMA', what: 'Espalha gosma 3 casas para cada lado; quem pisa fica bem lento.', story: 'O Musgo cresce por onde passa, e tudo que ele toca fica grudento.' },
  violeta: { name: 'INVISÍVEL', what: 'Fica invisível por 10 s.', story: 'A Violeta some no meio da bagunça e reaparece onde ninguém espera.' },
  fagulha: { name: 'CHUVA DE BOMBAS', what: 'Joga 7 bombas em casas sorteadas perto dela, cada uma com um pavio.', story: 'Pequena, quente e impaciente: a Fagulha acende tudo ao mesmo tempo.' },
  nimbo: { name: 'NEBLINA', what: 'Cobre a arena de neblina por 10 s: ele enxerga em volta de si.', story: 'O Nimbo traz a tempestade no bolso: a névoa cai e os raios riscam o céu.' },
  magnetron: { name: 'ÍMÃ', what: 'Puxa quem está a 5 casas e arranca 1 powerup do mais próximo.', story: 'O robô ímã atrai tudo que se mexe, até os powerups dos outros.' },
};

/** Texto de uso do SUPER, igual para todos (mostrado nos detalhes do personagem). */
export const SUPER_HOW = 'O SUPER carrega sozinho (barrinha no alto). Use com F, 0, LB/RB ou o botão SUPER.';
