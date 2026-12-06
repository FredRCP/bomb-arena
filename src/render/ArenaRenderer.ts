import { addCharacter, animateSprite, createSpriteView, hasSprites, isSpriteView } from './CharacterView';
import type { CharacterDef } from '../characters/characters';
import Phaser from 'phaser';
import { flightOffset, getCell, inwardDirection, ringCells, slideOffset } from '../core';
import type { Arena, BombState, FlameState, GameState, HazardsState, ItemState, PlayerState } from '../core';
import { iglooCells, iglooDoors, pyramidOrigin, pyramidWallCells, volcanoCells } from '../core';
import { PYRAMID_SIZE } from '../config/hazards';
import { COLORS } from './palette';
import { has, loadedBlockVariants, themeById, themeKey } from './theme';
import type { ThemeDef } from './theme';

// Aqui só se desenha o que o core já decidiu. Nenhuma regra do jogo mora neste arquivo.

/** Tamanho lógico de cada célula, em pixels. A tela inteira é depois escalada para caber na janela. */
export const TILE_SIZE = 64;

type Graphics = Phaser.GameObjects.Graphics;

function drawFloor(g: Graphics, x: number, y: number, col: number, row: number): void {
  g.fillStyle((col + row) % 2 === 0 ? COLORS.floorA : COLORS.floorB);
  g.fillRect(x, y, TILE_SIZE, TILE_SIZE);
}

function drawWall(g: Graphics, x: number, y: number): void {
  const s = TILE_SIZE;
  g.fillStyle(COLORS.wallShadow);
  g.fillRoundedRect(x + 3, y + 6, s - 6, s - 8, 10);
  g.fillStyle(COLORS.wallFace);
  g.fillRoundedRect(x + 3, y + 3, s - 6, s - 12, 10);
  g.fillStyle(COLORS.wallHighlight, 0.5);
  g.fillRoundedRect(x + 10, y + 9, s - 20, 8, 4);
}

function drawBlock(g: Graphics, x: number, y: number): void {
  const s = TILE_SIZE;
  g.fillStyle(COLORS.blockShadow);
  g.fillRoundedRect(x + 5, y + 8, s - 10, s - 11, 8);
  g.fillStyle(COLORS.blockFace);
  g.fillRoundedRect(x + 5, y + 5, s - 10, s - 14, 8);

  g.lineStyle(3, COLORS.blockLine, 1);
  g.strokeRoundedRect(x + 9, y + 9, s - 18, s - 22, 5);
  g.lineBetween(x + 9, y + 9, x + s - 9, y + s - 13);
  g.lineBetween(x + s - 9, y + 9, x + 9, y + s - 13);
}

/** Põe uma parede em imagem: base alinhada ao pé da célula, subindo um pouco para cima (visão de frente). */
function addWallImage(scene: Phaser.Scene, theme: ThemeDef, col: number, row: number, depth: number): Phaser.GameObjects.Image {
  const second = theme.wallVariant && has(scene, theme, 'wall2') && (col * 7 + row * 13) % 5 < 2;
  const image = scene.add.image((col + 0.5) * TILE_SIZE, (row + 1) * TILE_SIZE - 1, themeKey(theme, second ? 'wall2' : 'wall')).setOrigin(0.5, 1).setDepth(depth);
  image.setScale(theme.wallWidth / image.width);
  return image;
}

/** Onde fica o busto da esfinge (Egito): centro, base e largura, em pixels da arena. Usado também pelo brilho dos olhos. */
export function sphinxBustBox(cols: number): { cx: number; bottom: number; width: number } {
  return { cx: (Math.floor(cols / 2) + 0.5) * TILE_SIZE, bottom: TILE_SIZE - 1, width: 71 };
}

/**
 * Desenha o piso e as paredes fixas (nada disso muda durante a partida). Com imagens da fase, o piso vira um tabuleiro
 * de duas imagens e cada parede uma imagem; sem elas, o desenho provisório em código.
 */
export function drawArena(scene: Phaser.Scene, arena: Arena, themeId = 'classic', hazards?: HazardsState): Graphics {
  const theme = themeById(themeId);
  const g = scene.add.graphics();
  const floorFull = !!theme.floorFull && has(scene, theme, 'floorFull');
  const floorImages = !floorFull && theme.floors && has(scene, theme, 'floorA') && has(scene, theme, 'floorB');
  if (floorFull) scene.add.image(0, 0, themeKey(theme, 'floorFull')).setOrigin(0, 0).setDisplaySize(arena.cols * TILE_SIZE, arena.rows * TILE_SIZE).setDepth(0);
  const wallImages = theme.wall && has(scene, theme, 'wall');
  const pillarImages = !!theme.pillar && has(scene, theme, 'pillar');
  const sphinxOn = !!theme.sphinx && has(scene, theme, 'sphinx');
  const scrollOn = !!theme.scrolls && has(scene, theme, 'scroll');
  const frameKey = theme.frameImages ? `frame${arena.cols}` : '';
  const frameOn = !!frameKey && has(scene, theme, frameKey) && arena.rows === 13;
  const glyphs = theme.borderGlyphs ?? 0;
  const glyphImages = glyphs > 0 && has(scene, theme, 'glyph1');
  const pyramidOn = !!theme.pyramid && has(scene, theme, 'pyramid') && !!hazards?.tunnel;
  const iglooOn = !!theme.igloo && has(scene, theme, 'igloo') && !!hazards;
  const volcanoOn = !!theme.volcano && has(scene, theme, 'volcano') && !!hazards?.volcano;
  // Células que ficam sob uma imagem grande (pirâmide, iglu): a parede delas não é desenhada uma a uma.
  const pyramidAt = new Set([
    ...(pyramidOn ? pyramidWallCells(arena.cols, arena.rows) : []),
    ...(iglooOn ? iglooCells(arena.cols, arena.rows) : []),
    ...(volcanoOn ? volcanoCells(arena.cols, arena.rows) : []),
  ].map((c) => c.row * arena.cols + c.col));

  for (let row = 0; row < arena.rows; row++) {
    for (let col = 0; col < arena.cols; col++) {
      const x = col * TILE_SIZE;
      const y = row * TILE_SIZE;
      if (floorImages) scene.add.image(x + TILE_SIZE / 2, y + TILE_SIZE / 2, themeKey(theme, (col + row) % 2 === 0 ? 'floorA' : 'floorB')).setDisplaySize(TILE_SIZE, TILE_SIZE).setDepth(0);
      else if (!floorFull) drawFloor(g, x, y, col, row);
      if (getCell(arena, col, row) !== 'wall') continue;
      if (pyramidAt.has(row * arena.cols + col)) continue; // imagens grandes, desenhadas depois
      const inner = col > 0 && row > 0 && col < arena.cols - 1 && row < arena.rows - 1;
      if (frameOn && !inner) continue; // a moldura em imagem cobre o anel da borda
      if (!inner && glyphImages) {
        // Borda: a esfinge no bloco do meio da fileira de cima; no resto alternam pedra lisa, hieróglifo e pergaminho
        // (a variação só depende da posição).
        const pick = col * 5 + row * 11;
        const slot = (col + row) % 4; // 0 = hieróglifo, 2 = pergaminho, 1 e 3 = pedra lisa
        let key = themeKey(theme, 'wall');
        if (slot === 0 || !wallImages || theme.borderAllGlyphs) key = themeKey(theme, `glyph${1 + (pick % glyphs)}`);
        else if (slot === 2 && scrollOn) key = themeKey(theme, 'scroll');
        const image = scene.add.image((col + 0.5) * TILE_SIZE, (row + 1) * TILE_SIZE - 1, key).setOrigin(0.5, 1).setDepth(6);
        image.setScale(theme.wallWidth / image.width);
        continue;
      }
      // A parede em imagem é mais alta que a célula: fica na frente das chamas e das bombas (depth 6), para o fogo nunca cobri-la.
      if (pillarImages && inner) addPillarImage(scene, theme, col, row, 6);
      else if (wallImages) addWallImage(scene, theme, col, row, 6);
      else drawWall(g, x, y);
    }
  }

  if (frameOn) scene.add.image(0, 0, themeKey(theme, frameKey)).setOrigin(0, 0).setDepth(6.2);

  if (sphinxOn) {
    // Busto da esfinge no meio da borda de cima, maior que o bloco: a base cobre o bloco e a cabeça sobe um pouco para a faixa de cima da tela.
    const box = sphinxBustBox(arena.cols);
    const image = scene.add.image(box.cx, box.bottom, themeKey(theme, 'sphinx')).setOrigin(0.5, 1).setDepth(6.6);
    image.setScale(box.width / image.width);
    scene.data.set('sphinxImage', image); // a fúria da esfinge a deixa vermelha (SphinxView)
  }
  if (theme.frameFx) drawFrameFx(scene, arena);

  if (pyramidOn) {
    // Quadrado de PYRAMID_SIZE células, por cima dos jogadores: quem anda no túnel some enquanto passa por dentro.
    const o = pyramidOrigin(arena.cols, arena.rows);
    const size = PYRAMID_SIZE * TILE_SIZE;
    scene.add.image((o.col + PYRAMID_SIZE / 2) * TILE_SIZE, (o.row + PYRAMID_SIZE / 2) * TILE_SIZE, themeKey(theme, 'pyramid')).setDisplaySize(size, size).setDepth(10.5);
  }

  if (theme.island && has(scene, theme, 'island') && hazards?.tunnel) {
    // Templo no meio do abismo (3 x 3), por cima dos jogadores: quem passa pelo túnel some enquanto atravessa.
    const c = Math.floor(arena.cols / 2);
    const m = Math.floor(arena.rows / 2);
    scene.add.image(c * TILE_SIZE + TILE_SIZE / 2, m * TILE_SIZE + TILE_SIZE / 2, themeKey(theme, 'island')).setDisplaySize(3 * TILE_SIZE, 3 * TILE_SIZE).setDepth(10.5);
  }

  if (theme.deck && has(scene, theme, 'deck')) {
    // Convés de navio 5 x 5 no chão, no centro: só enfeite (os buracos deixam ver a areia).
    const c = Math.floor(arena.cols / 2);
    const m = Math.floor(arena.rows / 2);
    scene.add.image((c + 0.5) * TILE_SIZE, (m + 0.5) * TILE_SIZE, themeKey(theme, 'deck')).setDisplaySize(5 * TILE_SIZE, 5 * TILE_SIZE).setDepth(0.4);
  }

  if (iglooOn) {
    // Dois iglus iguais na lateral de cima, com a porta para baixo, centrados na coluna da porta (de onde sai a bola de neve).
    for (const { col } of iglooDoors(arena.cols, arena.rows)) {
      const image = scene.add.image((col + 0.5) * TILE_SIZE, 2 * TILE_SIZE + 10, themeKey(theme, 'igloo')).setOrigin(0.5, 1).setDepth(6);
      image.setScale(176 / image.width);
    }
  }

  if (theme.columns && has(scene, theme, 'column')) {
    // Colunas egípcias nos quatro cantos, com o dobro da altura de um bloco (por cima da borda).
    for (const [col, row] of [[0, 0], [arena.cols - 1, 0], [0, arena.rows - 1], [arena.cols - 1, arena.rows - 1]] as const) {
      const image = scene.add.image((col + 0.5) * TILE_SIZE, (row + 1) * TILE_SIZE - 1, themeKey(theme, 'column')).setOrigin(0.5, 1).setDepth(6.5);
      image.setScale((2 * TILE_SIZE) / image.height); // o dobro da altura de um bloco
    }
  }

  g.setDepth(0);
  return g;
}

/**
 * Efeito 3D da borda. A luz vem de cima e da esquerda: a borda de cima projeta a sombra mais longa sobre o piso,
 * a da esquerda uma média e as outras duas só um escurecimento leve (oclusão ambiente). A sombra é feita de faixas
 * finas cuja opacidade cai suavemente, e um friso claro na quina de dentro da borda de cima e da esquerda
 * (lado voltado para a luz) e um escuro embaixo e à direita completam o relevo.
 */
function drawFrameFx(scene: Phaser.Scene, arena: Arena): void {
  const g = scene.add.graphics().setDepth(0.6);
  const x0 = TILE_SIZE;
  const y0 = TILE_SIZE;
  const w = (arena.cols - 2) * TILE_SIZE;
  const h = (arena.rows - 2) * TILE_SIZE;
  const strip = 2;
  const edges = [
    { len: 40, peak: 0.6, side: 'top' },
    { len: 30, peak: 0.45, side: 'left' },
    { len: 20, peak: 0.3, side: 'bottom' },
    { len: 20, peak: 0.3, side: 'right' },
  ] as const;
  for (const e of edges) {
    for (let d = 0; d < e.len; d += strip) {
      const t = 1 - d / e.len;
      g.fillStyle(0x000000, e.peak * t * t);
      if (e.side === 'top') g.fillRect(x0, y0 + d, w, strip);
      else if (e.side === 'bottom') g.fillRect(x0, y0 + h - d - strip, w, strip);
      else if (e.side === 'left') g.fillRect(x0 + d, y0, strip, h);
      else g.fillRect(x0 + w - d - strip, y0, strip, h);
    }
  }
  // Frisos de relevo na quina interna da moldura.
  g.fillStyle(0xffffff, 0.22).fillRect(x0 - 3, y0 - 3, w + 6, 2).fillRect(x0 - 3, y0 - 3, 2, h + 6);
  g.fillStyle(0x000000, 0.35).fillRect(x0 - 3, y0 + h + 1, w + 6, 2).fillRect(x0 + w + 1, y0 - 3, 2, h + 6);
}

/** Pilar em imagem (a pirâmide do Egito): base na base da célula, subindo um pouco. */
function addPillarImage(scene: Phaser.Scene, theme: ThemeDef, col: number, row: number, depth: number): Phaser.GameObjects.Image {
  const image = scene.add.image((col + 0.5) * TILE_SIZE, (row + 1) * TILE_SIZE - 1, themeKey(theme, 'pillar')).setOrigin(0.5, 1).setDepth(depth);
  image.setScale((theme.pillarWidth ?? theme.wallWidth) / image.width);
  return image;
}

/** Camada dos blocos destrutíveis. Separada do piso porque blocos somem quando explodem. */
export interface BlocksView {
  scene: Phaser.Scene;
  theme: ThemeDef;
  g: Graphics;
  images: Map<number, Phaser.GameObjects.Image>;
  variants: number;
}

export function createBlocksView(scene: Phaser.Scene, arena: Arena, themeId = 'classic'): BlocksView {
  const g = scene.add.graphics();
  g.setDepth(1);
  const theme = themeById(themeId);
  const view: BlocksView = { scene, theme, g, images: new Map(), variants: loadedBlockVariants(scene, theme) };
  redrawBlocks(view, arena);
  return view;
}

/** Atualiza os blocos: desenha os que ainda existem no estado do core e tira os que sumiram. */
export function redrawBlocks(view: BlocksView, arena: Arena): void {
  view.g.clear();
  for (let row = 0; row < arena.rows; row++) {
    for (let col = 0; col < arena.cols; col++) {
      const index = row * arena.cols + col;
      const isBlock = getCell(arena, col, row) === 'block';
      const image = view.images.get(index);
      if (!isBlock) {
        if (image) {
          image.destroy();
          view.images.delete(index);
        }
      } else if (view.variants > 0) {
        if (!image) {
          // A variação depende só da posição (sem sorteio): o desenho é sempre o mesmo para a mesma célula.
          const variant = 1 + ((col * 7 + row * 13) % view.variants);
          const made = view.scene.add.image((col + 0.5) * TILE_SIZE, (row + 1) * TILE_SIZE - 1, themeKey(view.theme, `block${variant}`)).setOrigin(0.5, 1).setDepth(1);
          made.setScale(view.theme.blockWidth / made.width);
          view.images.set(index, made);
        }
      } else {
        drawBlock(view.g, col * TILE_SIZE, row * TILE_SIZE);
      }
    }
  }
}

/** Camada das paredes que fecham a arena na morte súbita (acima dos blocos e abaixo dos jogadores). */
export interface ClosedView {
  scene: Phaser.Scene;
  theme: ThemeDef;
  g: Graphics;
}

export function createClosedView(scene: Phaser.Scene, themeId = 'classic'): ClosedView {
  const g = scene.add.graphics();
  g.setDepth(8);
  return { scene, theme: themeById(themeId), g };
}

/** Desenha uma parede de morte súbita na célula. */
export function drawClosedWall(view: ClosedView, col: number, row: number): void {
  const x = col * TILE_SIZE;
  const y = row * TILE_SIZE;
  const { scene, theme, g } = view;
  if (theme.floorFull && has(scene, theme, 'floorFull')) {
    // o piso inteiro já está embaixo: nada a acrescentar
  } else if (theme.floors && has(scene, theme, 'floorA') && has(scene, theme, 'floorB')) {
    scene.add.image(x + TILE_SIZE / 2, y + TILE_SIZE / 2, themeKey(theme, (col + row) % 2 === 0 ? 'floorA' : 'floorB')).setDisplaySize(TILE_SIZE, TILE_SIZE).setDepth(7.5);
  } else {
    drawFloor(g, x, y, col, row);
  }
  if (theme.wall && has(scene, theme, 'wall')) addWallImage(scene, theme, col, row, 8);
  else drawWall(g, x, y);
}

/** Camada dos itens no chão (entre os blocos e as bombas). */
export function createItemsView(scene: Phaser.Scene): Graphics {
  const g = scene.add.graphics();
  g.setDepth(3);
  return g;
}

const ITEM_COLORS: Record<ItemState['kind'], number> = {
  bomb: COLORS.itemBomb,
  range: COLORS.itemRange,
  speed: COLORS.itemSpeed,
  kick: 0xf59f00,
  pierce: 0xe03131,
  remote: 0x9c36b5,
  throw: 0x0ca678,
  ghost: 0x868e96,
  invert: 0x7048e8,
  slow: 0x6b5b45,
  vest: 0x1c7ed6,
  hero: 0xf08c00,
};

/** Itens ruins ganham uma moldura vermelha para ninguém pegar sem querer. */
const BAD_KINDS: ReadonlyArray<ItemState['kind']> = ['invert', 'slow'];

/** Desenha um item: uma plaquinha clara com o símbolo do tipo, que "flutua" de leve. */
function drawItem(g: Graphics, item: ItemState, tick: number, icon: boolean): void {
  const cx = (item.col + 0.5) * TILE_SIZE;
  const cy = (item.row + 0.5) * TILE_SIZE + Math.sin(tick / 12 + item.col + item.row) * 2.5;

  g.fillStyle(COLORS.shadow, 0.22);
  g.fillEllipse(cx, cy + 22, 34, 9);
  if (!icon) {
    drawItemPlate(g, item.kind, cx, cy);
    return;
  }
  // Com ícone em imagem (ItemSprites.ts) só falta o aro vermelho dos itens ruins.
  if (BAD_KINDS.includes(item.kind)) {
    g.lineStyle(4, 0xe03131, 1);
    g.strokeCircle(cx, cy, 26);
  }
}

/** O símbolo de cada tipo de item (sem a plaquinha). Também usado pelos painéis laterais, para combinar com o que está no chão. */
export function drawItemSymbol(g: Graphics, kind: ItemState['kind'], cx: number, cy: number): void {
  const color = ITEM_COLORS[kind];
  g.fillStyle(color);
  g.lineStyle(4, color, 1);
  if (kind === 'bomb') {
    // bomba pequena com um "+"
    g.fillCircle(cx - 2, cy + 3, 9);
    g.lineBetween(cx + 6, cy - 8, cx + 6, cy - 2);
    g.lineBetween(cx + 3, cy - 5, cx + 9, cy - 5);
  } else if (kind === 'range') {
    // chama: gota apontada para cima
    g.fillTriangle(cx, cy - 13, cx - 9, cy + 4, cx + 9, cy + 4);
    g.fillCircle(cx, cy + 5, 9);
  } else if (kind === 'speed') {
    // raio
    g.fillTriangle(cx + 3, cy - 14, cx - 8, cy + 2, cx + 1, cy + 2);
    g.fillTriangle(cx - 3, cy + 14, cx + 8, cy - 2, cx - 1, cy - 2);
  } else if (kind === 'kick') {
    // bomba com uma seta empurrando
    g.fillCircle(cx + 5, cy + 2, 8);
    g.lineBetween(cx - 14, cy + 2, cx - 4, cy + 2);
    g.fillTriangle(cx - 4, cy - 5, cx - 4, cy + 9, cx + 1, cy + 2);
  } else if (kind === 'pierce') {
    // flecha atravessando um bloco
    g.fillRect(cx - 4, cy - 10, 8, 20);
    g.lineStyle(4, COLORS.itemPlate, 1);
    g.lineBetween(cx - 15, cy, cx + 12, cy);
    g.fillStyle(color);
    g.fillTriangle(cx + 15, cy, cx + 8, cy - 7, cx + 8, cy + 7);
  } else if (kind === 'remote') {
    // controle com botão: caixinha e um botão redondo claro
    g.fillRoundedRect(cx - 11, cy - 4, 22, 16, 4);
    g.fillStyle(COLORS.itemPlate);
    g.fillCircle(cx, cy + 4, 4);
    g.fillStyle(color);
    g.lineBetween(cx, cy - 4, cx, cy - 12);
    g.fillCircle(cx, cy - 13, 3);
  } else if (kind === 'throw') {
    // arco de arremesso com seta
    g.beginPath();
    g.arc(cx, cy + 8, 13, Math.PI * 1.1, Math.PI * 1.9, false);
    g.strokePath();
    g.fillCircle(cx - 12, cy + 4, 4);
    g.fillTriangle(cx + 14, cy + 6, cx + 6, cy + 3, cx + 12, cy - 3);
  } else if (kind === 'invert') {
    // setas trocadas: uma para cada lado, uma contra a outra
    g.lineBetween(cx - 12, cy - 6, cx + 8, cy - 6);
    g.fillTriangle(cx + 14, cy - 6, cx + 6, cy - 12, cx + 6, cy);
    g.lineBetween(cx + 12, cy + 7, cx - 8, cy + 7);
    g.fillTriangle(cx - 14, cy + 7, cx - 6, cy + 1, cx - 6, cy + 13);
  } else if (kind === 'slow') {
    // pedra: polígono irregular com uma seta para baixo
    g.fillPoints(
      [
        new Phaser.Math.Vector2(cx - 12, cy + 8),
        new Phaser.Math.Vector2(cx - 9, cy - 5),
        new Phaser.Math.Vector2(cx, cy - 11),
        new Phaser.Math.Vector2(cx + 10, cy - 4),
        new Phaser.Math.Vector2(cx + 12, cy + 8),
      ],
      true,
    );
    g.fillStyle(COLORS.itemPlate);
    g.fillRect(cx - 2, cy - 4, 4, 8);
    g.fillTriangle(cx - 6, cy + 4, cx + 6, cy + 4, cx, cy + 11);
  } else if (kind === 'vest') {
    // colete/escudo: brasão com uma faixa clara no meio
    g.fillPoints(
      [
        new Phaser.Math.Vector2(cx - 12, cy - 11),
        new Phaser.Math.Vector2(cx + 12, cy - 11),
        new Phaser.Math.Vector2(cx + 12, cy + 2),
        new Phaser.Math.Vector2(cx, cy + 14),
        new Phaser.Math.Vector2(cx - 12, cy + 2),
      ],
      true,
    );
    g.fillStyle(COLORS.itemPlate);
    g.fillRect(cx - 2.5, cy - 7, 5, 15);
    g.fillRect(cx - 8, cy - 3, 16, 5);
  } else if (kind === 'hero') {
    // estrela de cinco pontas
    const points: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 10; i++) {
      const radius = i % 2 === 0 ? 14 : 6;
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      points.push(new Phaser.Math.Vector2(cx + Math.cos(angle) * radius, cy + 1 + Math.sin(angle) * radius));
    }
    g.fillPoints(points, true);
  } else {
    // fantasma
    g.fillCircle(cx, cy - 3, 10);
    g.fillRect(cx - 10, cy - 3, 20, 13);
    g.fillStyle(COLORS.itemPlate);
    g.fillCircle(cx - 4, cy - 4, 2.5);
    g.fillCircle(cx + 4, cy - 4, 2.5);
    g.fillTriangle(cx - 10, cy + 10, cx - 5, cy + 10, cx - 7.5, cy + 5);
    g.fillTriangle(cx - 2.5, cy + 10, cx + 2.5, cy + 10, cx, cy + 5);
    g.fillTriangle(cx + 5, cy + 10, cx + 10, cy + 10, cx + 7.5, cy + 5);
  }
}

/** A plaquinha clara com o símbolo, no tamanho do item do chão (usada nos painéis laterais). */
export function drawItemPlate(g: Graphics, kind: ItemState['kind'], cx: number, cy: number): void {
  const color = BAD_KINDS.includes(kind) ? 0xe03131 : ITEM_COLORS[kind];
  g.fillStyle(color);
  g.fillRoundedRect(cx - 21, cy - 21, 42, 42, 11);
  g.fillStyle(COLORS.itemPlate);
  g.fillRoundedRect(cx - 17, cy - 17, 34, 34, 8);
  drawItemSymbol(g, kind, cx, cy);
}

/** Redesenha os itens que estão no chão. */
export function drawItems(g: Graphics, state: GameState, hasIcon: (kind: ItemState['kind']) => boolean = () => false): void {
  g.clear();
  for (const item of state.items) drawItem(g, item, state.tick, hasIcon(item.kind));
}

/** Camada de bombas e chamas, redesenhada do zero a cada passo (poucos objetos, custo desprezível). */
export function createEffectsView(scene: Phaser.Scene): Graphics {
  const g = scene.add.graphics();
  g.setDepth(5);
  return g;
}

/** Raio da bomba em pixels (a casa tem 64): 20 deixa a bomba com cerca de 70% da casa, sobrando espaço ao redor do boneco. */
const BOMB_RADIUS = 20;

function drawBomb(g: Graphics, bomb: BombState, tick: number, offset: { x: number; y: number } = { x: 0, y: 0 }, mine = false, lift = 0): void {
  const cx = (bomb.col + 0.5 + offset.x) * TILE_SIZE;
  const groundY = (bomb.row + 0.5 + offset.y) * TILE_SIZE;
  const cy = groundY - lift * TILE_SIZE;

  // A bomba "pulsa" e pulsa mais rápido quando falta pouco para explodir.
  const frozen = (bomb.frozenTicks ?? 0) > 0;
  const urgency = bomb.ticksLeft < 60 ? 3 : 1;
  const pulse = frozen ? 1 : 1 + 0.07 * Math.sin((tick / 7) * urgency);
  const r = BOMB_RADIUS * pulse;

  // A sombra fica no chão e encolhe com a altura do arco.
  g.fillStyle(COLORS.shadow, 0.25 * (1 - Math.min(0.6, lift / 2)));
  g.fillEllipse(cx, groundY + 20, 40 * (1 - Math.min(0.4, lift / 3)), 12);
  if (bomb.pierce || mine) {
    // perfurante: mina marítima (como o ícone do item): corpo azul-marinho com oito pontas
    const spike = 8;
    for (let k = 0; k < 8; k++) {
      const angle = (k * Math.PI) / 4 + Math.PI / 8;
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      const base = r - 3;
      const tip = r + 8;
      g.fillStyle(0x3b4468);
      g.fillTriangle(cx - uy * spike * 0.5 + ux * base, cy + 3 + ux * spike * 0.5 + uy * base, cx + uy * spike * 0.5 + ux * base, cy + 3 - ux * spike * 0.5 + uy * base, cx + ux * tip, cy + 3 + uy * tip);
      g.fillStyle(0x9aa6cf);
      g.fillCircle(cx + ux * (tip - 1), cy + 3 + uy * (tip - 1), 2.4);
    }
  }
  // Corpo com contorno grosso, rebordo escuro e o lado da luz (cima e esquerda) mais claro: efeito de volume.
  const bodyColor = frozen ? 0x7fc8e8 : mine ? 0x4a4f36 : bomb.pierce ? 0x232a45 : 0x1b1c22;
  g.fillStyle(frozen ? 0x2f5d7a : 0x08080c);
  g.fillCircle(cx, cy + 3, r + 3);
  g.fillStyle(bodyColor);
  g.fillCircle(cx, cy + 3, r);
  g.fillStyle(0xffffff, 0.09);
  g.fillCircle(cx - 3, cy, r - 4);
  if (bomb.remote) {
    // bomba-relógio: luz roxa piscando no meio
    g.fillStyle(tick % 30 < 15 ? 0xd0a0ff : 0x9c36b5);
    g.fillCircle(cx, cy + 5, 6);
  }
  // Brilhos do lado da luz: um oval grande e uma pinta embaixo dele.
  g.fillStyle(0xffffff, 0.92);
  g.fillEllipse(cx - 9, cy - 4, 9, 14);
  g.fillCircle(cx - 11, cy + 9, 3);

  if (frozen) {
    // Bomba congelada: casca de gelo azul-clara com brilho, cristais em volta e sem faísca (o pavio fica parado).
    const blink = (bomb.frozenTicks ?? 0) < 90 && tick % 16 < 8; // perto de descongelar, pisca
    g.fillStyle(blink ? 0xffd6a5 : 0xe6f9ff, 0.55);
    g.fillCircle(cx - 3, cy + 1, r - 6);
    g.lineStyle(2, 0xffffff, 0.85);
    g.lineBetween(cx - 12, cy - 2, cx - 2, cy + 8);
    g.lineBetween(cx + 2, cy - 10, cx + 12, cy + 2);
    g.lineStyle(3, 0xbdeeff, 0.95);
    g.strokeCircle(cx, cy + 3, r);
    for (let k = 0; k < 6; k++) {
      const angle = (k * Math.PI) / 3 + 0.3;
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      g.fillStyle(0xe6f9ff, 0.95);
      g.fillTriangle(cx + ux * (r - 2) - uy * 4, cy + 3 + uy * (r - 2) + ux * 4, cx + ux * (r - 2) + uy * 4, cy + 3 + uy * (r - 2) - ux * 4, cx + ux * (r + 9), cy + 3 + uy * (r + 9));
    }
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(cx - 8, cy - 6, 5);
    g.lineStyle(4, 0x6b7fa0, 1);
    g.lineBetween(cx + 6, cy - r + 6, cx + 14, cy - r - 4);
    g.fillStyle(0xbdeeff);
    g.fillCircle(cx + 15, cy - r - 6, 3);
    return;
  }

  if (mine) {
    // Mina marinha: corpo verde-oliva com ferrugem e uma luz vermelha piscando no topo (em vez do pavio).
    g.fillStyle(0x6b6f4a, 0.8).fillCircle(cx + 7, cy + 10, 5);
    g.fillStyle(0x33361f, 1).fillRect(cx - 4, cy - r - 4, 8, 8);
    g.fillStyle(tick % 24 < 12 ? 0xff3b3b : 0x7a1414, 1).fillCircle(cx, cy - r - 6, 5);
    return;
  }

  // Tampa (bico) na quina de cima à direita, pavio de corda e uma faísca em estrela que pisca.
  const ux = 0.6;
  const uy = -0.8; // direção do bico, para fora do corpo
  const bx = cx + ux * (r - 1);
  const by = cy + 3 + uy * (r - 1);
  const px = -uy;
  const py = ux;
  const quad = (len: number, half: number, color: number): void => {
    g.fillStyle(color);
    g.fillPoints([
      { x: bx - px * half, y: by - py * half },
      { x: bx + px * half, y: by + py * half },
      { x: bx + px * half + ux * len, y: by + py * half + uy * len },
      { x: bx - px * half + ux * len, y: by - py * half + uy * len },
    ], true);
  };
  quad(11, 9, 0x08080c);
  quad(9, 7, 0x2b2c35);
  quad(3, 7, 0x45464f);
  const tx = bx + ux * 11;
  const ty = by + uy * 11;
  const sx = tx + 6;
  const sy = ty - 9;
  g.lineStyle(5, 0x7a4a22, 1).lineBetween(tx, ty, sx, sy);
  g.lineStyle(3, 0xd9a066, 1).lineBetween(tx, ty, sx, sy);
  const big = tick % 8 < 4;
  const star = (outer: number, inner: number, color: number): void => {
    const pts: { x: number; y: number }[] = [];
    for (let k = 0; k < 12; k++) {
      const rad = k % 2 === 0 ? outer : inner;
      const a = (k * Math.PI) / 6 + 0.2;
      pts.push({ x: sx + 3 + Math.cos(a) * rad, y: sy - 2 + Math.sin(a) * rad });
    }
    g.fillStyle(color).fillPoints(pts, true);
  };
  star(big ? 12 : 9, big ? 5 : 4, 0xb3120f);
  star(big ? 8 : 6, 3.5, 0xffc107);
}

// ---------------------------------------------------------------------------------------------------------------
// Fogo. Cada célula em chamas é um "corpo" de fogo com o contorno ondulando (por isso parece chama, e não um
// quadrado) e quatro camadas de cor, de fora para dentro: vermelho, laranja, amarelo e um miolo quase branco.
// Entre duas células vizinhas em fogo, as bordas se alongam até a vizinha e o fogo vira uma faixa contínua.
// A ondulação depende da posição NO MAPA (e do tempo), não da célula: assim, as bordas de células vizinhas
// combinam e a emenda não aparece.
// ---------------------------------------------------------------------------------------------------------------

const FLAME_LAYERS = [
  { color: 0xd9480f, inset: 3, wobble: 6 },
  { color: 0xff8c1a, inset: 10, wobble: 5 },
  { color: 0xffd43b, inset: 21, wobble: 4 },
  { color: 0xfff9db, inset: 31, wobble: 3 },
] as const;

/** Ondulação suave, de -1 a 1, que muda com o lugar do mapa e com o tempo (o fogo "dança"). */
function fireNoise(wx: number, wy: number, tick: number): number {
  return 0.5 * Math.sin(wx * 0.17 + tick * 0.31 + Math.sin(wy * 0.09 + tick * 0.13) * 2) + 0.5 * Math.sin(wy * 0.15 - tick * 0.27 + wx * 0.06);
}

/** Contorno de uma camada do fogo de uma célula: pontos ao redor, ondulados, alongados para as vizinhas em fogo. */
function flameOutline(cx: number, cy: number, inset: number, wobble: number, tick: number, links: { right: boolean; left: boolean; down: boolean; up: boolean }): Phaser.Types.Math.Vector2Like[] {
  const h = TILE_SIZE / 2 - inset;
  const steps = 6;
  const raw: Array<[number, number]> = [];
  for (let i = 0; i < steps; i++) raw.push([-h + (2 * h * i) / steps, -h]); // em cima, da esquerda para a direita
  for (let i = 0; i < steps; i++) raw.push([h, -h + (2 * h * i) / steps]); // à direita, de cima para baixo
  for (let i = 0; i < steps; i++) raw.push([h - (2 * h * i) / steps, h]); // embaixo, da direita para a esquerda
  for (let i = 0; i < steps; i++) raw.push([-h, h - (2 * h * i) / steps]); // à esquerda, de baixo para cima
  const eps = 1e-6;
  return raw.map(([dx, dy]) => {
    let x = dx;
    let y = dy;
    // Alonga o lado que tem vizinha em fogo: o ponto vai até a borda correspondente da vizinha.
    if (links.right && dx >= h - eps) x += TILE_SIZE;
    if (links.left && dx <= -h + eps) x -= TILE_SIZE;
    if (links.down && dy >= h - eps) y += TILE_SIZE;
    if (links.up && dy <= -h + eps) y -= TILE_SIZE;
    // Ondula para fora (ou para dentro), na direção do ponto em relação ao centro da célula.
    const length = Math.hypot(dx, dy) || 1;
    const push = fireNoise(cx + x, cy + y, tick) * wobble;
    // O fogo nunca passa da célula (nem das vizinhas em fogo): senão a ondulação cobriria as paredes ao lado.
    const half = TILE_SIZE / 2;
    const px = Math.min(Math.max(x + (dx / length) * push, -half - (links.left ? TILE_SIZE : 0)), half + (links.right ? TILE_SIZE : 0));
    const py = Math.min(Math.max(y + (dy / length) * push, -half - (links.up ? TILE_SIZE : 0)), half + (links.down ? TILE_SIZE : 0));
    return { x: cx + px, y: cy + py };
  });
}

/** Desenha todas as chamas: primeiro todo o vermelho, depois o laranja, o amarelo e o miolo (para as camadas não se cruzarem). */
function drawFlames(g: Graphics, flames: readonly FlameState[], tick: number): void {
  if (flames.length === 0) return;
  const byCell = new Map<string, FlameState>();
  for (const flame of flames) byCell.set(`${flame.col},${flame.row}`, flame);
  const has = (col: number, row: number): boolean => byCell.has(`${col},${row}`);
  for (const layer of FLAME_LAYERS) {
    for (const flame of flames) {
      const cx = (flame.col + 0.5) * TILE_SIZE;
      const cy = (flame.row + 0.5) * TILE_SIZE;
      const links = { right: has(flame.col + 1, flame.row), left: has(flame.col - 1, flame.row), down: has(flame.col, flame.row + 1), up: has(flame.col, flame.row - 1) };
      // Esmaece no fim, para dar para ver que a chama está acabando.
      g.fillStyle(layer.color, Math.min(1, flame.ticksLeft / 10));
      g.fillPoints(flameOutline(cx, cy, layer.inset, layer.wobble, tick, links), true);
    }
  }
}

/** Desenha as chamas e as bombas do estado atual. */
export function drawEffects(g: Graphics, state: GameState, spriteFlames = false): void {
  g.clear();
  if (!spriteFlames) drawFlames(g, state.flames, state.tick);
  for (const bomb of state.bombs) {
    if (bomb.keg) continue; // o barril de pólvora é desenhado pela PiratesView
    if (state.hazards?.sea) continue; // no Fundo do Mar a SeaView desenha as minas
    const slide = slideOffset(state, bomb);
    const fly = flightOffset(bomb);
    drawBomb(g, bomb, state.tick, { x: slide.x + fly.x, y: slide.y + fly.y }, !!state.hazards?.currents, fly.lift);
  }
  // Em equipes, um anel fino na cor do time embaixo de cada jogador (azul = time 1, vermelho = time 2).
  const teamGame = state.players.some((a) => state.players.some((b) => b.id !== a.id && b.team === a.team));
  if (teamGame) {
    for (const player of state.players) {
      if (!player.alive || player.sideline !== null) continue;
      // Só quem tem aliado ganha anel (quem joga sem time fica sem).
      if (!state.players.some((other) => other.id !== player.id && other.team === player.team)) continue;
      g.lineStyle(4, player.team === 1 ? 0x4dabf7 : 0xff6b6b, 1);
      g.strokeCircle(player.x * TILE_SIZE, player.y * TILE_SIZE, 29);
    }
  }
  // Auras: colete = anel branco; super-herói = brilho dourado que pulsa (pisca nos últimos 2 segundos).
  for (const player of state.players) {
    if (!player.alive || player.sideline !== null) continue;
    const px = player.x * TILE_SIZE;
    const py = player.y * TILE_SIZE;
    if (player.heroTicks > 0 && (player.heroTicks > 120 || state.tick % 12 < 8)) {
      const pulse = 1 + Math.sin(state.tick / 6) * 0.08;
      g.fillStyle(0xffd43b, 0.28);
      g.fillCircle(px, py, 38 * pulse);
      g.lineStyle(3, 0xffd43b, 0.9);
      g.strokeCircle(px, py, 38 * pulse);
    }
    if (player.vest) {
      g.lineStyle(3, 0xffffff, 0.95);
      g.strokeCircle(px, py, 34);
    }
  }
}

/** Qualquer coisa que se move e se esconde (o desenho do jogador é um Container). */
type Movable = { setPosition(x: number, y: number): unknown; setVisible(value: boolean): unknown; setAlpha(value: number): unknown; setScale?(x: number, y?: number): unknown; setAngle?(degrees: number): unknown; getData?(key: string): unknown };

/** Hipnotizados pela Ceci balançam de um lado para o outro, todos no mesmo ritmo (a mesma fase para todos). */
export function hypnoSway(player: PlayerState, tick: number): number {
  return player.hypnotized ? Math.sin(tick * 0.12) * 9 : 0;
}

/** Onde cada desenho estava no passo anterior (para saber se o personagem sem corpo inteiro está andando). */
const lastSeen = new WeakMap<object, { x: number; y: number; lean: number }>();
/** Personagens que flutuam: andam sem quicar. */
const FLOATERS = new Set(['violeta', 'nimbo', 'magnetron', 'bolt']);
/** Personagens que gingam: balançam de um lado para o outro e sobem um pouco a cada passo, sem achatar. */
const WADDLERS = new Set(['musgo', 'fagulha']);
/** Personagens que se inclinam para o lado em que vão. */
const LEANERS = new Set(['violeta', 'magnetron', 'bolt']);

/** Posiciona o desenho do jogador conforme o estado do core (que usa unidades de célula). */
export function syncPlayerView(view: Movable, player: PlayerState, arena?: Arena, tick = 0, celebrate = false): void {
  // Quem foi eliminado e joga das laterais aparece sobre a casa do anel de borda, meio transparente.
  const ring = player.sideline !== null && arena ? ringCells(arena)[player.sideline] : undefined;
  if (ring) {
    view.setPosition((ring.col + 0.5) * TILE_SIZE, (ring.row + 0.5) * TILE_SIZE);
    view.setVisible(true);
    view.setAlpha(0.6);
    // Personagem de corpo inteiro: quem está nas laterais fica sempre em pé, olhando para a arena.
    if (isSpriteView(view)) animateSprite(view.scene, view, { x: ring.col, y: ring.row, facing: inwardDirection(arena!, player.sideline!), alive: true }, tick, 'idle');
    return;
  }
  view.setPosition(player.x * TILE_SIZE, player.y * TILE_SIZE);
  // Personagem de corpo inteiro: a pose (andando, bomba, vitória, derrota) vem do animateSprite, que também decide quando some.
  if (isSpriteView(view)) {
    view.setVisible(animateSprite(view.scene, view, player, tick, celebrate ? 'win' : 'play'));
    view.setAlpha(playerAlpha(player, tick));
    view.setAngle?.(hypnoSway(player, tick));
    return;
  }
  // Personagem de uma imagem só (Pipoca, Bolt, Tique...): sem poses de corpo inteiro, então andando ele quica, achata e balança
  // de leve (a imagem é a mesma para todas as direções); parado, volta ao normal.
  const before = lastSeen.get(view);
  const dxm = before ? player.x - before.x : 0;
  const dym = before ? player.y - before.y : 0;
  const moving = !!before && (Math.abs(dxm) > 0.002 || Math.abs(dym) > 0.002);
  const id = String(view.getData?.('faceCharacter') ?? '');
  // Inclinação: para o lado do movimento horizontal; parado ou subindo/descendo, volta ao centro aos poucos.
  const leanTarget = LEANERS.has(id) && moving && Math.abs(dxm) >= Math.abs(dym) ? Math.sign(dxm) * 9 : 0;
  const lean = (before?.lean ?? 0) + (leanTarget - (before?.lean ?? 0)) * 0.25;
  lastSeen.set(view, { x: player.x, y: player.y, lean });
  if (moving && player.alive && WADDLERS.has(id)) {
    const wave = Math.sin(tick * 0.3);
    view.setPosition(player.x * TILE_SIZE, player.y * TILE_SIZE - Math.abs(wave) * 3);
    view.setScale?.(1, 1);
    view.setAngle?.(wave * 7);
  } else if (moving && player.alive && !FLOATERS.has(id)) {
    const wave = Math.sin(tick * 0.45);
    view.setPosition(player.x * TILE_SIZE, player.y * TILE_SIZE - Math.abs(wave) * 5);
    view.setScale?.(1 - 0.05 * Math.abs(wave), 1 + 0.07 * Math.abs(wave));
    view.setAngle?.(wave * 5);
  } else {
    view.setScale?.(1, 1);
    view.setAngle?.((LEANERS.has(id) ? lean : 0) + hypnoSway(player, tick));
  }
  // Quem foi atingido some; o resultado da rodada aparece pela tela de resultado.
  view.setVisible(player.alive);
  // Fantasma (atravessando blocos): meio transparente. Recém-voltado à arena (proteção): pisca.
  view.setAlpha(playerAlpha(player, tick));
}

/**
 * Túnel (pirâmide e templo da ilha): a imagem do prédio fica acima dos jogadores, então quem entra sumiria já na porta.
 * Aqui o jogador passa para cima da imagem: aparece inteiro só na célula da porta (somem na metade de dentro dela)
 * e fica invisível em todo o resto do túnel.
 */
export function fadeInTunnel(view: { alpha: number; setAlpha(v: number): unknown; setDepth(v: number): unknown }, player: PlayerState, arena: Arena, tunnel: number[] | undefined): void {
  const col = Math.floor(player.x);
  const row = Math.floor(player.y);
  if (!tunnel || !tunnel.includes(row * arena.cols + col)) {
    view.setDepth(10);
    return;
  }
  // Portas = pontas do túnel (limites das colunas/linhas do túnel). Só ali o jogador aparece; dentro, some.
  let minC = Infinity;
  let maxC = -Infinity;
  let minR = Infinity;
  let maxR = -Infinity;
  for (const i of tunnel) {
    const c = i % arena.cols;
    const r = Math.floor(i / arena.cols);
    minC = Math.min(minC, c);
    maxC = Math.max(maxC, c);
    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);
  }
  let inward: number | null = null; // 0 = borda de fora da porta, 1 = borda de dentro
  if (col === minC) inward = player.x - col;
  else if (col === maxC) inward = col + 1 - player.x;
  else if (row === minR) inward = player.y - row;
  else if (row === maxR) inward = row + 1 - player.y;
  // A entrada desenhada tem ~0,57 célula de fundo: o jogador some logo depois de passar pelo arco, antes de pisar no telhado.
  const k = inward === null ? 0 : 1 - Math.min(1, Math.max(0, (inward - 0.1) / 0.35));
  view.setDepth(10.6);
  view.setAlpha(view.alpha * k);
}

/** Transparência do jogador: invisível (Violeta) quase some; escudo pisca; fantasma fica meio transparente. */
function playerAlpha(player: PlayerState, tick: number): number {
  if ((player.invisibleTicks ?? 0) > 0) return player.invisibleTicks! < 60 && tick % 8 < 4 ? 0.5 : 0.1;
  if ((player.frozenTicks ?? 0) > 0 && !player.stunned) return 0.6;
  if (player.shieldTicks > 0) return tick % 10 < 5 ? 0.35 : 1;
  return player.ghostTicks > 0 ? 0.5 : 1;
}

/** Cria o desenho do jogador (o personagem escolhido) já na posição correta. */
export function createPlayerView(scene: Phaser.Scene, player: PlayerState, character: CharacterDef): Phaser.GameObjects.Container {
  const view = hasSprites(scene, character) ? createSpriteView(scene, character, 0, 0) : addCharacter(scene, character, 0, 0, 27);
  view.setDepth(10);
  syncPlayerView(view, player);
  return view;
}
