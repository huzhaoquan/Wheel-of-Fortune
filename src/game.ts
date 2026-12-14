import { BouncingCoin, CharacterRig, DustMote } from './animator';
import { audio } from './audio';
import {
  ENEMIES,
  EQUIPMENTS,
  HEXES,
  INNER_RING_KINDS,
  MACHINE_TIERS,
  TILE_DEFS
} from './data';
import {
  drawBacklitAcrylicTile,
  drawEmbeddedArcadeButton,
  drawIrregularPlaque,
  drawLedDisplayWell,
  drawPixelBar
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
  Particle,
  SpriteVfx,
  TileInstance,
  TileKind
} from './types';
import { CrispTextLayer } from './uiText';

const W = 768;
const H = 432;

// Full Close-Up Physical Cabinet Metrics (matches cabinet.png: 317x412)
// Transparent CRT Screen cavity inside cabinet.png: x=28..252 (w=224), y=75..267 (h=192)
const CAB_W = 317;
const CAB_H = 412;
const CAB_SCR_LX = 28;
const CAB_SCR_LY = 75;
const CAB_SCR_W = 224;
const CAB_SCR_H = 192;

// 16 Interlocking Backlit Acrylic Tiles (5x5 perimeter) with generous inner bezel breathing room
const TILE_W = 40;
const TILE_H = 33;
const TILE_STEP_X = 41; // 1px iron mullion seam
const TILE_STEP_Y = 34;
const LOOP_LX = CAB_SCR_LX + Math.floor((CAB_SCR_W - (TILE_STEP_X * 4 + TILE_W)) / 2);
const LOOP_LY = CAB_SCR_LY + Math.floor((CAB_SCR_H - (TILE_STEP_Y * 4 + TILE_H)) / 2) + 2;

const OUTER_GRID_COORDS: Array<[number, number]> = [
  [0, 0], [1, 0], [2, 0], [3, 0], [4, 0],
  [4, 1], [4, 2], [4, 3],
  [4, 4], [3, 4], [2, 4], [1, 4], [0, 4],
  [0, 3], [0, 2], [0, 1]
];

// 6 Inner Ring Backlit Lenses inside the 3x3 central brass dial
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

// In-world vs Close-Up Cabinet Poses (center-X, center-Y, scale)
const WORLD_CAB_CX = 388;
const WORLD_CAB_CY = 246;
const WORLD_CAB_SCALE = 0.44;

const ZOOM_CAB_CX = 396;
const ZOOM_CAB_CY = 216;
const ZOOM_CAB_SCALE = 1.0;

// Combatants on Full-Screen Dungeon Floor
const FLOOR_Y = 358;
const HERO_WORLD_X = 186;
const ENEMY_WORLD_X = 582;
const HERO_BATTLE_X = 256;
const ENEMY_BATTLE_X = 512;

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

  // Game State
  public phase: GamePhase = 'title';
  private machineFocused = false;
  private machineZoom = 0; // smooth 0 (in-world prop) -> 1 (close-up interactive detail)
  private shopOpen = false;
  private stageIndex = 0;
  private machineLv = 1;
  private gold = 7;
  private spinsLeft = 5;
  private maxSpinsPerStage = 5;
  private slapsLeft = 1;
  private refreshesThisStage = 0;
  private spinsThisStage = 0;
  private nextMult = 1;
  private innerSpinsLeft = 0;
  private stageKindCounts: Partial<Record<TileKind, number>> = {};

  // Hero Stats
  private heroHp = 90;
  private heroMaxHp = 90;
  private heroAtk = 11;
  private heroCrit = 8;
  private heroArmor = 1;
  private heroShield = 0;
  private heroEnergy = 0;
  private heroUltMult = 2.3;

  // Enemy Runtime
  private enemyDef: EnemyDef = ENEMIES[0];
  private enemyHp = 46;
  private enemyMaxHp = 46;
  private enemyShield = 0;
  private enemyAtk = 7;
  private enemyTurns = 0;

  // Animated Character Rigs
  private heroRig = new CharacterRig(HERO_WORLD_X, FLOOR_Y, 1);
  private enemyRig = new CharacterRig(ENEMY_WORLD_X, FLOOR_Y, -1);

  private battleIntroTimer = 0;
  private deathResolveTimer = 0;

  // Gear & Hexes
  private equipped: Partial<Record<EquipSlot, EquipmentDef>> = {};
  private shopOffers: EquipmentDef[] = [];
  private hexes: HexDef[] = [];
  private hexChoices: HexDef[] = [];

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
  private statPulse = { atk: 0, shield: 0, hp: 0, gold: 0, energy: 0 };

  private popups: FloatingPopup[] = [];
  private particles: Particle[] = [];
  private orbs: FlyingOrb[] = [];
  private spriteVfx: SpriteVfx[] = [];
  private bouncingCoins: BouncingCoin[] = [];
  private dustMotes: DustMote[] = [];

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
    this.buildInitialOuterTiles();
    this.buildInnerTiles();
    this.rollShopOffers();

    requestAnimationFrame(this.loop);
  }

  private initDustMotes() {
    this.dustMotes = [];
    for (let i = 0; i < 24; i++) {
      this.dustMotes.push({
        x: Math.random() * W,
        y: 36 + Math.random() * 320,
        vx: (Math.random() - 0.5) * 7,
        vy: -3 - Math.random() * 6,
        size: Math.random() < 0.35 ? 2 : 1,
        alpha: 0.18 + Math.random() * 0.42,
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
      'icon_luck',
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
        if (this.shopOpen) {
          this.shopOpen = false;
        } else if (this.machineFocused && this.phase === 'prep') {
          this.machineFocused = false;
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (this.phase === 'title') {
          this.startNewRun();
        } else if (this.shopOpen) {
          this.shopOpen = false;
        } else if (this.phase === 'slap_window' || (this.phase === 'spinning' && this.spinStepsRemaining <= 6)) {
          this.triggerSlap();
        } else if (this.phase === 'prep') {
          if (!this.machineFocused) {
            if (this.spinsLeft > 0 || this.innerSpinsLeft > 0) {
              this.machineFocused = true;
              audio.playRefresh();
            } else {
              this.startBattle();
            }
          } else if (this.spinsLeft > 0 || this.innerSpinsLeft > 0) {
            this.startSpin();
          } else {
            this.startBattle();
          }
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (this.phase === 'prep' && this.machineFocused && !this.shopOpen) this.refreshBoard();
      } else if (e.key === 'f' || e.key === 'F') {
        if (this.phase === 'prep') {
          this.shopOpen = false;
          this.startBattle();
        }
      } else if (e.key === 'b' || e.key === 'B') {
        if (this.phase === 'prep') {
          this.machineFocused = false;
          this.shopOpen = !this.shopOpen;
        }
      }
    });
  }

  // ---------- Cabinet Transform Helpers ----------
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

  private pickWeightedTileKind(lv: number): TileKind {
    const tier = MACHINE_TIERS[Math.min(MACHINE_TIERS.length - 1, lv - 1)];
    const entries = Object.entries(tier.weights) as Array<[TileKind, number]>;
    const total = entries.reduce((acc, [, w]) => acc + w, 0);
    let r = Math.random() * total;
    for (const [k, w] of entries) {
      r -= w;
      if (r <= 0) return k;
    }
    return 'sword';
  }

  private buildInitialOuterTiles() {
    this.outerTiles = [];
    for (let i = 0; i < 16; i++) {
      const kind =
        i === 2
          ? 'luck'
          : i === 10
            ? 'jackpot'
            : i === 6
              ? 'greatsword'
              : i === 14
                ? 'amp'
                : this.pickWeightedTileKind(this.machineLv);
      this.outerTiles.push({
        id: this.nextTileId++,
        kind,
        isInner: false,
        flash: 0,
        bounce: 0,
        flipAnim: 0,
        triggeredCount: 0
      });
    }
    if (!this.outerTiles.some((t) => t.kind === 'luck')) this.outerTiles[2].kind = 'luck';
    if (!this.outerTiles.some((t) => t.kind === 'jackpot')) this.outerTiles[10].kind = 'jackpot';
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

  private startNewRun() {
    this.stageIndex = 0;
    this.machineLv = 1;
    this.gold = 7;
    this.heroMaxHp = 90;
    this.heroHp = 90;
    this.heroAtk = 11;
    this.heroCrit = 8;
    this.heroArmor = 1;
    this.heroShield = 0;
    this.heroEnergy = 0;
    this.heroUltMult = 2.3;
    this.equipped = {};
    this.hexes = [];
    this.hexChoices = [];
    this.nextMult = 1;
    this.innerSpinsLeft = 0;
    this.shopOpen = false;
    this.machineFocused = false;
    this.machineZoom = 0;
    this.spriteVfx = [];
    this.bouncingCoins = [];
    this.buildInitialOuterTiles();
    this.buildInnerTiles();
    this.rollShopOffers();
    this.setupStage(0);
    audio.playCoinToss();
  }

  private setupStage(idx: number) {
    this.stageIndex = idx;
    this.enemyDef = ENEMIES[idx];
    this.enemyMaxHp = this.enemyDef.maxHp;
    this.enemyHp = this.enemyDef.maxHp;
    this.enemyShield = this.enemyDef.startShield ?? 0;
    this.enemyAtk = this.enemyDef.atk;
    this.enemyTurns = 0;
    this.deathResolveTimer = 0;

    this.heroRig.reset(HERO_WORLD_X, FLOOR_Y);
    this.enemyRig.reset(ENEMY_WORLD_X, FLOOR_Y);
    this.machineFocused = false;

    this.maxSpinsPerStage = 5 + (this.hasHex('h_pocket') ? 1 : 0);
    this.spinsLeft = this.maxSpinsPerStage;
    this.slapsLeft = 1 + (this.hasHex('h_slap') ? 1 : 0) + this.getEquipBonus('extraSlap');
    this.refreshesThisStage = 0;
    this.spinsThisStage = 0;
    this.stageKindCounts = {};
    this.heroShield = this.getEquipBonus('startShield');
    this.innerSpinsLeft = 0;
    this.nextMult = 1;
    this.shopOpen = false;
    this.phase = 'prep';
  }

  private getRefreshCost(): number {
    if (this.hasHex('h_free_refresh') && this.refreshesThisStage < 2) return 0;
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

  // ---------- Actions ----------
  private startSpin() {
    if (this.phase !== 'prep' || this.shopOpen) return;
    const usingInner = this.innerSpinsLeft > 0;
    if (!usingInner && this.spinsLeft <= 0) return;

    this.machineFocused = true;
    this.buttonPressAnim['spin'] = 0.22;

    if (usingInner) {
      this.innerSpinsLeft--;
    } else {
      this.spinsLeft--;
      this.spinsThisStage++;
    }

    const gps = this.getEquipBonus('goldPerSpin');
    if (gps > 0) {
      this.gold += gps;
      this.statPulse.gold = 1;
    }

    // Coin flies directly into the cabinet's real brass coin slot (local 248, 308)!
    const slotPt = this.cabLocalToWorld(248, 308);
    this.coinToss = {
      sx: 110,
      sy: 380,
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
    if (this.phase !== 'prep' || this.shopOpen) return;
    const cost = this.getRefreshCost();
    const btnPos = this.cabLocalToWorld(52, 278);
    if (this.gold < cost) {
      this.addPopup(btnPos.x, btnPos.y - 18, `需要 ${cost}G`, '#ff5c5c', 1.0);
      return;
    }
    this.buttonPressAnim['refresh'] = 0.22;
    this.gold -= cost;
    this.refreshesThisStage++;
    this.statPulse.gold = 1;
    audio.playRefresh();

    for (let i = 0; i < 16; i++) {
      this.outerTiles[i].kind = this.pickWeightedTileKind(this.machineLv);
      this.outerTiles[i].flipAnim = 1;
    }
    if (!this.outerTiles.some((t) => t.kind === 'luck')) {
      this.outerTiles[Math.floor(Math.random() * 16)].kind = 'luck';
    }
  }

  private upgradeMachine() {
    if (this.phase !== 'prep' || this.shopOpen || this.machineLv >= 5) return;
    const tier = MACHINE_TIERS[this.machineLv - 1];
    const btnPos = this.cabLocalToWorld(104, 278);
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
    for (let i = 0; i < 16; i++) {
      this.outerTiles[i].kind = this.pickWeightedTileKind(this.machineLv);
      this.outerTiles[i].flipAnim = 1;
    }
    this.addPopup(scrMid.x, scrMid.y - 60, `机台升级 Lv.${this.machineLv}!`, '#ffd55a', 1.25);
  }

  private buyEquipment(idx: number) {
    if (this.phase !== 'prep') return;
    const eq = this.shopOffers[idx];
    if (!eq) return;
    if (this.gold < eq.cost) {
      this.addPopup(W / 2, 290, `需要 ${eq.cost}G`, '#ff5c5c', 1.0);
      return;
    }
    this.gold -= eq.cost;
    this.statPulse.gold = 1;

    const prev = this.equipped[eq.slot];
    if (prev) {
      if (prev.atkBonus) this.heroAtk -= prev.atkBonus;
      if (prev.critBonus) this.heroCrit -= prev.critBonus;
      if (prev.armorBonus) this.heroArmor -= prev.armorBonus;
      if (prev.startShield) this.heroShield = Math.max(0, this.heroShield - prev.startShield);
    }

    this.equipped[eq.slot] = eq;
    if (eq.atkBonus) this.heroAtk += eq.atkBonus;
    if (eq.critBonus) this.heroCrit += eq.critBonus;
    if (eq.armorBonus) this.heroArmor += eq.armorBonus;
    if (eq.startShield) this.heroShield += eq.startShield;
    if (eq.extraSlap) this.slapsLeft += eq.extraSlap;

    audio.playUpgrade();
    this.heroRig.playPowerup(eq.accent);
    this.addPopup(this.heroRig.x, this.heroRig.y - 110, `装备 ${eq.name}`, eq.accent, 1.15);

    const ownedIds = new Set(Object.values(this.equipped).map((e) => e?.id));
    const pool = EQUIPMENTS.filter((e) => !ownedIds.has(e.id) && !this.shopOffers.some((s) => s.id === e.id));
    if (pool.length > 0) {
      this.shopOffers[idx] = pool[Math.floor(Math.random() * pool.length)];
    } else {
      this.shopOffers.splice(idx, 1);
    }
  }

  private rerollShop() {
    if (this.phase !== 'prep') return;
    if (this.gold < 2) {
      this.addPopup(W / 2, 310, '需要 2G', '#ff5c5c', 1.0);
      return;
    }
    this.gold -= 2;
    this.statPulse.gold = 1;
    audio.playRefresh();
    this.rollShopOffers();
  }

  // ---------- Resolution ----------
  private resolveLandedSpin() {
    this.phase = 'resolving';

    if (this.spinIsInner) {
      const tile = this.innerTiles[this.cursorInner];
      const mult = this.computeSpinMultiplier(true);
      this.applyTileReward(tile, mult, true);
      this.nextMult = 1;
      this.pendingResolveTimer = 0.55;
      return;
    }

    const primary = this.outerTiles[this.cursorOuter];
    const mult = this.computeSpinMultiplier(false);
    const tilesToProcess: TileInstance[] = [primary];
    if (this.cursorOuter2 >= 0 && this.cursorOuter2 !== this.cursorOuter) {
      tilesToProcess.push(this.outerTiles[this.cursorOuter2]);
    }

    if (this.spinsThisStage === 1 && this.hasHex('h_twolight')) {
      const bonusIdx = (this.cursorOuter + 3 + Math.floor(Math.random() * 10)) % 16;
      tilesToProcess.push(this.outerTiles[bonusIdx]);
    }

    let triggeredTrain = false;
    for (const t of tilesToProcess) {
      if (t.kind === 'luck') {
        triggeredTrain = this.triggerLuckTile(t, mult) || triggeredTrain;
      } else {
        this.applyTileReward(t, mult, false);
      }
    }

    const hitSword = tilesToProcess.some((t) => t.kind === 'sword' || t.kind === 'greatsword');
    if (!hitSword && this.hasHex('h_spark')) {
      this.heroAtk += 1;
      this.statPulse.atk = 1;
      this.heroRig.playPowerup('#f5cb42');
      this.addPopup(this.heroRig.x, this.heroRig.y - 108, '+1 攻', '#f5cb42', 0.95);
    }

    if (!tilesToProcess.some((t) => t.kind === 'amp')) {
      this.nextMult = 1;
    }

    if (!triggeredTrain) {
      this.pendingResolveTimer = 0.52;
    }
  }

  private computeSpinMultiplier(isInner: boolean): number {
    let m = this.nextMult;
    if (!isInner && this.spinsLeft === 0 && this.hasHex('h_allin')) m *= 2;
    if (isInner && this.hasHex('h_inner_king')) m *= 1.5;
    return m;
  }

  private triggerLuckTile(tile: TileInstance, mult: number): boolean {
    tile.flash = 1;
    tile.bounce = 5;
    audio.playLand('luck');
    const scrTop = this.cabLocalToWorld(CAB_SCR_LX + CAB_SCR_W / 2, CAB_SCR_LY - 6);

    if (tile.isInner) {
      this.addPopup(scrTop.x, scrTop.y, '内圈仙女散花!!', '#4aff7d', 1.25);
      for (let k = 0; k < 4; k++) {
        const idx = Math.floor(Math.random() * 6);
        const loc = this.getInnerTileLocal(idx);
        const wp = this.cabLocalToWorld(loc.x + loc.w / 2, loc.y + loc.h / 2);
        this.spawnSpriteVfx('vfx_scatter', wp.x, wp.y, 48, 16);
        this.applyTileReward(this.innerTiles[idx], mult, true);
      }
      return false;
    }

    const doTrain = Math.random() < 0.62;
    if (doTrain) {
      const baseLen = 4 + this.getEquipBonus('extraTrainCars');
      const startIdx = this.outerTiles.indexOf(tile);
      this.trainQueue = [];
      for (let i = 1; i <= baseLen; i++) {
        this.trainQueue.push((startIdx + i) % 16);
      }
      this.trainTimer = 0.16;
      this.trainHeadIdx = startIdx;
      this.addPopup(scrTop.x, scrTop.y, `开火车 ×${baseLen}!`, '#4aff7d', 1.3);
      return true;
    } else {
      this.addPopup(scrTop.x, scrTop.y, '仙女散花!!', '#78ffbe', 1.25);
      const used = new Set<number>([this.outerTiles.indexOf(tile)]);
      for (let k = 0; k < 3; k++) {
        let idx = Math.floor(Math.random() * 16);
        while (used.has(idx)) idx = (idx + 1) % 16;
        used.add(idx);
        const t = this.outerTiles[idx];
        const loc = this.getOuterTileLocal(idx);
        const wp = this.cabLocalToWorld(loc.x + loc.w / 2, loc.y + loc.h / 2);
        this.spawnSpriteVfx('vfx_scatter', wp.x, wp.y, 50, 15);
        this.applyTileReward(t, mult, false);
      }
      return false;
    }
  }

  private applyTileReward(tile: TileInstance, mult: number, isInner: boolean) {
    tile.flash = 1;
    tile.bounce = 4;
    tile.triggeredCount++;
    const def = TILE_DEFS[tile.kind];
    const loc = isInner
      ? this.getInnerTileLocal(this.innerTiles.indexOf(tile))
      : this.getOuterTileLocal(this.outerTiles.indexOf(tile));
    const wp = this.cabLocalToWorld(loc.x + loc.w / 2, loc.y + loc.h / 2);

    this.spawnSparks(wp.x, wp.y, def.accent, 9);

    this.stageKindCounts[tile.kind] = (this.stageKindCounts[tile.kind] ?? 0) + 1;
    if (this.stageKindCounts[tile.kind] === 3 && this.hasHex('h_triple')) {
      this.heroAtk += 10;
      this.gold += 12;
      this.statPulse.atk = 1;
      this.statPulse.gold = 1;
      this.heroRig.playPowerup('#ff70a6');
      const mid = this.cabLocalToWorld(CAB_SCR_LX + CAB_SCR_W / 2, CAB_SCR_LY + CAB_SCR_H / 2);
      this.spawnSpriteVfx('vfx_crit', mid.x, mid.y, 82, 14);
      this.addPopup(mid.x, mid.y - 70, '大三元 +10攻 +12G!', '#ff70a6', 1.2);
      audio.playUpgrade();
    }

    const lv = this.machineLv;
    const innerScale = isInner ? 2 : 1;
    const totalMult = mult * innerScale;
    const hx = this.heroRig.x;
    const hy = this.heroRig.y - 54;

    switch (tile.kind) {
      case 'sword': {
        const gain = Math.round((2 + (lv - 1)) * totalMult);
        this.flyOrb(wp.x, wp.y, hx, hy, def.accent, def.iconKey, () => {
          this.heroAtk += gain;
          this.statPulse.atk = 1;
          this.heroRig.playPowerup(def.accent);
          this.addPopup(hx, hy - 58, `+${gain} 攻`, def.accent, 1.15);
        });
        break;
      }
      case 'greatsword': {
        const atkGain = Math.round((4 + (lv - 1) * 2) * totalMult);
        const critGain = Math.round((4 + (lv - 1)) * totalMult);
        this.flyOrb(wp.x, wp.y, hx, hy, def.accent, def.iconKey, () => {
          this.heroAtk += atkGain;
          this.heroCrit = Math.min(85, this.heroCrit + critGain);
          this.statPulse.atk = 1;
          this.heroRig.playPowerup('#ff7d47');
          this.addPopup(hx, hy - 60, `+${atkGain}攻 +${critGain}%暴`, '#ff7d47', 1.15);
        });
        break;
      }
      case 'shield': {
        const sh = Math.round((11 + (lv - 1) * 3) * totalMult);
        const arm = isInner ? 2 : 1;
        this.flyOrb(wp.x, wp.y, hx, hy, def.accent, def.iconKey, () => {
          this.heroShield += sh;
          this.heroArmor += arm;
          this.statPulse.shield = 1;
          this.heroRig.playPowerup('#8ecae6');
          this.spawnSpriteVfx('vfx_shield', hx, hy, 64, 18);
          this.addPopup(hx, hy - 58, `+${sh} 盾`, '#8ecae6', 1.15);
        });
        break;
      }
      case 'potion': {
        const heal = Math.round((13 + (lv - 1) * 3) * totalMult);
        const mhp = Math.round(3 * totalMult);
        this.flyOrb(wp.x, wp.y, hx, hy, def.accent, def.iconKey, () => {
          this.heroMaxHp += mhp;
          this.heroHp = Math.min(this.heroMaxHp, this.heroHp + heal + mhp);
          this.statPulse.hp = 1;
          this.heroRig.playPowerup('#57eb95');
          this.addPopup(hx, hy - 58, `+${heal} 血`, '#57eb95', 1.15);
        });
        break;
      }
      case 'star': {
        const ch = Math.round((isInner ? 60 : 35) * mult);
        const ult = Math.round((isInner ? 25 : 12) * mult) / 100;
        this.flyOrb(wp.x, wp.y, hx, hy, def.accent, def.iconKey, () => {
          this.heroEnergy = Math.min(100, this.heroEnergy + ch);
          this.heroUltMult += ult;
          this.statPulse.energy = 1;
          this.heroRig.playPowerup('#f5cb42');
          this.addPopup(hx, hy - 58, `蓄能 +${ch}%`, '#f5cb42', 1.15);
        });
        break;
      }
      case 'coin': {
        const g = Math.round((4 + (lv - 1) * 2) * totalMult);
        // Clatter coins physically out of the cabinet's bottom iron payout tray!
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
        this.addPopup(wp.x, wp.y - 10, `+${g}G`, '#ffd24d', 1.2);
        break;
      }
      case 'amp': {
        const factor = isInner ? 3 : 2;
        this.nextMult = Math.min(12, this.nextMult * factor);
        this.addPopup(wp.x, wp.y - 10, `下转 ×${this.nextMult}!`, '#ff9f43', 1.2);
        break;
      }
      case 'respin': {
        const addSpins = isInner ? 2 : 1;
        if (isInner) {
          this.innerSpinsLeft += addSpins;
        } else {
          this.spinsLeft += addSpins;
          this.gold += 2;
          this.statPulse.gold = 1;
        }
        this.addPopup(wp.x, wp.y - 10, `免费 +${addSpins}转!`, '#5ce6a0', 1.2);
        break;
      }
      case 'jackpot': {
        if (isInner) {
          this.gold += 15;
          this.heroAtk += 8;
          this.statPulse.gold = 1;
          this.statPulse.atk = 1;
          this.heroRig.playPowerup('#ff5959');
          this.spawnSpriteVfx('vfx_crit', wp.x, wp.y, 74, 15);
          this.addPopup(wp.x, wp.y - 12, '+8攻 +15G!', '#ff5959', 1.25);
        } else {
          const innerCount =
            (this.hasHex('h_inner_king') ? 3 : 2) + this.getEquipBonus('extraInnerSpins');
          this.innerSpinsLeft += innerCount;
          audio.playInnerPortal();
          this.camShake = 5;
          const mid = this.cabLocalToWorld(CAB_SCR_LX + CAB_SCR_W / 2, CAB_SCR_LY + CAB_SCR_H / 2);
          this.spawnSpriteVfx('vfx_scatter', mid.x, mid.y, 76, 14);
          this.addPopup(mid.x, mid.y - 72, `内圈开启 ×${innerCount}!`, '#ffe078', 1.35);
        }
        break;
      }
      case 'luck': {
        this.triggerLuckTile(tile, mult);
        break;
      }
    }
  }

  // ---------- Full-Screen Auto-Battle ----------
  private startBattle() {
    if (this.phase !== 'prep') return;
    this.shopOpen = false;
    this.machineFocused = false; // Smoothly zoom back out to the full dungeon hall!

    if (this.hasHex('h_shield_atk') && this.heroShield > 0) {
      const bonus = Math.round(this.heroShield * 0.4);
      this.heroAtk += bonus;
      this.heroRig.playPowerup('#8ecae6');
      this.addPopup(this.heroRig.x, this.heroRig.y - 110, `重盾冲击 +${bonus}攻`, '#8ecae6', 1.15);
    }

    this.phase = 'battle';
    this.battleHeroTurn = true;
    this.battleIntroTimer = 0.4;
    this.battleTurnTimer = 0.2;
    this.heroRig.homeX = HERO_BATTLE_X;
    this.enemyRig.homeX = ENEMY_BATTLE_X;
    this.spawnFloorDust(HERO_BATTLE_X, FLOOR_Y, 8);
    this.spawnFloorDust(ENEMY_BATTLE_X, FLOOR_Y, 8);
  }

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
        this.heroEnergy = Math.min(100, this.heroEnergy + 28);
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
            this.spawnSpriteVfx('vfx_slash', ex + 8, ey - 8, 104, 18, true);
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
            this.damageHero(this.enemyDef.thorns);
          }
        },
        isUlt
      );

      this.battleHeroTurn = false;
      this.battleTurnTimer = (isUlt ? 0.88 : 0.66) / this.battleSpeed;
    } else {
      if (this.enemyHp <= 0) return;
      this.enemyTurns++;
      if (this.enemyDef.enrageEvery && this.enemyTurns % this.enemyDef.enrageEvery === 0) {
        this.enemyAtk += 4;
        this.spawnSpriteVfx('vfx_crit', this.enemyRig.x, this.enemyRig.y - 54, 72, 16);
        this.addPopup(this.enemyRig.x, this.enemyRig.y - 114, '狂暴 +4攻!', '#ff7043', 1.2);
      }

      this.enemyRig.playAttack(this.heroRig.homeX, this.battleSpeed, () => {
        const dealt = this.damageHero(this.enemyAtk);

        if (this.enemyDef.lifesteal && dealt > 0) {
          const eh = Math.max(1, Math.round(dealt * this.enemyDef.lifesteal));
          this.enemyHp = Math.min(this.enemyMaxHp, this.enemyHp + eh);
          this.addPopup(this.enemyRig.x, this.enemyRig.y - 96, `+${eh}`, '#4aff9d', 1.0);
        }

        const pThorns = this.getEquipBonus('thorns');
        if (pThorns > 0 && this.heroHp > 0) {
          this.enemyHp = Math.max(0, this.enemyHp - pThorns);
          this.addPopup(this.enemyRig.x, this.enemyRig.y - 84, `反伤 -${pThorns}`, '#7aa5bf', 1.0);
          if (this.enemyHp <= 0) {
            this.enemyRig.playDeath();
            this.handleEnemyKilled();
          } else {
            this.enemyRig.playHurt(false);
          }
        }
      });

      this.battleHeroTurn = true;
      this.battleTurnTimer = 0.68 / this.battleSpeed;
    }
  }

  private damageHero(raw: number): number {
    const afterArmor = Math.max(1, raw - this.heroArmor);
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
      this.addPopup(hx, hy - 44, `-${hpLoss}`, '#ff5c5c', 1.2);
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
    this.deathResolveTimer = 0.85;
    const count = Math.min(12, Math.max(5, Math.ceil(this.enemyDef.bounty / 2)));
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
    this.addPopup(this.enemyRig.x, this.enemyRig.y - 94, `+${this.enemyDef.bounty}G`, '#ffd24d', 1.35);
  }

  private finalizeBattleOutcome() {
    if (this.heroHp <= 0) {
      this.phase = 'defeat';
      audio.playDefeat();
      return;
    }
    this.gold += this.enemyDef.bounty;
    this.statPulse.gold = 1;

    if (this.stageIndex >= ENEMIES.length - 1) {
      this.phase = 'victory';
      return;
    }

    const owned = new Set(this.hexes.map((h) => h.id));
    const pool = HEXES.filter((h) => !owned.has(h.id));
    this.hexChoices = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
    this.rollShopOffers();
    this.phase = 'hex_pick';
  }

  private pickHex(hex: HexDef) {
    this.hexes.push(hex);
    audio.playUpgrade();
    this.setupStage(this.stageIndex + 1);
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

    for (const k of Object.keys(this.buttonPressAnim)) {
      this.buttonPressAnim[k] = Math.max(0, this.buttonPressAnim[k] - dt);
    }

    // Smooth camera zoom into/out of the in-world physical slot machine!
    const targetZoom = this.machineFocused ? 1 : 0;
    this.machineZoom += (targetZoom - this.machineZoom) * Math.min(1, dt * 11);
    if (Math.abs(targetZoom - this.machineZoom) < 0.004) this.machineZoom = targetZoom;

    // Ambient floating dust motes
    for (const m of this.dustMotes) {
      m.x += (m.vx + Math.sin(this.time * 1.4 + m.phase) * 4) * dt;
      m.y += m.vy * dt;
      if (m.y < 30) {
        m.y = 355;
        m.x = Math.random() * W;
      }
      if (m.x < 0) m.x = W;
      if (m.x > W) m.x = 0;
    }

    // Update animated Character Rigs!
    const onDust = (x: number, y: number, c: number) => this.spawnFloorDust(x, y, c);
    this.heroRig.update(dt, this.time, 108, 108, { onDust });
    const isFloating = this.enemyDef.spriteKey === 'enemy_wraith';
    const eSize = this.enemyDef.isBoss ? 124 : 96;
    this.enemyRig.update(dt, this.time, eSize, eSize, { floating: isFloating, onDust });

    // Boss chimney smoke & Wraith wisps
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0 && this.enemyHp > 0 && this.phase !== 'title') {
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
        if (this.spinIsInner) {
          this.trailInner[this.cursorInner] = 1;
          this.cursorInner = (this.cursorInner + 1) % 6;
        } else {
          this.trailOuter[this.cursorOuter] = 1;
          this.cursorOuter = (this.cursorOuter + 1) % 16;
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
        } else if (this.spinStepsRemaining <= 4) {
          this.spinTickTimer = [0.34, 0.23, 0.16, 0.11][this.spinStepsRemaining - 1] ?? 0.09;
        } else {
          this.spinTickTimer = this.spinIsInner ? 0.065 : 0.048;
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
          const mult = this.computeSpinMultiplier(false);
          if (tile.kind === 'luck') {
            this.gold += 8;
            this.statPulse.gold = 1;
            tile.flash = 1;
            const loc = this.getOuterTileLocal(nextIdx);
            const wp = this.cabLocalToWorld(loc.x + loc.w / 2, loc.y);
            this.addPopup(wp.x, wp.y, '+8G', '#4aff7d', 1.1);
          } else {
            this.applyTileReward(tile, mult, false);
          }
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
          this.phase = 'prep';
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
        c.x += (44 - c.x) * Math.min(1, dt * 11);
        c.y += (405 - c.y) * Math.min(1, dt * 11);
        if (Math.hypot(c.x - 44, c.y - 405) < 12) {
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

    // 1. FULL-SCREEN 100% DUNGEON BATTLEFIELD BACKDROP
    const bg = this.sprites['backdrop'];
    if (bg && bg.complete && bg.naturalWidth > 0) {
      ctx.drawImage(bg, 0, 0, W, H);
    } else {
      ctx.fillStyle = '#120d11';
      ctx.fillRect(0, 0, W, H);
    }

    // Flickering warm amber left torch & emerald right glow on oak floorboards
    const pulseA = 0.09 + Math.sin(this.time * 9.5) * 0.025;
    ctx.fillStyle = `rgba(255, 162, 58, ${pulseA})`;
    ctx.beginPath();
    ctx.ellipse(140, FLOOR_Y + 6, 130, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    const pulseE = 0.07 + Math.sin(this.time * 7.2 + 1.1) * 0.02;
    ctx.fillStyle = `rgba(74, 255, 157, ${pulseE})`;
    ctx.beginPath();
    ctx.ellipse(630, FLOOR_Y + 6, 130, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    for (const m of this.dustMotes) {
      ctx.globalAlpha = m.alpha;
      ctx.fillStyle = m.x < W * 0.45 ? '#ffd480' : m.x > W * 0.55 ? '#80ffbb' : '#cbb694';
      ctx.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
    }
    ctx.globalAlpha = 1;

    if (this.ultFlash > 0.04) {
      ctx.fillStyle = `rgba(8, 5, 10, ${this.ultFlash * 0.55})`;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = `rgba(255, 224, 120, ${this.ultFlash * 0.45})`;
      for (let i = 0; i < 8; i++) {
        const sy = ((i * 53 + Math.floor(this.time * 400)) % (H - 40)) + 20;
        ctx.fillRect(0, sy, W, i % 2 === 0 ? 2 : 1);
      }
    }

    // 2. DEPTH-ORDERED SCENE:
    // When NOT zoomed in (machineZoom < 0.25): Machine sits in the background archway BEHIND Hero & Enemy!
    if (this.machineZoom < 0.25) {
      this.renderPhysicalMaryMachine(ctx);
      this.renderCombatants(ctx);
    } else {
      // When zoomed in: Hero & Enemy stay softly visible in the dimmed dungeon hall behind the close-up machine!
      this.renderCombatants(ctx);
      // Atmospheric depth-of-field dim over the background hall (clickable to zoom back out!)
      ctx.fillStyle = `rgba(8, 5, 10, ${this.machineZoom * 0.72})`;
      ctx.fillRect(0, 0, W, H);
      if (this.phase === 'prep' && !this.shopOpen) {
        this.hitBoxes.push({
          id: 'backdrop_close_zoom',
          x: 0,
          y: 0,
          w: W,
          h: H,
          onClick: () => {
            this.machineFocused = false;
          }
        });
      }
      this.renderPhysicalMaryMachine(ctx);
      this.renderZoomSideActions(ctx);
    }

    // 3. VFX, Coins, Particles & Crisp Popups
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

    // 4. Slim Top Bar & Unified Bottom Floor Dock
    this.renderTopHud(ctx);
    this.renderBottomFloorDock(ctx);

    // 5. Overlays (Shop / Title / Hex / End)
    if (this.shopOpen && this.phase === 'prep') this.renderShopOverlay(ctx);
    if (this.phase === 'title') this.renderTitleOverlay(ctx);
    else if (this.phase === 'hex_pick') this.renderHexPickOverlay(ctx);
    else if (this.phase === 'victory' || this.phase === 'defeat') this.renderEndOverlay(ctx);

    this.updateHoveredTooltip(ctx);

    // Very light pixel scanlines only on the pixel world canvas (text layer stays razor sharp!)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.06)';
    for (let y = 0; y < H; y += 3) {
      ctx.fillRect(0, y, W, 1);
    }

    ctx.restore();
  }

  private renderCombatants(ctx: CanvasRenderingContext2D) {
    const dimText = this.machineZoom > 0.3 ? 1 - this.machineZoom * 0.65 : 1;

    // Hero
    const hImg = this.sprites['hero'];
    this.heroRig.draw(ctx, hImg, 108, 108, 60);

    if (this.heroShield > 0 && this.heroHp > 0) {
      ctx.save();
      ctx.strokeStyle = '#7bdff2';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.arc(this.heroRig.x + 8, this.heroRig.y - 50, 46, -0.75, 0.85);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (this.heroHp > 0) {
      const hx = Math.round(this.heroRig.x);
      const barY = Math.round(this.heroRig.y - 118);
      drawPixelBar(ctx, hx - 36, barY, 72, 7, this.heroHp / this.heroMaxHp, '#c93838', '#7d1b20');
      drawPixelBar(ctx, hx - 36, barY + 8, 72, 4, this.heroEnergy / 100, '#f2b838', '#8f6015');
      this.text.text(
        `${this.heroHp}${this.heroShield > 0 ? ` +${this.heroShield}` : ''}`,
        hx + this.shakeOffX,
        barY - 14 + this.shakeOffY,
        {
          align: 'center',
          color: this.heroShield > 0 ? '#9be7ff' : '#ffd8c7',
          size: 10.5,
          alpha: dimText
        }
      );
    }

    // Enemy
    const eImg = this.sprites[this.enemyDef.spriteKey];
    const eSize = this.enemyDef.isBoss ? 124 : 96;
    this.enemyRig.draw(ctx, eImg, eSize, eSize, this.enemyDef.isBoss ? 72 : 54);

    if (this.enemyHp > 0) {
      const ex = Math.round(this.enemyRig.x);
      const barY = Math.round(this.enemyRig.y - eSize - 16);
      drawPixelBar(ctx, ex - 38, barY, 76, 7, this.enemyHp / this.enemyMaxHp, '#bd3138', '#6b151a');
      this.text.text(
        `${this.enemyHp}${this.enemyShield > 0 ? ` +${this.enemyShield}` : ''}`,
        ex + this.shakeOffX,
        barY - 14 + this.shakeOffY,
        {
          align: 'center',
          color: '#ffbfa8',
          size: 10.5,
          alpha: dimText
        }
      );

      if (this.machineZoom < 0.2 && !this.shopOpen) {
        this.hitBoxes.push({
          id: 'enemy_hover',
          x: ex - 48,
          y: barY - 16,
          w: 96,
          h: eSize + 26,
          tooltipTitle: `${this.enemyDef.name} · 攻击 ${this.enemyAtk} / 护甲 ${this.enemyDef.armor}`,
          tooltipBody: `${this.enemyDef.traitName}：${this.enemyDef.traitDesc}（赏金 +${this.enemyDef.bounty}G）`,
          tooltipAccent: '#ff8a65'
        });
      }
    }
  }

  private renderPhysicalMaryMachine(ctx: CanvasRenderingContext2D) {
    const tf = this.getCabinetTransform();
    const isCloseUp = this.machineZoom > 0.72;
    const isInWorldInteractive = this.machineZoom < 0.2 && this.phase === 'prep' && !this.shopOpen;
    const worldHovered = this.hoveredId === 'world_machine';
    const inInnerMode = this.innerSpinsLeft > 0 || (this.phase !== 'prep' && this.spinIsInner);

    // Push cabinet body guard FIRST so all 16 outer tiles, 6 inner tiles, LED & buttons hover ABOVE it!
    if (isCloseUp && !this.shopOpen) {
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

    // Cast ground shadow on dungeon archway floor (in world view) or soft ambient shadow (in close-up)
    ctx.save();
    ctx.fillStyle = 'rgba(4, 2, 5, 0.7)';
    ctx.beginPath();
    ctx.ellipse(
      tf.x + (CAB_W * 0.45) * tf.scale,
      tf.y + (CAB_H - 4) * tf.scale,
      (CAB_W * 0.42) * tf.scale,
      10 * tf.scale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    // Subtle pulsing amber highlight behind the in-world cabinet when spins remain or hovered!
    if (isInWorldInteractive && (worldHovered || this.spinsLeft > 0 || this.innerSpinsLeft > 0)) {
      const glowA = worldHovered ? 0.32 : 0.12 + Math.sin(this.time * 4.5) * 0.06;
      ctx.save();
      ctx.fillStyle = `rgba(255, 200, 88, ${glowA})`;
      ctx.beginPath();
      ctx.ellipse(
        tf.cx - 8,
        tf.cy + 4,
        (CAB_W * 0.52) * tf.scale,
        (CAB_H * 0.5) * tf.scale,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();
    }

    // Apply unified cabinet local-space transform (so the exact same real object scales seamlessly 0.44 -> 1.0!)
    const dipY = Math.round(this.leverPull * 3 * tf.scale);
    ctx.save();
    ctx.translate(
      Math.round(tf.x + this.cabShakeX),
      Math.round(tf.y + this.cabShakeY + dipY)
    );
    ctx.scale(tf.scale, tf.scale);

    // 1. Recessed CRT Acrylic Display Panel (clipped inside iron bezel!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(CAB_SCR_LX - 2, CAB_SCR_LY - 2, CAB_SCR_W + 4, CAB_SCR_H + 4);
    ctx.clip();

    // Smoked acrylic panel backing
    ctx.fillStyle = inInnerMode ? '#0b1913' : '#110d0f';
    ctx.fillRect(CAB_SCR_LX - 2, CAB_SCR_LY - 2, CAB_SCR_W + 4, CAB_SCR_H + 4);

    // 2. 16 Interlocking Backlit Frosted-Acrylic Outer Tiles!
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

      if (isCloseUp && !this.shopOpen) {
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

    // 3. Central Tarnished Brass Dial Ring + 12 Blinking Chase Bulbs + 6 Inner Ring Backlit Lenses!
    const midX = CAB_SCR_LX + CAB_SCR_W / 2;
    const midY = CAB_SCR_LY + CAB_SCR_H / 2;

    // Circular cast-bronze inner well plate
    ctx.fillStyle = inInnerMode ? '#10241b' : '#151010';
    ctx.beginPath();
    ctx.ellipse(midX, midY, 64, 52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = inInnerMode ? '#4aff9d' : '#574029';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 12 Tiny physical perimeter bulbs around the Inner Ring brass collar!
    for (let b = 0; b < 12; b++) {
      const ang = (b / 12) * Math.PI * 2;
      const bx = Math.round(midX + Math.cos(ang) * 61);
      const by = Math.round(midY + Math.sin(ang) * 49);
      const litBulb = (Math.floor(this.time * (inInnerMode ? 12 : 4)) + b) % 3 === 0;
      ctx.fillStyle = litBulb ? (inInnerMode ? '#6effa8' : '#ffd25a') : '#382a1e';
      ctx.fillRect(bx - 1, by - 1, 2, 2);
    }

    // 6 Inner Ring Backlit Acrylic Lenses (calm dimmed when outer active, blazing emerald-gold in Inner Mode!)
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
        ctx.drawImage(iconImg, Math.round(loc.x + 4), Math.round(loc.y + yB + 2), 19, 19);
      }
      ctx.restore();

      if (isCloseUp && !this.shopOpen) {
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

    // 4. Recessed Smoked-Glass 7-Segment LED Counter Well in Center!
    drawLedDisplayWell(
      ctx,
      midX - 27,
      midY - 17,
      54,
      34,
      this.phase === 'slap_window' ? '#ffd24d' : inInnerMode ? '#4aff9d' : '#6b4c2b'
    );
    if (this.phase === 'slap_window') {
      drawPixelBar(ctx, midX - 21, midY + 9, 42, 4, Math.max(0, this.slapWindowTimer / 1.1), '#ffd24d', '#8c5d19');
    }

    // Authentic diagonal frosted CRT glass glare across screen
    ctx.fillStyle = 'rgba(230, 245, 240, 0.055)';
    for (let i = 0; i < 24; i++) {
      ctx.fillRect(CAB_SCR_LX + 12 + i, CAB_SCR_LY + 30 - i, 3, 1);
    }
    ctx.restore();

    // 5. Overlay Real Physical Mary Arcade Cabinet Frame (`cabinet.png` with spotless mahogany deck!)
    const cabImg = this.sprites['cabinet'];
    if (cabImg && cabImg.complete && cabImg.naturalWidth > 0) {
      ctx.drawImage(cabImg, 0, 0, CAB_W, CAB_H);
    }

    // Glowing pull streak on right-side crimson lever when pulled or hovered
    const leverHover = this.hoveredId === 'cab_lever';
    if (this.leverPull > 0.05 || (leverHover && isCloseUp)) {
      ctx.fillStyle = this.leverPull > 0.05
        ? `rgba(255, 110, 70, ${this.leverPull * 0.75})`
        : 'rgba(255, 215, 110, 0.32)';
      ctx.fillRect(292, 102, 7, Math.max(24, Math.round(this.leverPull * 74)));
    }

    // 6. PHYSICAL EMBEDDED DOMED ARCADE BUTTONS RECESSED INTO THE MAHOGANY WOODEN DECK!
    const deckY = 281;
    const refCost = this.getRefreshCost();
    const canRef = this.phase === 'prep' && !this.shopOpen && this.gold >= refCost;
    const upgCost = this.machineLv < 5 ? MACHINE_TIERS[this.machineLv - 1].upgradeCost : 0;
    const canUpg = this.phase === 'prep' && !this.shopOpen && this.machineLv < 5 && this.gold >= upgCost;
    const canSlap =
      this.slapsLeft > 0 &&
      !this.shopOpen &&
      (this.phase === 'slap_window' || (this.phase === 'spinning' && this.spinStepsRemaining <= 5));
    const canSpin = this.phase === 'prep' && !this.shopOpen && (this.spinsLeft > 0 || this.innerSpinsLeft > 0);

    // Button 1: Teal Domed Refresh Button (local x=52)
    drawEmbeddedArcadeButton(ctx, 52, deckY, 15, 7, canRef ? 'teal' : 'disabled', {
      hovered: isCloseUp && this.hoveredId === 'btn_refresh',
      pressed: (this.buttonPressAnim['refresh'] ?? 0) > 0 || (this.mouseDown && this.hoveredId === 'btn_refresh')
    });
    // Button 2: Amber Domed Upgrade Button (local x=104)
    drawEmbeddedArcadeButton(ctx, 104, deckY, 15, 7, canUpg ? 'amber' : 'disabled', {
      hovered: isCloseUp && this.hoveredId === 'btn_upgrade',
      pressed: (this.buttonPressAnim['upgrade'] ?? 0) > 0 || (this.mouseDown && this.hoveredId === 'btn_upgrade')
    });
    // Button 3: Hazard Domed Slap Bumper Button (local x=156)
    drawEmbeddedArcadeButton(ctx, 156, deckY, 15, 7, canSlap ? 'hazard' : 'disabled', {
      hovered: isCloseUp && this.hoveredId === 'btn_slap',
      pressed: (this.buttonPressAnim['slap'] ?? 0) > 0 || (this.mouseDown && this.hoveredId === 'btn_slap'),
      pulse: canSlap ? 0.5 + Math.sin(this.time * 16) * 0.5 : 0
    });
    // Button 4: Giant Illuminated Ruby Start/Spin Button (local x=216)
    drawEmbeddedArcadeButton(ctx, 216, deckY, 21, 8, canSpin ? (this.innerSpinsLeft > 0 ? 'teal' : 'ruby') : 'disabled', {
      hovered: isCloseUp && (this.hoveredId === 'btn_spin' || this.hoveredId === 'cab_lever'),
      pressed: (this.buttonPressAnim['spin'] ?? 0) > 0 || (this.mouseDown && this.hoveredId === 'btn_spin'),
      pulse: canSpin ? 0.4 + Math.sin(this.time * 5) * 0.35 : 0
    });

    ctx.restore();

    // 7. CRISP HI-DPI TEXT OVERLAYS ON CABINET (Crown Marquee, 7-Segment LED, Engraved Apron Legends!)
    if (this.machineZoom > 0.55) {
      const tAlpha = Math.min(1, (this.machineZoom - 0.55) / 0.35);

      // Crown Marquee Signboard
      const marqueePt = this.cabLocalToWorld(140, 48);
      const stars = '★'.repeat(this.machineLv) + '☆'.repeat(5 - this.machineLv);
      this.text.text(
        inInnerMode ? '✦ 内圈狂欢模式 ✦' : `玛莉机台 Lv.${this.machineLv}  ${stars}`,
        marqueePt.x + this.shakeOffX,
        marqueePt.y + this.shakeOffY,
        {
          align: 'center',
          baseline: 'middle',
          color: inInnerMode ? '#80ffaa' : '#ffd978',
          size: 11.5,
          alpha: tAlpha
        }
      );

      // Central Retro 7-Segment LED Readout
      const ledPt = this.cabLocalToWorld(CAB_SCR_LX + CAB_SCR_W / 2, CAB_SCR_LY + CAB_SCR_H / 2 - 2);
      if (this.phase === 'slap_window') {
        const blink = Math.floor(this.time * 12) % 2 === 0;
        this.text.led('拍机!', ledPt.x + this.shakeOffX, ledPt.y - 3 + this.shakeOffY, 12.5, blink ? '#ffe078' : '#ff6442');
      } else if (this.innerSpinsLeft > 0 || (this.phase !== 'prep' && this.spinIsInner)) {
        this.text.led(`IN ${String(this.innerSpinsLeft).padStart(2, '0')}`, ledPt.x + this.shakeOffX, ledPt.y + this.shakeOffY, 12, '#6effa0');
      } else if (this.nextMult > 1) {
        this.text.led(`×${this.nextMult}`, ledPt.x + this.shakeOffX, ledPt.y + this.shakeOffY, 14, '#ffa63b');
      } else {
        this.text.led(
          `${String(this.spinsLeft).padStart(2, '0')}`,
          ledPt.x + this.shakeOffX,
          ledPt.y - 3 + this.shakeOffY,
          14,
          this.spinsLeft > 0 ? '#ff594d' : '#6e322e'
        );
        this.text.text('剩余次数', ledPt.x + this.shakeOffX, ledPt.y + 8 + this.shakeOffY, {
          align: 'center',
          baseline: 'middle',
          color: '#b89f80',
          size: 7.5,
          alpha: tAlpha
        });
      }

      // Crisp Engraved Legends directly on the mahogany vertical apron strip right under each embedded button!
      const legendY = this.cabLocalToWorld(0, 307).y + this.shakeOffY;
      const legends: Array<[number, string, string]> = [
        [52, refCost === 0 ? '洗盘 免费' : `洗盘 ${refCost}G`, canRef ? '#7ef7c8' : '#7a6c64'],
        [104, this.machineLv >= 5 ? '已满级' : `升本 ${upgCost}G`, canUpg ? '#ffd56b' : '#7a6c64'],
        [156, `拍机 ×${this.slapsLeft}`, canSlap ? '#ffe078' : '#85776b'],
        [210, this.innerSpinsLeft > 0 ? '内圈开转' : '投币开转', canSpin ? '#ffdfd6' : '#7a6c64']
      ];
      for (const [lx, label, col] of legends) {
        const lp = this.cabLocalToWorld(lx, 307);
        this.text.text(label, lp.x + this.shakeOffX, legendY, {
          align: 'center',
          baseline: 'middle',
          color: col,
          size: 9,
          alpha: tAlpha
        });
      }
    }

    // 8. HITBOXES (Either click in-world machine to zoom in, OR embedded close-up buttons + pull lever!)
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

      // Crisp floating in-world callout tag right above the machine's glowing crown
      if (this.spinsLeft > 0 || this.innerSpinsLeft > 0 || worldHovered) {
        const floatY = Math.sin(this.time * 4) * 2.5;
        const label =
          this.innerSpinsLeft > 0
            ? `✦ 点击进入内圈 (${this.innerSpinsLeft}) ✦`
            : this.spinsLeft > 0
              ? `点击操作机台 · 剩 ${this.spinsLeft} 次`
              : '点击查看 / 升级机台';
        this.text.text(label, tf.cx - 8 + this.shakeOffX, tf.y - 16 + floatY + this.shakeOffY, {
          align: 'center',
          color: worldHovered ? '#fff2a6' : '#f2c96b',
          size: 10.5
        });
      }
    } else if (isCloseUp && !this.shopOpen) {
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
        266,
        42,
        46,
        '洗盘刷新 [R]',
        `花费 ${refCost} 金币重洗外圈 16 个背光图标`,
        () => this.refreshBoard()
      );
      addCabHit(
        'btn_upgrade',
        84,
        266,
        42,
        46,
        `机台升本 (Lv.${this.machineLv}/5)`,
        this.machineLv >= 5 ? '已达到最高级【深渊黄金机皇】' : `花费 ${upgCost}G 升至 Lv.${this.machineLv + 1}，提升格效与大奖率`,
        () => this.upgradeMachine()
      );
      addCabHit(
        'btn_slap',
        136,
        266,
        42,
        46,
        '拍机箱 [空格]',
        '跑马灯快停或刚停下时拍击机箱，硬生生把灯光震进下一格 (+1格)！',
        () => this.triggerSlap()
      );
      addCabHit(
        'btn_spin',
        188,
        264,
        54,
        48,
        '投币开转 [空格]',
        '按下红色启动键投入铜币开转（也可直接拉动右侧红球拉杆！）',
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

  private renderZoomSideActions(ctx: CanvasRenderingContext2D) {
    if (this.machineZoom < 0.7 || this.shopOpen) return;
    const a = Math.min(1, (this.machineZoom - 0.7) / 0.3);

    // Subtle return button top-right of cabinet
    const rx = 592;
    const ry = 46;
    ctx.save();
    ctx.globalAlpha = a;
    drawIrregularPlaque(ctx, rx, ry, 114, 26, 'iron', { seed: 301, rivets: false, notchDepth: 2 });
    ctx.restore();
    this.text.text('返回大厅 [ESC]', rx + 57, ry + 13, {
      align: 'center',
      baseline: 'middle',
      color: '#d9ccb4',
      size: 10,
      alpha: a
    });
    if (this.phase === 'prep') {
      this.hitBoxes.push({
        id: 'btn_zoom_back',
        x: rx,
        y: ry,
        w: 114,
        h: 26,
        onClick: () => {
          this.machineFocused = false;
        }
      });
    }

    // If spins are exhausted while zoomed in, show an inviting Fight button right beside the cabinet!
    if (this.phase === 'prep' && this.spinsLeft === 0 && this.innerSpinsLeft === 0) {
      const fx = 592;
      const fy = 192;
      ctx.save();
      ctx.globalAlpha = a;
      drawIrregularPlaque(ctx, fx, fy, 126, 44, 'emerald', {
        seed: 302,
        rivets: true,
        notchDepth: 3,
        glowColor: '#9cffad'
      });
      const sw = this.sprites['icon_greatsword'];
      if (sw && sw.complete) ctx.drawImage(sw, fx + 10, fy + 10, 24, 24);
      ctx.restore();
      this.text.text('退回开战! [F]', fx + 78, fy + 22, {
        align: 'center',
        baseline: 'middle',
        color: '#f2ffed',
        size: 11.5,
        alpha: a
      });
      this.hitBoxes.push({
        id: 'btn_zoom_fight',
        x: fx,
        y: fy,
        w: 126,
        h: 44,
        onClick: () => this.startBattle()
      });
    }
  }

  private renderTopHud(ctx: CanvasRenderingContext2D) {
    // Top-Left: Compact Hero Stats Pills
    const statItems: Array<[string, string, string, string]> = [
      ['icon_sword', `${this.heroAtk}`, this.statPulse.atk > 0 ? '#ffe078' : '#f2c18d', `攻击 ${this.heroAtk} · 暴击率 ${this.heroCrit}%`],
      ['icon_shield', `${this.heroArmor}`, '#8ecae6', `护甲 ${this.heroArmor} · 下战护盾 ${this.heroShield}`],
      ['icon_star', `${this.heroUltMult.toFixed(1)}x`, '#f5cb42', `深渊斩大招倍率 ${this.heroUltMult.toFixed(1)}x (${Math.floor(this.heroEnergy)}%)`]
    ];
    statItems.forEach(([k, val, col, tip], i) => {
      const px = 12 + i * 66;
      drawIrregularPlaque(ctx, px, 8, 60, 22, 'iron', { seed: 20 + i, rivets: false, notchDepth: 2 });
      const img = this.sprites[k];
      if (img && img.complete) ctx.drawImage(img, px + 4, 11, 16, 16);
      this.text.text(val, px + 39, 19, { align: 'center', baseline: 'middle', color: col, size: 10.5 });
      this.hitBoxes.push({
        id: `top_stat_${i}`,
        x: px,
        y: 8,
        w: 60,
        h: 22,
        tooltipTitle: '赌徒骑士',
        tooltipBody: tip,
        tooltipAccent: col
      });
    });

    // Top-Center: Minimal Stage Crest (hidden when cabinet marquee occupies top center in zoom!)
    if (this.machineZoom < 0.35) {
      drawIrregularPlaque(ctx, 336, 8, 96, 22, this.enemyDef.isBoss ? 'crimson' : 'bronze', {
        seed: 31,
        rivets: false,
        notchDepth: 2
      });
      this.text.text(`第 ${this.stageIndex + 1} / 5 关`, 384, 19, {
        align: 'center',
        baseline: 'middle',
        color: this.enemyDef.isBoss ? '#ff9985' : '#ffe099',
        size: 10.5
      });
    }

    // Top-Right: Enemy Quick Badge + 1x Speed + Pixel Sound Toggle
    drawIrregularPlaque(ctx, 560, 8, 134, 22, 'iron', { seed: 41, rivets: false, notchDepth: 2 });
    const swImg = this.sprites['icon_sword'];
    if (swImg && swImg.complete) ctx.drawImage(swImg, 565, 11, 15, 15);
    this.text.text(`${this.enemyAtk}`, 584, 19, { baseline: 'middle', color: '#ff9c8a', size: 10.5 });
    this.text.text(this.enemyDef.name, 686, 19, {
      align: 'right',
      baseline: 'middle',
      color: '#e6d1b8',
      size: 10.5
    });

    drawIrregularPlaque(ctx, 700, 8, 26, 22, 'iron', { seed: 5, rivets: false, notchDepth: 2 });
    this.text.text(`${this.battleSpeed}x`, 713, 19, {
      align: 'center',
      baseline: 'middle',
      color: this.battleSpeed > 1 ? '#ffe078' : '#cbb89d',
      size: 10
    });
    this.hitBoxes.push({
      id: 'btn_speed',
      x: 700,
      y: 8,
      w: 26,
      h: 22,
      tooltipTitle: '战斗倍速',
      tooltipBody: '切换 1x / 2x 自动战斗倍速',
      onClick: () => {
        this.battleSpeed = this.battleSpeed === 1 ? 2 : 1;
      }
    });

    drawIrregularPlaque(ctx, 730, 8, 26, 22, 'iron', { seed: 8, rivets: false, notchDepth: 2 });
    const sfxImg = this.sprites[audio.muted ? 'ui_sfx_off' : 'ui_sfx_on'];
    if (sfxImg && sfxImg.complete) ctx.drawImage(sfxImg, 735, 13, 16, 12);
    this.hitBoxes.push({
      id: 'btn_mute',
      x: 730,
      y: 8,
      w: 26,
      h: 22,
      tooltipTitle: '音效开关',
      tooltipBody: '切换 8-bit 复古街机音效',
      onClick: () => {
        audio.muted = !audio.muted;
      }
    });
  }

  private renderBottomFloorDock(ctx: CanvasRenderingContext2D) {
    // Left Floor Dock: Gold + 3 Gear Icons + 4 Hex Gems + Spin Coin Pips
    drawIrregularPlaque(ctx, 12, 392, 64, 30, 'bronze', { seed: 29, rivets: false, notchDepth: 2 });
    const coinImg = this.sprites['vfx_coin_0'];
    if (coinImg && coinImg.complete) ctx.drawImage(coinImg, 17, 398, 18, 18);
    this.text.text(`${this.gold}`, 55, 407, {
      align: 'center',
      baseline: 'middle',
      color: this.statPulse.gold > 0 ? '#fff59d' : '#ffd24d',
      size: 12
    });

    const slots: Array<[EquipSlot, string]> = [
      ['weapon', '武器槽'],
      ['armor', '防具槽'],
      ['mod', '机改槽']
    ];
    slots.forEach(([slot, label], i) => {
      const sx = 82 + i * 32;
      const sy = 392;
      const eq = this.equipped[slot];
      drawIrregularPlaque(ctx, sx, sy, 29, 30, eq ? 'bronze' : 'iron', {
        seed: 50 + i,
        rivets: false,
        notchDepth: 2,
        glowColor: eq ? eq.accent : undefined
      });
      if (eq) {
        const img = this.sprites[eq.iconKey];
        if (img && img.complete) ctx.drawImage(img, sx + 4, sy + 5, 20, 20);
        this.hitBoxes.push({
          id: `eq_${slot}`,
          x: sx,
          y: sy,
          w: 29,
          h: 30,
          tooltipTitle: `${eq.name} [${label}]`,
          tooltipBody: eq.desc,
          tooltipAccent: eq.accent
        });
      } else {
        ctx.fillStyle = '#241d1a';
        ctx.fillRect(sx + 10, sy + 11, 9, 9);
        this.hitBoxes.push({
          id: `eq_${slot}`,
          x: sx,
          y: sy,
          w: 29,
          h: 30,
          tooltipTitle: label,
          tooltipBody: '点击右下角【黑市】购买改装装备'
        });
      }
    });

    for (let i = 0; i < 4; i++) {
      const colIdx = i % 2;
      const rowIdx = Math.floor(i / 2);
      const hx = 184 + colIdx * 24;
      const hy = 392 + rowIdx * 16;
      const hex = this.hexes[i];
      if (hex) {
        const theme = hex.rarity === 'prismatic' ? 'crimson' : hex.rarity === 'gold' ? 'bronze' : 'iron';
        const col = hex.rarity === 'prismatic' ? '#ff70a6' : hex.rarity === 'gold' ? '#ffd24d' : '#c9d1d9';
        drawIrregularPlaque(ctx, hx, hy, 21, 14, theme, { seed: 70 + i, rivets: false, notchDepth: 1 });
        this.text.text(hex.name.slice(0, 1), hx + 10.5, hy + 7, {
          align: 'center',
          baseline: 'middle',
          color: col,
          size: 9
        });
        this.hitBoxes.push({
          id: `hex_${hex.id}`,
          x: hx,
          y: hy,
          w: 21,
          h: 14,
          tooltipTitle: hex.name,
          tooltipBody: hex.desc,
          tooltipAccent: col
        });
      } else {
        ctx.fillStyle = 'rgba(12, 9, 11, 0.65)';
        ctx.fillRect(hx, hy, 21, 13);
      }
    }

    // Remaining spin coins sitting above left dock
    if (this.phase !== 'battle') {
      for (let i = 0; i < this.maxSpinsPerStage; i++) {
        const cx = 14 + i * 16;
        const cy = 372;
        if (i < this.spinsLeft && coinImg && coinImg.complete) {
          ctx.drawImage(coinImg, cx, cy, 14, 14);
        } else {
          ctx.fillStyle = 'rgba(12, 9, 10, 0.55)';
          ctx.fillRect(cx + 2, cy + 2, 10, 10);
        }
      }
    }

    // Right Floor Dock (visible in World View, gently hidden when zoomed into cabinet)
    if (this.machineZoom < 0.4) {
      const canShop = this.phase === 'prep';
      const hasAffordable = canShop && this.shopOffers.some((e) => this.gold >= e.cost);
      drawIrregularPlaque(ctx, 548, 388, 86, 34, this.shopOpen ? 'bronze' : canShop ? 'wood' : 'iron', {
        seed: 131,
        rivets: true,
        notchDepth: 3,
        glowColor: hasAffordable ? '#ffd24d' : undefined
      });
      const shopImg = this.sprites['ui_shop'];
      if (shopImg && shopImg.complete) ctx.drawImage(shopImg, 558, 396, 18, 18);
      this.text.text('黑市', 604, 405, {
        align: 'center',
        baseline: 'middle',
        color: canShop ? '#f5d487' : '#6e6055',
        size: 11.5
      });
      if (hasAffordable) {
        ctx.fillStyle = '#4eff8a';
        ctx.fillRect(624, 392, 5, 5);
      }
      this.hitBoxes.push({
        id: 'btn_shop_toggle',
        x: 548,
        y: 388,
        w: 86,
        h: 34,
        tooltipTitle: '地下黑市 [B]',
        tooltipBody: '使用金币购买武器、护甲与机台改装件',
        onClick: () => {
          if (this.phase === 'prep') {
            this.machineFocused = false;
            this.shopOpen = !this.shopOpen;
          }
        }
      });

      const canFight = this.phase === 'prep';
      const noSpins = canFight && this.spinsLeft === 0 && this.innerSpinsLeft === 0;
      drawIrregularPlaque(ctx, 642, 388, 114, 34, canFight ? 'emerald' : 'crimson', {
        seed: 145,
        rivets: true,
        notchDepth: 3,
        glowColor: noSpins ? '#9cffad' : undefined
      });
      const swImg = this.sprites['icon_greatsword'];
      if (swImg && swImg.complete) ctx.drawImage(swImg, 650, 394, 22, 22);
      this.text.text(this.phase === 'battle' ? '激战中' : '开战!', 710, 405, {
        align: 'center',
        baseline: 'middle',
        color: '#f2ffed',
        size: 12.5
      });
      this.hitBoxes.push({
        id: 'btn_fight',
        x: 642,
        y: 388,
        w: 114,
        h: 34,
        tooltipTitle: '开始自动战斗 [F]',
        tooltipBody: '在地下大厅与怪物正面决斗！',
        onClick: () => this.startBattle()
      });
    }
  }

  private renderShopOverlay(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = 'rgba(8, 5, 8, 0.72)';
    ctx.fillRect(0, 0, W, H);
    this.hitBoxes = [];

    drawIrregularPlaque(ctx, 164, 92, 440, 240, 'wood', {
      seed: 606,
      rivets: true,
      glowColor: '#d9a441',
      notchDepth: 5
    });

    this.text.text('地下黑市 · 改装装备', 384, 112, {
      align: 'center',
      baseline: 'middle',
      color: '#ffd24d',
      size: 14
    });
    this.text.text(`持有金币: ${this.gold}G`, 586, 112, {
      align: 'right',
      baseline: 'middle',
      color: '#f5c249',
      size: 11
    });

    this.shopOffers.slice(0, 3).forEach((eq, idx) => {
      const cx = 186 + idx * 136;
      const cy = 140;
      const canBuy = this.gold >= eq.cost;
      drawIrregularPlaque(ctx, cx, cy, 124, 134, canBuy ? 'parchment' : 'iron', {
        seed: 610 + idx,
        rivets: false,
        notchDepth: 3,
        glowColor: canBuy ? eq.accent : undefined
      });
      const img = this.sprites[eq.iconKey];
      if (img && img.complete) ctx.drawImage(img, cx + 42, cy + 10, 40, 40);
      this.text.text(eq.name, cx + 62, cy + 60, {
        align: 'center',
        baseline: 'middle',
        color: eq.accent,
        size: 11.5
      });
      this.text.text(eq.shortStat, cx + 62, cy + 78, {
        align: 'center',
        baseline: 'middle',
        color: '#e8d8be',
        size: 10
      });

      drawIrregularPlaque(ctx, cx + 22, cy + 96, 80, 24, canBuy ? 'emerald' : 'iron', {
        seed: 630 + idx,
        rivets: false,
        notchDepth: 2
      });
      this.text.text(`${eq.cost}G 购买`, cx + 62, cy + 108, {
        align: 'center',
        baseline: 'middle',
        color: canBuy ? '#f2ffed' : '#7a6c64',
        size: 10.5
      });

      this.hitBoxes.push({
        id: `modal_shop_${idx}`,
        x: cx,
        y: cy,
        w: 124,
        h: 134,
        tooltipTitle: eq.name,
        tooltipBody: eq.desc,
        tooltipAccent: eq.accent,
        onClick: () => this.buyEquipment(idx)
      });
    });

    const canReroll = this.gold >= 2;
    drawIrregularPlaque(ctx, 274, 290, 100, 26, canReroll ? 'arcane' : 'iron', {
      seed: 641,
      rivets: false,
      notchDepth: 2
    });
    this.text.text('换货 2G', 324, 303, {
      align: 'center',
      baseline: 'middle',
      color: canReroll ? '#85ffc4' : '#7a6c64',
      size: 10.5
    });
    this.hitBoxes.push({
      id: 'btn_shop_reroll',
      x: 274,
      y: 290,
      w: 100,
      h: 26,
      onClick: () => this.rerollShop()
    });

    drawIrregularPlaque(ctx, 394, 290, 100, 26, 'crimson', {
      seed: 642,
      rivets: false,
      notchDepth: 2
    });
    this.text.text('返回 [ESC]', 444, 303, {
      align: 'center',
      baseline: 'middle',
      color: '#fff4d6',
      size: 10.5
    });
    this.hitBoxes.push({
      id: 'btn_shop_close',
      x: 394,
      y: 290,
      w: 100,
      h: 26,
      onClick: () => {
        this.shopOpen = false;
      }
    });
  }

  private renderVfxAndCoins(ctx: CanvasRenderingContext2D) {
    if (this.coinToss) {
      const u = Math.min(1, this.coinToss.t / this.coinToss.duration);
      const x = this.coinToss.sx + (this.coinToss.tx - this.coinToss.sx) * u;
      const y =
        this.coinToss.sy +
        (this.coinToss.ty - this.coinToss.sy) * u -
        Math.sin(u * Math.PI) * 72;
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
  }

  private renderTitleOverlay(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = 'rgba(8, 5, 8, 0.72)';
    ctx.fillRect(0, 0, W, H);

    drawIrregularPlaque(ctx, 200, 110, 368, 208, 'wood', {
      seed: 777,
      rivets: true,
      glowColor: '#f5b83d',
      notchDepth: 5
    });

    const hImg = this.sprites['hero'];
    if (hImg && hImg.complete) ctx.drawImage(hImg, 222, 148, 70, 70);
    const bImg = this.sprites['enemy_boss'];
    if (bImg && bImg.complete) ctx.drawImage(bImg, 474, 140, 78, 78);

    this.text.text('投币深渊 // COINBOUND', 384, 134, {
      align: 'center',
      baseline: 'middle',
      color: '#ffd24d',
      size: 18
    });
    this.text.text('复古玛莉机 × 暗黑地牢自走棋', 384, 162, {
      align: 'center',
      baseline: 'middle',
      color: '#cbb694',
      size: 11
    });
    this.text.text('点击场景中的玛莉机台放大操作 · 拍机微操 · 决战大厅', 384, 232, {
      align: 'center',
      baseline: 'middle',
      color: '#e8d8be',
      size: 10.5
    });

    drawIrregularPlaque(ctx, 298, 260, 172, 36, 'crimson', {
      seed: 333,
      rivets: true,
      glowColor: '#ffe078'
    });
    this.text.text('投币入局 · START', 384, 278, {
      align: 'center',
      baseline: 'middle',
      color: '#fff4d6',
      size: 13
    });

    this.hitBoxes = [
      {
        id: 'btn_start_run',
        x: 298,
        y: 260,
        w: 172,
        h: 36,
        onClick: () => this.startNewRun()
      }
    ];
  }

  private renderHexPickOverlay(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = 'rgba(8, 5, 8, 0.78)';
    ctx.fillRect(0, 0, W, H);
    this.hitBoxes = [];

    this.text.text('选择 1 枚海克斯符印', 384, 80, {
      align: 'center',
      baseline: 'middle',
      color: '#ffe078',
      size: 15
    });

    this.hexChoices.forEach((hex, idx) => {
      const cx = 114 + idx * 188;
      const cy = 116;
      const theme =
        hex.rarity === 'prismatic' ? 'crimson' : hex.rarity === 'gold' ? 'bronze' : 'iron';
      const accent =
        hex.rarity === 'prismatic' ? '#ff70a6' : hex.rarity === 'gold' ? '#ffd24d' : '#c9d1d9';

      drawIrregularPlaque(ctx, cx, cy, 168, 198, theme, {
        seed: 200 + idx,
        rivets: true,
        glowColor: this.hoveredId === `pick_hex_${idx}` ? '#ffffff' : accent,
        notchDepth: 4
      });

      this.text.text(hex.name, cx + 84, cy + 40, {
        align: 'center',
        baseline: 'middle',
        color: accent,
        size: 14
      });

      const chars = [...hex.desc];
      const lines: string[] = [];
      for (let k = 0; k < chars.length; k += 12) {
        lines.push(chars.slice(k, k + 12).join(''));
      }
      lines.forEach((ln, li) => {
        this.text.text(ln, cx + 84, cy + 88 + li * 17, {
          align: 'center',
          baseline: 'middle',
          color: '#e8d8be',
          size: 11
        });
      });

      drawIrregularPlaque(ctx, cx + 38, cy + 152, 92, 26, 'emerald', {
        seed: 250 + idx,
        rivets: false,
        notchDepth: 2
      });
      this.text.text('选择', cx + 84, cy + 165, {
        align: 'center',
        baseline: 'middle',
        color: '#f0ffeb',
        size: 11
      });

      this.hitBoxes.push({
        id: `pick_hex_${idx}`,
        x: cx,
        y: cy,
        w: 168,
        h: 198,
        onClick: () => this.pickHex(hex)
      });
    });
  }

  private renderEndOverlay(ctx: CanvasRenderingContext2D) {
    const won = this.phase === 'victory';
    ctx.fillStyle = 'rgba(8, 5, 8, 0.82)';
    ctx.fillRect(0, 0, W, H);
    this.hitBoxes = [];

    drawIrregularPlaque(ctx, 214, 118, 340, 190, won ? 'bronze' : 'crimson', {
      seed: 404,
      rivets: true,
      glowColor: won ? '#ffd24d' : '#ff5959'
    });
    this.text.text(won ? '通关地下街机厅!!' : '赌徒陨落…', 384, 152, {
      align: 'center',
      baseline: 'middle',
      color: won ? '#ffe078' : '#ff7b7b',
      size: 17
    });
    this.text.text(
      `第 ${this.stageIndex + 1}/5 关 · 攻击 ${this.heroAtk} · 机台 Lv.${this.machineLv}`,
      384,
      192,
      { align: 'center', baseline: 'middle', color: '#e6d6be', size: 11.5 }
    );

    drawIrregularPlaque(ctx, 304, 244, 160, 34, 'emerald', { seed: 405, rivets: true });
    this.text.text('再来一局 · RETRY', 384, 261, {
      align: 'center',
      baseline: 'middle',
      color: '#f2ffed',
      size: 12
    });

    this.hitBoxes.push({
      id: 'btn_retry',
      x: 304,
      y: 244,
      w: 160,
      h: 34,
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
      const tw = hasIcon ? 222 : 208;
      const chars = [...(found.tooltipBody ?? '')];
      const lines: string[] = [];
      for (let k = 0; k < chars.length; k += 16) {
        lines.push(chars.slice(k, k + 16).join(''));
      }
      const th = Math.max(hasIcon ? 42 : 30, 28 + lines.length * 14);
      let tx = Math.round(this.mouseX + 12);
      let ty = Math.round(this.mouseY - th - 6);
      if (tx + tw > W - 6) tx = Math.round(this.mouseX - tw - 10);
      if (ty < 6) ty = Math.round(this.mouseY + 14);

      drawIrregularPlaque(ctx, tx, ty, tw, th, 'parchment', {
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
          color: '#efe0c6',
          size: 9.5,
          weight: 'normal'
        });
      });
    }
  }
}
