import {
  EnemyDef,
  EquipmentDef,
  HexDef,
  MachineVariantDef,
  MachineVariantId,
  TileDef,
  TileKind
} from './types';

export const TILE_DEFS: Record<TileKind, TileDef> = {
  sword: {
    kind: 'sword',
    name: '铁剑 · 连锋',
    shortName: '剑',
    accent: '#c9b89d',
    dimColor: '#4c433b',
    iconKey: 'icon_sword',
    desc: (lv, isInner) => {
      const base = 2 + Math.floor((lv - 1) * 0.55);
      const val = isInner ? Math.round(base * 1.6) : base;
      return `永久 +${val} 攻；单次进机厅第 2 次起命中剑类触发【连锋共鸣】额外 +2 攻！`;
    }
  },
  greatsword: {
    kind: 'greatsword',
    name: '烈焰重剑 · 灼魂',
    shortName: '重剑',
    accent: '#f06c3a',
    dimColor: '#5c2818',
    iconKey: 'icon_greatsword',
    desc: (lv, isInner) => {
      const atk = isInner ? Math.round((3 + Math.floor((lv - 1) * 0.75)) * 1.6) : 3 + Math.floor((lv - 1) * 0.75);
      const crit = isInner ? Math.round((3 + Math.floor((lv - 1) * 0.4)) * 1.6) : 3 + Math.floor((lv - 1) * 0.4);
      const burn = isInner ? 7 : 4;
      return `永久 +${atk} 攻 +${crit}% 暴；下战攻击附带【灼烧 ${burn} 点真实伤害】！`;
    }
  },
  shield: {
    kind: 'shield',
    name: '铆钉圆盾 · 棘盾',
    shortName: '盾',
    accent: '#7aa5bf',
    dimColor: '#2b3e4a',
    iconKey: 'icon_shield',
    desc: (lv, isInner) => {
      const base = 11 + (lv - 1) * 3;
      const sh = isInner ? Math.round(base * 1.6) : base;
      const arm = isInner ? 2 : 1;
      const th = isInner ? 7 : 4;
      return `下战 +${sh} 护盾、永久 +${arm} 护甲，并附带【反震尖刺 ${th} 点】反伤！`;
    }
  },
  potion: {
    kind: 'potion',
    name: '魔药瓶 · 溢疗',
    shortName: '药水',
    accent: '#4fe08a',
    dimColor: '#1b4f32',
    iconKey: 'icon_potion',
    desc: (lv, isInner) => {
      const base = 14 + (lv - 1) * 3;
      const heal = isInner ? Math.round(base * 1.6) : base;
      const maxHp = isInner ? 6 : 4;
      return `回复 ${heal} 生命、永久 +${maxHp} 上限；溢出治疗 100% 自动转化为下战护盾！`;
    }
  },
  star: {
    kind: 'star',
    name: '奥术星印 · 溢能',
    shortName: '充能',
    accent: '#f5cb42',
    dimColor: '#574615',
    iconKey: 'icon_star',
    desc: (_lv, isInner) => {
      const charge = isInner ? 65 : 40;
      const ult = isInner ? 18 : 12;
      return `大招蓄能 +${charge}%、倍率 +${ult}%；若已满能则爆发【星能溢流 +3攻 +6%暴】！`;
    }
  },
  coin: {
    kind: 'coin',
    name: '古币 · 复利',
    shortName: '金币',
    accent: '#f5b83d',
    dimColor: '#5c4114',
    iconKey: 'icon_coin',
    desc: (lv, isInner) => {
      const base = 4 + (lv - 1) * 2;
      const g = isInner ? Math.round(base * 1.6) : base;
      return `获得 ${g} 金币，且每持有 8G 额外结算 +1G【复利红利】(上限 +6G)！`;
    }
  },
  amp: {
    kind: 'amp',
    name: '×2 增幅 · 狂热',
    shortName: '×2',
    accent: '#e89338',
    dimColor: '#523012',
    iconKey: 'icon_amp',
    desc: (_lv, isInner) =>
      isInner
        ? '下一次转盘主格 ×3（封顶 ×4），且下转惊喜彩蛋率飙升 +20%！'
        : '下一次转盘主格 ×2（封顶 ×4），且下转惊喜彩蛋率飙升 +20%！'
  },
  respin: {
    kind: 'respin',
    name: '回旋币 · 巧手',
    shortName: '再转',
    accent: '#5ce6a0',
    dimColor: '#184f37',
    iconKey: 'icon_respin',
    desc: (_lv, isInner) =>
      isInner
        ? '立刻免费 +1 次内圈旋转，且 +1 次【拍机箱】微调机会！'
        : '立刻返还 +1 次旋转、+2G，且额外 +1 次【拍机箱】微调机会！'
  },
  mystery: {
    kind: 'mystery',
    name: '神秘问号 · 奇遇',
    shortName: '?',
    accent: '#b87de6',
    dimColor: '#3d2257',
    iconKey: 'icon_mystery',
    desc: (_lv, isInner) =>
      isInner
        ? '高阶深渊密匣：免费黑市装备、恶魔血契、大招瞬满或黄金喷泉！'
        : '触发未知奇遇：金币喷泉、恶魔血契、暗箱送装、时空回溯或幽灵列车！'
  }
};

export const MACHINE_VARIANTS: Record<MachineVariantId, MachineVariantDef> = {
  classic: {
    id: 'classic',
    name: '经典玛莉机',
    shortTag: '均衡发育',
    accent: '#d9aa52',
    crtBg: '#120e10',
    bulbColor: '#e6bd6a',
    passiveDesc: '均衡 16 格配比，停格概率爆发【内圈狂欢 / 列车 / 散花】',
    surpriseBonus: 0
  },
  fury: {
    id: 'fury',
    name: '血战锻炉机',
    shortTag: '攻击 +25%',
    accent: '#cf624a',
    crtBg: '#180e0f',
    bulbColor: '#d97157',
    passiveDesc: '额外装配重剑与增幅印，所有【攻击类】格子收益 +25%',
    surpriseBonus: 0.04,
    atkMult: 1.25,
    swapRemove: ['potion', 'coin'],
    swapAdd: ['greatsword', 'amp']
  },
  greed: {
    id: 'greed',
    name: '贪婪黄金机',
    shortTag: '金币+45% · 高彩蛋',
    accent: '#e0bc55',
    crtBg: '#16130c',
    bulbColor: '#e8c768',
    passiveDesc: '额外装配古币与问号，金币 +45%，内圈/列车触发率 +14%',
    surpriseBonus: 0.14,
    goldMult: 1.45,
    swapRemove: ['shield', 'sword'],
    swapAdd: ['coin', 'mystery']
  },
  bastion: {
    id: 'bastion',
    name: '圣盾庇护机',
    shortTag: '盾血 +35%',
    accent: '#6da6bd',
    crtBg: '#0d1418',
    bulbColor: '#84bdd4',
    passiveDesc: '额外装配圆盾与魔药，所有【护盾与治疗】收益 +35%',
    surpriseBonus: 0.04,
    defHealMult: 1.35,
    swapRemove: ['sword', 'coin'],
    swapAdd: ['shield', 'potion']
  },
  imperial: {
    id: 'imperial',
    name: '深渊黄金机皇',
    shortTag: '全效+20% · +1转',
    accent: '#c788a8',
    crtBg: '#171018',
    bulbColor: '#d99ebb',
    passiveDesc: '终局机厅：免费 +1 次旋转，全格收益 +20%，幸运事件 +12%',
    surpriseBonus: 0.12,
    extraSpins: 1,
    allMult: 1.2,
    swapRemove: ['sword', 'potion'],
    swapAdd: ['greatsword', 'mystery']
  }
};

export interface MachineTier {
  level: number;
  name: string;
  upgradeCost: number;
  /** Exact 16-tile curated counts (sum === 16) for predictable, balanced probabilities! */
  counts: Record<TileKind, number>;
}

export const MACHINE_TIERS: MachineTier[] = [
  {
    level: 1,
    name: '锈铁破机台',
    upgradeCost: 7,
    counts: { sword: 3, greatsword: 1, shield: 3, potion: 2, star: 2, coin: 2, amp: 1, respin: 1, mystery: 1 }
  },
  {
    level: 2,
    name: '铜铆街机',
    upgradeCost: 12,
    counts: { sword: 2, greatsword: 2, shield: 3, potion: 2, star: 2, coin: 2, amp: 1, respin: 1, mystery: 1 }
  },
  {
    level: 3,
    name: '超频魔导机',
    upgradeCost: 18,
    counts: { sword: 2, greatsword: 2, shield: 2, potion: 2, star: 2, coin: 2, amp: 2, respin: 1, mystery: 1 }
  },
  {
    level: 4,
    name: '咒金千机箱',
    upgradeCost: 26,
    counts: { sword: 1, greatsword: 3, shield: 2, potion: 2, star: 2, coin: 2, amp: 2, respin: 1, mystery: 1 }
  },
  {
    level: 5,
    name: '深渊黄金机皇',
    upgradeCost: 0,
    counts: { sword: 1, greatsword: 3, shield: 2, potion: 1, star: 2, coin: 2, amp: 2, respin: 1, mystery: 2 }
  }
];

/**
 * Builds a deliberate, symmetric 16-tile Little Mary layout:
 * - Anchors the 4 Corners (0, 4, 8, 12) with high-excitement Catalysts (重剑 / 问号 / ×2 / 回旋币)
 * - Interleaves the remaining 12 edge slots so identical icons never clump side-by-side!
 */
export function buildCuratedBoardKinds(lv: number, variantId: MachineVariantId): TileKind[] {
  const tier = MACHINE_TIERS[Math.min(MACHINE_TIERS.length - 1, Math.max(0, lv - 1))];
  const variant = MACHINE_VARIANTS[variantId];
  const counts: Record<TileKind, number> = { ...tier.counts };

  if (variant.swapRemove && variant.swapAdd) {
    for (let i = 0; i < variant.swapRemove.length; i++) {
      const rem = variant.swapRemove[i];
      const add = variant.swapAdd[i];
      if (counts[rem] > 0) {
        counts[rem]--;
        counts[add]++;
      }
    }
  }

  // Reserve 4 iconic corner anchors (slots 0, 4, 8, 12)
  const cornerPriority: TileKind[] = ['greatsword', 'mystery', 'amp', 'respin'];
  const corners: TileKind[] = [];
  for (const ck of cornerPriority) {
    if (counts[ck] > 0) {
      counts[ck]--;
      corners.push(ck);
    }
  }

  // Collect remaining tiles into a pool
  const pool: TileKind[] = [];
  for (const [k, n] of Object.entries(counts) as Array<[TileKind, number]>) {
    for (let i = 0; i < n; i++) pool.push(k);
  }
  // Shuffle pool cleanly
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  while (corners.length < 4 && pool.length > 0) {
    corners.push(pool.pop()!);
  }

  // Place corners at 0, 4, 8, 12 and greedily interleave edges to avoid adjacent duplicates!
  const result: Array<TileKind | null> = new Array(16).fill(null);
  const cornerSlots = [0, 4, 8, 12];
  cornerSlots.forEach((slot, idx) => {
    result[slot] = corners[idx];
  });

  const edgeSlots = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15];
  for (const slot of edgeSlots) {
    const prev = result[(slot + 15) % 16];
    const next = result[(slot + 1) % 16];
    // Find a tile in pool different from both neighbors
    let pickIdx = pool.findIndex((k) => k !== prev && k !== next);
    if (pickIdx === -1) pickIdx = pool.findIndex((k) => k !== prev);
    if (pickIdx === -1) pickIdx = 0;
    result[slot] = pool.splice(pickIdx, 1)[0];
  }

  return result.map((k) => k ?? 'sword');
}

export const INNER_RING_KINDS: TileKind[] = [
  'greatsword',
  'shield',
  'star',
  'coin',
  'mystery',
  'amp'
];

// 3-Act Monte-Carlo balanced monsters with distinct, choreographed signature active skills!
export const ENEMIES: EnemyDef[] = [
  {
    stage: 1,
    name: '锈铁地精',
    title: '拾荒伏兵',
    spriteKey: 'enemy_goblin',
    maxHp: 62,
    atk: 10,
    armor: 1,
    bounty: 9,
    skillId: 'double_steal',
    skillName: '连环偷刺',
    skillCooldown: 3,
    skillDesc: '每 3 回合发动折返二连刺击并偷走 2G（击杀后双倍返还）'
  },
  {
    stage: 2,
    name: '贪婪宝箱怪',
    title: '蚀金粘液',
    spriteKey: 'enemy_mimic',
    maxHp: 70,
    atk: 10,
    armor: 1,
    bounty: 10,
    thorns: 2,
    skillId: 'acid_shell',
    skillName: '毒液护壳',
    skillCooldown: 3,
    skillDesc: '自带 2 点反伤；每 3 回合喷射毒液弹并展开 14 点酸液护盾'
  },
  {
    stage: 3,
    name: '发条骸骨卫',
    title: '精英守卫',
    spriteKey: 'enemy_skeleton',
    maxHp: 110,
    atk: 13,
    armor: 2,
    bounty: 14,
    startShield: 22,
    skillId: 'shield_slam',
    skillName: '黄铜重压',
    skillCooldown: 3,
    skillDesc: '开场 22 盾；每 3 回合加固 16 盾并发动震地护盾重压'
  },
  {
    stage: 4,
    name: '幽灵荷官',
    title: '冥界庄家',
    spriteKey: 'enemy_wraith',
    maxHp: 136,
    atk: 15,
    armor: 2,
    bounty: 16,
    skillId: 'soul_drain',
    skillName: '冥火汲取',
    skillCooldown: 3,
    skillDesc: '每 3 回合释放穿甲冥火射线：回血 35% 并抽走 18% 大招蓄能'
  },
  {
    stage: 5,
    name: '深渊熔炉机王',
    title: '地下机厅之主',
    spriteKey: 'enemy_boss',
    maxHp: 560,
    atk: 25,
    armor: 4,
    bounty: 40,
    isBoss: true,
    startShield: 66,
    skillId: 'furnace_overload',
    skillName: '熔炉过载',
    skillCooldown: 3,
    skillDesc: '开场 66 盾且预蓄 1 格；每 3 回合过载 +5 攻并高跃砸出 142% 熔炉重锤！'
  }
];

export const EQUIPMENTS: EquipmentDef[] = [
  {
    id: 'w_vamp',
    slot: 'weapon',
    name: '饮血锯刃',
    iconKey: 'eq_vamp',
    shortStat: '+4⚔ 吸血',
    cost: 9,
    accent: '#e05353',
    desc: '攻击 +4，所有攻击附带 25% 吸血',
    atkBonus: 4,
    lifestealPct: 0.25
  },
  {
    id: 'w_hammer',
    slot: 'weapon',
    name: '破甲重锤',
    iconKey: 'eq_hammer',
    shortStat: '+6⚔ +15%',
    cost: 10,
    accent: '#f08b3a',
    desc: '攻击 +6，暴击率 +15%',
    atkBonus: 6,
    critBonus: 15
  },
  {
    id: 'w_luckblade',
    slot: 'weapon',
    name: '千王暗刃',
    iconKey: 'eq_dagger',
    shortStat: '+4⚔ +1G',
    cost: 10,
    accent: '#f5cb42',
    desc: '攻击 +4，每次旋转额外获得 +1 金币',
    atkBonus: 4,
    goldPerSpin: 1
  },
  {
    id: 'a_spiked',
    slot: 'armor',
    name: '荆棘铁甲',
    iconKey: 'eq_spiked',
    shortStat: '+3甲 反伤',
    cost: 8,
    accent: '#7aa5bf',
    desc: '护甲 +3，挨打时反弹 6 点伤害',
    armorBonus: 3,
    thorns: 6
  },
  {
    id: 'a_bulwark',
    slot: 'armor',
    name: '发条重壁',
    iconKey: 'eq_bulwark',
    shortStat: '+2甲 +22盾',
    cost: 9,
    accent: '#8dc7e0',
    desc: '护甲 +2，每战开场直接 +22 护盾',
    armorBonus: 2,
    startShield: 22
  },
  {
    id: 'm_magnet',
    slot: 'mod',
    name: '列车挂钩',
    iconKey: 'eq_magnet',
    shortStat: '火车+2节',
    cost: 9,
    accent: '#4aff7d',
    desc: '惊喜彩蛋触发率 +8%，且【开火车】长度 +2 节！',
    extraTrainCars: 2
  },
  {
    id: 'm_grease',
    slot: 'mod',
    name: '强击铁拳',
    iconKey: 'eq_fist',
    shortStat: '拍机+1',
    cost: 8,
    accent: '#f5b83d',
    desc: '每次进机厅【拍机箱】次数 +1，且每次拍击 +2 攻',
    extraSlap: 1
  },
  {
    id: 'm_chip',
    slot: 'mod',
    name: '改装主板',
    iconKey: 'eq_chip',
    shortStat: '内圈+1转',
    cost: 10,
    accent: '#d97896',
    desc: '触发【内圈狂欢】时，额外增加 +1 次免费内圈旋转',
    extraInnerSpins: 1
  }
];

export const HEXES: HexDef[] = [
  {
    id: 'h_pocket',
    rarity: 'silver',
    name: '零钱暗袋',
    desc: '每次进入机厅，旋转次数 +1'
  },
  {
    id: 'h_slap',
    rarity: 'silver',
    name: '铁掌拍机',
    desc: '每次进入机厅【拍机箱】次数 +1'
  },
  {
    id: 'h_discount',
    rarity: 'silver',
    name: '熟客洗盘',
    desc: '刷新转盘花费减少 2 金币（最低 1 金币）'
  },
  {
    id: 'h_spark',
    rarity: 'silver',
    name: '保底火花',
    desc: '每次没转到剑类格子时，永久 +1 攻击'
  },
  {
    id: 'h_twolight',
    rarity: 'gold',
    name: '双灯起步',
    desc: '每次进机厅的第 1 次旋转，额外随机点亮 1 格！'
  },
  {
    id: 'h_train_gold',
    rarity: 'gold',
    name: '黄金列车',
    desc: '惊喜开火车概率 +10%，且每碾过 1 格额外爆 +2 金币'
  },
  {
    id: 'h_shield_atk',
    rarity: 'gold',
    name: '重盾冲击',
    desc: '开战时，当前护盾的 40% 转化为本战额外攻击'
  },
  {
    id: 'h_free_refresh',
    rarity: 'gold',
    name: '免费换牌',
    desc: '每次进机厅前 2 次刷新转盘完全免费'
  },
  {
    id: 'h_twin_orb',
    rarity: 'prismatic',
    name: '双龙戏珠',
    desc: '外圈每次旋转同时跑出 2 盏灯，双格同时结算！'
  },
  {
    id: 'h_inner_king',
    rarity: 'prismatic',
    name: '内圈主宰',
    desc: '进内圈变为连转 3 次，且内圈格子效果再 ×1.3'
  },
  {
    id: 'h_triple',
    rarity: 'prismatic',
    name: '大三元协议',
    desc: '单次机厅中到第 3 个同类图标时，永久 +6 攻且 +10 金币'
  },
  {
    id: 'h_allin',
    rarity: 'prismatic',
    name: '终末超频',
    desc: '机厅最后 1 枚旋转币，结算效果直接翻倍！'
  }
];
