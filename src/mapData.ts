import { MACHINE_VARIANTS } from './data';
import { MapNode, MapNodeType } from './types';

export interface MapNodeVisual {
  iconKey: string;
  title: string;
  desc: string;
  accent: string;
  sealTheme: 'bronze' | 'iron' | 'crimson' | 'wood' | 'arcane' | 'emerald';
}

export const MAP_NODE_META: Record<MapNodeType, MapNodeVisual> = {
  machine: {
    iconKey: 'node_machine',
    title: '特色玛莉机厅',
    desc: '进入主题机台旋转发育，10 种特色图标联动成长，任意停格皆有概率爆发火车/散花！',
    accent: '#ffd24d',
    sealTheme: 'bronze'
  },
  battle: {
    iconKey: 'node_battle',
    title: '地牢遭遇战',
    desc: '与身怀专属技能的守卫决斗，胜利赢取金币、+2 永久攻击与战后休整 +10 血！',
    accent: '#e0d2bc',
    sealTheme: 'iron'
  },
  elite: {
    iconKey: 'node_elite',
    title: '精英守卫战',
    desc: '高压精英首领！击破掉落巨额金币、+3 攻 +1 甲、休整 +16 血与【海克斯三选一】！',
    accent: '#ff6b5c',
    sealTheme: 'crimson'
  },
  shop: {
    iconKey: 'ui_shop',
    title: '地下黑市摊',
    desc: '花费金币选购强力改装装备，也可花 5G 在营火回复 38 点生命。',
    accent: '#f0b860',
    sealTheme: 'wood'
  },
  altar: {
    iconKey: 'node_altar',
    title: '海克斯祭坛',
    desc: '铭刻改变流派的【海克斯三选一】，并获祭坛赐福：+3 攻、+12 上限且回 16 血！',
    accent: '#63f2a6',
    sealTheme: 'arcane'
  },
  boss: {
    iconKey: 'node_boss',
    title: '深渊熔炉机王',
    desc: '地下街机厅最终主宰！击败它通关三幕深渊征途！',
    accent: '#ff5247',
    sealTheme: 'crimson'
  }
};

export const ACT_META: Record<1 | 2 | 3, { title: string; sub: string; accent: string }> = {
  1: { title: 'I · 锈铁前厅', sub: '起步构筑', accent: '#d9aa5a' },
  2: { title: 'II · 齿轮赌场', sub: '流派成型', accent: '#82b6cc' },
  3: { title: 'III · 深渊熔炉', sub: '终局决战', accent: '#cf6858' }
};

export function getNodeDisplayAccent(node: MapNode): string {
  if (node.type === 'machine' && node.machineVariant) {
    return MACHINE_VARIANTS[node.machineVariant].accent;
  }
  return MAP_NODE_META[node.type].accent;
}

/**
 * 11-column, 3-Act underground expedition map sculpted with organic cavern elevation waves
 * and architectural Act Gateways (NOT a flat 3-row spreadsheet grid!).
 */
export function createDungeonMap(): MapNode[] {
  const jx = (n: number) => Math.round((Math.random() - 0.5) * n);
  const jy = (n: number) => Math.round((Math.random() - 0.5) * n);

  // Sculpted organic elevation waves across the 3 subterranean chambers (y in 116..304)
  const colPos: Array<{ x: number; ys: [number, number, number] }> = [
    { x: 66,  ys: [204, 204, 204] }, // Col 0: Entrance Arch
    { x: 126, ys: [148, 204, 266] }, // Col 1: Twin Vestibule
    { x: 188, ys: [118, 196, 286] }, // Col 2: Expanded Hall
    { x: 248, ys: [142, 212, 274] }, // Col 3: Act I Gateway Pinch
    { x: 314, ys: [122, 192, 266] }, // Col 4: Act II Upper Gallery
    { x: 378, ys: [138, 218, 294] }, // Col 5: Roulette Pit Dip
    { x: 440, ys: [124, 200, 276] }, // Col 6: Act II Exit Arch
    { x: 506, ys: [118, 196, 286] }, // Col 7: Act III Crucible Descent
    { x: 568, ys: [134, 214, 288] }, // Col 8: Inner Furnace Ring
    { x: 630, ys: [158, 208, 262] }, // Col 9: Twin Pre-Boss Threshold
    { x: 696, ys: [208, 208, 208] }, // Col 10: Iron Pit Boss Throne
  ];

  const px = (c: number) => colPos[c].x + (c === 0 || c === 10 ? 0 : jx(5));
  const py = (c: number, r: 0 | 1 | 2) => colPos[c].ys[r] + (c === 0 || c === 10 ? 0 : jy(7));

  const flipC2 = Math.random() < 0.5;
  const flipC5 = Math.random() < 0.5;
  const flipC7 = Math.random() < 0.5;

  const nodes: MapNode[] = [
    // ========== ACT I · 锈铁前厅 (Cols 0 - 3) ==========
    {
      id: 'c0_0',
      act: 1,
      col: 0,
      row: 1,
      x: px(0),
      y: py(0, 1),
      type: 'machine',
      machineVariant: 'classic',
      label: '经典机台',
      nextIds: ['c1_0', 'c1_1'],
      visited: false
    },
    {
      id: 'c1_0',
      act: 1,
      col: 1,
      row: 0,
      x: px(1),
      y: py(1, 0),
      type: 'battle',
      label: '锈铁地精',
      enemyIdx: 0,
      nextIds: ['c2_0', 'c2_1'],
      visited: false
    },
    {
      id: 'c1_1',
      act: 1,
      col: 1,
      row: 2,
      x: px(1),
      y: py(1, 2),
      type: 'battle',
      label: '宝箱粘液',
      enemyIdx: 1,
      nextIds: ['c2_1', 'c2_2'],
      visited: false
    },
    {
      id: 'c2_0',
      act: 1,
      col: 2,
      row: 0,
      x: px(2),
      y: py(2, 0),
      type: flipC2 ? 'altar' : 'machine',
      machineVariant: flipC2 ? undefined : 'fury',
      label: flipC2 ? '海克斯祭坛' : '血战锻炉机',
      nextIds: ['c3_0', 'c3_1'],
      visited: false
    },
    {
      id: 'c2_1',
      act: 1,
      col: 2,
      row: 1,
      x: px(2),
      y: py(2, 1),
      type: flipC2 ? 'machine' : 'altar',
      machineVariant: flipC2 ? 'fury' : undefined,
      label: flipC2 ? '血战锻炉机' : '海克斯祭坛',
      nextIds: ['c3_0', 'c3_1', 'c3_2'],
      visited: false
    },
    {
      id: 'c2_2',
      act: 1,
      col: 2,
      row: 2,
      x: px(2),
      y: py(2, 2),
      type: 'shop',
      label: '地下黑市',
      nextIds: ['c3_1', 'c3_2'],
      visited: false
    },
    {
      id: 'c3_0',
      act: 1,
      col: 3,
      row: 0,
      x: px(3),
      y: py(3, 0),
      type: 'elite',
      label: '精英骸骨卫',
      enemyIdx: 2,
      nextIds: ['c4_0', 'c4_1'],
      visited: false
    },
    {
      id: 'c3_1',
      act: 1,
      col: 3,
      row: 1,
      x: px(3),
      y: py(3, 1),
      type: 'battle',
      label: '重甲宝箱怪',
      enemyIdx: 1,
      nextIds: ['c4_0', 'c4_1', 'c4_2'],
      visited: false
    },
    {
      id: 'c3_2',
      act: 1,
      col: 3,
      row: 2,
      x: px(3),
      y: py(3, 2),
      type: 'machine',
      machineVariant: 'greed',
      label: '贪婪黄金机',
      nextIds: ['c4_1', 'c4_2'],
      visited: false
    },

    // ========== ACT II · 齿轮赌场 (Cols 4 - 6) ==========
    {
      id: 'c4_0',
      act: 2,
      col: 4,
      row: 0,
      x: px(4),
      y: py(4, 0),
      type: 'shop',
      label: '赌场黑市',
      nextIds: ['c5_0', 'c5_1'],
      visited: false
    },
    {
      id: 'c4_1',
      act: 2,
      col: 4,
      row: 1,
      x: px(4),
      y: py(4, 1),
      type: 'machine',
      machineVariant: 'bastion',
      label: '圣盾庇护机',
      nextIds: ['c5_0', 'c5_1', 'c5_2'],
      visited: false
    },
    {
      id: 'c4_2',
      act: 2,
      col: 4,
      row: 2,
      x: px(4),
      y: py(4, 2),
      type: 'altar',
      label: '符印祭坛',
      nextIds: ['c5_1', 'c5_2'],
      visited: false
    },
    {
      id: 'c5_0',
      act: 2,
      col: 5,
      row: 0,
      x: px(5),
      y: py(5, 0),
      type: flipC5 ? 'machine' : 'elite',
      machineVariant: flipC5 ? 'fury' : undefined,
      enemyIdx: flipC5 ? undefined : 3,
      label: flipC5 ? '超频锻炉机' : '精英荷官',
      nextIds: ['c6_0', 'c6_1'],
      visited: false
    },
    {
      id: 'c5_1',
      act: 2,
      col: 5,
      row: 1,
      x: px(5),
      y: py(5, 1),
      type: 'battle',
      label: '发条巡卫',
      enemyIdx: 2,
      nextIds: ['c6_0', 'c6_1', 'c6_2'],
      visited: false
    },
    {
      id: 'c5_2',
      act: 2,
      col: 5,
      row: 2,
      x: px(5),
      y: py(5, 2),
      type: flipC5 ? 'elite' : 'machine',
      machineVariant: flipC5 ? undefined : 'fury',
      enemyIdx: flipC5 ? 3 : undefined,
      label: flipC5 ? '精英荷官' : '超频锻炉机',
      nextIds: ['c6_1', 'c6_2'],
      visited: false
    },
    {
      id: 'c6_0',
      act: 2,
      col: 6,
      row: 0,
      x: px(6),
      y: py(6, 0),
      type: 'machine',
      machineVariant: 'greed',
      label: '黄金彩蛋机',
      nextIds: ['c7_0', 'c7_1'],
      visited: false
    },
    {
      id: 'c6_1',
      act: 2,
      col: 6,
      row: 1,
      x: px(6),
      y: py(6, 1),
      type: 'battle',
      label: '冥界赌徒',
      enemyIdx: 3,
      nextIds: ['c7_0', 'c7_1', 'c7_2'],
      visited: false
    },
    {
      id: 'c6_2',
      act: 2,
      col: 6,
      row: 2,
      x: px(6),
      y: py(6, 2),
      type: 'shop',
      label: '秘宝摊位',
      nextIds: ['c7_1', 'c7_2'],
      visited: false
    },

    // ========== ACT III · 深渊熔炉 (Cols 7 - 10) ==========
    {
      id: 'c7_0',
      act: 3,
      col: 7,
      row: 0,
      x: px(7),
      y: py(7, 0),
      type: flipC7 ? 'machine' : 'altar',
      machineVariant: flipC7 ? 'bastion' : undefined,
      label: flipC7 ? '圣盾堡垒机' : '高阶祭坛',
      nextIds: ['c8_0', 'c8_1'],
      visited: false
    },
    {
      id: 'c7_1',
      act: 3,
      col: 7,
      row: 1,
      x: px(7),
      y: py(7, 1),
      type: flipC7 ? 'altar' : 'machine',
      machineVariant: flipC7 ? undefined : 'bastion',
      label: flipC7 ? '高阶祭坛' : '圣盾堡垒机',
      nextIds: ['c8_0', 'c8_1', 'c8_2'],
      visited: false
    },
    {
      id: 'c7_2',
      act: 3,
      col: 7,
      row: 2,
      x: px(7),
      y: py(7, 2),
      type: 'elite',
      label: '骸骨督军',
      enemyIdx: 2,
      nextIds: ['c8_1', 'c8_2'],
      visited: false
    },
    {
      id: 'c8_0',
      act: 3,
      col: 8,
      row: 0,
      x: px(8),
      y: py(8, 0),
      type: 'elite',
      label: '冥火庄家',
      enemyIdx: 3,
      nextIds: ['c9_0', 'c9_1'],
      visited: false
    },
    {
      id: 'c8_1',
      act: 3,
      col: 8,
      row: 1,
      x: px(8),
      y: py(8, 1),
      type: 'battle',
      label: '熔炉近卫',
      enemyIdx: 2,
      nextIds: ['c9_0', 'c9_1'],
      visited: false
    },
    {
      id: 'c8_2',
      act: 3,
      col: 8,
      row: 2,
      x: px(8),
      y: py(8, 2),
      type: 'shop',
      label: '终局黑市',
      nextIds: ['c9_0', 'c9_1'],
      visited: false
    },
    {
      id: 'c9_0',
      act: 3,
      col: 9,
      row: 0,
      x: px(9),
      y: py(9, 0),
      type: 'machine',
      machineVariant: 'imperial',
      label: '终局机皇厅',
      nextIds: ['c10_0'],
      visited: false
    },
    {
      id: 'c9_1',
      act: 3,
      col: 9,
      row: 2,
      x: px(9),
      y: py(9, 2),
      type: 'shop',
      label: '决战补给',
      nextIds: ['c10_0'],
      visited: false
    },
    {
      id: 'c10_0',
      act: 3,
      col: 10,
      row: 1,
      x: px(10),
      y: py(10, 1),
      type: 'boss',
      label: '深渊熔炉王',
      enemyIdx: 4,
      nextIds: [],
      visited: false
    }
  ];

  return nodes;
}
