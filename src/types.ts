export type TileKind =
  | 'sword'
  | 'greatsword'
  | 'shield'
  | 'potion'
  | 'star'
  | 'coin'
  | 'amp'
  | 'respin'
  | 'luck'
  | 'jackpot';

export interface TileDef {
  kind: TileKind;
  name: string;
  shortName: string;
  accent: string;
  dimColor: string;
  iconKey: string;
  desc: (lv: number, isInner: boolean) => string;
}

export interface TileInstance {
  id: number;
  kind: TileKind;
  isInner: boolean;
  flash: number;      // 0..1 when triggered
  bounce: number;     // vertical pop pixels
  flipAnim: number;   // 0..1 on refresh
  triggeredCount: number;
}

export interface EnemyDef {
  stage: number;
  name: string;
  title: string;
  spriteKey: string;
  maxHp: number;
  atk: number;
  armor: number;
  bounty: number;
  traitName: string;
  traitDesc: string;
  isBoss?: boolean;
  thorns?: number;
  startShield?: number;
  lifesteal?: number;
  enrageEvery?: number;
}

export type EquipSlot = 'weapon' | 'armor' | 'mod';

export interface EquipmentDef {
  id: string;
  slot: EquipSlot;
  name: string;
  iconKey: string;
  shortStat: string;
  cost: number;
  accent: string;
  desc: string;
  atkBonus?: number;
  critBonus?: number;
  armorBonus?: number;
  startShield?: number;
  lifestealPct?: number;
  thorns?: number;
  extraTrainCars?: number;
  extraSlap?: number;
  extraInnerSpins?: number;
  goldPerSpin?: number;
}

export interface SpriteVfx {
  prefix: string;
  x: number;
  y: number;
  size: number;
  frame: number;
  totalFrames: number;
  fps: number;
  timer: number;
  flipX?: boolean;
}

export type HexRarity = 'silver' | 'gold' | 'prismatic';

export interface HexDef {
  id: string;
  rarity: HexRarity;
  name: string;
  desc: string;
}

export type GamePhase =
  | 'title'
  | 'prep'
  | 'spinning'
  | 'slap_window'
  | 'resolving'
  | 'battle'
  | 'hex_pick'
  | 'victory'
  | 'defeat';

export interface FloatingPopup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface FlyingOrb {
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  duration: number;
  color: string;
  iconKey?: string;
  onArrive?: () => void;
}

export interface CoinToss {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  t: number;
  duration: number;
}

export interface HitBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  cursor?: boolean;
  tooltipTitle?: string;
  tooltipBody?: string;
  tooltipAccent?: string;
  tooltipIcon?: string;
  onClick?: () => void;
}
