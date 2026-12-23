// 《枪阵防线》v2.0 完整图鉴与数值表
// 重大重构：
// - 角色分为三类：melee(近战/路径/阻挡)、ranged(远程/高台/配枪)、support(辅助指挥/高台/不可配枪)
// - 所有角色拥有 hp 与 armor
// - 敌人血量与 Boss 血量 ×3，并拥有攻击力与射程
// - 人口上限 20，经济获取减半

const COST_COLORS = {
  1: '#9aa5b4',
  2: '#3ddc84',
  3: '#38bdf8',
  4: '#c084fc',
  5: '#fbbf24',
};

const COST_NAMES = {
  1: '1费',
  2: '2费',
  3: '3费',
  4: '4费',
  5: '5费',
};

const ROLE_LABELS = {
  melee: '近战·路径',
  ranged: '远程·高台',
  support: '辅助·禁枪',
};

const MAX_POP_CAP = 20;

// 1~20 人口刷率 [1费, 2费, 3费, 4费, 5费]（高费卡概率下调至约原来 1/3）
const SHOP_ODDS_BY_LEVEL = {
  1: [100, 0, 0, 0, 0],
  2: [90, 10, 0, 0, 0],
  3: [78, 20, 2, 0, 0],
  4: [65, 29, 6, 0, 0],
  5: [54, 34, 11, 1, 0],
  6: [44, 34, 19, 3, 0],
  7: [36, 32, 26, 5, 1],
  8: [30, 29, 31, 8, 2],
  9: [26, 26, 34, 10, 4],
  10: [22, 24, 36, 12, 6],
};
function getShopOdds(level) {
  return SHOP_ODDS_BY_LEVEL[Math.min(10, Math.max(1, level))];
}

// 升人口费用（从 level 到 level+1，上限 20，经济减半后控制平滑曲线）
function getLevelUpCost(level) {
  if (level >= MAX_POP_CAP) return null;
  return Math.min(20, 2 + Math.floor(level * 0.9));
}

// 角色羁绊（同名不重复）
const UNIT_TRAITS = {
  '尖兵': {
    id: '尖兵', thresholds: [2, 4, 6],
    desc: '(2/4/6) 尖兵暴击率+15%/30%/50%，暴击伤害+25%/55%/100%',
    color: '#f97316',
  },
  '工兵': {
    id: '工兵', thresholds: [2, 4, 6],
    desc: '(2/4/6) 全队攻速+10%/20%/35%；(4)起每波铺设2/4颗高爆地雷',
    color: '#eab308',
  },
  '侦察': {
    id: '侦察', thresholds: [2, 4, 6],
    desc: '(2) 侦察反隐+射程15%；(4) 全队反隐+对隐身/高速伤+25%；(6) 全队射程+30%暴击+20%',
    color: '#22d3ee',
  },
  '重装': {
    id: '重装', thresholds: [2, 4],
    desc: '(2/4) 重装伤害+20%/45%，护甲+15%/25%，附带15%/30%减速',
    color: '#94a3b8',
  },
  '后勤': {
    id: '后勤', thresholds: [2, 4],
    desc: '(2/4) 每波+1/+3金币；(4) 每波1次免费刷新，出售返还100%',
    color: '#4ade80',
  },
  '指挥': {
    id: '指挥', thresholds: [2, 4, 6],
    desc: '(2/4/6) 指挥周围光环：攻速+12%/22%/35%，伤害+10%/18%/28%，持续微治疗',
    color: '#a78bfa',
  },
  '召唤': {
    id: '召唤', thresholds: [2, 4, 6],
    desc: '(2) 召唤小兵攻血+35%；(4) 小兵3合1进化为2★精英；(6) 2★小兵可再3合1为3★超级指挥兵！',
    color: '#4ade80',
  },
  '机甲': {
    id: '机甲', thresholds: [3, 6, 10],
    desc: '【全员机甲且≥3】开战融合！人口上限锁10。3~5小/6~9中/10终极巨神，继承全员武器特性，道路行走20阻挡！',
    color: '#f43f5e',
  },
};

// 武器羁绊（允许同名叠加）
const WEAPON_TRAITS = {
  '突击': {
    id: '突击', thresholds: [2, 4, 6],
    desc: '(2/4/6) 突击伤害+12%/25%/45%，连击叠加攻速最高+20%/30%/50%',
    color: '#fb923c',
  },
  '重炮': {
    id: '重炮', thresholds: [2, 3, 5],
    desc: '(2/3/5) 射程+15%/30%/50%，爆炸半径+15%/30%/55%；(5) 眩晕0.4s',
    color: '#ef4444',
  },
  '狙击': {
    id: '狙击', thresholds: [2, 4],
    desc: '(2/4) 射程+20%/40%，无视25%/55%护甲，优先锁定高血/精英/Boss',
    color: '#38bdf8',
  },
  '霰弹': {
    id: '霰弹', thresholds: [2, 3, 5],
    desc: '(2/3/5) 附带击退，贴脸最高+25%/50%/90%，施加破甲+15%/25%/40%易伤',
    color: '#f59e0b',
  },
  '机枪': {
    id: '机枪', thresholds: [2, 4, 6],
    desc: '(2/4/6) 攻速+15%/32%/55%；每8/6/4枪触发额外2发穿刺连射',
    color: '#c084fc',
  },
  '战术': {
    id: '战术', thresholds: [2, 4, 6],
    desc: '(2/4/6) 异常伤害/时间+25%/55%/100%；(4)起双异常触发元素共振爆破',
    color: '#2dd4bf',
  },
};

// 20 名角色（新增 role, hp, armor, block）
const UNITS = [
  // 1费 (5)
  { id: 'u_militia', name: '民兵', cost: 1, role: 'melee', hp: 520, armor: 0.28, block: 2, traits: ['尖兵'], icon: '🪖', asMult: 1.0, dmgMult: 1.0, rangeBonus: 0, skill: '稳步射击：路径阻挡2人，每第5次攻击必暴击' },
  { id: 'u_sentry', name: '哨兵', cost: 1, role: 'ranged', hp: 200, armor: 0.08, block: 0, traits: ['侦察'], icon: '👁', asMult: 1.02, dmgMult: 0.96, rangeBonus: 0.15, antiStealth: true, skill: '鹰眼：自带反隐，命中挂【集火印记】' },
  { id: 'u_mechanic', name: '修理工', cost: 1, role: 'melee', hp: 460, armor: 0.25, block: 2, traits: ['工兵', '机甲', '召唤'], icon: '🔧', asMult: 1.15, dmgMult: 0.95, rangeBonus: 0, skill: '快速上膛：阻挡2人，开战前10s攻速+25%' },
  { id: 'u_supplier', name: '补给员', cost: 1, role: 'support', hp: 180, armor: 0.06, block: 0, traits: ['后勤', '召唤'], icon: '📦', asMult: 0.9, dmgMult: 0.85, rangeBonus: 0, skill: '战地搜刮(禁枪)：每击杀16怪+1金(每波限2)，微疗友军' },
  { id: 'u_shield', name: '盾卫', cost: 1, role: 'melee', hp: 720, armor: 0.42, block: 3, traits: ['重装', '机甲'], icon: '🛡', asMult: 0.88, dmgMult: 1.05, rangeBonus: -0.05, skill: '镇压重盾：高甲阻挡3人，附带减速' },

  // 2费 (5)
  { id: 'u_assault', name: '突击手', cost: 2, role: 'ranged', hp: 250, armor: 0.12, block: 0, traits: ['尖兵', '侦察'], icon: '⚡', asMult: 1.18, dmgMult: 1.08, rangeBonus: 0.05, skill: '连击本能：每攻击4次射出1发副弹' },
  { id: 'u_demo', name: '爆破兵', cost: 2, role: 'melee', hp: 680, armor: 0.35, block: 2, traits: ['工兵', '重装', '机甲'], icon: '💣', asMult: 0.9, dmgMult: 1.28, rangeBonus: 0.05, aoeMult: 0.2, skill: '高爆改良：阻挡2人，每3枪变高爆溅射' },
  { id: 'u_quartermaster', name: '军需官', cost: 2, role: 'support', hp: 220, armor: 0.08, block: 0, traits: ['后勤', '指挥', '召唤'], icon: '🎖', asMult: 0.95, dmgMult: 0.9, rangeBonus: 0, skill: '补给线(禁枪)：相邻友军伤+12%并持续回血' },
  { id: 'u_sniper', name: '狙击手', cost: 2, role: 'ranged', hp: 210, armor: 0.08, block: 0, traits: ['侦察', '尖兵'], icon: '🎯', asMult: 0.82, dmgMult: 1.35, rangeBonus: 0.2, antiStealth: true, skill: '屏息：每第4枪伤害+60%并破甲' },
  { id: 'u_tech', name: '机修师', cost: 2, role: 'ranged', hp: 240, armor: 0.12, block: 0, traits: ['工兵', '后勤', '机甲', '召唤'], icon: '⚙', asMult: 1.05, dmgMult: 1.08, rangeBonus: 0, skill: '改装手：持2★/3★武器时攻速+18%/35%' },

  // 3费 (4)
  { id: 'u_specops', name: '特种兵', cost: 3, role: 'melee', hp: 820, armor: 0.36, block: 3, traits: ['尖兵', '工兵', '机甲'], icon: '🥷', asMult: 1.22, dmgMult: 1.25, rangeBonus: 0.1, skill: '超频：阻挡3人，每10s触发5s攻速+45%且穿透+1' },
  { id: 'u_radar', name: '雷达官', cost: 3, role: 'support', hp: 240, armor: 0.1, block: 0, traits: ['侦察', '指挥', '机甲'], icon: '📡', asMult: 1.0, dmgMult: 0.95, rangeBonus: 0.15, antiStealth: true, skill: '战术中继(禁枪)：周围友军无视掩体，每8s反隐易伤' },
  { id: 'u_armorer', name: '军械士', cost: 3, role: 'melee', hp: 980, armor: 0.45, block: 3, traits: ['重装', '后勤', '机甲'], icon: '🔨', asMult: 0.92, dmgMult: 1.3, rangeBonus: 0, skill: '重弹装填：重甲阻挡3人，每4枪击退重弹' },
  { id: 'u_instructor', name: '教官', cost: 3, role: 'support', hp: 260, armor: 0.12, block: 0, traits: ['指挥', '尖兵'], icon: '📣', asMult: 1.0, dmgMult: 1.0, rangeBonus: 0.1, skill: '火力倾泻(禁枪)：每10s鼓舞周围2格攻速+35%暴击+20%' },

  // 4费 (3)
  { id: 'u_hunter', name: '猎杀者', cost: 4, role: 'ranged', hp: 310, armor: 0.14, block: 0, traits: ['尖兵', '侦察'], icon: '🐺', asMult: 1.26, dmgMult: 1.52, rangeBonus: 0.15, antiStealth: true, skill: '处决标记：对35%血以下敌人伤害+60%' },
  { id: 'u_captain', name: '重装队长', cost: 4, role: 'melee', hp: 1450, armor: 0.5, block: 4, traits: ['重装', '指挥', '机甲'], icon: '🦁', asMult: 0.95, dmgMult: 1.4, rangeBonus: 0.05, skill: '火力封锁：重甲阻挡4人，周围友军附带减速' },
  { id: 'u_combating', name: '战斗工程师', cost: 4, role: 'support', hp: 290, armor: 0.15, block: 0, traits: ['工兵', '指挥', '机甲', '召唤'], icon: '🤖', asMult: 1.0, dmgMult: 1.1, rangeBonus: 0.1, skill: '自动炮塔(禁枪)：开战部署哨戒炮并持续修复友军' },

  // 5费 (3)
  { id: 'u_commander', name: '传奇指挥官', cost: 5, role: 'support', hp: 380, armor: 0.2, block: 0, traits: ['指挥', '后勤', '召唤'], icon: '👑', asMult: 1.1, dmgMult: 1.2, rangeBonus: 0.2, skill: '全局动员(禁枪)：全图光环+回血+波末送刷新与金币' },
  { id: 'u_mech', name: '终结机甲', cost: 5, role: 'melee', hp: 2200, armor: 0.58, block: 4, traits: ['重装', '工兵', '机甲'], icon: '🦾', asMult: 1.0, dmgMult: 1.68, rangeBonus: 0.15, doubleShot: true, skill: '双联超载：超重甲阻挡4人，每次射出2份独立武器弹道' },
  { id: 'u_ghost', name: '幽灵狙神', cost: 5, role: 'ranged', hp: 340, armor: 0.16, block: 0, traits: ['侦察', '尖兵'], icon: '👻', asMult: 0.96, dmgMult: 1.8, rangeBonus: 0.4, antiStealth: true, skill: '致命穿透：全图反隐，持元素武器变全图射程' },
];

// 空手默认武器（近战为战术匕首，远程为小手枪）
const DEFAULT_WEAPON = {
  id: 'w_pistol_default', name: '民用小手枪', cost: 0, traits: [], icon: '·',
  type: 'bullet', dmg: 12, rate: 1.15, range: 2.3, pellets: 1, pierce: 0, splash: 0, speed: 460, color: '#cbd5e1',
  mods: null, star3Desc: '',
};
const DEFAULT_MELEE_WEAPON = {
  id: 'w_knife_default', name: '战术格斗刃', cost: 0, traits: [], icon: '🗡',
  type: 'bullet', dmg: 22, rate: 1.25, range: 1.4, pellets: 1, pierce: 0, splash: 0, speed: 520, color: '#e2e8f0',
  mods: null, star3Desc: '',
};

// 20 把武器（含 tags 攻击特性标签）
const WEAPONS = [
  { id: 'w_rifle', name: '制式步枪', cost: 1, traits: ['突击'], tags: ['单体', '连发'], icon: '🔫', type: 'bullet', dmg: 22, rate: 1.55, range: 3.4, pierce: 0, splash: 0, speed: 580, color: '#fbbf24', mods: { A: { name: '穿甲弹', desc: '穿透 +1' }, B: { name: '扩容弹匣', desc: '攻速 +30%' } }, star3Desc: '改为3连发点射，命中叠易伤' },
  { id: 'w_shotgun_old', name: '土制霰弹', cost: 1, traits: ['霰弹'], tags: ['扇形', '击退'], icon: '💥', type: 'bullet', dmg: 14, rate: 0.9, range: 2.4, pellets: 4, spread: 0.36, knockback: 18, speed: 480, color: '#f97316', mods: { A: { name: '鹿弹', desc: '弹丸 +3' }, B: { name: '冲击弹', desc: '击退距离翻倍' } }, star3Desc: '贴脸双倍伤害并短暂眩晕' },
  { id: 'w_mortar_old', name: '简易迫击炮', cost: 1, traits: ['重炮'], tags: ['范围', '抛物线'], icon: '💣', type: 'mortar', dmg: 42, rate: 0.58, range: 4.6, splash: 1.1, speed: 240, color: '#ef4444', mods: { A: { name: '集束弹', desc: '落地分裂3颗小弹' }, B: { name: '燃烧弹', desc: '留下3s燃烧地带' } }, star3Desc: '爆炸半径+50%，分裂小弹也带燃烧' },
  { id: 'w_bolt_sniper', name: '老式栓动狙', cost: 1, traits: ['狙击'], tags: ['单体', '高伤'], icon: '🎯', type: 'bullet', dmg: 65, rate: 0.62, range: 5.8, pierce: 0, speed: 840, color: '#38bdf8', mods: { A: { name: '穿心弹', desc: '穿透2个目标' }, B: { name: '处决弹', desc: '半血以下增伤45%' } }, star3Desc: '击杀时立刻触发无冷却补枪' },
  { id: 'w_smg', name: '微型冲锋枪', cost: 1, traits: ['机枪'], tags: ['单体', '速射'], icon: '💨', type: 'bullet', dmg: 12, rate: 3.1, range: 2.8, pierce: 0, speed: 560, color: '#a855f7', mods: { A: { name: '曳光弹', desc: '命中易伤 +12%' }, B: { name: '双管改造', desc: '射速 +45%' } }, star3Desc: '每10发触发一次扇形弹幕扫射' },
  { id: 'w_tac_rifle', name: '战术突击枪', cost: 2, traits: ['突击', '战术'], tags: ['连发', '破甲'], icon: '🔫', type: 'bullet', dmg: 26, rate: 1.5, range: 3.6, burst: 3, speed: 600, color: '#2dd4bf', mods: { A: { name: '腐蚀弹', desc: '降护甲25%' }, B: { name: '震撼弹', desc: '每4轮击晕0.5s' } }, star3Desc: '弹跳微电弧至周围2名敌人' },
  { id: 'w_flame', name: '火焰喷射器', cost: 2, traits: ['战术'], tags: ['范围', '燃烧'], icon: '🔥', type: 'flame', dmg: 20, rate: 4.0, range: 2.5, speed: 260, color: '#fb7185', mods: { A: { name: '凝固汽油', desc: '燃烧翻倍并减速' }, B: { name: '高压喷口', desc: '射程+40%且破甲' } }, star3Desc: '死亡引爆火焰点燃周围敌人' },
  { id: 'w_pump', name: '泵动霰弹枪', cost: 2, traits: ['霰弹', '重炮'], tags: ['扇形', '溅射', '击退'], icon: '💥', type: 'bullet', dmg: 22, rate: 0.92, range: 2.6, pellets: 5, spread: 0.4, splash: 0.6, knockback: 22, speed: 480, color: '#fb923c', mods: { A: { name: '爆裂弹', desc: '弹丸溅射范围扩大' }, B: { name: '重击枪托', desc: '极强击退+眩晕' } }, star3Desc: '180°冲击波清空近身怪潮' },
  { id: 'w_lmg', name: '轻机枪', cost: 2, traits: ['机枪', '突击'], tags: ['单体', '压制'], icon: '⛓', type: 'bullet', dmg: 24, rate: 2.75, range: 3.8, speed: 620, color: '#c084fc', mods: { A: { name: '火力升温', desc: '连射加速最高+60%' }, B: { name: '稳态支架', desc: '射程+25%伤害+20%' } }, star3Desc: '满层升温时子弹变为穿甲穿透弹' },
  { id: 'w_dmr', name: '半自动狙击', cost: 2, traits: ['狙击', '突击'], tags: ['单体', '暴击'], icon: '🎯', type: 'bullet', dmg: 55, rate: 1.08, range: 5.5, speed: 820, color: '#60a5fa', mods: { A: { name: '弱点锁定', desc: '暴击率 +25%' }, B: { name: '连狙模式', desc: '射速 +40%' } }, star3Desc: '暴击时给全队提供短暂10%攻速' },
  { id: 'w_he_mortar', name: '高爆迫击炮', cost: 3, traits: ['重炮'], tags: ['大范围', '抛物线'], icon: '🌋', type: 'mortar', dmg: 110, rate: 0.54, range: 6.5, splash: 1.65, speed: 250, color: '#dc2626', mods: { A: { name: '震荡波', desc: '伤害+35%并眩晕' }, B: { name: '烟幕破片', desc: '大范围减速+破甲' } }, star3Desc: '每3炮升级为巨型钻地弹' },
  { id: 'w_frost', name: '冰冻射线枪', cost: 3, traits: ['战术'], tags: ['单体', '减速'], icon: '❄', type: 'beam', dmg: 34, rate: 3.2, range: 3.8, color: '#67e8f9', mods: { A: { name: '深度冻结', desc: '周期冰封敌人0.8s' }, B: { name: '寒霜扩散', desc: '额外折射2名目标' } }, star3Desc: '冰冻碎裂引发范围冰爆' },
  { id: 'w_ap_shotgun', name: '破甲霰弹炮', cost: 3, traits: ['霰弹', '机枪'], tags: ['扇形', '破甲', '连射'], icon: '🧨', type: 'bullet', dmg: 32, rate: 1.6, range: 3.0, pellets: 6, spread: 0.42, knockback: 18, speed: 540, color: '#f59e0b', mods: { A: { name: '碎甲钢珠', desc: '无视40%护甲' }, B: { name: '自动连喷', desc: '攻速 +45%' } }, star3Desc: '击杀爆发一圈360°弹片' },
  { id: 'w_em_sniper', name: '电磁狙击枪', cost: 3, traits: ['狙击', '战术'], tags: ['穿透', '感电'], icon: '⚡', type: 'bullet', dmg: 120, rate: 0.75, range: 7.2, pierce: 99, speed: 1020, color: '#38bdf8', mods: { A: { name: '感电穿透', desc: '全穿并挂感电' }, B: { name: '过载核心', desc: '对精英/Boss伤+50%' } }, star3Desc: '命中末尾引发电磁爆裂链击5人' },
  { id: 'w_gatling', name: '加特林机炮', cost: 4, traits: ['机枪', '重炮'], tags: ['弹幕', '速射'], icon: '🔥', type: 'bullet', dmg: 38, rate: 4.8, range: 4.4, speed: 700, color: '#e879f9', mods: { A: { name: '爆破弹头', desc: '每3发小范围爆炸' }, B: { name: '狂暴预热', desc: '射速加速上限+120%' } }, star3Desc: '过热风暴持续倾泻穿透火链' },
  { id: 'w_rocket', name: '追踪火箭巢', cost: 4, traits: ['重炮', '突击'], tags: ['追踪', '范围'], icon: '🚀', type: 'rocket', dmg: 85, rate: 0.78, range: 7.0, rockets: 3, splash: 1.1, speed: 360, color: '#f43f5e', mods: { A: { name: '齐射扩容', desc: '每次发射5枚' }, B: { name: '破甲弹头', desc: '重甲/Boss伤+45%' } }, star3Desc: '击杀分裂出2枚微型追踪弹' },
  { id: 'w_tesla', name: '特斯拉电弧枪', cost: 4, traits: ['战术', '机枪'], tags: ['连锁', '范围'], icon: '🌩', type: 'chain', dmg: 76, rate: 1.8, range: 4.2, chains: 4, color: '#22d3ee', mods: { A: { name: '高压连锁', desc: '跳跃次数+4' }, B: { name: '麻痹电弧', desc: '25%几率定身0.4s' } }, star3Desc: '常驻电网持续灼烧并减速' },
  { id: 'w_railgun', name: '轨道电磁炮', cost: 5, traits: ['狙击', '重炮'], tags: ['全图', '穿透', '真伤'], icon: '☄', type: 'bullet', dmg: 380, rate: 0.58, range: 18.0, pierce: 99, splash: 1.0, speed: 1260, color: '#fbbf24', mods: { A: { name: '坍缩炮口', desc: '爆炸强力聚怪' }, B: { name: '毁灭过载', desc: '伤害+55%' } }, star3Desc: '沿线留下等离子裂隙持续真实伤害' },
  { id: 'w_plasma', name: '等离子风暴', cost: 5, traits: ['机枪', '突击'], tags: ['持续', '范围', '聚怪'], icon: '🌀', type: 'orb', dmg: 100, rate: 1.25, range: 5.5, splash: 1.3, speed: 190, color: '#c084fc', mods: { A: { name: '双生风暴', desc: '每次发射2颗能量球' }, B: { name: '引力核心', desc: '能量球持续吸怪' } }, star3Desc: '周期释放全屏高能脉冲' },
  { id: 'w_satellite', name: '卫星激光器', cost: 5, traits: ['战术', '狙击'], tags: ['全图', '真伤', '持续'], icon: '🛰', type: 'laser', dmg: 150, rate: 1.8, range: 18.0, splash: 0.9, color: '#fde047', mods: { A: { name: '聚焦灼烧', desc: '持续照同目标伤暴涨' }, B: { name: '裂变光束', desc: '分出2道副光束' } }, star3Desc: '每6s召唤天基核爆打击' },
  { id: 'w_necro', name: '招魂步枪', cost: 2, traits: ['突击', '战术'], tags: ['召唤', '连发'], icon: '🧬', type: 'bullet', dmg: 20, rate: 1.5, range: 4.0, speed: 600, color: '#4ade80', summonOnKill: true, mods: { A: { name: '双生兵源', desc: '击杀概率双倍召唤' }, B: { name: '强化基因', desc: '小兵攻血+40%' } }, star3Desc: '每击杀必召唤精英2★小兵' },
  { id: 'w_barracks', name: '兵营信标', cost: 3, traits: ['战术'], tags: ['召唤', '无攻击'], icon: '🏴', type: 'summoner', dmg: 0, rate: 0.35, range: 12.0, color: '#4ade80', mods: { A: { name: '急速动员', desc: '召唤频率+50%' }, B: { name: '重装编制', desc: '小兵护甲与血量大幅提升' } }, star3Desc: '每次直接空投2名精英小兵' },
];

// 武器基础伤害整体下调 18%（让联动与流派成为主角）
for (const w of WEAPONS) {
  if (w.id !== 'w_satellite' && w.dmg > 0) w.dmg = Math.max(8, Math.round(w.dmg * 0.82));
}

// 8 套预制队伍指南
const TEAMS = [
  { id: 't_sniper', name: '弹射穿心狙', color: '#38bdf8', core: '哨兵 / 狙击手 / 猎杀者 / 幽灵狙神 + 栓动狙 / 电磁狙', tiles: '弹射 / 全图', desc: '哨兵挂集火印记→狙击弱点处决必暴→触发【连锁处决】重置冷却连续点杀精英。' },
  { id: 't_mortar', name: '铁壁迫击洗地', color: '#ef4444', core: '盾卫 / 爆破兵 / 重装队长 + 高爆迫击炮 / 追踪火箭', tiles: '铁壁 / 分裂', desc: '近战站铁壁格拦住10+怪→迫击炮【震荡聚拢】+【聚怪洗地+50%】→分裂台炸出4小弹片。' },
  { id: 't_bullet', name: '火海弹幕风暴', color: '#fb923c', core: '突击手 / 特种兵 / 机修师 + 冲锋枪 / 轻机枪 / 加特林', tiles: '超频供电格', desc: '高射速穿过燃烧地带【穿火附魔】变火弹，每30发触发【过热齐射】扇形火浪！' },
  { id: 't_element', name: '三重元素反应', color: '#2dd4bf', core: '雷达官 / 战斗工程师 + 火焰喷射 / 冰冻射线 / 特斯拉电弧', tiles: '弹射 / 超频', desc: '火+冰【热震】、冰+电【超导】、火+电【过载】打断精英，【元素余烬】死亡传染！' },
  { id: 't_shield', name: '钢铁重盾反击', color: '#cd7f32', core: '盾卫 / 军械士 / 终结机甲 + 霰弹系 + 补给员 / 军需官', tiles: '铁壁 / 无敌', desc: '前排抗线触发【棘甲反震】击退破甲，后勤滚雪球养3★终结机甲双联开轰。' },
  { id: 't_orbital', name: '雷达天基轨道', color: '#fde047', core: '雷达官 / 哨兵 / 传奇指挥官 + 卫星激光 / 轨道电磁炮', tiles: '全图雷达台', desc: '无视掩体全图点名，连续照射触发【轨道锁定】百分比真伤，联机救场神阵。' },
  { id: 't_summon', name: '召唤小兵流', color: '#4ade80', core: '召唤羁绊(2/4/6) + 招魂步枪(杀敌招兵) + 兵营信标(主动造兵)', tiles: '超频 / 全图', desc: '4召唤小兵3合1进化2★精英；6召唤可再3合1合成3★超级指挥兵横扫全图！' },
  { id: 't_mech', name: '机甲融合流', color: '#f43f5e', core: '全员机甲(3~10人口，上限锁10)', tiles: '铁壁路径', desc: '全队均为机甲时开战合体！3~5小 / 6~9中 / 10终极巨神，继承全部武器能力，路径行走20阻挡！' },
];

// 18 个海克斯（经济项也按减半原则调整）
const HEXES = [
  { id: 'h_subsidy', name: '军火补贴', tier: 'silver', desc: '立刻获得5金币，并获得3次免费刷新' },
  { id: 'h_expand', name: '全员扩编', tier: 'silver', desc: '最大人口 +2' },
  { id: 'h_barrel', name: '长管改造', tier: 'silver', desc: '全队射程 +18%' },
  { id: 'h_recycle', name: '废品回收', tier: 'silver', desc: '出售角色/武器返还100%价值' },
  { id: 'h_ammo', name: '应急弹药', tier: 'silver', desc: '所有1★武器攻速 +25%' },
  { id: 'h_radar', name: '战术雷达', tier: 'silver', desc: '全队获得反隐能力，对隐身怪伤+15%' },
  { id: 'h_artillery', name: '重炮美学', tier: 'gold', desc: '重炮武器爆炸有35%概率再炸一次(50%伤)' },
  { id: 'h_barrage', name: '弹幕倾泻', tier: 'gold', desc: '机枪与突击武器25%概率发射双倍弹道' },
  { id: 'h_dualmod', name: '双倍改装', tier: 'gold', desc: '2★武器自动同时获得 A 和 B 两个改装' },
  { id: 'h_compound', name: '利滚利', tier: 'gold', desc: '利息上限提高至10（存100金每波+10）' },
  { id: 'h_sniper_bible', name: '狙击圣经', tier: 'gold', desc: '狙击武器暴击率+25%，且无视100%护甲' },
  { id: 'h_element', name: '元素大师', tier: 'gold', desc: '异常叠加共振时额外产生范围爆炸' },
  { id: 'h_arsenal', name: '军械库狂潮', tier: 'prism', desc: '立刻获得1把随机5费武器和1名随机4费角色' },
  { id: 'h_urf', name: '无限火力', tier: 'prism', desc: '全队攻速+45%，射程+20%，但不再获得利息' },
  { id: 'h_leap', name: '星级飞跃', tier: 'prism', desc: '立刻将场上随机1把2★武器升至3★' },
  { id: 'h_goldturret', name: '黄金炮台', tier: 'prism', desc: '每存10金币，全队伤害+10%（最高+60%）' },
  { id: 'h_auto', name: '全自动阵线', tier: 'prism', desc: '全队武器射程×1.5，工兵地雷数量翻倍' },
  { id: 'h_double', name: '王牌双星', tier: 'prism', desc: '所有4~5费可配枪角色额外多射出1份60%伤害弹道' },
];

// Boss 数值 ×3，并附带攻击力
const BOSSES = {
  5:  { name: '铁皮重坦',     hp: 5400,   atk: 55,  armor: 0.35, speed: 0.58, radius: 22, color: '#ef4444', reward: 5,  traits: ['heavy'] },
  10: { name: '盾甲运输车',   hp: 15600,  atk: 95,  armor: 0.42, speed: 0.52, radius: 24, color: '#f59e0b', reward: 7,  traits: ['heavy', 'shield', 'summon'] },
  15: { name: '母舰蜂巢',     hp: 36000,  atk: 140, armor: 0.28, speed: 0.50, radius: 25, color: '#ec4899', reward: 9,  traits: ['split_boss'] },
  20: { name: '幽影突袭者',   hp: 66000,  atk: 190, armor: 0.24, speed: 0.85, radius: 24, color: '#22d3ee', reward: 11, traits: ['stealth_boss'] },
  25: { name: '终局·钢铁巨像', hp: 165000, atk: 280, armor: 0.48, speed: 0.46, radius: 29, color: '#fbbf24', reward: 25, traits: ['heavy', 'shield', 'summon', 'final'] },
};

// 机制联动图鉴
const MECHANICS = [
  { id: 'm_melt', cat: '元素反应', color: '#fb923c', name: '热震碎裂（燃烧 + 冰冻）', desc: '燃烧与冰冻叠加时立刻引爆范围真实伤害爆破（基础+8%最大生命），并施加破甲；计入战报【联动】。' },
  { id: 'm_super', cat: '元素反应', color: '#67e8f9', name: '超导传导（冰冻 + 感电）', desc: '冰冻与感电叠加时向周围最多 3 名敌人传导冻结（1.2s）并释放青色电弧伤害。' },
  { id: 'm_overload', cat: '元素反应', color: '#e879f9', name: '过载爆裂（燃烧 + 感电）', desc: '燃烧与感电叠加时原地炸出击退 + 0.9s 范围眩晕波，可打断精英怪施法！' },
  { id: 'm_exec', cat: '元素反应', color: '#fbbf24', name: '弱点处决（破甲 + 狙击/重炮）', desc: '狙击或重炮命中带破甲/易伤的敌人时触发必暴击与金色处决爆星，放大联动伤害。' },
  { id: 'm_flame_infuse', cat: '空间阵地', color: '#f97316', name: '穿火附魔（弹道 × 燃烧地带）', desc: '子弹穿过迫击炮燃烧地带时自动点燃为【火焰弹】，拖尾变红橙并在命中时挂上燃烧。' },
  { id: 'm_block_aoe', cat: '空间阵地', color: '#ef4444', name: '聚怪洗地（阻挡 × 范围武器）', desc: '迫击炮、追踪火箭、等离子球命中【被近战阻挡】的敌人时伤害 +50%，并计入【联动】。' },
  { id: 'm_relay', cat: '空间阵地', color: '#22d3ee', name: '战术中继（雷达官 × 掩体）', desc: '雷达官周围 2.5 格内的友军直线攻击无视障碍物掩体，可直接穿透火线支援。' },
  { id: 'm_focus_mark', cat: '角色改写', color: '#38bdf8', name: '集火印记（哨兵/雷达官 × 全队）', desc: '哨兵与雷达官命中的目标会挂上【集火印记】，队友攻击该目标伤害 +18% 并计入联动。' },
  { id: 'm_demo_splash', cat: '角色改写', color: '#eab308', name: '爆破改写（爆破兵 × 任意枪械）', desc: '爆破兵手持非迫击炮枪械时，每第 3 枪自动附加小型高爆溅射冲击波！' },
  { id: 'm_crossfire', cat: '联机协防', color: '#f472b6', name: '交叉火力（P1 × P2 协防印记）', desc: '联机模式下同一敌人同时被 P1 与 P2 命中时触发【协防!】：叠加 25% 易伤并引爆双人脉冲。' },
  { id: 'm_chain_exec', cat: '流派机制', color: '#38bdf8', name: '连锁处决（弹射狙）', desc: '弱点处决击杀敌人后，立刻重置下次射击冷却并小幅增加射程。' },
  { id: 'm_pull_blast', cat: '流派机制', color: '#ef4444', name: '震荡聚拢（迫击洗地）', desc: '迫击炮爆炸会把周围未被阻挡的小怪向弹着点中心吸附。' },
  { id: 'm_overheat', cat: '流派机制', color: '#fb923c', name: '过热齐射（弹幕风暴）', desc: '机枪/冲锋枪每射满 30 发，向前方喷出一道扇形火弹波。' },
  { id: 'm_ember', cat: '流派机制', color: '#2dd4bf', name: '元素余烬（元素反应）', desc: '触发过反应的敌人死亡时，将燃烧/冰冻传染给周围 2 名敌人。' },
  { id: 'm_thorns', cat: '流派机制', color: '#cd7f32', name: '棘甲反震（重盾反击）', desc: '重装近战每受击 5 次释放一圈震荡波击退并破甲周围敌人。' },
  { id: 'm_orbit_lock', cat: '流派机制', color: '#fde047', name: '轨道锁定（天基轨道）', desc: '连续照射/炮击同一目标超过 3 次后，附带 5% 当前生命真实伤害。' },
  { id: 'm_summon_evo', cat: '召唤流', color: '#4ade80', name: '小兵进化（召唤 4/6）', desc: '招魂步枪/兵营信标召唤的小兵在 4 召唤时 3合1 为 2★精英，6 召唤可再 3合1 为 3★超级兵！' },
  { id: 'm_mech_fuse', cat: '机甲流', color: '#f43f5e', name: '机甲融合（全员机甲≥3）', desc: '人口上限锁 10。开战融合为行走机甲（20阻挡），继承所有子单位武器特性，含【无限弹射+每秒增伤1%】！' },
];

const UNIT_MAP = Object.fromEntries(UNITS.map(u => [u.id, u]));
const WEAPON_MAP = Object.fromEntries(WEAPONS.map(w => [w.id, w]));
const HEX_MAP = Object.fromEntries(HEXES.map(h => [h.id, h]));
