export const MAGAZINE_SIZE = 30;

const OPPONENTS = {
  scout:   { hp: 2, speed: 4.2, radius: 0.68, damage:  7, points: 100, height: 1.73 },
  striker: { hp: 3, speed: 6.1, radius: 0.67, damage: 10, points: 150, height: 1.69 },
  heavy:   { hp: 5, speed: 3.4, radius: 0.78, damage: 17, points: 260, height: 1.90 },
  siege:   { hp: 6, speed: 3.1, radius: 0.75, damage: 19, points: 340, height: 1.76 },
  command: { hp: 13, speed: 2.8, radius: 0.83, damage: 33, points: 900, height: 1.86 },
  tank:    { hp: 13, speed: 3.15, radius: 1.46, damage: 24, points: 1100, height: 2.30 },
};
export const MAX_ACTIVE_OPPONENTS = 26;
export const BOMB_RELEASE_PROGRESS = .60;
export const BOMB_IMPACT_PROGRESS = .90;
export const PLAYER_START_Z = 8.65;

export function aircraftPosition(progress) {
  return { x: -.8 + progress * 1.6, y: 9.5, z: -53 + progress * 80 };
}
// The strike cues and timings are arcade rules for the fictional scenario.
export const STRIKES = {
  air: { label: '空袭预警', firstWave: 3, startsAt: 5.7, repeatAfter: 17.0,
    warningTime: 11.5, damage: 6, x: -.66, z: -1.15 },
  artillery: { label: '炮击预警', firstWave: 4, startsAt: 10.3, repeatAfter: 16.7,
    warningTime: 3.1, damage: 5, x: .72, z: -4.2 },
};

export function strikeWarning(state) {
  const air = state.hazards.some(hazard => hazard.kind === 'air' && !hazard.impacted);
  const artillery = state.hazards.some(hazard => hazard.kind === 'artillery');
  if (air && artillery) return '空袭 · 炮击';
  return air ? STRIKES.air.label : artillery ? STRIKES.artillery.label : '';
}
export const WAVES = [
  ['山道初探', 's s r s s r s s r s s s'],
  ['侧径来敌', 'r s r s s r s r s s r h s r s'],
  ['岩坪装甲', 's t r s h r s h h r s r g r s h r s'],
  ['双径并进', 'r t h r s h r h g r h s r h r g s h r s r'],
  ['山坡牵制', 'h r t s r h g r h s r c g r s h r r g h s r h r'],
  ['崖道夹击', 'g r t h g r h g r h r h s r g r c h r s g r h r s r h r'],
  ['山腰强攻', 'h h g r h g r h t g h r s r h s r h r g h s r h r h g r s r h s'],
  ['岭口增援', 'r h g r c h g r h t g r h r s r h r s r g h s r h t g r r h r g s r h r'],
  ['群峰来敌', 'g r h g r c h r h g h t r h r s h r g r s r h h r g c r h s t h g r h r s r h g r'],
  ['最后一程', 'h g r c g h r h t g c h r g h r s h r g r h t s r h r g r h r c h r t s r h g r h r s h g r t'],
].map(([name, formation]) => ({ name,
  types: formation.split(' ').map(letter => ({s:'scout', r:'striker', h:'heavy', g:'siege', c:'command', t:'tank'})[letter]),
}));
export const WAVE_COUNT = WAVES.length;

export const DEFENSES = [
  { id: 'rifle', label: '主武器升级', detail: '增伤、加快连发与装填', price: 70, max: 3 },
  { id: 'grenade', label: '榴弹升级', detail: '扩大爆震范围并增伤', price: 65, max: 3 },
  { id: 'turret', label: '侧翼支援', detail: '协助击退逼近的对手', price: 85, max: 2 },
  { id: 'bunker', label: '石垒', price: 70, max: 2 },
];
export const TURRET_SITES = [{ x: -4.8, y: 1.4, z: 5.15 }, { x: 4.8, y: 1.4, z: 5.15 }];
export const BUNKER_SITES = [{ x: -4.8, z: 3.9 }, { x: 4.8, z: 3.9 }];
const LANES = [-8.2, 7.8, -4.5, 3.7, 8.4, -7.2, 0];
const FIRING_LINES = { siege: -20, command: -23, tank: -16 };
const BREACH_Z = -4.2;
const SPAWN_Z = -49;
const SHOUT_Z = -45;
const MAX_DEFENSE = 100;
const STONEWALL_RESTORE = 18;
const STONEWALL_REDUCTION_PERCENT = 18;
const WEAPON_PHASE_STATUS = { ready: '待开战', wave: '可发射', intermission: '部署中', won: '已结束', lost: '已结束' };

export function trailHeight(z) {
  if (z <= -49) return -12.5 + Math.max(-16, z + 49) * .17;
  if (z <= -9) return -12.5 + (z + 49) / 40 * 9.25;
  return -3.25 + Math.min(1, (z + 9) / 12.5) * 4.29;
}

export const TERRAIN_COVER = [
  ['rock', -3.1, 6.35, 1.05, .83, 1.63],
  ['rock', 3.15, 7.30, .91, .78, 1.62],
  ['rock', -6.55, 9.80, 1.18, .99, 1.27],
  ['tree', -5.15, 7.30, .37, .37, 2.85],
  ['tree', 5.55, 8.95, .42, .42, 3.05],
  ['tree', 6.70, 5.95, .34, .34, 2.68],
  ['rock', -4.4, -5.7, .98, .82, 1.26],
  ['rock', 4.7, -7.0, .87, .94, 1.54],
  ['tree', -5.45, -12.8, .36, .36, 2.50],
  ['rock', 5.32, -15.1, .95, .88, 1.52],
  ['tree', 6.2, -19.8, .36, .36, 2.72],
  ['rock', -6.15, -23.6, 1.20, .92, 1.66],
  ['sandbag', -2.80, 10.85, 1.00, .47, .83],
  ['sandbag', 2.95, 11.75, .94, .46, .83],
].map(([kind, x, z, rx, rz, height]) => ({ kind, x, z, rx, rz, height, ground: trailHeight(z) }));

export const RIDGE_BUNKERS = [-5.6, 5.6].map((x, index) => {
  const z = index ? 12.35 : 12.0;
  const walls = [
    [-1.24, 0, 0, .14, 1.46, 2.21],
    [1.24, 0, 0, .14, 1.46, 2.21],
    [0, -1.32, 0, 1.24, .16, .86],
    [0, -1.32, 1.77, 1.24, .16, .47],
    [-1.07, -1.32, .86, .16, .16, .91],
    [1.07, -1.32, .86, .16, .16, .91],
    [0, 0, 2.20, 1.40, 1.57, .25],
  ].map(([dx, dz, lift, rx, rz, height]) =>
    ({ kind: 'wall', x: x + dx, z: z + dz, ground: trailHeight(z) + lift, rx, rz, height, solid: lift === 0 }));
  return { x, z, walls };
});
const BUNKER_WALLS = RIDGE_BUNKERS.flatMap(bunker => bunker.walls);

function boxHit(origin, direction, wall, limit) {
  let enter = .02;
  let exit = limit;
  const bounds = [['x', wall.x - wall.rx, wall.x + wall.rx], ['z', wall.z - wall.rz, wall.z + wall.rz],
    ['y', wall.ground, wall.ground + wall.height]];
  for (const [axis, min, max] of bounds) {
    if (Math.abs(direction[axis]) < 1e-8) {
      if (origin[axis] < min || origin[axis] > max) return Infinity;
      continue;
    }
    const a = (min - origin[axis]) / direction[axis];
    const b = (max - origin[axis]) / direction[axis];
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (enter > exit) return Infinity;
  }
  return enter;
}

export function coverOccupies(x, z, clearance = 0) {
  if (BUNKER_WALLS.some(wall => wall.solid && Math.abs(x - wall.x) < wall.rx + clearance &&
      Math.abs(z - wall.z) < wall.rz + clearance)) return true;
  return TERRAIN_COVER.some(cover =>
    ((x - cover.x) / (cover.rx + clearance)) ** 2 + ((z - cover.z) / (cover.rz + clearance)) ** 2 < 1);
}

export function firstCoverHit(origin, direction, limit = Infinity) {
  let nearest = null;
  let distance = limit;
  for (const cover of TERRAIN_COVER) {
    const { kind, x, z, rx, rz, height, ground } = cover;
    const rxLocal = rx * .92;
    const rzLocal = rz * .92;
    const offsetX = (origin.x - x) / rxLocal;
    const offsetZ = (origin.z - z) / rzLocal;
    const dx = direction.x / rxLocal;
    const dz = direction.z / rzLocal;
    let a = dx * dx + dz * dz;
    let b = offsetX * dx + offsetZ * dz;
    let c = offsetX * offsetX + offsetZ * offsetZ - 1;
    let enter = .02;
    let exit = distance;
    if (kind !== 'tree') {
      const ry = height * .52;
      const offsetY = (origin.y - ground - height * .45) / ry;
      const dy = direction.y / ry;
      a += dy * dy;
      b += offsetY * dy;
      c += offsetY * offsetY;
    } else if (Math.abs(direction.y) < 1e-8) {
      if (origin.y < ground || origin.y > ground + height) continue;
    } else {
      const base = (ground - origin.y) / direction.y;
      const top = (ground + height - origin.y) / direction.y;
      enter = Math.max(enter, Math.min(base, top));
      exit = Math.min(exit, Math.max(base, top));
    }
    if (a > 1e-8) {
      const discriminant = b * b - a * c;
      if (discriminant < 0) continue;
      const half = Math.sqrt(discriminant);
      enter = Math.max(enter, (-b - half) / a);
      exit = Math.min(exit, (-b + half) / a);
    } else if (c > 0) {
      continue;
    }
    if (enter > exit || enter >= distance) continue;
    distance = enter;
    nearest = { cover, distance };
  }
  for (const wall of BUNKER_WALLS) {
    const hit = boxHit(origin, direction, wall, distance);
    if (hit >= distance) continue;
    distance = hit;
    nearest = { cover: wall, distance };
  }
  return nearest;
}

function coverBetween(from, to) {
  const x = to.x - from.x;
  const y = to.y - from.y;
  const z = to.z - from.z;
  const length = Math.hypot(x, y, z);
  if (!length) return null;
  const direction = { x: x / length, y: y / length, z: z / length };
  const hit = firstCoverHit(from, direction, length);
  if (!hit) return null;
  return { x: from.x + direction.x * hit.distance, y: from.y + direction.y * hit.distance,
    z: from.z + direction.z * hit.distance };
}

const DEFAULT_DEFENSE_TARGET = { x: 0, y: trailHeight(PLAYER_START_Z) + 1.25, z: PLAYER_START_Z };

export function defensePrice(option, level) {
  return option.price + level * 35;
}

export function remainingEnemies(state) {
  return state.leftToSpawn + state.enemies.length;
}

export function weaponStatus(state) {
  const grenade = state.weaponMode === 'grenade';
  const ammo = grenade ? state.grenadeAmmo : state.ammo;
  const capacity = grenade ? 1 : MAGAZINE_SIZE;
  const reloading = (grenade ? state.grenadeReload : state.reloadTime) > 0;
  const status = reloading ? '装填中' : WEAPON_PHASE_STATUS[state.phase];
  return { name: grenade ? '榴弹' : '主武器', ammo, capacity, reloading, status };
}

export function defenseCard(state, option, compact = false) {
  const { id, max } = option;
  const level = state.levels[id];
  const full = level >= max;
  const price = defensePrice(option, level);
  const shortfall = price - state.credits;
  const isStructure = id === 'turret' || id === 'bunker';
  const reason = full ? (isStructure ? '已满额' : '已满级')
    : shortfall > 0 ? (compact ? '缺 ' : '补给不足 · 缺 ') + shortfall : '';
  const count = level + '/' + max;
  const countLabel = isStructure ? '已部署 ' : '等级 ';
  let effect = option.detail;
  let detail = '';
  if (id === 'turret') {
    detail = '支援位 ' + ['未部署', '左侧', '左侧、右侧'][level];
  } else if (id === 'bunker') {
    effect = '修复防线 +' + STONEWALL_RESTORE + '（上限 ' + MAX_DEFENSE + '%）';
    detail = '每座减压 ' + STONEWALL_REDUCTION_PERCENT + '% · 当前 ' + level * STONEWALL_REDUCTION_PERCENT + '%';
  }
  if (compact) {
    if (id === 'rifle') {
      effect = '增伤 · 加快连发';
      detail = '缩短装填';
    } else if (id === 'grenade') {
      effect = '增伤 · 扩大爆震';
    } else if (id === 'turret') {
      effect = '侧翼协防';
    } else if (id === 'bunker') {
      effect = '防线最多 +' + STONEWALL_RESTORE;
      detail = '每座减压 ' + STONEWALL_REDUCTION_PERCENT + '%';
    }
  }
  const nextPrice = full ? '' : '下次 ' + price + (compact ? '' : ' 补给');
  return { count: compact ? count : countLabel + count, effect, detail, nextPrice, reason };
}

export function createGame(random = Math.random) {
  const state = { phase: 'ready' };
  let fireDelay = 0;
  let spawnDelay = 0;
  let enemyId = 0;
  let projectileId = 0;
  const turretTimers = [0, 0];
  const strikeTimers = new Map();
  reset();

  function reset() {
    Object.assign(state, { phase: 'ready', wave: 0, shield: MAX_DEFENSE, ammo: MAGAZINE_SIZE, score: 0,
      kills: 0, shots: 0, hits: 0, enemies: [], projectiles: [], leftToSpawn: 0, reloadTime: 0, reloadDuration: 0,
      grenadeAmmo: 1, grenadeReload: 0, weaponMode: 'rifle', credits: 0,
      evacuation: 0, hazards: [], defeated: [],
      levels: { rifle: 0, grenade: 0, turret: 0, bunker: 0 } });
    fireDelay = 0;
    turretTimers.fill(0);
    strikeTimers.clear();
  }

  function beginWave(number) {
    state.phase = 'wave';
    state.wave = number;
    state.leftToSpawn = WAVES[number - 1].types.length;
    spawnDelay = 0.42 - (number - 1) * 0.018;
    turretTimers.fill(0.35);
    strikeTimers.clear();
    for (const [kind, strike] of Object.entries(STRIKES)) {
      if (number >= strike.firstWave) strikeTimers.set(kind, strike.startsAt);
    }
  }

  function start() {
    reset();
    beginWave(1);
  }

  function nextWave() {
    if (state.phase !== 'intermission') return false;
    beginWave(state.wave + 1);
    return true;
  }

  function buy(id) {
    const option = DEFENSES.find((entry) => entry.id === id);
    if (state.phase !== 'intermission' || !option) return false;
    const level = state.levels[id];
    const price = defensePrice(option, level);
    if (level >= option.max || state.credits < price) return false;
    state.credits -= price;
    state.levels[id]++;
    if (id === 'bunker') state.shield = Math.min(MAX_DEFENSE, state.shield + STONEWALL_RESTORE);
    return true;
  }

  function switchWeapon() {
    if (!['wave', 'intermission'].includes(state.phase)) return false;
    state.weaponMode = state.weaponMode === 'rifle' ? 'grenade' : 'rifle';
    return true;
  }

  function addOpponent() {
    const wave = WAVES[state.wave - 1].types;
    const index = wave.length - state.leftToSpawn;
    const kind = wave[index];
    const stats = OPPONENTS[kind];
    const progress = state.wave - 1;
    const lane = LANES[(index + progress * 3) % LANES.length] * (kind === 'tank' ? .40 : 1);
    const height = stats.height * (0.97 + random() * 0.06);
    const maxHp = stats.hp + Math.floor(progress / 3);
    const z = kind === 'tank' ? -38 : SPAWN_Z;
    state.enemies.push({
      ...stats, id: ++enemyId, kind, lane, x: lane, y: trailHeight(z) + height * 0.56, z, age: 0,
      maxHp, hp: maxHp, speed: stats.speed * (1.025 + progress * 0.045),
      damage: stats.damage + Math.floor(progress * 0.6), attackTimer: 1.7,
      height, moving: true, hasShouted: false, hasCloseShouted: false, wobble: random() * Math.PI * 2,
    });
    state.leftToSpawn--;
    const pace = .94 - progress * .052;
    spawnDelay = progress < 3 ? pace : pace * (index % 5 === 4 ? 1.55 : .62);
  }

  function reload() {
    if (!['wave', 'intermission'].includes(state.phase) || state.ammo === MAGAZINE_SIZE || state.reloadTime > 0) return false;
    state.reloadDuration = 1.15 - state.levels.rifle * 0.09;
    state.reloadTime = state.reloadDuration;
    return true;
  }

  function damageEnemy(opponent, amount, events) {
    if (opponent.hp <= 0) return false;
    opponent.hp -= amount;
    if (opponent.hp > 0) return false;
    state.enemies.splice(state.enemies.indexOf(opponent), 1);
    if (opponent.kind !== 'tank') {
      if (state.defeated.length === 14) state.defeated.shift();
      state.defeated.push({ ...opponent, fallenTime: 0 });
    }
    state.kills++;
    state.score += opponent.points;
    state.credits += Math.ceil(opponent.points / 13);
    // Tick-based damage emits here. The primary weapon reports through shoot().
    events?.push({ type: opponent.kind === 'tank' ? 'tankDestroyed' : 'enemyDown', opponent });
    return true;
  }

  function damageDefense(amount) {
    state.shield = Math.max(0, state.shield - Math.ceil(amount * (1 - state.levels.bunker * (STONEWALL_REDUCTION_PERCENT / 100))));
  }

  function advanceOpponents(dt, events, defenseTarget) {
    for (let index = state.enemies.length - 1; index >= 0; index--) {
      const opponent = state.enemies[index];
      opponent.age += dt;
      const holding = opponent.z >= FIRING_LINES[opponent.kind];
      opponent.moving = !holding;
      if (opponent.moving) opponent.z += opponent.speed * dt;
      const distanceLeft = Math.max(0, (BREACH_Z - opponent.z) / (BREACH_Z - SPAWN_Z));
      const sway = opponent.kind === 'striker' ? 1.15 : 0.32;
      opponent.x = opponent.lane * (0.25 + distanceLeft * 0.75) + Math.sin(opponent.age * 2.2 + opponent.wobble) * sway;
      opponent.y = trailHeight(opponent.z) + opponent.height * 0.56;
      if (opponent.kind !== 'tank' && opponent.z < BREACH_Z) {
        const firstShout = !opponent.hasShouted && opponent.z >= SHOUT_Z;
        const closeShout = !opponent.hasCloseShouted && opponent.z >= -24;
        if (firstShout || closeShout) {
          opponent.hasShouted = true;
          if (closeShout) opponent.hasCloseShouted = true;
          events.push({ type: 'enemyShout', opponent });
        }
      }
      if (holding) {
        opponent.attackTimer -= dt;
        if (opponent.attackTimer <= 0) {
          opponent.attackTimer = opponent.kind === 'tank' ? 4.0 : 3.25;
          const impact = coverBetween(opponent, defenseTarget);
          if (!impact) damageDefense(Math.round(opponent.damage * 0.36));
          events.push({ type: impact ? 'coverGuard' : 'bombard', opponent, position: impact ?? defenseTarget });
        }
      } else if (opponent.z >= BREACH_Z) {
        state.enemies.splice(index, 1);
        damageDefense(opponent.damage);
        events.push({ type: 'breach', opponent });
      }
      if (!state.shield) break;
    }
  }

  function advanceStrikes(dt, events) {
    for (const [kind, time] of strikeTimers) {
      const remaining = time - dt;
      if (remaining > 0) {
        strikeTimers.set(kind, remaining);
        continue;
      }
      const { x, z, warningTime, repeatAfter } = STRIKES[kind];
      const hazard = { kind, progress: 0, warningTime, x, z, y: trailHeight(z) };
      if (kind === 'air') {
        hazard.maxHp = state.wave >= 8 ? 6 : 4;
        hazard.hp = hazard.maxHp;
      }
      state.hazards.push(hazard);
      events.push({ type: 'strikeWarning', kind });
      if (state.wave >= 6) strikeTimers.set(kind, repeatAfter);
      else strikeTimers.delete(kind);
    }
    for (let index = state.hazards.length - 1; index >= 0; index--) {
      const hazard = state.hazards[index];
      hazard.progress = Math.min(1, hazard.progress + dt / hazard.warningTime);
      const impactPoint = hazard.kind === 'air' ? BOMB_IMPACT_PROGRESS : 1;
      if (!hazard.impacted && hazard.progress >= impactPoint) {
        hazard.impacted = true;
        damageDefense(STRIKES[hazard.kind].damage + (state.wave >= 7 ? 2 : 0));
        events.push({ type: 'strikeImpact', kind: hazard.kind, position: { x: hazard.x, y: hazard.y + .1, z: hazard.z } });
      }
      if (hazard.progress >= 1 || (hazard.impacted && hazard.hp === 0)) state.hazards.splice(index, 1);
    }
  }

  function advanceTurrets(dt, events) {
    for (let index = 0; index < state.levels.turret; index++) {
      turretTimers[index] -= dt;
      if (turretTimers[index] > 0) continue;
      let target;
      const post = TURRET_SITES[index];
      const origin = { x: post.x, y: post.y + .35, z: post.z };
      for (const opponent of state.enemies) {
        if (opponent.z < -38 || (target && opponent.z <= target.z)) continue;
        if (!coverBetween(origin, opponent)) target = opponent;
      }
      if (!target) continue;
      turretTimers[index] = 0.83;
      const destroyed = damageEnemy(target, 2 + Number(state.wave >= 7), events);
      events.push({ type: 'turretShot', index, opponent: target, destroyed });
    }
  }

  function advanceProjectiles(dt, events) {
    for (let index = state.projectiles.length - 1; index >= 0; index--) {
      const projectile = state.projectiles[index];
      projectile.progress = Math.min(1, projectile.progress + dt / projectile.duration);
      if (projectile.progress < 1) continue;
      state.projectiles.splice(index, 1);
      const { end, radius, damage } = projectile;
      let hit = false;
      for (const opponent of [...state.enemies]) {
        const distance = Math.hypot(end.x - opponent.x, end.y - opponent.y, end.z - opponent.z);
        if (distance > radius + opponent.radius) continue;
        damageEnemy(opponent, Math.max(1, Math.round(damage * (1 - 0.58 * Math.min(distance / radius, 1)))), events);
        hit = true;
      }
      if (hit) state.hits++;
      events.push({ type: 'explosion', position: end, radius });
    }
  }

  function tick(dt, defenseTarget = DEFAULT_DEFENSE_TARGET) {
    const events = [];
    fireDelay = Math.max(0, fireDelay - dt);
    for (const [timer, ammo, maximum] of [['reloadTime', 'ammo', MAGAZINE_SIZE], ['grenadeReload', 'grenadeAmmo', 1]]) {
      if (state[timer] <= 0) continue;
      state[timer] = Math.max(0, state[timer] - dt);
      if (!state[timer]) {
        state[ammo] = maximum;
        events.push({ type: 'loaded' });
      }
    }
    for (let index = state.defeated.length - 1; index >= 0; index--) {
      const fallen = state.defeated[index];
      fallen.fallenTime += dt;
      if (fallen.fallenTime >= 2.0) state.defeated.splice(index, 1);
    }
    if (state.phase !== 'wave') return events;

    spawnDelay -= dt;
    if (state.leftToSpawn && spawnDelay <= 0 && state.enemies.length < MAX_ACTIVE_OPPONENTS) addOpponent();
    advanceProjectiles(dt, events);
    advanceTurrets(dt, events);
    advanceOpponents(dt, events, defenseTarget);
    advanceStrikes(dt, events);
    if (!state.shield) {
      state.phase = 'lost';
      state.leftToSpawn = 0;
      state.enemies.length = 0;
      state.projectiles.length = 0;
      state.hazards.length = 0;
      strikeTimers.clear();
      events.push({ type: 'lost' });
    } else if (!state.leftToSpawn && !state.enemies.length && !state.projectiles.length && !state.hazards.length) {
      state.credits += 80 + state.wave * 5;
      state.evacuation = Math.round(state.wave / WAVE_COUNT * 100);
      if (state.wave === WAVE_COUNT) {
        state.phase = 'won';
        events.push({ type: 'won' });
      } else {
        state.phase = 'intermission';
        events.push({ type: 'intermission' });
      }
    }
    return events;
  }

  function raySphere(origin, direction, x, y, z, radius) {
    const dx = x - origin.x;
    const dy = y - origin.y;
    const dz = z - origin.z;
    const along = dx * direction.x + dy * direction.y + dz * direction.z;
    if (along <= 0) return Infinity;
    const offsetSquared = Math.max(0, dx * dx + dy * dy + dz * dz - along * along);
    const radiusSquared = radius * radius;
    return offsetSquared > radiusSquared ? Infinity : Math.max(.02, along - Math.sqrt(radiusSquared - offsetSquared));
  }

  function target(origin, direction, includeAircraft = true) {
    let best = firstCoverHit(origin, direction);
    let closest = best?.distance ?? Infinity;
    for (const opponent of state.enemies) {
      const { x, y, z, height, radius, kind } = opponent;
      const head = kind === 'tank' ? Infinity : raySphere(origin, direction, x, y + height * .343, z, height * .126);
      const distance = head < Infinity ? head : raySphere(origin, direction, x, y, z, radius);
      if (distance < closest) {
        closest = distance;
        best = { opponent, distance, headshot: head < Infinity };
      }
    }
    const air = includeAircraft && state.hazards.find(hazard => hazard.kind === 'air' && hazard.hp > 0);
    if (air) {
      const { x, y, z } = aircraftPosition(air.progress);
      const distance = Math.min(raySphere(origin, direction, x, y, z, 1.78),
        raySphere(origin, direction, x - 1.55, y, z, 1.25),
        raySphere(origin, direction, x + 1.55, y, z, 1.25));
      if (distance < closest) best = { aircraft: air, distance };
    }
    return best;
  }

  function shoot(origin, direction) {
    if (state.phase !== 'wave' || fireDelay > 0 || state.reloadTime > 0 || !state.ammo) return null;
    fireDelay = 0.095 - state.levels.rifle * 0.009;
    state.ammo--;
    state.shots++;
    const reloading = !state.ammo && reload();
    const hit = target(origin, direction);
    if (!hit) return { type: 'miss', distance: 64, reloading };
    if (hit.cover) return { type: 'coverHit', ...hit, reloading };
    state.hits++;
    const damage = 1 + state.levels.rifle;
    if (hit.aircraft) {
      const aircraft = hit.aircraft;
      aircraft.hp = Math.max(0, aircraft.hp - damage);
      if (aircraft.hp > 0) return { type: 'airHit', distance: hit.distance, reloading };
      const intercepted = aircraft.progress < BOMB_RELEASE_PROGRESS;
      if (intercepted || aircraft.impacted) state.hazards.splice(state.hazards.indexOf(aircraft), 1);
      state.score += 500;
      state.credits += 35;
      return { type: 'airDown', distance: hit.distance, intercepted, reloading };
    }
    const { opponent, headshot } = hit;
    const bodyDamage = opponent.hp === opponent.maxHp ? Math.min(damage, opponent.hp - 1) : damage;
    const destroyed = damageEnemy(opponent, headshot ? opponent.hp : bodyDamage);
    return { type: destroyed ? 'destroyed' : 'hit', ...hit, reloading };
  }

  function distanceToTrail(origin, direction) {
    let lastClearance = origin.y - trailHeight(origin.z);
    if (lastClearance <= 0) return 0;
    for (let distance = 4; distance <= 56; distance += 4) {
      const z = origin.z + direction.z * distance;
      const clearance = origin.y + direction.y * distance - trailHeight(z);
      if (clearance <= 0) return distance - 4 + 4 * lastClearance / (lastClearance - clearance);
      lastClearance = clearance;
    }
    return 56;
  }

  function launchGrenade(origin, direction) {
    if (state.phase !== 'wave' || !state.grenadeAmmo) return false;
    const hit = target(origin, direction, false);
    const distance = Math.min(56, hit?.distance ?? distanceToTrail(origin, direction));
    const end = hit?.cover ? { x: origin.x + direction.x * distance, y: origin.y + direction.y * distance,
      z: origin.z + direction.z * distance } : hit ? { x: hit.opponent.x, y: hit.opponent.y, z: hit.opponent.z } : {
      x: origin.x + direction.x * distance, y: trailHeight(origin.z + direction.z * distance) + .15,
      z: origin.z + direction.z * distance,
    };
    state.grenadeAmmo = 0;
    state.grenadeReload = 1.65;
    state.shots++;
    state.projectiles.push({ id: ++projectileId, from: { x: origin.x, y: origin.y, z: origin.z }, end, progress: 0,
      duration: Math.min(0.8, 0.28 + distance / 105), radius: 4.0 + state.levels.grenade * 1.1,
      damage: 5 + state.levels.grenade * 2 });
    return true;
  }

  return { state, start, nextWave, buy, switchWeapon, tick, reload, shoot, launchGrenade, target };
}
