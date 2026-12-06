// Tipos do core. Aqui não há Phaser, nem janela, nem documento: só dados.
import type { TrafficKind } from '../config/hazards';

/** O que existe em cada célula da arena. */
/** `hole`: buraco no gelo (impede a passagem, mas o fogo atravessa). */
export type CellType = 'empty' | 'wall' | 'block' | 'hole';

/** Posição de uma célula na grade (col = coluna, row = linha; começam em 0 no canto superior esquerdo). */
export interface Cell {
  col: number;
  row: number;
}

export interface Arena {
  readonly cols: number;
  readonly rows: number;
  /** Células em ordem de linhas: o índice de (col, row) é row * cols + col. */
  cells: CellType[];
}

/** 1 e 2 são jogadores humanos; de 3 a 5 só existem como inimigos controlados pelo computador (máximo de 5 na arena). */
export type PlayerId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type Direction = 'up' | 'down' | 'left' | 'right';

/** O que o jogador quer fazer neste instante. O core recebe intenções, nunca teclas. */
export interface PlayerIntent {
  /** Direção em que quer andar, ou null se quer ficar parado. Uma direção por vez (sem diagonais). */
  move: Direction | null;
  /** Quer colocar uma bomba neste passo? É um aperto único (segurar a tecla não coloca várias). */
  placeBomb?: boolean;
  /** Quer usar a habilidade especial neste passo (detonar bomba-relógio ou arremessar a bomba em que pisa)? Aperto único. */
  special?: boolean;
  /** Quer usar o superpoder do personagem neste passo (se estiver carregado)? Aperto único. */
  power?: boolean;
}

/** Intenção de cada jogador; quem não aparece fica parado. */
export type Intents = Partial<Record<PlayerId, PlayerIntent>>;

export interface PlayerState {
  id: PlayerId;
  /**
   * Posição do centro do jogador em unidades de célula (não em pixels).
   * x = col + 0.5 é o centro da coluna `col`; y = row + 0.5 é o centro da linha `row`.
   */
  x: number;
  y: number;
  /**
   * Time do jogador. A rodada só termina quando sobra um único time vivo. Veja `TeamMode` em state.ts: cada um por
   * si (o número do time é o id do jogador), pessoas contra o computador (times 1 e 2) ou times misturados.
   */
  team: number;
  /** Controlado pelo computador (a IA)? Falso para pessoas. */
  cpu: boolean;
  /** Falso depois de ser atingido por uma chama. Quem morreu não anda nem coloca bombas. */
  alive: boolean;
  /** Alcance das bombas que este jogador coloca (cada item de alcance soma 1). */
  bombRange: number;
  /** Máximo de bombas dele ao mesmo tempo na arena (cada item de bomba soma 1). */
  maxBombs: number;
  /** Quantos itens de velocidade ele pegou (cada um soma SPEED_PER_ITEM células/s; veja config/items.ts). */
  speedBonus: number;
  /** Multiplicador da velocidade base (1 = normal). Inimigos do computador fáceis/normais andam mais devagar. */
  speedScale: number;
  /** Para onde está olhando (a última direção em que andou): é a direção do arremesso. */
  facing: Direction;
  /** Item de chute: andar contra uma bomba a empurra. */
  canKick: boolean;
  /** Item perfurante: as bombas colocadas dali em diante atravessam os blocos. */
  piercing: boolean;
  /** Item bomba-relógio: as bombas colocadas dali em diante só explodem quando o dono aperta o especial. */
  remote: boolean;
  /** Item de arremesso: o especial, em cima da própria bomba, a joga para a frente. */
  canThrow: boolean;
  /** Passos que faltam do item fantasma (atravessar blocos destrutíveis). 0 = sem efeito. */
  ghostTicks: number;
  /** Passos que faltam do item ruim "controles invertidos". 0 = controles normais. */
  invertTicks: number;
  /** Passos de lentidão (flecha do Egito): velocidade mínima do jogo enquanto for maior que zero. */
  slowTicks: number;
  /** Passos de proteção contra chamas (depois de voltar à arena). 0 = sem proteção. */
  shieldTicks: number;
  /** Colete à prova de bala: aguenta uma explosão e se desfaz. */
  vest: boolean;
  /** Passos que faltam do super-herói (imune às chamas). 0 = sem efeito. */
  heroTicks: number;
  /** Casa em que o jogador nasceu: é para onde ele volta quando renasce. */
  spawn: Cell;
  /**
   * Eliminado, mas ainda jogando das laterais: índice da casa do anel de borda onde ele está (veja sideline.ts).
   * null = não está nas laterais (vivo, ou eliminado sem direito a voltar).
   */
  sideline: number | null;
  /** Passos até poder andar de novo no anel (só nas laterais). */
  sidelineCooldown: number;
  /** Piso de gelo: direção em que o jogador está deslizando (null/ausente = parado). */
  slide?: Direction | null;
  /** Bolt: passos que faltam de velocidade máxima. */
  sprintTicks?: number;
  /** Violeta: passos que faltam invisível. */
  invisibleTicks?: number;
  /** Congelado (poder da Van): não anda, não solta bomba nem usa poder enquanto for maior que zero. */
  frozenTicks?: number;
  /** Parado por pancada (veículo, pedra...) e não por gelo: o desenho mostra estrelinhas em vez de bloco de gelo. */
  stunned?: boolean;
  /** Hipnotizado pelo canto da Ceci: parado, balançando no ritmo da música (com notinhas em cima). */
  hypnotized?: boolean;
  /** Ceci cantando: passos que faltam (ela fica parada dançando; a música dura enquanto ela canta). */
  singTicks?: number;
  /** Superpoder do personagem e a carga dele (0 a POWER_CHARGE_TICKS). Ausente = sem poder. */
  power?: { kind: PowerKind; charge: number };
}

/** Superpoderes que existem: o elefantinho da Ana. */
export type PowerKind = 'elephant' | 'airplane' | 'shield' | 'freeze' | 'stork' | 'confuse' | 'ghost' | 'jump' | 'sprint' | 'slime' | 'invisible' | 'twinbombs' | 'fog' | 'magnet' | 'decoys' | 'song';

/** Elefantinho em disparada: o centro dele (em células) e a direção. */
/** Porta de um iglu: de onde saem as bolas de neve e os pinguins, com os passos até a próxima saída e quantas já saíram. */
export interface IglooDoor {
  col: number;
  row: number;
  timer: number;
  count: number;
}

export type RollerKind = 'snowball' | 'penguin';

/** Bola de neve ou pinguim que desce do iglu: (x, y) é o centro, em células. */
export interface RollerState {
  id: number;
  kind: RollerKind;
  x: number;
  y: number;
  /** Para onde anda (sem isso, desce). Os pinguins entram pelas laterais. */
  dir?: Direction;
  /** Jogadores que a bola de neve já amassou (cada um só uma vez por bola). */
  hit?: PlayerId[];
}

/** A múmia do Egito andando: (x, y) é o centro em células; anda de (col,row) até (tcol,trow) e `progress` (0 a 1) é o quanto já andou. */
export interface MummyBody {
  col: number;
  row: number;
  tcol: number;
  trow: number;
  progress: number;
  x: number;
  y: number;
  /** Último passo dado (para preferir seguir em frente). */
  dx: number;
  dy: number;
  /** Para onde olha (1 = direita, -1 = esquerda): só desenho. */
  facing: 1 | -1;
}

/** Evento da múmia: o sarcófago avisa, abre e solta a múmia, que anda ao acaso até uma explosão. */
export interface MummyState {
  /** Passos até o próximo sarcófago (só conta sem sarcófago nem múmia em campo). */
  timer: number;
  /** `ticks` > 0: avisando; depois `open` conta o tempo em que ele fica aberto. */
  coffin: { col: number; row: number; ticks: number; open: number } | null;
  mummy: MummyBody | null;
  /** Passo em que cada jogador foi tocado pela última vez (enfaixado ou protegido): serve de pausa e de desenho. */
  wrappedAt: Partial<Record<PlayerId, number>>;
}

/** Escorpião do Templo andando (mesma ideia da múmia: de (col,row) até (tcol,trow), `progress` de 0 a 1). */
export interface ScorpionBody {
  id: number;
  col: number;
  row: number;
  tcol: number;
  trow: number;
  progress: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

/** Ilha dos Piratas: a maré (sobe por um lado, empurra e deixa caixotes), os piratas visitantes e o baú do tesouro. */
export interface TideState {
  phase: 'idle' | 'warn' | 'flood';
  timer: number;
  /** Lado de onde a água vem: -1 = esquerda, 1 = direita. Sorteado a cada maré. */
  side: -1 | 1;
  cycle: number;
}
export interface PiratesState {
  tide: TideState;
  crew: { timer: number; warning: { col: number; row: number; ticks: number } | null; list: Array<ScorpionBody & { stay: number; kegIn: number; /** Passos que faltam da animação de largar o barril (0 = andando). */ placing?: number }>; nextId: number };
  treasure: { timer: number; cell: { col: number; row: number } | null; ticks: number; opened: number };
}

export interface ScorpionState {
  /** Passos até o próximo escorpião sair da terra. */
  timer: number;
  list: ScorpionBody[];
  /** A terra tremendo na casa onde o próximo vai sair. */
  warning?: { col: number; row: number; ticks: number } | null;
  nextId?: number;
  /** Passo em que cada jogador foi picado (ou protegido) pela última vez. */
  stungAt: Partial<Record<PlayerId, number>>;
}

/** Entrada dos pinguins pelas laterais: o relógio, a fileira sorteada e o aviso (aceso nos últimos passos antes de sair). */
export interface PenguinGate {
  timer: number;
  row: number;
  fromLeft: boolean;
  warning: boolean;
  /** Passos em que o buraco continua aberto depois de o pinguim sair. */
  openTicks: number;
}

/** Avião do Lucas (superpoder): dá 4 voltas pela arena toda (espiral fechando) largando 6 bombas em células aleatórias perto dele. */
export interface PlaneState {
  id: number;
  owner: PlayerId;
  /** Posição do centro, em células. */
  x: number;
  y: number;
  /** Para onde o avião está indo na horizontal (só para o desenho: `right` ou `left`). */
  dir: Direction;
  /** Centro da pista (o centro da arena), em células. */
  cx: number;
  cy: number;
  /** De onde saiu (a posição do dono ao usar o poder). */
  ox: number;
  oy: number;
  /** Ângulo de partida na pista (radianos; 0 = direita, π/2 = baixo). */
  start: number;
  /** Passos de voo até agora. */
  age: number;
  /** Bombas que ainda faltam largar. */
  dropsLeft: number;
  /** Passos até a próxima bomba. */
  nextDrop: number;
}

export interface ElephantState {
  id: number;
  owner: PlayerId;
  x: number;
  y: number;
  dir: Direction;
  /** Quantos blocos já quebrou. */
  broken?: number;
}

/**
 * Tipos de item: +1 bomba simultânea, +1 de alcance, +velocidade, e as habilidades: chute (kick), explosão
 * perfurante (pierce), bomba-relógio (remote), arremesso (throw) e fantasma (ghost: atravessa blocos por um tempo).
 */
export type ItemKind = 'bomb' | 'range' | 'speed' | 'kick' | 'pierce' | 'remote' | 'throw' | 'ghost' | 'invert' | 'slow' | 'vest' | 'hero';

/** Um item numa célula: escondido num bloco (`hiddenItems`) ou já no chão (`items`). */
export interface ItemState {
  col: number;
  row: number;
  kind: ItemKind;
  /** Passo até o qual o item é poupado pelos eventos do cenário (pedra, lava, bola de neve...): ele acabou de sair de um bloco que o evento quebrou. */
  sparedUntil?: number;
}

export interface BombState {
  owner: PlayerId;
  /** Célula em que a bomba está (bombas ficam sempre numa célula inteira). */
  col: number;
  row: number;
  /** Passos que faltam para explodir. */
  ticksLeft: number;
  /** Alcance da explosão, fixado no momento em que a bomba foi colocada. */
  range: number;
  /**
   * Jogadores que ainda estão em cima da bomba e por isso podem sair dela. Quando o corpo de um deles
   * deixa a célula, ele sai desta lista e a bomba passa a bloqueá-lo como bloqueia todo mundo.
   */
  walkThrough: PlayerId[];
  /** Explosão perfurante: atravessa (e destrói) todos os blocos dentro do alcance. */
  pierce?: boolean;
  /** Bomba da chuva da Fagulha (só desenho: a Fagulha pisca vermelha e solta fumaça enquanto houver uma). */
  blazing?: boolean;
  /** Bomba-relógio: só explode quando o dono detona (ou quando o pavio longo de segurança acaba). */
  remote?: boolean;
  /** Bomba chutada deslizando: direção e passos desde o último deslize. null/ausente = parada. */
  slide?: { direction: Direction; ticks: number; /** Passos por célula (chute: KICK_SLIDE_TICKS; correnteza: mais lento). */ interval?: number } | null;
  /** Congelada (poder da Van): o pavio não anda enquanto isto for maior que zero. */
  frozenTicks?: number;
  /** Barril de pólvora do pirata (Ilha dos Piratas): é uma bomba de verdade, mas desenhada à parte. */
  keg?: boolean;
  /** Bomba arremessada ainda no ar (só desenho: a bomba já "vale" na célula de destino). */
  flight?: { fromCol: number; fromRow: number; ticks: number } | null;
}

/** Uma célula em chamas. Machuca quem estiver nela enquanto `ticksLeft` for maior que zero. */
/** Círculo de choque do Bolt: nasce nele, cresce até SHOCK_RADIUS acompanhando-o e imobiliza uma vez quem encosta. */
export interface ShockwaveState {
  owner: PlayerId;
  /** Passos desde que nasceu. */
  ticks: number;
  /** Quem já levou o choque deste círculo. */
  hit: PlayerId[];
  /** Canto da Ceci: círculo maior e mais lento que hipnotiza (em vez de dar choque). */
  song?: boolean;
}

/** Sósia da Pipoca: parece o dono, anda de célula em célula e some quando o tempo acaba ou uma chama a pega. */
export interface DecoyState {
  id: number;
  owner: PlayerId;
  /** Posição em células (centro do corpo). */
  x: number;
  y: number;
  /** Célula de destino do passo atual. */
  tcol: number;
  trow: number;
  ticks: number;
}

export interface FlameState {
  col: number;
  row: number;
  ticksLeft: number;
  /** Donos das bombas que acenderam esta chama (para saber quem eliminou quem). */
  owners?: PlayerId[];
}

/** Fatos que aconteceram, para o desenho e o som reagirem. Não são regras: a regra já está no estado. */
export type GameEvent =
  | { type: 'bombPlaced'; col: number; row: number; owner: PlayerId }
  | { type: 'bombExploded'; col: number; row: number; owner: PlayerId }
  | { type: 'blockDestroyed'; col: number; row: number }
  /** `killers` = donos das bombas que o eliminaram (sem ele mesmo); vazio = ele mesmo; `crushed` = esmagado pela morte súbita ou pela pedra gigante. */
  | { type: 'slowed'; playerId: PlayerId }
  | { type: 'volcanoErupt' }
  | { type: 'lavaShot'; col: number; row: number }
  | { type: 'lavaImpact'; col: number; row: number }
  | { type: 'lavaRiver'; col: number }
  | { type: 'bridgeWarn'; row: number }
  | { type: 'bridgeFall'; row: number }
  | { type: 'bridgeRestored'; row: number }
  | { type: 'cannonShot'; col: number; row: number }
  | { type: 'cannonImpact'; col: number; row: number }
  | { type: 'stunned'; playerId: PlayerId }
  | { type: 'sharkWarn'; row: number }
  | { type: 'sharkSwim'; row: number; dir: 1 | -1 }
  | { type: 'octopusWarn'; col: number; row: number }
  | { type: 'octopusAppeared'; col: number; row: number }
  | { type: 'octopusSwing'; col: number; row: number }
  | { type: 'octopusGrab'; playerId: PlayerId }
  | { type: 'octopusKilled'; col: number; row: number }
  | { type: 'octopusLeft'; col: number; row: number }
  | { type: 'pulled'; playerId: PlayerId; by: PlayerId }
  | { type: 'shocked'; playerId: PlayerId; by: PlayerId }
  | { type: 'hypnotized'; playerId: PlayerId; by: PlayerId }
  | { type: 'stolen'; from: PlayerId; to: PlayerId; kind: ItemKind }
  | { type: 'decoysSpawned'; owner: PlayerId }
  | { type: 'decoyKilled'; id: number; owner: PlayerId; killers: PlayerId[] }
  | { type: 'decoyGone'; id: number; owner: PlayerId }
  | { type: 'playerHit'; playerId: PlayerId; killers: PlayerId[]; crushed?: boolean; dart?: boolean }
  /** O colete aguentou uma explosão e se desfez (o jogador segue vivo). */
  | { type: 'vestBroken'; playerId: PlayerId }
  /** Um jogador eliminado voltou à arena (porque uma bomba dele eliminou alguém). */
  | { type: 'playerRevived'; playerId: PlayerId; col: number; row: number }
  | { type: 'itemSpawned'; col: number; row: number; kind: ItemKind }
  /** Uma explosão destruiu o item que estava no chão. */
  | { type: 'itemDestroyed'; col: number; row: number; kind: ItemKind }
  /** `changed` é falso quando o jogador já estava no limite e o item foi gasto sem efeito. */
  | { type: 'itemPicked'; playerId: PlayerId; kind: ItemKind; col: number; row: number; changed: boolean }
  | { type: 'bombKicked'; col: number; row: number }
  | { type: 'bombThrown'; fromCol: number; fromRow: number; col: number; row: number }
  /** Uma bomba arremessada caiu em cima de um jogador; `lost` é o item que ele perdeu (null = não tinha nenhum). */
  | { type: 'thrownHit'; playerId: PlayerId; lost: ItemKind | null }
  /** Armadilha de dardos: aviso (a fileira vai ser varrida em instantes) e disparo. `dir` = 1 (da esquerda para a direita) ou -1. */
  | { type: 'dartWarn'; row: number; dir: 1 | -1 }
  | { type: 'dartFired'; row: number; dir: 1 | -1 }
  /** Gelo fino: a célula rachou (nível 1 a 3) ou virou buraco. */
  | { type: 'iceCracked'; col: number; row: number; level: number }
  | { type: 'iceBroken'; col: number; row: number }
  /** Do iglu: saiu uma bola de neve ou um pinguim; e ele parou (bateu em algo). */
  | { type: 'rollerSpawned'; id: number; kind: RollerKind; col: number; row: number }
  /** A neve fez crescer um bloco destrutível. */
  | { type: 'blockGrown'; col: number; row: number }
  | { type: 'blockSprout'; col: number; row: number }
  | { type: 'rollerGone'; id: number; col: number; row: number }
  | { type: 'penguinWarn'; row: number; fromLeft: boolean }
  | { type: 'squashed'; playerId: PlayerId }
  /** Múmia: o sarcófago avisa, a múmia saiu, enfaixou alguém ou foi desfeita por uma explosão. */
  | { type: 'sphinxHit' }
  | { type: 'sphinxFired'; rows: number[] }
  | { type: 'tideWarn'; side: -1 | 1 }
  | { type: 'tideFlood'; side: -1 | 1 }
  | { type: 'tideEbb'; side: -1 | 1 }
  | { type: 'pirateWarn'; col: number; row: number }
  | { type: 'pirateSpawned'; col: number; row: number }
  | { type: 'pirateLeft'; col: number; row: number }
  | { type: 'pirateKilled'; col: number; row: number }
  | { type: 'kegPlaced'; col: number; row: number }
  | { type: 'treasureAppeared'; col: number; row: number }
  | { type: 'treasureOpened'; playerId: PlayerId; col: number; row: number }
  | { type: 'scorpionWarn'; col: number; row: number }
  | { type: 'scorpionSpawned'; col: number; row: number }
  | { type: 'scorpionKilled'; col: number; row: number }
  | { type: 'mummyWarn'; col: number; row: number }
  | { type: 'mummySpawned'; col: number; row: number }
  | { type: 'mummyWrapped'; playerId: PlayerId }
  | { type: 'mummyDestroyed'; col: number; row: number }
  /** Tráfego: a faixa vai ser percorrida em instantes (aviso) e o veículo entrou nela. */
  | { type: 'trafficWarn'; kind: TrafficKind; axis: 'row' | 'col'; index: number }
  | { type: 'trafficGo'; kind: TrafficKind; axis: 'row' | 'col'; index: number }
  | { type: 'boulderWarn'; col: number }
  | { type: 'boulderRoll'; col: number }
  | { type: 'boulderGone'; col: number }
  /** Um jogador soltou o superpoder (a carga zerou). */
  | { type: 'powerUsed'; playerId: PlayerId; kind: PowerKind; col: number; row: number; dir: Direction }
  | { type: 'elephantGone'; id: number; col: number; row: number }
  | { type: 'planeGone'; id: number }
  /** Morte súbita: a célula virou parede. */
  | { type: 'cellClosed'; col: number; row: number }
  | { type: 'roundEnded'; outcome: RoundOutcome };

/**
 * Resultado de uma rodada.
 * - win: sobrou apenas um time vivo; `winner` é o jogador vivo de menor id desse time.
 * - draw: ninguém sobrou, ou os últimos morreram juntos (ou durante a espera final).
 * - defeat: partida de um jogador só (sem adversário) e ele morreu.
 */
export type RoundOutcome = { kind: 'win'; winner: PlayerId } | { kind: 'draw' } | { kind: 'defeat' };

/**
 * Fase da rodada:
 * - playing: em andamento;
 * - ending: já está decidida, mas o jogo segue rodando até `endsAtTick` (veja ROUND_END_DELAY_TICKS);
 * - over: acabou. O `outcome` vale e a simulação fica congelada até começar outra rodada.
 */
export interface RoundState {
  phase: 'playing' | 'ending' | 'over';
  endsAtTick: number | null;
  outcome: RoundOutcome | null;
  /** Passos que faltam para o tempo da rodada acabar (só conta enquanto a fase é 'playing'). */
  ticksLeft: number;
  /** Tempo total da rodada, em passos (para saber o quanto já passou). */
  totalTicks?: number;
  /** O tempo acabou: começou a morte súbita (as paredes fecham a arena de fora para dentro). */
  suddenDeath: boolean;
  /** Quantas posições da espiral de fechamento já foram percorridas (veja shrink.ts). */
  closedCount: number;
  /** Passos até a próxima célula fechar (só na morte súbita). */
  nextCloseIn: number;
}

/**
 * Armadilha de dardos de uma fileira: parada (idle) até o aviso (warn), depois os dardos varrem a fileira (fly).
 * `timer` = passos até a próxima fase; `x` = posição do dardo em células (só em fly); `dir` alterna a cada disparo.
 */
export interface DartTrap {
  row: number;
  phase: 'idle' | 'warn' | 'fly';
  timer: number;
  dir: 1 | -1;
  x: number;
}

/** Fúria da esfinge do Egito: parada (idle), avisando as 3 fileiras (warn) ou com as flechas voando (fly). */
export interface SphinxState {
  phase: 'idle' | 'warn' | 'fly';
  timer: number;
  /** Passos até a esfinge poder se irritar de novo. */
  cooldown: number;
  /** Passos em que ela ainda está vermelha. */
  redTicks: number;
  rows: number[];
  dirs: Array<1 | -1>;
  /** Quanto as flechas já andaram, em células. */
  x: number;
}

/** Pedra gigante do Templo Perdido: parada (idle), avisando (warn, a coluna pisca) ou descendo (roll). */
export interface BoulderState {
  phase: 'idle' | 'warn' | 'roll';
  /** Passos até a próxima fase (idle e warn). */
  timer: number;
  /** Colunas em queda (uma de cada lado do abismo). */
  cols: number[];
  /** Posição vertical do centro das pedras, em células (só em roll). */
  y: number;
  /** Últimas colunas usadas (a próxima queda é sempre em outras). */
  last: number[];
}

/** Perigos do terreno de algumas arenas (veja hazards.ts). */
export interface HazardsState {
  /** Células de areia movediça (índices de `arena.cells`): quem pisa anda bem mais devagar. */
  quicksand: number[];
  dartTrap: DartTrap | null;
  /** Piso escorregadio: quem começa a andar desliza até bater em algo. */
  /** Células (índices) do gelo escorregadio. */
  slippery?: number[];
  /** Portas dos iglus (célula de onde saem a bola de neve e o pinguim), cada uma com o seu relógio. */
  doors?: IglooDoor[];
  rollers?: RollerState[];
  /** Pinguins que entram pelas laterais, em fileiras sorteadas, com aviso antes. */
  penguinGate?: PenguinGate;
  /** Egito: a múmia que sai do sarcófago. */
  mummy?: MummyState;
  /** Templo Perdido: os escorpiões. */
  scorpions?: ScorpionState;
  /** Ilha dos Piratas: maré, piratas e tesouro. */
  pirates?: PiratesState;
  /** Fundo do Mar: tubarão e polvo. */
  sea?: SeaState;
  /** Egito: a fúria da esfinge. */
  sphinxRage?: SphinxState;
  /** Células (índices) que começaram com bloco: é nelas que a neve faz blocos novos crescerem. */
  blockSpots?: number[];
  /** Passos até crescer o próximo bloco de neve. */
  regrowTimer?: number;
  /** Passos entre um bloco novo e o seguinte. */
  regrowEvery?: number;
  /** Templo: casas onde cipós estão crescendo e o bloco vai fechar quando `ticks` chegar a 0. */
  sprouts?: Array<{ index: number; ticks: number }>;
  /** Células (índices) do abismo (são `hole` na arena): ninguém anda nelas, mas o fogo passa. */
  chasm?: number[];
  /** Células (índices) das pontes de corda sobre o abismo (livres, onde se anda). */
  bridges?: number[];
  boulder?: BoulderState;
  /** Células (índices) do túnel da pirâmide: escondem quem passa e não aceitam bombas. */
  tunnel?: number[];
  /** Células de gelo fino (índices de `arena.cells`): racham a cada passagem e, na terceira, viram buraco. */
  thinIce?: number[];
  /** Nível de rachadura (1 a 3) de cada célula de gelo fino já pisada. */
  cracks?: Record<number, number>;
  /** Fundo do mar: faixas de correnteza (cada uma empurra quem está nelas na direção dx/dy). */
  currents?: CurrentLane[];
  /** Vulcão: lava que escorre pelas colunas e substitui a morte súbita. */
  lava?: LavaState;
  /** Vulcão: o segundo rio de lava (coluna diferente da do primeiro). */
  lava2?: LavaState;
  /** Vulcão: erupções que lançam bolas de lava, que caem em células sorteadas (com sombra 2 s antes). */
  volcano?: VolcanoState;
  /** Ilha dos Piratas: canhões do navio (mesma mecânica das bolas do vulcão, com sombra no chão). */
  cannon?: VolcanoState;
  /** Templo: uma das pontes cai de tempos em tempos. */
  bridgeFall?: BridgeFallState;
  /** Selva, Pista, Obras, Parquinho e Trem: veículos que cruzam faixas (veja core/traffic.ts). */
  traffic?: TrafficState;
  /** Última célula em que cada jogador esteve (para contar uma passagem só quando ele ENTRA na célula). */
  lastCell?: Partial<Record<PlayerId, number>>;
}

/** Uma faixa de tráfego: uma fileira ou coluna inteira, livre de blocos. */
export interface TrafficLane {
  axis: 'row' | 'col';
  /** Número da fileira (axis row) ou da coluna (axis col). */
  index: number;
  phase: 'idle' | 'warn' | 'run';
  /** Passos até a próxima fase (idle e warn). */
  timer: number;
  /** 1 = da esquerda/cima para a direita/baixo. */
  dir: 1 | -1;
  /** Posição da frente do veículo ao longo da faixa, em células (só em run). */
  pos: number;
  /** Cor/variação do veículo desta passagem. */
  look: number;
  /** Jogadores que o veículo está levando na frente (carros e bola). */
  carried?: PlayerId[];
}

export interface TrafficState {
  kind: TrafficKind;
  lanes: TrafficLane[];
}

export interface SeaState {
  shark: { phase: 'idle' | 'warn' | 'swim'; timer: number; row: number; dir: 1 | -1; x: number; cycle: number };
  octopus: { timer: number; phase: 'idle' | 'warn' | 'here'; col: number; row: number; ticks: number; swing: number; cycle: number };
}

export interface CurrentLane {
  /** Células (índices) da faixa. */
  cells: number[];
  dx: number;
  dy: number;
}

/** Rio de lava: de 60 em 60 s desce por uma coluna (de uma ponta à outra) e sai da arena. */
export type { TrafficKind } from '../config/hazards';

export interface LavaState {
  phase: 'idle' | 'warn' | 'flow';
  /** Passos até a próxima fase (idle e warn). */
  timer: number;
  /** Coluna do rio e sentido (1 = de cima para baixo). */
  col: number;
  dir: 1 | -1;
  /** Posição da frente do rio, em células (só em flow). */
  y: number;
}

/** A ponte do templo que está caindo: fileira, fase e passos até a próxima. */
export interface BridgeFallState {
  phase: 'idle' | 'warn' | 'down';
  timer: number;
  /** Fileira da ponte que cai (só em warn e down). */
  row: number;
}

/** Célula de gosma (poder do Musgo): quem pisa, menos o dono, fica lento. */
export interface SlimeCell {
  col: number;
  row: number;
  owner: PlayerId;
  ticks: number;
}

export interface LavaShot {
  col: number;
  row: number;
  /** Passos até a bola de lava cair (a sombra aparece desde o lançamento). */
  ticks: number;
}

export interface VolcanoState {
  phase: 'idle' | 'erupt';
  timer: number;
  /** Bolas ainda por lançar nesta erupção e passos até a próxima. */
  remaining: number;
  gap: number;
  shots: LavaShot[];
}

/** Fonte única de verdade da partida. A renderização apenas lê este estado. */
export interface GameState {
  arena: Arena;
  players: PlayerState[];
  bombs: BombState[];
  flames: FlameState[];
  /** Itens no chão, prontos para serem pegos. */
  items: ItemState[];
  /** Itens ainda escondidos em blocos (aparecem quando o bloco é destruído). */
  hiddenItems: ItemState[];
  /** Eventos acumulados desde a última leitura; use `drainEvents` para pegá-los e esvaziar a lista. */
  events: GameEvent[];
  round: RoundState;
  /** Perigos do terreno (areia movediça, dardos). Ausente = arena sem perigos. */
  hazards?: HazardsState;
  /** Elefantinhos em disparada (poder da Ana). */
  elephants?: ElephantState[];
  /** Halos do Filippe: círculo em volta do dono onde ninguém mais entra. */
  halos?: Array<{ owner: PlayerId; ticks: number; radius: number }>;
  planes?: PlaneState[];
  /** Gosma do Musgo no chão. */
  slime?: SlimeCell[];
  /** Sósias da Pipoca (poder): andam pela arena por um tempo. */
  decoys?: DecoyState[];
  /** Círculos de choque do Bolt em andamento. */
  shockwaves?: ShockwaveState[];
  /** Neblina do Nimbo: passos que faltam e quem a criou (ele enxerga em volta). */
  fog?: { ticks: number; owner: PlayerId };
  /** Quem é eliminado pode jogar das laterais e tentar voltar (veja sideline.ts)? Ausente = sim. */
  sidelineEnabled?: boolean;
  /** Quantos passos de simulação já aconteceram. Será a base dos temporizadores (bombas, chamas). */
  tick: number;
}
