import { EnemyDef, EquipmentDef, HexDef, TileDef, TileKind } from './types';

export const TILE_DEFS: Record<TileKind, TileDef> = {
  sword: {
    kind: 'sword',
    name: '铁剑',
    shortName: '剑',
    accent: '#c9b89d',
    dimColor: '#4c433b',
    iconKey: 'icon_sword',
    desc: (lv, isInner) => {
      const val = (2 + (lv - 1)) * (isInner ? 2 : 1);
      return `永久增加 ${val} 点攻击力`;
    }
  },
  greatsword: {
    kind: 'greatsword',
    name: '烈焰重剑',
    shortName: '重剑',
    accent: '#f06c3a',
    dimColor: '#5c2818',
    iconKey: 'icon_greatsword',
    desc: (lv, isInner) => {
      const atk = (4 + (lv - 1) * 2) * (isInner ? 2 : 1);
      const crit = (4 + (lv - 1)) * (isInner ? 2 : 1);
      return `永久 +${atk} 攻击，+${crit}% 暴击率`;
    }
  },
  shield: {
    kind: 'shield',
    name: '铆钉圆盾',
    shortName: '盾',
    accent: '#7aa5bf',
    dimColor: '#2b3e4a',
    iconKey: 'icon_shield',
    desc: (lv, isInner) => {
      const sh = (11 + (lv - 1) * 3) * (isInner ? 2 : 1);
      const arm = isInner ? 2 : 1;
      return `下战获得 ${sh} 护盾，永久 +${arm} 护甲`;
    }
  },
  potion: {
    kind: 'potion',
    name: '魔药瓶',
    shortName: '药水',
    accent: '#4fe08a',
    dimColor: '#1b4f32',
    iconKey: 'icon_potion',
    desc: (lv, isInner) => {
      const heal = (13 + (lv - 1) * 3) * (isInner ? 2 : 1);
      const maxHp = 3 * (isInner ? 2 : 1);
      return `回复 ${heal} 生命，永久 +${maxHp} 生命上限`;
    }
  },
  star: {
    kind: 'star',
    name: '奥术星印',
    shortName: '充能',
    accent: '#f5cb42',
    dimColor: '#574615',
    iconKey: 'icon_star',
    desc: (_lv, isInner) => {
      const charge = isInner ? 60 : 35;
      const ult = isInner ? 25 : 12;
      return `战前蓄能 +${charge}%，大招威力永久 +${ult}%`;
    }
  },
  coin: {
    kind: 'coin',
    name: '古币',
    shortName: '金币',
    accent: '#f5b83d',
    dimColor: '#5c4114',
    iconKey: 'icon_coin',
    desc: (lv, isInner) => {
      const g = (4 + (lv - 1) * 2) * (isInner ? 2 : 1);
      return `获得 ${g} 金币，用于洗盘、升本与黑市`;
    }
  },
  amp: {
    kind: 'amp',
    name: '×2 增幅印',
    shortName: '×2',
    accent: '#e89338',
    dimColor: '#523012',
    iconKey: 'icon_amp',
    desc: (_lv, isInner) =>
      isInner
        ? '下一次转盘结算效果 ×3（内圈强化）'
        : '下一次转盘结算效果 ×2（可叠加）'
  },
  respin: {
    kind: 'respin',
    name: '回旋币',
    shortName: '再转',
    accent: '#5ce6a0',
    dimColor: '#184f37',
    iconKey: 'icon_respin',
    desc: (_lv, isInner) =>
      isInner ? '立刻免费 +2 次旋转机会！' : '立刻返还 +1 次旋转机会并 +2 金币'
  },
  luck: {
    kind: 'luck',
    name: 'LUCK 彩蛋',
    shortName: 'LUCK',
    accent: '#4aff7d',
    dimColor: '#164d26',
    iconKey: 'icon_luck',
    desc: (_lv, isInner) =>
      isInner
        ? '引爆【全盘散花】随机点亮 4 格内圈大奖！'
        : '随机触发【开火车】连扫4格 或【仙女散花】多亮3灯'
  },
  jackpot: {
    kind: 'jackpot',
    name: '777 内圈门',
    shortName: '777',
    accent: '#ff4d4d',
    dimColor: '#591616',
    iconKey: 'icon_jackpot',
    desc: (_lv, isInner) =>
      isInner
        ? '超级大奖：+15 金币并立刻斩获 +8 永久攻击！'
        : '切入高价值【内圈狂欢】，免费连转 2 次！'
  }
};

export interface MachineTier {
  level: number;
  name: string;
  upgradeCost: number; // cost to upgrade FROM this level to next
  weights: Record<TileKind, number>;
}

export const MACHINE_TIERS: MachineTier[] = [
  {
    level: 1,
    name: '锈铁破机台',
    upgradeCost: 7,
    weights: {
      sword: 24,
      greatsword: 6,
      shield: 20,
      potion: 12,
      star: 10,
      coin: 14,
      amp: 4,
      respin: 3,
      luck: 5,
      jackpot: 2
    }
  },
  {
    level: 2,
    name: '铜铆街机',
    upgradeCost: 11,
    weights: {
      sword: 20,
      greatsword: 10,
      shield: 18,
      potion: 12,
      star: 11,
      coin: 13,
      amp: 6,
      respin: 4,
      luck: 7,
      jackpot: 4
    }
  },
  {
    level: 3,
    name: '超频魔导机',
    upgradeCost: 16,
    weights: {
      sword: 15,
      greatsword: 14,
      shield: 16,
      potion: 12,
      star: 12,
      coin: 12,
      amp: 8,
      respin: 5,
      luck: 9,
      jackpot: 6
    }
  },
  {
    level: 4,
    name: '咒金千机箱',
    upgradeCost: 22,
    weights: {
      sword: 10,
      greatsword: 18,
      shield: 14,
      potion: 12,
      star: 12,
      coin: 11,
      amp: 10,
      respin: 7,
      luck: 11,
      jackpot: 8
    }
  },
  {
    level: 5,
    name: '深渊黄金机皇',
    upgradeCost: 0,
    weights: {
      sword: 6,
      greatsword: 22,
      shield: 12,
      potion: 11,
      star: 12,
      coin: 10,
      amp: 11,
      respin: 8,
      luck: 13,
      jackpot: 11
    }
  }
];

export const INNER_RING_KINDS: TileKind[] = [
  'greatsword',
  'shield',
  'amp',
  'coin',
  'star',
  'luck'
];

export const ENEMIES: EnemyDef[] = [
  {
    stage: 1,
    name: '锈铁地精',
    title: '第一层 · 拾荒伏兵',
    spriteKey: 'enemy_goblin',
    maxHp: 46,
    atk: 7,
    armor: 0,
    bounty: 7,
    traitName: '轻捷匕首',
    traitDesc: '出手偏快，注意转出圆盾抵挡伤害'
  },
  {
    stage: 2,
    name: '贪婪宝箱怪',
    title: '第二层 · 蚀金粘液',
    spriteKey: 'enemy_mimic',
    maxHp: 82,
    atk: 10,
    armor: 1,
    bounty: 9,
    thorns: 2,
    traitName: '黏液尖刺',
    traitDesc: '每次挨打反弹 2 点伤害，适合堆盾或吸血'
  },
  {
    stage: 3,
    name: '发条骸骨卫',
    title: '第三层 · 精英守卫',
    spriteKey: 'enemy_skeleton',
    maxHp: 128,
    atk: 14,
    armor: 2,
    bounty: 12,
    startShield: 22,
    traitName: '黄铜重盾',
    traitDesc: '开场自带 22 护盾与 2 护甲，建议升本提攻'
  },
  {
    stage: 4,
    name: '幽灵荷官',
    title: '第四层 · 冥界庄家',
    spriteKey: 'enemy_wraith',
    maxHp: 175,
    atk: 17,
    armor: 2,
    bounty: 14,
    lifesteal: 0.25,
    traitName: '噬魂吸血',
    traitDesc: '造成伤害会回复 25% 生命，用大招爆发破局'
  },
  {
    stage: 5,
    name: '深渊熔炉机王',
    title: '终局 · 地下机厅之主',
    spriteKey: 'enemy_boss',
    maxHp: 265,
    atk: 21,
    armor: 3,
    bounty: 30,
    isBoss: true,
    startShield: 30,
    enrageEvery: 3,
    traitName: '熔炉狂暴',
    traitDesc: '每 3 回合攻击 +4，开场 30 盾！全力押注大成'
  }
];

export const EQUIPMENTS: EquipmentDef[] = [
  {
    id: 'w_vamp',
    slot: 'weapon',
    name: '饮血锯刃',
    iconKey: 'eq_vamp',
    shortStat: '+4⚔ 吸血',
    cost: 10,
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
    shortStat: '+7⚔ +15%',
    cost: 11,
    accent: '#f08b3a',
    desc: '攻击 +7，暴击率 +15%',
    atkBonus: 7,
    critBonus: 15
  },
  {
    id: 'w_luckblade',
    slot: 'weapon',
    name: '千王暗刃',
    iconKey: 'eq_dagger',
    shortStat: '+5⚔ +1G',
    cost: 12,
    accent: '#f5cb42',
    desc: '攻击 +5，每次旋转额外获得 +1 金币',
    atkBonus: 5,
    goldPerSpin: 1
  },
  {
    id: 'a_spiked',
    slot: 'armor',
    name: '荆棘铁甲',
    iconKey: 'eq_spiked',
    shortStat: '+3🛡 反伤',
    cost: 9,
    accent: '#7aa5bf',
    desc: '护甲 +3，挨打时反弹 5 点伤害',
    armorBonus: 3,
    thorns: 5
  },
  {
    id: 'a_bulwark',
    slot: 'armor',
    name: '发条重壁',
    iconKey: 'eq_bulwark',
    shortStat: '+2甲 +18盾',
    cost: 10,
    accent: '#8dc7e0',
    desc: '护甲 +2，每战开场直接 +18 护盾',
    armorBonus: 2,
    startShield: 18
  },
  {
    id: 'm_magnet',
    slot: 'mod',
    name: '列车挂钩',
    iconKey: 'eq_magnet',
    shortStat: '火车+2节',
    cost: 10,
    accent: '#4aff7d',
    desc: '触发【开火车】时，列车长度 +2 节！',
    extraTrainCars: 2
  },
  {
    id: 'm_grease',
    slot: 'mod',
    name: '强击铁拳',
    iconKey: 'eq_fist',
    shortStat: '拍机+1',
    cost: 9,
    accent: '#f5b83d',
    desc: '每关【拍机箱】次数 +1，且每次拍击 +2 攻',
    extraSlap: 1
  },
  {
    id: 'm_chip',
    slot: 'mod',
    name: '改装主板',
    iconKey: 'eq_chip',
    shortStat: '内圈+1转',
    cost: 12,
    accent: '#ff5c7c',
    desc: '进入【777内圈】时，免费旋转次数 +1',
    extraInnerSpins: 1
  }
];

export const HEXES: HexDef[] = [
  // Silver
  {
    id: 'h_pocket',
    rarity: 'silver',
    name: '零钱暗袋',
    desc: '每关备战旋转次数 +1'
  },
  {
    id: 'h_slap',
    rarity: 'silver',
    name: '铁掌拍机',
    desc: '每关【拍机箱】次数 +1，拍击后格效微增'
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
  // Gold
  {
    id: 'h_twolight',
    rarity: 'gold',
    name: '双灯起步',
    desc: '每关第 1 次旋转结束时，额外随机点亮 1 格！'
  },
  {
    id: 'h_train_gold',
    rarity: 'gold',
    name: '黄金列车',
    desc: '开火车每碾过 1 格，额外爆出 +2 金币'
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
    desc: '每关前 2 次刷新转盘完全免费'
  },
  // Prismatic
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
    desc: '进内圈变为连转 3 次，且内圈格子效果再 ×1.5'
  },
  {
    id: 'h_triple',
    rarity: 'prismatic',
    name: '大三元协议',
    desc: '单关中到第 3 个同类图标时，永久 +10 攻且 +12 金币'
  },
  {
    id: 'h_allin',
    rarity: 'prismatic',
    name: '终末超频',
    desc: '每关最后 1 枚旋转币，结算效果直接翻倍！'
  }
];
