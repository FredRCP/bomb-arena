import Phaser from 'phaser';
import { ASSET_VERSION } from '../config/assetVersion';

// Aparência de cada fase (só desenho; nenhuma regra do jogo mora aqui). As imagens ficam em public/themes/<fase>/.
// Qualquer imagem que faltar é ignorada: a arena usa o desenho provisório feito em código (ver ArenaRenderer.ts).

export interface ThemeDef {
  id: string;
  /** Selva: copas de árvores por cima dos jogadores (CanopyView). */
  canopies?: boolean;
  /** Efeito 3D da borda: sombra no piso junto das paredes externas e frisos de luz (desenhado em código). */
  frameFx?: boolean;
  /** Moldura em imagem (frame15.png, frame19.png: arena inteira, só o anel de borda pintado). */
  frameImages?: boolean;
  /** Piso em imagem (floorA.png e floorB.png, alternados como um tabuleiro)? Senão, o piso colorido provisório. */
  floors: boolean;
  /** Parede fixa em imagem (wall.png)? */
  wall: boolean;
  /** Largura (em pixels lógicos) com que a parede é desenhada; a altura segue a proporção da imagem. */
  wallWidth: number;
  /** Há uma segunda imagem de parede (wall2.png) que alterna com a primeira? */
  wallVariant?: boolean;
  /** Ilha dos Piratas: pirata, barril de pólvora e baú do tesouro em imagem. */
  pirates?: boolean;
  /** Quantas variações de bloco existem (block1.png, block2.png...). 0 = desenho provisório. */
  blockVariants: number;
  blockWidth: number;
  /** Pedras que sobram quando um bloco quebra (rubble.png). */
  rubble: boolean;
  /** Fundo da tela inteira (background.jpg); senão, o degradê colorido. */
  background: boolean;
  /** Cores dos estilhaços quando um bloco quebra. */
  chips: readonly number[];
  /** Pilares do meio da arena em imagem própria (pillar.png), diferente da parede da borda? */
  pillar?: boolean;
  /** Largura com que o pilar é desenhado. */
  pillarWidth?: number;
  /** Quantas imagens de hieróglifo (glyph1.png...) formam a borda da arena? 0 = a borda usa a imagem de parede. */
  borderGlyphs?: number;
  /** A borda inteira usa os hieróglifos (nenhuma pedra lisa nem pergaminho entre eles). */
  borderAllGlyphs?: boolean;
  /** Pirâmide central 5 x 5 com túnel (pyramid.png)? */
  pyramid?: boolean;
  /** Iglu central 3 x 3 (igloo.png)? */
  igloo?: boolean;
  /** Neve caindo por toda a tela da fase? */
  snow?: boolean;
  /** Piso em uma imagem só do tamanho da arena (floor.jpg), em vez dos dois ladrilhos? */
  floorFull?: boolean;
  /** Colunas altas (column.png, o dobro da altura de um bloco) nos quatro cantos da arena? */
  columns?: boolean;
  /** Esfinge no bloco do meio da borda de cima (sphinx.png, um bloco com a esfinge sobre a pedra)? */
  sphinx?: boolean;
  /** Templo 3 x 3 no meio do abismo (island.png)? */
  island?: boolean;
  /** Convés de navio 5 x 5 no centro (deck.png), só enfeite no chão? */
  deck?: boolean;
  /** Bolhas de ar subindo por toda a tela (Fundo do Mar)? */
  bubbles?: boolean;
  /** Fundo do Mar: tubarão, polvo e correnteza desenhados? */
  sea?: boolean;
  /** Fumaça e fagulhas flutuando pela tela (Vulcão). */
  embers?: boolean;
  /** Vulcão central (volcano.png) e ilhas de pedra (stone.png)? */
  volcano?: boolean;
  /** Pergaminho (scroll.png) alternando com as outras pedras da borda? */
  scrolls?: boolean;
  /** Bola de neve e pinguim em imagem (snowball.png, penguin1..4.png)? */
  rollers?: boolean;
  /** Areia movediça em imagem (quicksand.png)? */
  quicksand?: boolean;
  /** Múmia do Egito em imagens (mummy_walk1..6, mummy_atk1..3, mummy_die1..4, coffin1..3)? */
  mummy?: boolean;
  /** Braseiros com chamas animadas nos quatro cantos da arena (desenhados em código)? */
  braziers?: boolean;
}

export const THEMES: Record<string, ThemeDef> = {
  classic: { id: 'classic', frameFx: true, frameImages: true, floors: false, wall: true, wallWidth: 62, blockVariants: 1, blockWidth: 62, rubble: false, background: true, chips: [0xd9822b, 0xa65a1c, 0x6e3a12] },
  egypt: { id: 'egypt', floors: true, wall: true, wallWidth: 62, blockVariants: 3, blockWidth: 62, rubble: false, background: true, chips: [0xf3d896, 0xe0b868, 0xb88f46], borderAllGlyphs: true, borderGlyphs: 22, pyramid: true, floorFull: true, quicksand: true, sphinx: true, scrolls: true, mummy: true, braziers: true },
  temple: { id: 'temple', floors: true, wall: true, wallWidth: 62, blockVariants: 3, blockWidth: 62, rubble: false, background: true, chips: [0xc9965c, 0x9b6b3a, 0x5f8f3f], island: true },
  pirates: { id: 'pirates', pirates: true, wallVariant: true, floors: true, wall: true, wallWidth: 62, blockVariants: 3, blockWidth: 62, rubble: false, background: true, chips: [0xb07a3c, 0x8a5a2a, 0xd9b36a] },
  sea: { id: 'sea', wallVariant: true, floors: true, wall: true, wallWidth: 62, blockVariants: 3, blockWidth: 72, rubble: false, background: true, chips: [0xbdeeff, 0x7fd0f0, 0xe8fbff], bubbles: true, sea: true },
  volcano: { id: 'volcano', floors: true, wall: true, wallWidth: 72, blockVariants: 3, blockWidth: 68, rubble: false, background: true, chips: [0xff7a1a, 0x9a5a38, 0x2a2228], volcano: true, embers: true },
  jungle: { id: 'jungle', canopies: true, floors: true, wall: true, wallWidth: 62, blockVariants: 3, blockWidth: 62, rubble: false, background: true, chips: [0x4c8f2f, 0x2f6b1f, 0x9bd16b] },
  racing: { id: 'racing', floors: true, wall: true, wallWidth: 62, blockVariants: 3, blockWidth: 62, rubble: false, background: true, chips: [0xe03131, 0xf1f3f5, 0x343a40] },
  construction: { id: 'construction', floors: true, wall: true, wallWidth: 62, blockVariants: 3, blockWidth: 62, rubble: false, background: true, chips: [0xc0522d, 0xe8a85a, 0x8a8f98] },
  playground: { id: 'playground', floors: true, wall: true, wallWidth: 62, blockVariants: 3, blockWidth: 62, rubble: false, background: true, chips: [0xf4d58d, 0xe0b868, 0xff8fab] },
  train: { id: 'train', floors: true, wall: true, wallWidth: 62, blockVariants: 3, blockWidth: 62, rubble: false, background: true, chips: [0x8b5a2b, 0xd9a566, 0xc92a2a] },
  ice: { id: 'ice', floors: true, wall: true, wallWidth: 56, blockVariants: 3, blockWidth: 62, rubble: true, background: true, chips: [0xe3f6ff, 0xb9e3f7, 0x7fc4e8], igloo: true, snow: true, rollers: true },
};

export function themeById(id: string | undefined): ThemeDef {
  return THEMES[id ?? 'classic'] ?? THEMES.classic!;
}

export const themeKey = (theme: ThemeDef, name: string): string => `theme-${theme.id}-${name}`;

/** Pede as imagens de todas as fases (chame no `preload` da primeira cena). Arquivo que não existe é ignorado. */
export function preloadThemes(scene: Phaser.Scene): void {
  scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, () => undefined);
  for (const theme of Object.values(THEMES)) {
    const base = `themes/${theme.id}`;
    const add = (name: string, file: string): void => void scene.load.image(themeKey(theme, name), `${base}/${file}${ASSET_VERSION}`);
    if (theme.floors) {
      add('floorA', 'floorA.png');
      add('floorB', 'floorB.png');
    }
    if (theme.wall) add('wall', 'wall.png');
    for (let i = 1; i <= theme.blockVariants; i++) add(`block${i}`, `block${i}.png`);
    if (theme.rubble) add('rubble', 'rubble.png');
    if (theme.pillar) add('pillar', 'pillar.png');
    for (let i = 1; i <= (theme.borderGlyphs ?? 0); i++) add(`glyph${i}`, `glyph${i}.png`);
    if (theme.pyramid) add('pyramid', 'pyramid.png');
    if (theme.igloo) add('igloo', 'igloo.png');
    if (theme.rollers) {
      add('snowball', 'snowball.png');
      add('dust', 'dust.png');
      add('iceSlip', 'slippery.png');
      add('iceCrack1', 'crack1.png');
      add('iceCrack2', 'crack2.png');
      add('iceBroken', 'brokenhole.png');
      for (let i = 1; i <= 3; i++) add(`hole${i}`, `hole${i}.png`);
      for (let i = 1; i <= 4; i++) add(`penguin${i}`, `penguin${i}.png`);
    }
    if (theme.sphinx) add('sphinx', 'sphinx_bust.png'); // busto da esfinge (sobre o bloco do meio da borda de cima)
    if (theme.mummy) {
      for (let i = 1; i <= 6; i++) add(`mummyWalk${i}`, `mummy_walk${i}.png`);
      for (let i = 1; i <= 6; i++) {
        add(`mummyFront${i}`, `mummy_front${i}.png`);
        add(`mummyBack${i}`, `mummy_back${i}.png`);
      }
      for (let i = 1; i <= 3; i++) add(`mummyAtk${i}`, `mummy_atk${i}.png`);
      for (let i = 1; i <= 4; i++) add(`mummyDie${i}`, `mummy_die${i}.png`);
      for (let i = 1; i <= 3; i++) add(`coffin${i}`, `coffin${i}.png`);
    }
    if (theme.mummy) for (let i = 1; i <= 2; i++) add(`cocoon${i}`, `cocoon${i}.png`); // casulos que prendem o jogador
    if (theme.braziers) for (let i = 1; i <= 3; i++) add(`brazier${i}`, `brazier${i}.png`);
    if (theme.scrolls) add('scroll', 'scroll.png');
    if (theme.wallVariant) add('wall2', 'wall2.png');
    if (theme.pirates) {
      for (const d of ['down', 'up', 'right']) {
        add(`pirate_idle_${d}`, `pirate_idle_${d}.png`);
        for (let i = 1; i <= 6; i++) add(`pirate_${d}${i}`, `pirate_${d}${i}.png`);
      }
      for (let i = 1; i <= 4; i++) add(`pirate_place${i}`, `pirate_place${i}.png`);
      add('cannon', 'cannon.png');
      add('cannon_fire', 'cannon_fire.png');
      add('keg', 'keg.png');
      add('treasure', 'treasure.png');
      add('tide_water', 'tide_water.jpg');
      add('tide_foam', 'tide_foam.png');
    }
    if (theme.island) {
      add('island', 'island.png');
      add('boulder', 'boulder.png');
      // Escorpião (cabeça para baixo): 5 quadros de caminhada, 2 de repouso e 1 de ataque.
      for (const n of ['walk1', 'walk2', 'walk3', 'walk4', 'walk5', 'idle1', 'idle2', 'atk']) add(`scorpion_${n}`, `scorpion_${n}.png`);
      add('chasm', 'chasm.png'); // abismo (um trecho de 3 x 4 casas)
      add('bridge_broken', 'bridge_broken.png'); // ponte caída (mostrada enquanto a ponte está caída)
      add('bridge', 'bridge.png'); // ponte de corda (1 imagem esticada sobre a ponte inteira)
    }
    if (theme.sea) {
      for (let i = 1; i <= 6; i++) add(`shark${i}`, `shark${i}.png`);
      for (let i = 1; i <= 5; i++) add(`octopus${i}`, `octopus${i}.png`);
      add('mine', 'mine.png');
    }
    if (theme.deck) add('deck', 'deck.png');
    if (theme.volcano) {
      add('volcano', 'volcano.png');
      add('stone', 'stone.png');
    }
    if (theme.floorFull) add('floorFull', 'floor.jpg');
    if (theme.columns) add('column', 'column.png');
    if (theme.quicksand) {
      add('vortex', 'vortex.png'); // redemoinho visto de cima (1 imagem): o código gira constantemente. Sem a imagem, usa o espiral desenhado em código.
    }
    if (theme.frameImages) {
      add('frame15', 'frame15.png');
      add('frame19', 'frame19.png');
    }
    if (theme.background) add('background', 'background.jpg');
  }
}

/** A imagem existe (foi carregada)? */
export function has(scene: Phaser.Scene, theme: ThemeDef, name: string): boolean {
  return scene.textures.exists(themeKey(theme, name));
}

/** Quantas variações de bloco estão de fato carregadas. */
export function loadedBlockVariants(scene: Phaser.Scene, theme: ThemeDef): number {
  let n = 0;
  while (n < theme.blockVariants && has(scene, theme, `block${n + 1}`)) n++;
  return n;
}
