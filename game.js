// 《枪阵防线》v2.0 像素战术核心引擎
// - 20×7 超宽横向双S战场 (1280×448, TILE=64)
// - 三职业部署规则：近战(路径+阻挡) / 远程(高台+配枪) / 辅助指挥(高台+禁枪)
// - 全角色血量+护甲，敌人攻击优先打近战
// - 全拖拽 + 悬停预览 + 点击波纹 + 禁用浏览器快捷键/手势
// - 敌人数值 ×3，经济减半，人口上限 20

const COLS = 20;
let ROWS = 7;
const TILE = 64; // 单人 1280x448, 联机 1280x896

// 单人：20×7 双 S 路径
const SOLO_PATH = [
  [0,1],[1,1],[2,1],[3,1],[4,1],[5,1],[6,1],
  [6,2],[6,3],[6,4],[6,5],
  [7,5],[8,5],[9,5],[10,5],
  [10,4],[10,3],[10,2],[10,1],
  [11,1],[12,1],[13,1],[14,1],
  [14,2],[14,3],[14,4],[14,5],
  [15,5],[16,5],[17,5],[18,5],[19,5],
];
// 联机：20×14 高曲折双路出兵口，汇合到唯一终点 BASE (19,6)
const COOP_PATHS = [
  // 上路 IN-1 (0,1) 多重折返 -> BASE (19,6)
  [
    [0,1],[1,1],[2,1],[3,1],
    [3,2],[3,3],[3,4],[3,5],
    [4,5],[5,5],[6,5],
    [6,4],[6,3],[6,2],[6,1],
    [7,1],[8,1],[9,1],
    [9,2],[9,3],[9,4],[9,5],
    [10,5],[11,5],[12,5],
    [12,4],[12,3],[12,2],[12,1],
    [13,1],[14,1],[15,1],[16,1],
    [16,2],[16,3],[16,4],[16,5],[16,6],
    [17,6],[18,6],[19,6],
  ],
  // 下路 IN-2 (0,12) 对称多重折返 -> BASE (19,6)
  [
    [0,12],[1,12],[2,12],[3,12],
    [3,11],[3,10],[3,9],[3,8],
    [4,8],[5,8],[6,8],
    [6,9],[6,10],[6,11],[6,12],
    [7,12],[8,12],[9,12],
    [9,11],[9,10],[9,9],[9,8],
    [10,8],[11,8],[12,8],
    [12,9],[12,10],[12,11],[12,12],
    [13,12],[14,12],[15,12],[16,12],
    [16,11],[16,10],[16,9],[16,8],[16,7],[16,6],
    [17,6],[18,6],[19,6],
  ],
];

let ACTIVE_PATHS = [SOLO_PATH];
let PATH_CELLS = SOLO_PATH;
let PATH_SET = new Set(PATH_CELLS.map(([c, r]) => `${c},${r}`));
let WAYPOINTS_LIST = [SOLO_PATH.map(([c, r]) => ({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 }))];
let WAYPOINTS = WAYPOINTS_LIST[0];

// 特殊战术地块定义
const TILE_TYPES = {
  range:  { name: '全图雷达台', short: '全图', color: '#38bdf8', desc: '站立角色获得全图射程' },
  bounce: { name: '弹射棱镜台', short: '弹射', color: '#c084fc', desc: '平A在敌人之间额外弹射2次' },
  split:  { name: '分裂增幅台', short: '分裂', color: '#fb923c', desc: '弹药命中后分裂为4个小弹药' },
  block:  { name: '重装铁壁格', short: '铁壁', color: '#cd7f32', desc: '近战站立阻挡数 +10（路径格）' },
  invuln: { name: '能量护盾台', short: '无敌', color: '#fbbf24', desc: '站立角色免疫所有伤害' },
  haste:  { name: '超频供电格', short: '超频', color: '#4ade80', desc: '站立角色攻速+35%' },
};
const SOLO_SPECIALS = {
  '3,2': 'range',
  '6,3': 'block',
  '8,3': 'bounce',
  '11,2': 'split',
  '12,3': 'haste',
  '16,3': 'invuln',
};
const COOP_SPECIALS = {
  '3,3': 'block',
  '3,10': 'block',
  '4,3': 'bounce',
  '7,3': 'range',
  '8,4': 'split',
  '13,3': 'haste',
  '4,10': 'bounce',
  '7,10': 'range',
  '8,9': 'split',
  '13,10': 'haste',
  '15,6': 'invuln',
  '18,4': 'range',
};
// 地图障碍物（禁止放置、阻挡直线视野；迫击炮/卫星激光可越过）
const SOLO_OBSTACLES = new Set(['5,4', '9,2', '13,4', '17,2']);
const COOP_OBSTACLES = new Set(['2,3', '5,3', '11,3', '14,3', '2,10', '5,10', '11,10', '14,10', '17,3', '17,10']);

let SPECIAL_TILES = SOLO_SPECIALS;
let OBSTACLES = SOLO_OBSTACLES;

function setMapMode(isDual) {
  ROWS = isDual ? 14 : 7;
  ACTIVE_PATHS = isDual ? COOP_PATHS : [SOLO_PATH];
  SPECIAL_TILES = isDual ? COOP_SPECIALS : SOLO_SPECIALS;
  OBSTACLES = isDual ? COOP_OBSTACLES : SOLO_OBSTACLES;
  const merged = [];
  const seen = new Set();
  for (const p of ACTIVE_PATHS) {
    for (const [c, r] of p) {
      const k = `${c},${r}`;
      if (!seen.has(k)) { seen.add(k); merged.push([c, r]); }
    }
  }
  PATH_CELLS = merged;
  PATH_SET = seen;
  WAYPOINTS_LIST = ACTIVE_PATHS.map(p => p.map(([c, r]) => ({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 })));
  WAYPOINTS = WAYPOINTS_LIST[0];
  canvas.width = COLS * TILE;
  canvas.height = ROWS * TILE;
}

// 直线视野检测（障碍物阻挡直线射击，抛物线迫击炮/天基激光无视障碍）
function hasLineOfSight(x1, y1, x2, y2) {
  const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 14);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const c = Math.floor((x1 + (x2 - x1) * t) / TILE);
    const r = Math.floor((y1 + (y2 - y1) * t) / TILE);
    if (OBSTACLES.has(`${c},${r}`)) return false;
  }
  return true;
}

// 图片资源缓存
const IMG_CACHE = {};
function loadSprite(src) {
  if (IMG_CACHE[src]) return IMG_CACHE[src];
  const img = new Image();
  img._ok = false;
  img.onload = () => { img._ok = true; };
  img.src = src;
  IMG_CACHE[src] = img;
  return img;
}
function unitImgSrc(id) { return `assets/units/${id}.png`; }
function weaponImgSrc(id) { return `assets/weapons/${id}.png`; }
function enemyImgSrc(e) {
  if (e.boss && e.bossWave) return `assets/enemies/boss_${e.bossWave}.png`;
  return `assets/enemies/enemy_${e.kind}.png`;
}
function preloadAllSprites() {
  for (const u of UNITS) loadSprite(unitImgSrc(u.id));
  for (const w of WEAPONS) loadSprite(weaponImgSrc(w.id));
  for (const k of ['swarm', 'heavy', 'stealth', 'fast', 'split', 'healer']) loadSprite(`assets/enemies/enemy_${k}.png`);
  for (const w of [5, 10, 15, 20, 25]) loadSprite(`assets/enemies/boss_${w}.png`);
  for (const s of [1, 2, 3]) loadSprite(`assets/summons/s_${s}.png`);
  for (const t of [1, 2, 3]) for (const f of [0, 1]) loadSprite(`assets/mechs/mk${t}_f${f}.png`);
}
function drawSharpImg(img, x, y, size) {
  if (!img || !img._ok) return false;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, Math.round(x), Math.round(y), Math.round(size), Math.round(size));
  ctx.restore();
  return true;
}

// ===============================
// 禁用浏览器快捷键与手势
// ===============================
function installInputGuards() {
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('dragstart', e => e.preventDefault());
  document.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) e.preventDefault(); }, { passive: false });
  document.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey) {
      if (['s','f','r','p','g','a','d','e','u','o','+','-','=','0'].includes(k)) e.preventDefault();
    }
    if (['f1','f2','f3','f4','f5','f6','f7','f11'].includes(k)) e.preventDefault();
  }, { passive: false });
}

// 全局状态
let state = null;
let uidCounter = 1;
const nextUid = () => uidCounter++;

// 模式B 双人合作联机状态
const coop = {
  ws: null,
  code: null,
  playerId: null,   // 1(房主) | 2(协防)
  players: [],
  roomsList: [],
  ready: { 1: false, 2: false },
  remoteBoard: {},  // 对方棋盘单位 { "c,r": unitInst }
  snapTimer: 0,
};
function isCoop() { return !!(coop.ws && coop.ws.readyState === 1 && coop.code && coop.playerId); }
function isCoopClient() { return isCoop() && coop.playerId === 2; }
function getAllRenderUnits() {
  const arr = getBoardUnits().map(e => ({ ...e, owner: isCoop() ? coop.playerId : 1, isMine: true }));
  if (isCoop()) {
    for (const [key, unit] of Object.entries(coop.remoteBoard || {})) {
      const [c, r] = key.split(',').map(Number);
      arr.push({ key, c, r, x: c * TILE + TILE / 2, y: r * TILE + TILE / 2, unit, owner: coop.playerId === 1 ? 2 : 1, isMine: false });
    }
  }
  return arr;
}
function getBattleUnits() {
  return getAllRenderUnits().filter(b => !b.unit.dead);
}
function syncMyBoard() {
  if (!isCoop()) return;
  coop.ws.send(JSON.stringify({ type: 'board_sync', board: state.board }));
}
function updateCoopUI() {
  const btn = document.getElementById('btn-coop');
  const st = document.getElementById('coop-status');
  const leaveBtn = document.getElementById('btn-coop-leave');
  if (!btn || !st) return;
  if (isCoop()) {
    btn.textContent = `${coop.code}·P${coop.playerId}`;
    btn.classList.add('btn-active');
    st.textContent = `房间码：${coop.code} | 我方：P${coop.playerId}${coop.playerId === 1 ? '(房主)' : '(协防)'} | 在线：${coop.players.length}/2`;
    leaveBtn.classList.remove('hidden');
  } else {
    btn.textContent = '联机';
    btn.classList.remove('btn-active');
    st.textContent = '当前：单人模式';
    leaveBtn.classList.add('hidden');
  }
}
function renderRoomsList() {
  const el = document.getElementById('coop-room-list');
  if (!el) return;
  const list = coop.roomsList || [];
  if (!list.length) { el.innerHTML = '<div class="muted">暂无在线房间，点上方「创建房间」开始</div>'; return; }
  el.innerHTML = list.map(r => `
    <div class="coop-room-item">
      <span><b style="color:#f6c436">${r.code}</b> · 在线 ${r.count}/2 · ${r.phase === 'battle' ? '战斗中' : '准备中'}</span>
      <button class="btn btn-level" style="padding:2px 8px;font-size:10px" data-join-code="${r.code}" ${r.count >= 2 || coop.code === r.code ? 'disabled' : ''}>${coop.code === r.code ? '当前' : r.count >= 2 ? '已满' : '加入'}</button>
    </div>`).join('');
  el.querySelectorAll('[data-join-code]').forEach(btn => {
    btn.onclick = () => ensureCoopSocket(() => coop.ws.send(JSON.stringify({ type: 'join_room', code: btn.dataset.joinCode })));
  });
}

function ensureCoopSocket(onOpen) {
  if (coop.ws && coop.ws.readyState === 1) return onOpen();
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const basePath = location.pathname.startsWith('/gunline') ? '/gunline/ws' : '/ws';
  const ws = new WebSocket(`${proto}//${location.host}${basePath}`);
  coop.ws = ws;
  ws.onopen = () => {
    ws.send(JSON.stringify({ type: 'list_rooms' }));
    if (onOpen) onOpen();
  };
  ws.onerror = () => showToast('联机服务器连接失败');
  ws.onclose = () => {
    coop.code = null; coop.playerId = null; coop.players = []; coop.remoteBoard = {};
    setMapMode(false);
    updateCoopUI(); renderAll();
  };
  ws.onmessage = (ev) => {
    let msg; try { msg = JSON.parse(ev.data); } catch { return; }
    if (msg.type === 'error') { showToast(msg.message); return; }
    if (msg.type === 'rooms_list') { coop.roomsList = msg.rooms || []; renderRoomsList(); return; }
    if (msg.type === 'joined') {
      coop.code = msg.code; coop.playerId = msg.playerId;
      setMapMode(true); // 联机模式自动切换 20×14 双出兵口地图
      // 避免与对方初始格冲突：P1 放上路折点，P2 放下路折点
      if (coop.playerId === 1) {
        if (state.board['6,2']) { state.board['3,2'] = state.board['6,2']; delete state.board['6,2']; }
        if (state.board['5,2']) { state.board['2,2'] = state.board['5,2']; delete state.board['5,2']; }
      } else if (coop.playerId === 2) {
        if (state.board['6,2']) { state.board['3,11'] = state.board['6,2']; delete state.board['6,2']; }
        if (state.board['5,2']) { state.board['2,11'] = state.board['5,2']; delete state.board['5,2']; }
      }
      showToast(`已进入房间 ${coop.code} (P${coop.playerId}) · 双路地图已开启`);
      updateCoopUI(); syncMyBoard(); renderAll();
    } else if (msg.type === 'board_conflict') {
      // 服务端防重叠退回冲突棋子
      for (const k of msg.keys || []) {
        const u = state.board[k];
        if (u) { state.unitBench.push(u); delete state.board[k]; }
      }
      showToast('检测到与队友重叠，冲突棋子已退回备战席');
      recomputeSynergies(); renderAll();
    } else if (msg.type === 'room_state') {
      coop.players = msg.players || [];
      coop.ready = msg.ready || { 1: false, 2: false };
      const other = coop.playerId === 1 ? 2 : 1;
      coop.remoteBoard = (msg.boards && msg.boards[other]) ? msg.boards[other] : {};
      // 本地二次防重叠校验（P2 自动退让）
      if (coop.playerId === 2) {
        let moved = false;
        for (const k of Object.keys(state.board)) {
          if (coop.remoteBoard[k]) {
            state.unitBench.push(state.board[k]); delete state.board[k]; moved = true;
          }
        }
        if (moved) { showToast('已自动错开与 P1 重叠的棋子'); syncMyBoard(); }
      }
      updateCoopUI(); renderAll();
    } else if (msg.type === 'board_sync') {
      if (msg.playerId !== coop.playerId) { coop.remoteBoard = msg.board || {}; }
    } else if (msg.type === 'ready_state') {
      coop.ready = msg.ready || { 1: false, 2: false };
      renderTopbar();
    } else if (msg.type === 'start_wave') {
      coop.ready = msg.ready || { 1: false, 2: false };
      if (coop.playerId === 1) startWaveLocal();
      else {
        state.phase = 'battle';
        showBanner(`波次 ${state.wave} 开始（双路来袭）`);
        renderTopbar();
      }
    } else if (msg.type === 'battle_snap' && isCoopClient()) {
      const s = msg.snap;
      state.wave = s.wave; state.hp = s.hp;
      state.enemies = s.enemies; state.projectiles = s.projectiles;
      state.beams = s.beams; state.mines = s.mines; state.turrets = s.turrets;
      state.floats = s.floats;
      if (s.stats) state.stats = s.stats;
      for (const [key, st] of Object.entries(s.units || {})) {
        const mine = state.board[key];
        const rem = coop.remoteBoard[key];
        const target = mine || rem;
        if (target) { target.hp = st.hp; target.maxHp = st.maxHp; target.dead = st.dead; target.angle = st.angle; target.hitFlash = st.hf; }
      }
    } else if (msg.type === 'wave_end' && isCoopClient()) {
      state.wave = msg.wave; state.hp = msg.hp; state.waveLeaked = msg.leaked;
      state.enemies = []; state.projectiles = []; state.beams = [];
      finishWaveRewards(msg.cleared);
    }
  };
}

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const dragGhost = document.getElementById('drag-ghost');

// 交互状态
let hoverCell = null; // { c, r }
let hoverSynergy = null; // { kind: 'unit'|'weapon', id }
let highlightStatUnit = null; // e.g. "u_sentry_P1"
let dragState = null; // { kind: 'board'|'unitBench'|'weaponBench', key?, uid?, imgSrc, moved:false, startX, startY }

function createInitialState() {
  return {
    wave: 1,
    maxWaves: 25,
    hp: 20,
    gold: 8,        // 经济减半
    level: 4,       // 初期4人口方便布阵近战+远程+辅助
    freeRefreshes: 0,
    locked: false,
    speed: 1,
    phase: 'prep',
    autoWave: false,
    autoWaveTimer: 0,

    board: {},
    unitBench: [],
    weaponBench: [],
    shop: [],
    hexes: [],
    pendingModQueue: [],
    pendingHexPick: false,
    selected: null,

    enemies: [],
    projectiles: [],
    beams: [],
    zones: [],
    mines: [],
    turrets: [],
    summons: [],
    fusedMech: null,
    particles: [],
    floats: [],
    spawnQueue: [],
    spawnTimer: 0,
    waveTime: 0,
    waveLeaked: 0,
    killCounterForSupplier: 0,
    supplierGoldThisWave: 0,
    syn: { unitCounts: {}, unitActive: {}, weaponCounts: {}, weaponActive: {} },
    stats: {
      units: {},   // key -> { name, owner, base, buff, syn, fx, combo, heal, gold, total }
      weapons: {}, // wId -> { name, base, buff, syn, fx, combo, total }
      teams: { 1: { dmg: 0, heal: 0, gold: 0 }, 2: { dmg: 0, heal: 0, gold: 0 } },
    },
    ended: false,
  };
}

function recordStatDmg(opts, totalDmg, isFx = false) {
  if (!totalDmg || totalDmg <= 0) return;
  const st = state.stats;
  const owner = opts.owner || 1;
  const udef = opts.stats ? opts.stats.udef : null;
  const wdef = opts.weapon ? WEAPON_MAP[opts.weapon.defId] : (opts.stats ? opts.stats.wdef : null);
  const srcKey = udef ? `${udef.id}_P${owner}` : (isFx ? `fx_P${owner}` : `team_P${owner}`);
  const srcName = udef ? `${udef.name}${isCoop() ? `(P${owner})` : ''}` : '阵地/特效';

  // 来源占比拆分
  let pBase = 1, pBuff = 0, pSyn = 0, pFx = 0, pCombo = 0;
  if (isFx) { pBase = 0; pFx = 1; }
  else if (opts.stats && opts.stats.shares) {
    const sh = opts.stats.shares;
    pBase = sh.base; pBuff = sh.buff; pSyn = sh.syn; pFx = sh.fx; pCombo = sh.combo;
  }
  const b = totalDmg * pBase, bf = totalDmg * pBuff, sy = totalDmg * pSyn, fx = totalDmg * pFx, cb = totalDmg * pCombo;

  const uRec = (st.units[srcKey] ||= { name: srcName, owner, base: 0, buff: 0, syn: 0, fx: 0, combo: 0, heal: 0, gold: 0, total: 0 });
  uRec.base += b; uRec.buff += bf; uRec.syn += sy; uRec.fx += fx; uRec.combo += cb; uRec.total += totalDmg;

  if (wdef && wdef.id && wdef.cost > 0) {
    const wRec = (st.weapons[wdef.id] ||= { name: wdef.name, cost: wdef.cost, base: 0, buff: 0, syn: 0, fx: 0, combo: 0, total: 0 });
    wRec.base += b; wRec.buff += bf; wRec.syn += sy; wRec.fx += fx; wRec.combo += cb; wRec.total += totalDmg;
  }
  st.teams[owner] = st.teams[owner] || { dmg: 0, heal: 0, gold: 0 };
  st.teams[owner].dmg += totalDmg;
}
function recordStatHeal(unit, owner, amount) {
  if (!amount || amount <= 0) return;
  const udef = UNIT_MAP[unit.defId];
  const k = `${udef.id}_P${owner}`;
  const rec = (state.stats.units[k] ||= { name: `${udef.name}${isCoop() ? `(P${owner})` : ''}`, owner, base: 0, buff: 0, syn: 0, fx: 0, combo: 0, heal: 0, gold: 0, total: 0 });
  rec.heal += amount;
  state.stats.teams[owner] = state.stats.teams[owner] || { dmg: 0, heal: 0, gold: 0 };
  state.stats.teams[owner].heal += amount;
}
function recordStatGold(unitId, owner, amount) {
  if (!amount || amount <= 0) return;
  const udef = UNIT_MAP[unitId];
  const k = udef ? `${udef.id}_P${owner}` : `logi_P${owner}`;
  const name = udef ? `${udef.name}${isCoop() ? `(P${owner})` : ''}` : `后勤收益${isCoop() ? `(P${owner})` : ''}`;
  const rec = (state.stats.units[k] ||= { name, owner, base: 0, buff: 0, syn: 0, fx: 0, combo: 0, heal: 0, gold: 0, total: 0 });
  rec.gold += amount;
  state.stats.teams[owner] = state.stats.teams[owner] || { dmg: 0, heal: 0, gold: 0 };
  state.stats.teams[owner].gold += amount;
}

function makeUnitInst(defId, star = 1) {
  const def = UNIT_MAP[defId];
  const maxHp = Math.round(def.hp * Math.pow(1.55, star - 1));
  return {
    uid: nextUid(), defId, star, weapon: null,
    hp: maxHp, maxHp, dead: false,
    cd: 0, angle: 0, shotCount: 0,
    skillTimer: 0, overclockTimer: 0, spinStacks: 0,
    lastTargetUid: null, boostTimer: 0, recoil: 0, hitFlash: 0,
  };
}
function makeWeaponInst(defId, star = 1) {
  return { uid: nextUid(), defId, star, mods: [] };
}

function hasHex(id) { return state.hexes.includes(id); }
function isMechFusionActive() {
  const units = getBoardUnits();
  if (units.length < 3) return false;
  return units.every(b => UNIT_MAP[b.unit.defId].traits.includes('机甲'));
}
function getMaxPop() {
  const raw = Math.min(MAX_POP_CAP, state.level + (hasHex('h_expand') ? 2 : 0));
  return isMechFusionActive() ? Math.min(10, raw) : raw;
}
function getBoardUnits() {
  return Object.entries(state.board).map(([key, unit]) => {
    const [c, r] = key.split(',').map(Number);
    return { key, c, r, x: c * TILE + TILE / 2, y: r * TILE + TILE / 2, unit };
  });
}
function getBoardPop() { return Object.keys(state.board).length; }

function sellValue(cost, star) {
  const raw = Math.max(1, cost) * Math.pow(3, star - 1);
  if (hasHex('h_recycle') || (state.syn.unitActive['后勤'] || 0) >= 4) return raw;
  return Math.max(1, Math.floor(raw * 0.5)); // 经济减半
}
function calcInterest() {
  if (hasHex('h_urf')) return 0;
  const cap = hasHex('h_compound') ? 10 : 3;
  return Math.min(cap, Math.floor(state.gold / 10));
}

function canPlaceUnitOnCell(unit, c, r) {
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
  const k = `${c},${r}`;
  if (OBSTACLES.has(k)) return false;            // 障碍物禁止部署
  const def = UNIT_MAP[unit.defId];
  const isPath = PATH_SET.has(k);
  if (def.role === 'melee') return isPath;       // 近战必须放路径
  return !isPath;                                 // 远程/辅助必须放高台
}
function canEquipWeaponOnUnit(unit) {
  const def = UNIT_MAP[unit.defId];
  return def.role !== 'support';                  // 辅助/指挥禁枪
}

function recomputeUnitMaxHp(u) {
  const def = UNIT_MAP[u.defId];
  const newMax = Math.round(def.hp * Math.pow(1.55, u.star - 1));
  u.maxHp = newMax;
  if (state.phase !== 'battle') { u.hp = newMax; u.dead = false; }
}

// ===============================
// 羁绊计算
// ===============================
function recomputeSynergies() {
  const unitCounts = {};
  const uniqueUnits = new Set();
  const weaponCounts = {};
  for (const { unit } of getBoardUnits()) {
    const def = UNIT_MAP[unit.defId];
    if (!uniqueUnits.has(unit.defId)) {
      uniqueUnits.add(unit.defId);
      for (const t of def.traits) unitCounts[t] = (unitCounts[t] || 0) + 1;
    }
    if (unit.weapon) {
      for (const t of WEAPON_MAP[unit.weapon.defId].traits) weaponCounts[t] = (weaponCounts[t] || 0) + 1;
    }
  }
  const unitActive = {};
  for (const [k, def] of Object.entries(UNIT_TRAITS)) {
    let tier = 0;
    for (const th of def.thresholds) if ((unitCounts[k] || 0) >= th) tier = th;
    unitActive[k] = tier;
  }
  const weaponActive = {};
  for (const [k, def] of Object.entries(WEAPON_TRAITS)) {
    let tier = 0;
    for (const th of def.thresholds) if ((weaponCounts[k] || 0) >= th) tier = th;
    weaponActive[k] = tier;
  }
  state.syn = { unitCounts, unitActive, weaponCounts, weaponActive };
}

// ===============================
// 商店与升星
// ===============================
function rollCostForLevel(level) {
  const odds = getShopOdds(level);
  let r = Math.random() * 100;
  for (let i = 0; i < odds.length; i++) {
    r -= odds[i];
    if (r <= 0) return i + 1;
  }
  return 1;
}
function pickRandomByCost(list, cost) {
  const pool = list.filter(x => x.cost === cost);
  if (pool.length) return pool[Math.floor(Math.random() * pool.length)];
  const fb = list.filter(x => x.cost <= cost);
  return fb[Math.floor(Math.random() * fb.length)] || list[0];
}
function rollShop(force = false) {
  if (state.locked && !force) return;
  const types = ['unit', 'unit', 'weapon', 'weapon', Math.random() < 0.5 ? 'unit' : 'weapon'];
  for (let i = types.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [types[i], types[j]] = [types[j], types[i]];
  }
  state.shop = types.map(kind => {
    const cost = rollCostForLevel(state.level);
    const def = kind === 'unit' ? pickRandomByCost(UNITS, cost) : pickRandomByCost(WEAPONS, cost);
    return { kind, defId: def.id, cost: def.cost, sold: false };
  });
}

function buyShopSlot(idx) {
  const slot = state.shop[idx];
  if (!slot || slot.sold) return;
  if (state.gold < slot.cost) { showToast('金币不足'); return; }
  if (slot.kind === 'unit') {
    const canAutoMerge = countUnitCopies(slot.defId, 1) >= 2;
    if (state.unitBench.length >= 10 && !canAutoMerge) { showToast('备战席已满'); return; }
    state.gold -= slot.cost;
    slot.sold = true;
    state.unitBench.push(makeUnitInst(slot.defId, 1));
    tryMergeUnits();
  } else {
    const canAutoMerge = countWeaponCopies(slot.defId, 1) >= 2;
    if (state.weaponBench.length >= 12 && !canAutoMerge) { showToast('军械库已满'); return; }
    state.gold -= slot.cost;
    slot.sold = true;
    state.weaponBench.push(makeWeaponInst(slot.defId, 1));
    tryMergeWeapons();
  }
  recomputeSynergies();
  renderAll();
}

function countUnitCopies(defId, star) {
  let c = 0;
  for (const { unit } of getBoardUnits()) if (unit.defId === defId && unit.star === star) c++;
  for (const u of state.unitBench) if (u.defId === defId && u.star === star) c++;
  return c;
}
function countWeaponCopies(defId, star) {
  let c = 0;
  for (const { unit } of getBoardUnits()) if (unit.weapon && unit.weapon.defId === defId && unit.weapon.star === star) c++;
  for (const w of state.weaponBench) if (w.defId === defId && w.star === star) c++;
  return c;
}

function tryMergeUnits() {
  let merged = true;
  while (merged) {
    merged = false;
    for (const star of [1, 2]) {
      const groups = {};
      for (const { key, unit } of getBoardUnits()) if (unit.star === star) (groups[unit.defId] ||= []).push({ loc: 'board', key, unit });
      for (const u of state.unitBench) if (u.star === star) (groups[u.defId] ||= []).push({ loc: 'bench', unit: u });
      for (const [defId, list] of Object.entries(groups)) {
        if (list.length >= 3) {
          list.sort((a, b) => (b.loc === 'board') - (a.loc === 'board') || (!!b.unit.weapon) - (!!a.unit.weapon));
          const keep = list[0];
          keep.unit.star = star + 1;
          recomputeUnitMaxHp(keep.unit);
          for (const item of [list[1], list[2]]) {
            if (item.unit.weapon) {
              if (!keep.unit.weapon && canEquipWeaponOnUnit(keep.unit)) keep.unit.weapon = item.unit.weapon;
              else state.weaponBench.push(item.unit.weapon);
            }
            if (item.loc === 'board') delete state.board[item.key];
            else state.unitBench = state.unitBench.filter(u => u.uid !== item.unit.uid);
          }
          showToast(`升星！${UNIT_MAP[defId].name} 晋升 ${star + 1}★`);
          merged = true; break;
        }
      }
      if (merged) break;
    }
  }
}

function tryMergeWeapons() {
  let merged = true;
  while (merged) {
    merged = false;
    for (const star of [1, 2]) {
      const groups = {};
      for (const { unit } of getBoardUnits()) if (unit.weapon && unit.weapon.star === star) (groups[unit.weapon.defId] ||= []).push({ loc: 'equipped', unit, weapon: unit.weapon });
      for (const w of state.weaponBench) if (w.star === star) (groups[w.defId] ||= []).push({ loc: 'bench', weapon: w });
      for (const [defId, list] of Object.entries(groups)) {
        if (list.length >= 3) {
          list.sort((a, b) => (b.loc === 'equipped') - (a.loc === 'equipped'));
          const keep = list[0];
          keep.weapon.star = star + 1;
          for (const item of [list[1], list[2]]) {
            if (item.loc === 'equipped') item.unit.weapon = null;
            else state.weaponBench = state.weaponBench.filter(w => w.uid !== item.weapon.uid);
          }
          const wdef = WEAPON_MAP[defId];
          if (keep.weapon.star === 2) {
            if (hasHex('h_dualmod')) { keep.weapon.mods = ['A', 'B']; showToast(`双倍改装！${wdef.name} 获得 A+B`); }
            else { state.pendingModQueue.push(keep.weapon); showToast(`${wdef.name} 升至 2★，选择改装！`); }
          } else showToast(`终极质变！${wdef.name} 晋升 3★！`);
          merged = true; break;
        }
      }
      if (merged) break;
    }
  }
  processModQueue();
}

function processModQueue() {
  if (!state.pendingModQueue.length) return;
  if (!document.getElementById('mod-modal').classList.contains('hidden')) return;
  if (!document.getElementById('hex-modal').classList.contains('hidden')) return;
  const w = state.pendingModQueue[0];
  const wdef = WEAPON_MAP[w.defId];
  const modal = document.getElementById('mod-modal');
  document.getElementById('mod-title').textContent = `${wdef.name} · 2★ 改装二选一`;
  document.getElementById('mod-sub').textContent = `3★ 终极质变：${wdef.star3Desc}`;
  const box = document.getElementById('mod-choices');
  box.innerHTML = '';
  for (const key of ['A', 'B']) {
    const m = wdef.mods[key];
    const card = document.createElement('div');
    card.className = 'choice-card gold';
    card.innerHTML = `<h3>[${key}] ${m.name}</h3><p>${m.desc}</p>`;
    card.onclick = () => {
      w.mods = [key]; state.pendingModQueue.shift(); modal.classList.add('hidden');
      showToast(`${wdef.name} 已装配 [${m.name}]`); renderAll(); processModQueue();
      if (state.pendingHexPick && !state.pendingModQueue.length) openHexModal();
    };
    box.appendChild(card);
  }
  modal.classList.remove('hidden');
}

function openHexModal() {
  if (state.pendingModQueue.length) return;
  state.pendingHexPick = false;
  const w = state.wave - 1;
  const tiers = w >= 20 ? ['prism'] : w === 15 ? ['gold', 'prism'] : w === 10 ? ['gold'] : ['silver', 'gold'];
  const avail = HEXES.filter(h => !state.hexes.includes(h.id) && tiers.includes(h.tier));
  const pool = (avail.length >= 3 ? avail : HEXES.filter(h => !state.hexes.includes(h.id))).sort(() => Math.random() - 0.5).slice(0, 3);
  const modal = document.getElementById('hex-modal');
  const box = document.getElementById('hex-choices');
  box.innerHTML = '';
  for (const h of pool) {
    const card = document.createElement('div');
    card.className = `choice-card ${h.tier}`;
    card.innerHTML = `<div style="font-size:10px;opacity:.8">${h.tier === 'silver' ? '银色' : h.tier === 'gold' ? '金色' : '彩色'}海克斯</div><h3>${h.name}</h3><p>${h.desc}</p>`;
    card.onclick = () => { applyHex(h.id); modal.classList.add('hidden'); renderAll(); };
    box.appendChild(card);
  }
  modal.classList.remove('hidden');
}

function applyHex(id) {
  state.hexes.push(id);
  if (id === 'h_subsidy') { state.gold += 5; state.freeRefreshes += 3; }
  else if (id === 'h_arsenal') {
    const w5 = WEAPONS.filter(w => w.cost === 5);
    const u4 = UNITS.filter(u => u.cost === 4);
    state.weaponBench.push(makeWeaponInst(w5[Math.floor(Math.random() * w5.length)].id, 1));
    state.unitBench.push(makeUnitInst(u4[Math.floor(Math.random() * u4.length)].id, 1));
    tryMergeUnits(); tryMergeWeapons();
  } else if (id === 'h_leap') {
    const all2 = [];
    for (const { unit } of getBoardUnits()) if (unit.weapon && unit.weapon.star === 2) all2.push(unit.weapon);
    for (const w of state.weaponBench) if (w.star === 2) all2.push(w);
    if (all2.length) { const t = all2[Math.floor(Math.random() * all2.length)]; t.star = 3; showToast(`${WEAPON_MAP[t.defId].name} 直升 3★！`); }
    else { state.gold += 6; showToast('暂无2★武器，+6金币'); }
  } else if (id === 'h_dualmod') {
    for (const { unit } of getBoardUnits()) if (unit.weapon && unit.weapon.star >= 2) unit.weapon.mods = ['A', 'B'];
    for (const w of state.weaponBench) if (w.star >= 2) w.mods = ['A', 'B'];
  }
  recomputeSynergies();
  showToast(`获得海克斯：${HEX_MAP[id].name}`);
}

// ===============================
// 波次生成（数值 ×3 + 敌人攻击力）
// ===============================
function resetRoundStats() {
  state.stats = {
    units: {},
    weapons: {},
    teams: { 1: { dmg: 0, heal: 0, gold: 0 }, 2: { dmg: 0, heal: 0, gold: 0 } },
  };
}

function buildWaveQueue(wave) {
  const q = [];
  const scale = Math.pow(1.29, wave - 1);
  const baseHp = 52 * scale * 4.5;
  const baseAtk = 18 * Math.pow(1.16, wave - 1);
  const count = (12 + Math.floor(wave * 1.6)) * 2;

  const pushEnemy = (kind, delay = 0.28, idx = 0) => {
    const lane = WAYPOINTS_LIST.length > 1 ? (idx % WAYPOINTS_LIST.length) : 0;
    const wpStart = WAYPOINTS_LIST[lane][0];
    let e = {
      uid: nextUid(), kind, lane, wp: 0, x: wpStart.x - 28, y: wpStart.y,
      hp: baseHp, maxHp: baseHp, atk: baseAtk, atkCd: 0, atkRange: 42,
      shield: 0, armor: 0, speed: 1.0, radius: 13, color: '#cbd5e1',
      stealth: false, heavy: false, fast: false, split: false, healer: false, boss: false,
      elite: null, invulnProtected: false,
      blockedBy: null, reward: idx % 5 === 0 ? 1 : 0,
      delay, slow: 0, slowT: 0, stunT: 0, burnDps: 0, burnT: 0, vuln: 0, vulnT: 0, shockT: 0, shred: 0, shredT: 0,
      healCd: 2.4, eliteCd: 2.8,
    };
    if (kind === 'swarm') { e.hp = baseHp * 0.7; e.atk = baseAtk * 0.85; e.speed = 1.12; e.radius = 11; e.delay = 0.2; }
    else if (kind === 'heavy') { e.hp = baseHp * 2.2; e.atk = baseAtk * 1.45; e.armor = 0.42; e.speed = 0.72; e.radius = 16; e.heavy = true; e.delay = 0.38; }
    else if (kind === 'turtle') { e.hp = baseHp * 4.8; e.atk = baseAtk * 1.6; e.armor = 0.52; e.speed = 0.36; e.radius = 19; e.heavy = true; e.color = '#64748b'; e.delay = 0.65; }
    else if (kind === 'stealth') { e.hp = baseHp * 1.15; e.atk = baseAtk * 1.2; e.speed = 1.15; e.radius = 12; e.stealth = true; e.delay = 0.28; }
    else if (kind === 'fast') { e.hp = baseHp * 0.85; e.atk = baseAtk * 0.95; e.speed = 1.55; e.radius = 11; e.fast = true; e.delay = 0.22; }
    else if (kind === 'split') { e.hp = baseHp * 1.6; e.atk = baseAtk * 1.1; e.speed = 0.84; e.radius = 16; e.split = true; e.delay = 0.38; }
    else if (kind === 'healer') { e.hp = baseHp * 1.5; e.atk = baseAtk * 0.7; e.speed = 0.85; e.radius = 13; e.healer = true; e.elite = 'heal'; e.atkRange = 140; }
    else if (kind === 'elite_invuln') { e.kind = 'heavy'; e.hp = baseHp * 3.0; e.armor = 0.25; e.speed = 0.62; e.radius = 17; e.elite = 'invuln'; e.color = '#fbbf24'; }
    else if (kind === 'elite_freeze') { e.kind = 'stealth'; e.hp = baseHp * 2.6; e.armor = 0.2; e.speed = 0.68; e.radius = 16; e.elite = 'freeze'; e.color = '#67e8f9'; }
    e.maxHp = e.hp;
    q.push(e);
  };

  for (let i = 0; i < count; i++) {
    if (wave <= 2) pushEnemy(i % 5 === 0 ? 'stealth' : 'swarm', 0.26, i);
    else if (wave <= 4) pushEnemy(i % 4 === 0 ? 'stealth' : i % 6 === 0 ? 'turtle' : 'heavy', 0.24, i);
    else if (wave <= 7) pushEnemy(i % 3 === 0 ? 'stealth' : i % 7 === 0 ? 'healer' : i % 9 === 0 ? 'turtle' : 'swarm', 0.22, i);
    else if (wave <= 11) {
      const pool = ['swarm','stealth','heavy','fast','stealth','turtle','healer','elite_invuln'];
      pushEnemy(pool[i % pool.length], 0.2, i);
    } else {
      const pool = ['heavy','stealth','fast','split','healer','turtle','elite_invuln','elite_freeze','stealth'];
      pushEnemy(pool[i % pool.length], 0.18, i);
    }
  }

  if (BOSSES[wave]) {
    const b = BOSSES[wave];
    const bossLane = 0;
    const bStart = WAYPOINTS_LIST[bossLane][0];
    q.push({
      uid: nextUid(), kind: 'boss', name: b.name, bossWave: wave, lane: bossLane,
      wp: 0, x: bStart.x - 36, y: bStart.y,
      hp: b.hp, maxHp: b.hp, atk: b.atk, atkCd: 0, atkRange: 64,
      shield: b.traits.includes('shield') ? Math.floor(b.hp * 0.22) : 0,
      maxShield: b.traits.includes('shield') ? Math.floor(b.hp * 0.22) : 0,
      armor: b.armor, speed: b.speed, radius: b.radius, color: b.color,
      stealth: false, heavy: true, boss: true, bossTraits: b.traits,
      blockedBy: null, reward: b.reward, delay: 1.2,
      slow: 0, slowT: 0, stunT: 0, burnDps: 0, burnT: 0, vuln: 0, vulnT: 0, shockT: 0, shred: 0, shredT: 0,
      stealthCd: 4, shieldCd: 11, summonCd: 7.5, splitDoneHp: 0.75,
    });
  }
  return q;
}

function startWave() {
  if (state.phase !== 'prep' || state.wave > state.maxWaves) return;
  if (isCoop()) {
    const nextReady = !coop.ready[coop.playerId];
    coop.ws.send(JSON.stringify({ type: 'set_ready', ready: nextReady }));
    showToast(nextReady ? '已准备，等待队友...' : '已取消准备');
    return;
  }
  startWaveLocal();
}

function startWaveLocal() {
  if (state.phase !== 'prep' || state.wave > state.maxWaves) return;
  resetRoundStats();
  recomputeSynergies();
  // 复活所有上阵角色并满血
  for (const { unit } of getAllRenderUnits()) { recomputeUnitMaxHp(unit); unit.hp = unit.maxHp; unit.dead = false; }
  state.phase = 'battle';
  state.spawnQueue = buildWaveQueue(state.wave);
  state.spawnTimer = 0.2;
  state.waveTime = 0;
  state.waveLeaked = 0;
  state.supplierGoldThisWave = 0;
  state.killCounterForSupplier = 0;
  state.mines = [];
  state.turrets = [];
  state.summons = [];
  state.fusedMech = null;
  state.zones = [];
  state.beams = [];

  if (isMechFusionActive()) {
    const units = getBoardUnits();
    const count = units.length;
    const tier = count >= 10 ? 3 : count >= 6 ? 2 : 1;
    let totalHp = 0, totalDmg = 0, maxArm = 0.35;
    const traits = new Set();
    for (const { unit } of units) {
      totalHp += unit.maxHp;
      maxArm = Math.max(maxArm, UNIT_MAP[unit.defId].armor);
      const wd = unit.weapon ? WEAPON_MAP[unit.weapon.defId] : DEFAULT_MELEE_WEAPON;
      totalDmg += wd.dmg * Math.pow(1.4, unit.weapon ? unit.weapon.star - 1 : 0);
      if (wd.traits) wd.traits.forEach(t => traits.add(t));
    }
    const mid = WAYPOINTS[Math.min(WAYPOINTS.length - 1, Math.floor(WAYPOINTS.length * 0.45))];
    state.fusedMech = {
      tier, count, x: mid.x, y: mid.y, hp: totalHp * (tier === 3 ? 1.8 : 1.35), maxHp: totalHp * (tier === 3 ? 1.8 : 1.35),
      armor: Math.min(0.75, maxArm + tier * 0.08), block: 20,
      dmg: Math.max(45, totalDmg * 0.85), cd: 0, rate: 1.5 + tier * 0.6,
      angle: 0, facing: 1, frame: 0, animT: 0, traits: Array.from(traits),
    };
    showBanner(`机甲融合启动！Mk-${tier === 3 ? 'III 终极巨神' : tier === 2 ? 'II 重装机甲' : 'I 轻型机甲'}（${count}体合体 / 20阻挡）`);
  }

  const engTier = state.syn.unitActive['工兵'] || 0;
  if (engTier >= 4) {
    let cnt = engTier >= 6 ? 4 : 2;
    if (hasHex('h_auto')) cnt *= 2;
    for (let i = 0; i < cnt; i++) {
      const idx = Math.floor((i + 1) * PATH_CELLS.length / (cnt + 1));
      const p = WAYPOINTS[Math.min(PATH_CELLS.length - 1, idx)];
      state.mines.push({ x: p.x, y: p.y, dmg: 220 + state.wave * 40, radius: 75, armed: true });
    }
  }
  for (const { x, y, unit } of getBoardUnits()) {
    if (unit.defId === 'u_combating') {
      const cnt = unit.star >= 3 ? 2 : 1;
      for (let i = 0; i < cnt; i++) state.turrets.push({ x: x + (i === 0 ? -18 : 18), y: y + 20, cd: 0 });
    }
  }
  showBanner(BOSSES[state.wave] ? `⚠ BOSS ${state.wave}：${BOSSES[state.wave].name}` : `波次 ${state.wave} 敌袭`);
  renderTopbar();
}

function finishWave() {
  const cleared = state.wave;
  state.wave += 1;
  if (isCoop() && coop.playerId === 1) {
    coop.ws.send(JSON.stringify({ type: 'wave_end', wave: state.wave, hp: state.hp, leaked: state.waveLeaked, cleared }));
  }
  finishWaveRewards(cleared);
}

function finishWaveRewards(cleared) {
  state.phase = 'prep';
  // 全员满血复活
  for (const { unit } of getAllRenderUnits()) { recomputeUnitMaxHp(unit); unit.hp = unit.maxHp; unit.dead = false; }

  const baseGold = Math.max(1, Math.floor((4 + Math.floor(cleared / 4)) * 0.45));
  const interest = calcInterest();
  const flawless = state.waveLeaked === 0 ? 1 : 0;
  const logiTier = state.syn.unitActive['后勤'] || 0;
  const logiGold = logiTier >= 4 ? 3 : logiTier >= 2 ? 1 : 0;
  let extra = 0;
  for (const { unit } of getBoardUnits()) {
    if (unit.defId === 'u_commander') { extra += 1; state.freeRefreshes += 1; }
    if (unit.defId === 'u_armorer' && state.locked) state.freeRefreshes += 1;
  }
  if (logiTier >= 4) state.freeRefreshes += 1;
  const total = baseGold + interest + flawless + logiGold + extra;
  state.gold += total;

  if (cleared >= state.maxWaves) {
    state.ended = true; state.phase = 'end';
    document.getElementById('end-title').textContent = '防线全胜 · 恭喜通关！';
    document.getElementById('end-desc').textContent = `已守住全部 25 波并击破终局·钢铁巨像！剩余HP：${state.hp}`;
    document.getElementById('end-modal').classList.remove('hidden');
    renderAll(); return;
  }
  if (BOSSES[cleared]) { state.pendingHexPick = true; openHexModal(); }
  rollShop(false);
  showToast(`波次 ${cleared} 守住：+${total}金（利息${interest}）· 全员已归位`);
  state.autoWaveTimer = 1.6;
  renderAll();
}

// ===============================
// 战斗属性 & 伤害
// ===============================
function getUnitStats(entry) {
  const { unit } = entry;
  const udef = UNIT_MAP[unit.defId];
  const w = unit.weapon;
  const wdef = w ? WEAPON_MAP[w.defId] : (udef.role === 'melee' ? DEFAULT_MELEE_WEAPON : DEFAULT_WEAPON);
  const uStarMult = Math.pow(1.55, unit.star - 1);
  const wStarMult = w ? Math.pow(1.5, w.star - 1) : 1;

  // 角色本身无攻击属性，伤害完全来自武器 + 武器熟练度
  let mastery = udef.dmgMult;
  let masteryLabel = '通用熟练';
  if (w && wdef.traits) {
    if (udef.role === 'melee' && (wdef.traits.includes('霰弹') || wdef.traits.includes('重炮'))) { mastery = Math.max(mastery, 1.3); masteryLabel = '重武熟练'; }
    else if (udef.role === 'ranged' && (wdef.traits.includes('狙击') || wdef.traits.includes('突击') || wdef.traits.includes('机枪'))) { mastery = Math.max(mastery, 1.32); masteryLabel = '精射熟练'; }
    else if (udef.role === 'support' && wdef.traits.includes('战术')) { mastery = Math.max(mastery, 1.25); masteryLabel = '战术熟练'; }
    else { mastery = Math.min(mastery, 0.92); masteryLabel = '副手熟练'; }
  }
  const baseDmg = wdef.dmg * mastery * wStarMult;
  const baseRate = wdef.rate * udef.asMult;
  const baseRange = wdef.range * (1 + udef.rangeBonus);
  const baseArmor = udef.armor || 0;
  const baseCrit = 0.05;
  const baseCritMult = 1.65;

  let dmg = baseDmg;
  let rate = baseRate;
  let range = baseRange;
  let splash = (wdef.splash || 0) * (1 + (udef.aoeMult || 0));
  let pierce = wdef.pierce || 0;
  let pellets = wdef.pellets || 1;
  let knockback = wdef.knockback || 0;
  let critChance = baseCrit;
  let critMult = baseCritMult;
  let armorPen = 0;
  let unitArmor = baseArmor;
  let antiStealth = !!udef.antiStealth || hasHex('h_radar');
  let slowOnHit = udef.id === 'u_shield' ? 0.25 : 0;
  const sources = [`${masteryLabel}(×${mastery.toFixed(2)})`];
  let buffPart = 0, synPart = 0, fxPart = 0, comboPart = 0;

  // 角色升星专属机制效果
  if (unit.star >= 2) {
    if (udef.role === 'ranged') { critChance += 0.1; sources.push('2★精通(+10%暴)'); }
    else if (udef.role === 'melee') { unitArmor = Math.min(0.8, unitArmor + 0.08); sources.push('2★铁壁(+8%甲)'); }
  }
  if (unit.star >= 3) {
    if (udef.role === 'ranged') { critChance += 0.2; pierce += 1; sources.push('3★宗师(+1穿/+20%暴)'); }
    else if (udef.role === 'melee') { unitArmor = Math.min(0.85, unitArmor + 0.15); sources.push('3★不灭(+15%甲)'); }
  }

  const ut = state.syn.unitActive;
  if (ut['尖兵'] && udef.traits.includes('尖兵')) {
    const t = ut['尖兵'];
    critChance += t === 6 ? 0.5 : t === 4 ? 0.3 : 0.15;
    critMult += t === 6 ? 1.0 : t === 4 ? 0.55 : 0.25;
    synPart += 0.25; sources.push(`尖兵(${t})`);
  }
  if (ut['工兵']) { rate *= 1 + (ut['工兵'] === 6 ? 0.35 : ut['工兵'] === 4 ? 0.2 : 0.1); synPart += 0.12; sources.push(`工兵(${ut['工兵']})`); }
  if (ut['侦察']) {
    if (udef.traits.includes('侦察')) { range *= 1.15; antiStealth = true; sources.push(`侦察(${ut['侦察']})`); }
    if (ut['侦察'] >= 4) antiStealth = true;
    if (ut['侦察'] >= 6) { range *= 1.3; critChance += 0.2; synPart += 0.15; }
  }
  if (ut['重装'] && udef.traits.includes('重装')) {
    dmg *= ut['重装'] >= 4 ? 1.45 : 1.2;
    unitArmor = Math.min(0.78, unitArmor + (ut['重装'] >= 4 ? 0.25 : 0.15));
    slowOnHit = Math.max(slowOnHit, ut['重装'] >= 4 ? 0.3 : 0.15);
    synPart += ut['重装'] >= 4 ? 0.45 : 0.2; sources.push(`重装(${ut['重装']})`);
  }
  const cmdTier = ut['指挥'] || 0;
  if (cmdTier > 0) {
    const auraR = (cmdTier >= 6 ? 3 : 2) * TILE;
    for (const o of getAllRenderUnits()) {
      if (o.unit.dead || !UNIT_MAP[o.unit.defId].traits.includes('指挥')) continue;
      const d = Math.hypot(o.x - entry.x, o.y - entry.y);
      if (d <= auraR || o.unit.defId === 'u_commander') {
        const m = d <= auraR ? 1 : 0.6;
        rate *= 1 + (cmdTier === 6 ? 0.35 : cmdTier === 4 ? 0.22 : 0.12) * m;
        dmg *= 1 + (cmdTier === 6 ? 0.28 : cmdTier === 4 ? 0.18 : 0.1) * m;
        buffPart += 0.25 * m; sources.push(`指挥光环(${cmdTier})`);
        break;
      }
    }
  }
  if (udef.id === 'u_tech' && w && w.star >= 2) { rate *= w.star >= 3 ? 1.35 : 1.18; buffPart += 0.15; sources.push('改装手'); }
  if (udef.id === 'u_mechanic' && state.waveTime < 10) { rate *= 1.25; sources.push('快速上膛'); }
  if (unit.overclockTimer > 0) { rate *= 1.45; pierce += 1; buffPart += 0.25; sources.push('超频'); }
  if (unit.boostTimer > 0) { rate *= 1.35; critChance += 0.2; buffPart += 0.2; sources.push('教官鼓舞'); }

  const wt = state.syn.weaponActive;
  if (w) {
    if (wt['突击'] && wdef.traits.includes('突击')) {
      dmg *= wt['突击'] === 6 ? 1.45 : wt['突击'] === 4 ? 1.25 : 1.12;
      rate *= 1 + Math.min(10, unit.spinStacks) * (wt['突击'] === 6 ? 0.05 : wt['突击'] === 4 ? 0.03 : 0.02);
    }
    if (wt['重炮'] && wdef.traits.includes('重炮')) {
      range *= wt['重炮'] === 5 ? 1.5 : wt['重炮'] === 3 ? 1.3 : 1.15;
      splash *= wt['重炮'] === 5 ? 1.55 : wt['重炮'] === 3 ? 1.3 : 1.15;
    }
    if (wt['狙击'] && wdef.traits.includes('狙击')) {
      range *= wt['狙击'] >= 4 ? 1.4 : 1.2;
      armorPen = Math.max(armorPen, wt['狙击'] >= 4 ? 0.55 : 0.25);
    }
    if (wt['机枪'] && wdef.traits.includes('机枪')) rate *= wt['机枪'] === 6 ? 1.55 : wt['机枪'] === 4 ? 1.32 : 1.15;
    const mods = w.mods || [];
    if (wdef.id === 'w_rifle') { if (mods.includes('A')) pierce += 1; if (mods.includes('B')) rate *= 1.3; }
    if (wdef.id === 'w_shotgun_old') { if (mods.includes('A')) pellets += 3; if (mods.includes('B')) knockback *= 2; }
    if (wdef.id === 'w_mortar_old' && w.star >= 3) splash *= 1.5;
    if (wdef.id === 'w_bolt_sniper' && mods.includes('A')) pierce += 2;
    if (wdef.id === 'w_smg' && mods.includes('B')) rate *= 1.45;
    if (wdef.id === 'w_flame' && mods.includes('B')) { range *= 1.4; armorPen += 0.25; }
    if (wdef.id === 'w_pump') { if (mods.includes('A')) splash *= 1.6; if (mods.includes('B')) knockback *= 2; }
    if (wdef.id === 'w_lmg') { if (mods.includes('A')) rate *= 1 + Math.min(10, unit.spinStacks) * 0.06; if (mods.includes('B')) { range *= 1.25; dmg *= 1.2; } }
    if (wdef.id === 'w_dmr') { if (mods.includes('A')) critChance += 0.25; if (mods.includes('B')) rate *= 1.4; }
    if (wdef.id === 'w_he_mortar' && mods.includes('A')) dmg *= 1.35;
    if (wdef.id === 'w_ap_shotgun') { if (mods.includes('A')) armorPen += 0.4; if (mods.includes('B')) rate *= 1.45; }
    if (wdef.id === 'w_gatling' && mods.includes('B')) rate *= 1 + Math.min(12, unit.spinStacks) * 0.08;
    if (wdef.id === 'w_railgun' && mods.includes('B')) dmg *= 1.55;
  }

  if (hasHex('h_barrel')) { range *= 1.18; sources.push('长管改造'); }
  if (hasHex('h_auto')) { range *= 1.5; sources.push('全自动阵线'); }
  if (hasHex('h_urf')) { rate *= 1.45; range *= 1.2; fxPart += 0.2; sources.push('无限火力'); }
  if (hasHex('h_ammo') && (!w || w.star === 1)) { rate *= 1.25; sources.push('应急弹药'); }
  if (hasHex('h_goldturret')) { dmg *= 1 + Math.min(0.6, Math.floor(state.gold / 10) * 0.1); fxPart += 0.15; sources.push('黄金炮台'); }
  if (hasHex('h_sniper_bible') && w && wdef.traits.includes('狙击')) { critChance += 0.25; armorPen = 1; comboPart += 0.2; sources.push('狙击圣经'); }

  const tileType = SPECIAL_TILES[`${entry.c},${entry.r}`];
  let bounceCount = 0;
  let splitOnHit = false;
  let invuln = false;
  let blockBonus = (unit.star >= 3 ? 2 : unit.star >= 2 ? 1 : 0);
  if (tileType === 'range') { range = Math.max(range, 25); sources.push('全图雷达台'); }
  if (tileType === 'bounce') { bounceCount = 2; sources.push('弹射棱镜台'); }
  if (tileType === 'split') { splitOnHit = true; sources.push('分裂增幅台(×4)'); }
  if (tileType === 'block' && udef.role === 'melee') { blockBonus += 10; sources.push('重装铁壁格(+10阻挡)'); }
  if (tileType === 'invuln') { invuln = true; sources.push('能量护盾台(无敌)'); }
  if (tileType === 'haste') { rate *= 1.35; buffPart += 0.15; sources.push('超频供电格'); }

  // 幽灵狙神 + 元素战术武器 -> 全图贯通射程
  if (udef.id === 'u_ghost' && w && wdef.traits.includes('战术')) {
    range = Math.max(range, 25);
    sources.push('幽灵改写(全图元素)');
  }
  const sumP = 1 + buffPart + synPart + fxPart + comboPart;
  const shares = { base: 1 / sumP, buff: buffPart / sumP, syn: synPart / sumP, fx: fxPart / sumP, combo: comboPart / sumP };

  return {
    base: { dmg: baseDmg, rate: baseRate, range: baseRange, armor: baseArmor, crit: baseCrit, critMult: baseCritMult },
    sources, shares, tileType, bounceCount, splitOnHit, invuln, blockBonus, mastery, masteryLabel,
    dmg, rate, rangePx: range * TILE, splashPx: splash * TILE, pierce, pellets, knockback, critChance, critMult, armorPen, unitArmor, antiStealth, slowOnHit, wdef, udef,
  };
}

function findTarget(entry, stats) {
  const preferHigh = stats.wdef.traits.includes('狙击');
  const nearRadar = getAllRenderUnits().some(o => !o.unit.dead && o.unit.defId === 'u_radar' && Math.hypot(o.x - entry.x, o.y - entry.y) <= 2.5 * TILE);
  const ignoreObs = stats.wdef.type === 'mortar' || stats.wdef.type === 'laser' || nearRadar;
  let best = null, bestScore = -1;
  for (const e of state.enemies) {
    if (e.hp <= 0 || (e.stealth && !stats.antiStealth)) continue;
    const d = Math.hypot(e.x - entry.x, e.y - entry.y);
    if (d > stats.rangePx) continue;
    if (!ignoreObs && !hasLineOfSight(entry.x, entry.y, e.x, e.y)) continue;
    const score = preferHigh ? (e.boss ? 1e9 : e.hp) : e.wp * 1000 - d;
    if (score > bestScore) { bestScore = score; best = e; }
  }
  return best;
}

function checkElementalReactions(enemy, opts) {
  if (enemy.hp <= 0 || opts.noReaction) return;
  enemy._reactCd = enemy._reactCd || 0;
  if (enemy._reactCd > 0) return;

  const hasBurn = enemy.burnT > 0;
  const hasCold = enemy.slowT > 0;
  const hasShock = enemy.shockT > 0;

  // 燃烧 + 冰冻 -> 热震碎裂
  if (hasBurn && hasCold) {
    enemy._reactCd = 1.2;
    enemy.burnT = 0;
    const burst = Math.min(1800, 180 + enemy.maxHp * 0.08);
    spawnRing(enemy.x, enemy.y, 72, '#fb923c');
    spawnRing(enemy.x, enemy.y, 44, '#67e8f9');
    state.floats.push({ x: enemy.x, y: enemy.y - enemy.radius - 18, text: '热震碎裂!', color: '#fb923c', size: 13, life: 0.85 });
    for (const o of state.enemies) {
      if (o.hp > 0 && Math.hypot(o.x - enemy.x, o.y - enemy.y) < 72) {
        o.shred = Math.max(o.shred, 0.25); o.shredT = 3;
        dealDamage(o, burst, { ...opts, trueDmg: true, isCombo: true, noReaction: true });
      }
    }
    return;
  }
  // 冰冻 + 感电 -> 超导传导
  if (hasCold && hasShock) {
    enemy._reactCd = 1.2;
    spawnRing(enemy.x, enemy.y, 110, '#67e8f9');
    state.floats.push({ x: enemy.x, y: enemy.y - enemy.radius - 18, text: '超导传导!', color: '#67e8f9', size: 13, life: 0.85 });
    const spread = state.enemies.filter(o => o.hp > 0 && o.uid !== enemy.uid && Math.hypot(o.x - enemy.x, o.y - enemy.y) < 120).slice(0, 3);
    for (const o of spread) {
      o.stunT = Math.max(o.stunT, o.boss ? 0.35 : 1.2);
      o.slow = Math.max(o.slow, 0.4); o.slowT = 2.0;
      state.beams.push({ x1: enemy.x, y1: enemy.y, x2: o.x, y2: o.y, color: '#67e8f9', width: 3, life: 0.22, kind: 'lightning' });
      dealDamage(o, 120 + enemy.maxHp * 0.04, { ...opts, isCombo: true, noReaction: true });
    }
    return;
  }
  // 燃烧 + 感电 -> 过载爆裂
  if (hasBurn && hasShock) {
    enemy._reactCd = 1.2;
    spawnRing(enemy.x, enemy.y, 92, '#e879f9');
    spawnBurst(enemy.x, enemy.y, 14, '#e879f9');
    state.floats.push({ x: enemy.x, y: enemy.y - enemy.radius - 18, text: '过载爆裂!', color: '#e879f9', size: 13, life: 0.85 });
    for (const o of state.enemies) {
      if (o.hp > 0 && Math.hypot(o.x - enemy.x, o.y - enemy.y) < 92) {
        if (!o.boss) o.stunT = Math.max(o.stunT, 0.9);
        applyKnockback(o, 26);
        dealDamage(o, 160 + enemy.maxHp * 0.05, { ...opts, isCombo: true, noReaction: true });
      }
    }
  }
}

function dealDamage(enemy, rawDmg, opts = {}) {
  if (enemy.hp <= 0) return false;
  if (enemy.invulnProtected && !opts.trueDmg) {
    if (state.floats.length < 70 && Math.random() < 0.3) state.floats.push({ x: enemy.x, y: enemy.y - enemy.radius - 6, text: '免疫', color: '#fde047', size: 9, life: 0.35 });
    return false;
  }
  let dmg = rawDmg;
  let isComboHit = !!opts.isCombo;
  const hasBurnOrCold = enemy.burnT > 0 || enemy.slowT > 0;
  const stats = opts.stats;

  // 集火印记（哨兵/雷达官）
  if (stats && (stats.udef.id === 'u_sentry' || stats.udef.id === 'u_radar')) {
    enemy.focusMarkT = 3.0;
  } else if (enemy.focusMarkT > 0) {
    dmg *= 1.18; isComboHit = true;
  }

  // 联机交叉火力（P1 x P2 协防印记）
  if (isCoop() && opts.owner) {
    enemy._hitBy = enemy._hitBy || new Set();
    enemy._hitBy.add(opts.owner);
    if (enemy._hitBy.size >= 2 && !enemy._crossfireDone) {
      enemy._crossfireDone = true;
      enemy.vuln = Math.max(enemy.vuln, 0.25); enemy.vulnT = 4.0;
      spawnRing(enemy.x, enemy.y, 58, '#f472b6');
      state.floats.push({ x: enemy.x, y: enemy.y - enemy.radius - 20, text: '协防!', color: '#f472b6', size: 13, life: 0.85 });
      isComboHit = true;
    }
  }

  // 弱点处决（破甲/易伤 + 狙击/重炮）
  const isHeavyOrSniper = opts.weapon && WEAPON_MAP[opts.weapon.defId] && (WEAPON_MAP[opts.weapon.defId].traits.includes('狙击') || WEAPON_MAP[opts.weapon.defId].traits.includes('重炮'));
  let forceExecCrit = false;
  if (isHeavyOrSniper && (enemy.shredT > 0 || enemy.vulnT > 0)) {
    forceExecCrit = true; isComboHit = true;
  }

  // 聚怪洗地（范围武器打被阻挡敌人 +50%）
  if (opts.isAoe && enemy.blockedBy) {
    dmg *= 1.5; isComboHit = true;
  }

  if ((state.syn.unitActive['侦察'] || 0) >= 4 && (enemy.stealth || enemy.fast)) dmg *= 1.25;
  if (hasHex('h_radar') && enemy.stealth) dmg *= 1.15;
  if (stats && stats.udef.id === 'u_hunter' && enemy.hp / enemy.maxHp < 0.35) dmg *= 1.6;
  if (enemy.vulnT > 0) dmg *= 1 + enemy.vuln;
  let armor = Math.max(0, enemy.armor - (enemy.shredT > 0 ? enemy.shred : 0));
  if (opts.armorPen) armor = Math.max(0, armor * (1 - opts.armorPen));
  if (opts.trueDmg) armor = 0;
  dmg *= (1 - armor);
  let crit = false;
  if (opts.forceCrit || forceExecCrit || (opts.critChance && Math.random() < opts.critChance)) {
    dmg *= (opts.critMult || 1.65); crit = true;
    if (forceExecCrit && Math.random() < 0.25) state.floats.push({ x: enemy.x, y: enemy.y - enemy.radius - 14, text: '处决!', color: '#fbbf24', size: 11, life: 0.5 });
  }
  dmg = Math.max(1, dmg);
  if (enemy.shield > 0) { const abs = Math.min(enemy.shield, dmg); enemy.shield -= abs; dmg -= abs; }
  enemy.hp -= dmg;
  if (hasBurnOrCold) enemy._hadReaction = true;
  if (isComboHit) {
    recordStatDmg({ ...opts, stats: opts.stats ? { ...opts.stats, shares: { base: 0.55, buff: 0, syn: 0, fx: 0, combo: 0.45 } } : undefined }, dmg, false);
  } else {
    recordStatDmg(opts, dmg, !!opts.dot || !!opts.isFx);
  }
  checkElementalReactions(enemy, opts);

  if (state.floats.length < 70 && (!opts.dot || Math.random() < 0.35)) {
    state.floats.push({ x: enemy.x + (Math.random()-0.5)*10, y: enemy.y - enemy.radius - 3, text: Math.round(dmg) + (crit ? '!' : ''), color: opts.trueDmg ? '#fde047' : crit ? '#fbbf24' : '#e2e8f0', size: crit ? 13 : 10, life: 0.6 });
  }
  if (enemy.hp <= 0) {
    if (forceExecCrit && opts.shooter) opts.shooter.cd = 0;
    onEnemyKilled(enemy, opts);
    return true;
  }
  return false;
}

function spawnSummon(x, y, star = 1, bonus = 1, owner = 1) {
  const synT = state.syn.unitActive['召唤'] || 0;
  const mult = (synT >= 2 ? 1.35 : 1.0) * bonus * Math.pow(2.4, star - 1);
  state.summons.push({
    uid: nextUid(), star, owner, x, y,
    hp: 260 * mult, maxHp: 260 * mult, dmg: 32 * mult,
    cd: 0, range: star === 3 ? 260 : 120, speed: 55,
  });
  tryMergeSummons();
}
function tryMergeSummons() {
  const synT = state.syn.unitActive['召唤'] || 0;
  if (synT < 4) return;
  let merged = true;
  while (merged) {
    merged = false;
    const maxStar = synT >= 6 ? 2 : 1;
    for (let s = 1; s <= maxStar; s++) {
      const list = state.summons.filter(m => m.star === s && m.hp > 0);
      if (list.length >= 3) {
        const keep = list[0];
        const dropIds = new Set([list[1].uid, list[2].uid]);
        state.summons = state.summons.filter(m => !dropIds.has(m.uid));
        keep.star = s + 1;
        keep.maxHp *= 2.4; keep.hp = keep.maxHp; keep.dmg *= 2.4;
        keep.range = keep.star === 3 ? 280 : 140;
        spawnRing(keep.x, keep.y, 44, keep.star === 3 ? '#fbbf24' : '#38bdf8');
        state.floats.push({ x: keep.x, y: keep.y - 24, text: `小兵${keep.star}★进化!`, color: '#4ade80', size: 11, life: 0.9 });
        merged = true; break;
      }
    }
  }
}

function onEnemyKilled(e, opts) {
  state.gold += e.reward;
  spawnBurst(e.x, e.y, e.boss ? 24 : 7, e.color);
  if (opts && opts.weapon && opts.weapon.defId === 'w_necro') {
    const star = opts.weapon.star >= 3 ? 2 : 1;
    const bonus = opts.weapon.mods.includes('B') ? 1.4 : 1.0;
    spawnSummon(e.x, e.y, star, bonus, opts.owner || 1);
    if (opts.weapon.mods.includes('A') && Math.random() < 0.45) spawnSummon(e.x + 12, e.y, 1, bonus, opts.owner || 1);
  }
  if (e._hadReaction) {
    const targets = state.enemies.filter(o => o.hp > 0 && o.uid !== e.uid && Math.hypot(o.x - e.x, o.y - e.y) < 110).slice(0, 2);
    for (const o of targets) {
      if (e.burnT > 0) { o.burnDps = Math.max(o.burnDps, 25); o.burnT = 2.5; }
      if (e.slowT > 0) { o.slow = Math.max(o.slow, 0.35); o.slowT = 2.5; }
    }
  }
  if (state.supplierGoldThisWave < 2 && getBoardUnits().some(b => !b.unit.dead && b.unit.defId === 'u_supplier')) {
    state.killCounterForSupplier++;
    if (state.killCounterForSupplier >= 16) {
      state.killCounterForSupplier = 0; state.supplierGoldThisWave++; state.gold += 1;
      recordStatGold('u_supplier', isCoop() ? coop.playerId : 1, 1);
      state.floats.push({ x: e.x, y: e.y - 16, text: '+1金', color: '#fbbf24', size: 11, life: 0.8 });
    }
  }
  if (e.split) {
    for (let i = 0; i < 3; i++) {
      state.enemies.push({
        uid: nextUid(), kind: 'swarm', wp: e.wp, x: e.x + (Math.random()-0.5)*18, y: e.y + (Math.random()-0.5)*18,
        hp: e.maxHp * 0.25, maxHp: e.maxHp * 0.25, atk: e.atk * 0.5, atkCd: 0, atkRange: 38,
        shield: 0, armor: 0, speed: 1.25, radius: 9, color: '#f0abfc', reward: 0, blockedBy: null,
        slow: 0, slowT: 0, stunT: 0, burnDps: 0, burnT: 0, vuln: 0, vulnT: 0, shockT: 0, shred: 0, shredT: 0,
      });
    }
  }
}

function damageUnit(entry, rawAtk) {
  const u = entry.unit;
  if (u.dead) return;
  if (SPECIAL_TILES[`${entry.c},${entry.r}`] === 'invuln') {
    state.floats.push({ x: entry.x, y: entry.y - 26, text: '无敌', color: '#fde047', size: 10, life: 0.45 });
    return;
  }
  const stats = getUnitStats(entry);
  const dmg = Math.max(1, rawAtk * (1 - stats.unitArmor));
  u.hp -= dmg;
  u.hitFlash = 0.14;
  u.hitsTaken = (u.hitsTaken || 0) + 1;
  if (UNIT_MAP[u.defId].role === 'melee' && UNIT_MAP[u.defId].traits.includes('重装') && u.hitsTaken % 5 === 0) {
    spawnRing(entry.x, entry.y, 75, '#cd7f32');
    state.floats.push({ x: entry.x, y: entry.y - 30, text: '棘甲反震!', color: '#fbbf24', size: 10, life: 0.65 });
    for (const e of state.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - entry.x, e.y - entry.y) < 75) {
        e.shred = Math.max(e.shred, 0.2); e.shredT = 3; applyKnockback(e, 24);
        dealDamage(e, 55, { owner: entry.owner || 1, isFx: true });
      }
    }
  }
  state.floats.push({ x: entry.x + (Math.random()-0.5)*10, y: entry.y - 26, text: `-${Math.round(dmg)}`, color: '#f87171', size: 10, life: 0.55 });
  spawnBurst(entry.x, entry.y, 3, '#ef4444');
  if (u.hp <= 0) {
    u.hp = 0; u.dead = true;
    spawnRing(entry.x, entry.y, 36, '#ef4444');
    showToast(`${UNIT_MAP[u.defId].name} 阵亡！本波结束自动复活`);
  }
}

function applyKnockback(enemy, dist) {
  if (enemy.boss) dist *= 0.15;
  if (enemy.blockedBy) return;
  const cur = WAYPOINTS[Math.min(enemy.wp, WAYPOINTS.length - 1)];
  const dx = cur.x - enemy.x, dy = cur.y - enemy.y, d = Math.hypot(dx, dy);
  if (d > 2) { enemy.x += (dx/d)*Math.min(dist,d); enemy.y += (dy/d)*Math.min(dist,d); }
}

function fireWeapon(entry, stats, target, dmgScale = 1) {
  const { unit } = entry;
  const w = unit.weapon, wdef = stats.wdef;
  unit.angle = Math.atan2(target.y - entry.y, target.x - entry.x);
  unit.recoil = 5;
  unit.shotCount++;
  if (unit.lastTargetUid === target.uid) unit.spinStacks = Math.min(12, unit.spinStacks + 1);
  else { unit.spinStacks = Math.floor(unit.spinStacks / 2); unit.lastTargetUid = target.uid; }

  const forceCrit = (stats.udef.id === 'u_militia' && unit.shotCount % 5 === 0);
  const dmgBase = stats.dmg * dmgScale;
  const commonOpts = { owner: entry.owner || 1, shooter: unit, stats, weapon: w, critChance: stats.critChance, critMult: stats.critMult, armorPen: stats.armorPen, forceCrit };

  if (wdef.type === 'summoner') {
    const cnt = w && w.star >= 3 ? 2 : 1;
    const bonus = w && w.mods.includes('B') ? 1.45 : 1.0;
    const nearWp = WAYPOINTS.reduce((best, p) => Math.hypot(p.x - entry.x, p.y - entry.y) < Math.hypot(best.x - entry.x, best.y - entry.y) ? p : best, WAYPOINTS[0]);
    for (let i = 0; i < cnt; i++) {
      spawnSummon(nearWp.x + (Math.random()-0.5)*16, nearWp.y + (Math.random()-0.5)*16, w && w.star >= 3 ? 2 : 1, bonus, entry.owner || 1);
    }
    spawnRing(nearWp.x, nearWp.y, 32, '#4ade80');
    return;
  }

  if (wdef.traits.includes('机枪') && unit.shotCount % 30 === 0) {
    state.floats.push({ x: entry.x, y: entry.y - 32, text: '过热齐射!', color: '#fb923c', size: 11, life: 0.7 });
    for (let k = -3; k <= 3; k++) {
      const a = unit.angle + k * 0.14;
      state.projectiles.push({ x: entry.x, y: entry.y, vx: Math.cos(a)*500, vy: Math.sin(a)*500, dmg: dmgBase * 1.4, flameInfused: true, color: '#fb923c', life: 0.7, hit: new Set(), weapon: w, opts: { ...commonOpts, isFx: true } });
    }
  }

  const mx = entry.x + Math.cos(unit.angle) * 20, my = entry.y + Math.sin(unit.angle) * 20;
  spawnBurst(mx, my, 3, wdef.color);
  if (['w_bolt_sniper','w_dmr','w_em_sniper','w_railgun'].includes(wdef.id)) {
    state.beams.push({ x1: mx, y1: my, x2: target.x, y2: target.y, color: wdef.id === 'w_railgun' ? '#fde047' : wdef.color, width: wdef.id === 'w_railgun' ? 7 : 3, life: wdef.id === 'w_railgun' ? 0.28 : 0.16, kind: wdef.id === 'w_railgun' ? 'rail' : wdef.id === 'w_em_sniper' ? 'electric' : 'tracer' });
  }

  if (wdef.type === 'beam') {
    target.slow = Math.max(target.slow, 0.4); target.slowT = 1.6;
    dealDamage(target, dmgBase, commonOpts);
    state.beams.push({ x1: entry.x, y1: entry.y, x2: target.x, y2: target.y, color: '#67e8f9', width: 4, life: 0.14 });
    return;
  }
  if (wdef.type === 'chain') {
    const visited = new Set([target.uid]);
    let cur = target, lx = entry.x, ly = entry.y;
    for (let i = 0; i < (wdef.chains || 4) && cur; i++) {
      state.beams.push({ x1: lx, y1: ly, x2: cur.x, y2: cur.y, color: '#22d3ee', width: 3.5, life: 0.22, kind: 'lightning' });
      cur.shockT = 2; dealDamage(cur, dmgBase * Math.pow(0.88, i), commonOpts);
      lx = cur.x; ly = cur.y;
      let next = null, nd = 135;
      for (const o of state.enemies) if (o.hp > 0 && !visited.has(o.uid)) { const d = Math.hypot(o.x - cur.x, o.y - cur.y); if (d < nd) { nd = d; next = o; } }
      if (next) visited.add(next.uid); cur = next;
    }
    return;
  }
  if (wdef.type === 'laser') {
    const isSplit = !!(w && w.mods && w.mods.includes('B'));
    const lockBonus = (unit.lastTargetUid === target.uid && unit.spinStacks >= 3) ? target.hp * 0.05 : 0;
    state.beams.push({ x1: target.x, y1: 0, x2: target.x, y2: target.y, color: '#fde047', width: 12, life: 0.3, kind: 'satellite' });
    spawnRing(target.x, target.y, 44, '#fde047');
    state.floats.push({ x: target.x, y: target.y - 36, text: lockBonus > 0 ? '主·锁定' : '主', color: '#fde047', size: 11, life: 0.38 });
    dealDamage(target, dmgBase + lockBonus, { ...commonOpts, trueDmg: true });
    if (isSplit) {
      const subs = state.enemies.filter(o => o.hp > 0 && o.uid !== target.uid).slice(0, 2);
      subs.forEach((st, i) => {
        state.beams.push({ x1: target.x, y1: target.y - 45, x2: st.x, y2: st.y, color: '#67e8f9', width: 6, life: 0.28, kind: 'satellite_sub' });
        spawnRing(st.x, st.y, 32, '#67e8f9');
        state.floats.push({ x: st.x, y: st.y - 28, text: `裂${i+1}`, color: '#67e8f9', size: 10, life: 0.42 });
        dealDamage(st, dmgBase * 0.65, { ...commonOpts, trueDmg: true });
      });
    }
    if (w && w.star >= 3 && unit.shotCount % 6 === 0) {
      spawnRing(target.x, target.y, 130, '#ef4444');
      spawnRing(target.x, target.y, 90, '#fde047');
      spawnBurst(target.x, target.y, 26, '#fb923c');
      state.floats.push({ x: target.x, y: target.y - 52, text: '天基核爆!', color: '#ef4444', size: 15, life: 0.9 });
      for (const o of state.enemies) {
        if (o.hp > 0 && Math.hypot(o.x - target.x, o.y - target.y) < 130) {
          dealDamage(o, dmgBase * 3.2, { ...commonOpts, trueDmg: true, isFx: true });
        }
      }
    }
    return;
  }
  if (wdef.type === 'flame') {
    for (let i = 0; i < 8; i++) {
      const spread = (Math.random() - 0.5) * 0.56;
      const a = unit.angle + spread;
      const spd = 140 + Math.random() * 140;
      const col = i < 2 ? '#fef08a' : i < 5 ? '#fb923c' : i < 7 ? '#ef4444' : '#64748b';
      state.particles.push({ x: mx, y: my, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: i < 2 ? 4 : i < 5 ? 6 : 5, color: col, life: 0.22 + Math.random() * 0.16, flame: true });
    }
    for (const o of state.enemies) {
      if (o.hp > 0 && Math.hypot(o.x - entry.x, o.y - entry.y) <= stats.rangePx) {
        o.burnDps = Math.max(o.burnDps, dmgBase * 0.6); o.burnT = 2.5;
        dealDamage(o, dmgBase, commonOpts);
      }
    }
    return;
  }
  if (wdef.type === 'mortar') {
    state.projectiles.push({ x: entry.x, y: entry.y, startX: entry.x, startY: entry.y, tx: target.x, ty: target.y, t: 0, duration: Math.max(0.35, Math.hypot(target.x - entry.x, target.y - entry.y) / 380), type: 'mortar', dmg: dmgBase, splash: stats.splashPx, color: wdef.color, weapon: w, opts: commonOpts });
    return;
  }
  if (wdef.type === 'rocket') {
    const cnt = (wdef.rockets || 3) + (w && w.mods.includes('A') ? 2 : 0);
    for (let i = 0; i < cnt; i++) {
      const a = unit.angle + (Math.random() - 0.5) * 0.8;
      state.projectiles.push({ x: entry.x, y: entry.y, vx: Math.cos(a)*140, vy: Math.sin(a)*140, targetUid: target.uid, homing: true, speed: wdef.speed, dmg: dmgBase, splash: stats.splashPx, color: wdef.color, life: 3, weapon: w, opts: commonOpts });
    }
    return;
  }
  if (wdef.type === 'orb') {
    state.projectiles.push({ x: entry.x, y: entry.y, vx: Math.cos(unit.angle)*wdef.speed, vy: Math.sin(unit.angle)*wdef.speed, type: 'orb', dmg: dmgBase, splash: stats.splashPx, color: wdef.color, life: 2.6, pull: w && w.mods.includes('B'), hitTick: 0, weapon: w, opts: commonOpts });
    return;
  }

  for (let p = 0; p < stats.pellets; p++) {
    const off = stats.pellets > 1 ? (p - (stats.pellets - 1) / 2) * ((wdef.spread || 0.35) / stats.pellets) : 0;
    const a = unit.angle + off;
    const demoSplash = (stats.udef.id === 'u_demo' && unit.shotCount % 3 === 0) ? 54 : stats.splashPx;
    state.projectiles.push({ x: mx, y: my, vx: Math.cos(a)*wdef.speed, vy: Math.sin(a)*wdef.speed, dmg: dmgBase, splash: demoSplash, pierce: stats.pierce, bounces: stats.bounceCount || 0, splitOnHit: !!stats.splitOnHit, knockback: stats.knockback, color: wdef.color, life: 1.5, hit: new Set(), weapon: w, opts: commonOpts, slowOnHit: stats.slowOnHit });
  }
}

// ===============================
// 战斗主更新（含阻挡 & 敌人攻击）
// ===============================
function update(dt) {
  if (state.phase === 'end') return;
  for (const pt of state.particles) { pt.x += (pt.vx || 0) * dt; pt.y += (pt.vy || 0) * dt; pt.life -= dt; }
  state.particles = state.particles.filter(pt => pt.life > 0);
  if (state.phase === 'prep') {
    if (state.autoWave && !state.pendingHexPick && !state.pendingModQueue.length) {
      state.autoWaveTimer -= dt;
      if (state.autoWaveTimer <= 0) startWave();
    }
    return;
  }
  if (state.phase !== 'battle') return;
  if (isCoopClient()) return; // 联机P2仅渲染房主权威快照

  const simDt = dt * state.speed;
  state.waveTime += simDt;

  if (state.spawnQueue.length > 0) {
    state.spawnTimer -= simDt;
    if (state.spawnTimer <= 0) {
      const e = state.spawnQueue.shift();
      state.enemies.push(e);
      state.spawnTimer = e.delay || 0.5;
    }
  }

  const boardUnits = getBattleUnits();

  // 计算近战阻挡分配
  const blockCounts = {};
  for (const e of state.enemies) {
    if (e.blockedBy) {
      const holder = boardUnits.find(b => b.unit.uid === e.blockedBy);
      if (!holder || Math.hypot(holder.x - e.x, holder.y - e.y) > 46) e.blockedBy = null;
      else blockCounts[e.blockedBy] = (blockCounts[e.blockedBy] || 0) + 1;
    }
  }
  for (const e of state.enemies) {
    if (e.hp <= 0 || e.blockedBy || e.stealth) continue;
    for (const b of boardUnits) {
      const def = UNIT_MAP[b.unit.defId];
      if (def.role !== 'melee') continue;
      const maxBlock = def.block + (SPECIAL_TILES[`${b.c},${b.r}`] === 'block' ? 10 : 0) + (b.unit.star >= 3 ? 2 : b.unit.star >= 2 ? 1 : 0);
      if ((blockCounts[b.unit.uid] || 0) >= maxBlock) continue;
      if (Math.hypot(b.x - e.x, b.y - e.y) <= 34) {
        e.blockedBy = b.unit.uid;
        blockCounts[b.unit.uid] = (blockCounts[b.unit.uid] || 0) + 1;
        break;
      }
    }
  }

  for (const e of state.enemies) e.invulnProtected = false;
  for (const e of state.enemies) {
    if (e.hp > 0 && e.elite === 'invuln') {
      for (const o of state.enemies) {
        if (o.hp > 0 && o.uid !== e.uid && Math.hypot(o.x - e.x, o.y - e.y) < 120) o.invulnProtected = true;
      }
    }
  }

  // 更新敌人（移动 + 优先攻击近战，无近战则打其他角色）
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    if (e.burnT > 0) { e.burnT -= simDt; dealDamage(e, e.burnDps * simDt, { dot: true }); if (e.hp <= 0) continue; }
    if (e.slowT > 0) e.slowT -= simDt; else e.slow = 0;
    if (e.vulnT > 0) e.vulnT -= simDt; else e.vuln = 0;
    if (e.shredT > 0) e.shredT -= simDt; else e.shred = 0;
    if (e.shockT > 0) e.shockT -= simDt;
    if (e.focusMarkT > 0) e.focusMarkT -= simDt;
    if (e._reactCd > 0) e._reactCd -= simDt;
    if (e.stunT > 0) { e.stunT -= simDt; continue; }

    // 敌人索敌攻击（优先近战）
    e.atkCd -= simDt;
    let atkTarget = null;
    if (e.blockedBy) atkTarget = boardUnits.find(b => b.unit.uid === e.blockedBy) || null;
    if (!atkTarget) {
      let bestMelee = null, bestOther = null, dM = 1e9, dO = 1e9;
      for (const b of boardUnits) {
        const d = Math.hypot(b.x - e.x, b.y - e.y);
        const role = UNIT_MAP[b.unit.defId].role;
        if (role === 'melee' && d <= 48 && d < dM) { dM = d; bestMelee = b; }
        else if (d <= Math.max(e.atkRange, 64) && d < dO) { dO = d; bestOther = b; }
      }
      atkTarget = bestMelee || bestOther;
    }
    if (atkTarget && e.atkCd <= 0) {
      e.atkCd = 1.15;
      damageUnit(atkTarget, e.atk);
    }

    if (e.elite === 'freeze') {
      e.eliteCd -= simDt;
      if (e.eliteCd <= 0) {
        e.eliteCd = 4.5;
        spawnRing(e.x, e.y, 130, '#67e8f9');
        for (const b of boardUnits) {
          if (Math.hypot(b.x - e.x, b.y - e.y) < 130) {
            b.unit.frozenTimer = Math.max(b.unit.frozenTimer || 0, 2.2);
            state.floats.push({ x: b.x, y: b.y - 26, text: '冰封!', color: '#67e8f9', size: 10, life: 0.6 });
          }
        }
      }
    }

    // 被阻挡时原地接战不前进
    if (e.blockedBy) continue;

    // 医疗无人机
    if (e.healer) {
      e.healCd -= simDt;
      if (e.healCd <= 0) {
        e.healCd = 2.6;
        for (const o of state.enemies) if (o.hp > 0 && Math.hypot(o.x - e.x, o.y - e.y) < 110) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.08);
        spawnRing(e.x, e.y, 48, '#4ade80');
      }
    }

    const spd = e.speed * 64 * (1 - Math.min(0.65, e.slow)) * simDt;
    const laneWps = WAYPOINTS_LIST[e.lane || 0] || WAYPOINTS_LIST[0];
    const nextIdx = e.wp + 1;
    if (nextIdx >= laneWps.length) {
      e.hp = 0;
      state.hp = Math.max(0, state.hp - (e.boss ? 5 : 1));
      state.waveLeaked += 1;
      if (state.hp <= 0) {
        state.ended = true; state.phase = 'end';
        document.getElementById('end-title').textContent = '防线失守';
        document.getElementById('end-desc').textContent = `坚持到第 ${state.wave} 波。强化近战阻挡与配枪再来挑战！`;
        document.getElementById('end-modal').classList.remove('hidden');
        renderAll(); return;
      }
      continue;
    }
    const tw = laneWps[nextIdx];
    const dx = tw.x - e.x, dy = tw.y - e.y, d = Math.hypot(dx, dy);
    if (d <= spd) { e.x = tw.x; e.y = tw.y; e.wp = nextIdx; }
    else { e.x += (dx / d) * spd; e.y += (dy / d) * spd; }
  }

  // 地雷
  for (const m of state.mines) {
    if (!m.armed) continue;
    for (const e of state.enemies) {
      if (e.hp > 0 && Math.hypot(e.x - m.x, e.y - m.y) < 28) {
        m.armed = false; spawnRing(m.x, m.y, m.radius, '#f97316'); spawnBurst(m.x, m.y, 12, '#fbbf24');
        for (const o of state.enemies) if (o.hp > 0 && Math.hypot(o.x - m.x, o.y - m.y) < m.radius) { o.shred = 0.25; o.shredT = 4; dealDamage(o, m.dmg, { armorPen: 0.3 }); }
        break;
      }
    }
  }

  // 角色行动（攻击 / 辅助光环治疗）
  for (const entry of boardUnits) {
    const u = entry.unit;
    u.recoil = Math.max(0, u.recoil - simDt * 30);
    if (u.hitFlash > 0) u.hitFlash -= simDt;
    if (u.overclockTimer > 0) u.overclockTimer -= simDt;
    if (u.boostTimer > 0) u.boostTimer -= simDt;
    if (u.frozenTimer > 0) { u.frozenTimer -= simDt; continue; }
    u.skillTimer += simDt;

    const udef = UNIT_MAP[u.defId];
    if (state.fusedMech) continue;
    // 辅助/指挥周期治疗附近友军
    if (udef.role === 'support' && u.skillTimer >= 2.2) {
      u.skillTimer = 0;
      const healR = udef.id === 'u_commander' ? 2000 : 140;
      const healAmt = 26 * Math.pow(1.4, u.star - 1);
      for (const o of boardUnits) {
        if (o.unit.hp < o.unit.maxHp && Math.hypot(o.x - entry.x, o.y - entry.y) <= healR) {
          const actual = Math.min(healAmt, o.unit.maxHp - o.unit.hp);
          o.unit.hp += actual;
          recordStatHeal(u, entry.owner || 1, actual);
        }
      }
      if (u.defId === 'u_radar') {
        spawnRing(entry.x, entry.y, 240, '#22d3ee');
        for (const e of state.enemies) if (e.hp > 0) { e.stealth = false; e.vuln = 0.15; e.vulnT = 4; }
      }
      if (u.defId === 'u_instructor') {
        spawnRing(entry.x, entry.y, 2 * TILE, '#a78bfa');
        for (const o of boardUnits) if (Math.hypot(o.x - entry.x, o.y - entry.y) <= 2 * TILE) o.unit.boostTimer = 4;
      }
    }
    if (u.defId === 'u_specops' && u.skillTimer >= 10) { u.skillTimer = 0; u.overclockTimer = 5; }

    // 攻击（辅助角色仅微弱自卫攻击，主职责为光环/治疗）
    const stats = getUnitStats(entry);
    u.cd -= simDt;
    if (u.cd <= 0 && (udef.role !== 'support' || u.defId === 'u_radar' || u.defId === 'u_commander')) {
      const target = findTarget(entry, stats);
      if (target) {
        u.cd = 1 / Math.max(0.2, stats.rate);
        fireWeapon(entry, stats, target, udef.role === 'support' ? 0.6 : 1);
        if (stats.udef.doubleShot || (hasHex('h_double') && stats.udef.cost >= 4 && udef.role !== 'support')) {
          fireWeapon(entry, stats, target, stats.udef.doubleShot ? 0.7 : 0.6);
        }
      }
    }
  }

  // 召唤小兵行走与战斗
  for (const m of state.summons) {
    if (m.hp <= 0) continue;
    const target = state.enemies.find(e => e.hp > 0 && Math.hypot(e.x - m.x, e.y - m.y) < m.range);
    if (target) {
      m.cd -= simDt;
      if (m.cd <= 0) {
        m.cd = m.star === 3 ? 0.45 : 0.75;
        const a = Math.atan2(target.y - m.y, target.x - m.x);
        state.projectiles.push({ x: m.x, y: m.y, vx: Math.cos(a)*500, vy: Math.sin(a)*500, dmg: m.dmg, color: m.star === 3 ? '#fbbf24' : '#4ade80', life: 0.6, hit: new Set(), opts: { owner: m.owner, isFx: true } });
      }
    } else {
      const lead = state.enemies.find(e => e.hp > 0);
      if (lead) {
        const d = Math.hypot(lead.x - m.x, lead.y - m.y);
        if (d > 24) { m.x += ((lead.x - m.x)/d)*m.speed*simDt; m.y += ((lead.y - m.y)/d)*m.speed*simDt; }
      }
    }
  }
  state.summons = state.summons.filter(m => m.hp > 0);

  // 融合机甲巡逻行走、转身朝向敌人、20阻挡、无限弹射 + 每秒存在增伤1%
  if (state.fusedMech && state.fusedMech.hp > 0) {
    const fm = state.fusedMech;
    fm.animT += simDt;
    if (fm.animT >= 0.28) { fm.animT = 0; fm.frame = 1 - fm.frame; }
    const target = state.enemies.find(e => e.hp > 0);
    if (target) {
      fm.facing = target.x >= fm.x ? 1 : -1;
      const d = Math.hypot(target.x - fm.x, target.y - fm.y);
      if (d > 75) { fm.x += ((target.x - fm.x)/d)*42*simDt; fm.y += ((target.y - fm.y)/d)*42*simDt; }
      let blocked = 0;
      for (const e of state.enemies) {
        if (e.hp > 0 && blocked < fm.block && Math.hypot(e.x - fm.x, e.y - fm.y) < 52) {
          e.blockedBy = -999; blocked++;
        }
      }
      fm.cd -= simDt;
      if (fm.cd <= 0 && d < 320) {
        fm.cd = 1 / fm.rate;
        const a = Math.atan2(target.y - fm.y, target.x - fm.x);
        state.projectiles.push({
          x: fm.x, y: fm.y, vx: Math.cos(a)*540, vy: Math.sin(a)*540,
          dmg: fm.dmg, bounces: 99, flightTime: 0, growthPerSec: 0.01,
          color: fm.tier === 3 ? '#fbbf24' : '#38bdf8', life: 4.5, hit: new Set(),
          opts: { owner: 1, isCombo: true },
        });
      }
    }
  }

  // 自动炮塔
  for (const tur of state.turrets) {
    tur.cd -= simDt;
    if (tur.cd <= 0) {
      const t = state.enemies.find(e => e.hp > 0 && Math.hypot(e.x - tur.x, e.y - tur.y) < 190);
      if (t) {
        tur.cd = 0.45;
        const a = Math.atan2(t.y - tur.y, t.x - tur.x);
        state.projectiles.push({ x: tur.x, y: tur.y, vx: Math.cos(a)*480, vy: Math.sin(a)*480, dmg: 24 + state.wave * 5, color: '#38bdf8', life: 0.7, hit: new Set() });
      }
    }
  }

  // 投射物更新
  for (const p of state.projectiles) {
    p.life = (p.life ?? 1) - simDt;
    if (p.type === 'mortar') {
      p.t += simDt / p.duration;
      const cl = Math.min(1, p.t);
      p.x = p.startX + (p.tx - p.startX) * cl;
      p.y = p.startY + (p.ty - p.startY) * cl;
      if (p.t >= 1) {
        p.life = 0; spawnRing(p.tx, p.ty, p.splash, '#ef4444'); spawnBurst(p.tx, p.ty, 12, '#f97316');
        for (const e of state.enemies) {
          if (e.hp > 0 && !e.boss && !e.blockedBy) {
            const dd = Math.hypot(p.tx - e.x, p.ty - e.y);
            if (dd < p.splash * 1.25 && dd > 8) { e.x += ((p.tx - e.x)/dd)*22; e.y += ((p.ty - e.y)/dd)*22; }
          }
          if (e.hp > 0 && Math.hypot(e.x - p.tx, e.y - p.ty) < p.splash) dealDamage(e, p.dmg, { ...(p.opts || {}), isAoe: true });
        }
      }
      continue;
    }
    if (p.type === 'orb') {
      p.x += p.vx * simDt; p.y += p.vy * simDt;
    if (p.growthPerSec) { p.flightTime = (p.flightTime || 0) + simDt; } p.hitTick -= simDt;
      if (p.hitTick <= 0) { p.hitTick = 0.25; for (const e of state.enemies) if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < p.splash) dealDamage(e, p.dmg * 0.5, { ...(p.opts || {}), isAoe: true }); }
      continue;
    }
    if (p.homing) {
      let t = state.enemies.find(e => e.uid === p.targetUid && e.hp > 0) || state.enemies.find(e => e.hp > 0);
      if (t) { const a = Math.atan2(t.y - p.y, t.x - p.x); p.vx = Math.cos(a)*p.speed; p.vy = Math.sin(a)*p.speed; }
      p.x += p.vx * simDt; p.y += p.vy * simDt;
    if (p.growthPerSec) { p.flightTime = (p.flightTime || 0) + simDt; }
      if (t && Math.hypot(t.x - p.x, t.y - p.y) < t.radius + 10) {
        p.life = 0; spawnRing(p.x, p.y, p.splash || 50, p.color);
        for (const e of state.enemies) if (e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < (p.splash || 50)) dealDamage(e, p.dmg, { ...(p.opts || {}), isAoe: true });
      }
      continue;
    }
    p.x += p.vx * simDt; p.y += p.vy * simDt;
    if (p.growthPerSec) { p.flightTime = (p.flightTime || 0) + simDt; }
    // 火箭尾烟像素粒
    if (p.homing && Math.random() < 0.85) {
      state.particles.push({ x: p.x, y: p.y, vx: (Math.random()-0.5)*16, vy: (Math.random()-0.5)*16, r: 4, color: Math.random() < 0.35 ? '#fb923c' : '#cbd5e1', life: 0.3 });
    }
    if (p.type === 'mortar' && Math.random() < 0.6) {
      const arc = Math.sin(Math.min(1, p.t) * Math.PI) * 50;
      state.particles.push({ x: p.x, y: p.y - arc, vx: (Math.random()-0.5)*14, vy: -8, r: 3, color: '#fbbf24', life: 0.25 });
    }
    // 穿火附魔：子弹穿过燃烧地带变为火焰弹
    if (!p.flameInfused && state.zones.length) {
      for (const z of state.zones) {
        if (Math.hypot(p.x - z.x, p.y - z.y) < z.radius) {
          p.flameInfused = true; p.color = '#fb923c';
          break;
        }
      }
    }
    for (const e of state.enemies) {
      if (e.hp <= 0 || p.hit.has(e.uid)) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) < e.radius + 7) {
        p.hit.add(e.uid);
        if (p.flameInfused) {
          e.burnDps = Math.max(e.burnDps, p.dmg * 0.35); e.burnT = Math.max(e.burnT, 2.5);
          state.floats.push({ x: e.x, y: e.y - e.radius - 8, text: '燃弹!', color: '#fb923c', size: 9, life: 0.4 });
        }
        if (p.knockback) applyKnockback(e, p.knockback);
        if (p.slowOnHit) { e.slow = Math.max(e.slow, p.slowOnHit); e.slowT = 1.2; }
        const flightMult = p.growthPerSec ? (1 + (p.flightTime || 0) * p.growthPerSec) : 1;
        if (p.splash > 0) {
          spawnRing(p.x, p.y, p.splash, '#fb923c');
          for (const o of state.enemies) if (o.hp > 0 && Math.hypot(o.x - p.x, o.y - p.y) < p.splash) dealDamage(o, p.dmg * 0.7 * flightMult, { ...(p.opts || {}), isAoe: true });
        } else {
          dealDamage(e, p.dmg * flightMult, p.opts || {});
        }
        if (p.splitOnHit && !p.isSplitChild) {
          for (let k = 0; k < 4; k++) {
            const ang = (Math.PI * 2 * k) / 4 + Math.random() * 0.4;
            state.projectiles.push({
              x: e.x, y: e.y, vx: Math.cos(ang) * 440, vy: Math.sin(ang) * 440,
              dmg: p.dmg * 0.35, pierce: 0, isSplitChild: true, color: '#fb923c', life: 0.48,
              hit: new Set([e.uid]), weapon: p.weapon, opts: p.opts,
            });
          }
        }
        // 弹射棱镜台弹射
        if ((p.bounces || 0) > 0) {
          const next = state.enemies.find(o => o.hp > 0 && !p.hit.has(o.uid) && Math.hypot(o.x - e.x, o.y - e.y) < 160);
          if (next) {
            const ang = Math.atan2(next.y - p.y, next.x - p.x);
            const spd = Math.hypot(p.vx, p.vy) || 560;
            p.vx = Math.cos(ang) * spd; p.vy = Math.sin(ang) * spd;
            p.bounces--;
            state.beams.push({ x1: e.x, y1: e.y, x2: next.x, y2: next.y, color: '#c084fc', width: 2, life: 0.14 });
            break;
          }
        }
        if ((p.pierce || 0) <= 0) { p.life = 0; break; }
        p.pierce--;
      }
    }
  }
  state.projectiles = state.projectiles.filter(p => p.life > 0 && p.x > -40 && p.x < canvas.width + 40 && p.y > -40 && p.y < canvas.height + 40);
  state.enemies = state.enemies.filter(e => e.hp > 0);
  for (const b of state.beams) b.life -= simDt;
  state.beams = state.beams.filter(b => b.life > 0);
  for (const f of state.floats) { f.y -= 24 * simDt; f.life -= simDt; }
  state.floats = state.floats.filter(f => f.life > 0);

  if (!state.spawnQueue.length && !state.enemies.length) { finishWave(); return; }

  // 房主每 ~0.07s 广播一次权威快照给 P2
  if (isCoop() && coop.playerId === 1) {
    coop.snapTimer += dt;
    if (coop.snapTimer >= 0.07) {
      coop.snapTimer = 0;
      const unitsSnap = {};
      for (const b of getAllRenderUnits()) {
        unitsSnap[b.key] = { hp: b.unit.hp, maxHp: b.unit.maxHp, dead: b.unit.dead, angle: b.unit.angle, hf: b.unit.hitFlash };
      }
      coop.ws.send(JSON.stringify({
        type: 'battle_snap',
        snap: {
          wave: state.wave, hp: state.hp,
          enemies: state.enemies.map(e => ({ uid: e.uid, kind: e.kind, boss: e.boss, bossWave: e.bossWave, x: Math.round(e.x), y: Math.round(e.y), hp: e.hp, maxHp: e.maxHp, radius: e.radius, color: e.color, stealth: e.stealth, heavy: e.heavy, burnT: e.burnT, stunT: e.stunT })),
          projectiles: state.projectiles.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), type: p.type, color: p.color, t: p.t, tx: p.tx, ty: p.ty })),
          beams: state.beams, mines: state.mines, turrets: state.turrets, floats: state.floats,
          units: unitsSnap, stats: state.stats,
        },
      }));
    }
  }
}

function spawnBurst(x, y, n, color) {
  if (state.particles.length > 260) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = 35 + Math.random() * 110;
    state.particles.push({ x, y, vx: Math.cos(a)*s, vy: Math.sin(a)*s, r: 2 + Math.random()*2.5, color, life: 0.24 + Math.random()*0.18 });
  }
}
function spawnRing(x, y, r, color) {
  state.particles.push({ kind: 'ring', x, y, r, maxR: r, color, life: 0.25, maxLife: 0.25, vx: 0, vy: 0 });
}

// ===============================
// 渲染（硬核像素战场 + 等级闪彩光效）
// ===============================
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const now = performance.now();

  // 20×7 战场格子
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = c * TILE, y = r * TILE;
      const isPath = PATH_SET.has(`${c},${r}`);
      ctx.fillStyle = isPath ? '#1d2430' : ((c + r) % 2 === 0 ? '#0e141c' : '#0b1017');
      ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = isPath ? 'rgba(246,196,54,0.14)' : 'rgba(148,163,184,0.08)';
      ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
      if (isPath) {
        ctx.fillStyle = 'rgba(246,196,54,0.05)';
        ctx.fillRect(x + 6, y + 6, TILE - 12, TILE - 12);
      }
      // 障碍物掩体（像素岩堡，阻挡放置与直线视野）
      const k = `${c},${r}`;
      if (OBSTACLES.has(k)) {
        ctx.fillStyle = '#252c36'; ctx.fillRect(x + 4, y + 4, TILE - 8, TILE - 8);
        ctx.fillStyle = '#3b4554'; ctx.fillRect(x + 6, y + 6, TILE - 12, TILE - 18);
        ctx.fillStyle = '#536275'; ctx.fillRect(x + 8, y + 8, TILE - 16, 6);
        ctx.strokeStyle = '#090c12'; ctx.lineWidth = 2; ctx.strokeRect(x + 4, y + 4, TILE - 8, TILE - 8);
        ctx.fillStyle = '#f6c436'; ctx.font = 'bold 9px Consolas, monospace'; ctx.textAlign = 'center';
        ctx.fillText('掩体', x + TILE / 2, y + TILE - 10);
      }
      // 特殊战术地块
      const sp = SPECIAL_TILES[k];
      if (sp) {
        const td = TILE_TYPES[sp];
        ctx.save();
        ctx.strokeStyle = td.color;
        ctx.lineWidth = 2;
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        ctx.fillRect(x + 3, y + 3, TILE - 6, TILE - 6);
        ctx.strokeRect(x + 3, y + 3, TILE - 6, TILE - 6);
        ctx.fillStyle = td.color;
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(td.short, x + TILE / 2, y + 14);
        ctx.restore();
      }
    }
  }

  // 多路路径流光线 & 出兵口/唯一终点标记
  ctx.save();
  ctx.strokeStyle = 'rgba(246,196,54,0.28)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 8]);
  ctx.lineDashOffset = -now / 40;
  for (const wps of WAYPOINTS_LIST) {
    ctx.beginPath();
    wps.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
  }
  ctx.restore();

  ctx.font = 'bold 11px Consolas, monospace';
  ctx.textAlign = 'center';
  WAYPOINTS_LIST.forEach((wps, idx) => {
    ctx.fillStyle = '#3ddc84';
    ctx.fillText(WAYPOINTS_LIST.length > 1 ? `IN-${idx + 1}` : 'IN', wps[0].x, wps[0].y + 4);
  });
  const basePt = WAYPOINTS_LIST[0][WAYPOINTS_LIST[0].length - 1];
  ctx.fillStyle = '#ef4444'; ctx.fillText('BASE', basePt.x, basePt.y + 4);

  // 合法放置高亮（选中或拖拽角色时）
  const activeUnitPick = (dragState && dragState.kind === 'unitBench')
    ? state.unitBench.find(u => u.uid === dragState.uid)
    : (dragState && dragState.kind === 'board')
      ? state.board[dragState.key]
      : (state.selected && state.selected.kind === 'unitBench')
        ? state.unitBench.find(u => u.uid === state.selected.uid)
        : null;

  if (activeUnitPick) {
    const def = UNIT_MAP[activeUnitPick.defId];
    const col = def.role === 'melee' ? 'rgba(239,68,68,0.2)' : 'rgba(56,189,248,0.18)';
    const stroke = def.role === 'melee' ? '#ef4444' : '#38bdf8';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (canPlaceUnitOnCell(activeUnitPick, c, r)) {
          ctx.fillStyle = col;
          ctx.fillRect(c * TILE + 2, r * TILE + 2, TILE - 4, TILE - 4);
          if (hoverCell && hoverCell.c === c && hoverCell.r === r) {
            ctx.strokeStyle = stroke; ctx.lineWidth = 2;
            ctx.strokeRect(c * TILE + 2, r * TILE + 2, TILE - 4, TILE - 4);
          }
        }
      }
    }
  } else if (hoverCell) {
    ctx.strokeStyle = 'rgba(246,196,54,0.6)'; ctx.lineWidth = 2;
    ctx.strokeRect(hoverCell.c * TILE + 1, hoverCell.r * TILE + 1, TILE - 2, TILE - 2);
  }

  // 射程圈（选中或悬停单位）
  const focusKey = (state.selected && state.selected.kind === 'board') ? state.selected.key
    : (hoverCell && state.board[`${hoverCell.c},${hoverCell.r}`]) ? `${hoverCell.c},${hoverCell.r}` : null;
  if (focusKey && state.board[focusKey]) {
    const [c, r] = focusKey.split(',').map(Number);
    const entry = { c, r, x: c*TILE + TILE/2, y: r*TILE + TILE/2, unit: state.board[focusKey] };
    const st = getUnitStats(entry);
    ctx.save();
    ctx.fillStyle = 'rgba(56,189,248,0.08)';
    ctx.strokeStyle = 'rgba(56,189,248,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(entry.x, entry.y, st.rangePx, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // 地雷
  for (const m of state.mines) {
    if (!m.armed) continue;
    ctx.fillStyle = '#f97316'; ctx.fillRect(m.x - 6, m.y - 6, 12, 12);
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2; ctx.strokeRect(m.x - 6, m.y - 6, 12, 12);
  }

  // 炮塔
  for (const tur of state.turrets) {
    ctx.fillStyle = '#334155'; ctx.fillRect(tur.x - 8, tur.y - 8, 16, 16);
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2; ctx.strokeRect(tur.x - 8, tur.y - 8, 16, 16);
  }

  for (const m of state.summons) {
    const sz = m.star === 3 ? 42 : m.star === 2 ? 32 : 24;
    drawSharpImg(loadSprite(`assets/summons/s_${m.star}.png`), m.x - sz / 2, m.y - sz / 2, sz);
    ctx.fillStyle = '#05070b'; ctx.fillRect(m.x - 12, m.y - sz / 2 - 5, 24, 3);
    ctx.fillStyle = '#4ade80'; ctx.fillRect(m.x - 12, m.y - sz / 2 - 5, 24 * (m.hp / m.maxHp), 3);
  }

  if (state.fusedMech && state.fusedMech.hp > 0) {
    const fm = state.fusedMech;
    const sz = fm.tier === 3 ? 116 : fm.tier === 2 ? 88 : 66;
    ctx.save();
    ctx.translate(fm.x, fm.y);
    ctx.scale(fm.facing, 1);
    drawSharpImg(loadSprite(`assets/mechs/mk${fm.tier}_f${fm.frame}.png`), -sz / 2, -sz / 2, sz);
    ctx.restore();
    ctx.fillStyle = '#f43f5e'; ctx.font = 'bold 11px Consolas, monospace'; ctx.textAlign = 'center';
    ctx.fillText(`Mk-${fm.tier === 3 ? 'III' : fm.tier === 2 ? 'II' : 'I'} 融合机甲`, fm.x, fm.y - sz / 2 - 6);
  }

  for (const entry of getAllRenderUnits()) {
    if (state.phase === 'battle' && state.fusedMech) continue;
    const { x, y, key, unit, owner, isMine } = entry;
    const udef = UNIT_MAP[unit.defId];
    const isSel = state.selected && state.selected.kind === 'board' && state.selected.key === key;
    const half = 24;

    ctx.save();
    if (unit.dead) ctx.globalAlpha = 0.32;

    if (unit.star === 3 && !unit.dead) {
      const hue = (now / 4) % 360;
      ctx.strokeStyle = `hsl(${hue}, 95%, 65%)`;
      ctx.lineWidth = 6;
      ctx.strokeRect(x - half - 3, y - half - 3, half * 2 + 6, half * 2 + 6);
    } else if (udef.cost === 5 && !unit.dead) {
      const hue = (now / 6) % 360;
      ctx.strokeStyle = `hsl(${hue}, 95%, 65%)`;
      ctx.lineWidth = 5;
      ctx.strokeRect(x - half - 2, y - half - 2, half * 2 + 4, half * 2 + 4);
    } else if (udef.cost === 4 && !unit.dead) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 260);
      ctx.strokeStyle = `rgba(192,132,252,${0.45 + 0.45 * pulse})`;
      ctx.lineWidth = 5;
      ctx.strokeRect(x - half - 2, y - half - 2, half * 2 + 4, half * 2 + 4);
    }
    if (highlightStatUnit && `${unit.defId}_P${owner}` === highlightStatUnit) {
      const pulse = 0.5 + 0.5 * Math.sin(now / 120);
      ctx.strokeStyle = `rgba(253,224,71,${0.6 + 0.4 * pulse})`;
      ctx.lineWidth = 5;
      ctx.strokeRect(x - half - 7, y - half - 7, half * 2 + 14, half * 2 + 14);
    }

    // 旋转枪管
    if (unit.weapon && !unit.dead) {
      const wdef = WEAPON_MAP[unit.weapon.defId];
      ctx.save();
      ctx.translate(x, y); ctx.rotate(unit.angle);
      ctx.fillStyle = '#090c12'; ctx.fillRect(10 - unit.recoil, -5, 22, 10);
      ctx.fillStyle = COST_COLORS[wdef.cost]; ctx.fillRect(11 - unit.recoil, -3, 19, 6);
      ctx.restore();
    }

    // 头像本体
    ctx.fillStyle = '#0e141c';
    ctx.fillRect(x - half, y - half, half * 2, half * 2);
    const uImg = loadSprite(unitImgSrc(unit.defId));
    if (!drawSharpImg(uImg, x - half, y - half, half * 2)) {
      ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(udef.icon, x, y);
    }
    // 受击闪红
    if (unit.hitFlash > 0) {
      ctx.fillStyle = 'rgba(239,68,68,0.45)';
      ctx.fillRect(x - half, y - half, half * 2, half * 2);
    }
    ctx.strokeStyle = isSel ? '#fff' : unit.star === 3 ? `hsl(${(now/4)%360},95%,65%)` : unit.star === 2 ? '#e2e8f0' : '#cd7f32';
    ctx.lineWidth = isSel ? 3 : 2.5;
    ctx.strokeRect(x - half, y - half, half * 2, half * 2);
    if (unit.frozenTimer > 0) {
      ctx.fillStyle = 'rgba(103,232,249,0.38)';
      ctx.fillRect(x - half, y - half, half * 2, half * 2);
    }

    // 职业色角标 (左上)
    ctx.fillStyle = udef.role === 'melee' ? '#ef4444' : udef.role === 'ranged' ? '#38bdf8' : '#4ade80';
    ctx.fillRect(x - half, y - half, 9, 9);

    // 联机 P1 / P2 归属角标 (右上)
    if (isCoop()) {
      ctx.fillStyle = owner === 1 ? '#0ea5e9' : '#ef4444';
      ctx.fillRect(x + half - 15, y - half, 15, 10);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 8px Consolas, monospace'; ctx.textAlign = 'center';
      ctx.fillText(`P${owner}`, x + half - 7.5, y - half + 8);
    }

    // 星级
    ctx.font = 'bold 9px Consolas, monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#f6c436';
    ctx.fillText('★'.repeat(unit.star), x, y - half - 5);

    // 血条 (底部内嵌)
    const hpRatio = Math.max(0, unit.hp / Math.max(1, unit.maxHp));
    ctx.fillStyle = '#05070b'; ctx.fillRect(x - half, y + half - 5, half * 2, 5);
    ctx.fillStyle = hpRatio > 0.5 ? '#3ddc84' : hpRatio > 0.25 ? '#f6c436' : '#ef4444';
    ctx.fillRect(x - half + 1, y + half - 4, (half * 2 - 2) * hpRatio, 3);

    if (unit.weapon) {
      const wdef = WEAPON_MAP[unit.weapon.defId];
      const isHoverUnit = hoverCell && hoverCell.c === entry.c && hoverCell.r === entry.r;
      const wsz = isHoverUnit ? 72 : 18;
      const wx = isHoverUnit ? Math.max(4, Math.min(canvas.width - wsz - 4, x - wsz / 2)) : x + half - 18;
      const wy = isHoverUnit ? (y - half - wsz - 18 < 2 ? y + half + 6 : y - half - wsz - 18) : y + half - 23;
      ctx.fillStyle = '#090c12'; ctx.fillRect(wx - 2, wy - 2, wsz + 4, wsz + 4 + (isHoverUnit ? 14 : 0));
      drawSharpImg(loadSprite(weaponImgSrc(wdef.id)), wx, wy, wsz);
      ctx.strokeStyle = unit.weapon.star === 3 ? `hsl(${(now/4)%360},95%,65%)` : unit.weapon.star === 2 ? '#e2e8f0' : '#cd7f32';
      ctx.lineWidth = isHoverUnit ? 2.5 : 1.5; ctx.strokeRect(wx - 2, wy - 2, wsz + 4, wsz + 4 + (isHoverUnit ? 14 : 0));
      if (isHoverUnit) {
        ctx.fillStyle = '#f6c436'; ctx.font = 'bold 10px Consolas, monospace'; ctx.textAlign = 'center';
        ctx.fillText(`${wdef.name} ${'★'.repeat(unit.weapon.star)}`, wx + wsz / 2, wy + wsz + 10);
      }
    }
    if (unit.dead) {
      ctx.globalAlpha = 1; ctx.fillStyle = '#ef4444'; ctx.font = 'bold 11px sans-serif';
      ctx.fillText('阵亡', x, y + 3);
    }
    ctx.restore();
  }

  for (const e of state.enemies) {
    ctx.save();
    if (e.stealth) ctx.globalAlpha = 0.42;
    const sz = e.boss ? Math.max(76, e.radius * 2.8) : (e.heavy || e.elite) ? 58 : 46;
    const ex = e.x - sz / 2, ey = e.y - sz / 2;
    drawSharpImg(loadSprite(enemyImgSrc(e)), ex, ey, sz);
    if (e.invulnProtected) {
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(e.x, e.y, sz * 0.44, 0, Math.PI * 2); ctx.stroke();
    }
    if (e.elite) {
      ctx.fillStyle = e.elite === 'invuln' ? '#fbbf24' : e.elite === 'freeze' ? '#67e8f9' : '#4ade80';
      ctx.font = 'bold 9px Consolas, monospace'; ctx.textAlign = 'center';
      ctx.fillText(e.elite === 'invuln' ? '圣盾' : e.elite === 'freeze' ? '寒霜' : '群疗', e.x, ey - 8);
    }
    ctx.restore();

    const bw = e.boss ? 68 : 38, bx = e.x - bw / 2, by = ey - 5;
    ctx.fillStyle = '#05070b'; ctx.fillRect(bx, by, bw, 4);
    ctx.fillStyle = e.boss ? '#ef4444' : '#3ddc84'; ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), 4);
  }

  // 光束 & 投射物 & 像素粒子 & 飘字
  for (const b of state.beams) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, b.life / 0.2));
    ctx.strokeStyle = b.color; ctx.lineWidth = b.width;
    ctx.beginPath();
    if (b.kind === 'lightning' || b.kind === 'electric') {
      ctx.moveTo(b.x1, b.y1);
      for (let i = 1; i < 6; i++) {
        const t = i / 6;
        ctx.lineTo(b.x1 + (b.x2 - b.x1) * t + (Math.random() - 0.5) * 14, b.y1 + (b.y2 - b.y1) * t + (Math.random() - 0.5) * 14);
      }
      ctx.lineTo(b.x2, b.y2);
    } else { ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); }
    ctx.stroke(); ctx.restore();
  }
  // 精细化像素投射物特效
  for (const p of state.projectiles) {
    if (p.type === 'mortar') {
      const arc = Math.sin(Math.min(1, p.t) * Math.PI) * 55;
      // 地面十字瞄准落点框
      ctx.strokeStyle = 'rgba(239,68,68,0.7)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(p.tx - 10, p.ty - 10, 20, 20);
      ctx.beginPath(); ctx.moveTo(p.tx - 14, p.ty); ctx.lineTo(p.tx + 14, p.ty); ctx.moveTo(p.tx, p.ty - 14); ctx.lineTo(p.tx, p.ty + 14); ctx.stroke();
      // 像素重型黑铁炮弹 + 尾火芯
      const mx = Math.round(p.x), my = Math.round(p.y - arc);
      ctx.fillStyle = '#090c12'; ctx.fillRect(mx - 6, my - 6, 12, 12);
      ctx.fillStyle = '#ef4444'; ctx.fillRect(mx - 4, my - 4, 8, 8);
      ctx.fillStyle = '#fde047'; ctx.fillRect(mx - 2, my - 2, 4, 4);
    } else if (p.homing) {
      // 像素追踪导弹：白弹身 + 红弹头 + 尾翼 + 闪烁橙黄喷焰
      const ang = Math.atan2(p.vy || 0, p.vx || 1);
      ctx.save();
      ctx.translate(Math.round(p.x), Math.round(p.y));
      ctx.rotate(ang);
      ctx.fillStyle = '#090c12'; ctx.fillRect(-10, -5, 20, 10);
      ctx.fillStyle = '#e2e8f0'; ctx.fillRect(-7, -3, 11, 6);
      ctx.fillStyle = '#ef4444'; ctx.fillRect(4, -3, 5, 6);
      ctx.fillStyle = '#fef08a'; ctx.fillRect(8, -1, 2, 2);
      ctx.fillStyle = '#94a3b8'; ctx.fillRect(-9, -6, 4, 3); ctx.fillRect(-9, 3, 4, 3);
      ctx.fillStyle = Math.random() < 0.5 ? '#fde047' : '#fb923c';
      ctx.fillRect(-13 - (Math.random() < 0.5 ? 3 : 0), -2, 4, 4);
      ctx.restore();
    } else if (p.type === 'orb') {
      const pulse = 1 + Math.sin(now / 60) * 0.16;
      const r = Math.round(9 * pulse);
      ctx.fillStyle = 'rgba(192,132,252,0.32)'; ctx.fillRect(p.x - r - 4, p.y - r - 4, (r + 4) * 2, (r + 4) * 2);
      ctx.fillStyle = '#a855f7'; ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      ctx.fillStyle = '#f5d0fe'; ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
      ctx.fillStyle = '#fff'; ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    } else {
      // 方向化像素尖头弹壳 + 亮芯拖拽光痕
      const ang = Math.atan2(p.vy || 0, p.vx || 1);
      ctx.save();
      ctx.translate(Math.round(p.x), Math.round(p.y));
      ctx.rotate(ang);
      ctx.fillStyle = p.color || '#fbbf24';
      ctx.fillRect(-10, -2, 12, 4);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-2, -1, 5, 2);
      ctx.restore();
    }
  }
  for (const pt of state.particles) {
    ctx.save();
    if (pt.kind === 'ring') {
      const k = 1 - pt.life / pt.maxLife;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.strokeStyle = pt.color; ctx.lineWidth = 2.5;
      ctx.strokeRect(pt.x - pt.maxR * k, pt.y - pt.maxR * k, pt.maxR * k * 2, pt.maxR * k * 2);
    } else {
      ctx.globalAlpha = Math.max(0, pt.life / 0.4);
      ctx.fillStyle = pt.color;
      const sz = Math.max(2, Math.round(pt.r * 1.8));
      ctx.fillRect(Math.round(pt.x - sz / 2), Math.round(pt.y - sz / 2), sz, sz);
    }
    ctx.restore();
  }
  for (const f of state.floats) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, f.life / 0.6);
    ctx.font = `bold ${f.size}px Consolas, monospace`; ctx.textAlign = 'center';
    ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
}

// ===============================
// 全拖拽 + 点击 + 悬停交互系统
// ===============================
function getCanvasCell(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
  const c = Math.floor(((clientX - rect.left) / rect.width) * COLS);
  const r = Math.floor(((clientY - rect.top) / rect.height) * ROWS);
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
  return { c, r, x: (clientX - rect.left) * (canvas.width / rect.width), y: (clientY - rect.top) * (canvas.height / rect.height) };
}

function beginDrag(info, ev) {
  dragState = { ...info, startX: ev.clientX, startY: ev.clientY, moved: false };
  dragGhost.innerHTML = `<img src="${info.imgSrc}" alt="" />`;
  dragGhost.style.left = `${ev.clientX}px`;
  dragGhost.style.top = `${ev.clientY}px`;
}

function finishDropOnCell(drag, cell) {
  if (!cell) return false;
  const key = `${cell.c},${cell.r}`;
  const targetUnit = state.board[key];
  spawnRing(cell.c * TILE + TILE / 2, cell.r * TILE + TILE / 2, 32, '#f6c436');

  if (drag.kind === 'weaponBench') {
    if (!targetUnit) return false;
    if (!canEquipWeaponOnUnit(targetUnit)) { showToast('辅助/指挥角色不能装备武器！'); return false; }
    const w = state.weaponBench.find(x => x.uid === drag.uid);
    if (!w) return false;
    state.weaponBench = state.weaponBench.filter(x => x.uid !== w.uid);
    if (targetUnit.weapon) state.weaponBench.push(targetUnit.weapon);
    targetUnit.weapon = w;
    state.selected = { kind: 'board', key };
    recomputeSynergies(); syncMyBoard();
    showToast(`已装备 ${WEAPON_MAP[w.defId].name}`);
    renderAll();
    return true;
  }

  if (drag.kind === 'unitBench') {
    const u = state.unitBench.find(x => x.uid === drag.uid);
    if (!u || targetUnit || (isCoop() && coop.remoteBoard[key])) return false;
    if (OBSTACLES.has(key)) { showToast('此处为障碍物掩体，无法部署！'); return false; }
    if (!canPlaceUnitOnCell(u, cell.c, cell.r)) {
      showToast(UNIT_MAP[u.defId].role === 'melee' ? '近战角色必须放在路径格！' : '远程/辅助角色必须放在高台格！');
      return false;
    }
    if (getBoardPop() >= getMaxPop()) { showToast(`人口已满 (${getBoardPop()}/${getMaxPop()})`); return false; }
    state.unitBench = state.unitBench.filter(x => x.uid !== u.uid);
    state.board[key] = u;
    state.selected = { kind: 'board', key };
    recomputeSynergies(); syncMyBoard();
    renderAll();
    return true;
  }

  if (drag.kind === 'board') {
    if (state.phase === 'battle') { showToast('战斗中禁止移动角色！'); return false; }
    if (drag.key === key) return false;
    if (isCoop() && coop.remoteBoard[key]) { showToast('这是队友的格位！'); return false; }
    const fromU = state.board[drag.key];
    if (!fromU) return false;
    const [fc, fr] = drag.key.split(',').map(Number);
    if (!canPlaceUnitOnCell(fromU, cell.c, cell.r)) {
      showToast(UNIT_MAP[fromU.defId].role === 'melee' ? '近战只能移动到路径格！' : '远程/辅助只能移动到高台格！');
      return false;
    }
    if (targetUnit && !canPlaceUnitOnCell(targetUnit, fc, fr)) {
      showToast('职业位置不匹配，无法交换！');
      return false;
    }
    state.board[key] = fromU;
    if (targetUnit) state.board[drag.key] = targetUnit;
    else delete state.board[drag.key];
    state.selected = { kind: 'board', key };
    syncMyBoard();
    renderAll();
    return true;
  }
  return false;
}

window.addEventListener('pointermove', (ev) => {
  hoverCell = getCanvasCell(ev.clientX, ev.clientY);
  if (dragState) {
    if (!dragState.moved && Math.hypot(ev.clientX - dragState.startX, ev.clientY - dragState.startY) > 6) {
      dragState.moved = true;
      dragGhost.classList.remove('hidden');
    }
    if (dragState.moved) {
      dragGhost.style.left = `${ev.clientX}px`;
      dragGhost.style.top = `${ev.clientY}px`;
    }
  }
});

window.addEventListener('pointerup', (ev) => {
  if (!dragState) return;
  const d = dragState;
  dragState = null;
  dragGhost.classList.add('hidden');
  if (d.moved) {
    const cell = getCanvasCell(ev.clientX, ev.clientY);
    if (cell) finishDropOnCell(d, cell);
  }
});

canvas.addEventListener('pointerdown', (ev) => {
  const cell = getCanvasCell(ev.clientX, ev.clientY);
  if (!cell) return;
  spawnRing(cell.x, cell.y, 20, '#38bdf8');
  const key = `${cell.c},${cell.r}`;
  const targetUnit = state.board[key];
  const remoteUnit = isCoop() ? coop.remoteBoard[key] : null;

  // 点击备选流程
  if (state.selected && state.selected.kind === 'weaponBench' && targetUnit) {
    if (finishDropOnCell(state.selected, cell)) return;
  }
  if (state.selected && state.selected.kind === 'unitBench' && !targetUnit && !remoteUnit) {
    if (finishDropOnCell(state.selected, cell)) return;
  }
  if (targetUnit) {
    state.selected = { kind: 'board', key };
    if (state.phase !== 'battle') {
      beginDrag({ kind: 'board', key, uid: targetUnit.uid, imgSrc: unitImgSrc(targetUnit.defId) }, ev);
    }
    renderAll();
  } else if (remoteUnit) {
    state.selected = { kind: 'remoteBoard', key };
    renderAll();
  } else if (SPECIAL_TILES[key]) {
    state.selected = { kind: 'previewTile', tileType: SPECIAL_TILES[key] };
    renderAll();
  } else {
    state.selected = null;
    renderAll();
  }
});

// ===============================
// UI 渲染（满幅像素卡面 + 等级光效）
// ===============================
function renderAll() {
  renderTopbar(); renderSynergies(); renderBenches(); renderShop(); renderInspector();
  document.getElementById('next-wave-info').innerHTML = getNextWaveSummary();
}
function getNextWaveSummary() {
  const w = state.wave;
  if (w > state.maxWaves) return '已通关！';
  const b = BOSSES[w];
  let s = b ? `<div class="boss-tag">BOSS：${b.name}</div><div style="margin-top:3px">HP ${b.hp.toLocaleString()} · 攻 ${b.atk}</div>` : '';
  s += w <= 2 ? '步兵潮（近战卡口阻挡）' : w <= 4 ? '出现重甲兵（需狙击/重炮）' : w <= 7 ? '出现隐身怪（需侦察/雷达官）' : '全特性复合怪潮（×3强化）';
  return s;
}
function renderTopbar() {
  document.getElementById('hud-wave').innerHTML = `波次 <b>${Math.min(state.wave, state.maxWaves)}</b>/25`;
  document.getElementById('hud-hp').textContent = state.hp;
  document.getElementById('hud-gold').textContent = state.gold;
  document.getElementById('hud-interest').textContent = `(+${calcInterest()})`;
  document.getElementById('hud-pop').textContent = `${getBoardPop()}/${getMaxPop()}`;
  document.getElementById('hud-hexes').innerHTML = state.hexes.map(id => `<span class="hex-badge ${HEX_MAP[id].tier}" title="${HEX_MAP[id].desc}">${HEX_MAP[id].name}</span>`).join('');
  const bs = document.getElementById('btn-start-wave');
  bs.disabled = state.phase !== 'prep' || state.pendingHexPick;
  if (state.phase === 'battle') bs.textContent = '战斗中';
  else if (isCoop()) bs.textContent = coop.ready[coop.playerId] ? '已准备(取消)' : `准备 ${state.wave}`;
  else bs.textContent = `开波 ${state.wave}`;
  document.getElementById('btn-speed').textContent = `${state.speed}×`;
}
function renderSynergies() {
  const rList = (id, kind, defs, counts, actives) => {
    const el = document.getElementById(id);
    const items = Object.values(defs).sort((a, b) => (actives[b.id] > 0) - (actives[a.id] > 0) || (counts[b.id] || 0) - (counts[a.id] || 0));
    el.innerHTML = items.map(def => {
      const cnt = counts[def.id] || 0, act = actives[def.id] || 0;
      const isInsp = (state.selected && state.selected.kind === 'synergy' && state.selected.synKind === kind && state.selected.id === def.id)
        || (hoverSynergy && hoverSynergy.kind === kind && hoverSynergy.id === def.id);
      return `<div class="syn-item ${act > 0 ? 'active' : ''} ${isInsp ? 'inspected' : ''}" data-syn-kind="${kind}" data-syn-id="${def.id}" style="--syn-color:${def.color}">
        <div class="syn-top"><span style="color:${act > 0 ? def.color : '#cbd5e1'}">${def.id}</span><span class="syn-count">${cnt}</span></div>
        <div class="syn-tiers">${def.thresholds.map(t => t === act ? `<b>${t}</b>` : t).join('/')}</div>
      </div>`;
    }).join('');
    el.querySelectorAll('.syn-item').forEach(node => {
      const synKind = node.dataset.synKind;
      const synId = node.dataset.synId;
      node.addEventListener('pointerenter', () => {
        hoverSynergy = { kind: synKind, id: synId };
        renderInspector();
      });
      node.addEventListener('pointerleave', () => {
        if (hoverSynergy && hoverSynergy.kind === synKind && hoverSynergy.id === synId) {
          hoverSynergy = null;
          renderInspector();
        }
      });
      node.addEventListener('click', () => {
        state.selected = { kind: 'synergy', synKind, id: synId };
        renderSynergies();
        renderInspector();
      });
    });
  };
  rList('unit-synergies', 'unit', UNIT_TRAITS, state.syn.unitCounts, state.syn.unitActive);
  rList('weapon-synergies', 'weapon', WEAPON_TRAITS, state.syn.weaponCounts, state.syn.weaponActive);
}

function renderBenches() {
  document.getElementById('unit-bench-count').textContent = state.unitBench.length;
  const ub = document.getElementById('unit-bench'); ub.innerHTML = '';
  for (const u of state.unitBench) {
    const def = UNIT_MAP[u.defId];
    const isSel = state.selected && state.selected.kind === 'unitBench' && state.selected.uid === u.uid;
    const card = document.createElement('div');
    card.className = `mini-card tier-${def.cost} ${isSel ? 'selected' : ''}`;
    card.innerHTML = `
      <img class="full-art" src="${unitImgSrc(def.id)}" alt="" />
      <div class="card-top-overlay"><span class="role-dot ${def.role}"></span><span class="stars-gold">${'★'.repeat(u.star)}</span></div>
      <div class="card-bot-overlay"><span class="card-name-sm">${def.name}</span><span class="card-sub-sm">${def.traits.join('·')}</span></div>`;
    card.addEventListener('pointerdown', (ev) => {
      state.selected = { kind: 'unitBench', uid: u.uid };
      beginDrag({ kind: 'unitBench', uid: u.uid, imgSrc: unitImgSrc(def.id) }, ev);
      renderAll();
    });
    ub.appendChild(card);
  }

  document.getElementById('weapon-bench-count').textContent = state.weaponBench.length;
  const wb = document.getElementById('weapon-bench'); wb.innerHTML = '';
  for (const w of state.weaponBench) {
    const def = WEAPON_MAP[w.defId];
    const isSel = state.selected && state.selected.kind === 'weaponBench' && state.selected.uid === w.uid;
    const card = document.createElement('div');
    card.className = `mini-card tier-${def.cost} ${isSel ? 'selected' : ''}`;
    card.innerHTML = `
      <img class="full-art" src="${weaponImgSrc(def.id)}" alt="" />
      <div class="card-top-overlay"><span style="color:${COST_COLORS[def.cost]}">${def.cost}费</span><span class="stars-gold">${'★'.repeat(w.star)}</span></div>
      <div class="card-bot-overlay"><span class="card-name-sm">${def.name}</span><span class="card-sub-sm">${def.traits.join('·')}</span></div>`;
    card.addEventListener('pointerdown', (ev) => {
      state.selected = { kind: 'weaponBench', uid: w.uid };
      beginDrag({ kind: 'weaponBench', uid: w.uid, imgSrc: weaponImgSrc(def.id) }, ev);
      renderAll();
    });
    wb.appendChild(card);
  }
}

function renderShop() {
  const upCost = getLevelUpCost(state.level);
  document.getElementById('levelup-cost').textContent = upCost ? `${upCost}金` : '已满';
  document.getElementById('btn-levelup').disabled = !upCost || state.gold < upCost;
  document.getElementById('refresh-cost').textContent = state.freeRefreshes > 0 ? `免(${state.freeRefreshes})` : '2金';
  document.getElementById('btn-lock').classList.toggle('btn-active', state.locked);
  document.getElementById('btn-lock').textContent = state.locked ? '已锁' : '锁店';
  const odds = getShopOdds(state.level);
  document.getElementById('odds-strip').innerHTML = odds.map((o, i) => `<span style="color:${COST_COLORS[i+1]}">${o}</span>`).join('/');

  const box = document.getElementById('shop-slots'); box.innerHTML = '';
  state.shop.forEach((slot, idx) => {
    const def = slot.kind === 'unit' ? UNIT_MAP[slot.defId] : WEAPON_MAP[slot.defId];
    const imgSrc = slot.kind === 'unit' ? unitImgSrc(def.id) : weaponImgSrc(def.id);
    const statLine = slot.kind === 'unit'
      ? `HP${def.hp} 甲${Math.round(def.armor*100)}%${def.block ? ` 挡${def.block}` : ''}`
      : `伤${def.dmg} 速${def.rate} 距${def.range}`;
    const card = document.createElement('div');
    card.className = `shop-card tier-${def.cost} ${slot.sold ? 'sold' : ''}`;
    card.innerHTML = `
      <img class="full-art" src="${imgSrc}" alt="" />
      <div class="shop-overlay-top">
        <span class="shop-type ${slot.kind}">${slot.kind === 'unit' ? ROLE_LABELS[def.role] : (def.tags ? def.tags[0] : '武器')}</span>
        <span class="shop-price">${slot.cost}金</span>
      </div>
      <div class="shop-overlay-bot">
        <div class="shop-name-lg"><span>${def.name}</span><span style="color:${COST_COLORS[def.cost]};font-size:10px">${def.cost}费</span></div>
        <div class="shop-traits-lg">${def.traits.join(' · ')}${slot.kind === 'weapon' && def.tags ? ` | ${def.tags.slice(0,2).join('/')}` : ''}</div>
        <div class="shop-stat-lg">${statLine}</div>
      </div>`;
    card.onclick = () => buyShopSlot(idx);
    card.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      hoverSynergy = null;
      state.selected = slot.kind === 'unit'
        ? { kind: 'previewUnit', defId: def.id }
        : { kind: 'previewWeapon', defId: def.id };
      renderInspector();
    });
    box.appendChild(card);
  });
}

function renderInspector() {
  const el = document.getElementById('inspector-body');
  const synTarget = hoverSynergy || (state.selected && state.selected.kind === 'synergy' ? { kind: state.selected.synKind, id: state.selected.id } : null);
  if (synTarget) {
    const isUnit = synTarget.kind === 'unit';
    const def = isUnit ? UNIT_TRAITS[synTarget.id] : WEAPON_TRAITS[synTarget.id];
    if (def) {
      const cnt = (isUnit ? state.syn.unitCounts[def.id] : state.syn.weaponCounts[def.id]) || 0;
      const act = (isUnit ? state.syn.unitActive[def.id] : state.syn.weaponActive[def.id]) || 0;
      const members = (isUnit ? UNITS : WEAPONS).filter(m => m.traits.includes(def.id));
      el.className = 'insp-card';
      el.innerHTML = `
        <div class="insp-name" style="color:${def.color}">${isUnit ? '角色羁绊' : '武器羁绊'} · ${def.id}</div>
        <div class="insp-stat"><span>当前数量 / 档位</span><b>${cnt}（${def.thresholds.map(t => t === act ? `[${t}]` : t).join('/')}）</b></div>
        <div class="insp-stat"><span>计数规则</span><b>${isUnit ? '同名不重复' : '允许同名叠加'}</b></div>
        <div class="insp-skill">${def.desc}</div>
        <div style="font-size:10px;color:#8b9bb2;margin-top:2px">包含成员 (${members.length}) · 点击查看：</div>
        <div class="syn-member-grid">${members.map(m => `
          <div class="syn-member tier-${m.cost}" data-m-kind="${isUnit ? 'unit' : 'weapon'}" data-m-id="${m.id}" title="${m.name} (${m.cost}费)">
            <img src="${isUnit ? unitImgSrc(m.id) : weaponImgSrc(m.id)}" alt="" />
            <span>${m.name}</span>
          </div>`).join('')}
        </div>`;
      el.querySelectorAll('.syn-member').forEach(node => {
        node.onclick = () => {
          hoverSynergy = null;
          state.selected = node.dataset.mKind === 'unit'
            ? { kind: 'previewUnit', defId: node.dataset.mId }
            : { kind: 'previewWeapon', defId: node.dataset.mId };
          renderSynergies();
          renderInspector();
        };
      });
      return;
    }
  }
  if (state.selected && state.selected.kind === 'stats') {
    const tab = state.selected.tab || 'units';
    const coopHtml = isCoop() ? (() => {
      const t1 = state.stats.teams[1] || { dmg: 0, heal: 0 };
      const t2 = state.stats.teams[2] || { dmg: 0, heal: 0 };
      return `<div class="coop-summary" style="grid-template-columns:1fr;gap:4px;margin-bottom:4px">
        <div class="coop-team-box p1"><b>P1 房主</b><span>伤 ${Math.round(t1.dmg).toLocaleString()} · 疗 ${Math.round(t1.heal)}</span></div>
        <div class="coop-team-box p2"><b>P2 协防</b><span>伤 ${Math.round(t2.dmg).toLocaleString()} · 疗 ${Math.round(t2.heal)}</span></div>
      </div>`;
    })() : '';
    const makeBar = (r, maxV) => {
      const tot = Math.max(1, r.total);
      const w = Math.min(100, (r.total / Math.max(1, maxV)) * 100);
      return `<div class="stat-bar-track"><div style="display:flex;width:${w}%;height:100%">
        <div class="stat-seg base" style="width:${(r.base/tot)*100}%"></div>
        <div class="stat-seg buff" style="width:${(r.buff/tot)*100}%"></div>
        <div class="stat-seg syn" style="width:${(r.syn/tot)*100}%"></div>
        <div class="stat-seg fx" style="width:${(r.fx/tot)*100}%"></div>
        <div class="stat-seg combo" style="width:${(r.combo/tot)*100}%"></div>
      </div></div>`;
    };
    let rowsHtml = '';
    if (tab === 'units') {
      const list = Object.values(state.stats.units).filter(r => r.total > 0).sort((a, b) => b.total - a.total);
      const mx = list.length ? list[0].total : 1;
      rowsHtml = list.length ? list.map(r => `<div class="stat-row">
        <div class="stat-row-head"><span>${r.name}</span><span style="color:#f6c436">${Math.round(r.total).toLocaleString()}</span></div>
        ${makeBar(r, mx)}
        <div class="stat-breakdown"><span>本${Math.round(r.base)}</span><span>友${Math.round(r.buff)}</span><span>羁${Math.round(r.syn)}</span><span>特${Math.round(r.fx)}</span><span>联${Math.round(r.combo)}</span></div>
      </div>`).join('') : '<div class="muted">暂无棋子伤害数据</div>';
    } else if (tab === 'weapons') {
      const list = Object.values(state.stats.weapons).filter(r => r.total > 0).sort((a, b) => b.total - a.total);
      const mx = list.length ? list[0].total : 1;
      rowsHtml = list.length ? list.map(r => `<div class="stat-row">
        <div class="stat-row-head"><span>${r.name}</span><span style="color:#f6c436">${Math.round(r.total).toLocaleString()}</span></div>
        ${makeBar(r, mx)}
        <div class="stat-breakdown"><span>本${Math.round(r.base)}</span><span>友${Math.round(r.buff)}</span><span>羁${Math.round(r.syn)}</span><span>特${Math.round(r.fx)}</span><span>联${Math.round(r.combo)}</span></div>
      </div>`).join('') : '<div class="muted">暂无武器伤害数据</div>';
    } else {
      const list = Object.values(state.stats.units).filter(r => r.heal > 0 || r.gold > 0).sort((a, b) => (b.heal + b.gold * 100) - (a.heal + a.gold * 100));
      rowsHtml = list.length ? list.map(r => `<div class="stat-row">
        <div class="stat-row-head"><span>${r.name}</span><span><b style="color:#4ade80">疗 ${Math.round(r.heal)}</b> · <b style="color:#f6c436">金 ${r.gold}</b></span></div>
      </div>`).join('') : '<div class="muted">暂无治疗或产金数据</div>';
    }
    el.className = 'insp-card';
    el.innerHTML = `
      <div class="insp-name" style="color:#f6c436">实时作战战报</div>
      ${coopHtml}
      <div class="insp-stats-tabs">
        <button data-itab="units" class="${tab === 'units' ? 'active' : ''}">棋子伤害</button>
        <button data-itab="weapons" class="${tab === 'weapons' ? 'active' : ''}">武器伤害</button>
        <button data-itab="support" class="${tab === 'support' ? 'active' : ''}">疗 / 金</button>
      </div>
      <div class="stats-legend" style="gap:6px;margin:2px 0;font-size:9px">
        <span><i class="lg lg-base"></i>本</span><span><i class="lg lg-buff"></i>友</span><span><i class="lg lg-syn"></i>羁</span><span><i class="lg lg-fx"></i>特</span><span><i class="lg lg-combo"></i>联</span>
      </div>
      <div class="stats-body" style="max-height:360px">${rowsHtml}</div>`;
    el.querySelectorAll('[data-itab]').forEach(btn => {
      btn.onclick = () => { state.selected.tab = btn.dataset.itab; renderInspector(); };
    });
    return;
  }
  if (state.selected && state.selected.kind === 'previewUnit') {
    const def = UNIT_MAP[state.selected.defId];
    if (!def) return;
    el.className = 'insp-card';
    el.innerHTML = `
      <div class="insp-head">
        <div class="insp-icon tier-${def.cost}"><img src="${unitImgSrc(def.id)}" alt="" /></div>
        <div><div class="insp-name">${def.name}</div><div class="muted">${def.cost}费预览</div>
        <div class="insp-role role-${def.role}">${ROLE_LABELS[def.role]}</div></div>
      </div>
      <div class="insp-traits">${def.traits.map(t => `<span class="trait-chip">${t}</span>`).join('')}</div>
      <div class="insp-stat"><span>基础生命 / 护甲</span><b>${def.hp} / ${Math.round(def.armor*100)}%</b></div>
      ${def.block ? `<div class="insp-stat"><span>阻挡数量</span><b>${def.block} 人</b></div>` : ''}
      <div class="insp-stat"><span>攻速/伤害倍率</span><b>×${def.asMult} / ×${def.dmgMult}</b></div>
      <div class="insp-skill">${def.skill}</div>`;
    return;
  }
  if (state.selected && state.selected.kind === 'previewWeapon') {
    const wd = WEAPON_MAP[state.selected.defId];
    if (!wd) return;
    el.className = 'insp-card';
    el.innerHTML = `
      <div class="insp-head">
        <div class="insp-icon tier-${wd.cost}"><img src="${weaponImgSrc(wd.id)}" alt="" /></div>
        <div><div class="insp-name">${wd.name}</div><div class="muted">${wd.cost}费武器预览</div></div>
      </div>
      <div class="insp-traits">${wd.traits.map(t => `<span class="trait-chip">${t}</span>`).join('')}</div>
      <div class="wtag-row">${(wd.tags || []).map(tg => `<span class="wtag">${tg}</span>`).join('')}</div>
      <div class="insp-stat"><span>伤害 / 射速</span><b>${wd.dmg} / ${wd.rate}</b></div>
      <div class="insp-stat"><span>射程</span><b>${wd.range}格</b></div>
      <div class="insp-skill">A：${wd.mods.A.name}(${wd.mods.A.desc})<br>B：${wd.mods.B.name}(${wd.mods.B.desc})<br>3★：${wd.star3Desc}</div>`;
    return;
  }
  if (!state.selected) { el.className = 'inspector-empty'; el.textContent = '悬停或点击左侧羁绊、右键商店卡牌、或点击棋盘单位查看详情'; return; }
  el.className = 'insp-card';
  if (state.selected.kind === 'board' || state.selected.kind === 'remoteBoard' || state.selected.kind === 'unitBench') {
    const isRemote = state.selected.kind === 'remoteBoard';
    const isBoard = state.selected.kind === 'board' || isRemote;
    const unit = isRemote ? coop.remoteBoard[state.selected.key] : (isBoard ? state.board[state.selected.key] : state.unitBench.find(u => u.uid === state.selected.uid));
    if (!unit) { state.selected = null; el.textContent = ''; return; }
    const def = UNIT_MAP[unit.defId];
    const ownerTag = isRemote ? `<span class="trait-chip" style="border-color:${coop.playerId===1?'#ef4444':'#0ea5e9'};color:#fff">队友 P${coop.playerId===1?2:1}</span>` : '';
    const sv = sellValue(def.cost, unit.star);
    let armorHtml = `<b>${Math.round(def.armor * 100)}%</b>`;
    let extraStats = '';
    let sourcesHtml = '';
    const fmtDiff = (base, total, isPct = false, dec = 0) => {
      const diff = total - base;
      const fmt = v => isPct ? `${Math.round(v * 100)}%` : (dec > 0 ? v.toFixed(dec) : Math.round(v));
      if (Math.abs(diff) < (isPct ? 0.005 : 0.05)) return `<span class="stat-base">${fmt(base)}</span>`;
      const sign = diff > 0 ? '+' : '';
      return `<span class="stat-base">${fmt(base)}</span> <span class="stat-bonus">${sign}${fmt(diff)}</span> = <span class="stat-total">${fmt(total)}</span>`;
    };
    if (isBoard) {
      const [c, r] = state.selected.key.split(',').map(Number);
      const st = getUnitStats({ c, r, x: c*TILE+TILE/2, y: r*TILE+TILE/2, unit });
      const sp = SPECIAL_TILES[`${c},${r}`];
      const spBadge = sp ? `<div class="insp-stat"><span>特殊地块</span><b style="color:${TILE_TYPES[sp].color}">${TILE_TYPES[sp].name}</b></div>` : '';
      armorHtml = fmtDiff(st.base.armor, st.unitArmor, true);
      extraStats = `
        ${spBadge}
        <div class="insp-stat"><span>伤害</span><span>${fmtDiff(st.base.dmg, st.dmg)}</span></div>
        <div class="insp-stat"><span>攻速</span><span>${fmtDiff(st.base.rate, st.rate, false, 2)}/s</span></div>
        <div class="insp-stat"><span>射程</span><span>${fmtDiff(st.base.range, st.rangePx/TILE, false, 1)}格</span></div>
        <div class="insp-stat"><span>暴击/爆伤</span><span>${fmtDiff(st.base.crit, st.critChance, true)} / ${Math.round(st.critMult*100)}%</span></div>
        ${st.armorPen > 0 ? `<div class="insp-stat"><span>无视护甲</span><span class="stat-bonus">+${Math.round(st.armorPen*100)}%</span></div>` : ''}
      `;
      if (st.sources.length) {
        sourcesHtml = `<div class="stat-sources">加成来源：${st.sources.join(' · ')}</div>`;
      }
    }
    let weaponBoxHtml = '';
    if (unit.weapon) {
      const wd = WEAPON_MAP[unit.weapon.defId];
      const modTxt = unit.weapon.mods.length ? unit.weapon.mods.map(m => `[${m}] ${wd.mods[m].name}(${wd.mods[m].desc})`).join(' / ') : '未改装（2★解锁）';
      weaponBoxHtml = `<div class="insp-weapon-box tier-${wd.cost}">
        <div class="insp-weapon-row">
          <img class="insp-w-thumb" src="${weaponImgSrc(wd.id)}" />
          <div style="min-width:0;flex:1">
            <div style="font-weight:900;color:${COST_COLORS[wd.cost]}">${wd.name} <span class="stars-gold">${'★'.repeat(unit.weapon.star)}</span></div>
            <div class="wtag-row">${(wd.tags || []).map(tg => `<span class="wtag">${tg}</span>`).join('')}</div>
          </div>
        </div>
        <div class="insp-weapon-detail">
          羁绊：${wd.traits.join('·')} | 基础伤 ${wd.dmg} / 速 ${wd.rate} / 距 ${wd.range}格<br>
          改装：${modTxt}<br>
          3★：${wd.star3Desc}
        </div>
      </div>`;
    }
    el.innerHTML = `
      <div class="insp-head">
        <div class="insp-icon tier-${def.cost}"><img src="${unitImgSrc(def.id)}" alt="" /></div>
        <div><div class="insp-name">${def.name} ${ownerTag}</div><div class="insp-stars">${'★'.repeat(unit.star)}</div>
        <div class="insp-role role-${def.role}">${ROLE_LABELS[def.role]}</div></div>
      </div>
      <div class="insp-traits">${def.traits.map(t => `<span class="trait-chip">${t}</span>`).join('')}</div>
      <div class="insp-stat"><span>生命</span><b>${Math.round(unit.hp)}/${unit.maxHp}</b></div>
      <div class="insp-stat"><span>护甲</span><span>${armorHtml}</span></div>
      ${def.block ? `<div class="insp-stat"><span>阻挡</span><b>${def.block} 人</b></div>` : ''}
      ${extraStats}
      ${sourcesHtml}
      <div class="insp-skill">${def.skill}</div>
      ${weaponBoxHtml}
      ${isRemote ? `<div class="muted" style="font-size:10px">仅可查看队友单位，无法操作</div>` : `<div class="insp-actions">
        ${isBoard && unit.weapon ? `<button class="btn" id="btn-unequip">卸枪</button>` : ''}
        ${isBoard ? `<button class="btn" id="btn-to-bench" ${state.phase === 'battle' ? 'disabled' : ''}>撤回</button>` : ''}
        <button class="btn btn-danger" id="btn-sell">卖+${sv}金</button>
      </div>`}`;
    if (isRemote) return;
    const bu = document.getElementById('btn-unequip');
    if (bu) bu.onclick = () => { state.weaponBench.push(unit.weapon); unit.weapon = null; recomputeSynergies(); renderAll(); };
    const bt = document.getElementById('btn-to-bench');
    if (bt) bt.onclick = () => { if (state.unitBench.length >= 10) return showToast('备战席已满'); delete state.board[state.selected.key]; state.unitBench.push(unit); state.selected = null; recomputeSynergies(); renderAll(); };
    document.getElementById('btn-sell').onclick = () => {
      if (unit.weapon) state.weaponBench.push(unit.weapon);
      state.gold += sv;
      if (isBoard) delete state.board[state.selected.key];
      else state.unitBench = state.unitBench.filter(u => u.uid !== unit.uid);
      state.selected = null; recomputeSynergies(); renderAll();
    };
  } else if (state.selected.kind === 'weaponBench') {
    const w = state.weaponBench.find(x => x.uid === state.selected.uid);
    if (!w) { state.selected = null; el.textContent = ''; return; }
    const def = WEAPON_MAP[w.defId];
    const sv = sellValue(def.cost, w.star);
    el.innerHTML = `
      <div class="insp-head">
        <div class="insp-icon tier-${def.cost}"><img src="${weaponImgSrc(def.id)}" alt="" /></div>
        <div><div class="insp-name">${def.name}</div><div class="insp-stars">${'★'.repeat(w.star)}</div></div>
      </div>
      <div class="insp-traits">${def.traits.map(t => `<span class="trait-chip">${t}</span>`).join('')}</div>
      <div class="wtag-row">${(def.tags || []).map(tg => `<span class="wtag">${tg}</span>`).join('')}</div>
      <div class="insp-stat"><span>伤害 / 射速</span><b>${def.dmg} / ${def.rate}</b></div>
      <div class="insp-stat"><span>射程</span><b>${def.range}格</b></div>
      <div class="insp-skill">A：${def.mods.A.name}(${def.mods.A.desc})<br>B：${def.mods.B.name}(${def.mods.B.desc})<br>3★：${def.star3Desc}</div>
      <div class="insp-actions"><button class="btn btn-danger" id="btn-sell-w">卖+${sv}金</button></div>`;
    document.getElementById('btn-sell-w').onclick = () => { state.gold += sv; state.weaponBench = state.weaponBench.filter(x => x.uid !== w.uid); state.selected = null; renderAll(); };
  }
}

function renderCodex(tab = 'units') {
  const body = document.getElementById('codex-body');
  if (tab === 'units') {
    body.innerHTML = UNITS.map(u => `<div class="codex-item tier-${u.cost}"><div class="codex-item-row"><img class="codex-thumb" src="${unitImgSrc(u.id)}" /><div><div class="codex-item-head"><span>${u.name} (${u.cost}费)</span><span class="insp-role role-${u.role}">${ROLE_LABELS[u.role]}</span></div><div class="codex-item-desc">HP${u.hp} 甲${Math.round(u.armor*100)}%${u.block ? ` 挡${u.block}` : ''} · ${u.traits.join('·')}<br>${u.skill}</div></div></div></div>`).join('');
  } else if (tab === 'weapons') {
    body.innerHTML = WEAPONS.map(w => `<div class="codex-item tier-${w.cost}"><div class="codex-item-row"><img class="codex-thumb" src="${weaponImgSrc(w.id)}" /><div><div class="codex-item-head"><span>${w.name} (${w.cost}费)</span><span class="muted">${w.traits.join('·')}</span></div><div class="wtag-row">${(w.tags || []).map(tg => `<span class="wtag">${tg}</span>`).join('')}</div><div class="codex-item-desc">A:${w.mods.A.name}(${w.mods.A.desc}) | B:${w.mods.B.name}(${w.mods.B.desc})<br>3★：${w.star3Desc}</div></div></div></div>`).join('');
  } else if (tab === 'hexes') {
    const tierName = { silver: '银色', gold: '金色', prism: '彩色' };
    body.innerHTML = HEXES.map(h => `<div class="codex-item hex-tier-${h.tier}"><div class="codex-item-head"><span>${h.name}</span><span class="hex-pill ${h.tier}">${tierName[h.tier] || h.tier}</span></div><div class="codex-item-desc">${h.desc}</div></div>`).join('');
  } else if (tab === 'mechanics') {
    body.innerHTML = MECHANICS.map(m => `<div class="codex-item" style="border-color:${m.color}"><div class="codex-item-head"><span style="color:${m.color}">${m.name}</span><span class="trait-chip" style="border-color:${m.color};color:${m.color}">${m.cat}</span></div><div class="codex-item-desc">${m.desc}</div></div>`).join('');
  } else if (tab === 'teams') {
    body.innerHTML = TEAMS.map(t => `<div class="codex-item" style="border-color:${t.color}"><div class="codex-item-head"><span style="color:${t.color}">${t.name}</span><span class="trait-chip" style="border-color:${t.color};color:${t.color}">${t.tiles}</span></div><div class="codex-item-desc"><b>核心：</b>${t.core}<br>${t.desc}</div></div>`).join('');
  } else {
    body.innerHTML = [...Object.values(UNIT_TRAITS), ...Object.values(WEAPON_TRAITS)].map(t => `<div class="codex-item"><div class="codex-item-head"><span style="color:${t.color}">${t.id}</span><span>${t.thresholds.join('/')}</span></div><div class="codex-item-desc">${t.desc}</div></div>`).join('');
  }
}

let toastTimer = null;
function showToast(msg) { const el = document.getElementById('toast'); el.textContent = msg; el.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add('hidden'), 1900); }
function showBanner(msg) { const el = document.getElementById('wave-banner'); el.textContent = msg; el.classList.remove('hidden'); setTimeout(() => el.classList.add('hidden'), 2000); }

// 按钮绑定
document.getElementById('btn-start-wave').onclick = startWave;
document.getElementById('btn-speed').onclick = () => { state.speed = state.speed === 1 ? 2 : 1; renderTopbar(); };
document.getElementById('chk-auto').onchange = (e) => { state.autoWave = e.target.checked; if (state.autoWave && state.phase === 'prep') state.autoWaveTimer = 0.8; };
document.getElementById('btn-levelup').onclick = () => {
  const cost = getLevelUpCost(state.level);
  if (!cost || state.gold < cost) return;
  state.gold -= cost; state.level += 1; showToast(`人口上限提升至 ${getMaxPop()}`); renderAll();
};
document.getElementById('btn-refresh').onclick = () => {
  if (state.freeRefreshes > 0) state.freeRefreshes--;
  else if (state.gold >= 2) state.gold -= 2;
  else return showToast('金币不足');
  rollShop(true); renderShop(); renderTopbar();
};
document.getElementById('btn-lock').onclick = () => { state.locked = !state.locked; renderShop(); };
function renderStats(tab = 'units') {
  const coopBox = document.getElementById('stats-coop-summary');
  if (isCoop()) {
    const t1 = state.stats.teams[1] || { dmg: 0, heal: 0, gold: 0 };
    const t2 = state.stats.teams[2] || { dmg: 0, heal: 0, gold: 0 };
    coopBox.classList.remove('hidden');
    coopBox.innerHTML = `
      <div class="coop-team-box p1"><b>P1 房主</b><span>伤 ${Math.round(t1.dmg).toLocaleString()} · 疗 ${Math.round(t1.heal)}</span></div>
      <div class="coop-team-box p2"><b>P2 协防</b><span>伤 ${Math.round(t2.dmg).toLocaleString()} · 疗 ${Math.round(t2.heal)}</span></div>`;
  } else {
    coopBox.classList.add('hidden');
  }
  const body = document.getElementById('stats-body');
  const makeBar = (r, maxV) => {
    const tot = Math.max(1, r.total);
    const w = Math.min(100, (r.total / Math.max(1, maxV)) * 100);
    return `<div class="stat-bar-track"><div style="display:flex;width:${w}%;height:100%">
      <div class="stat-seg base" style="width:${(r.base/tot)*100}%"></div>
      <div class="stat-seg buff" style="width:${(r.buff/tot)*100}%"></div>
      <div class="stat-seg syn" style="width:${(r.syn/tot)*100}%"></div>
      <div class="stat-seg fx" style="width:${(r.fx/tot)*100}%"></div>
      <div class="stat-seg combo" style="width:${(r.combo/tot)*100}%"></div>
    </div></div>`;
  };
  if (tab === 'units') {
    const list = Object.values(state.stats.units).filter(r => r.total > 0).sort((a, b) => b.total - a.total);
    const mx = list.length ? list[0].total : 1;
    body.innerHTML = list.length ? list.map(r => `<div class="stat-row">
      <div class="stat-row-head"><span>${r.name}</span><span style="color:#f6c436">${Math.round(r.total).toLocaleString()}</span></div>
      ${makeBar(r, mx)}
      <div class="stat-breakdown"><span>本身 ${Math.round(r.base)}</span><span>友军 ${Math.round(r.buff)}</span><span>羁绊 ${Math.round(r.syn)}</span><span>特效 ${Math.round(r.fx)}</span><span>联动 ${Math.round(r.combo)}</span></div>
    </div>`).join('') : '<div class="muted">暂无伤害数据，开始波次战斗后自动记录</div>';
  } else if (tab === 'weapons') {
    const list = Object.values(state.stats.weapons).filter(r => r.total > 0).sort((a, b) => b.total - a.total);
    const mx = list.length ? list[0].total : 1;
    body.innerHTML = list.length ? list.map(r => `<div class="stat-row">
      <div class="stat-row-head"><span>${r.name} (${r.cost}费)</span><span style="color:#f6c436">${Math.round(r.total).toLocaleString()}</span></div>
      ${makeBar(r, mx)}
      <div class="stat-breakdown"><span>本身 ${Math.round(r.base)}</span><span>友军 ${Math.round(r.buff)}</span><span>羁绊 ${Math.round(r.syn)}</span><span>特效 ${Math.round(r.fx)}</span><span>联动 ${Math.round(r.combo)}</span></div>
    </div>`).join('') : '<div class="muted">暂无武器伤害数据</div>';
  } else {
    const list = Object.values(state.stats.units).filter(r => r.heal > 0 || r.gold > 0).sort((a, b) => (b.heal + b.gold * 100) - (a.heal + a.gold * 100));
    body.innerHTML = list.length ? list.map(r => `<div class="stat-row">
      <div class="stat-row-head"><span>${r.name}</span><span><b style="color:#4ade80">疗 ${Math.round(r.heal)}</b> · <b style="color:#f6c436">产金 ${r.gold}</b></span></div>
    </div>`).join('') : '<div class="muted">暂无治疗或产金数据</div>';
  }
}

document.getElementById('btn-stats').onclick = () => {
  hoverSynergy = null;
  highlightStatUnit = null;
  state.selected = { kind: 'stats', tab: (state.selected && state.selected.kind === 'stats' ? state.selected.tab : 'units') };
  renderSynergies();
  renderInspector();
};
document.getElementById('btn-codex').onclick = () => { renderCodex('units'); document.getElementById('codex-modal').classList.remove('hidden'); };
document.getElementById('btn-coop').onclick = () => {
  updateCoopUI();
  document.getElementById('coop-modal').classList.remove('hidden');
  ensureCoopSocket(() => coop.ws.send(JSON.stringify({ type: 'list_rooms' })));
};
document.getElementById('btn-coop-close').onclick = () => document.getElementById('coop-modal').classList.add('hidden');
document.getElementById('btn-coop-create').onclick = () => ensureCoopSocket(() => coop.ws.send(JSON.stringify({ type: 'create_room' })));
document.getElementById('btn-coop-join').onclick = () => {
  const code = (document.getElementById('coop-code-input').value || '').trim().toUpperCase();
  if (code.length < 4) return showToast('请输入4位房间码');
  ensureCoopSocket(() => coop.ws.send(JSON.stringify({ type: 'join_room', code })));
};
document.getElementById('btn-coop-leave').onclick = () => {
  if (coop.ws && coop.ws.readyState === 1) coop.ws.send(JSON.stringify({ type: 'leave_room' }));
  coop.code = null; coop.playerId = null; coop.players = []; coop.remoteBoard = {};
  updateCoopUI(); renderAll();
};
document.getElementById('btn-close-codex').onclick = () => document.getElementById('codex-modal').classList.add('hidden');
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.onclick = () => { document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active')); btn.classList.add('active'); renderCodex(btn.dataset.tab); };
});
document.getElementById('btn-restart').onclick = () => { document.getElementById('end-modal').classList.add('hidden'); initGame(); };

function initGame() {
  preloadAllSprites();
  state = createInitialState();
  // 初始阵容：近战盾卫(路径阻挡) + 远程哨兵(高台配制式步枪)
  const melee = makeUnitInst('u_militia', 1);
  state.board['6,2'] = melee;
  const ranged = makeUnitInst('u_sentry', 1);
  ranged.weapon = makeWeaponInst('w_rifle', 1);
  state.board['5,2'] = ranged;
  rollShop(true);
  recomputeSynergies();
  renderAll();
}

let lastTs = performance.now(), uiTimer = 0;
function loop(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  update(dt);
  draw();
  uiTimer += dt;
  if (uiTimer >= 0.15) {
    uiTimer = 0;
    renderTopbar();
    if (state.phase === 'battle' && state.selected && (state.selected.kind === 'board' || state.selected.kind === 'remoteBoard' || state.selected.kind === 'stats')) renderInspector();
  }
  requestAnimationFrame(loop);
}

installInputGuards();
initGame();
requestAnimationFrame(loop);
