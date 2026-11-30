export const MAGAZINE_SIZE = 30;

const DRONES = {
  scout:   { hp: 1, speed: 4.7, radius: 0.78, damage:  7, points: 100, height: 2.5 },
  striker: { hp: 2, speed: 7.1, radius: 0.68, damage: 10, points: 150, height: 1.8 },
  heavy:   { hp: 5, speed: 3.7, radius: 1.24, damage: 17, points: 260, height: 2.2 },
  siege:   { hp: 6, speed: 3.3, radius: 1.38, damage: 19, points: 340, height: 4.4 },
  command: { hp: 22, speed: 2.9, radius: 2.25, damage: 34, points: 900, height: 5.8 },
};
export const WAVES = [
  ['侦察纵队', 's s s s s s'],
  ['低空突袭', 'r s r s s r s'],
  ['装甲前锋', 's h r s h r s h'],
  ['穿插攻击', 'r r h r s h r h r'],
  ['远程围攻', 'h r g s r h g r h'],
  ['高低夹击', 'g r r h g r h g r h'],
  ['重装突围', 'h h g r h g r h g h r'],
  ['指挥护航', 'r h g r c h g r h g r h'],
  ['围城编队', 'g r h g h r c h g r h g h'],
  ['终局攻势', 'h g r c g h r h g c r h g h'],
].map(([name, formation]) => ({
  name, types: formation.split(' ').map((letter) => ({s:'scout', r:'striker', h:'heavy', g:'siege', c:'command'})[letter]),
}));
export const WAVE_COUNT = WAVES.length;

export const DEFENSES = [
  { id: 'rifle', label: '主武器升级', detail: '增伤、加快连发与装填', price: 70, max: 3 },
  { id: 'grenade', label: '榴弹升级', detail: '扩大爆震范围并增伤', price: 65, max: 3 },
  { id: 'turret', label: '防空炮', detail: '自动拦截逼近目标', price: 85, max: 2 },
  { id: 'bunker', label: '碉堡', price: 70, max: 2 },
];
export const TURRET_SITES = [{ x: -5.9, y: 1.4, z: 2.4 }, { x: 5.9, y: 1.4, z: 2.4 }];
export const BUNKER_SITES = [{ x: -3.1, y: 0, z: -5.0 }, { x: 3.1, y: 0, z: -5.0 }];
const LANES = [-10, 8, -5, 4, 10, -8, 0];
const BREACH_Z = -9;
const SPAWN_Z = -49;
const MAX_SHIELD = 100;
const BUNKER_SHIELD_RESTORE = 18;
const BUNKER_REDUCTION_PERCENT = 18;
const WEAPON_PHASE_STATUS = { ready: '待开战', wave: '可发射', intermission: '部署中', won: '已结束', lost: '已结束' };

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
    detail = '炮位 ' + ['未部署', '左侧', '左侧、右侧'][level];
  } else if (id === 'bunker') {
    effect = '立即回盾 +' + BUNKER_SHIELD_RESTORE + '（上限 ' + MAX_SHIELD + '%）';
    detail = '每座减伤 ' + BUNKER_REDUCTION_PERCENT + '% · 当前 ' + level * BUNKER_REDUCTION_PERCENT + '%';
  }
  if (compact) {
    if (id === 'rifle') {
      effect = '增伤 · 加快连发';
      detail = '缩短装填';
    } else if (id === 'grenade') {
      effect = '增伤 · 扩大爆震';
    } else if (id === 'turret') {
      effect = '自动拦截';
    } else if (id === 'bunker') {
      effect = '回盾最多 +' + BUNKER_SHIELD_RESTORE;
      detail = '每座减伤 ' + BUNKER_REDUCTION_PERCENT + '%';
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
  reset();

  function reset() {
    Object.assign(state, { phase: 'ready', wave: 0, shield: MAX_SHIELD, ammo: MAGAZINE_SIZE, score: 0,
      kills: 0, shots: 0, hits: 0, enemies: [], projectiles: [], leftToSpawn: 0, reloadTime: 0,
      grenadeAmmo: 1, grenadeReload: 0, weaponMode: 'rifle', credits: 0,
      levels: { rifle: 0, grenade: 0, turret: 0, bunker: 0 } });
    fireDelay = 0;
    turretTimers.fill(0);
  }

  function beginWave(number) {
    state.phase = 'wave';
    state.wave = number;
    state.leftToSpawn = WAVES[number - 1].types.length;
    spawnDelay = 0.50;
    turretTimers.fill(0.35);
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
    if (id === 'bunker') state.shield = Math.min(MAX_SHIELD, state.shield + BUNKER_SHIELD_RESTORE);
    return true;
  }

  function switchWeapon() {
    if (!['wave', 'intermission'].includes(state.phase)) return false;
    state.weaponMode = state.weaponMode === 'rifle' ? 'grenade' : 'rifle';
    return true;
  }

  function addDrone() {
    const wave = WAVES[state.wave - 1].types;
    const index = wave.length - state.leftToSpawn;
    const kind = wave[index];
    const stats = DRONES[kind];
    const progress = state.wave - 1;
    const lane = LANES[(index + progress * 3) % LANES.length];
    state.enemies.push({
      ...stats, id: ++enemyId, kind, lane, x: lane, y: stats.height, z: SPAWN_Z, age: 0,
      hp: stats.hp + Math.floor(progress / 3), speed: stats.speed * (1 + progress * 0.035),
      damage: stats.damage + Math.floor(progress * 0.6), attackTimer: 1.7,
      height: stats.height + random() * 0.65, wobble: random() * Math.PI * 2,
    });
    state.leftToSpawn--;
    spawnDelay = Math.max(0.60, 1.34 - progress * 0.078);
  }

  function reload() {
    if (!['wave', 'intermission'].includes(state.phase) || state.ammo === MAGAZINE_SIZE || state.reloadTime > 0) return false;
    state.reloadTime = 1.15 - state.levels.rifle * 0.09;
    return true;
  }

  function damageEnemy(drone, amount) {
    drone.hp -= amount;
    if (drone.hp > 0) return false;
    state.enemies.splice(state.enemies.indexOf(drone), 1);
    state.kills++;
    state.score += drone.points;
    state.credits += Math.ceil(drone.points / 13);
    return true;
  }

  function damageCore(amount) {
    state.shield = Math.max(0, state.shield - Math.ceil(amount * (1 - state.levels.bunker * (BUNKER_REDUCTION_PERCENT / 100))));
  }

  function advanceDrones(dt, events) {
    for (let index = state.enemies.length - 1; index >= 0; index--) {
      const drone = state.enemies[index];
      drone.age += dt;
      const firesAtRange = drone.kind === 'siege' || drone.kind === 'command';
      const holding = firesAtRange && drone.z >= (drone.kind === 'command' ? -23 : -20);
      if (!holding) drone.z += drone.speed * dt;
      const distanceLeft = Math.max(0, (BREACH_Z - drone.z) / (BREACH_Z - SPAWN_Z));
      const sway = drone.kind === 'striker' ? 1.55 : 0.54;
      drone.x = drone.lane * (0.25 + distanceLeft * 0.75) + Math.sin(drone.age * 2.2 + drone.wobble) * sway;
      drone.y = drone.height + Math.sin(drone.age * 3.4 + drone.wobble) * (drone.kind === 'striker' ? 0.70 : 0.32);
      if (holding) {
        drone.attackTimer -= dt;
        if (drone.attackTimer <= 0) {
          drone.attackTimer = drone.kind === 'command' ? 3.0 : 3.6;
          damageCore(Math.round(drone.damage * 0.36));
          events.push({ type: 'bombard', drone });
        }
      } else if (drone.z >= BREACH_Z) {
        state.enemies.splice(index, 1);
        damageCore(drone.damage);
        events.push({ type: 'breach', drone });
      }
      if (!state.shield) break;
    }
  }

  function advanceTurrets(dt, events) {
    for (let index = 0; index < state.levels.turret; index++) {
      turretTimers[index] -= dt;
      if (turretTimers[index] > 0) continue;
      let target;
      for (const drone of state.enemies) {
        if (drone.z < -38) continue;
        if (!target || drone.z > target.z) target = drone;
      }
      if (!target) continue;
      turretTimers[index] = 0.83;
      const destroyed = damageEnemy(target, 2 + Number(state.wave >= 7));
      events.push({ type: 'turretShot', index, drone: target, destroyed });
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
      for (const drone of [...state.enemies]) {
        const distance = Math.hypot(end.x - drone.x, end.y - drone.y, end.z - drone.z);
        if (distance > radius + drone.radius) continue;
        damageEnemy(drone, Math.max(1, Math.round(damage * (1 - 0.58 * Math.min(distance / radius, 1)))));
        hit = true;
      }
      if (hit) state.hits++;
      events.push({ type: 'explosion', position: end, radius });
    }
  }

  function tick(dt) {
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
    if (state.phase !== 'wave') return events;

    spawnDelay -= dt;
    if (state.leftToSpawn && spawnDelay <= 0) addDrone();
    advanceProjectiles(dt, events);
    advanceTurrets(dt, events);
    advanceDrones(dt, events);
    if (!state.shield) {
      state.phase = 'lost';
      state.leftToSpawn = 0;
      state.enemies.length = 0;
      state.projectiles.length = 0;
      events.push({ type: 'lost' });
    } else if (!state.leftToSpawn && !state.enemies.length && !state.projectiles.length) {
      state.credits += 80 + state.wave * 5;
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

  function target(origin, direction) {
    let best = null;
    for (const drone of state.enemies) {
      const x = drone.x - origin.x;
      const y = drone.y - origin.y;
      const z = drone.z - origin.z;
      const along = x * direction.x + y * direction.y + z * direction.z;
      if (along <= 0) continue;
      const radiusSquared = drone.radius ** 2;
      const offsetSquared = Math.max(0, x * x + y * y + z * z - along * along);
      if (offsetSquared > radiusSquared) continue;
      const distance = Math.max(0.02, along - Math.sqrt(radiusSquared - offsetSquared));
      if (!best || distance < best.distance) best = { drone, distance };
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
    state.hits++;
    const destroyed = damageEnemy(hit.drone, 1 + state.levels.rifle);
    return { type: destroyed ? 'destroyed' : 'hit', ...hit, reloading };
  }

  function launchGrenade(origin, direction) {
    if (state.phase !== 'wave' || !state.grenadeAmmo) return false;
    const hit = target(origin, direction);
    const groundDistance = direction.y < -0.06 ? origin.y / -direction.y : Infinity;
    const distance = Math.min(56, hit?.distance ?? groundDistance);
    const end = hit ? {x: hit.drone.x, y: hit.drone.y, z: hit.drone.z} : {
      x: origin.x + direction.x * distance, y: Math.max(0.15, origin.y + direction.y * distance),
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
