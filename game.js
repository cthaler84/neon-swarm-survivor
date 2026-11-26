// Neon Swarm: Overdrive — Trackpad-First Arcade Roguelike Engine
(() => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const { SHIPS, WEAPONS, PASSIVES } = window.NeonData;

  let W = window.innerWidth;
  let H = window.innerHeight;
  let DPR = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(W * DPR);
    canvas.height = Math.floor(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    window.NeonFX.initGrid(W, H);
  }
  window.addEventListener('resize', resize);

  // Settings & persistence
  const STORAGE_KEY = 'neon_swarm_overdrive_best_v1';
  let bestStats = { time: 0, kills: 0, level: 1 };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved) bestStats = saved;
  } catch (_) {}

  let shakeEnabled = true;
  let selectedShipId = 'vector';

  // Game State
  let mode = 'title'; // title | playing | levelup | paused | gameover
  let elapsed = 0;
  let timeScale = 1;
  let hitStop = 0;
  let shake = 0;
  let bannerTimer = 0;
  let kills = 0;
  let combo = 0;
  let comboTimer = 0;
  let maxCombo = 0;
  let bossesDefeated = 0;
  let nextBossTime = 55;
  let spawnTimer = 0;
  let crateTimer = 18;
  let pendingUpgrades = 0;
  let activeUpgradeChoices = [];

  // Camera
  const cam = { x: 0, y: 0 };

  // Input (Trackpad-First cursor follow + seamless WASD/Arrows/Touch)
  const input = {
    pointerX: W / 2,
    pointerY: H / 2,
    pointerMoved: false,
    useKeyboard: false,
    touchActive: false,
    keys: new Set(),
    lastTapTime: 0
  };

  // Entities
  let player = null;
  let bullets = [];
  let enemyBullets = [];
  let missiles = [];
  let blackHoles = [];
  let enemies = [];
  let gems = [];
  let pickups = [];
  let afterimages = [];
  let activeBoss = null;

  // DOM refs
  const el = {
    hpFill: document.getElementById('hp-fill'),
    shieldFill: document.getElementById('shield-fill'),
    hpText: document.getElementById('hp-text'),
    xpFill: document.getElementById('xp-fill'),
    lvlText: document.getElementById('lvl-text'),
    timeText: document.getElementById('time-text'),
    killsText: document.getElementById('kills-text'),
    comboPill: document.getElementById('combo-pill'),
    comboText: document.getElementById('combo-text'),
    bossWrap: document.getElementById('boss-bar-wrap'),
    bossName: document.getElementById('boss-name'),
    bossHpText: document.getElementById('boss-hp-text'),
    bossFill: document.getElementById('boss-fill'),
    eventBanner: document.getElementById('event-banner'),
    loadoutBar: document.getElementById('loadout-bar'),
    titleOverlay: document.getElementById('title-overlay'),
    shipGrid: document.getElementById('ship-grid'),
    bestLine: document.getElementById('best-line'),
    levelupOverlay: document.getElementById('levelup-overlay'),
    levelupTitle: document.getElementById('levelup-title'),
    levelupSub: document.getElementById('levelup-sub'),
    upgradeGrid: document.getElementById('upgrade-grid'),
    pauseOverlay: document.getElementById('pause-overlay'),
    gameoverOverlay: document.getElementById('gameover-overlay'),
    summaryStats: document.getElementById('summary-stats'),
    btnSfx: document.getElementById('btn-sfx'),
    btnMusic: document.getElementById('btn-music'),
    btnShake: document.getElementById('btn-shake'),
    btnPause: document.getElementById('btn-pause')
  };

  function showBanner(text, duration = 2.6) {
    el.eventBanner.textContent = text;
    el.eventBanner.classList.add('show');
    bannerTimer = duration;
  }

  function setUiOpen(open) {
    document.body.classList.toggle('ui-open', open);
    window.NeonAudio.duckMusic(open);
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function makePlayer(shipDef) {
    return {
      ship: shipDef,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      radius: 15,
      hp: shipDef.hp,
      maxHp: shipDef.hp,
      shield: shipDef.shield,
      maxShield: shipDef.shield,
      shieldDelay: 0,
      xp: 0,
      xpNeeded: 18,
      level: 1,
      invuln: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashDirX: 1,
      dashDirY: 0,
      overdriveTimer: 0,
      bladeAngle: 0,
      weapons: { [shipDef.startWeapon]: 1 },
      passives: {},
      cooldowns: { pulse: 0.1, lightning: 0.4, singularity: 1.5, missiles: 0.8, nova: 1.2 },
      hitFlash: 0
    };
  }

  function getStat(type) {
    const p = player;
    const cap = p.passives.capacitor || 0;
    const mag = p.passives.magnet || 0;
    const thr = p.passives.thruster || 0;
    const pri = p.passives.prism || 0;
    const od = p.overdriveTimer > 0 ? 1.85 : 1.0;
    if (type === 'fireRate') return p.ship.fireMult * (1 + cap * 0.14) * od;
    if (type === 'magnet') return 115 * (1 + mag * 0.45);
    if (type === 'speed') return p.ship.speed * (1 + thr * 0.12) * (p.overdriveTimer > 0 ? 1.2 : 1);
    if (type === 'dashCd') return Math.max(0.55, p.ship.dashCd * Math.pow(0.82, thr));
    if (type === 'critChance') return 0.08 + pri * 0.1;
    if (type === 'critMult') return 1.8 + pri * 0.25;
    return 1;
  }

  function startGame() {
    window.NeonAudio.unlock();
    const shipDef = SHIPS.find(s => s.id === selectedShipId) || SHIPS[0];
    player = makePlayer(shipDef);
    cam.x = player.x - W / 2;
    cam.y = player.y - H / 2;
    bullets = [];
    enemyBullets = [];
    missiles = [];
    blackHoles = [];
    enemies = [];
    gems = [];
    pickups = [];
    afterimages = [];
    activeBoss = null;
    window.NeonFX.clear();

    elapsed = 0;
    timeScale = 1;
    hitStop = 0;
    shake = 0;
    kills = 0;
    combo = 0;
    comboTimer = 0;
    maxCombo = 0;
    bossesDefeated = 0;
    nextBossTime = 55;
    spawnTimer = 0.2;
    crateTimer = 14;
    pendingUpgrades = 0;

    el.titleOverlay.classList.remove('visible');
    el.pauseOverlay.classList.remove('visible');
    el.gameoverOverlay.classList.remove('visible');
    el.levelupOverlay.classList.remove('visible');
    el.bossWrap.classList.remove('visible');
    window.NeonAudio.setBossMode(false);

    mode = 'playing';
    setUiOpen(false);
    refreshLoadoutUI();
    showBanner(`${shipDef.name} ONLINE — GLIDE TO STEER · TAP OR SPACE TO DASH`, 3.2);

    // Spawn an immediate welcoming ring of drifters so action starts in second 1
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      spawnEnemy('drifter', player.x + Math.cos(a) * 340, player.y + Math.sin(a) * 340);
    }
  }

  function triggerDash() {
    if (mode !== 'playing' || !player || player.dashCooldown > 0) return;
    let dx = 0, dy = 0;
    if (input.useKeyboard) {
      if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) dy -= 1;
      if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) dy += 1;
      if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) dx -= 1;
      if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) dx += 1;
    } else {
      const wx = cam.x + input.pointerX;
      const wy = cam.y + input.pointerY;
      dx = wx - player.x;
      dy = wy - player.y;
    }
    const len = Math.hypot(dx, dy);
    if (len > 2) {
      player.dashDirX = dx / len;
      player.dashDirY = dy / len;
    } else {
      player.dashDirX = Math.cos(player.angle);
      player.dashDirY = Math.sin(player.angle);
    }
    player.dashTimer = 0.17;
    player.invuln = Math.max(player.invuln, 0.34);
    player.dashCooldown = getStat('dashCd');
    window.NeonAudio.dash();
    window.NeonFX.ring(player.x, player.y, 75, player.ship.color, 3.5, 0.25);
    window.NeonFX.impulse(player.x, player.y, cam.x, cam.y, 180, 420);
    // Knockback close enemies & vaporize nearby enemy bullets on dash
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      if (Math.hypot(enemyBullets[i].x - player.x, enemyBullets[i].y - player.y) < 110) {
        window.NeonFX.burst(enemyBullets[i].x, enemyBullets[i].y, '#22d3ee', 4, 140, 2);
        enemyBullets.splice(i, 1);
      }
    }
    for (const e of enemies) {
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d < 120 && d > 1) {
        const push = e.isBoss ? 80 : 320;
        e.vx += ((e.x - player.x) / d) * push;
        e.vy += ((e.y - player.y) / d) * push;
      }
    }
  }

  function damageEnemy(e, rawDmg, color = '#22d3ee', knockX = 0, knockY = 0) {
    if (e.dead) return;
    const isCrit = Math.random() < getStat('critChance');
    const dmg = Math.round(rawDmg * (isCrit ? getStat('critMult') : 1));
    e.hp -= dmg;
    e.hitFlash = 0.09;
    if (!e.isBoss) {
      e.vx += knockX;
      e.vy += knockY;
    }
    if (isCrit || e.isBoss || dmg >= 38) {
      window.NeonFX.floatText(
        e.x, e.y - e.radius,
        isCrit ? `${dmg}!` : `${dmg}`,
        isCrit ? '#fde047' : color,
        isCrit
      );
    }
    if (e.hp <= 0) {
      killEnemy(e);
    }
  }

  function killEnemy(e) {
    if (e.dead) return;
    e.dead = true;
    kills++;
    combo++;
    comboTimer = 3.2;
    if (combo > maxCombo) maxCombo = combo;

    const isBig = e.isBoss || e.type === 'brute' || e.type === 'splitter';
    window.NeonAudio.enemyPop(isBig);
    window.NeonFX.burst(e.x, e.y, e.color, e.isBoss ? 55 : (isBig ? 20 : 10), e.isBoss ? 420 : 240, e.isBoss ? 5 : 3);
    window.NeonFX.ring(e.x, e.y, e.isBoss ? 220 : e.radius * 2.5, e.color, e.isBoss ? 6 : 2.2, e.isBoss ? 0.55 : 0.24);
    window.NeonFX.impulse(e.x, e.y, cam.x, cam.y, e.isBoss ? 380 : 110, e.isBoss ? 900 : 180);

    // Splitter spawns 3 fast mini-shards
    if (e.type === 'splitter') {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.random();
        spawnEnemy('shard', e.x + Math.cos(a) * 18, e.y + Math.sin(a) * 18);
      }
    }

    // Drop XP gems
    const gemCount = e.isBoss ? 18 : (e.type === 'brute' ? 4 : 1);
    for (let i = 0; i < gemCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = e.isBoss ? Math.random() * 65 : Math.random() * 14;
      gems.push({
        x: e.x + Math.cos(a) * dist,
        y: e.y + Math.sin(a) * dist,
        vx: Math.cos(a) * (e.isBoss ? 160 : 40),
        vy: Math.sin(a) * (e.isBoss ? 160 : 40),
        val: e.xpVal,
        color: e.xpVal >= 15 ? '#fbbf24' : (e.xpVal >= 7 ? '#a78bfa' : '#22d3ee'),
        magnetized: false
      });
    }

    // Rare tactical pickups (Brutes always drop one!)
    if (e.type === 'brute' || (!e.isBoss && Math.random() < 0.032)) {
      const roll = Math.random();
      const kind = roll < 0.42 ? 'heal' : (roll < 0.78 ? 'magnet' : 'overdrive');
      pickups.push({ x: e.x, y: e.y, kind, bob: Math.random() * 6 });
    }

    // Boss kill celebration!
    if (e.isBoss) {
      activeBoss = null;
      bossesDefeated++;
      el.bossWrap.classList.remove('visible');
      window.NeonAudio.setBossMode(false);
      window.NeonAudio.bossExplosion();
      hitStop = 0.12;
      if (shakeEnabled) shake = Math.max(shake, 22);
      pickups.push({ x: e.x - 28, y: e.y, kind: 'chest', bob: 0 });
      pickups.push({ x: e.x + 28, y: e.y, kind: 'magnet', bob: 2 });
      showBanner(`🏆 ${e.bossName} SHATTERED! GRAB THE SUPER CHEST!`, 3.5);
    }
  }

  function spawnEnemy(type, x, y) {
    const scale = 1 + elapsed / 75;
    const defs = {
      drifter:  { r: 13, hp: 20 * scale, spd: 105 + Math.min(85, elapsed * 0.45), dmg: 11, xp: 4, color: '#38bdf8' },
      shard:    { r: 9,  hp: 11 * scale, spd: 175 + Math.min(70, elapsed * 0.35), dmg: 8,  xp: 3, color: '#f472b6' },
      lancer:   { r: 13, hp: 26 * scale, spd: 120, dmg: 16, xp: 6, color: '#fbbf24' },
      splitter: { r: 20, hp: 62 * scale, spd: 82,  dmg: 16, xp: 9, color: '#e879f9' },
      sentinel: { r: 16, hp: 46 * scale, spd: 95,  dmg: 14, xp: 8, color: '#fb7185' },
      brute:    { r: 24, hp: 165 * scale, spd: 68, dmg: 24, xp: 18, color: '#f59e0b' }
    };
    const d = defs[type] || defs.drifter;
    enemies.push({
      type,
      x, y,
      vx: 0, vy: 0,
      radius: d.r,
      hp: d.hp,
      maxHp: d.hp,
      speed: d.spd,
      dmg: d.dmg,
      xpVal: d.xp,
      color: d.color,
      angle: 0,
      hitFlash: 0,
      stunTimer: 0,
      aiTimer: 1 + Math.random() * 1.4,
      dashVx: 0,
      dashVy: 0,
      dashTime: 0,
      telegraph: 0,
      isBoss: false,
      dead: false
    });
  }

  function spawnBoss() {
    const tier = bossesDefeated % 3;
    const loopMult = 1 + bossesDefeated * 0.65;
    const names = ['THE PRISM WARDEN', 'VOID LEVIATHAN', 'SINGULARITY CORE'];
    const colors = ['#fb7185', '#c084fc', '#fbbf24'];
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.max(W, H) * 0.52;
    const boss = {
      type: 'boss',
      bossTier: tier,
      bossName: names[tier],
      x: player.x + Math.cos(ang) * dist,
      y: player.y + Math.sin(ang) * dist,
      vx: 0, vy: 0,
      radius: 42,
      hp: Math.round(950 * loopMult),
      maxHp: Math.round(950 * loopMult),
      speed: tier === 1 ? 140 : 92,
      dmg: 26,
      xpVal: 20,
      color: colors[tier],
      angle: 0,
      hitFlash: 0,
      stunTimer: 0,
      aiTimer: 1.4,
      phaseAngle: 0,
      trail: [],
      isBoss: true,
      dead: false
    };
    enemies.push(boss);
    activeBoss = boss;
    el.bossName.textContent = `⚠ ${boss.bossName}`;
    el.bossWrap.classList.add('visible');
    window.NeonAudio.bossWarning();
    window.NeonAudio.setBossMode(true);
    showBanner(`⚠ BOSS INCOMING: ${boss.bossName}`, 3.2);
  }

  function nearestEnemy(fromX, fromY, maxDist = 900, exclude = null) {
    let best = null, bestD = maxDist;
    for (const e of enemies) {
      if (e.dead) continue;
      if (exclude && exclude.has(e)) continue;
      const d = Math.hypot(e.x - fromX, e.y - fromY);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  // Weapon updates
  function updateWeapons(dt) {
    const rate = getStat('fireRate');

    // 1. Pulse Blasters / Hyperion Rail-Volley
    if (player.weapons.pulse) {
      const lv = player.weapons.pulse;
      const evolved = lv >= 5;
      player.cooldowns.pulse -= dt * rate;
      if (player.cooldowns.pulse <= 0) {
        const target = nearestEnemy(player.x, player.y, 760);
        if (target) {
          const baseAng = Math.atan2(target.y - player.y, target.x - player.x);
          const count = evolved ? 4 : (lv >= 4 ? 4 : (lv >= 2 ? 2 : 1));
          const spread = evolved ? 0.14 : (count > 2 ? 0.18 : 0.09);
          const spd = evolved ? 980 : (lv >= 2 ? 760 : 640);
          const dmg = evolved ? 34 : (14 + lv * 5);
          const pierce = evolved ? 4 : (lv >= 3 ? 2 : 1);
          for (let i = 0; i < count; i++) {
            const offset = (i - (count - 1) / 2) * spread;
            const a = baseAng + offset;
            bullets.push({
              x: player.x + Math.cos(a) * 18,
              y: player.y + Math.sin(a) * 18,
              vx: Math.cos(a) * spd,
              vy: Math.sin(a) * spd,
              dmg,
              pierce,
              hitSet: new Set(),
              color: evolved ? '#67e8f9' : '#22d3ee',
              radius: evolved ? 5.5 : 4,
              life: 1.3,
              shatter: evolved
            });
          }
          window.NeonAudio.shoot(evolved);
          player.cooldowns.pulse = evolved ? 0.2 : Math.max(0.24, 0.42 - lv * 0.04);
        } else {
          player.cooldowns.pulse = 0.08;
        }
      }
    }

    // 2. Arc Lightning / Storm Conduit
    if (player.weapons.lightning) {
      const lv = player.weapons.lightning;
      const evolved = lv >= 5;
      player.cooldowns.lightning -= dt * rate;
      if (player.cooldowns.lightning <= 0) {
        const first = nearestEnemy(player.x, player.y, 520);
        if (first) {
          const streams = evolved ? 2 : 1;
          const jumps = evolved ? 10 : (2 + lv * 2);
          const dmg = evolved ? 44 : (18 + lv * 7);
          for (let s = 0; s < streams; s++) {
            const visited = new Set();
            let curr = s === 0 ? first : nearestEnemy(player.x, player.y, 520, new Set([first]));
            if (!curr) continue;
            const pts = [{ x: player.x, y: player.y }];
            for (let j = 0; j < jumps && curr; j++) {
              visited.add(curr);
              pts.push({ x: curr.x, y: curr.y });
              if (lv >= 3 && !curr.isBoss) curr.stunTimer = Math.max(curr.stunTimer, 0.24);
              damageEnemy(curr, dmg, '#c084fc');
              window.NeonFX.burst(curr.x, curr.y, '#c084fc', 4, 130, 2);
              curr = nearestEnemy(curr.x, curr.y, 260, visited);
            }
            window.NeonFX.arc(pts, evolved ? '#e879f9' : '#c084fc', evolved ? 3.5 : 2.4);
          }
          window.NeonAudio.lightning();
          player.cooldowns.lightning = evolved ? 0.72 : Math.max(0.85, 1.55 - lv * 0.14);
        } else {
          player.cooldowns.lightning = 0.15;
        }
      }
    }

    // 3. Orbital Blades / Solar Halo
    if (player.weapons.blades) {
      const lv = player.weapons.blades;
      const evolved = lv >= 5;
      const spinSpd = evolved ? 5.6 : (3.2 + lv * 0.45);
      player.bladeAngle += dt * spinSpd * (player.overdriveTimer > 0 ? 1.45 : 1);
      const count = evolved ? 7 : (lv >= 4 ? 5 : lv + 1);
      const orbitR = evolved ? 106 : (76 + lv * 6);
      const bladeDmg = (evolved ? 46 : (16 + lv * 6)) * dt * 7.5;
      for (let i = 0; i < count; i++) {
        const a = player.bladeAngle + (i / count) * Math.PI * 2;
        const bx = player.x + Math.cos(a) * orbitR;
        const by = player.y + Math.sin(a) * orbitR;
        // Slice enemy bullets!
        for (let j = enemyBullets.length - 1; j >= 0; j--) {
          if (Math.hypot(enemyBullets[j].x - bx, enemyBullets[j].y - by) < 22) {
            window.NeonFX.burst(enemyBullets[j].x, enemyBullets[j].y, '#34d399', 4, 120, 2);
            enemyBullets.splice(j, 1);
          }
        }
        // Slice enemies
        for (const e of enemies) {
          if (e.dead) continue;
          const d = Math.hypot(e.x - bx, e.y - by);
          if (d < e.radius + 17) {
            if (!e._bladeTick || elapsed - e._bladeTick > 0.16) {
              e._bladeTick = elapsed;
              const kx = d > 1 ? ((e.x - player.x) / Math.max(1, Math.hypot(e.x - player.x, e.y - player.y))) * 150 : 0;
              const ky = d > 1 ? ((e.y - player.y) / Math.max(1, Math.hypot(e.x - player.x, e.y - player.y))) * 150 : 0;
              damageEnemy(e, bladeDmg, evolved ? '#fde047' : '#34d399', kx, ky);
              window.NeonFX.burst(bx, by, evolved ? '#fde047' : '#34d399', 3, 120, 2);
            }
          }
        }
      }
    }

    // 4. Black Hole Pod / Event Horizon
    if (player.weapons.singularity) {
      const lv = player.weapons.singularity;
      const evolved = lv >= 5;
      player.cooldowns.singularity -= dt * rate;
      if (player.cooldowns.singularity <= 0) {
        const target = nearestEnemy(player.x, player.y, 640);
        if (target) {
          const shots = evolved ? 2 : 1;
          for (let s = 0; s < shots; s++) {
            const ang = Math.atan2(target.y - player.y, target.x - player.x) + (s === 1 ? 0.55 : 0);
            const dist = Math.min(280, Math.hypot(target.x - player.x, target.y - player.y));
            blackHoles.push({
              x: player.x + Math.cos(ang) * 20,
              y: player.y + Math.sin(ang) * 20,
              tx: player.x + Math.cos(ang) * dist,
              ty: player.y + Math.sin(ang) * dist,
              traveling: true,
              radius: evolved ? 190 : (115 + lv * 16),
              life: evolved ? 2.9 : (1.8 + lv * 0.2),
              dmg: evolved ? 130 : (45 + lv * 18),
              evolved,
              spin: 0
            });
          }
          player.cooldowns.singularity = evolved ? 3.2 : Math.max(3.4, 5.2 - lv * 0.35);
        } else {
          player.cooldowns.singularity = 0.25;
        }
      }
    }

    // 5. Homing Nova Missiles / Swarm Barrage
    if (player.weapons.missiles) {
      const lv = player.weapons.missiles;
      const evolved = lv >= 5;
      player.cooldowns.missiles -= dt * rate;
      if (player.cooldowns.missiles <= 0 && enemies.length > 0) {
        const count = evolved ? 7 : (lv >= 4 ? 4 : lv + 1);
        for (let i = 0; i < count; i++) {
          const a = player.angle + (Math.random() - 0.5) * 2.2;
          missiles.push({
            x: player.x,
            y: player.y,
            vx: Math.cos(a) * 260,
            vy: Math.sin(a) * 260,
            dmg: evolved ? 54 : (24 + lv * 8),
            blastR: evolved ? 95 : (56 + lv * 7),
            life: 2.6,
            evolved
          });
        }
        window.NeonAudio.missile();
        player.cooldowns.missiles = evolved ? 1.55 : Math.max(1.65, 2.5 - lv * 0.18);
      }
    }

    // 6. Thermal Nova / Supernova Core
    if (player.weapons.nova) {
      const lv = player.weapons.nova;
      const evolved = lv >= 5;
      player.cooldowns.nova -= dt * rate;
      if (player.cooldowns.nova <= 0) {
        const fireNova = (rad, dmg, col) => {
          window.NeonFX.ring(player.x, player.y, rad, col, evolved ? 7 : 4.5, 0.38);
          window.NeonFX.impulse(player.x, player.y, cam.x, cam.y, rad, 520);
          window.NeonAudio.nova();
          for (const e of enemies) {
            if (e.dead) continue;
            const d = Math.hypot(e.x - player.x, e.y - player.y);
            if (d < rad + e.radius) {
              const push = e.isBoss ? 50 : 280;
              const nx = d > 1 ? (e.x - player.x) / d : 1;
              const ny = d > 1 ? (e.y - player.y) / d : 0;
              damageEnemy(e, dmg, col, nx * push, ny * push);
            }
          }
        };
        const rad = evolved ? 270 : (145 + lv * 24);
        const dmg = evolved ? 85 : (26 + lv * 11);
        fireNova(rad, dmg, evolved ? '#fde047' : '#fbbf24');
        if (evolved) {
          setTimeout(() => {
            if (mode === 'playing' && player) fireNova(rad * 1.18, dmg * 0.75, '#fb923c');
          }, 190);
        }
        player.cooldowns.nova = evolved ? 2.5 : Math.max(2.7, 4.1 - lv * 0.3);
      }
    }
  }

  function updateProjectiles(dt) {
    // Player bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0) { bullets.splice(i, 1); continue; }
      let consumed = false;
      for (const e of enemies) {
        if (e.dead || b.hitSet.has(e)) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.radius + b.radius) {
          b.hitSet.add(e);
          const spd = Math.hypot(b.vx, b.vy) || 1;
          damageEnemy(e, b.dmg, b.color, (b.vx / spd) * 70, (b.vy / spd) * 70);
          window.NeonFX.burst(b.x, b.y, b.color, 4, 130, 2);
          if (b.shatter) {
            window.NeonFX.ring(b.x, b.y, 44, '#67e8f9', 2, 0.16);
            for (const near of enemies) {
              if (!near.dead && near !== e && Math.hypot(near.x - b.x, near.y - b.y) < 52) {
                damageEnemy(near, b.dmg * 0.45, '#67e8f9');
              }
            }
          }
          b.pierce--;
          if (b.pierce <= 0) { consumed = true; break; }
        }
      }
      if (consumed) bullets.splice(i, 1);
    }

    // Homing missiles
    for (let i = missiles.length - 1; i >= 0; i--) {
      const m = missiles[i];
      m.life -= dt;
      if (m.life <= 0) { missiles.splice(i, 1); continue; }
      // Steer toward highest-HP nearby target or boss
      let target = activeBoss && !activeBoss.dead ? activeBoss : nearestEnemy(m.x, m.y, 750);
      if (target) {
        const desired = Math.atan2(target.y - m.y, target.x - m.x);
        const cur = Math.atan2(m.vy, m.vx);
        let diff = desired - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const nextA = cur + Math.max(-7 * dt, Math.min(7 * dt, diff));
        const spd = Math.min(620, Math.hypot(m.vx, m.vy) + 460 * dt);
        m.vx = Math.cos(nextA) * spd;
        m.vy = Math.sin(nextA) * spd;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (Math.random() < 0.45) window.NeonFX.burst(m.x, m.y, '#f472b6', 1, 35, 2.2);

      let hit = false;
      for (const e of enemies) {
        if (!e.dead && Math.hypot(e.x - m.x, e.y - m.y) < e.radius + 10) { hit = true; break; }
      }
      if (hit) {
        window.NeonFX.ring(m.x, m.y, m.blastR, m.evolved ? '#fbbf24' : '#f472b6', 3.5, 0.25);
        window.NeonFX.burst(m.x, m.y, '#f472b6', 14, 240, 3);
        window.NeonFX.impulse(m.x, m.y, cam.x, cam.y, m.blastR * 1.3, 280);
        for (const e of enemies) {
          if (!e.dead && Math.hypot(e.x - m.x, e.y - m.y) < m.blastR + e.radius) {
            damageEnemy(e, m.dmg, '#f472b6');
          }
        }
        missiles.splice(i, 1);
      }
    }

    // Black Holes!
    for (let i = blackHoles.length - 1; i >= 0; i--) {
      const bh = blackHoles[i];
      bh.spin += dt * 7;
      if (bh.traveling) {
        const dx = bh.tx - bh.x, dy = bh.ty - bh.y;
        const d = Math.hypot(dx, dy);
        if (d < 18) {
          bh.traveling = false;
        } else {
          bh.x += (dx / d) * 540 * dt;
          bh.y += (dy / d) * 540 * dt;
        }
        continue;
      }
      bh.life -= dt;
      // Continuously warp the background cyber grid INWARD!
      window.NeonFX.impulse(bh.x, bh.y, cam.x, cam.y, bh.radius * 1.15, -360 * dt * 12);
      for (const e of enemies) {
        if (e.dead) continue;
        const dx = bh.x - e.x, dy = bh.y - e.y;
        const d = Math.hypot(dx, dy);
        if (d < bh.radius && d > 4) {
          const pull = (e.isBoss ? 110 : 480) * (1 - d / bh.radius) * dt;
          e.x += (dx / d) * pull;
          e.y += (dy / d) * pull;
          if (Math.random() < 0.08) damageEnemy(e, bh.dmg * 0.12, '#818cf8');
        }
      }
      if (bh.life <= 0) {
        window.NeonAudio.blackHolePop();
        window.NeonFX.ring(bh.x, bh.y, bh.radius * 1.1, '#a78bfa', 6, 0.42);
        window.NeonFX.burst(bh.x, bh.y, '#818cf8', 28, 340, 3.8);
        window.NeonFX.impulse(bh.x, bh.y, cam.x, cam.y, bh.radius * 1.4, 720);
        if (shakeEnabled) shake = Math.max(shake, bh.evolved ? 11 : 6);
        for (const e of enemies) {
          if (!e.dead && Math.hypot(e.x - bh.x, e.y - bh.y) < bh.radius + e.radius) {
            damageEnemy(e, bh.dmg, '#a78bfa');
          }
        }
        blackHoles.splice(i, 1);
      }
    }

    // Enemy Bullets
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const eb = enemyBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      eb.life -= dt;
      if (eb.life <= 0) { enemyBullets.splice(i, 1); continue; }
      if (Math.hypot(eb.x - player.x, eb.y - player.y) < player.radius + eb.r) {
        damagePlayer(eb.dmg);
        window.NeonFX.burst(eb.x, eb.y, '#fb7185', 8, 160, 2.5);
        enemyBullets.splice(i, 1);
      }
    }
  }

  function damagePlayer(amount) {
    if (player.invuln > 0 || mode !== 'playing') return;
    player.invuln = 0.55;
    player.hitFlash = 0.22;
    player.shieldDelay = 3.2;
    window.NeonAudio.playerHit();
    if (shakeEnabled) shake = Math.max(shake, 10);
    window.NeonFX.ring(player.x, player.y, 68, '#fb7185', 3.5, 0.26);

    let rem = amount;
    if (player.shield > 0) {
      const absorbed = Math.min(player.shield, rem);
      player.shield -= absorbed;
      rem -= absorbed;
    }
    if (rem > 0) player.hp = Math.max(0, player.hp - rem);
    if (player.hp <= 0) {
      endGame();
    }
  }

  function updateEnemies(dt) {
    // Dynamic wave director
    spawnTimer -= dt;
    if (spawnTimer <= 0 && enemies.length < 135) {
      const intensity = Math.min(1, elapsed / 240);
      const batch = 2 + Math.floor(elapsed / 28);
      for (let i = 0; i < batch; i++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.hypot(W, H) * 0.54 + 50 + Math.random() * 110;
        const r = Math.random();
        let kind = 'drifter';
        if (elapsed > 18 && r < 0.16) kind = 'lancer';
        else if (elapsed > 32 && r < 0.28) kind = 'splitter';
        else if (elapsed > 42 && r < 0.39) kind = 'sentinel';
        else if (elapsed > 65 && r < 0.45) kind = 'brute';
        spawnEnemy(kind, player.x + Math.cos(ang) * dist, player.y + Math.sin(ang) * dist);
      }
      spawnTimer = Math.max(0.42, 1.38 - intensity * 0.85);
    }

    // Periodic bonus pickup drop in the arena
    crateTimer -= dt;
    if (crateTimer <= 0 && pickups.length < 5) {
      const a = Math.random() * Math.PI * 2;
      const dist = 260 + Math.random() * 220;
      const kind = Math.random() < 0.5 ? 'magnet' : (Math.random() < 0.65 ? 'overdrive' : 'heal');
      pickups.push({ x: player.x + Math.cos(a) * dist, y: player.y + Math.sin(a) * dist, kind, bob: 0 });
      crateTimer = 22 + Math.random() * 10;
    }

    // Boss wave trigger
    if (!activeBoss && elapsed >= nextBossTime) {
      spawnBoss();
      nextBossTime = elapsed + 82;
    }

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.dead) { enemies.splice(i, 1); continue; }
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.stunTimer > 0) { e.stunTimer -= dt; continue; }

      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d;
      const ny = dy / d;

      if (e.isBoss) {
        updateBossAI(e, dt, dx, dy, d, nx, ny);
      } else if (e.type === 'lancer') {
        e.aiTimer -= dt;
        if (e.dashTime > 0) {
          e.dashTime -= dt;
          e.x += e.dashVx * dt;
          e.y += e.dashVy * dt;
          if (Math.random() < 0.4) window.NeonFX.burst(e.x, e.y, '#fbbf24', 1, 40, 2);
        } else if (e.telegraph > 0) {
          e.telegraph -= dt;
          if (e.telegraph <= 0) {
            e.dashTime = 0.48;
            e.dashVx = Math.cos(e.angle) * 510;
            e.dashVy = Math.sin(e.angle) * 510;
          }
        } else {
          e.angle = Math.atan2(dy, dx);
          e.x += nx * e.speed * dt;
          e.y += ny * e.speed * dt;
          if (e.aiTimer <= 0 && d < 460) {
            e.telegraph = 0.52;
            e.aiTimer = 2.8;
          }
        }
      } else if (e.type === 'sentinel') {
        e.angle += dt * 1.5;
        const desired = d > 270 ? 1 : (d < 190 ? -0.6 : 0);
        e.x += (nx * desired - ny * 0.45) * e.speed * dt;
        e.y += (ny * desired + nx * 0.45) * e.speed * dt;
        e.aiTimer -= dt;
        if (e.aiTimer <= 0 && d < 560) {
          e.aiTimer = 2.15;
          enemyBullets.push({ x: e.x, y: e.y, vx: nx * 245, vy: ny * 245, r: 6, dmg: 12, color: '#fb7185', life: 3.4 });
        }
      } else {
        e.angle = Math.atan2(dy, dx);
        e.x += nx * e.speed * dt;
        e.y += ny * e.speed * dt;
      }

      // Apply knockback velocity decay
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vx *= Math.pow(0.02, dt);
      e.vy *= Math.pow(0.02, dt);

      // Soft separation from neighbors (fast local check)
      for (let j = i - 1; j >= Math.max(0, i - 10); j--) {
        const o = enemies[j];
        if (o.dead) continue;
        const sx = e.x - o.x, sy = e.y - o.y;
        const sd = Math.hypot(sx, sy);
        const minD = e.radius + o.radius;
        if (sd > 0.1 && sd < minD) {
          const push = (minD - sd) * 0.35;
          e.x += (sx / sd) * push;
          e.y += (sy / sd) * push;
        }
      }

      // Contact with player
      if (Math.hypot(e.x - player.x, e.y - player.y) < e.radius + player.radius - 3) {
        damagePlayer(e.dmg);
      }

      // Despawn far-away stragglers (never despawn boss)
      if (!e.isBoss && d > 1500) enemies.splice(i, 1);
    }
  }

  function updateBossAI(b, dt, dx, dy, d, nx, ny) {
    b.angle += dt * (b.bossTier === 0 ? 1.4 : 0.9);
    b.phaseAngle += dt * 2.2;
    const desiredDist = b.bossTier === 1 ? 120 : 250;
    const pull = d > desiredDist ? 1 : (d < desiredDist - 80 ? -0.4 : 0);
    const orbit = b.bossTier === 1 ? 0.85 : 0.55;
    b.x += (nx * pull - ny * orbit) * b.speed * dt;
    b.y += (ny * pull + nx * orbit) * b.speed * dt;

    if (b.bossTier === 1) {
      b.trail.unshift({ x: b.x, y: b.y });
      if (b.trail.length > 16) b.trail.pop();
    }

    b.aiTimer -= dt;
    if (b.aiTimer <= 0) {
      if (b.bossTier === 0) {
        // Prism Warden: 8-petal rotating plasma ring
        const count = 10;
        for (let k = 0; k < count; k++) {
          const a = b.angle + (k / count) * Math.PI * 2;
          enemyBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 235, vy: Math.sin(a) * 235, r: 7, dmg: 14, color: '#fb7185', life: 4 });
        }
        b.aiTimer = 1.35;
      } else if (b.bossTier === 1) {
        // Void Leviathan: aimed fan burst + drifter spawn
        const base = Math.atan2(dy, dx);
        for (let k = -2; k <= 2; k++) {
          const a = base + k * 0.22;
          enemyBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 285, vy: Math.sin(a) * 285, r: 7, dmg: 15, color: '#c084fc', life: 3.6 });
        }
        if (enemies.length < 40) spawnEnemy('shard', b.x, b.y);
        b.aiTimer = 1.5;
      } else {
        // Singularity Core: dense spiral wave
        const count = 14;
        for (let k = 0; k < count; k++) {
          const a = b.phaseAngle + (k / count) * Math.PI * 2;
          enemyBullets.push({ x: b.x, y: b.y, vx: Math.cos(a) * 250, vy: Math.sin(a) * 250, r: 7, dmg: 16, color: '#fbbf24', life: 4 });
        }
        b.aiTimer = 1.25;
      }
    }
  }

  function updateGemsAndPickups(dt) {
    const magR = getStat('magnet');
    for (let i = gems.length - 1; i >= 0; i--) {
      const g = gems[i];
      const dx = player.x - g.x, dy = player.y - g.y;
      const d = Math.hypot(dx, dy);
      if (d < magR) g.magnetized = true;
      if (g.magnetized) {
        const pullSpd = 680;
        g.x += (dx / Math.max(1, d)) * pullSpd * dt;
        g.y += (dy / Math.max(1, d)) * pullSpd * dt;
      } else {
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.vx *= Math.pow(0.05, dt);
        g.vy *= Math.pow(0.05, dt);
      }
      if (d < player.radius + 14) {
        player.xp += g.val;
        window.NeonAudio.xpPickup();
        gems.splice(i, 1);
        while (player.xp >= player.xpNeeded) {
          player.xp -= player.xpNeeded;
          player.level++;
          player.xpNeeded = Math.round(26 * Math.pow(1.24, player.level - 1) + player.level * 9);
          const healBonus = (player.passives.magnet || 0) * 12;
          if (healBonus > 0) player.hp = Math.min(player.maxHp, player.hp + healBonus);
          pendingUpgrades++;
        }
      }
    }

    for (let i = pickups.length - 1; i >= 0; i--) {
      const pk = pickups[i];
      pk.bob += dt * 4;
      const d = Math.hypot(player.x - pk.x, player.y - pk.y);
      if (d < player.radius + 26) {
        if (pk.kind === 'heal') {
          player.hp = Math.min(player.maxHp, player.hp + 40);
          player.shield = player.maxShield;
          window.NeonFX.floatText(player.x, player.y - 20, '+40 HP · SHIELD FULL', '#34d399', true);
          window.NeonFX.ring(player.x, player.y, 90, '#34d399', 4, 0.35);
          window.NeonAudio.levelUp();
        } else if (pk.kind === 'magnet') {
          for (const g of gems) g.magnetized = true;
          window.NeonFX.floatText(player.x, player.y - 20, '🧲 VORTEX MAGNET!', '#22d3ee', true);
          window.NeonFX.ring(player.x, player.y, 260, '#22d3ee', 5, 0.45);
          window.NeonAudio.magnetSweep();
        } else if (pk.kind === 'overdrive') {
          player.overdriveTimer = 8.0;
          window.NeonFX.floatText(player.x, player.y - 20, '⚡ OVERDRIVE x2!', '#fbbf24', true);
          window.NeonFX.ring(player.x, player.y, 160, '#fbbf24', 5, 0.4);
          window.NeonAudio.levelUp();
        } else if (pk.kind === 'chest') {
          pendingUpgrades += 2;
          window.NeonFX.floatText(player.x, player.y - 20, '🎁 DOUBLE UPGRADE!', '#fde047', true);
          window.NeonAudio.levelUp();
        }
        pickups.splice(i, 1);
      }
    }

    if (pendingUpgrades > 0 && mode === 'playing') {
      openLevelUp();
    }
  }

  // Upgrade Picker
  function buildUpgradePool() {
    const pool = [];
    for (const key of Object.keys(WEAPONS)) {
      const w = WEAPONS[key];
      const cur = player.weapons[key] || 0;
      if (cur < w.maxLevel) {
        const next = cur + 1;
        const isEvo = next === w.maxLevel;
        pool.push({
          category: 'weapon',
          id: key,
          icon: w.icon,
          name: isEvo ? w.evolvedName : w.name,
          badge: isEvo ? '★ EVOLUTION' : (cur === 0 ? 'NEW WEAPON' : `LV ${cur} → ${next}`),
          desc: w.levels[cur],
          isEvo,
          weight: isEvo ? 3.5 : (cur > 0 ? 1.8 : 1.35)
        });
      }
    }
    for (const key of Object.keys(PASSIVES)) {
      const ps = PASSIVES[key];
      const cur = player.passives[key] || 0;
      if (cur < ps.maxLevel) {
        pool.push({
          category: 'passive',
          id: key,
          icon: ps.icon,
          name: ps.name,
          badge: cur === 0 ? 'PASSIVE' : `LV ${cur} → ${cur + 1}`,
          desc: ps.desc,
          isEvo: false,
          weight: 1.0
        });
      }
    }
    // Weighted sample of 3 distinct cards
    const picked = [];
    const copy = pool.slice();
    while (picked.length < 3 && copy.length > 0) {
      const totalW = copy.reduce((s, x) => s + x.weight, 0);
      let r = Math.random() * totalW;
      let idx = 0;
      for (let i = 0; i < copy.length; i++) {
        r -= copy[i].weight;
        if (r <= 0) { idx = i; break; }
      }
      picked.push(copy.splice(idx, 1)[0]);
    }
    if (picked.length === 0) {
      picked.push({
        category: 'heal', id: 'overcharge', icon: '⚡', name: 'Core Overcharge',
        badge: 'MAX BUILD', desc: 'Restore full HP & Shield and activate 8s Overdrive!', isEvo: true
      });
    }
    return picked;
  }

  function openLevelUp() {
    pendingUpgrades--;
    mode = 'levelup';
    setUiOpen(true);
    window.NeonAudio.levelUp();
    activeUpgradeChoices = buildUpgradePool();
    el.levelupTitle.textContent = `LEVEL ${player.level} — PICK AN UPGRADE`;
    el.levelupSub.textContent = pendingUpgrades > 0
      ? `Super Chest active · ${pendingUpgrades + 1} picks remaining (tap a card or press 1 / 2 / 3)`
      : 'Tap a card or press 1, 2, or 3';
    el.upgradeGrid.innerHTML = '';
    activeUpgradeChoices.forEach((choice, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `upgrade-card${choice.isEvo ? ' evolution' : ''}`;
      card.innerHTML = `
        <div class="upgrade-head">
          <span class="upgrade-icon">${choice.icon}</span>
          <span class="upgrade-key">${idx + 1}</span>
        </div>
        <div class="upgrade-badge">${choice.badge}</div>
        <div class="upgrade-name">${choice.name}</div>
        <div class="upgrade-desc">${choice.desc}</div>
      `;
      card.addEventListener('click', () => applyUpgrade(idx));
      el.upgradeGrid.appendChild(card);
    });
    el.levelupOverlay.classList.add('visible');
  }

  function applyUpgrade(index) {
    if (mode !== 'levelup') return;
    const ch = activeUpgradeChoices[index];
    if (!ch) return;
    if (ch.category === 'weapon') {
      player.weapons[ch.id] = (player.weapons[ch.id] || 0) + 1;
      if (ch.isEvo) showBanner(`★ EVOLVED: ${ch.name.toUpperCase()}!`, 3.0);
    } else if (ch.category === 'passive') {
      player.passives[ch.id] = (player.passives[ch.id] || 0) + 1;
      if (ch.id === 'hull') {
        player.maxHp += 25;
        player.hp = Math.min(player.maxHp, player.hp + 25);
        player.maxShield += 15;
        player.shield = player.maxShield;
      }
    } else if (ch.category === 'heal') {
      player.hp = player.maxHp;
      player.shield = player.maxShield;
      player.overdriveTimer = 8;
    }
    window.NeonFX.ring(player.x, player.y, 130, ch.isEvo ? '#fde047' : '#22d3ee', 4, 0.35);
    refreshLoadoutUI();
    el.levelupOverlay.classList.remove('visible');
    if (pendingUpgrades > 0) {
      openLevelUp();
    } else {
      mode = 'playing';
      setUiOpen(false);
    }
  }

  function refreshLoadoutUI() {
    if (!player) return;
    const chips = [];
    for (const [k, lv] of Object.entries(player.weapons)) {
      const w = WEAPONS[k];
      const evo = lv >= w.maxLevel;
      chips.push(`<div class="weapon-chip${evo ? ' evolved' : ''}">${w.icon} ${evo ? w.evolvedName : w.name} <span class="weapon-lvl">${evo ? 'MAX' : 'Lv' + lv}</span></div>`);
    }
    for (const [k, lv] of Object.entries(player.passives)) {
      const p = PASSIVES[k];
      chips.push(`<div class="weapon-chip">${p.icon} ${p.name} <span class="weapon-lvl">Lv${lv}</span></div>`);
    }
    el.loadoutBar.innerHTML = chips.join('');
  }

  function endGame() {
    mode = 'gameover';
    setUiOpen(true);
    window.NeonAudio.setBossMode(false);
    window.NeonAudio.bossExplosion();
    let isRecord = false;
    if (elapsed > bestStats.time || kills > bestStats.kills) {
      bestStats = {
        time: Math.max(bestStats.time, Math.floor(elapsed)),
        kills: Math.max(bestStats.kills, kills),
        level: Math.max(bestStats.level, player.level)
      };
      isRecord = true;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(bestStats)); } catch (_) {}
    }
    el.summaryStats.innerHTML = `
      <div class="summary-box"><div class="summary-num">${formatTime(elapsed)}</div><div class="summary-lbl">Survived</div></div>
      <div class="summary-box"><div class="summary-num">${kills}</div><div class="summary-lbl">Swarm Cleared</div></div>
      <div class="summary-box"><div class="summary-num">Lv ${player.level}</div><div class="summary-lbl">Peak Level</div></div>
      <div class="summary-box"><div class="summary-num">${maxCombo}x</div><div class="summary-lbl">Max Combo</div></div>
    `;
    document.getElementById('gameover-sub').textContent = isRecord
      ? `New personal best! (${bossesDefeated} boss${bossesDefeated === 1 ? '' : 'es'} defeated)`
      : `${bossesDefeated} boss${bossesDefeated === 1 ? '' : 'es'} defeated · Best time ${formatTime(bestStats.time)}`;
    el.gameoverOverlay.classList.add('visible');
    renderTitleBest();
  }

  // Player Movement (Silky Trackpad Cursor-Follow + Seamless Keyboard)
  function updatePlayer(dt) {
    if (player.invuln > 0) player.invuln -= dt;
    if (player.hitFlash > 0) player.hitFlash -= dt;
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    if (player.overdriveTimer > 0) player.overdriveTimer = Math.max(0, player.overdriveTimer - dt);

    // Shield + Hull Nanobot regeneration
    const hullLv = player.passives.hull || 0;
    if (player.shieldDelay > 0) {
      player.shieldDelay -= dt;
    } else if (player.shield < player.maxShield) {
      player.shield = Math.min(player.maxShield, player.shield + (5 + hullLv * 2.5) * dt);
    }
    if (hullLv > 0 && player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + hullLv * 1.1 * dt);
    }

    const maxSpd = getStat('speed');

    if (player.dashTimer > 0) {
      player.dashTimer -= dt;
      player.vx = player.dashDirX * maxSpd * 3.1;
      player.vy = player.dashDirY * maxSpd * 3.1;
      afterimages.push({ x: player.x, y: player.y, angle: player.angle, life: 0.22, color: player.ship.color });
    } else if (input.useKeyboard) {
      let kx = 0, ky = 0;
      if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) ky -= 1;
      if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) ky += 1;
      if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) kx -= 1;
      if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) kx += 1;
      const len = Math.hypot(kx, ky);
      const tx = len > 0 ? (kx / len) * maxSpd : 0;
      const ty = len > 0 ? (ky / len) * maxSpd : 0;
      const smooth = 1 - Math.exp(-14 * dt);
      player.vx += (tx - player.vx) * smooth;
      player.vy += (ty - player.vy) * smooth;
      if (len > 0) player.angle = Math.atan2(ty, tx);
    } else if (input.pointerMoved) {
      // Trackpad-First smooth cursor glide with 14px hover deadzone!
      const wx = cam.x + input.pointerX;
      const wy = cam.y + input.pointerY;
      const dx = wx - player.x;
      const dy = wy - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 14) {
        const ramp = Math.min(1, (dist - 14) / 85);
        const tx = (dx / dist) * maxSpd * ramp;
        const ty = (dy / dist) * maxSpd * ramp;
        const smooth = 1 - Math.exp(-13 * dt);
        player.vx += (tx - player.vx) * smooth;
        player.vy += (ty - player.vy) * smooth;
        player.angle = Math.atan2(dy, dx);
      } else {
        const brake = Math.exp(-16 * dt);
        player.vx *= brake;
        player.vy *= brake;
      }
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Thruster wake particles
    if (Math.hypot(player.vx, player.vy) > 85 && Math.random() < 0.55) {
      const col = player.overdriveTimer > 0 ? '#fbbf24' : player.ship.accent;
      window.NeonFX.burst(
        player.x - Math.cos(player.angle) * 14,
        player.y - Math.sin(player.angle) * 14,
        col, 1, 55, 2.2
      );
    }

    // Smooth camera follow
    const targetCamX = player.x - W / 2;
    const targetCamY = player.y - H / 2;
    const camSmooth = 1 - Math.exp(-9 * dt);
    cam.x += (targetCamX - cam.x) * camSmooth;
    cam.y += (targetCamY - cam.y) * camSmooth;

    // Subtle live wake glow on the cyber grid right beneath the ship
    const speedMag = Math.hypot(player.vx, player.vy);
    if (speedMag > 45) {
      window.NeonFX.impulse(player.x, player.y, cam.x, cam.y, 95, speedMag * 0.14 * dt * 15);
    }

    for (let i = afterimages.length - 1; i >= 0; i--) {
      afterimages[i].life -= dt;
      if (afterimages[i].life <= 0) afterimages.splice(i, 1);
    }
  }

  function updateHUD() {
    if (!player) return;
    const hpPct = Math.max(0, (player.hp / player.maxHp) * 100);
    const shPct = player.maxShield > 0 ? Math.max(0, (player.shield / player.maxShield) * 100) : 0;
    el.hpFill.style.width = `${hpPct}%`;
    el.hpFill.classList.toggle('low', hpPct < 30);
    el.shieldFill.style.width = `${shPct}%`;
    el.hpText.textContent = `${Math.ceil(player.hp)}/${player.maxHp}`;
    el.xpFill.style.width = `${Math.min(100, (player.xp / player.xpNeeded) * 100)}%`;
    el.lvlText.textContent = `LV ${player.level}`;
    el.timeText.textContent = formatTime(elapsed);
    el.killsText.textContent = `${kills}`;

    if (combo >= 3) {
      el.comboPill.classList.add('active');
      el.comboText.textContent = combo >= 25 ? `🔥 ${combo}x OVERDRIVE` : `${combo}x COMBO`;
    } else {
      el.comboPill.classList.remove('active');
    }

    if (activeBoss && !activeBoss.dead) {
      const pct = Math.max(0, (activeBoss.hp / activeBoss.maxHp) * 100);
      el.bossFill.style.width = `${pct}%`;
      el.bossHpText.textContent = `${Math.ceil(activeBoss.hp)} / ${activeBoss.maxHp}`;
    }
  }

  // Rendering
  function render() {
    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, W, H);

    // Subtle radial arena vignette
    const grad = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, Math.max(W, H) * 0.72);
    grad.addColorStop(0, 'rgba(14, 27, 52, 0.35)');
    grad.addColorStop(1, 'rgba(3, 5, 13, 0.85)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const sx = shake > 0.2 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0.2 ? (Math.random() - 0.5) * shake : 0;
    ctx.save();
    ctx.translate(sx, sy);

    window.NeonFX.drawGrid(ctx);
    if (!player) {
      ctx.restore();
      return;
    }

    // Black Holes
    for (const bh of blackHoles) {
      const bx = bh.x - cam.x, by = bh.y - cam.y;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(bh.spin);
      const rg = ctx.createRadialGradient(0, 0, 6, 0, 0, bh.traveling ? 26 : bh.radius * 0.65);
      rg.addColorStop(0, '#02040a');
      rg.addColorStop(0.28, 'rgba(99, 102, 241, 0.75)');
      rg.addColorStop(0.65, 'rgba(167, 139, 250, 0.22)');
      rg.addColorStop(1, 'rgba(167, 139, 250, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, bh.traveling ? 26 : bh.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = bh.evolved ? '#fde047' : '#a78bfa';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 1.45);
      ctx.stroke();
      ctx.restore();
    }

    // XP Gems
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const g of gems) {
      const gx = g.x - cam.x, gy = g.y - cam.y;
      if (gx < -20 || gx > W + 20 || gy < -20 || gy > H + 20) continue;
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 5.5);
      ctx.lineTo(gx + 4.5, gy);
      ctx.lineTo(gx, gy + 5.5);
      ctx.lineTo(gx - 4.5, gy);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Pickups
    for (const pk of pickups) {
      const px = pk.x - cam.x, py = pk.y - cam.y + Math.sin(pk.bob) * 4;
      const col = pk.kind === 'heal' ? '#34d399' : (pk.kind === 'magnet' ? '#22d3ee' : (pk.kind === 'chest' ? '#fde047' : '#fbbf24'));
      const ico = pk.kind === 'heal' ? '💚' : (pk.kind === 'magnet' ? '🧲' : (pk.kind === 'chest' ? '🎁' : '⚡'));
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.shadowColor = col;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(px, py, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.font = '16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ico, px, py + 1);
      ctx.restore();
    }

    // Enemies
    for (const e of enemies) {
      const ex = e.x - cam.x, ey = e.y - cam.y;
      if (ex < -90 || ex > W + 90 || ey < -90 || ey > H + 90) continue;
      drawEnemy(e, ex, ey);
    }

    // Bullets & Missiles
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of bullets) {
      const bx = b.x - cam.x, by = b.y - cam.y;
      const ang = Math.atan2(b.vy, b.vx);
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ang);
      ctx.fillStyle = b.color;
      ctx.fillRect(-10, -b.radius * 0.65, 20, b.radius * 1.3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-5, -1.5, 11, 3);
      ctx.restore();
    }
    for (const m of missiles) {
      const mx = m.x - cam.x, my = m.y - cam.y;
      const ang = Math.atan2(m.vy, m.vx);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.fillStyle = m.evolved ? '#fde047' : '#f472b6';
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-7, -5);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-7, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (const eb of enemyBullets) {
      const bx = eb.x - cam.x, by = eb.y - cam.y;
      ctx.fillStyle = eb.color;
      ctx.beginPath();
      ctx.arc(bx, by, eb.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(bx, by, eb.r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Orbital Blades
    if (player.weapons.blades) {
      const lv = player.weapons.blades;
      const evolved = lv >= 5;
      const count = evolved ? 7 : (lv >= 4 ? 5 : lv + 1);
      const orbitR = evolved ? 106 : (76 + lv * 6);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = evolved ? 'rgba(253, 224, 71, 0.25)' : 'rgba(52, 211, 153, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x - cam.x, player.y - cam.y, orbitR, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < count; i++) {
        const a = player.bladeAngle + (i / count) * Math.PI * 2;
        const bx = player.x - cam.x + Math.cos(a) * orbitR;
        const by = player.y - cam.y + Math.sin(a) * orbitR;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(a + Math.PI / 2);
        ctx.fillStyle = evolved ? '#fde047' : '#34d399';
        ctx.beginPath();
        ctx.moveTo(0, -15);
        ctx.lineTo(7, 0);
        ctx.lineTo(0, 15);
        ctx.lineTo(-7, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // Player afterimages & Ship
    for (const g of afterimages) {
      ctx.save();
      ctx.globalAlpha = (g.life / 0.22) * 0.45;
      drawShipShape(g.x - cam.x, g.y - cam.y, g.angle, g.color, false);
      ctx.restore();
    }
    drawPlayerShip();

    // FX particles, shockwaves, lightning, floating damage
    window.NeonFX.drawWorld(ctx, cam.x, cam.y);

    // Offscreen threat/pickup edge pointers
    drawEdgeIndicators();

    // Crisp Trackpad Reticle (when playing in trackpad/mouse mode)
    if (mode === 'playing' && !input.useKeyboard && !input.touchActive) {
      drawReticle();
    }

    ctx.restore();
  }

  function drawEnemy(e, ex, ey) {
    // Lancer telegraph laser
    if (e.type === 'lancer' && e.telegraph > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.setLineDash([7, 7]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex + Math.cos(e.angle) * 280, ey + Math.sin(e.angle) * 280);
      ctx.stroke();
      ctx.restore();
    }

    // Leviathan segments
    if (e.isBoss && e.bossTier === 1 && e.trail.length > 0) {
      for (let i = e.trail.length - 1; i >= 0; i--) {
        const seg = e.trail[i];
        const r = e.radius * (1 - (i / e.trail.length) * 0.55);
        ctx.save();
        ctx.globalAlpha = 0.42;
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(seg.x - cam.x, seg.y - cam.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(e.angle);
    const col = e.hitFlash > 0 ? '#ffffff' : e.color;
    ctx.strokeStyle = col;
    ctx.fillStyle = e.hitFlash > 0 ? 'rgba(255,255,255,0.65)' : `${e.color}28`;
    ctx.lineWidth = e.isBoss ? 3.5 : 2.3;
    ctx.shadowColor = col;
    ctx.shadowBlur = e.isBoss ? 22 : 10;

    ctx.beginPath();
    if (e.isBoss) {
      const sides = e.bossTier === 0 ? 6 : (e.bossTier === 1 ? 5 : 8);
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const rad = k % 2 === 0 ? e.radius : e.radius * 0.78;
        if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
    } else if (e.type === 'drifter' || e.type === 'shard') {
      ctx.moveTo(e.radius, 0);
      ctx.lineTo(0, -e.radius * 0.78);
      ctx.lineTo(-e.radius, 0);
      ctx.lineTo(0, e.radius * 0.78);
      ctx.closePath();
    } else if (e.type === 'lancer') {
      ctx.moveTo(e.radius * 1.4, 0);
      ctx.lineTo(-e.radius, -e.radius * 0.7);
      ctx.lineTo(-e.radius * 0.4, 0);
      ctx.lineTo(-e.radius, e.radius * 0.7);
      ctx.closePath();
    } else if (e.type === 'sentinel') {
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        if (k === 0) ctx.moveTo(Math.cos(a) * e.radius, Math.sin(a) * e.radius);
        else ctx.lineTo(Math.cos(a) * e.radius, Math.sin(a) * e.radius);
      }
      ctx.closePath();
    } else {
      const sides = e.type === 'brute' ? 8 : 6;
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        if (k === 0) ctx.moveTo(Math.cos(a) * e.radius, Math.sin(a) * e.radius);
        else ctx.lineTo(Math.cos(a) * e.radius, Math.sin(a) * e.radius);
      }
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Mini HP bar for brutes & splitters when damaged
    if (!e.isBoss && e.hp < e.maxHp && (e.type === 'brute' || e.type === 'splitter')) {
      const w = e.radius * 2;
      ctx.fillStyle = 'rgba(15,23,42,0.8)';
      ctx.fillRect(ex - w / 2, ey - e.radius - 10, w, 4);
      ctx.fillStyle = e.color;
      ctx.fillRect(ex - w / 2, ey - e.radius - 10, w * Math.max(0, e.hp / e.maxHp), 4);
    }
  }

  function drawShipShape(sx, sy, angle, color, withGlow = true) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);
    if (withGlow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
    }
    ctx.fillStyle = `${color}44`;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-13, -12);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-13, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(3, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPlayerShip() {
    const px = player.x - cam.x;
    const py = player.y - cam.y;

    // Subtle dash cooldown arc around ship
    const dashCdMax = getStat('dashCd');
    if (player.dashCooldown > 0) {
      const pct = 1 - player.dashCooldown / dashCdMax;
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 25, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (player.shield > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, 23, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const col = player.hitFlash > 0 ? '#fb7185' : (player.overdriveTimer > 0 ? '#fde047' : player.ship.color);
    drawShipShape(px, py, player.angle, col, true);
  }

  function drawReticle() {
    const px = player.x - cam.x;
    const py = player.y - cam.y;
    const rx = input.pointerX;
    const ry = input.pointerY;
    const dist = Math.hypot(rx - px, ry - py);

    ctx.save();
    if (dist > 36) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(rx, ry);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const ready = player.dashCooldown <= 0;
    ctx.strokeStyle = ready ? '#22d3ee' : 'rgba(148, 163, 184, 0.6)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(rx, ry, ready ? 11 : 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = ready ? '#34d399' : '#94a3b8';
    ctx.beginPath();
    ctx.arc(rx, ry, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawEdgeIndicators() {
    const targets = [];
    if (activeBoss && !activeBoss.dead) targets.push({ x: activeBoss.x, y: activeBoss.y, color: '#fb7185', label: 'BOSS' });
    for (const pk of pickups) {
      const col = pk.kind === 'chest' ? '#fde047' : (pk.kind === 'magnet' ? '#22d3ee' : '#34d399');
      targets.push({ x: pk.x, y: pk.y, color: col, label: '' });
    }
    for (const t of targets) {
      const sx = t.x - cam.x, sy = t.y - cam.y;
      if (sx > 30 && sx < W - 30 && sy > 30 && sy < H - 30) continue;
      const ang = Math.atan2(sy - H / 2, sx - W / 2);
      const ix = Math.max(36, Math.min(W - 36, W / 2 + Math.cos(ang) * (W * 0.45)));
      const iy = Math.max(84, Math.min(H - 56, H / 2 + Math.sin(ang) * (H * 0.42)));
      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(ang);
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-7, -7);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Main Frame Loop
  let lastTs = performance.now();
  function frame(ts) {
    requestAnimationFrame(frame);
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    if (bannerTimer > 0) {
      bannerTimer -= rawDt;
      if (bannerTimer <= 0) el.eventBanner.classList.remove('show');
    }

    if (mode === 'playing') {
      if (hitStop > 0) {
        hitStop -= rawDt;
      } else {
        const dt = rawDt * timeScale;
        elapsed += dt;
        if (comboTimer > 0) {
          comboTimer -= dt;
          if (comboTimer <= 0) combo = 0;
        }
        if (shake > 0) shake = Math.max(0, shake - rawDt * 42);
        updatePlayer(dt);
        updateWeapons(dt);
        updateProjectiles(dt);
        updateEnemies(dt);
        updateGemsAndPickups(dt);
        window.NeonFX.update(dt, cam.x, cam.y);
        updateHUD();
      }
    } else if (mode === 'title') {
      cam.x += rawDt * 22;
      cam.y += rawDt * 12;
      window.NeonFX.update(rawDt, cam.x, cam.y);
    }

    render();
  }

  // Input Event Wiring (Trackpad-First!)
  window.addEventListener('pointermove', (e) => {
    input.pointerX = e.clientX;
    input.pointerY = e.clientY;
    input.pointerMoved = true;
    if (e.pointerType !== 'touch') input.useKeyboard = false;
  });

  canvas.addEventListener('pointerdown', (e) => {
    window.NeonAudio.unlock();
    input.pointerX = e.clientX;
    input.pointerY = e.clientY;
    input.pointerMoved = true;
    if (e.pointerType === 'touch') {
      input.touchActive = true;
      const now = performance.now();
      if (now - input.lastTapTime < 280) triggerDash();
      input.lastTapTime = now;
    } else {
      input.useKeyboard = false;
      triggerDash();
    }
  });

  window.addEventListener('pointerup', () => { input.touchActive = false; });

  window.addEventListener('keydown', (e) => {
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      input.keys.add(e.code);
      input.useKeyboard = true;
    }
    if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (mode === 'playing') {
        e.preventDefault();
        triggerDash();
      }
    }
    if (mode === 'levelup') {
      if (e.key === '1') applyUpgrade(0);
      if (e.key === '2') applyUpgrade(1);
      if (e.key === '3') applyUpgrade(2);
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'playing') togglePause();
      else if (mode === 'paused') togglePause();
    }
  });

  window.addEventListener('keyup', (e) => input.keys.delete(e.code));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'playing') togglePause();
  });

  function togglePause() {
    if (mode === 'playing') {
      mode = 'paused';
      setUiOpen(true);
      el.pauseOverlay.classList.add('visible');
    } else if (mode === 'paused') {
      mode = 'playing';
      setUiOpen(false);
      el.pauseOverlay.classList.remove('visible');
    }
  }

  // UI Setup
  function renderShipPicker() {
    el.shipGrid.innerHTML = '';
    for (const s of SHIPS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `ship-card${s.id === selectedShipId ? ' selected' : ''}`;
      card.innerHTML = `
        <div class="ship-name"><span>${s.icon}</span><span style="color:${s.color}">${s.name}</span></div>
        <div class="ship-perk">${s.perk}</div>
        <span class="ship-tag">${s.tag}</span>
      `;
      card.addEventListener('click', () => {
        selectedShipId = s.id;
        renderShipPicker();
      });
      el.shipGrid.appendChild(card);
    }
  }

  function renderTitleBest() {
    el.bestLine.textContent = bestStats.kills > 0
      ? `Personal Best: ${formatTime(bestStats.time)} survived · ${bestStats.kills} cleared · Level ${bestStats.level}`
      : 'Glide your finger on the trackpad to steer — zero clicking needed. Auto-fires everything.';
  }

  document.getElementById('btn-start').addEventListener('click', startGame);
  document.getElementById('btn-resume').addEventListener('click', togglePause);
  document.getElementById('btn-restart-pause').addEventListener('click', startGame);
  document.getElementById('btn-retry').addEventListener('click', startGame);
  document.getElementById('btn-change-ship').addEventListener('click', () => {
    el.gameoverOverlay.classList.remove('visible');
    el.titleOverlay.classList.add('visible');
    mode = 'title';
    setUiOpen(true);
  });

  el.btnPause.addEventListener('click', () => { if (mode === 'playing' || mode === 'paused') togglePause(); });
  el.btnSfx.addEventListener('click', () => {
    const on = window.NeonAudio.toggleSfx();
    el.btnSfx.textContent = on ? '🔊 SFX' : '🔇 SFX';
    el.btnSfx.classList.toggle('off', !on);
  });
  el.btnMusic.addEventListener('click', () => {
    const on = window.NeonAudio.toggleMusic();
    el.btnMusic.textContent = on ? '🎵 Synth' : '🎵 Off';
    el.btnMusic.classList.toggle('off', !on);
  });
  el.btnShake.addEventListener('click', () => {
    shakeEnabled = !shakeEnabled;
    el.btnShake.textContent = shakeEnabled ? '📳 Shake' : '📳 Calm';
    el.btnShake.classList.toggle('off', !shakeEnabled);
  });

  // Boot
  resize();
  renderShipPicker();
  renderTitleBest();
  setUiOpen(true);
  requestAnimationFrame(frame);
})();
