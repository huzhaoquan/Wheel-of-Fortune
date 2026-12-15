import { BouncingCoin, CharacterRig, DustMote, SkillAnimStyle } from './animator';
import { audio } from './audio';
import {
  buildCuratedBoardKinds,
  ENEMIES,
  EQUIPMENTS,
  HEXES,
  INNER_RING_KINDS,
  MACHINE_TIERS,
  MACHINE_VARIANTS,
  TILE_DEFS
} from './data';
import { ACT_META, createDungeonMap, getNodeDisplayAccent, MAP_NODE_META } from './mapData';
import {
  drawArcadeControlFaceplate,
  drawArcadeKeySwitch,
  drawAtmosphericDepth,
  drawBacklitAcrylicTile,
  drawIrregularPlaque,
  drawLedDisplayWell,
  drawMapNodeSeal,
  drawParchmentMapScroll,
  drawPixelBar,
  drawTopCorniceBar
} from './pixelArt';
import {
  CoinToss,
  EnemyDef,
  EquipSlot,
  EquipmentDef,
  FloatingPopup,
  FlyingOrb,
  GamePhase,
  HexDef,
  HitBox,
  MachineVariantDef,
  MachineVariantId,
  MapNode,
  Particle,
  SpriteVfx,
  TileInstance,
  TileKind
} from './types';
import { CrispTextLayer } from './uiText';

const W = 768;
const H = 432;

// Full Close-Up Physical Cabinet Metrics (matches cabinet.png: 317x412)
const CAB_W = 317;
const CAB_H = 412;
const CAB_SCR_LX = 28;
const CAB_SCR_LY = 75;
const CAB_SCR_W = 224;
const CAB_SCR_H = 192;

// 16 Interlocking Backlit Acrylic Tiles (5x5 perimeter)
const TILE_W = 40;
const TILE_H = 33;
const TILE_STEP_X = 41;
const TILE_STEP_Y = 34;
const LOOP_LX = CAB_SCR_LX + Math.floor((CAB_SCR_W - (TILE_STEP_X * 4 + TILE_W)) / 2);
const LOOP_LY = CAB_SCR_LY + Math.floor((CAB_SCR_H - (TILE_STEP_Y * 4 + TILE_H)) / 2) + 2;

const OUTER_GRID_COORDS: Array<[number, number]> = [
  [0, 0], [1, 0], [2, 0], [3, 0], [4, 0],
  [4, 1], [4, 2], [4, 3],
  [4, 4], [3, 4], [2, 4], [1, 4], [0, 4],
  [0, 3], [0, 2], [0, 1]
];

const INNER_OFFSETS: Array<[number, number]> = [
  [-33, -46],
  [6, -46],
  [33, -12],
  [6, 22],
  [-33, 22],
  [-60, -12]
];
const INNER_TILE_W = 27;
const INNER_TILE_H = 24;

// Machine Room In-World Archway Pose vs Close-Up Focus Pose
const WORLD_CAB_CX = 392;
const WORLD_CAB_CY = 252;
const WORLD_CAB_SCALE = 0.48;

const ZOOM_CAB_CX = 392;
const ZOOM_CAB_CY = 226;
const ZOOM_CAB_SCALE = 0.96;

const FLOOR_Y = 362;
const HERO_MACHINE_X = 178;
const HERO_BATTLE_X = 246;
const ENEMY_BATTLE_X = 522;

interface BattleProjectile {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  arcH: number;
  color: string;
  size: number;
  iconKey?: string;
}

interface BattleBeam {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
  colorA: string;
  colorB: string;
  width: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  t: number;
  dur: number;
  rStart: number;
  rEnd: number;
  color: string;
  flatY?: boolean;
  pillar?: boolean;
}

export class CoinboundGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private text: CrispTextLayer;
  private sprites: Record<string, HTMLImageElement> = {};
  private time = 0;
  private lastTs = 0;

  private mouseX = -1;
  private mouseY = -1;
  private mouseDown = false;
  private hitBoxes: HitBox[] = [];
  private hoveredId: string | null = null;

  // Map & Progression State
  public phase: GamePhase = 'title';
  private mapNodes: MapNode[] = [];
  private currentNode: MapNode | null = null;
  private completedCount = 0;
  private mapPeek = false;
  private currentBattleIsElite = false;
  private currentBattleIsBoss = false;

  // Machine Room State (Themed Variants!)
  private machineFocused = false;
  private machineZoom = 0;
  private machineLv = 1;
  private machineVariant: MachineVariantDef = MACHINE_VARIANTS.classic;
  private gold = 6;
  private spinsLeft = 5;
  private maxSpinsPerVisit = 5;
  private slapsLeft = 1;
  private refreshesThisVisit = 0;
  private spinsThisVisit = 0;
  private nextMult = 1;
  private innerSpinsLeft = 0;
  private visitKindCounts: Partial<Record<TileKind, number>> = {};

  // Hero Stats (balanced for 3-Act progression!)
  private heroHp = 92;
  private heroMaxHp = 92;
  private heroAtk = 10;
  private heroCrit = 8;
  private heroArmor = 1;
  private heroShield = 0;
  private heroBurn = 0;
  private heroBattleThorns = 0;
  private heroEnergy = 0;
  private heroUltMult = 2.2;
  private visitBladeHits = 0;
  private ampSurpriseBonus = 0;

  // Enemy Runtime & Signature Active Skill State
  private enemyDef: EnemyDef = ENEMIES[0];
  private enemyHp = 68;
  private enemyMaxHp = 68;
  private enemyShield = 0;
  private enemyAtk = 11;
  private enemySkillCharge = 0;
  private goblinStolenGold = 0;
  private enemySkillBanner = '';
  private enemySkillBannerTimer = 0;

  // Surprise Banner (when probabilistic Train / Scatter triggers!)
  private surpriseBanner = '';
  private surpriseBannerColor = '#4aff7d';
  private surpriseBannerTimer = 0;

  // Animated Character Rigs
  private heroRig = new CharacterRig(HERO_MACHINE_X, FLOOR_Y, 1);
  private enemyRig = new CharacterRig(ENEMY_BATTLE_X, FLOOR_Y, -1);

  private battleIntroTimer = 0;
  private deathResolveTimer = 0;

  // Relics & Hexes
  private equipped: Partial<Record<EquipSlot, EquipmentDef>> = {};
  private shopOffers: EquipmentDef[] = [];
  private shopHealUsed = false;
  private hexes: HexDef[] = [];
  private hexChoices: HexDef[] = [];
  private hexFromAltar = false;

  // Turntable State
  private outerTiles: TileInstance[] = [];
  private innerTiles: TileInstance[] = [];
  private nextTileId = 1;
  private cursorOuter = 0;
  private cursorOuter2 = -1;
  private cursorInner = 0;
  private trailOuter: number[] = new Array(16).fill(0);
  private trailInner: number[] = new Array(6).fill(0);

  // Spin Physics
  private spinIsInner = false;
  private spinStepsRemaining = 0;
  private spinTotalSteps = 0;
  private spinTickTimer = 0;
  private slapWindowTimer = 0;
  private coinToss: CoinToss | null = null;
  private leverPull = 0;
  private buttonPressAnim: Record<string, number> = {};

  // Train / Resolve
  private trainQueue: number[] = [];
  private trainTimer = 0;
  private trainHeadIdx = -1;
  private pendingResolveTimer = 0;

  // Battle
  private battleSpeed = 1;
  private battleTurnTimer = 0;
  private battleHeroTurn = true;
  private ultFlash = 0;
  private hitStop = 0;

  // Juice, Ambient Dust & Bouncing Coins
  private camShake = 0;
  private shakeOffX = 0;
  private shakeOffY = 0;
  private cabShakeX = 0;
  private cabShakeY = 0;
  private cabShakeVel = 0;
  private smokeTimer = 0;
  private ultSparkTimer = 0;
  private statPulse = { atk: 0, shield: 0, hp: 0, gold: 0, energy: 0 };

  private popups: FloatingPopup[] = [];
  private particles: Particle[] = [];
  private orbs: FlyingOrb[] = [];
  private spriteVfx: SpriteVfx[] = [];
  private bouncingCoins: BouncingCoin[] = [];
  private dustMotes: DustMote[] = [];
  private battleProjectiles: BattleProjectile[] = [];
  private battleBeams: BattleBeam[] = [];
  private shockwaves: ShockwaveRing[] = [];
  private titleAttractCursor = 0;
  private titleAttractTimer = 0;

  constructor(gameCanvas: HTMLCanvasElement, textCanvas: HTMLCanvasElement) {
    this.canvas = gameCanvas;
    const ctx = gameCanvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
    this.text = new CrispTextLayer(textCanvas, W, H);

    this.loadAssets();
    this.initDustMotes();
    this.bindEvents();
    this.mapNodes = createDungeonMap();
    this.buildOuterTilesForVariant('classic');
    this.buildInnerTiles();
    this.rollShopOffers();

    requestAnimationFrame(this.loop);
  }

  private initDustMotes() {
    this.dustMotes = [];
    for (let i = 0; i < 20; i++) {
      this.dustMotes.push({
        x: Math.random() * W,
        y: 42 + Math.random() * 320,
        vx: (Math.random() - 0.5) * 6,
        vy: -3 - Math.random() * 5,
        size: Math.random() < 0.35 ? 2 : 1,
        alpha: 0.16 + Math.random() * 0.36,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  private loadAssets() {
    const keys = [
      'backdrop',
      'cabinet',
      'hero',
      'enemy_goblin',
      'enemy_mimic',
      'enemy_skeleton',
      'enemy_wraith',
      'enemy_boss',
      'icon_sword',
      'icon_greatsword',
      'icon_shield',
      'icon_potion',
      'icon_star',
      'icon_coin',
      'icon_amp',
      'icon_respin',
      'icon_mystery',
      'icon_jackpot',
      'eq_vamp',
      'eq_hammer',
      'eq_dagger',
      'eq_spiked',
      'eq_bulwark',
      'eq_magnet',
      'eq_fist',
      'eq_chip',
      'ui_shop',
      'ui_sfx_on',
      'ui_sfx_off',
      'ui_heart',
      'ui_map',
      'node_machine',
      'node_battle',
      'node_elite',
      'node_altar',
      'node_boss',
      'vfx_train_0',
      'vfx_train_1',
      'vfx_train_2',
      'vfx_train_3',
      'vfx_scatter_0',
      'vfx_scatter_1',
      'vfx_scatter_2',
      'vfx_scatter_3',
      'vfx_coin_0',
      'vfx_coin_1',
      'vfx_coin_2',
      'vfx_coin_3',
      'vfx_slash_0',
      'vfx_slash_1',
      'vfx_slash_2',
      'vfx_slash_3',
      'vfx_crit_0',
      'vfx_crit_1',
      'vfx_crit_2',
      'vfx_crit_3',
      'vfx_shield_0',
      'vfx_shield_1',
      'vfx_shield_2',
      'vfx_shield_3'
    ];
    for (const k of keys) {
      const img = new Image();
      img.src = `./assets/${k}.png`;
      this.sprites[k] = img;
    }
  }

  private bindEvents() {
    const toVirtual = (e: MouseEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * W,
        y: ((e.clientY - rect.top) / rect.height) * H
      };
    };

    this.canvas.addEventListener('mousemove', (e) => {
      const p = toVirtual(e);
      this.mouseX = p.x;
      this.mouseY = p.y;
    });

    this.canvas.addEventListener('mousedown', () => {
      this.mouseDown = true;
    });

    window.addEventListener('mouseup', () => {
      this.mouseDown = false;
    });

    this.canvas.addEventListener('mouseleave', () => {
      this.mouseX = -1;
      this.mouseY = -1;
      this.mouseDown = false;
    });

    this.canvas.addEventListener('click', (e) => {
      const p = toVirtual(e);
      this.mouseX = p.x;
      this.mouseY = p.y;
      for (let i = this.hitBoxes.length - 1; i >= 0; i--) {
        const hb = this.hitBoxes[i];
        if (p.x >= hb.x && p.x <= hb.x + hb.w && p.y >= hb.y && p.y <= hb.y + hb.h) {
          if (hb.onClick) {
            hb.onClick();
            break;
          }
        }
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        if (this.mapPeek) {
          this.mapPeek = false;
        } else if (this.machineFocused && this.phase === 'machine') {
          this.machineFocused = false;
        }
        return;
      }
      if (e.key === 'm' || e.key === 'M') {
        if (this.phase !== 'title' && this.phase !== 'map' && this.phase !== 'victory' && this.phase !== 'defeat') {
          this.mapPeek = !this.mapPeek;
        }
        return;
      }
      if (this.mapPeek) return;

      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (this.phase === 'title') {
          this.startNewRun();
          return;
        }
        if (e.code === 'Enter') return;
        if (this.phase === 'slap_window' || (this.phase === 'spinning' && this.spinStepsRemaining <= 6)) {
          this.triggerSlap();
        } else if (this.phase === 'machine') {
          if (!this.machineFocused) {
            if (this.spinsLeft > 0 || this.innerSpinsLeft > 0) {
              this.machineFocused = true;
              audio.playRefresh();
            } else {
              this.returnToMap();
            }
          } else if (this.spinsLeft > 0 || this.innerSpinsLeft > 0) {
            this.startSpin();
          } else {
            this.returnToMap();
          }
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (this.phase === 'machine' && this.machineFocused) this.refreshBoard();
      }
    });
  }

  // ---------- Cabinet Transform ----------
  private getCabinetTransform() {
    const z = this.machineZoom;
    const ease = z < 0.5 ? 2 * z * z : 1 - Math.pow(-2 * z + 2, 2) / 2;
    const scale = WORLD_CAB_SCALE + (ZOOM_CAB_SCALE - WORLD_CAB_SCALE) * ease;
    const cx = WORLD_CAB_CX + (ZOOM_CAB_CX - WORLD_CAB_CX) * ease;
    const cy = WORLD_CAB_CY + (ZOOM_CAB_CY - WORLD_CAB_CY) * ease;
    const x = cx - (CAB_W * scale) / 2;
    const y = cy - (CAB_H * scale) / 2;
    return { x, y, cx, cy, scale, ease };
  }

  private cabLocalToWorld(lx: number, ly: number) {
    const tf = this.getCabinetTransform();
    return {
      x: tf.x + lx * tf.scale + this.cabShakeX,
      y: tf.y + ly * tf.scale + this.cabShakeY
    };
  }

  private getOuterTileLocal(i: number) {
    const [gx, gy] = OUTER_GRID_COORDS[i];
    return {
      x: LOOP_LX + gx * TILE_STEP_X,
      y: LOOP_LY + gy * TILE_STEP_Y,
      w: TILE_W,
      h: TILE_H
    };
  }

  private getInnerTileLocal(i: number) {
    const cx = CAB_SCR_LX + CAB_SCR_W / 2;
    const cy = CAB_SCR_LY + CAB_SCR_H / 2;
    const [ox, oy] = INNER_OFFSETS[i];
    return {
      x: cx + ox,
      y: cy + oy,
      w: INNER_TILE_W,
      h: INNER_TILE_H
    };
  }

  // ---------- Map & Node Flow ----------
  private getAvailableNodeIds(): Set<string> {
    if (!this.currentNode) return new Set(['c0_0']);
    return new Set(this.currentNode.nextIds);
  }

  private startNewRun() {
    this.mapNodes = createDungeonMap();
    this.currentNode = null;
    this.completedCount = 0;
    this.mapPeek = false;

    this.machineLv = 1;
    this.machineVariant = MACHINE_VARIANTS.classic;
    this.gold = 6;
    this.heroMaxHp = 92;
    this.heroHp = 92;
    this.heroAtk = 10;
    this.heroCrit = 8;
    this.heroArmor = 1;
    this.heroShield = 0;
    this.heroBurn = 0;
    this.heroBattleThorns = 0;
    this.heroEnergy = 0;
    this.heroUltMult = 2.2;
    this.equipped = {};
    this.hexes = [];
    this.hexChoices = [];
    this.nextMult = 1;
    this.ampSurpriseBonus = 0;
    this.innerSpinsLeft = 0;
    this.machineFocused = false;
    this.machineZoom = 0;
    this.spriteVfx = [];
    this.bouncingCoins = [];
    this.popups = [];
    this.particles = [];
    this.orbs = [];
    this.battleProjectiles = [];
    this.battleBeams = [];
    this.shockwaves = [];
    this.buildOuterTilesForVariant('classic');
    this.buildInnerTiles();
    this.rollShopOffers();

    this.phase = 'map';
    audio.playCoinToss();
  }

  private enterMapNode(node: MapNode) {
    node.visited = true;
    this.currentNode = node;
    this.completedCount++;
    this.mapPeek = false;

    switch (node.type) {
      case 'machine':
        this.enterMachineRoom(node.machineVariant ?? 'classic');
        break;
      case 'battle':
        this.enterBattleRoom(node.enemyIdx ?? 0, false, false);
        break;
      case 'elite':
        this.enterBattleRoom(node.enemyIdx ?? 2, true, false);
        break;
      case 'boss':
        this.enterBattleRoom(4, false, true);
        break;
      case 'shop':
        this.enterShopRoom();
        break;
      case 'altar':
        this.enterHexAltar(true);
        break;
    }
  }

  private enterMachineRoom(variantId: MachineVariantId) {
    this.machineVariant = MACHINE_VARIANTS[variantId];
    this.buildOuterTilesForVariant(variantId);
    this.heroRig.reset(HERO_MACHINE_X, FLOOR_Y);
    this.machineFocused = false;
    this.machineZoom = 0;
    this.maxSpinsPerVisit =
      4 + (this.hasHex('h_pocket') ? 1 : 0) + (this.machineVariant.extraSpins ?? 0);
    this.spinsLeft = this.maxSpinsPerVisit;
    this.slapsLeft = 1 + (this.hasHex('h_slap') ? 1 : 0) + this.getEquipBonus('extraSlap');
    this.refreshesThisVisit = 0;
    this.spinsThisVisit = 0;
    this.visitBladeHits = 0;
    this.visitKindCounts = {};
    this.innerSpinsLeft = 0;
    this.nextMult = 1;
    this.ampSurpriseBonus = 0;
    this.phase = 'machine';
    audio.playRefresh();
  }

  private enterBattleRoom(enemyIdx: number, isElite: boolean, isBoss: boolean) {
    this.currentBattleIsElite = isElite;
    this.currentBattleIsBoss = isBoss;
    const base = ENEMIES[Math.min(ENEMIES.length - 1, enemyIdx)];
    const col = this.currentNode?.col ?? 1;

    // Smooth 3-Act scaling calibrated to our curated 16-tile + probabilistic Inner Ring curve!
    let hpMult = 1;
    let atkMult = 1;
    let extraArmor = 0;
    let shieldMult = 1;
    if (!isBoss) {
      const actHp = col <= 1 ? 1.0 : col <= 3 ? 1.3 : col <= 6 ? 1.58 : 2.05;
      const actAtk = col <= 1 ? 1.0 : col <= 3 ? 1.2 : col <= 6 ? 1.38 : 1.6;
      hpMult = actHp * (isElite ? 1.14 : 1.0);
      atkMult = actAtk * (isElite ? 1.1 : 1.0);
      if (col >= 7) {
        extraArmor = 1;
        shieldMult = 1.35;
      }
    }

    this.enemyDef = {
      ...base,
      maxHp: Math.round(base.maxHp * hpMult),
      atk: Math.round(base.atk * atkMult),
      armor: base.armor + extraArmor,
      startShield: base.startShield ? Math.round(base.startShield * shieldMult) : 0,
      bounty: base.bounty + (isElite ? 5 : 0)
    };

    this.enemyMaxHp = this.enemyDef.maxHp;
    this.enemyHp = this.enemyDef.maxHp;
    this.enemyShield = this.enemyDef.startShield ?? 0;
    this.enemyAtk = this.enemyDef.atk;
    this.enemySkillCharge = isBoss ? 1 : 0;
    this.battleProjectiles = [];
    this.battleBeams = [];
    this.shockwaves = [];
    this.goblinStolenGold = 0;
    this.enemySkillBanner = '';
    this.enemySkillBannerTimer = 0;
    this.deathResolveTimer = 0;

    this.heroShield += this.getEquipBonus('startShield');
    if (this.hasHex('h_shield_atk') && this.heroShield > 0) {
      const bonus = Math.round(this.heroShield * 0.4);
      this.heroAtk += bonus;
      this.addPopup(HERO_BATTLE_X, FLOOR_Y - 114, `重盾冲击 +${bonus}攻`, '#8ecae6', 1.15);
    }

    this.heroRig.reset(HERO_BATTLE_X - 40, FLOOR_Y);
    this.enemyRig.reset(ENEMY_BATTLE_X + 40, FLOOR_Y);
    this.heroRig.homeX = HERO_BATTLE_X;
    this.enemyRig.homeX = ENEMY_BATTLE_X;
    this.spawnFloorDust(HERO_BATTLE_X, FLOOR_Y, 8);
    this.spawnFloorDust(ENEMY_BATTLE_X, FLOOR_Y, 8);

    this.phase = 'battle';
    this.battleHeroTurn = true;
    this.battleIntroTimer = 0.42;
    this.battleTurnTimer = 0.22;
  }

  private enterShopRoom() {
    this.rollShopOffers();
    this.shopHealUsed = false;
    this.phase = 'shop';
    audio.playRefresh();
  }

  private enterHexAltar(fromAltar = false) {
    this.hexFromAltar = fromAltar;
    const owned = new Set(this.hexes.map((h) => h.id));
    const pool = HEXES.filter((h) => !owned.has(h.id));
    this.hexChoices = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
    this.phase = 'hex_pick';
    audio.playInnerPortal();
  }

  private returnToMap() {
    this.machineFocused = false;
    this.machineZoom = 0;
    this.mapPeek = false;
    this.phase = 'map';
    audio.playRefresh();
  }

  // ---------- Helpers ----------
  private hasHex(id: string): boolean {
    return this.hexes.some((h) => h.id === id);
  }

  private getEquipBonus<K extends keyof EquipmentDef>(key: K): number {
    let sum = 0;
    for (const eq of Object.values(this.equipped)) {
      if (eq && typeof eq[key] === 'number') sum += eq[key] as number;
    }
    return sum;
  }

  private getSurpriseChance(): number {
    const base = 0.18 + (this.machineLv - 1) * 0.025;
    const variantBonus = this.machineVariant.surpriseBonus;
    const hexBonus = this.hasHex('h_train_gold') ? 0.1 : 0;
    const eqBonus = this.getEquipBonus('extraTrainCars') > 0 ? 0.08 : 0;
    return Math.min(0.65, base + variantBonus + hexBonus + eqBonus + this.ampSurpriseBonus);
  }

  private buildOuterTilesForVariant(variantId: MachineVariantId) {
    const kinds = buildCuratedBoardKinds(this.machineLv, variantId);
    this.outerTiles = kinds.map((kind) => ({
      id: this.nextTileId++,
      kind,
      isInner: false,
      flash: 0,
      bounce: 0,
      flipAnim: 0,
      triggeredCount: 0
    }));
  }

  private buildInnerTiles() {
    this.innerTiles = INNER_RING_KINDS.map((kind) => ({
      id: this.nextTileId++,
      kind,
      isInner: true,
      flash: 0,
      bounce: 0,
      flipAnim: 0,
      triggeredCount: 0
    }));
  }

  private rollShopOffers() {
    const ownedIds = new Set(Object.values(this.equipped).map((e) => e?.id));
    const pool = EQUIPMENTS.filter((e) => !ownedIds.has(e.id));
    this.shopOffers = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
  }

  private getRefreshCost(): number {
    if (this.hasHex('h_free_refresh') && this.refreshesThisVisit < 2) return 0;
    const discount = this.hasHex('h_discount') ? 2 : 0;
    return Math.max(1, 3 - discount);
  }

  private spawnSpriteVfx(
    prefix: string,
    x: number,
    y: number,
    size: number,
    fps = 16,
    flipX = false
  ) {
    this.spriteVfx.push({
      prefix,
      x,
      y,
      size,
      frame: 0,
      totalFrames: 4,
      fps,
      timer: 0,
      flipX
    });
  }

  private spawnFloorDust(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 32,
        y: y - Math.random() * 4,
        vx: (Math.random() - 0.5) * 55,
        vy: -14 - Math.random() * 26,
        size: Math.random() < 0.5 ? 3 : 2,
        color: Math.random() < 0.5 ? '#756150' : '#a69079',
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
        gravity: 40
      });
    }
  }

  // ---------- Machine Actions ----------
  private startSpin() {
    if (this.phase !== 'machine' || this.mapPeek) return;
    const usingInner = this.innerSpinsLeft > 0;
    if (!usingInner && this.spinsLeft <= 0) return;

    this.machineFocused = true;
    this.buttonPressAnim['spin'] = 0.22;

    if (usingInner) {
      this.innerSpinsLeft--;
    } else {
      this.spinsLeft--;
      this.spinsThisVisit++;
    }

    const gps = this.getEquipBonus('goldPerSpin');
    if (gps > 0) {
      this.gold += gps;
      this.statPulse.gold = 1;
    }

    const slotPt = this.cabLocalToWorld(248, 308);
    this.coinToss = {
      sx: 300,
      sy: 24,
      tx: slotPt.x,
      ty: slotPt.y,
      t: 0,
      duration: 0.28
    };
    this.leverPull = 1;
    audio.playCoinToss();

    this.spinIsInner = usingInner;
    const len = usingInner ? 6 : 16;
    const randTarget = Math.floor(Math.random() * len);
    const cur = usingInner ? this.cursorInner : this.cursorOuter;
    const dist = (randTarget - cur + len) % len;
    this.spinTotalSteps = 2 * len + (dist === 0 ? len : dist);
    this.spinStepsRemaining = this.spinTotalSteps;
    this.spinTickTimer = 0.14;

    if (!usingInner && this.hasHex('h_twin_orb')) {
      this.cursorOuter2 = (this.cursorOuter + 8) % 16;
    } else {
      this.cursorOuter2 = -1;
    }

    this.phase = 'spinning';
  }

  private triggerSlap() {
    if (this.slapsLeft <= 0) return;
    if (this.phase !== 'slap_window' && !(this.phase === 'spinning' && this.spinStepsRemaining <= 5)) {
      return;
    }

    this.slapsLeft--;
    this.buttonPressAnim['slap'] = 0.22;
    audio.playSlap();
    this.cabShakeVel = 11;
    this.camShake = 5;
    const topCenter = this.cabLocalToWorld(140, 80);
    this.spawnSparks(topCenter.x, topCenter.y, '#ffd15c', 20);

    if (this.phase === 'spinning') {
      this.spinStepsRemaining += 1;
      this.addPopup(topCenter.x, topCenter.y - 10, '啪! 震动 +1格', '#ffe078', 1.15);
      return;
    }

    if (this.spinIsInner) {
      this.cursorInner = (this.cursorInner + 1) % 6;
      const loc = this.getInnerTileLocal(this.cursorInner);
      const p = this.cabLocalToWorld(loc.x + loc.w / 2, loc.y + loc.h / 2);
      this.spawnSpriteVfx('vfx_scatter', p.x, p.y, 44, 18);
    } else {
      this.cursorOuter = (this.cursorOuter + 1) % 16;
      if (this.cursorOuter2 >= 0) this.cursorOuter2 = (this.cursorOuter2 + 15) % 16;
      const loc = this.getOuterTileLocal(this.cursorOuter);
      const p = this.cabLocalToWorld(loc.x + loc.w / 2, loc.y + loc.h / 2);
      this.spawnSparks(p.x, p.y, '#ffd15c', 16);
    }

    if (this.getEquipBonus('extraSlap') > 0) {
      this.heroAtk += 2;
      this.statPulse.atk = 1;
      this.heroRig.playPowerup('#f5b83d');
      this.addPopup(this.heroRig.x, this.heroRig.y - 110, '+2 攻', '#f5b83d', 1.0);
    }

    this.addPopup(topCenter.x, topCenter.y + 8, '啪! 挪移 +1格', '#ffe078', 1.2);
    this.slapWindowTimer = 0.5;
  }

  private refreshBoard() {
    if (this.phase !== 'machine' || this.mapPeek) return;
    const cost = this.getRefreshCost();
    const btnPos = this.cabLocalToWorld(52, 278);
    if (this.gold < cost) {
      this.addPopup(btnPos.x, btnPos.y - 18, `需要 ${cost}G`, '#ff5c5c', 1.0);
      return;
    }
    this.buttonPressAnim['refresh'] = 0.22;
    this.gold -= cost;
    this.refreshesThisVisit++;
    this.statPulse.gold = 1;
    audio.playRefresh();

    const kinds = buildCuratedBoardKinds(this.machineLv, this.machineVariant.id);
    for (let i = 0; i < 16; i++) {
      this.outerTiles[i].kind = kinds[i];
      this.outerTiles[i].flipAnim = 1;
    }
  }

  private upgradeMachine() {
    if (this.phase !== 'machine' || this.mapPeek || this.machineLv >= 5) return;
    const tier = MACHINE_TIERS[this.machineLv - 1];
    const btnPos = this.cabLocalToWorld(108, 286);
    if (this.gold < tier.upgradeCost) {
      this.addPopup(btnPos.x, btnPos.y - 18, `需要 ${tier.upgradeCost}G`, '#ff5c5c', 1.0);
      return;
    }
    this.buttonPressAnim['upgrade'] = 0.22;
    this.gold -= tier.upgradeCost;
    this.machineLv++;
    this.statPulse.gold = 1;
    audio.playUpgrade();
    this.camShake = 4;
    const scrMid = this.cabLocalToWorld(CAB_SCR_LX + CAB_SCR_W / 2, CAB_SCR_LY + CAB_SCR_H / 2);
    this.spawnSpriteVfx('vfx_crit', scrMid.x, scrMid.y, 88, 14);
    this.shockwaves.push({
      x: scrMid.x,
      y: scrMid.y,
      t: 0,
      dur: 0.45,
      rStart: 18,
      rEnd: 112,
      color: '#e8c474'
    });
    const kinds = buildCuratedBoardKinds(this.machineLv, this.machineVariant.id);
    for (let i = 0; i < 16; i++) {
      this.outerTiles[i].kind = kinds[i];
      this.outerTiles[i].flipAnim = 1;
    }
    this.addPopup(scrMid.x, scrMid.y - 60, `机台升级 Lv.${this.machineLv}!`, '#ffd55a', 1.25);
  }

  // ---------- Shop Actions ----------
  private buyEquipment(idx: number) {
    if (this.phase !== 'shop') return;
    const eq = this.shopOffers[idx];
    if (!eq) return;
    if (this.gold < eq.cost) {
      this.addPopup(W / 2, 290, `需要 ${eq.cost}G`, '#ff5c5c', 1.0);
      return;
    }
    this.gold -= eq.cost;
    this.statPulse.gold = 1;
    this.equipItem(eq);
    audio.playUpgrade();
    this.addPopup(W / 2, 110, `已装备【${eq.name}】`, eq.accent, 1.2);

    const ownedIds = new Set(Object.values(this.equipped).map((e) => e?.id));
    const pool = EQUIPMENTS.filter((e) => !ownedIds.has(e.id) && !this.shopOffers.some((s) => s.id === e.id));
    if (pool.length > 0) {
      this.shopOffers[idx] = pool[Math.floor(Math.random() * pool.length)];
    } else {
      this.shopOffers.splice(idx, 1);
    }
  }

  private equipItem(eq: EquipmentDef) {
    const prev = this.equipped[eq.slot];
    if (prev) {
      if (prev.atkBonus) this.heroAtk -= prev.atkBonus;
      if (prev.critBonus) this.heroCrit -= prev.critBonus;
      if (prev.armorBonus) this.heroArmor -= prev.armorBonus;
    }
    this.equipped[eq.slot] = eq;
    if (eq.atkBonus) this.heroAtk += eq.atkBonus;
    if (eq.critBonus) this.heroCrit += eq.critBonus;
    if (eq.armorBonus) this.heroArmor += eq.armorBonus;
  }

  private buyCampfireHeal() {
    if (this.phase !== 'shop' || this.shopHealUsed) return;
    const cost = 5;
    if (this.gold < cost) {
      this.addPopup(W / 2, 310, '需要 5G', '#ff5c5c', 1.0);
      return;
    }
    this.gold -= cost;
    this.shopHealUsed = true;
    const heal = 38;
    this.heroHp = Math.min(this.heroMaxHp, this.heroHp + heal);
    this.statPulse.hp = 1;
    this.statPulse.gold = 1;
    audio.playLand('amp');
    this.addPopup(W / 2, 110, `生命回复 +${heal}!`, '#57eb95', 1.2);
  }

  private rerollShop() {
    if (this.phase !== 'shop') return;
    if (this.gold < 2) {
      this.addPopup(W / 2, 320, '需要 2G', '#ff5c5c', 1.0);
      return;
    }
    this.gold -= 2;
    this.statPulse.gold = 1;
    audio.playRefresh();
    this.rollShopOffers();
  }

  // ---------- Spin Resolution + Probabilistic Surprise Procs & Mystery '?' ----------
  private resolveLandedSpin() {
    this.phase = 'resolving';

    if (this.spinIsInner) {
      const tile = this.innerTiles[this.cursorInner];
      const mult = this.computeSpinMultiplier(true);
      this.applyTileReward(tile, mult, true);
      if (tile.kind !== 'amp') {
        this.nextMult = 1;
        this.ampSurpriseBonus = 0;
      }
      this.pendingResolveTimer = 0.55;
      return;
    }

    const primary = this.outerTiles[this.cursorOuter];
    const mult = this.computeSpinMultiplier(false);
    const baseMult = this.machineVariant.allMult ?? 1;
    const bonusTiles: TileInstance[] = [];
    if (this.cursorOuter2 >= 0 && this.cursorOuter2 !== this.cursorOuter) {
      bonusTiles.push(this.outerTiles[this.cursorOuter2]);
    }

    if (this.spinsThisVisit === 1 && this.hasHex('h_twolight')) {
      const bonusIdx = (this.cursorOuter + 3 + Math.floor(Math.random() * 10)) % 16;
      bonusTiles.push(this.outerTiles[bonusIdx]);
    }

    let triggeredTrain = this.applyTileReward(primary, mult, false);
    for (const t of bonusTiles) {
      const didTrain = this.applyTileReward(t, baseMult, false, true);
      if (didTrain) triggeredTrain = true;
    }

    const allTiles = [primary, ...bonusTiles];
    const hitSword = allTiles.some((t) => t.kind === 'sword' || t.kind === 'greatsword');
    if (!hitSword && this.hasHex('h_spark')) {
      this.heroAtk += 1;
      this.statPulse.atk = 1;
      this.heroRig.playPowerup('#f5cb42');
      this.addPopup(this.heroRig.x, this.heroRig.y - 108, '+1 攻', '#f5cb42', 0.95);
    }

    // UNIFIED PROBABILISTIC LUCKY EVENT ENGINE:
    // Inner Ring (内圈狂欢), Express Train (蒸汽列车), or Star Scatter (仙女散花) can erupt on ANY spin!
    if (
      !triggeredTrain &&
      primary.kind !== 'mystery' &&
      Math.random() < this.getSurpriseChance()
    ) {
      triggeredTrain = this.triggerSurpriseEvent(this.cursorOuter, baseMult);
    }

    if (!allTiles.some((t) => t.kind === 'amp')) {
      this.nextMult = 1;
      this.ampSurpriseBonus = 0;
    }

    if (!triggeredTrain) {
      this.pendingResolveTimer = 0.52;
    }
  }

  private computeSpinMultiplier(isInner: boolean): number {
    let m = this.nextMult * (this.machineVariant.allMult ?? 1);
    if (!isInner && this.spinsLeft === 0 && this.hasHex('h_allin')) m *= 2;
    if (isInner && this.hasHex('h_inner_king')) m *= 1.3;
    return m;
  }

  private launchTrainFrom(startIdx: number, length: number, bannerText: string) {
    this.trainQueue = [];
    for (let i = 1; i <= length; i++) {
      this.trainQueue.push((startIdx + i) % 16);
    }
    this.trainTimer = 0.2;
    this.trainHeadIdx = startIdx;
    this.camShake = 5;
    audio.playLand('luck');
    this.surpriseBanner = bannerText;
    this.surpriseBannerColor = '#4aff7d';
    this.surpriseBannerTimer = 1.6;
  }

  private triggerSurpriseEvent(originIdx: number, baseMult: number): boolean {
    const roll = Math.random();
    if (roll < 0.35) {
      // 1. PROBABILISTIC INNER RING AWAKENING (内圈狂欢)!
      const innerCount =
        (this.hasHex('h_inner_king') ? 3 : 2) + this.getEquipBonus('extraInnerSpins');
      this.innerSpinsLeft += innerCount;
      audio.playInnerPortal();
      this.camShake = 4.5;
      this.cabShakeVel = 5;
      const mid = this.cabLocalToWorld(CAB_SCR_LX + CAB_SCR_W / 2, CAB_SCR_LY + CAB_SCR_H / 2);
      this.spawnSpriteVfx('vfx_scatter', mid.x, mid.y, 78, 14);
      this.shockwaves.push({
        x: mid.x,
        y: mid.y,
        t: 0,
        dur: 0.55,
        rStart: 16,
        rEnd: 96,
        color: '#6bd998'
      });
      for (const it of this.innerTiles) {
        it.flipAnim = 1;
        it.flash = 0.85;
      }
      this.surpriseBanner = `幸运事件 · 内圈狂欢 开启 ×${innerCount} 转`;
      this.surpriseBannerColor = '#8ce0aa';
      this.surpriseBannerTimer = 1.65;
      return false;
    } else if (roll < 0.75) {
      // 2. EXPRESS TRAIN (蒸汽列车)!
      const len = 3 + this.getEquipBonus('extraTrainCars');
      this.launchTrainFrom(originIdx, len, `幸运事件 · 蒸汽列车 ×${len}`);
      return true;
    } else {
      // 3. STAR SCATTER (仙女散花): 3 golden energy bolts burst from center core to 3 outer tiles!
      audio.playLand('luck');
      this.camShake = 4;
      this.cabShakeVel = 4;
      this.surpriseBanner = '幸运事件 · 仙女散花 3灯';
      this.surpriseBannerColor = '#e6c268';
      this.surpriseBannerTimer = 1.5;
      const mid = this.cabLocalToWorld(CAB_SCR_LX + CAB_SCR_W / 2, CAB_SCR_LY + CAB_SCR_H / 2);
      const used = new Set<number>([originIdx]);
      for (let k = 0; k < 3; k++) {
        let idx = Math.floor(Math.random() * 16);
        while (used.has(idx)) idx = (idx + 1) % 16;
        used.add(idx);
        const t = this.outerTiles[idx];
        const loc = this.getOuterTileLocal(idx);
        const wp = this.cabLocalToWorld(loc.x + loc.w / 2, loc.y + loc.h / 2);
        this.battleBeams.push({
          sx: mid.x,
          sy: mid.y,
          tx: wp.x,
          ty: wp.y,
          t: 0,
          dur: 0.34,
          colorA: '#e8c474',
          colorB: '#fff2bd',
          width: 4
        });
        this.spawnSpriteVfx('vfx_scatter', wp.x, wp.y, 48, 15);
        this.applyTileReward(t, baseMult, false, true);
      }
      return false;
    }
  }

  private resolveMysteryTile(tile: TileInstance, wp: { x: number; y: number }, isInner: boolean): boolean {
    audio.playInnerPortal();
    this.spawnSpriteVfx('vfx_scatter', wp.x, wp.y, 58, 15);
    const roll = Math.random();

    if (roll < 0.25) {
      // 1. Coin Fountain!
      const g = (isInner ? 14 : 9) + this.machineLv * 2;
      this.gold += g;
      this.statPulse.gold = 1;
      const trayPt = this.cabLocalToWorld(145, 375);
      for (let k = 0; k < 7; k++) {
        this.bouncingCoins.push({
          x: trayPt.x + (Math.random() - 0.5) * 38,
          y: trayPt.y - 6,
          vx: (Math.random() - 0.5) * 110,
          vy: -80 - Math.random() * 70,
          floorY: trayPt.y + 12,
          life: 0,
          collectDelay: 0.34 + k * 0.04,
          collected: false
        });
      }
      this.surpriseBanner = `？神秘奇遇 · 古币喷泉 +${g}G！`;
      this.surpriseBannerColor = '#ffd24d';
      this.surpriseBannerTimer = 1.45;
      return false;
    } else if (roll < 0.45) {
      // 2. Gambler's Blood Pact!
      const hpCost = Math.min(this.heroHp - 1, 6);
      this.heroHp -= hpCost;
      const atkBonus = isInner ? 6 : 4;
      this.heroAtk += atkBonus;
      this.heroCrit = Math.min(75, this.heroCrit + 6);
      this.statPulse.atk = 1;
      this.heroRig.playPowerup('#d946ef');
      this.surpriseBanner = `？恶魔血契 · -${hpCost}血 换 +${atkBonus}攻 +6%暴！`;
      this.surpriseBannerColor = '#e085ff';
      this.surpriseBannerTimer = 1.55;
      return false;
    } else if (roll < 0.65) {
      // 3. Free Equipment Drop (or Big Shield+Gold if full)
      const emptySlots = (['weapon', 'armor', 'mod'] as EquipSlot[]).filter((s) => !this.equipped[s]);
      if (emptySlots.length > 0) {
        const slot = emptySlots[Math.floor(Math.random() * emptySlots.length)];
        const cands = EQUIPMENTS.filter((e) => e.slot === slot);
        const gift = cands[Math.floor(Math.random() * cands.length)];
        this.equipItem(gift);
        this.heroRig.playPowerup(gift.accent);
        this.surpriseBanner = `？黑市暗箱 · 免费获赠【${gift.name}】！`;
        this.surpriseBannerColor = gift.accent;
        this.surpriseBannerTimer = 1.6;
      } else {
        this.gold += 10;
        this.heroShield += 16;
        this.statPulse.gold = 1;
        this.statPulse.shield = 1;
        this.surpriseBanner = '？神秘宝箱 · +10G +16护盾！';
        this.surpriseBannerColor = '#8ecae6';
        this.surpriseBannerTimer = 1.45;
      }
      return false;
    } else if (roll < 0.84) {
      // 4. Surge Respin + Multiplier!
      if (isInner) this.innerSpinsLeft += 1;
      else this.spinsLeft += 2;
      this.nextMult = Math.min(4, this.nextMult * 2);
      this.surpriseBanner = isInner ? '？时空回溯 · +1 内圈转且下转 ×2！' : '？时空回溯 · +2 免费转且下转 ×2！';
      this.surpriseBannerColor = '#5ce6a0';
      this.surpriseBannerTimer = 1.5;
      return false;
    } else if (!isInner) {
      // 5. Ghost Express Train!
      const idx = this.outerTiles.indexOf(tile);
      const len = 4 + this.getEquipBonus('extraTrainCars');
      this.launchTrainFrom(idx, len, `？幽灵直通车 · ${len}节超级列车！`);
      return true;
    } else {
      // Inner fallback: huge Ult Charge + Gold
      this.heroEnergy = 100;
      this.gold += 12;
      this.statPulse.energy = 1;
      this.statPulse.gold = 1;
      this.surpriseBanner = '？奥术觉醒 · 大招瞬间满能 +12G！';
      this.surpriseBannerColor = '#ffe078';
      this.surpriseBannerTimer = 1.5;
      return false;
    }
  }

  private applyTileReward(
    tile: TileInstance,
    mult: number,
    isInner: boolean,
    fromBonus = false
  ): boolean {
    tile.flash = 1;
    tile.bounce = fromBonus ? 4.5 : 6;
    tile.triggeredCount++;
    const def = TILE_DEFS[tile.kind];
    const loc = isInner
      ? this.getInnerTileLocal(this.innerTiles.indexOf(tile))
      : this.getOuterTileLocal(this.outerTiles.indexOf(tile));
    const wp = this.cabLocalToWorld(loc.x + loc.w / 2, loc.y + loc.h / 2);

    // Tactile landing punch: expanding accent halo ring + crisp sparks + subtle cabinet recoil
    if (!fromBonus) {
      this.hitStop = isInner ? 0.05 : 0.036;
      this.cabShakeVel = Math.max(this.cabShakeVel, isInner ? 4.2 : 2.6);
      audio.playLand(tile.kind === 'greatsword' || tile.kind === 'mystery' || isInner ? 'amp' : 'sword');
    }
    this.shockwaves.push({
      x: wp.x,
      y: wp.y,
      t: 0,
      dur: 0.34,
      rStart: 8,
      rEnd: isInner ? 42 : 34,
      color: def.accent
    });
    this.spawnSparks(wp.x, wp.y, def.accent, fromBonus ? 7 : 12);

    this.visitKindCounts[tile.kind] = (this.visitKindCounts[tile.kind] ?? 0) + 1;
    if (this.visitKindCounts[tile.kind] === 3 && this.hasHex('h_triple')) {
      this.heroAtk += 6;
      this.gold += 10;
      this.statPulse.atk = 1;
      this.statPulse.gold = 1;
      this.heroRig.playPowerup('#ff70a6');
      const mid = this.cabLocalToWorld(CAB_SCR_LX + CAB_SCR_W / 2, CAB_SCR_LY + CAB_SCR_H / 2);
      this.spawnSpriteVfx('vfx_crit', mid.x, mid.y, 82, 14);
      this.addPopup(mid.x, mid.y - 70, '大三元 +6攻 +10G!', '#ff70a6', 1.2);
      audio.playUpgrade();
    }

    const lv = this.machineLv;
    const innerScale = isInner ? 1.6 : 1;
    const totalMult = mult * innerScale;
    const hx = this.heroRig.x;
    const hy = this.heroRig.y - 54;
    const atkMod = this.machineVariant.atkMult ?? 1;
    const defMod = this.machineVariant.defHealMult ?? 1;
    const goldMod = this.machineVariant.goldMult ?? 1;

    switch (tile.kind) {
      case 'sword': {
        this.visitBladeHits++;
        const comboBonus = this.visitBladeHits >= 2 ? 2 : 0;
        const base = 2 + Math.floor((lv - 1) * 0.55);
        const gain = Math.round(base * totalMult * atkMod) + comboBonus;
        this.flyOrb(wp.x, wp.y, hx, hy, def.accent, def.iconKey, () => {
          this.heroAtk += gain;
          this.statPulse.atk = 1;
          this.heroRig.playPowerup(def.accent);
          this.addPopup(
            hx,
            hy - 58,
            comboBonus > 0 ? `连锋 +${gain} 攻!` : `+${gain} 攻`,
            comboBonus > 0 ? '#ffe078' : def.accent,
            comboBonus > 0 ? 1.25 : 1.15
          );
        });
        return false;
      }
      case 'greatsword': {
        this.visitBladeHits++;
        const comboBonus = this.visitBladeHits >= 2 ? 2 : 0;
        const atkGain = Math.round((3 + Math.floor((lv - 1) * 0.75)) * totalMult * atkMod) + comboBonus;
        const critGain = Math.round((3 + Math.floor((lv - 1) * 0.4)) * totalMult);
        const burnGain = isInner ? 7 : 4;
        this.flyOrb(wp.x, wp.y, hx, hy, def.accent, def.iconKey, () => {
          this.heroAtk += atkGain;
          this.heroCrit = Math.min(75, this.heroCrit + critGain);
          this.heroBurn += burnGain;
          this.statPulse.atk = 1;
          this.heroRig.playPowerup('#ff7d47');
          this.addPopup(hx, hy - 60, `+${atkGain}攻 +${burnGain}灼烧!`, '#ff7d47', 1.2);
        });
        return false;
      }
      case 'shield': {
        const sh = Math.round((11 + (lv - 1) * 3) * totalMult * defMod);
        const arm = isInner ? 2 : 1;
        const thGain = isInner ? 7 : 4;
        this.flyOrb(wp.x, wp.y, hx, hy, def.accent, def.iconKey, () => {
          this.heroShield += sh;
          this.heroArmor += arm;
          this.heroBattleThorns += thGain;
          this.statPulse.shield = 1;
          this.heroRig.playPowerup('#8ecae6');
          this.spawnSpriteVfx('vfx_shield', hx, hy, 64, 18);
          this.addPopup(hx, hy - 58, `+${sh}盾 +${thGain}反伤!`, '#8ecae6', 1.2);
        });
        return false;
      }
      case 'potion': {
        const heal = Math.round((14 + (lv - 1) * 3) * totalMult * defMod);
        const mhp = Math.round(4 * totalMult);
        this.flyOrb(wp.x, wp.y, hx, hy, def.accent, def.iconKey, () => {
          this.heroMaxHp += mhp;
          const before = this.heroHp;
          const totalHeal = heal + mhp;
          this.heroHp = Math.min(this.heroMaxHp, this.heroHp + totalHeal);
          const overheal = Math.max(0, before + totalHeal - this.heroMaxHp);
          if (overheal > 0) {
            this.heroShield += overheal;
            this.statPulse.shield = 1;
          }
          this.statPulse.hp = 1;
          this.heroRig.playPowerup('#57eb95');
          this.addPopup(
            hx,
            hy - 58,
            overheal > 0 ? `+${heal}血 溢疗转${overheal}盾!` : `+${heal} 血 +${mhp}上限`,
            overheal > 0 ? '#78ffbe' : '#57eb95',
            1.18
          );
        });
        return false;
      }
      case 'star': {
        const ch = Math.round((isInner ? 70 : 40) * mult);
        const ult = Math.round((isInner ? 22 : 12) * mult) / 100;
        this.flyOrb(wp.x, wp.y, 240, 16, def.accent, def.iconKey, () => {
          const wasFull = this.heroEnergy >= 100;
          this.heroEnergy = Math.min(100, this.heroEnergy + ch);
          this.heroUltMult = Math.min(3.8, this.heroUltMult + ult);
          if (wasFull) {
            const aGain = isInner ? 5 : 3;
            const cGain = isInner ? 10 : 6;
            this.heroAtk += aGain;
            this.heroCrit = Math.min(75, this.heroCrit + cGain);
            this.statPulse.atk = 1;
          }
          this.statPulse.energy = 1;
          this.heroRig.playPowerup('#f5cb42');
          this.addPopup(
            hx,
            hy - 58,
            wasFull ? `星能溢流 +${isInner ? 5 : 3}攻 +${isInner ? 10 : 6}%暴!` : `大招蓄能 +${ch}%`,
            '#ffe078',
            1.2
          );
        });
        return false;
      }
      case 'coin': {
        const interest = Math.min(6, Math.floor(this.gold / 8)) * (isInner ? 2 : 1);
        const g = Math.round((4 + (lv - 1) * 2) * totalMult * goldMod) + interest;
        const trayPt = this.cabLocalToWorld(145, 375);
        const spawnCount = Math.min(6, Math.max(3, Math.ceil(g / 2)));
        for (let k = 0; k < spawnCount; k++) {
          this.bouncingCoins.push({
            x: trayPt.x + (Math.random() - 0.5) * 36,
            y: trayPt.y - 6,
            vx: (Math.random() - 0.5) * 90,
            vy: -70 - Math.random() * 60,
            floorY: trayPt.y + 12,
            life: 0,
            collectDelay: 0.32 + k * 0.04,
            collected: false
          });
        }
        this.gold += g;
        this.statPulse.gold = 1;
        this.addPopup(wp.x, wp.y - 10, interest > 0 ? `+${g}G (含复利+${interest})` : `+${g}G`, '#ffd24d', 1.2);
        return false;
      }
      case 'amp': {
        const factor = isInner ? 3 : 2;
        this.nextMult = Math.min(4, this.nextMult * factor);
        this.ampSurpriseBonus = 0.22;
        this.addPopup(wp.x, wp.y - 10, `下转 ×${this.nextMult} · 幸运+22%!`, '#ff9f43', 1.22);
        return false;
      }
      case 'respin': {
        const addSpins = 1;
        this.slapsLeft += 1;
        if (isInner) {
          this.innerSpinsLeft += addSpins;
        } else {
          this.spinsLeft += addSpins;
          this.gold += 2;
          this.statPulse.gold = 1;
        }
        this.addPopup(wp.x, wp.y - 10, `免费 +1转 · +1拍机!`, '#5ce6a0', 1.2);
        return false;
      }
      case 'mystery': {
        if (fromBonus) {
          this.gold += 6;
          this.heroAtk += 2;
          this.statPulse.gold = 1;
          this.statPulse.atk = 1;
          this.addPopup(wp.x, wp.y - 10, '？秘宝 +2攻 +6G', '#c77dff', 1.15);
          return false;
        }
        return this.resolveMysteryTile(tile, wp, isInner);
      }
    }
  }

  // ---------- Auto-Battle with Active Enemy Signature Skills ----------
  private stepBattleTurn() {
    if (this.battleHeroTurn) {
      const isUlt = this.heroEnergy >= 100;
      const isCrit = isUlt || Math.random() * 100 < this.heroCrit;
      let rawDmg = this.heroAtk;

      if (isUlt) {
        this.heroEnergy = 0;
        rawDmg = Math.round(rawDmg * this.heroUltMult);
        this.ultFlash = 1;
        audio.playUlt();
      } else {
        if (isCrit) rawDmg = Math.round(rawDmg * 1.75);
        this.heroEnergy = Math.min(100, this.heroEnergy + 30);
        this.statPulse.energy = 0.8;
      }

      this.heroRig.playAttack(
        this.enemyRig.homeX,
        this.battleSpeed,
        () => {
          if (!isUlt) audio.playSlash(isCrit);
          this.camShake = isUlt ? 8 : isCrit ? 5 : 2.5;
          this.hitStop = isUlt ? 0.09 : isCrit ? 0.05 : 0.028;

          const ex = this.enemyRig.x;
          const ey = this.enemyRig.y - 48;
          this.spawnSpriteVfx('vfx_slash', ex - 10, ey, isUlt ? 112 : 84, 20);
          if (isCrit || isUlt) {
            this.spawnSpriteVfx('vfx_crit', ex, ey, isUlt ? 116 : 82, 16);
          }
          if (isUlt) {
            this.spawnSpriteVfx('vfx_slash', ex + 8, ey - 8, 102, 18, true);
            this.shockwaves.push({
              x: ex,
              y: FLOOR_Y - 4,
              t: 0,
              dur: 0.42,
              rStart: 14,
              rEnd: 92,
              color: '#e6c268',
              flatY: true
            });
          } else if (isCrit) {
            this.shockwaves.push({
              x: ex,
              y: ey,
              t: 0,
              dur: 0.24,
              rStart: 10,
              rEnd: 42,
              color: '#d97852'
            });
          }
          this.spawnSparks(ex, ey, isUlt ? '#ffe078' : isCrit ? '#ff6b4a' : '#f0e2c8', isUlt ? 24 : 12);

          const dmgAfterArmor = Math.max(1, rawDmg - this.enemyDef.armor);
          let hpDmg = dmgAfterArmor;
          if (this.enemyShield > 0) {
            const absorbed = Math.min(this.enemyShield, hpDmg);
            this.enemyShield -= absorbed;
            hpDmg -= absorbed;
            if (absorbed > 0) {
              this.spawnSpriteVfx('vfx_shield', ex - 16, ey, 68, 18);
              this.addPopup(ex, ey - 32, `格挡 ${absorbed}`, '#9db4c0', 1.0);
            }
          }
          this.enemyHp = Math.max(0, this.enemyHp - hpDmg);

          // Burning Blade true damage ignite (from Greatsword tile!)
          if (this.heroBurn > 0 && this.enemyHp > 0) {
            this.enemyHp = Math.max(0, this.enemyHp - this.heroBurn);
            this.spawnSparks(ex, ey - 8, '#ff7b29', 10);
            this.addPopup(ex + 18, ey - 62, `🔥灼烧 -${this.heroBurn}`, '#ff8a3d', 1.05);
          }

          if (this.enemyHp <= 0) {
            this.enemyRig.playDeath();
            this.handleEnemyKilled();
          } else {
            this.enemyRig.playHurt(isCrit || isUlt);
          }

          if (hpDmg > 0) {
            this.addPopup(
              ex,
              ey - 44,
              isUlt ? `深渊斩 -${hpDmg}!!` : isCrit ? `暴击 -${hpDmg}!` : `-${hpDmg}`,
              isUlt ? '#ffe078' : isCrit ? '#ff5959' : '#fff0db',
              isUlt ? 1.45 : isCrit ? 1.25 : 1.1
            );
          }

          const ls = this.getEquipBonus('lifestealPct');
          if (ls > 0 && hpDmg > 0) {
            const heal = Math.max(1, Math.round(hpDmg * ls));
            this.heroHp = Math.min(this.heroMaxHp, this.heroHp + heal);
            this.addPopup(this.heroRig.x, this.heroRig.y - 98, `+${heal}`, '#57eb95', 1.0);
          }

          if (this.enemyDef.thorns && this.enemyHp > 0) {
            this.damageHero(this.enemyDef.thorns, false);
          }
        },
        isUlt
      );

      this.battleHeroTurn = false;
      this.battleTurnTimer = (isUlt ? 0.92 : 0.66) / this.battleSpeed;
    } else {
      if (this.enemyHp <= 0) return;
      this.enemySkillCharge++;
      const triggerSkill = this.enemySkillCharge >= this.enemyDef.skillCooldown;
      const applyPlayerThorns = () => {
        const pThorns = this.getEquipBonus('thorns') + this.heroBattleThorns;
        if (pThorns > 0 && this.heroHp > 0 && this.enemyHp > 0) {
          this.enemyHp = Math.max(0, this.enemyHp - pThorns);
          this.shockwaves.push({
            x: this.heroRig.x,
            y: this.heroRig.y - 48,
            t: 0,
            dur: 0.28,
            rStart: 12,
            rEnd: 52,
            color: '#7bdff2'
          });
          this.addPopup(this.enemyRig.x, this.enemyRig.y - 84, `棘盾反伤 -${pThorns}`, '#7bdff2', 1.05);
          if (this.enemyHp <= 0) {
            this.enemyRig.playDeath();
            this.handleEnemyKilled();
          } else {
            this.enemyRig.playHurt(false);
          }
        }
      };

      if (triggerSkill) {
        this.enemySkillCharge = 0;
        this.enemySkillBanner = `⚡ ${this.enemyDef.name} · 【${this.enemyDef.skillName}】`;
        this.enemySkillBannerTimer = 1.35 / this.battleSpeed;
        audio.playInnerPortal();
        this.launchChoreographedEnemySkill(applyPlayerThorns);
        this.battleHeroTurn = true;
        this.battleTurnTimer = 1.08 / this.battleSpeed;
      } else {
        this.enemyRig.playAttack(
          this.heroRig.homeX,
          this.battleSpeed,
          () => {
            this.damageHero(this.enemyAtk, false);
            applyPlayerThorns();
          },
          false
        );
        this.battleHeroTurn = true;
        this.battleTurnTimer = 0.68 / this.battleSpeed;
      }
    }
  }

  private launchChoreographedEnemySkill(onAfterHit: () => void) {
    const styleMap: Record<EnemyDef['skillId'], SkillAnimStyle> = {
      double_steal: 'goblin_double',
      acid_shell: 'mimic_acid',
      shield_slam: 'sentinel_slam',
      soul_drain: 'wraith_drain',
      furnace_overload: 'boss_overload'
    };
    const style = styleMap[this.enemyDef.skillId];

    this.enemyRig.playSkill(style, this.heroRig.homeX, this.battleSpeed, {
      onCharge: () => {
        const ex = this.enemyRig.x;
        const ey = this.enemyRig.y - 48;
        if (style === 'mimic_acid') {
          this.spawnSparks(ex, ey, '#57eb95', 14);
        } else if (style === 'sentinel_slam') {
          this.enemyShield += 16;
          audio.playBlock();
          this.spawnSpriteVfx('vfx_shield', ex - 8, ey, 84, 16);
          this.shockwaves.push({
            x: ex,
            y: ey,
            t: 0,
            dur: 0.42,
            rStart: 18,
            rEnd: 68,
            color: '#7be8ff'
          });
          this.addPopup(ex, ey - 58, '黄铜加固 +16盾!', '#8ecae6', 1.15);
        } else if (style === 'wraith_drain') {
          this.shockwaves.push({
            x: ex,
            y: ey - 24,
            t: 0,
            dur: 0.45,
            rStart: 12,
            rEnd: 64,
            color: '#c77dff'
          });
        } else if (style === 'boss_overload') {
          this.enemyAtk += 5;
          this.camShake = 6;
          this.spawnSparks(ex, ey - 26, '#ff6b35', 26);
          this.shockwaves.push({
            x: ex,
            y: ey,
            t: 0,
            dur: 0.45,
            rStart: 20,
            rEnd: 92,
            color: '#ff6b35'
          });
          this.addPopup(ex, ey - 72, '🔥熔炉过载 +5攻!', '#ff7043', 1.3);
        }
      },
      onHit1: () => {
        const ex = this.enemyRig.x;
        const ey = this.enemyRig.y - 48;
        const hx = this.heroRig.x;
        const hy = this.heroRig.y - 48;

        if (style === 'goblin_double') {
          const hitDmg = Math.max(3, Math.round(this.enemyAtk * 0.72));
          this.damageHero(hitDmg, false);
        } else if (style === 'mimic_acid') {
          for (let k = 0; k < 3; k++) {
            this.battleProjectiles.push({
              sx: ex - 10,
              sy: ey - 6,
              tx: hx + (k - 1) * 14,
              ty: hy + (k - 1) * 8,
              t: -k * 0.04,
              dur: 0.26,
              arcH: 34 + k * 14,
              color: '#57eb95',
              size: 6
            });
          }
          this.enemyShield += 14;
          this.shockwaves.push({
            x: ex,
            y: ey,
            t: 0,
            dur: 0.55,
            rStart: 18,
            rEnd: 62,
            color: '#57eb95'
          });
          this.spawnSpriteVfx('vfx_scatter', hx, hy, 74, 16);
          this.addPopup(ex, ey - 54, '毒液护壳 +14盾!', '#57eb95', 1.15);
          this.damageHero(Math.round(this.enemyAtk * 1.25), false);
          onAfterHit();
        } else if (style === 'sentinel_slam') {
          const bonus = Math.round(this.enemyShield * 0.3);
          this.camShake = 7.5;
          this.shockwaves.push({
            x: hx,
            y: FLOOR_Y - 4,
            t: 0,
            dur: 0.46,
            rStart: 14,
            rEnd: 110,
            color: '#7be8ff',
            flatY: true
          });
          this.spawnSpriteVfx('vfx_crit', hx, hy, 88, 16);
          this.damageHero(this.enemyAtk + bonus, false);
          onAfterHit();
        } else if (style === 'wraith_drain') {
          this.battleBeams.push({
            sx: ex - 16,
            sy: ey - 22,
            tx: hx,
            ty: hy,
            t: 0,
            dur: 0.42,
            colorA: '#c77dff',
            colorB: '#4aff9d',
            width: 8
          });
          for (let k = 0; k < 5; k++) {
            this.battleProjectiles.push({
              sx: hx + (Math.random() - 0.5) * 20,
              sy: hy + (Math.random() - 0.5) * 24,
              tx: ex,
              ty: ey - 20,
              t: -k * 0.05,
              dur: 0.36,
              arcH: 18 + k * 8,
              color: k % 2 === 0 ? '#c77dff' : '#4aff9d',
              size: 5
            });
          }
          this.spawnSpriteVfx('vfx_scatter', hx, hy, 84, 16);
          const dealt = this.damageHero(Math.round(this.enemyAtk * 1.15), true);
          if (dealt > 0) {
            const heal = Math.max(3, Math.round(dealt * 0.35));
            this.enemyHp = Math.min(this.enemyMaxHp, this.enemyHp + heal);
            this.addPopup(ex, ey - 60, `噬魂 +${heal}血`, '#4aff9d', 1.15);
          }
          if (this.heroEnergy > 0) {
            const drain = Math.min(this.heroEnergy, 18);
            this.heroEnergy -= drain;
            this.addPopup(hx, hy - 66, `大招蓄能 -${drain}%`, '#c77dff', 1.05);
          }
          onAfterHit();
        } else if (style === 'boss_overload') {
          this.camShake = 11;
          this.hitStop = 0.08;
          this.spawnSpriteVfx('vfx_crit', hx, hy, 118, 14);
          this.spawnSparks(hx, hy, '#ff6b35', 28);
          this.shockwaves.push({
            x: hx,
            y: FLOOR_Y - 4,
            t: 0,
            dur: 0.55,
            rStart: 18,
            rEnd: 145,
            color: '#ff5c2b',
            flatY: true
          });
          this.shockwaves.push({
            x: hx,
            y: FLOOR_Y - 4,
            t: -0.08,
            dur: 0.5,
            rStart: 12,
            rEnd: 112,
            color: '#ffd24d',
            flatY: true
          });
          this.damageHero(Math.round(this.enemyAtk * 1.42), false);
          onAfterHit();
        }
      },
      onHit2: () => {
        if (style === 'goblin_double' && this.heroHp > 0) {
          const hitDmg = Math.max(3, Math.round(this.enemyAtk * 0.72));
          const hx = this.heroRig.x;
          const hy = this.heroRig.y - 48;
          this.spawnSpriteVfx('vfx_slash', hx + 12, hy - 10, 78, 22, true);
          this.damageHero(hitDmg, false);
          const stolen = Math.min(this.gold, 2);
          if (stolen > 0) {
            this.gold -= stolen;
            this.goblinStolenGold += stolen;
            this.statPulse.gold = 1;
            this.addPopup(hx, hy - 66, `被偷走 -${stolen}G!`, '#ffd24d', 1.15);
            for (let k = 0; k < stolen; k++) {
              this.battleProjectiles.push({
                sx: hx,
                sy: hy - 12,
                tx: this.enemyRig.homeX,
                ty: FLOOR_Y - 40,
                t: -k * 0.07,
                dur: 0.34,
                arcH: 48,
                color: '#ffd24d',
                size: 14,
                iconKey: 'vfx_coin_0'
              });
            }
          }
          onAfterHit();
        }
      }
    });
  }

  private damageHero(raw: number, ignoreArmor: boolean): number {
    const afterArmor = ignoreArmor ? Math.max(1, raw) : Math.max(1, raw - this.heroArmor);
    let hpLoss = afterArmor;
    const hx = this.heroRig.x;
    const hy = this.heroRig.y - 48;

    if (this.heroShield > 0) {
      const blocked = Math.min(this.heroShield, hpLoss);
      this.heroShield -= blocked;
      hpLoss -= blocked;
      audio.playBlock();
      this.spawnSpriteVfx('vfx_shield', hx + 14, hy, 68, 18);
      this.addPopup(hx, hy - 34, `盾挡 ${blocked}`, '#8ecae6', 1.05);
    }
    if (hpLoss > 0) {
      this.heroHp = Math.max(0, this.heroHp - hpLoss);
      this.camShake = 4.5;
      this.hitStop = 0.035;
      audio.playSlash(false);
      this.spawnSpriteVfx('vfx_slash', hx + 6, hy, 78, 20, true);
      this.spawnSparks(hx, hy, '#ff5959', 10);
      this.addPopup(hx, hy - 44, ignoreArmor ? `穿甲 -${hpLoss}` : `-${hpLoss}`, '#ff5c5c', 1.2);
      if (this.heroHp <= 0) {
        this.heroRig.playDeath();
        this.deathResolveTimer = 0.7;
      } else {
        this.heroRig.playHurt(false);
      }
    }
    return hpLoss;
  }

  private handleEnemyKilled() {
    audio.playVictory();
    this.deathResolveTimer = 0.9;
    const totalBounty = this.enemyDef.bounty + this.goblinStolenGold * 2;
    const count = Math.min(12, Math.max(5, Math.ceil(totalBounty / 2)));
    for (let i = 0; i < count; i++) {
      this.bouncingCoins.push({
        x: this.enemyRig.x + (Math.random() - 0.5) * 26,
        y: this.enemyRig.y - 44 - Math.random() * 24,
        vx: (Math.random() - 0.5) * 150,
        vy: -130 - Math.random() * 100,
        floorY: FLOOR_Y + (Math.random() - 0.5) * 8,
        life: 0,
        collectDelay: 0.45 + i * 0.04,
        collected: false
      });
    }
    this.spawnSparks(this.enemyRig.x, this.enemyRig.y - 46, '#ffd24d', 24);
    this.addPopup(
      this.enemyRig.x,
      this.enemyRig.y - 94,
      this.goblinStolenGold > 0 ? `+${totalBounty}G (追回赃款!)` : `+${totalBounty}G`,
      '#ffd24d',
      1.35
    );
  }

  private finalizeBattleOutcome() {
    if (this.heroHp <= 0) {
      this.phase = 'defeat';
      audio.playDefeat();
      return;
    }
    this.gold += this.enemyDef.bounty + this.goblinStolenGold * 2;
    this.statPulse.gold = 1;
    this.heroShield = 0;
    this.heroBurn = 0;
    this.heroBattleThorns = 0;

    if (this.currentBattleIsBoss) {
      this.phase = 'victory';
      return;
    }

    if (this.currentBattleIsElite) {
      this.heroHp = Math.min(this.heroMaxHp, this.heroHp + 16);
      this.heroAtk += 3;
      this.heroArmor += 1;
      this.statPulse.hp = 1;
      this.statPulse.atk = 1;
      this.addPopup(W / 2, 118, '精英历练 +3攻 +1甲 · 休整 +16血', '#80ffba', 1.2);
      this.enterHexAltar(false);
    } else {
      this.heroHp = Math.min(this.heroMaxHp, this.heroHp + 10);
      this.heroAtk += 2;
      this.statPulse.hp = 1;
      this.statPulse.atk = 1;
      this.addPopup(W / 2, 118, '实战历练 +2攻 · 战后休整 +10血', '#80ffba', 1.15);
      this.returnToMap();
    }
  }

  private pickHex(hex: HexDef) {
    this.hexes.push(hex);
    if (this.hexFromAltar) {
      this.heroAtk += 3;
      this.heroMaxHp += 12;
      this.heroHp = Math.min(this.heroMaxHp, this.heroHp + 16);
      this.statPulse.atk = 1;
      this.statPulse.hp = 1;
      this.addPopup(W / 2, 118, '祭坛赐福 +3攻 +12上限 回16血', '#80ffba', 1.2);
    }
    this.hexFromAltar = false;
    audio.playUpgrade();
    this.returnToMap();
  }

  // ---------- Particles & Popups ----------
  private addPopup(x: number, y: number, text: string, color: string, scale = 1) {
    this.popups.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 12,
      vy: -26 - Math.random() * 12,
      text,
      color,
      life: 0,
      maxLife: 1.05,
      scale
    });
  }

  private spawnSparks(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 90;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 22,
        size: Math.random() < 0.4 ? 3 : 2,
        color,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.34,
        gravity: 175
      });
    }
  }

  private flyOrb(
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    color: string,
    iconKey?: string,
    onArrive?: () => void
  ) {
    this.orbs.push({
      x: sx,
      y: sy,
      sx,
      sy,
      tx,
      ty,
      t: 0,
      duration: 0.36,
      color,
      iconKey,
      onArrive
    });
  }

  // ---------- Main Update Loop ----------
  private loop = (ts: number) => {
    const dt = Math.min(0.05, this.lastTs ? (ts - this.lastTs) / 1000 : 0.016);
    this.lastTs = ts;
    this.update(dt);
    this.render();
    requestAnimationFrame(this.loop);
  };

  private update(dt: number) {
    this.time += dt;

    if (this.hitStop > 0) {
      this.hitStop -= dt;
      return;
    }

    this.camShake = Math.max(0, this.camShake - dt * 18);
    this.leverPull = Math.max(0, this.leverPull - dt * 3.5);
    this.ultFlash = Math.max(0, this.ultFlash - dt * 2.4);
    this.surpriseBannerTimer = Math.max(0, this.surpriseBannerTimer - dt);
    this.enemySkillBannerTimer = Math.max(0, this.enemySkillBannerTimer - dt);

    for (const k of Object.keys(this.buttonPressAnim)) {
      this.buttonPressAnim[k] = Math.max(0, this.buttonPressAnim[k] - dt);
    }

    const targetZoom = this.machineFocused ? 1 : 0;
    this.machineZoom += (targetZoom - this.machineZoom) * Math.min(1, dt * 11);
    if (Math.abs(targetZoom - this.machineZoom) < 0.004) this.machineZoom = targetZoom;

    for (const m of this.dustMotes) {
      m.x += (m.vx + Math.sin(this.time * 1.4 + m.phase) * 4) * dt;
      m.y += m.vy * dt;
      if (m.y < 36) {
        m.y = 360;
        m.x = Math.random() * W;
      }
      if (m.x < 0) m.x = W;
      if (m.x > W) m.x = 0;
    }

    const onDust = (x: number, y: number, c: number) => this.spawnFloorDust(x, y, c);
    this.heroRig.update(dt, this.time, 108, 108, { onDust });
    const isFloating = this.enemyDef.spriteKey === 'enemy_wraith';
    const eSize = this.enemyDef.isBoss ? 124 : 96;
    if (this.phase === 'battle') {
      this.enemyRig.update(dt, this.time, eSize, eSize, { floating: isFloating, onDust });
    }

    // Golden rising sparks around Hero when Ultimate is 100% READY!
    this.ultSparkTimer -= dt;
    if (
      this.ultSparkTimer <= 0 &&
      this.heroEnergy >= 100 &&
      (this.phase === 'battle' || this.phase === 'machine')
    ) {
      this.ultSparkTimer = 0.14;
      this.particles.push({
        x: this.heroRig.x + (Math.random() - 0.5) * 44,
        y: this.heroRig.y - 16 - Math.random() * 54,
        vx: (Math.random() - 0.5) * 14,
        vy: -28 - Math.random() * 18,
        size: 2,
        color: Math.random() < 0.5 ? '#ffe066' : '#fff5b8',
        life: 0,
        maxLife: 0.55,
        gravity: -12
      });
    }

    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0 && this.phase === 'battle' && this.enemyHp > 0) {
      if (this.enemyDef.isBoss) {
        this.smokeTimer = 0.22;
        for (const ox of [-22, 18]) {
          this.particles.push({
            x: this.enemyRig.x + ox,
            y: this.enemyRig.y - 110,
            vx: (Math.random() - 0.5) * 14,
            vy: -24 - Math.random() * 14,
            size: 3,
            color: '#6e656c',
            life: 0,
            maxLife: 0.65,
            gravity: -10
          });
        }
      } else if (isFloating) {
        this.smokeTimer = 0.16;
        this.particles.push({
          x: this.enemyRig.x + (Math.random() - 0.5) * 28,
          y: this.enemyRig.y - 24,
          vx: (Math.random() - 0.5) * 16,
          vy: -18 - Math.random() * 14,
          size: 2,
          color: '#4effa1',
          life: 0,
          maxLife: 0.5,
          gravity: -15
        });
      }
    }

    for (const k of Object.keys(this.statPulse) as Array<keyof typeof this.statPulse>) {
      this.statPulse[k] = Math.max(0, this.statPulse[k] - dt * 3.2);
    }

    if (this.cabShakeVel > 0.1 || Math.abs(this.cabShakeX) > 0.1) {
      this.cabShakeX = (Math.random() - 0.5) * 2 * this.cabShakeVel;
      this.cabShakeY = (Math.random() - 0.5) * 1.5 * this.cabShakeVel;
      this.cabShakeVel *= Math.pow(0.02, dt);
      if (this.cabShakeVel < 0.2) {
        this.cabShakeX = 0;
        this.cabShakeY = 0;
        this.cabShakeVel = 0;
      }
    }

    for (let i = 0; i < 16; i++) {
      this.outerTiles[i].flash = Math.max(0, this.outerTiles[i].flash - dt * 2.5);
      this.outerTiles[i].bounce = Math.max(0, this.outerTiles[i].bounce - dt * 26);
      this.outerTiles[i].flipAnim = Math.max(0, this.outerTiles[i].flipAnim - dt * 3.5);
      this.trailOuter[i] = Math.max(0, this.trailOuter[i] - dt * 3.4);
    }
    for (let i = 0; i < 6; i++) {
      this.innerTiles[i].flash = Math.max(0, this.innerTiles[i].flash - dt * 2.5);
      this.innerTiles[i].bounce = Math.max(0, this.innerTiles[i].bounce - dt * 26);
      this.innerTiles[i].flipAnim = Math.max(0, this.innerTiles[i].flipAnim - dt * 3.2);
      this.trailInner[i] = Math.max(0, this.trailInner[i] - dt * 3.4);
    }

    if (this.coinToss) {
      this.coinToss.t += dt;
      if (this.coinToss.t >= this.coinToss.duration) {
        this.spawnSparks(this.coinToss.tx, this.coinToss.ty, '#ffd24d', 10);
        this.coinToss = null;
      }
    }

    if (this.phase === 'spinning') {
      this.spinTickTimer -= dt;
      if (this.spinTickTimer <= 0 && this.spinStepsRemaining > 0) {
        this.spinStepsRemaining--;
        const stepsDone = this.spinTotalSteps - this.spinStepsRemaining;
        if (this.spinIsInner) {
          this.trailInner[this.cursorInner] = 1;
          this.cursorInner = (this.cursorInner + 1) % 6;
          if (this.spinStepsRemaining <= 4) {
            this.innerTiles[this.cursorInner].bounce = 2.6;
          }
        } else {
          this.trailOuter[this.cursorOuter] = 1;
          this.cursorOuter = (this.cursorOuter + 1) % 16;
          if (this.spinStepsRemaining <= 6) {
            this.outerTiles[this.cursorOuter].bounce = 2.6;
            if (this.spinStepsRemaining <= 2) this.cabShakeVel = Math.max(this.cabShakeVel, 1.4);
          }
          if (this.cursorOuter2 >= 0) {
            this.trailOuter[this.cursorOuter2] = 1;
            this.cursorOuter2 = (this.cursorOuter2 + 15) % 16;
          }
        }
        const progress = this.spinStepsRemaining / Math.max(1, this.spinTotalSteps);
        audio.playTick(progress, this.spinIsInner);

        if (this.spinStepsRemaining === 0) {
          if (this.slapsLeft > 0) {
            this.phase = 'slap_window';
            this.slapWindowTimer = 1.1;
          } else {
            this.resolveLandedSpin();
          }
        } else if (this.spinStepsRemaining <= 6) {
          // Heart-pounding 6-step Little Mary deceleration ramp!
          const decel = [0.40, 0.29, 0.21, 0.15, 0.105, 0.075];
          this.spinTickTimer = decel[this.spinStepsRemaining - 1] ?? 0.075;
        } else if (stepsDone <= 3) {
          // Crisp launch acceleration ramp
          this.spinTickTimer = [0.085, 0.065, 0.05][stepsDone - 1] ?? 0.045;
        } else {
          this.spinTickTimer = this.spinIsInner ? 0.06 : 0.04;
        }
      }
    } else if (this.phase === 'slap_window') {
      this.slapWindowTimer -= dt;
      if (this.slapWindowTimer <= 0) {
        this.resolveLandedSpin();
      }
    } else if (this.phase === 'resolving') {
      if (this.trainQueue.length > 0) {
        this.trainTimer -= dt;
        if (this.trainTimer <= 0) {
          const nextIdx = this.trainQueue.shift()!;
          this.trainHeadIdx = nextIdx;
          const tile = this.outerTiles[nextIdx];
          audio.playTrainDing(4 - this.trainQueue.length);
          const baseMult = this.machineVariant.allMult ?? 1;
          this.applyTileReward(tile, baseMult, false, true);
          if (this.hasHex('h_train_gold')) {
            this.gold += 2;
            this.statPulse.gold = 1;
          }
          this.trainTimer = 0.18;
          if (this.trainQueue.length === 0) {
            this.pendingResolveTimer = 0.45;
          }
        }
      } else {
        this.pendingResolveTimer -= dt;
        if (this.pendingResolveTimer <= 0) {
          this.trainHeadIdx = -1;
          this.phase = 'machine';
        }
      }
    } else if (this.phase === 'battle') {
      if (this.deathResolveTimer > 0) {
        this.deathResolveTimer -= dt;
        if (this.deathResolveTimer <= 0) {
          this.finalizeBattleOutcome();
        }
      } else if (this.battleIntroTimer > 0) {
        this.battleIntroTimer -= dt;
      } else {
        this.battleTurnTimer -= dt;
        if (this.battleTurnTimer <= 0) {
          this.stepBattleTurn();
        }
      }
    }

    for (let i = this.bouncingCoins.length - 1; i >= 0; i--) {
      const c = this.bouncingCoins[i];
      c.life += dt;
      if (c.life < c.collectDelay) {
        c.vy += 420 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        if (c.y >= c.floorY) {
          c.y = c.floorY;
          c.vy = -Math.abs(c.vy) * 0.52;
          c.vx *= 0.72;
        }
      } else {
        c.x += (300 - c.x) * Math.min(1, dt * 11);
        c.y += (16 - c.y) * Math.min(1, dt * 11);
        if (Math.hypot(c.x - 300, c.y - 16) < 14) {
          this.statPulse.gold = 0.8;
          this.bouncingCoins.splice(i, 1);
        }
      }
    }

    for (let i = this.spriteVfx.length - 1; i >= 0; i--) {
      const v = this.spriteVfx[i];
      v.timer += dt;
      if (v.timer >= 1 / v.fps) {
        v.timer -= 1 / v.fps;
        v.frame++;
        if (v.frame >= v.totalFrames) this.spriteVfx.splice(i, 1);
      }
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.t += dt;
      const u = Math.min(1, o.t / o.duration);
      const ease = 1 - Math.pow(1 - u, 2);
      const arc = Math.sin(u * Math.PI) * -32;
      o.x = o.sx + (o.tx - o.sx) * ease;
      o.y = o.sy + (o.ty - o.sy) * ease + arc;
      if (u >= 1) {
        if (o.onArrive) o.onArrive();
        this.spawnSparks(o.tx, o.ty, o.color, 5);
        this.orbs.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life >= p.maxLife) this.particles.splice(i, 1);
    }

    if (this.phase === 'title') {
      this.titleAttractTimer -= dt;
      if (this.titleAttractTimer <= 0) {
        this.titleAttractTimer = 0.28;
        this.titleAttractCursor = (this.titleAttractCursor + 1) % 16;
      }
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0) {
        this.smokeTimer = 0.32;
        this.particles.push({
          x: 684 + (Math.random() - 0.5) * 20,
          y: 232,
          vx: (Math.random() - 0.5) * 8,
          vy: -16 - Math.random() * 10,
          size: 2,
          color: Math.random() < 0.28 ? '#c96244' : '#574e55',
          life: 0,
          maxLife: 0.72,
          gravity: -8
        });
      }
    }

    for (let i = this.battleProjectiles.length - 1; i >= 0; i--) {
      const pr = this.battleProjectiles[i];
      pr.t += dt;
      if (pr.t >= pr.dur) {
        this.spawnSparks(pr.tx, pr.ty, pr.color, 6);
        this.battleProjectiles.splice(i, 1);
      }
    }
    for (let i = this.battleBeams.length - 1; i >= 0; i--) {
      this.battleBeams[i].t += dt;
      if (this.battleBeams[i].t >= this.battleBeams[i].dur) {
        this.battleBeams.splice(i, 1);
      }
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      this.shockwaves[i].t += dt;
      if (this.shockwaves[i].t >= this.shockwaves[i].dur) {
        this.shockwaves.splice(i, 1);
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life += dt;
      pop.x += pop.vx * dt;
      pop.y += pop.vy * dt;
      pop.vy *= Math.pow(0.25, dt);
      if (pop.life >= pop.maxLife) this.popups.splice(i, 1);
    }
  }

  // ---------- Render ----------
  private render() {
    const ctx = this.ctx;
    this.text.clear();
    this.hitBoxes = [];

    this.shakeOffX = this.camShake > 0.1 ? Math.round((Math.random() - 0.5) * 2 * this.camShake) : 0;
    this.shakeOffY = this.camShake > 0.1 ? Math.round((Math.random() - 0.5) * 2 * this.camShake) : 0;

    ctx.save();
    ctx.translate(this.shakeOffX, this.shakeOffY);

    if (this.phase === 'map') {
      this.renderParchmentMapScreen(ctx, false);
    } else {
      this.renderDungeonBackdrop(ctx);

      if (this.phase === 'battle') {
        this.renderBattleStage(ctx);
      } else if (
        this.phase === 'machine' ||
        this.phase === 'spinning' ||
        this.phase === 'slap_window' ||
        this.phase === 'resolving'
      ) {
        this.renderMachineRoomStage(ctx);
      } else if (this.phase === 'shop') {
        this.renderShopRoomStage(ctx);
      } else if (this.phase === 'hex_pick') {
        this.renderHexAltarStage(ctx);
      } else if (this.phase === 'title') {
        this.renderTitleOverlay(ctx);
      } else if (this.phase === 'victory' || this.phase === 'defeat') {
        this.renderEndOverlay(ctx);
      }
    }

    this.renderVfxAndCoins(ctx);

    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
    }
    ctx.globalAlpha = 1;

    for (const pop of this.popups) {
      const a = Math.max(0, Math.min(1, (1 - pop.life / pop.maxLife) * 1.5));
      this.text.text(pop.text, pop.x + this.shakeOffX, pop.y + this.shakeOffY, {
        align: 'center',
        color: pop.color,
        size: 12 * pop.scale,
        alpha: a
      });
    }

    // Surprise Event Banner / Enemy Signature Skill Callout Banner (SOLID opaque with clearRect!)
    if (this.surpriseBannerTimer > 0) {
      const a = Math.min(1, this.surpriseBannerTimer * 2);
      const bx = W / 2 - 156;
      const by = 42;
      const bw = 312;
      const bh = 26;
      this.text.clearRect(bx, by, bw, bh);
      ctx.save();
      ctx.globalAlpha = Math.max(0.92, a);
      drawIrregularPlaque(ctx, bx, by, bw, bh, 'bronze', {
        seed: 888,
        rivets: false,
        notchDepth: 2,
        glowColor: this.surpriseBannerColor
      });
      ctx.restore();
      this.text.text(this.surpriseBanner, W / 2, 55, {
        align: 'center',
        baseline: 'middle',
        color: this.surpriseBannerColor,
        size: 11.5,
        alpha: a
      });
    } else if (this.enemySkillBannerTimer > 0 && this.phase === 'battle') {
      const a = Math.min(1, this.enemySkillBannerTimer * 2.5);
      const bx = W / 2 - 138;
      const by = 46;
      const bw = 276;
      const bh = 26;
      this.text.clearRect(bx, by, bw, bh);
      ctx.save();
      ctx.globalAlpha = Math.max(0.92, a);
      drawIrregularPlaque(ctx, bx, by, bw, bh, 'crimson', {
        seed: 889,
        rivets: false,
        notchDepth: 2,
        glowColor: '#ff7052'
      });
      ctx.restore();
      this.text.text(this.enemySkillBanner, W / 2, 59, {
        align: 'center',
        baseline: 'middle',
        color: '#ffd9b8',
        size: 11.5,
        alpha: a
      });
    }

    if (this.mapPeek && this.phase !== 'map' && this.phase !== 'title') {
      this.text.clearRect(0, 32, W, H - 32);
      ctx.fillStyle = '#0c080a';
      ctx.fillRect(0, 32, W, H - 32);
      this.hitBoxes = [];
      this.renderParchmentMapScreen(ctx, true);
    }

    if (this.phase !== 'title') {
      this.text.clearRect(0, 0, W, 32);
      this.renderUnifiedTopBar(ctx);
    }

    this.updateHoveredTooltip(ctx);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    for (let y = 0; y < H; y += 3) {
      ctx.fillRect(0, y, W, 1);
    }

    ctx.restore();
  }

  private renderDungeonBackdrop(ctx: CanvasRenderingContext2D) {
    const bg = this.sprites['backdrop'];
    if (bg && bg.complete && bg.naturalWidth > 0) {
      ctx.drawImage(bg, 0, 0, W, H);
    } else {
      ctx.fillStyle = '#120d11';
      ctx.fillRect(0, 0, W, H);
    }

    const mode: 'battle' | 'machine' | 'shop' | 'altar' =
      this.phase === 'battle'
        ? 'battle'
        : this.phase === 'shop'
          ? 'shop'
          : this.phase === 'hex_pick'
            ? 'altar'
            : 'machine';
    drawAtmosphericDepth(ctx, W, H, mode, this.time);

    for (const m of this.dustMotes) {
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = mode === 'altar' ? '#80ffbb' : m.x < W * 0.5 ? '#ffd480' : '#cbb694';
      ctx.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
    }
    ctx.globalAlpha = 1;

    if (this.ultFlash > 0.04) {
      // Restrained dark cinematic emphasis instead of bright horizontal strobe lines
      ctx.fillStyle = `rgba(6, 4, 9, ${this.ultFlash * 0.42})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ---------- 1. Unified Slim Architectural Top Bar WITH PROMINENT ULTIMATE GAUGE ----------
  private renderUnifiedTopBar(ctx: CanvasRenderingContext2D) {
    drawTopCorniceBar(ctx, W, 32);

    const drawInlineStat = (
      x: number,
      iconKey: string,
      val: string,
      col: string,
      title: string,
      tip: string,
      hitW = 52
    ) => {
      const img = this.sprites[iconKey];
      if (img && img.complete) ctx.drawImage(img, x, 8, 16, 16);
      this.text.text(val, x + 19, 16, { baseline: 'middle', color: col, size: 10 });
      this.hitBoxes.push({
        id: `hud_${iconKey}_${x}`,
        x: x - 2,
        y: 4,
        w: hitW,
        h: 24,
        tooltipTitle: title,
        tooltipBody: tip,
        tooltipAccent: col
      });
    };

    const hpText = this.heroShield > 0 ? `${this.heroHp}+${this.heroShield}` : `${this.heroHp}/${this.heroMaxHp}`;
    drawInlineStat(
      10,
      'ui_heart',
      hpText,
      this.heroShield > 0 ? '#9be7ff' : this.statPulse.hp > 0 ? '#9cffad' : '#ffb8b8',
      '生命与护盾',
      `当前生命 ${this.heroHp}/${this.heroMaxHp}，储存护盾 ${this.heroShield}`,
      72
    );
    drawInlineStat(
      86,
      'icon_sword',
      `${this.heroAtk}`,
      this.statPulse.atk > 0 ? '#ffe078' : '#f2c18d',
      '攻击与暴击',
      `基础攻击 ${this.heroAtk}，暴击率 ${this.heroCrit}%`,
      42
    );
    drawInlineStat(
      132,
      'icon_shield',
      `${this.heroArmor}`,
      '#8ecae6',
      '永久护甲',
      `每次受击减少 ${this.heroArmor} 点伤害`,
      38
    );

    // PROMINENT ULTIMATE CHARGE GAUGE RIGHT IN THE TOP BAR (visible in EVERY room!)
    const ultX = 176;
    const ultReady = this.heroEnergy >= 100;
    const starImg = this.sprites['icon_star'];
    if (starImg && starImg.complete) ctx.drawImage(starImg, ultX, 8, 16, 16);
    const barColA = ultReady && Math.floor(this.time * 8) % 2 === 0 ? '#fff29c' : '#f5c23b';
    drawPixelBar(ctx, ultX + 19, 11, 56, 10, this.heroEnergy / 100, barColA, '#9c6814');
    // 25% / 50% / 75% crisp notch ticks
    ctx.fillStyle = '#0c080a';
    for (const frac of [0.25, 0.5, 0.75]) {
      ctx.fillRect(Math.round(ultX + 19 + 56 * frac), 12, 1, 8);
    }
    this.text.text(
      ultReady ? '满能!' : `${Math.floor(this.heroEnergy)}%`,
      ultX + 47,
      16,
      {
        align: 'center',
        baseline: 'middle',
        color: ultReady ? '#fff9d6' : '#ffe9a6',
        size: 8.5
      }
    );
    this.hitBoxes.push({
      id: 'hud_ult_gauge',
      x: ultX - 2,
      y: 4,
      w: 80,
      h: 24,
      tooltipTitle: `深渊斩大招 · 蓄能 ${Math.floor(this.heroEnergy)}%`,
      tooltipBody: `蓄满 100% 时战斗中自动释放高跃斜劈，造成 ${this.heroUltMult.toFixed(1)} 倍必暴伤害！（每次攻击 +30%，转中奥术星印可战前预充）`,
      tooltipAccent: '#ffe066',
      tooltipIcon: 'icon_star'
    });

    // Gold Counter
    drawInlineStat(
      262,
      'vfx_coin_0',
      `${this.gold}`,
      this.statPulse.gold > 0 ? '#fff59d' : '#ffd24d',
      '金币钱包',
      `持有 ${this.gold} 金币，用于洗盘升本与地下黑市`,
      44
    );

    // Center Room Banner
    const curAct = this.currentNode?.act ?? 1;
    const roomTitle = this.mapPeek
      ? '三幕路线图预览 [ESC关闭]'
      : this.phase === 'map'
        ? `第${curAct}幕 · 进度 ${this.completedCount}/11`
        : this.phase === 'battle'
          ? this.currentBattleIsBoss
            ? `终局首领 · ${this.enemyDef.name}`
            : this.currentBattleIsElite
              ? `精英守卫 · ${this.enemyDef.name}`
              : `地牢遭遇 · ${this.enemyDef.name}`
          : this.phase === 'shop'
            ? '地下黑市 · 装备与休整'
            : this.phase === 'hex_pick'
              ? '海克斯祭坛 · 三选一'
              : `${this.machineVariant.name} · Lv.${this.machineLv}`;
    this.text.text(roomTitle, W / 2, 16, {
      align: 'center',
      baseline: 'middle',
      color:
        this.phase === 'machine' || this.phase === 'spinning'
          ? this.machineVariant.accent
          : this.currentBattleIsBoss && this.phase === 'battle'
            ? '#ff8578'
            : '#f2d9a0',
      size: 11
    });

    // Right Cluster: Frameless clean icon buttons
    const drawMiniTool = (
      id: string,
      x: number,
      w: number,
      iconKey: string | null,
      label: string | null,
      col: string,
      tipTitle: string,
      tipBody: string,
      onClick: () => void
    ) => {
      const hov = this.hoveredId === id;
      if (hov) {
        ctx.fillStyle = 'rgba(196, 150, 82, 0.22)';
        ctx.fillRect(x, 5, w, 22);
      }
      if (iconKey) {
        const img = this.sprites[iconKey];
        if (img && img.complete) ctx.drawImage(img, x + Math.floor((w - 16) / 2), 9, 16, 14);
      }
      if (label) {
        this.text.text(label, x + w / 2, 16, {
          align: 'center',
          baseline: 'middle',
          color: hov ? '#fff2b2' : col,
          size: 10
        });
      }
      this.hitBoxes.push({
        id,
        x,
        y: 4,
        w,
        h: 24,
        tooltipTitle: tipTitle,
        tooltipBody: tipBody,
        onClick
      });
    };

    if (this.phase !== 'map') {
      drawMiniTool(
        'top_map_peek',
        670,
        28,
        'ui_map',
        null,
        '#f2d9a0',
        '查看地下地图 [M]',
        '随时预览完整分支路线与后续特色机台',
        () => {
          this.mapPeek = !this.mapPeek;
        }
      );
    }
    drawMiniTool(
      'top_speed',
      702,
      28,
      null,
      `${this.battleSpeed}x`,
      this.battleSpeed > 1 ? '#ffe078' : '#c7b59b',
      '战斗倍速',
      '切换 1x / 2x 自动战斗播放速度',
      () => {
        this.battleSpeed = this.battleSpeed === 1 ? 2 : 1;
      }
    );
    drawMiniTool(
      'top_mute',
      734,
      26,
      audio.muted ? 'ui_sfx_off' : 'ui_sfx_on',
      null,
      '#7be89b',
      '音效开关',
      '切换 8-bit 复古街机合成音效',
      () => {
        audio.muted = !audio.muted;
      }
    );

    // Dynamic Hanging Relics & Hexes strip (ZERO empty clutter boxes!)
    const ownedEquips = Object.values(this.equipped).filter((e): e is EquipmentDef => !!e);
    let badgeX = 14;
    const badgeY = 38;
    for (const eq of ownedEquips) {
      drawIrregularPlaque(ctx, badgeX, badgeY, 26, 26, 'bronze', {
        seed: 50 + badgeX,
        rivets: false,
        notchDepth: 2,
        glowColor: eq.accent
      });
      const img = this.sprites[eq.iconKey];
      if (img && img.complete) ctx.drawImage(img, badgeX + 3, badgeY + 3, 20, 20);
      this.hitBoxes.push({
        id: `owned_eq_${eq.id}`,
        x: badgeX,
        y: badgeY,
        w: 26,
        h: 26,
        tooltipTitle: eq.name,
        tooltipBody: eq.desc,
        tooltipAccent: eq.accent,
        tooltipIcon: eq.iconKey
      });
      badgeX += 30;
    }
    for (const hex of this.hexes) {
      const theme = hex.rarity === 'prismatic' ? 'crimson' : hex.rarity === 'gold' ? 'bronze' : 'iron';
      const col = hex.rarity === 'prismatic' ? '#ff70a6' : hex.rarity === 'gold' ? '#ffd24d' : '#c9d1d9';
      drawIrregularPlaque(ctx, badgeX, badgeY, 24, 24, theme, {
        seed: 90 + badgeX,
        rivets: false,
        notchDepth: 2,
        glowColor: col
      });
      this.text.text(hex.name.slice(0, 1), badgeX + 12, badgeY + 12, {
        align: 'center',
        baseline: 'middle',
        color: col,
        size: 11
      });
      this.hitBoxes.push({
        id: `owned_hex_${hex.id}`,
        x: badgeX,
        y: badgeY,
        w: 24,
        h: 24,
        tooltipTitle: hex.name,
        tooltipBody: hex.desc,
        tooltipAccent: col
      });
      badgeX += 28;
    }
  }

  // ---------- 2. 11-Column, 3-Act Underground Expedition Map ----------
  private renderParchmentMapScreen(ctx: CanvasRenderingContext2D, readOnlyPeek: boolean) {
    const sx = 24;
    const sy = 40;
    const sw = 720;
    const sh = 380;

    drawParchmentMapScroll(ctx, sx, sy, sw, sh, this.time);

    // 3 Engraved Act Chapter Bookmark Tabs along top margin of parchment scroll
    const actHeaders: Array<{ act: 1 | 2 | 3; cx: number }> = [
      { act: 1, cx: 152 },
      { act: 2, cx: 378 },
      { act: 3, cx: 598 }
    ];
    for (const ah of actHeaders) {
      const m = ACT_META[ah.act];
      const isCurAct = (this.currentNode?.act ?? 1) === ah.act;
      const tabW = 108;
      const tabX = Math.round(ah.cx - tabW / 2);
      const tabY = sy + 18;
      ctx.fillStyle = isCurAct ? '#2f2419' : '#1f1813';
      ctx.fillRect(tabX, tabY, tabW, 18);
      ctx.strokeStyle = isCurAct ? m.accent : 'rgba(138, 112, 78, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(tabX + 0.5, tabY + 0.5, tabW - 1, 17);
      this.text.text(m.title, ah.cx, tabY + 9, {
        align: 'center',
        baseline: 'middle',
        color: isCurAct ? m.accent : '#8f7d67',
        size: 9.5
      });
    }

    const available = this.getAvailableNodeIds();
    const nodeById = new Map(this.mapNodes.map((n) => [n.id, n]));

    // Draw carved subterranean corridor beds + hand-inked expedition trails
    for (const node of this.mapNodes) {
      for (const nextId of node.nextIds) {
        const target = nodeById.get(nextId);
        if (!target) continue;
        const isNextPath = this.currentNode?.id === node.id && available.has(nextId);
        const isDonePath = node.visited && target.visited;
        const mx = (node.x + target.x) / 2;
        const my = (node.y + target.y) / 2 + ((node.col + target.row) % 2 === 0 ? -7 : 7);

        // Soft carved tunnel bed underneath path
        ctx.save();
        ctx.strokeStyle = isDonePath
          ? 'rgba(110, 38, 36, 0.25)'
          : isNextPath
            ? 'rgba(218, 174, 86, 0.22)'
            : 'rgba(16, 11, 9, 0.42)';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(node.x, node.y);
        ctx.quadraticCurveTo(mx, my, target.x, target.y);
        ctx.stroke();

        // Crisp inner cartographer ink line
        ctx.strokeStyle = isNextPath
          ? 'rgba(235, 196, 104, 0.9)'
          : isDonePath
            ? 'rgba(176, 68, 62, 0.85)'
            : 'rgba(142, 116, 86, 0.38)';
        ctx.lineWidth = isNextPath ? 2 : isDonePath ? 1.8 : 1.1;
        ctx.setLineDash(isDonePath ? [] : [3, 4]);
        if (isNextPath) {
          ctx.lineDashOffset = -this.time * 12;
        }
        ctx.beginPath();
        ctx.moveTo(node.x, node.y);
        ctx.quadraticCurveTo(mx, my, target.x, target.y);
        ctx.stroke();
        ctx.restore();
      }
    }

    let inspectedNode: MapNode | null = null;

    for (const node of this.mapNodes) {
      const meta = MAP_NODE_META[node.type];
      const accent = getNodeDisplayAccent(node);
      const isAvail = !readOnlyPeek && available.has(node.id);
      const isCurrent = this.currentNode?.id === node.id;
      const state: 'available' | 'visited' | 'current' | 'locked' = isCurrent
        ? 'current'
        : isAvail
          ? 'available'
          : node.visited
            ? 'visited'
            : 'locked';

      const r = node.type === 'boss' ? 19 : 14;
      const hovered = this.hoveredId === `map_node_${node.id}`;
      if (hovered) inspectedNode = node;

      drawMapNodeSeal(ctx, node.x, node.y, r, accent, state, hovered, this.time, node.type);

      const img = this.sprites[meta.iconKey];
      if (img && img.complete) {
        ctx.save();
        if (state === 'locked') ctx.globalAlpha = 0.56;
        if (state === 'visited') ctx.globalAlpha = 0.42;
        const isize = node.type === 'boss' ? 23 : 17;
        ctx.drawImage(img, Math.round(node.x - isize / 2), Math.round(node.y - isize / 2), isize, isize);
        ctx.restore();
      }

      // Crisp miniature golden Hero Waypoint Pin perched above current node!
      if (isCurrent) {
        const pinY = Math.round(node.y - r - 8 + Math.sin(this.time * 4) * 1.5);
        ctx.fillStyle = '#0c0809';
        ctx.beginPath();
        ctx.moveTo(node.x, pinY + 5);
        ctx.lineTo(node.x - 5, pinY - 3);
        ctx.lineTo(node.x + 5, pinY - 3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e8c46a';
        ctx.beginPath();
        ctx.moveTo(node.x, pinY + 3);
        ctx.lineTo(node.x - 3.5, pinY - 2);
        ctx.lineTo(node.x + 3.5, pinY - 2);
        ctx.closePath();
        ctx.fill();
      }

      if (node.visited && !isCurrent) {
        this.text.text('✓', node.x + r - 1, node.y - r + 2, {
          align: 'center',
          baseline: 'middle',
          color: '#b8504a',
          size: 9.5
        });
      }

      // Clean label only for available choices, boss, or hovered node (zero overlapping clutter!)
      if (isAvail || node.type === 'boss' || hovered) {
        this.text.text(node.label, node.x, node.y + r + 9, {
          align: 'center',
          baseline: 'middle',
          color: isAvail ? '#f0dc9e' : accent,
          size: 8.5
        });
      }

      let tipTitle = `${node.label} (${meta.title})`;
      let tipBody = meta.desc;
      if (node.type === 'machine' && node.machineVariant) {
        const mv = MACHINE_VARIANTS[node.machineVariant];
        tipTitle = `${mv.name} · ${mv.shortTag}`;
        tipBody = mv.passiveDesc;
      } else if ((node.type === 'battle' || node.type === 'elite' || node.type === 'boss') && node.enemyIdx !== undefined) {
        const e = ENEMIES[node.enemyIdx];
        tipTitle = `${node.label} · 专属技【${e.skillName}】`;
        tipBody = `${e.skillDesc}（赏金 +${node.type === 'elite' ? e.bounty + 5 : e.bounty}G${node.type === 'elite' ? ' + 海克斯' : ''}）`;
      }

      this.hitBoxes.push({
        id: `map_node_${node.id}`,
        x: node.x - r - 4,
        y: node.y - r - 4,
        w: (r + 4) * 2,
        h: (r + 4) * 2,
        tooltipTitle: tipTitle,
        tooltipBody: isAvail ? `${tipBody}【点击进入】` : node.visited ? '已探索完成的节点' : tipBody,
        tooltipAccent: accent,
        tooltipIcon: meta.iconKey,
        onClick: isAvail ? () => this.enterMapNode(node) : undefined
      });
    }

    // Dedicated Solid Bottom Cartographer Inspector Strip (shows hovered node details OR crisp legend)
    const stripY = sy + sh - 50;
    if (inspectedNode) {
      const meta = MAP_NODE_META[inspectedNode.type];
      const accent = getNodeDisplayAccent(inspectedNode);
      const iconImg = this.sprites[meta.iconKey];
      if (iconImg && iconImg.complete) {
        ctx.drawImage(iconImg, sx + 22, stripY + 7, 22, 22);
      }
      let head = `${inspectedNode.label} · ${ACT_META[inspectedNode.act].title}`;
      let detail = meta.desc;
      if (inspectedNode.type === 'machine' && inspectedNode.machineVariant) {
        const mv = MACHINE_VARIANTS[inspectedNode.machineVariant];
        head = `${mv.name} (${mv.shortTag})`;
        detail = mv.passiveDesc;
      } else if (inspectedNode.enemyIdx !== undefined) {
        const e = ENEMIES[inspectedNode.enemyIdx];
        head = `${inspectedNode.label} · 专属技【${e.skillName}】`;
        detail = e.skillDesc;
      }
      this.text.text(head, sx + 52, stripY + 11, { color: accent, size: 10.5 });
      this.text.text(detail, sx + 52, stripY + 25, { color: '#e6d6be', size: 9 });
    } else {
      const legendItems: Array<[string, string]> = [
        ['node_machine', '特色机台(5色)'],
        ['node_battle', '战斗(+2攻/回10血)'],
        ['node_elite', '精英(海克斯+3攻)'],
        ['ui_shop', '黑市'],
        ['node_altar', '祭坛(海克斯+赐福)'],
        ['node_boss', '终局首领']
      ];
      let lx = sx + 28;
      for (const [ik, lb] of legendItems) {
        const img = this.sprites[ik];
        if (img && img.complete) ctx.drawImage(img, lx, stripY + 12, 13, 13);
        this.text.text(lb, lx + 17, stripY + 19, {
          baseline: 'middle',
          color: '#cbb694',
          size: 8.8
        });
        lx += lb.length * 8.4 + 28;
      }
    }

    if (readOnlyPeek) {
      drawIrregularPlaque(ctx, W / 2 - 60, sy + sh - 12, 120, 24, 'crimson', {
        seed: 707,
        rivets: false,
        notchDepth: 2
      });
      this.text.clearRect(W / 2 - 60, sy + sh - 12, 120, 24);
      this.text.text('收起地图 [ESC]', W / 2, sy + sh, {
        align: 'center',
        baseline: 'middle',
        color: '#fff4d6',
        size: 10
      });
      this.hitBoxes.push({
        id: 'btn_close_map_peek',
        x: W / 2 - 60,
        y: sy + sh - 12,
        w: 120,
        h: 24,
        onClick: () => {
          this.mapPeek = false;
        }
      });
    }
  }

  // ---------- 3. Pure Full-Screen Dungeon Battle Arena (with Clear Ult Gauge & Enemy Skill Pips!) ----------
  private renderBattleStage(ctx: CanvasRenderingContext2D) {
    // Hero
    const hImg = this.sprites['hero'];
    this.heroRig.draw(ctx, hImg, 112, 112, 62);

    if (this.heroShield > 0 && this.heroHp > 0) {
      ctx.save();
      ctx.strokeStyle = '#7bdff2';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.arc(this.heroRig.x + 8, this.heroRig.y - 52, 48, -0.75, 0.85);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (this.heroHp > 0) {
      const hx = Math.round(this.heroRig.x);
      const barY = Math.round(this.heroRig.y - 126);
      drawPixelBar(ctx, hx - 40, barY, 80, 8, this.heroHp / this.heroMaxHp, '#c93838', '#7d1b20');
      // Prominent 6px Golden Ultimate Charge Bar right under HP!
      const ultReady = this.heroEnergy >= 100;
      const uCol = ultReady && Math.floor(this.time * 10) % 2 === 0 ? '#fff5a8' : '#f5c23b';
      drawPixelBar(ctx, hx - 40, barY + 10, 80, 6, this.heroEnergy / 100, uCol, '#8f5f12');
      ctx.fillStyle = '#0b0709';
      for (const f of [0.25, 0.5, 0.75]) {
        ctx.fillRect(Math.round(hx - 40 + 80 * f), barY + 11, 1, 4);
      }

      this.text.text(
        `${this.heroHp}${this.heroShield > 0 ? ` +${this.heroShield}` : ''}`,
        hx + this.shakeOffX,
        barY - 13 + this.shakeOffY,
        {
          align: 'center',
          color: this.heroShield > 0 ? '#9be7ff' : '#ffd8c7',
          size: 10.5
        }
      );
      this.text.text(
        ultReady ? '★ 深渊斩就绪!' : `大招 ${Math.floor(this.heroEnergy)}%`,
        hx + this.shakeOffX,
        barY + 20 + this.shakeOffY,
        {
          align: 'center',
          color: ultReady ? '#fff29c' : '#e0ba67',
          size: 9
        }
      );

      // Show active Turntable combat enchantments (Burn / Recoil Thorns) cleanly beneath Ult label!
      const buffs: string[] = [];
      if (this.heroBurn > 0) buffs.push(`🔥灼烧+${this.heroBurn}`);
      const totalThorns = this.heroBattleThorns + this.getEquipBonus('thorns');
      if (totalThorns > 0) buffs.push(`🛡反伤+${totalThorns}`);
      if (buffs.length > 0) {
        this.text.text(buffs.join(' '), hx + this.shakeOffX, barY + 32 + this.shakeOffY, {
          align: 'center',
          color: '#ffb870',
          size: 8.5
        });
      }
    }

    // Enemy
    const eImg = this.sprites[this.enemyDef.spriteKey];
    const eSize = this.enemyDef.isBoss ? 128 : 100;
    this.enemyRig.draw(ctx, eImg, eSize, eSize, this.enemyDef.isBoss ? 74 : 56);

    if (this.enemyHp > 0) {
      const ex = Math.round(this.enemyRig.x);
      const barY = Math.round(this.enemyRig.y - eSize - 20);
      drawPixelBar(ctx, ex - 42, barY, 84, 8, this.enemyHp / this.enemyMaxHp, '#bd3138', '#6b151a');
      this.text.text(
        `${this.enemyDef.name}  ${this.enemyHp}${this.enemyShield > 0 ? `+${this.enemyShield}` : ''}`,
        ex + this.shakeOffX,
        barY - 14 + this.shakeOffY,
        {
          align: 'center',
          color: '#ffbfa8',
          size: 10.5
        }
      );

      // Enemy Signature Active Skill Countdown Pips right under HP bar!
      const cd = this.enemyDef.skillCooldown;
      const readyNext = this.enemySkillCharge >= cd - 1;
      const pipStartX = ex - (cd * 10) / 2;
      for (let p = 0; p < cd; p++) {
        const filled = p < this.enemySkillCharge;
        ctx.fillStyle = '#0b0709';
        ctx.fillRect(Math.round(pipStartX + p * 11 - 1), barY + 11, 9, 6);
        ctx.fillStyle = filled
          ? readyNext && Math.floor(this.time * 10) % 2 === 0
            ? '#ff9980'
            : '#d94862'
          : '#2b1e24';
        ctx.fillRect(Math.round(pipStartX + p * 11), barY + 12, 7, 4);
      }
      this.text.text(
        readyNext ? `⚡ 下回合:${this.enemyDef.skillName}!` : `技:${this.enemyDef.skillName}`,
        ex + this.shakeOffX,
        barY + 21 + this.shakeOffY,
        {
          align: 'center',
          color: readyNext ? '#ff8578' : '#b89bb0',
          size: 9
        }
      );

      this.hitBoxes.push({
        id: 'enemy_hover',
        x: ex - 52,
        y: barY - 16,
        w: 104,
        h: eSize + 36,
        tooltipTitle: `${this.enemyDef.name} · 攻 ${this.enemyAtk} / 甲 ${this.enemyDef.armor}`,
        tooltipBody: `【${this.enemyDef.skillName}】${this.enemyDef.skillDesc}`,
        tooltipAccent: '#ff8a65'
      });
    }
  }

  // ---------- 4. Dedicated Themed Mary Machine Room ----------
  private renderMachineRoomStage(ctx: CanvasRenderingContext2D) {
    const dimText = this.machineZoom > 0.3 ? 1 - this.machineZoom * 0.6 : 1;

    const hImg = this.sprites['hero'];
    if (this.machineZoom < 0.25) {
      this.renderPhysicalMaryMachine(ctx);
      this.heroRig.draw(ctx, hImg, 108, 108, 60);
    } else {
      this.heroRig.draw(ctx, hImg, 108, 108, 60);
      ctx.fillStyle = `rgba(8, 5, 10, ${this.machineZoom * 0.7})`;
      ctx.fillRect(0, 32, W, H - 32);
      if (this.phase === 'machine' && !this.mapPeek) {
        this.hitBoxes.push({
          id: 'backdrop_close_zoom',
          x: 0,
          y: 32,
          w: W,
          h: H - 32,
          onClick: () => {
            this.machineFocused = false;
          }
        });
      }
      this.renderPhysicalMaryMachine(ctx);
    }

    // Hero Ult Gauge visibly displayed right under Hero in Machine Room too!
    if (this.machineZoom < 0.5) {
      const hx = Math.round(this.heroRig.x);
      drawPixelBar(ctx, hx - 34, 248, 68, 5, this.heroEnergy / 100, '#f5c23b', '#8f5f12');
      this.text.text(
        this.heroEnergy >= 100 ? '★ 深渊斩就绪!' : `大招 ${Math.floor(this.heroEnergy)}%`,
        hx,
        236,
        { align: 'center', color: '#ffe078', size: 9, alpha: dimText }
      );
    }

    // Remaining spin coins beside Hero
    const coinImg = this.sprites['vfx_coin_0'];
    if (coinImg && coinImg.complete) {
      for (let i = 0; i < this.maxSpinsPerVisit; i++) {
        const cx = 136 + i * 17;
        const cy = 216;
        ctx.save();
        ctx.globalAlpha = dimText;
        if (i < this.spinsLeft) {
          ctx.drawImage(coinImg, cx, cy, 14, 14);
        } else {
          ctx.fillStyle = 'rgba(14, 10, 12, 0.55)';
          ctx.fillRect(cx + 2, cy + 2, 10, 10);
        }
        ctx.restore();
      }
    }

    // Themed Machine Passive Card (restrained dark-iron plaque, zero neon glare)
    const cardX = this.machineZoom > 0.5 ? 24 : 566;
    const cardY = this.machineZoom > 0.5 ? 112 : 96;
    const cardW = 176;
    const cardH = 80;
    this.text.clearRect(cardX, cardY, cardW, cardH);
    drawIrregularPlaque(ctx, cardX, cardY, cardW, cardH, 'iron', {
      seed: 412,
      rivets: false,
      notchDepth: 2
    });
    this.text.text(this.machineVariant.name, cardX + 10, cardY + 8, {
      color: this.machineVariant.accent,
      size: 11
    });
    this.text.text(`幸运事件率 ${Math.round(this.getSurpriseChance() * 100)}%`, cardX + 10, cardY + 24, {
      color: '#bfa988',
      size: 8.8
    });
    const pChars = [...this.machineVariant.passiveDesc];
    const pLines: string[] = [];
    for (let k = 0; k < pChars.length; k += 14) {
      pLines.push(pChars.slice(k, k + 14).join(''));
    }
    pLines.slice(0, 3).forEach((ln, idx) => {
      this.text.text(ln, cardX + 10, cardY + 40 + idx * 12, {
        color: '#ddd0bc',
        size: 8.5
      });
    });

    // Clean Right-Side Action: Leave Machine Hall -> Back to Map
    const spinsDone = this.spinsLeft === 0 && this.innerSpinsLeft === 0;
    if (this.phase === 'machine' && !this.mapPeek) {
      const bx = 592;
      const by = this.machineZoom > 0.5 ? 204 : 332;
      drawIrregularPlaque(ctx, bx, by, 134, 38, spinsDone ? 'emerald' : 'wood', {
        seed: 302,
        rivets: true,
        notchDepth: 3,
        glowColor: spinsDone ? '#9cffad' : undefined
      });
      const mImg = this.sprites['ui_map'];
      if (mImg && mImg.complete) ctx.drawImage(mImg, bx + 12, by + 11, 18, 15);
      this.text.text(spinsDone ? '继续前行 →' : '离开机厅', bx + 80, by + 19, {
        align: 'center',
        baseline: 'middle',
        color: spinsDone ? '#f2ffed' : '#e6d4b8',
        size: 11.5
      });
      this.hitBoxes.push({
        id: 'btn_leave_machine',
        x: bx,
        y: by,
        w: 134,
        h: 38,
        tooltipTitle: '返回路线图',
        tooltipBody: spinsDone ? '旋转次数已用完，前往下一个地牢节点！' : '可提前离开当前机台并前往下一节点',
        onClick: () => this.returnToMap()
      });

      if (this.machineZoom > 0.7) {
        drawIrregularPlaque(ctx, bx, 56, 118, 26, 'iron', { seed: 301, rivets: false, notchDepth: 2 });
        this.text.text('退远视角 [ESC]', bx + 59, 69, {
          align: 'center',
          baseline: 'middle',
          color: '#d9ccb4',
          size: 10
        });
        this.hitBoxes.push({
          id: 'btn_zoom_out',
          x: bx,
          y: 56,
          w: 118,
          h: 26,
          onClick: () => {
            this.machineFocused = false;
          }
        });
      }
    }
  }

  private renderPhysicalMaryMachine(ctx: CanvasRenderingContext2D) {
    const tf = this.getCabinetTransform();
    const isCloseUp = this.machineZoom > 0.72;
    const isInWorldInteractive = this.machineZoom < 0.2 && this.phase === 'machine' && !this.mapPeek;
    const worldHovered = this.hoveredId === 'world_machine';
    const inInnerMode = this.innerSpinsLeft > 0 || (this.phase !== 'machine' && this.spinIsInner);

    if (isCloseUp && !this.mapPeek) {
      const bodyP = this.cabLocalToWorld(0, 0);
      this.hitBoxes.push({
        id: 'cab_body_guard',
        x: bodyP.x,
        y: bodyP.y,
        w: CAB_W * tf.scale,
        h: CAB_H * tf.scale,
        onClick: () => {}
      });
    }

    ctx.save();
    ctx.fillStyle = 'rgba(4, 2, 5, 0.72)';
    ctx.beginPath();
    ctx.ellipse(
      tf.x + CAB_W * 0.45 * tf.scale,
      tf.y + (CAB_H - 4) * tf.scale,
      CAB_W * 0.42 * tf.scale,
      10 * tf.scale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    if (isInWorldInteractive && (worldHovered || this.spinsLeft > 0 || this.innerSpinsLeft > 0)) {
      const glowA = worldHovered ? 0.34 : 0.15 + Math.sin(this.time * 4.5) * 0.06;
      ctx.save();
      ctx.globalAlpha = glowA;
      ctx.fillStyle = this.machineVariant.accent;
      ctx.beginPath();
      ctx.ellipse(tf.cx - 8, tf.cy + 4, CAB_W * 0.52 * tf.scale, CAB_H * 0.5 * tf.scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const dipY = Math.round(this.leverPull * 3 * tf.scale);
    ctx.save();
    ctx.translate(Math.round(tf.x + this.cabShakeX), Math.round(tf.y + this.cabShakeY + dipY));
    ctx.scale(tf.scale, tf.scale);

    // 1. Recessed CRT Acrylic Display (tinted cleanly by Machine Variant!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(CAB_SCR_LX - 2, CAB_SCR_LY - 2, CAB_SCR_W + 4, CAB_SCR_H + 4);
    ctx.clip();
    ctx.fillStyle = inInnerMode ? '#0b1913' : this.machineVariant.crtBg;
    ctx.fillRect(CAB_SCR_LX - 2, CAB_SCR_LY - 2, CAB_SCR_W + 4, CAB_SCR_H + 4);

    // 2. 16 Interlocking Backlit Acrylic Tiles
    for (let i = 0; i < 16; i++) {
      const tile = this.outerTiles[i];
      const def = TILE_DEFS[tile.kind];
      const loc = this.getOuterTileLocal(i);
      const isActive =
        !inInnerMode &&
        (i === this.cursorOuter || i === this.cursorOuter2 || i === this.trainHeadIdx);
      const isTileHover = isCloseUp && this.hoveredId === `outer_tile_${i}`;
      const isTrainHead = i === this.trainHeadIdx;

      ctx.save();
      if (inInnerMode) ctx.globalAlpha = 0.24;
      const yB = -Math.round(tile.bounce);

      drawBacklitAcrylicTile(ctx, loc.x, loc.y + yB, loc.w, loc.h, def.accent, def.dimColor, {
        active: isActive,
        trail: Math.max(this.trailOuter[i], isTileHover ? 0.55 : 0),
        flash: tile.flash,
        isInner: false,
        isTrainHead,
        seed: tile.id
      });
      // Subtle brass corner catalyst pin on the 4 iconic corners (0, 4, 8, 12)
      if (i % 4 === 0 && !inInnerMode) {
        ctx.fillStyle = isActive ? '#fff2b2' : 'rgba(224, 188, 114, 0.55)';
        ctx.fillRect(loc.x + 2, loc.y + yB + 2, 3, 1);
        ctx.fillRect(loc.x + 2, loc.y + yB + 2, 1, 3);
        ctx.fillRect(loc.x + loc.w - 5, loc.y + yB + 2, 3, 1);
        ctx.fillRect(loc.x + loc.w - 3, loc.y + yB + 2, 1, 3);
      }
      if (isTileHover && !isActive) {
        ctx.strokeStyle = '#fff0b8';
        ctx.lineWidth = 1;
        ctx.strokeRect(loc.x + 1.5, loc.y + yB + 1.5, loc.w - 3, loc.h - 3);
      }

      const iconImg = this.sprites[def.iconKey];
      if (iconImg && iconImg.complete && iconImg.naturalWidth > 0) {
        const flipScaleX = tile.flipAnim > 0 ? Math.abs(Math.cos(tile.flipAnim * Math.PI)) : 1;
        const iw = Math.max(2, Math.round(25 * flipScaleX));
        if (!isActive && !isTileHover && tile.flash < 0.1 && this.trailOuter[i] < 0.1 && !inInnerMode) {
          ctx.globalAlpha = 0.85;
        }
        ctx.drawImage(
          iconImg,
          Math.round(loc.x + loc.w / 2 - iw / 2),
          Math.round(loc.y + yB + 4),
          iw,
          25
        );
      }

      if (isTrainHead) {
        const tfIdx = Math.floor(this.time * 12) % 4;
        const trainImg = this.sprites[`vfx_train_${tfIdx}`];
        if (trainImg && trainImg.complete) {
          ctx.drawImage(trainImg, Math.round(loc.x - 2), Math.round(loc.y + yB - 3), 46, 36);
        }
      }
      ctx.restore();

      if (isCloseUp && !this.mapPeek) {
        const wp = this.cabLocalToWorld(loc.x, loc.y);
        this.hitBoxes.push({
          id: `outer_tile_${i}`,
          x: wp.x,
          y: wp.y,
          w: loc.w * tf.scale,
          h: loc.h * tf.scale,
          tooltipTitle: `${def.name} · 外圈`,
          tooltipBody: def.desc(this.machineLv, false),
          tooltipAccent: def.accent,
          tooltipIcon: def.iconKey
        });
      }
    }

    // 3. Central Brass Dial + 12 Themed Bulbs + 6 Inner Ring Lenses
    const midX = CAB_SCR_LX + CAB_SCR_W / 2;
    const midY = CAB_SCR_LY + CAB_SCR_H / 2;
    ctx.fillStyle = inInnerMode ? '#10241b' : this.machineVariant.crtBg;
    ctx.beginPath();
    ctx.ellipse(midX, midY, 64, 52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = inInnerMode ? '#4aff9d' : this.machineVariant.accent;
    ctx.lineWidth = inInnerMode ? 2 : 1.5;
    ctx.stroke();

    for (let b = 0; b < 12; b++) {
      const ang = (b / 12) * Math.PI * 2;
      const bx = Math.round(midX + Math.cos(ang) * 61);
      const by = Math.round(midY + Math.sin(ang) * 49);
      const litBulb = (Math.floor(this.time * (inInnerMode ? 12 : 4)) + b) % 3 === 0;
      ctx.fillStyle = litBulb ? (inInnerMode ? '#6effa8' : this.machineVariant.bulbColor) : '#382a1e';
      ctx.fillRect(bx - 1, by - 1, 2, 2);
    }

    for (let i = 0; i < 6; i++) {
      const tile = this.innerTiles[i];
      const def = TILE_DEFS[tile.kind];
      const loc = this.getInnerTileLocal(i);
      const isActive = inInnerMode && i === this.cursorInner;
      const isInnerHover = isCloseUp && this.hoveredId === `inner_tile_${i}`;
      const yB = -Math.round(tile.bounce);

      ctx.save();
      if (!inInnerMode && !isInnerHover && tile.flash <= 0.05) ctx.globalAlpha = 0.34;
      drawBacklitAcrylicTile(ctx, loc.x, loc.y + yB, loc.w, loc.h, def.accent, def.dimColor, {
        active: isActive,
        trail: Math.max(this.trailInner[i], isInnerHover ? 0.55 : 0),
        flash: tile.flash,
        isInner: true,
        seed: tile.id + 50
      });
      if (isInnerHover && !isActive) {
        ctx.strokeStyle = '#ffe680';
        ctx.lineWidth = 1;
        ctx.strokeRect(loc.x + 1.5, loc.y + yB + 1.5, loc.w - 3, loc.h - 3);
      }
      const iconImg = this.sprites[def.iconKey];
      if (iconImg && iconImg.complete) {
        const flipScaleX = tile.flipAnim > 0 ? Math.abs(Math.cos(tile.flipAnim * Math.PI)) : 1;
        const iw = Math.max(2, Math.round(19 * flipScaleX));
        ctx.drawImage(iconImg, Math.round(loc.x + loc.w / 2 - iw / 2), Math.round(loc.y + yB + 2), iw, 19);
      }
      ctx.restore();

      if (isCloseUp && !this.mapPeek) {
        const wp = this.cabLocalToWorld(loc.x, loc.y);
        this.hitBoxes.push({
          id: `inner_tile_${i}`,
          x: wp.x,
          y: wp.y,
          w: loc.w * tf.scale,
          h: loc.h * tf.scale,
          tooltipTitle: `${def.name} · 内圈2倍大奖`,
          tooltipBody: def.desc(this.machineLv, true),
          tooltipAccent: '#ffe078',
          tooltipIcon: def.iconKey
        });
      }
    }

    // 4. LED Display Well
    drawLedDisplayWell(
      ctx,
      midX - 27,
      midY - 17,
      54,
      34,
      this.phase === 'slap_window' ? '#ffd24d' : inInnerMode ? '#4aff9d' : this.machineVariant.accent
    );
    if (this.phase === 'slap_window') {
      drawPixelBar(ctx, midX - 21, midY + 9, 42, 4, Math.max(0, this.slapWindowTimer / 1.1), '#ffd24d', '#8c5d19');
    }

    ctx.fillStyle = 'rgba(230, 245, 240, 0.055)';
    for (let i = 0; i < 24; i++) {
      ctx.fillRect(CAB_SCR_LX + 12 + i, CAB_SCR_LY + 30 - i, 3, 1);
    }
    ctx.restore();

    // 5. Cabinet Shell
    const cabImg = this.sprites['cabinet'];
    if (cabImg && cabImg.complete && cabImg.naturalWidth > 0) {
      ctx.drawImage(cabImg, 0, 0, CAB_W, CAB_H);
    }

    const leverHover = this.hoveredId === 'cab_lever';
    if (this.leverPull > 0.05 || (leverHover && isCloseUp)) {
      ctx.fillStyle =
        this.leverPull > 0.05
          ? `rgba(255, 110, 70, ${this.leverPull * 0.75})`
          : 'rgba(255, 215, 110, 0.32)';
      ctx.fillRect(292, 102, 7, Math.max(24, Math.round(this.leverPull * 74)));
    }

    // 6. Sleek Recessed Cast-Iron Control Faceplate + 4 Chunky Backlit Mechanical Arcade Key-Switches!
    drawArcadeControlFaceplate(ctx, 26, 270, 228, 44);
    const keyY = 278;
    const keyH = 29;
    const refCost = this.getRefreshCost();
    const canRef = this.phase === 'machine' && !this.mapPeek && this.gold >= refCost;
    const upgCost = this.machineLv < 5 ? MACHINE_TIERS[this.machineLv - 1].upgradeCost : 0;
    const canUpg = this.phase === 'machine' && !this.mapPeek && this.machineLv < 5 && this.gold >= upgCost;
    const canSlap =
      this.slapsLeft > 0 &&
      !this.mapPeek &&
      (this.phase === 'slap_window' || (this.phase === 'spinning' && this.spinStepsRemaining <= 6));
    const canSpin = this.phase === 'machine' && !this.mapPeek && (this.spinsLeft > 0 || this.innerSpinsLeft > 0);

    const refPressed = (this.buttonPressAnim['refresh'] ?? 0) > 0 || (this.mouseDown && this.hoveredId === 'btn_refresh');
    const upgPressed = (this.buttonPressAnim['upgrade'] ?? 0) > 0 || (this.mouseDown && this.hoveredId === 'btn_upgrade');
    const slapPressed = (this.buttonPressAnim['slap'] ?? 0) > 0 || (this.mouseDown && this.hoveredId === 'btn_slap');
    const spinPressed = (this.buttonPressAnim['spin'] ?? 0) > 0 || (this.mouseDown && this.hoveredId === 'btn_spin');

    drawArcadeKeySwitch(ctx, 32, keyY, 46, keyH, canRef ? 'steel' : 'disabled', {
      hovered: isCloseUp && this.hoveredId === 'btn_refresh',
      pressed: refPressed
    });
    drawArcadeKeySwitch(ctx, 84, keyY, 46, keyH, canUpg ? 'gold' : 'disabled', {
      hovered: isCloseUp && this.hoveredId === 'btn_upgrade',
      pressed: upgPressed
    });
    drawArcadeKeySwitch(ctx, 136, keyY, 44, keyH, canSlap ? 'amber' : 'disabled', {
      hovered: isCloseUp && this.hoveredId === 'btn_slap',
      pressed: slapPressed,
      pulse: canSlap ? 0.5 + Math.sin(this.time * 12) * 0.5 : 0
    });
    drawArcadeKeySwitch(ctx, 186, keyY, 62, keyH, canSpin ? (this.innerSpinsLeft > 0 ? 'emerald' : 'ruby') : 'disabled', {
      hovered: isCloseUp && (this.hoveredId === 'btn_spin' || this.hoveredId === 'cab_lever'),
      pressed: spinPressed,
      pulse: canSpin ? 0.35 + Math.sin(this.time * 4.5) * 0.25 : 0
    });

    ctx.restore();

    // 7. Crisp Pixel Text on Close-Up Cabinet (Embedded cleanly INSIDE each mechanical keycap!)
    if (this.machineZoom > 0.55) {
      const tAlpha = Math.min(1, (this.machineZoom - 0.55) / 0.35);
      const marqueePt = this.cabLocalToWorld(140, 48);
      const stars = '★'.repeat(this.machineLv) + '☆'.repeat(5 - this.machineLv);
      this.text.text(
        inInnerMode ? '✦ 内圈狂欢模式 ✦' : `${this.machineVariant.name} Lv.${this.machineLv} ${stars}`,
        marqueePt.x + this.shakeOffX,
        marqueePt.y + this.shakeOffY,
        {
          align: 'center',
          baseline: 'middle',
          color: inInnerMode ? '#8ce0aa' : this.machineVariant.accent,
          size: 10.5,
          alpha: tAlpha
        }
      );

      const ledPt = this.cabLocalToWorld(CAB_SCR_LX + CAB_SCR_W / 2, CAB_SCR_LY + CAB_SCR_H / 2 - 2);
      if (this.phase === 'slap_window') {
        const blink = Math.floor(this.time * 10) % 2 === 0;
        this.text.led('拍机!', ledPt.x + this.shakeOffX, ledPt.y - 3 + this.shakeOffY, 12, blink ? '#f2d072' : '#d96b43');
      } else if (this.innerSpinsLeft > 0 || (this.phase !== 'machine' && this.spinIsInner)) {
        this.text.led(`IN ${String(this.innerSpinsLeft).padStart(2, '0')}`, ledPt.x + this.shakeOffX, ledPt.y + this.shakeOffY, 11.5, '#7de0a3');
      } else if (this.nextMult > 1) {
        this.text.led(`×${this.nextMult}`, ledPt.x + this.shakeOffX, ledPt.y + this.shakeOffY, 13.5, '#e89c46');
      } else {
        this.text.led(
          `${String(this.spinsLeft).padStart(2, '0')}`,
          ledPt.x + this.shakeOffX,
          ledPt.y - 3 + this.shakeOffY,
          13.5,
          this.spinsLeft > 0 ? '#e0584d' : '#6e322e'
        );
        this.text.text('剩余次数', ledPt.x + this.shakeOffX, ledPt.y + 8 + this.shakeOffY, {
          align: 'center',
          baseline: 'middle',
          color: '#b89f80',
          size: 7.5,
          alpha: tAlpha
        });
      }

      // Crisp 2-line embedded keycap labels (moves down 3px when keycap is pressed!)
      const keys: Array<{ cx: number; top: string; sub: string; col: string; subCol: string; pressed: boolean }> = [
        {
          cx: 55,
          top: '洗盘',
          sub: refCost === 0 ? '免费' : `${refCost}G`,
          col: canRef ? '#dff6fa' : '#706568',
          subCol: canRef ? '#9cdbe6' : '#574e51',
          pressed: refPressed
        },
        {
          cx: 107,
          top: '升本',
          sub: this.machineLv >= 5 ? 'MAX' : `${upgCost}G`,
          col: canUpg ? '#fff0c7' : '#706568',
          subCol: canUpg ? '#f2ce7e' : '#574e51',
          pressed: upgPressed
        },
        {
          cx: 158,
          top: '拍机',
          sub: `×${this.slapsLeft}`,
          col: canSlap ? '#fff2d1' : '#7a6d65',
          subCol: canSlap ? '#ffd485' : '#5c524c',
          pressed: slapPressed
        },
        {
          cx: 217,
          top: this.innerSpinsLeft > 0 ? '内圈' : '启动',
          sub: this.innerSpinsLeft > 0 ? `×${this.innerSpinsLeft}` : 'SPACE',
          col: canSpin ? '#fff4eb' : '#706568',
          subCol: canSpin ? (this.innerSpinsLeft > 0 ? '#b8f2cc' : '#f7c5be') : '#574e51',
          pressed: spinPressed
        }
      ];
      for (const k of keys) {
        const yOff = k.pressed ? 2 : -1;
        const pTop = this.cabLocalToWorld(k.cx, keyY + 8 + yOff);
        const pSub = this.cabLocalToWorld(k.cx, keyY + 19 + yOff);
        this.text.text(k.top, pTop.x + this.shakeOffX, pTop.y + this.shakeOffY, {
          align: 'center',
          baseline: 'middle',
          color: k.col,
          size: 9.5,
          alpha: tAlpha
        });
        this.text.text(k.sub, pSub.x + this.shakeOffX, pSub.y + this.shakeOffY, {
          align: 'center',
          baseline: 'middle',
          color: k.subCol,
          size: 7.5,
          alpha: tAlpha
        });
      }
    }

    // 8. Hitboxes
    if (isInWorldInteractive) {
      const bw = CAB_W * tf.scale;
      const bh = CAB_H * tf.scale;
      this.hitBoxes.push({
        id: 'world_machine',
        x: tf.x,
        y: tf.y,
        w: bw,
        h: bh,
        onClick: () => {
          this.machineFocused = true;
          audio.playRefresh();
        }
      });

      const floatY = Math.sin(this.time * 4) * 2.5;
      const label =
        this.innerSpinsLeft > 0
          ? `✦ 点击进入内圈 (${this.innerSpinsLeft}) ✦`
          : this.spinsLeft > 0
            ? `点击操作【${this.machineVariant.name}】· 剩 ${this.spinsLeft} 次`
            : '点击查看 / 升级机台';
      this.text.text(label, tf.cx - 8 + this.shakeOffX, tf.y - 16 + floatY + this.shakeOffY, {
        align: 'center',
        color: worldHovered ? '#fff2a6' : this.machineVariant.accent,
        size: 10.5
      });
    } else if (isCloseUp && !this.mapPeek) {
      const addCabHit = (
        id: string,
        lx: number,
        ly: number,
        lw: number,
        lh: number,
        title: string,
        body: string,
        onClick: () => void
      ) => {
        const p = this.cabLocalToWorld(lx, ly);
        this.hitBoxes.push({
          id,
          x: p.x,
          y: p.y,
          w: lw * tf.scale,
          h: lh * tf.scale,
          tooltipTitle: title,
          tooltipBody: body,
          onClick
        });
      };

      addCabHit(
        'btn_refresh',
        32,
        274,
        46,
        34,
        '洗盘刷新 [R]',
        `花费 ${refCost} 金币重新排布 16 格（四角固定高价值催化格）`,
        () => this.refreshBoard()
      );
      addCabHit(
        'btn_upgrade',
        84,
        274,
        46,
        34,
        `机台升本 (Lv.${this.machineLv}/5)`,
        this.machineLv >= 5 ? '已达到最高级【深渊黄金机皇】' : `花费 ${upgCost}G 升至 Lv.${this.machineLv + 1}，将低阶格进化为重剑/增幅/问号并提升幸运率`,
        () => this.upgradeMachine()
      );
      addCabHit(
        'btn_slap',
        136,
        274,
        44,
        34,
        '拍机箱 [空格]',
        '跑马灯减速或刚停下时拍击机箱，硬生生把灯光震进下一格 (+1格)！',
        () => this.triggerSlap()
      );
      addCabHit(
        'btn_spin',
        186,
        274,
        62,
        34,
        this.innerSpinsLeft > 0 ? '内圈狂欢 [空格]' : '投币开转 [空格]',
        this.innerSpinsLeft > 0 ? '免费开启高倍率内圈旋转！' : '按下红色主控键投币开转（也可拉动右侧红球拉杆）',
        () => this.startSpin()
      );
      addCabHit(
        'cab_lever',
        274,
        88,
        44,
        165,
        '机械拉杆 [空格]',
        '拉动红球拉杆直接投币开转！',
        () => this.startSpin()
      );
    }
  }

  // ---------- 5. Dedicated Black Market Shop Room (restrained antique merchant counter) ----------
  private renderShopRoomStage(ctx: CanvasRenderingContext2D) {
    drawIrregularPlaque(ctx, 114, 78, 540, 296, 'wood', {
      seed: 606,
      rivets: true,
      notchDepth: 5
    });

    this.text.text('地下黑市 · 装备与休整', 384, 102, {
      align: 'center',
      baseline: 'middle',
      color: '#e6c27a',
      size: 13.5
    });

    this.shopOffers.slice(0, 3).forEach((eq, idx) => {
      const cx = 136 + idx * 124;
      const cy = 134;
      const canBuy = this.gold >= eq.cost;
      const hov = this.hoveredId === `shop_item_${idx}`;
      drawIrregularPlaque(ctx, cx, cy, 114, 154, canBuy ? 'parchment' : 'iron', {
        seed: 610 + idx,
        rivets: false,
        notchDepth: 3,
        glowColor: hov && canBuy ? eq.accent : undefined
      });
      const img = this.sprites[eq.iconKey];
      if (img && img.complete) ctx.drawImage(img, cx + 37, cy + 14, 40, 40);
      this.text.text(eq.name, cx + 57, cy + 68, {
        align: 'center',
        baseline: 'middle',
        color: canBuy ? eq.accent : '#8c7e74',
        size: 11
      });
      this.text.text(eq.shortStat, cx + 57, cy + 88, {
        align: 'center',
        baseline: 'middle',
        color: '#dfd0b8',
        size: 9.5
      });

      drawIrregularPlaque(ctx, cx + 17, cy + 114, 80, 26, canBuy ? 'bronze' : 'iron', {
        seed: 630 + idx,
        rivets: false,
        notchDepth: 2
      });
      this.text.text(`${eq.cost}G 购买`, cx + 57, cy + 127, {
        align: 'center',
        baseline: 'middle',
        color: canBuy ? '#f5e4bc' : '#7a6c64',
        size: 10
      });

      this.hitBoxes.push({
        id: `shop_item_${idx}`,
        x: cx,
        y: cy,
        w: 114,
        h: 154,
        tooltipTitle: eq.name,
        tooltipBody: eq.desc,
        tooltipAccent: eq.accent,
        tooltipIcon: eq.iconKey,
        onClick: () => this.buyEquipment(idx)
      });
    });

    const hx = 508;
    const hy = 134;
    const canHeal = !this.shopHealUsed && this.gold >= 5 && this.heroHp < this.heroMaxHp;
    const healHov = this.hoveredId === 'shop_heal';
    drawIrregularPlaque(ctx, hx, hy, 122, 154, canHeal ? 'arcane' : 'iron', {
      seed: 650,
      rivets: false,
      notchDepth: 3,
      glowColor: healHov && canHeal ? '#73c998' : undefined
    });
    const pot = this.sprites['icon_potion'];
    if (pot && pot.complete) ctx.drawImage(pot, hx + 41, hy + 14, 40, 40);
    this.text.text('魔药疗伤', hx + 61, hy + 68, {
      align: 'center',
      baseline: 'middle',
      color: canHeal ? '#73c998' : '#85786e',
      size: 11
    });
    this.text.text('+38 生命值', hx + 61, hy + 88, {
      align: 'center',
      baseline: 'middle',
      color: '#dfd0b8',
      size: 9.5
    });
    drawIrregularPlaque(ctx, hx + 21, hy + 114, 80, 26, canHeal ? 'emerald' : 'iron', {
      seed: 651,
      rivets: false,
      notchDepth: 2
    });
    this.text.text(this.shopHealUsed ? '已使用' : '5G 治疗', hx + 61, hy + 127, {
      align: 'center',
      baseline: 'middle',
      color: canHeal ? '#eefae8' : '#7a6c64',
      size: 10
    });
    this.hitBoxes.push({
      id: 'shop_heal',
      x: hx,
      y: hy,
      w: 122,
      h: 154,
      tooltipTitle: '黑市秘药',
      tooltipBody: '花费 5 金币回复 38 点生命值（每次进店限 1 次）',
      tooltipAccent: '#57eb95',
      tooltipIcon: 'icon_potion',
      onClick: () => this.buyCampfireHeal()
    });

    const canReroll = this.gold >= 2;
    drawIrregularPlaque(ctx, 250, 316, 114, 34, canReroll ? 'bronze' : 'iron', {
      seed: 641,
      rivets: false,
      notchDepth: 2
    });
    this.text.text('刷新货架 2G', 307, 333, {
      align: 'center',
      baseline: 'middle',
      color: canReroll ? '#ffe078' : '#7a6c64',
      size: 10.5
    });
    this.hitBoxes.push({
      id: 'btn_shop_reroll',
      x: 250,
      y: 316,
      w: 114,
      h: 34,
      onClick: () => this.rerollShop()
    });

    drawIrregularPlaque(ctx, 396, 316, 134, 34, 'emerald', {
      seed: 642,
      rivets: true,
      notchDepth: 3
    });
    this.text.text('离开黑市 →', 463, 333, {
      align: 'center',
      baseline: 'middle',
      color: '#f2ffed',
      size: 11
    });
    this.hitBoxes.push({
      id: 'btn_shop_leave',
      x: 396,
      y: 316,
      w: 134,
      h: 34,
      onClick: () => this.returnToMap()
    });
  }

  // ---------- 6. Rare Hex Altar Stage (clean hierarchy, hover-only highlight) ----------
  private renderHexAltarStage(ctx: CanvasRenderingContext2D) {
    this.text.text(this.hexFromAltar ? '海克斯祭坛' : '精英战利品 · 海克斯符印', 384, 68, {
      align: 'center',
      baseline: 'middle',
      color: '#e6d0a3',
      size: 15
    });
    this.text.text(
      this.hexFromAltar ? '择一铭刻规则符印（附赠赐福：+3攻 · +12上限 · 回16血）' : '选择 1 枚改变流派的规则符印',
      384,
      90,
      {
        align: 'center',
        baseline: 'middle',
        color: '#9db8a6',
        size: 9.5
      }
    );

    this.hexChoices.forEach((hex, idx) => {
      const cx = 114 + idx * 188;
      const cy = 116;
      const theme =
        hex.rarity === 'prismatic' ? 'crimson' : hex.rarity === 'gold' ? 'bronze' : 'iron';
      const accent =
        hex.rarity === 'prismatic' ? '#d988a8' : hex.rarity === 'gold' ? '#e0bc5c' : '#bfc7cf';
      const tag = hex.rarity === 'prismatic' ? '彩色 · 质变' : hex.rarity === 'gold' ? '金色 · 强化' : '银色 · 增益';
      const hov = this.hoveredId === `pick_hex_${idx}`;

      drawIrregularPlaque(ctx, cx, cy, 168, 214, theme, {
        seed: 200 + idx,
        rivets: true,
        glowColor: hov ? '#f2e0b6' : undefined,
        notchDepth: 4
      });

      this.text.text(tag, cx + 84, cy + 24, {
        align: 'center',
        baseline: 'middle',
        color: accent,
        size: 9.5
      });
      this.text.text(hex.name, cx + 84, cy + 54, {
        align: 'center',
        baseline: 'middle',
        color: '#fff4d6',
        size: 13.5
      });

      const chars = [...hex.desc];
      const lines: string[] = [];
      for (let k = 0; k < chars.length; k += 12) {
        lines.push(chars.slice(k, k + 12).join(''));
      }
      lines.forEach((ln, li) => {
        this.text.text(ln, cx + 84, cy + 98 + li * 18, {
          align: 'center',
          baseline: 'middle',
          color: '#e8d8be',
          size: 10.5
        });
      });

      drawIrregularPlaque(ctx, cx + 38, cy + 166, 92, 28, 'emerald', {
        seed: 250 + idx,
        rivets: false,
        notchDepth: 2
      });
      this.text.text('铭刻符印', cx + 84, cy + 180, {
        align: 'center',
        baseline: 'middle',
        color: '#f0ffeb',
        size: 10.5
      });

      this.hitBoxes.push({
        id: `pick_hex_${idx}`,
        x: cx,
        y: cy,
        w: 168,
        h: 214,
        onClick: () => this.pickHex(hex)
      });
    });
  }

  // ---------- VFX, Title, End, Tooltips ----------
  private renderVfxAndCoins(ctx: CanvasRenderingContext2D) {
    if (this.coinToss) {
      const u = Math.min(1, this.coinToss.t / this.coinToss.duration);
      const x = this.coinToss.sx + (this.coinToss.tx - this.coinToss.sx) * u;
      const y =
        this.coinToss.sy +
        (this.coinToss.ty - this.coinToss.sy) * u -
        Math.sin(u * Math.PI) * 58;
      const cf = Math.floor(u * 12) % 4;
      const cImg = this.sprites[`vfx_coin_${cf}`];
      if (cImg && cImg.complete) {
        ctx.drawImage(cImg, Math.round(x - 10), Math.round(y - 10), 20, 20);
      }
    }

    for (const c of this.bouncingCoins) {
      const cf = Math.floor(c.life * 14) % 4;
      const cImg = this.sprites[`vfx_coin_${cf}`];
      if (cImg && cImg.complete) {
        ctx.drawImage(cImg, Math.round(c.x - 8), Math.round(c.y - 8), 16, 16);
      }
    }

    for (const o of this.orbs) {
      const img = o.iconKey ? this.sprites[o.iconKey] : undefined;
      if (img && img.complete) {
        ctx.drawImage(img, Math.round(o.x - 10), Math.round(o.y - 10), 20, 20);
      } else {
        ctx.fillStyle = o.color;
        ctx.fillRect(Math.round(o.x - 4), Math.round(o.y - 4), 8, 8);
      }
    }

    for (const v of this.spriteVfx) {
      const img = this.sprites[`${v.prefix}_${v.frame}`];
      if (!img || !img.complete) continue;
      ctx.save();
      ctx.translate(Math.round(v.x), Math.round(v.y));
      if (v.flipX) ctx.scale(-1, 1);
      ctx.drawImage(img, -Math.round(v.size / 2), -Math.round(v.size / 2), v.size, v.size);
      ctx.restore();
    }

    // Restrained Grounded Shockwaves & Shield Ripples
    for (const sw of this.shockwaves) {
      if (sw.t < 0) continue;
      const u = Math.min(1, sw.t / sw.dur);
      const r = sw.rStart + (sw.rEnd - sw.rStart) * (1 - Math.pow(1 - u, 2));
      ctx.save();
      ctx.globalAlpha = (1 - u) * 0.58;
      if (sw.flatY) {
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(1, 2.8 * (1 - u));
        ctx.beginPath();
        ctx.ellipse(sw.x, sw.y, r, Math.max(4, r * 0.2), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(1, 2.5 * (1 - u));
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Restrained Wraith Necrotic Tether Beam
    for (const bm of this.battleBeams) {
      const u = Math.min(1, bm.t / bm.dur);
      const alpha = u < 0.2 ? u / 0.2 : 1 - (u - 0.2) / 0.8;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha * 0.65);
      ctx.strokeStyle = bm.colorA;
      ctx.lineWidth = bm.width * 0.65;
      ctx.beginPath();
      ctx.moveTo(bm.sx, bm.sy);
      ctx.lineTo(bm.tx, bm.ty);
      ctx.stroke();

      ctx.strokeStyle = bm.colorB;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = this.time * 75;
      ctx.beginPath();
      ctx.moveTo(bm.sx, bm.sy);
      ctx.lineTo(bm.tx, bm.ty);
      ctx.stroke();
      ctx.restore();
    }

    // Arcing Acid Globs, Stolen Coins & Drained Soul Orbs
    for (const pr of this.battleProjectiles) {
      if (pr.t < 0) continue;
      const u = Math.min(1, pr.t / pr.dur);
      const x = pr.sx + (pr.tx - pr.sx) * u;
      const y = pr.sy + (pr.ty - pr.sy) * u - Math.sin(u * Math.PI) * pr.arcH;
      if (pr.iconKey && this.sprites[pr.iconKey]?.complete) {
        ctx.drawImage(this.sprites[pr.iconKey], Math.round(x - pr.size / 2), Math.round(y - pr.size / 2), pr.size, pr.size);
      } else {
        ctx.fillStyle = '#090609';
        ctx.fillRect(Math.round(x - pr.size / 2 - 1), Math.round(y - pr.size / 2 - 1), pr.size + 2, pr.size + 2);
        ctx.fillStyle = pr.color;
        ctx.fillRect(Math.round(x - pr.size / 2), Math.round(y - pr.size / 2), pr.size, pr.size);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(Math.round(x - pr.size / 2 + 1), Math.round(y - pr.size / 2 + 1), 2, 2);
      }
    }
  }

  private renderTitleOverlay(ctx: CanvasRenderingContext2D) {
    // Dignified, atmospheric Pixel-Art Underground Arcade Hall Title Screen (restrained, high-craft!)
    // 1. Deep shadow vignette on left for crisp editorial title readability + warm stage light on right
    ctx.fillStyle = 'rgba(8, 5, 10, 0.56)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(7, 4, 9, 0.42)';
    ctx.fillRect(0, 0, 336, H);

    const flicker = Math.sin(this.time * 5.2) * 0.012;
    ctx.fillStyle = `rgba(226, 166, 76, ${0.09 + flicker})`;
    ctx.beginPath();
    ctx.ellipse(534, 350, 155, 28, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Subtle looming Boss silhouette in far-right stone shadow
    const bImg = this.sprites['enemy_boss'];
    if (bImg && bImg.complete) {
      const bob = Math.sin(this.time * 2.0) * 2;
      ctx.save();
      ctx.globalAlpha = 0.54;
      ctx.drawImage(bImg, 622, Math.round(224 + bob), 134, 134);
      ctx.restore();
    }

    // 3. Calm Antique Physical Little Mary Cabinet on Center-Right (gentle slow single-light attract patrol)
    const cabScale = 0.68;
    const cabX = 434;
    const cabY = 82;
    ctx.save();
    ctx.translate(cabX, cabY);
    ctx.scale(cabScale, cabScale);

    ctx.fillStyle = 'rgba(4, 2, 6, 0.72)';
    ctx.beginPath();
    ctx.ellipse(CAB_W * 0.46, CAB_H - 4, CAB_W * 0.44, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#120d10';
    ctx.fillRect(CAB_SCR_LX - 2, CAB_SCR_LY - 2, CAB_SCR_W + 4, CAB_SCR_H + 4);
    for (let i = 0; i < 16; i++) {
      const tile = this.outerTiles[i];
      if (!tile) continue;
      const def = TILE_DEFS[tile.kind];
      const loc = this.getOuterTileLocal(i);
      const isLit = i === this.titleAttractCursor;
      const isTrail = i === (this.titleAttractCursor + 15) % 16;
      drawBacklitAcrylicTile(ctx, loc.x, loc.y, loc.w, loc.h, def.accent, def.dimColor, {
        active: isLit,
        trail: isTrail ? 0.45 : 0,
        flash: 0,
        isInner: false,
        seed: tile.id
      });
      const iconImg = this.sprites[def.iconKey];
      if (iconImg && iconImg.complete) {
        ctx.save();
        if (!isLit && !isTrail) ctx.globalAlpha = 0.72;
        ctx.drawImage(iconImg, loc.x + 7, loc.y + 4, 25, 25);
        ctx.restore();
      }
    }
    drawLedDisplayWell(ctx, CAB_SCR_LX + 56, CAB_SCR_LY + 68, 112, 52, '#7d5f32');
    const cabImg = this.sprites['cabinet'];
    if (cabImg && cabImg.complete) {
      ctx.drawImage(cabImg, 0, 0, CAB_W, CAB_H);
    }
    ctx.restore();

    this.text.led(
      'COINBOUND',
      cabX + (CAB_SCR_LX + CAB_SCR_W / 2) * cabScale,
      cabY + (CAB_SCR_LY + 94) * cabScale,
      9.5,
      '#d9aa52',
      false
    );

    // 4. Hero standing ready in calm breathing stance
    const hImg = this.sprites['hero'];
    if (hImg && hImg.complete) {
      const hb = Math.sin(this.time * 2.8);
      ctx.save();
      ctx.fillStyle = 'rgba(5, 3, 6, 0.65)';
      ctx.fillRect(350, 358, 56, 7);
      ctx.translate(378, 362);
      ctx.scale(1 - hb * 0.018, 1 + hb * 0.024);
      ctx.drawImage(hImg, -52, -104, 104, 104);
      ctx.restore();
    }

    // 5. Left Editorial Title Composition (clean typography, brass ornament rule, generous breathing room!)
    const titleCx = 174;
    this.text.text('投 币 深 渊', titleCx, 126, {
      align: 'center',
      baseline: 'middle',
      color: '#e8c474',
      size: 30
    });

    // Delicate antique brass horizontal rule with center diamond ornament
    ctx.fillStyle = 'rgba(186, 146, 86, 0.55)';
    ctx.fillRect(62, 156, 98, 1);
    ctx.fillRect(188, 156, 98, 1);
    ctx.fillStyle = '#e0bc6a';
    ctx.beginPath();
    ctx.moveTo(titleCx, 151);
    ctx.lineTo(titleCx + 5, 156);
    ctx.lineTo(titleCx, 161);
    ctx.lineTo(titleCx - 5, 156);
    ctx.closePath();
    ctx.fill();

    this.text.text('COINBOUND · 地下玛莉机地牢', titleCx, 178, {
      align: 'center',
      baseline: 'middle',
      color: '#bfa98a',
      size: 10.5
    });

    this.text.text('转盘构筑  ·  三幕探险  ·  黑市海克斯', titleCx, 214, {
      align: 'center',
      baseline: 'middle',
      color: '#8f7d67',
      size: 9.5
    });

    // Single dignified carved Start Button (hover highlights softly, zero spinning clutter)
    const btnX = 68;
    const btnY = 266;
    const btnW = 212;
    const btnH = 44;
    const btnHov = this.hoveredId === 'btn_start_run';
    drawIrregularPlaque(ctx, btnX, btnY, btnW, btnH, 'crimson', {
      seed: 333,
      rivets: true,
      notchDepth: 3,
      glowColor: btnHov ? '#e8c474' : undefined,
      pressed: btnHov && this.mouseDown
    });
    this.text.text('投币启程 · START', btnX + btnW / 2, btnY + btnH / 2, {
      align: 'center',
      baseline: 'middle',
      color: btnHov ? '#ffffff' : '#f2e0bc',
      size: 13
    });

    this.text.text('按 SPACE 或点击进入路线图', titleCx, btnY + 62, {
      align: 'center',
      baseline: 'middle',
      color: '#7a6b59',
      size: 9
    });

    this.hitBoxes = [
      {
        id: 'btn_start_run',
        x: btnX,
        y: btnY,
        w: btnW,
        h: btnH,
        onClick: () => this.startNewRun()
      }
    ];
  }

  private renderEndOverlay(ctx: CanvasRenderingContext2D) {
    const won = this.phase === 'victory';
    this.text.clearRect(0, 32, W, H - 32);
    ctx.fillStyle = 'rgba(8, 5, 10, 0.84)';
    ctx.fillRect(0, 0, W, H);
    this.hitBoxes = [];

    drawIrregularPlaque(ctx, 198, 114, 372, 202, won ? 'bronze' : 'crimson', {
      seed: 404,
      rivets: true,
      glowColor: won ? '#ffd24d' : '#ff5959',
      notchDepth: 5
    });
    this.text.text(won ? '通关三幕地下街机厅!!' : '赌徒陨落深渊…', 384, 152, {
      align: 'center',
      baseline: 'middle',
      color: won ? '#ffe078' : '#ff7b7b',
      size: 17
    });
    this.text.text(
      `已探索 ${this.completedCount}/11 节点 · 攻击 ${this.heroAtk} · 护甲 ${this.heroArmor} · 机台 Lv.${this.machineLv}`,
      384,
      192,
      { align: 'center', baseline: 'middle', color: '#e6d6be', size: 10.5 }
    );
    this.text.text(
      `持有海克斯 ${this.hexes.length} 枚 · 装备 ${Object.values(this.equipped).filter(Boolean).length}/3 件`,
      384,
      216,
      { align: 'center', baseline: 'middle', color: '#cbb694', size: 10 }
    );

    drawIrregularPlaque(ctx, 294, 256, 180, 36, 'emerald', {
      seed: 405,
      rivets: true,
      glowColor: '#9cffad'
    });
    this.text.text('再来一局 · RETRY', 384, 274, {
      align: 'center',
      baseline: 'middle',
      color: '#f2ffed',
      size: 12
    });

    this.hitBoxes.push({
      id: 'btn_retry',
      x: 294,
      y: 256,
      w: 180,
      h: 36,
      onClick: () => this.startNewRun()
    });
  }

  private updateHoveredTooltip(ctx: CanvasRenderingContext2D) {
    let found: HitBox | null = null;
    if (this.mouseX >= 0 && this.mouseY >= 0) {
      for (let i = this.hitBoxes.length - 1; i >= 0; i--) {
        const hb = this.hitBoxes[i];
        if (
          this.mouseX >= hb.x &&
          this.mouseX <= hb.x + hb.w &&
          this.mouseY >= hb.y &&
          this.mouseY <= hb.y + hb.h
        ) {
          found = hb;
          break;
        }
      }
    }
    this.hoveredId = found ? found.id : null;
    this.canvas.style.cursor =
      found?.onClick && found.id !== 'cab_body_guard' && found.id !== 'backdrop_close_zoom'
        ? 'pointer'
        : 'default';

    if (found && found.tooltipTitle) {
      const hasIcon = !!(found.tooltipIcon && this.sprites[found.tooltipIcon]?.complete);
      const tw = hasIcon ? 248 : 226;
      const chars = [...(found.tooltipBody ?? '')];
      const lines: string[] = [];
      for (let k = 0; k < chars.length; k += 17) {
        lines.push(chars.slice(k, k + 17).join(''));
      }
      const th = Math.max(hasIcon ? 46 : 34, 30 + lines.length * 14);
      let tx = Math.round(this.mouseX + 12);
      let ty = Math.round(this.mouseY - th - 6);
      if (tx + tw > W - 6) tx = Math.round(this.mouseX - tw - 10);
      if (ty < 36) ty = Math.round(this.mouseY + 14);

      // CRITICAL: Clear underlying #text-canvas pixels inside the tooltip bounds so
      // lower-layer labels NEVER bleed through (100% crisp solid tooltip window!)
      this.text.clearRect(tx, ty, tw, th);

      drawIrregularPlaque(ctx, tx, ty, tw, th, 'iron', {
        seed: 313,
        rivets: false,
        notchDepth: 2,
        glowColor: found.tooltipAccent ?? '#cbb694'
      });

      const textStartX = hasIcon ? tx + 34 : tx + 9;
      if (hasIcon && found.tooltipIcon) {
        const iconImg = this.sprites[found.tooltipIcon];
        ctx.drawImage(iconImg, tx + 7, ty + 8, 22, 22);
      }

      this.text.text(found.tooltipTitle, textStartX, ty + 7, {
        color: found.tooltipAccent ?? '#ffe078',
        size: 10.5
      });
      lines.forEach((ln, idx) => {
        this.text.text(ln, textStartX, ty + 23 + idx * 14, {
          color: '#f2e4cc',
          size: 9.5,
          weight: 'normal'
        });
      });
    }
  }
}
