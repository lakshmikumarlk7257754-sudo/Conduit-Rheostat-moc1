(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const UI = {
    integrityBar: document.getElementById("integrity-bar"),
    integrityText: document.getElementById("integrity-text"),
    heatBar: document.getElementById("heat-bar"),
    heatText: document.getElementById("heat-text"),
    chargeBar: document.getElementById("charge-bar"),
    chargeText: document.getElementById("charge-text"),
    tierValue: document.getElementById("tier-value"),
    convSpeedValue: document.getElementById("conv-speed-value"),
    timerValue: document.getElementById("timer-value"),
    livesValue: document.getElementById("lives-value"),
    scoreValue: document.getElementById("score-value"),
    bestValue: document.getElementById("best-value"),
    finalScore: document.getElementById("final-score"),
    finalTime: document.getElementById("final-time"),
    finalTier: document.getElementById("final-tier"),
    startOverlay: document.getElementById("start-overlay"),
    pauseOverlay: document.getElementById("pause-overlay"),
    gameoverOverlay: document.getElementById("gameover-overlay"),
    victoryOverlay: document.getElementById("victory-overlay"),
    victoryScore: document.getElementById("victory-score"),
    victoryTime: document.getElementById("victory-time"),
    continueBtn: document.getElementById("continue-btn"),
    finalVictoryOverlay: document.getElementById("final-victory-overlay"),
    finalVicScore: document.getElementById("final-vic-score"),
    finalVicTime: document.getElementById("final-vic-time"),
    finalRestartBtn: document.getElementById("final-restart-btn"),
    finalMenuBtn: document.getElementById("final-menu-btn"),
    startBtn: document.getElementById("start-btn"),
    howtoBtn: document.getElementById("howto-btn"),
    howtoOverlay: document.getElementById("howto-overlay"),
    howtoBackBtn: document.getElementById("howto-back-btn"),
    soundBtn: document.getElementById("sound-btn"),
    resumeBtn: document.getElementById("resume-btn"),
    restartPauseBtn: document.getElementById("restart-pause-btn"),
    menuPauseBtn: document.getElementById("menu-pause-btn"),
    restartBtn: document.getElementById("restart-btn"),
    pauseBtn: document.getElementById("pause-btn"),
    muteBtn: document.getElementById("mute-btn"),
    rhStationLabel: document.getElementById("rh-station-label"),
    rhLed: document.getElementById("rh-led"),
    rhOhmValue: document.getElementById("rh-ohm-value"),
    rhDecBtn: document.getElementById("rh-dec-btn"),
    rhIncBtn: document.getElementById("rh-inc-btn"),
  };

  const STORAGE_KEY = "conduit_rheostat_best_v1";
  const W = canvas.width;
  const H = canvas.height;

  const lightCanvas = document.createElement("canvas");
  lightCanvas.width = W;
  lightCanvas.height = H;
  const lightCtx = lightCanvas.getContext("2d");
  let spotlightAngle = 0;

  function resizeCanvas() {
    const wrap = canvas.parentElement;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const targetRatio = W / H;
    const wrapRatio = rect.width / Math.max(1, rect.height);
    if (wrapRatio > targetRatio) {
      canvas.style.height = `${rect.height}px`;
      canvas.style.width = `${Math.floor(rect.height * targetRatio)}px`;
    } else {
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${Math.floor(rect.width / targetRatio)}px`;
    }
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  // Lightweight Web Audio synthesizer for zero-dependency SFX & industrial BGM
  const AudioFX = {
    ctx: null,
    muted: false,
    bgmStarted: false,
    bgmTimer: null,
    bgmStep: 0,
    ensure() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (this.ctx && !this.bgmStarted) {
        this.bgmStarted = true;
        this.startBGM();
      }
    },
    startBGM() {
      const bassNotes = [55, 55, 65.41, 49, 55, 55, 73.42, 65.41];
      this.bgmTimer = setInterval(() => {
        if (this.muted || !this.ctx || state.mode !== "playing") return;
        const freq = bassNotes[this.bgmStep % bassNotes.length];
        this.play(freq, 0.22, "sawtooth", 0.025, freq * 0.98);
        if (this.bgmStep % 2 === 0) {
          // Subtle conveyor mechanical pulse
          this.play(110 + (conveyors[0].speed % 40), 0.05, "triangle", 0.015);
        }
        this.bgmStep++;
      }, 280);
    },
    click() {
      this.play(720, 0.05, "sine", 0.05, 540);
    },
    play(freq, duration, type = "sine", gainVal = 0.08, slideTo = null) {
      if (this.muted) return;
      this.ensure();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    },
  };

  const keys = new Set();
  const mouse = { down: false };

  const state = {
    mode: "start", // start | playing | paused | gameover
    score: 0,
    best: Number(localStorage.getItem(STORAGE_KEY) || 0),
    elapsed: 0,
    level2Elapsed: 0,
    tier: 1,
    level1Completed: false,
    shake: 0,
    transitionAlpha: 0,
    spawnTimer: 0,
    pickupTimer: 4,
    lastTime: 0,
  };

  const player = {
    x: W / 2,
    y: H / 2,
    vx: 0,
    vy: 0,
    dirX: 0,
    dirY: -1,
    facing: -Math.PI / 2,
    radius: 16,
    baseSpeed: 290,
    lives: 3,
    health: 100,
    integrity: 100,
    heat: 0,
    overheated: false,
    charge: 0,
    damping: false,
    interacting: false,
    interactCooldown: 0,
    isMoving: false,
    animTime: 0,
    invuln: 0,
    trail: [],
  };

  let hazards = [];
  let pickups = [];
  let particles = [];
  let pulseRings = [];
  let voltageSurges = [];
  let surgeTimer = 3.5;

  const controlPanels = [
    { id: "CP-NORTH", x: W / 2, y: 34, radius: 20, cooldown: 0, maxCooldown: 8, label: "COOLING" },
    { id: "CP-WEST", x: 56, y: H / 2, radius: 20, cooldown: 0, maxCooldown: 8, label: "CAPACITOR" },
    { id: "CP-EAST", x: W - 56, y: H / 2, radius: 20, cooldown: 0, maxCooldown: 8, label: "SHUNT" },
  ];

  const RESISTANCE_STATES = ["LOW", "MEDIUM", "HIGH"];
  const RESISTANCE_COLORS = {
    LOW: "#00e5ff",
    MEDIUM: "#ffb703",
    HIGH: "#ff7b00",
  };

  const rheostats = [
    { id: "RH-1", key: "1", x: 240, y: 225, conveyorY: 161, stateIndex: 0, ohms: 25 },
    { id: "RH-2", key: "2", x: W / 2, y: 225, conveyorY: 161, stateIndex: 1, ohms: 50 },
    { id: "RH-3", key: "3", x: W - 240, y: H - 225, conveyorY: H - 161, stateIndex: 0, ohms: 25 },
    { id: "RH-4", key: "4", x: 240, y: H - 225, conveyorY: H / 2, stateIndex: 1, ohms: 50, level2Only: true },
  ];
  let selectedRheostatId = "RH-1";

  const conveyors = [
    {
      y: 148,
      dir: 1,
      offset: 0,
      speed: 82,
      cargos: [
        { x: 210, w: 28, h: 18, kind: "standard" },
        { x: 480, w: 28, h: 18, kind: "volatile" },
      ],
    },
    {
      y: H - 174,
      dir: -1,
      offset: 0,
      speed: 94,
      cargos: [
        { x: W - 260, w: 28, h: 18, kind: "volatile" },
        { x: W - 520, w: 28, h: 18, kind: "standard" },
      ],
    },
    {
      y: H / 2 - 13,
      dir: 1,
      offset: 0,
      speed: 88,
      level2Only: true,
      cargos: [
        { x: 300, w: 28, h: 18, kind: "volatile" },
        { x: 600, w: 28, h: 18, kind: "volatile" },
      ],
    },
  ];

  function syncRheostatPanel() {
    const rh = rheostats.find((r) => r.id === selectedRheostatId) || rheostats[0];
    const mode = RESISTANCE_STATES[rh.stateIndex];
    const color = RESISTANCE_COLORS[mode];
    UI.rhStationLabel.textContent = rh.id;
    UI.rhOhmValue.textContent = `${rh.ohms} Ω`;
    UI.rhLed.style.background = color;
    UI.rhLed.style.boxShadow = `0 0 8px ${color}`;
  }

  function adjustSelectedResistance(delta) {
    const rh = rheostats.find((r) => r.id === selectedRheostatId) || rheostats[0];
    rh.ohms = Math.max(10, Math.min(100, rh.ohms + delta));
    rh.stateIndex = rh.ohms < 35 ? 0 : rh.ohms <= 70 ? 1 : 2;
    const mode = RESISTANCE_STATES[rh.stateIndex];
    const color = RESISTANCE_COLORS[mode];
    syncRheostatPanel();
    spawnParticles(rh.x, rh.y, color, 8, 120);
    AudioFX.play(260 + rh.ohms * 3, 0.08, "sine", 0.06);
  }

  UI.bestValue.textContent = String(state.best);

  function resetGame() {
    state.score = 0;
    state.elapsed = 0;
    state.level2Elapsed = 0;
    state.tier = 1;
    state.level1Completed = false;
    state.shake = 0;
    state.transitionAlpha = 0.7;
    state.spawnTimer = 0.6;
    state.pickupTimer = 4.5;

    player.x = W / 2;
    player.y = H / 2;
    player.vx = 0;
    player.vy = 0;
    player.dirX = 0;
    player.dirY = -1;
    player.facing = -Math.PI / 2;
    player.lives = 3;
    player.health = 100;
    player.integrity = 100;
    player.heat = 0;
    player.overheated = false;
    player.charge = 0;
    player.damping = false;
    player.interacting = false;
    player.interactCooldown = 0;
    player.isMoving = false;
    player.animTime = 0;
    player.invuln = 0;
    player.trail = [];

    hazards = [];
    voltageSurges = [];
    surgeTimer = 3.5;
    state.transitionAlpha = 0.85;
    pickups = [];
    particles = [];
    pulseRings = [];
    voltageSurges = [];
    surgeTimer = 3.5;
    for (const cp of controlPanels) cp.cooldown = 0;
    rheostats[0].stateIndex = 0;
    rheostats[0].ohms = 25;
    rheostats[1].stateIndex = 1;
    rheostats[1].ohms = 50;
    rheostats[2].stateIndex = 0;
    rheostats[2].ohms = 25;
    selectedRheostatId = "RH-1";
    syncRheostatPanel();
    syncHUD();
  }

  function setMode(nextMode) {
    state.mode = nextMode;
    UI.startOverlay.classList.toggle("active", nextMode === "start");
    UI.howtoOverlay.classList.toggle("active", nextMode === "howto");
    UI.pauseOverlay.classList.toggle("active", nextMode === "paused");
    UI.gameoverOverlay.classList.toggle("active", nextMode === "gameover");
    UI.victoryOverlay.classList.toggle("active", nextMode === "victory");
    UI.finalVictoryOverlay.classList.toggle("active", nextMode === "final_victory");
  }

  function startGame() {
    AudioFX.ensure();
    resetGame();
    setMode("playing");
    AudioFX.play(320, 0.18, "triangle", 0.08, 640);
  }

  function togglePause() {
    if (state.mode === "playing") {
      setMode("paused");
    } else if (state.mode === "paused") {
      state.lastTime = performance.now();
      setMode("playing");
    }
  }

  function spawnParticles(x, y, color, count = 12, speed = 170) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.3 + Math.random() * 0.7) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag,
        life: 0.35 + Math.random() * 0.3,
        maxLife: 0.65,
        radius: 2 + Math.random() * 2.5,
        color,
      });
    }
  }

  function spawnHazard() {
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = Math.random() * W;
      y = -20;
    } else if (edge === 1) {
      x = W + 20;
      y = Math.random() * H;
    } else if (edge === 2) {
      x = Math.random() * W;
      y = H + 20;
    } else {
      x = -20;
      y = Math.random() * H;
    }

    const roll = Math.random();
    const isSeeker = state.tier >= 2 && roll < 0.28;
    const isHeavy = state.tier >= 3 && roll >= 0.28 && roll < 0.45;

    const dx = player.x - x;
    const dy = player.y - y;
    const dist = Math.hypot(dx, dy) || 1;
    const baseSpeed = 145 + state.tier * 22 + Math.random() * 45;

    hazards.push({
      x,
      y,
      vx: (dx / dist) * baseSpeed,
      vy: (dy / dist) * baseSpeed,
      speed: baseSpeed,
      radius: isHeavy ? 14 : isSeeker ? 10 : 8,
      kind: isSeeker ? "seeker" : isHeavy ? "heavy" : "arc",
      color: isSeeker ? "#ffb703" : isHeavy ? "#ff2a5f" : "#ff5c8a",
      life: 12,
    });
  }

  function spawnPickup() {
    const isCoolant = Math.random() < 0.55;
    pickups.push({
      x: 60 + Math.random() * (W - 120),
      y: 60 + Math.random() * (H - 120),
      radius: 10,
      kind: isCoolant ? "coolant" : "capacitor",
      color: isCoolant ? "#00e676" : "#00f0ff",
      pulse: 0,
      life: 10,
    });
  }

  function selectAndCycleRheostat(rh) {
    selectedRheostatId = rh.id;
    rh.stateIndex = (rh.stateIndex + 1) % RESISTANCE_STATES.length;
    rh.ohms = rh.stateIndex === 0 ? 25 : rh.stateIndex === 1 ? 50 : 85;
    const mode = RESISTANCE_STATES[rh.stateIndex];
    const color = RESISTANCE_COLORS[mode];
    syncRheostatPanel();
    spawnParticles(rh.x, rh.y, color, 10, 140);
    AudioFX.play(mode === "LOW" ? 520 : mode === "MEDIUM" ? 420 : 320, 0.1, "sine", 0.07);
  }

  function getCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * W,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * H,
    };
  }

  function interactWithNearestPanel() {
    if (state.mode !== "playing") return false;
    for (const rh of rheostats) {
      const d = Math.hypot(rh.x - player.x, rh.y - player.y);
      if (d <= 64) {
        selectAndCycleRheostat(rh);
        player.interacting = true;
        player.interactCooldown = 0.35;
        return true;
      }
    }
    for (const cp of controlPanels) {
      if (cp.cooldown > 0) continue;
      const d = Math.hypot(cp.x - player.x, cp.y - player.y);
      if (d <= 64) {
        cp.cooldown = cp.maxCooldown;
        player.interacting = true;
        player.interactCooldown = 0.4;
        if (cp.label === "COOLING") {
          player.heat = Math.max(0, player.heat - 40);
          player.overheated = false;
        } else if (cp.label === "CAPACITOR") {
          player.charge = Math.min(100, player.charge + 30);
        } else {
          player.integrity = Math.min(100, player.integrity + 12);
          player.health = player.integrity;
        }
        state.score += 50;
        spawnParticles(cp.x, cp.y, "#00e5ff", 14, 170);
        AudioFX.play(620, 0.14, "triangle", 0.08, 940);
        return true;
      }
    }
    return false;
  }

  function triggerDischarge() {
    if (state.mode !== "playing" || player.charge < 100) return;
    player.charge = 0;
    state.shake = 12;
    pulseRings.push({ x: player.x, y: player.y, radius: player.radius, maxRadius: 230, alpha: 1 });
    AudioFX.play(520, 0.35, "sawtooth", 0.1, 110);

    let cleared = 0;
    hazards = hazards.filter((h) => {
      const d = Math.hypot(h.x - player.x, h.y - player.y);
      if (d <= 230) {
        cleared++;
        spawnParticles(h.x, h.y, "#00f0ff", 10, 210);
        return false;
      }
      return true;
    });

    state.score += cleared * 35 + 50;
  }

  function update(dt) {
    state.elapsed += dt;
    const isLevel2 = state.level1Completed;
    if (isLevel2) {
      state.level2Elapsed += dt;
    }
    spotlightAngle = (spotlightAngle + dt * (isLevel2 ? 0.95 : 0.65)) % (Math.PI * 2);

    if (!state.level1Completed && state.elapsed >= 120 && player.lives > 0) {
      state.level1Completed = true;
      state.score += 500;
      const finalScore = Math.floor(state.score);
      if (finalScore > state.best) {
        state.best = finalScore;
        localStorage.setItem(STORAGE_KEY, String(state.best));
      }
      UI.victoryScore.textContent = String(finalScore);
      UI.victoryTime.textContent = `${state.elapsed.toFixed(1)}s`;
      syncHUD();
      AudioFX.play(520, 0.25, "triangle", 0.09, 880);
      setMode("victory");
      return;
    }

    if (state.level1Completed && state.level2Elapsed >= 150 && player.lives > 0) {
      state.score += 1000;
      const finalScore = Math.floor(state.score);
      if (finalScore > state.best) {
        state.best = finalScore;
        localStorage.setItem(STORAGE_KEY, String(state.best));
      }
      UI.finalVicScore.textContent = String(finalScore);
      UI.finalVicTime.textContent = `${state.elapsed.toFixed(1)}s`;
      syncHUD();
      AudioFX.play(660, 0.35, "triangle", 0.1, 990);
      setMode("final_victory");
      return;
    }

    state.tier = 1 + Math.floor(state.elapsed / 18);
    state.score += dt * (8 + state.tier * 2);

    if (state.shake > 0) {
      state.shake = Math.max(0, state.shake - dt * 28);
    }
    if (state.transitionAlpha > 0) {
      state.transitionAlpha = Math.max(0, state.transitionAlpha - dt * 1.4);
    }

    if (player.invuln > 0) {
      player.invuln = Math.max(0, player.invuln - dt);
    }

    // Dampener & heat management
    const wantsDamp = keys.has("Space") || mouse.down;
    if (wantsDamp && !player.overheated) {
      player.damping = true;
      player.heat = Math.min(100, player.heat + dt * 38);
      if (player.heat >= 100) {
        player.overheated = true;
        player.damping = false;
        AudioFX.play(150, 0.25, "square", 0.08, 70);
      }
    } else {
      player.damping = false;
      player.heat = Math.max(0, player.heat - dt * (player.overheated ? 26 : 32));
      if (player.overheated && player.heat <= 25) {
        player.overheated = false;
      }
    }

    // Movement
    let mx = 0;
    let my = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) my -= 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) my += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) mx -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) mx += 1;

    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;
      player.dirX = mx;
      player.dirY = my;
      const targetFacing = Math.atan2(my, mx);
      let diff = targetFacing - player.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.facing += diff * Math.min(1, dt * 14);
      player.isMoving = true;
    } else {
      player.isMoving = false;
    }

    player.animTime += dt * (player.isMoving ? 10 : 3.2);
    player.interacting = player.damping || player.interactCooldown > 0;
    if (player.interactCooldown > 0) {
      player.interactCooldown = Math.max(0, player.interactCooldown - dt);
    }

    for (const cp of controlPanels) {
      if (cp.cooldown > 0) cp.cooldown = Math.max(0, cp.cooldown - dt);
    }

    // Update conveyor belt speeds from connected rheostat resistance (higher ohms = slower speed)
    const upperOhms = (rheostats[0].ohms + rheostats[1].ohms) / 2;
    const lowerOhms = rheostats[2].ohms;
    const midOhms = rheostats[3].ohms;
    conveyors[0].speed = Math.round((isLevel2 ? 136 : 120) - upperOhms * 1.02);
    conveyors[1].speed = Math.round((isLevel2 ? 136 : 120) - lowerOhms * 1.02);
    conveyors[2].speed = Math.round(140 - midOhms * 1.05);

    const convMinX = 174;
    const convMaxX = W - 204;
    for (const conv of conveyors) {
      if (conv.level2Only && !isLevel2) continue;
      conv.offset = (conv.offset + conv.speed * conv.dir * dt) % 24;
      for (const cargo of conv.cargos) {
        cargo.x += conv.speed * conv.dir * dt;
        if (cargo.x > convMaxX) cargo.x = convMinX;
        if (cargo.x < convMinX) cargo.x = convMaxX;

        // Circle-vs-AABB collision detection with engineer sprite
        const cy = conv.y + 4;
        const closestX = Math.max(cargo.x, Math.min(player.x, cargo.x + cargo.w));
        const closestY = Math.max(cy, Math.min(player.y, cy + cargo.h));
        const dist = Math.hypot(player.x - closestX, player.y - closestY);

        if (dist <= player.radius && player.invuln <= 0) {
          if (cargo.kind === "volatile") {
            player.lives = Math.max(0, player.lives - 1);
            player.integrity = Math.max(0, Math.round((player.lives / 3) * 100));
            player.health = player.integrity;
            player.invuln = 0.65;
            state.shake = 12;
            pulseRings.push({ x: player.x, y: player.y, radius: player.radius, maxRadius: 90, alpha: 1 });
            spawnParticles(player.x, player.y, "#ff2a5f", 18, 230);
            AudioFX.play(120, 0.25, "sawtooth", 0.11, 50);
            syncHUD();
            if (player.lives <= 0) {
              endGame();
              return;
            }
          } else {
            // Standard cargo bump
            player.invuln = 0.25;
            state.shake = 4;
            spawnParticles(closestX, closestY, "#ffb703", 8, 120);
            AudioFX.play(220, 0.08, "triangle", 0.06);
          }
        }
      }
    }

    const speedFactor = player.damping ? 0.68 : 1;
    const targetVx = mx * player.baseSpeed * speedFactor;
    const targetVy = my * player.baseSpeed * speedFactor;
    const accel = Math.min(1, dt * 14);
    player.vx += (targetVx - player.vx) * accel;
    player.vy += (targetVy - player.vy) * accel;

    // Substation floor boundaries (clear of wall conduits)
    const minX = 44 + player.radius;
    const maxX = W - 44 - player.radius;
    const minY = 26 + player.radius;
    const maxY = H - 26 - player.radius;
    player.x = Math.max(minX, Math.min(maxX, player.x + player.vx * dt));
    player.y = Math.max(minY, Math.min(maxY, player.y + player.vy * dt));

    player.trail.push({ x: player.x, y: player.y });
    if (player.trail.length > 14) player.trail.shift();

    // Level 2: Periodic arcing voltage surges across plasma conduits
    if (isLevel2) {
      surgeTimer -= dt;
      if (surgeTimer <= 0) {
        surgeTimer = 5.5;
        const horizontal = Math.random() < 0.5;
        if (horizontal) {
          const y = Math.random() < 0.5 ? 97 : H - 97;
          voltageSurges.push({ x: 140, y: y - 10, w: W - 280, h: 20, warn: 1.6, active: 2.2 });
        } else {
          const x = Math.random() < 0.5 ? 125 : W - 125;
          voltageSurges.push({ x: x - 10, y: 110, w: 20, h: H - 220, warn: 1.6, active: 2.2 });
        }
        AudioFX.play(780, 0.12, "square", 0.05, 620);
      }

      for (let i = voltageSurges.length - 1; i >= 0; i--) {
        const s = voltageSurges[i];
        if (s.warn > 0) {
          s.warn -= dt;
        } else {
          s.active -= dt;
          // Check player contact with active electrical zone
          const closestX = Math.max(s.x, Math.min(player.x, s.x + s.w));
          const closestY = Math.max(s.y, Math.min(player.y, s.y + s.h));
          if (Math.hypot(player.x - closestX, player.y - closestY) <= player.radius && player.invuln <= 0) {
            player.lives = Math.max(0, player.lives - 1);
            player.integrity = Math.max(0, Math.round((player.lives / 2) * 100));
            player.health = player.integrity;
            player.invuln = 0.7;
            state.shake = 12;
            spawnParticles(player.x, player.y, "#ff2a5f", 18, 230);
            AudioFX.play(110, 0.25, "sawtooth", 0.11, 50);
            syncHUD();
            if (player.lives <= 0) {
              endGame();
              return;
            }
          }
          if (s.active <= 0) voltageSurges.splice(i, 1);
        }
      }
    }
    if (state.elapsed >= 10) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnHazard();
        state.spawnTimer = Math.max(0.22, 1.05 - state.tier * 0.09);
      }
    }

    state.pickupTimer -= dt;
    if (state.pickupTimer <= 0) {
      if (pickups.length < 3) spawnPickup();
      state.pickupTimer = 5.5 + Math.random() * 2.5;
    }

    // Update hazards
    const dampRadius = player.radius + 18;
    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.life -= dt;

      if (h.kind === "seeker") {
        const dx = player.x - h.x;
        const dy = player.y - h.y;
        const dist = Math.hypot(dx, dy) || 1;
        const steer = 2.2 * dt;
        h.vx += ((dx / dist) * h.speed - h.vx) * steer;
        h.vy += ((dy / dist) * h.speed - h.vy) * steer;
      }

      h.x += h.vx * dt;
      h.y += h.vy * dt;

      const distToPlayer = Math.hypot(h.x - player.x, h.y - player.y);

      if (player.damping && distToPlayer <= dampRadius + h.radius) {
        // Absorbed by Rheostat Dampener
        player.charge = Math.min(100, player.charge + (h.kind === "heavy" ? 22 : 14));
        state.score += h.kind === "heavy" ? 45 : 25;
        spawnParticles(h.x, h.y, "#00f0ff", 10, 160);
        AudioFX.play(680, 0.08, "sine", 0.06, 920);
        hazards.splice(i, 1);
        continue;
      }

      if (distToPlayer <= player.radius + h.radius && player.invuln <= 0) {
        player.lives = Math.max(0, player.lives - 1);
        player.integrity = Math.max(0, Math.round((player.lives / 3) * 100));
        player.health = player.integrity;
        player.invuln = 0.65;
        state.shake = 10;
        spawnParticles(player.x, player.y, "#ff2a5f", 16, 220);
        AudioFX.play(140, 0.22, "sawtooth", 0.1, 55);
        hazards.splice(i, 1);

        if (player.lives <= 0) {
          endGame();
          return;
        }
        continue;
      }

      if (h.life <= 0 || h.x < -60 || h.x > W + 60 || h.y < -60 || h.y > H + 60) {
        hazards.splice(i, 1);
      }
    }

    // Update pickups
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      p.life -= dt;
      p.pulse += dt * 4;
      const d = Math.hypot(p.x - player.x, p.y - player.y);
      if (d <= player.radius + p.radius + 4) {
        if (p.kind === "coolant") {
          player.heat = Math.max(0, player.heat - 35);
          player.integrity = Math.min(100, player.integrity + 12);
          player.health = player.integrity;
          player.overheated = false;
        } else {
          player.charge = Math.min(100, player.charge + 35);
          state.score += 40;
        }
        player.interactCooldown = 0.35;
        spawnParticles(p.x, p.y, p.color, 12, 140);
        AudioFX.play(540, 0.12, "triangle", 0.07, 880);
        pickups.splice(i, 1);
        continue;
      }
      if (p.life <= 0) pickups.splice(i, 1);
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    // Update pulse rings
    for (let i = pulseRings.length - 1; i >= 0; i--) {
      const r = pulseRings[i];
      r.radius += dt * 520;
      r.alpha = Math.max(0, 1 - r.radius / r.maxRadius);
      if (r.radius >= r.maxRadius) pulseRings.splice(i, 1);
    }

    syncHUD();
  }

  function endGame() {
    const finalScore = Math.floor(state.score);
    if (finalScore > state.best) {
      state.best = finalScore;
      localStorage.setItem(STORAGE_KEY, String(state.best));
    }
    syncHUD();
    UI.finalScore.textContent = String(finalScore);
    UI.finalTime.textContent = `${state.elapsed.toFixed(1)}s`;
    UI.finalTier.textContent = String(state.tier);
    setMode("gameover");
  }

  function syncHUD() {
    const intPct = Math.round(player.integrity);
    const heatPct = Math.round(player.heat);
    const chgPct = Math.round(player.charge);

    UI.integrityBar.style.width = `${intPct}%`;
    UI.integrityText.textContent = `${intPct}%`;
    UI.heatBar.style.width = `${heatPct}%`;
    UI.heatText.textContent = player.overheated ? "OVH!" : `${heatPct}%`;
    UI.chargeBar.style.width = `${chgPct}%`;
    UI.chargeText.textContent = `${chgPct}%`;

    const level1Remaining = Math.max(0, 120 - state.elapsed);
    const level2Remaining = Math.max(0, 150 - state.level2Elapsed);
    UI.tierValue.textContent = state.level1Completed ? "2" : "1";
    UI.convSpeedValue.textContent = `${conveyors[0].speed}`;
    UI.timerValue.textContent = state.level1Completed
      ? `${level2Remaining.toFixed(1)}s`
      : `${level1Remaining.toFixed(1)}s`;
    UI.livesValue.textContent = String(player.lives);
    UI.scoreValue.textContent = String(Math.floor(state.score));
    UI.bestValue.textContent = String(state.best);
  }

  function drawSubstationEnvironment(timeSec) {
    // 1. Metallic floor plating
    ctx.fillStyle = "#080e18";
    ctx.fillRect(0, 0, W, H);

    const tile = 64;
    ctx.strokeStyle = "rgba(130, 170, 220, 0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= W; x += tile) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    for (let y = 0; y <= H; y += tile) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    ctx.stroke();

    // Subtle floor rivets
    ctx.fillStyle = "rgba(160, 195, 240, 0.12)";
    for (let x = 8; x < W; x += tile) {
      for (let y = 8; y < H; y += tile) {
        ctx.fillRect(x, y, 2, 2);
      }
    }

    // 2. Relay trenches (recessed channels with glowing strips)
    const drawTrench = (x, y, w, h, color) => {
      ctx.fillStyle = "#03060b";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(255, 123, 0, 0.32)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = color;
      if (w > h) {
        ctx.fillRect(x + 8, y + h / 2 - 1, w - 16, 2);
      } else {
        ctx.fillRect(x + w / 2 - 1, y + 8, 2, h - 16);
      }
    };
    drawTrench(140, 88, W - 280, 18, "rgba(0, 229, 255, 0.45)");
    drawTrench(140, H - 106, W - 280, 18, "rgba(255, 123, 0, 0.45)");
    if (state.level1Completed) {
      drawTrench(116, 110, 18, H - 220, "rgba(255, 42, 95, 0.45)");
      drawTrench(W - 134, 110, 18, H - 220, "rgba(0, 229, 255, 0.45)");
    }

    // 3. Conveyor belts with animated treads, cargo objects, and live speed readout
    const drawConveyor = (conv) => {
      const x = 170;
      const y = conv.y;
      const w = W - 340;
      const h = 26;

      ctx.fillStyle = "#0d1522";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(0, 229, 255, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, w, h);

      ctx.strokeStyle = "rgba(255, 183, 3, 0.32)";
      ctx.beginPath();
      for (let cx = x - 24; cx < x + w + 24; cx += 24) {
        const px = cx + conv.offset;
        if (px >= x && px <= x + w) {
          ctx.moveTo(px, y + 3);
          ctx.lineTo(px + 8 * conv.dir, y + h / 2);
          ctx.lineTo(px, y + h - 3);
        }
      }
      ctx.stroke();

      // Moving industrial cargo objects riding the conveyor
      for (const cargo of conv.cargos) {
        const cy = y + 4;
        const isVolatile = cargo.kind === "volatile";
        ctx.save();
        ctx.fillStyle = isVolatile ? "#2b121c" : "#1b283d";
        ctx.fillRect(cargo.x, cy, cargo.w, cargo.h);
        ctx.strokeStyle = isVolatile ? "#ff2a5f" : "#ff7b00";
        ctx.lineWidth = isVolatile ? 2 : 1.5;
        if (isVolatile) {
          ctx.shadowColor = "#ff2a5f";
          ctx.shadowBlur = 10;
        }
        ctx.strokeRect(cargo.x, cy, cargo.w, cargo.h);
        ctx.fillStyle = isVolatile ? "#ff2a5f" : "#00e5ff";
        ctx.fillRect(cargo.x + cargo.w / 2 - 4, cy + cargo.h / 2 - 2, 8, 4);
        ctx.restore();
      }

      // Live conveyor speed indicator
      ctx.fillStyle = conv.speed > 75 ? "#00e5ff" : conv.speed > 45 ? "#ffb703" : "#ff7b00";
      ctx.font = "bold 10px Consolas, monospace";
      ctx.textAlign = "right";
      ctx.fillText(`SPD: ${conv.speed} px/s`, x + w - 8, y - 5);
    };
    drawConveyor(conveyors[0]);
    drawConveyor(conveyors[1]);
    if (state.level1Completed) {
      drawConveyor(conveyors[2]);
    }

    // 4. Plasma conduits along left & right walls with animated energy nodes
    const drawConduit = (x, color) => {
      ctx.fillStyle = "#0b1320";
      ctx.fillRect(x, 40, 14, H - 80);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 40, 14, H - 80);

      for (let k = 0; k < 3; k++) {
        const pulseY = 48 + ((timeSec * 120 + k * 170) % (H - 110));
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
        ctx.fillStyle = color;
        ctx.fillRect(x + 4, pulseY, 6, 22);
        ctx.restore();
      }
    };
    drawConduit(22, "#00e5ff");
    drawConduit(W - 36, "#ff7b00");

    // 5. Industrial machinery (corner transformer banks with rotating rotors)
    const drawTransformer = (x, y, accent, dir) => {
      ctx.fillStyle = "#111a2b";
      ctx.fillRect(x, y, 58, 44);
      ctx.strokeStyle = "rgba(180, 210, 245, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, 58, 44);
      // Cooling fins
      ctx.fillStyle = "#070c14";
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(x + 6 + i * 12, y + 6, 7, 22);
      }
      // Rotating turbine rotor
      ctx.save();
      ctx.translate(x + 20, y + 34);
      ctx.rotate(timeSec * 2.4 * dir);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.moveTo(0, -6);
      ctx.lineTo(0, 6);
      ctx.stroke();
      ctx.restore();

      // Glowing energy indicator light
      ctx.save();
      ctx.shadowColor = accent;
      ctx.shadowBlur = 10;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(x + 48, y + 35, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawTransformer(52, 28, "#00e5ff", 1);
    drawTransformer(W - 110, 28, "#ff7b00", -1);
    drawTransformer(52, H - 72, "#ff7b00", -1);
    drawTransformer(W - 110, H - 72, "#00e5ff", 1);

    // 6. Interactive Substation Control Panels
    for (const cp of controlPanels) {
      const ready = cp.cooldown <= 0;
      const dist = Math.hypot(cp.x - player.x, cp.y - player.y);
      const inRange = dist <= 64;

      ctx.save();
      ctx.fillStyle = "#101a2a";
      ctx.strokeStyle = ready ? (inRange ? "#00e5ff" : "#ff7b00") : "rgba(120, 140, 170, 0.35)";
      ctx.lineWidth = inRange && ready ? 2.5 : 1.5;
      ctx.fillRect(cp.x - 18, cp.y - 14, 36, 28);
      ctx.strokeRect(cp.x - 18, cp.y - 14, 36, 28);

      ctx.fillStyle = ready ? "#00e676" : "#ff2a5f";
      ctx.shadowColor = ready ? "#00e676" : "#ff2a5f";
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(cp.x, cp.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      if (inRange && ready && state.mode === "playing") {
        ctx.fillStyle = "#eaf4ff";
        ctx.font = "bold 10px Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillText(`[E] ${cp.label}`, cp.x, cp.y - 20);
      }
      ctx.restore();
    }

    // 7. Plasma-Conduit Rheostat Assemblies connected to Conveyor Belts
    for (const rh of rheostats) {
      if (rh.level2Only && !state.level1Completed) continue;
      const mode = RESISTANCE_STATES[rh.stateIndex];
      const color = RESISTANCE_COLORS[mode];
      const isSelected = rh.id === selectedRheostatId;
      const nearPlayer = Math.hypot(rh.x - player.x, rh.y - player.y) <= 64;

      ctx.save();
      // Glowing electrical pipe connecting rheostat station to conveyor belt
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = isSelected || nearPlayer ? 16 : 8;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(rh.x, rh.y);
      ctx.lineTo(rh.x, rh.conveyorY);
      ctx.stroke();

      // Highlight ring when player approaches
      if (nearPlayer && state.mode === "playing") {
        ctx.beginPath();
        ctx.arc(rh.x, rh.y, 30, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(0, 229, 255, 0.75)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Control station housing
      ctx.shadowBlur = isSelected ? 16 : 0;
      ctx.fillStyle = "#0e1726";
      ctx.strokeStyle = isSelected || nearPlayer ? "#ffffff" : color;
      ctx.lineWidth = isSelected || nearPlayer ? 2.5 : 1.8;
      ctx.beginPath();
      ctx.roundRect(rh.x - 22, rh.y - 16, 44, 32, 6);
      ctx.fill();
      ctx.stroke();

      // Resistance indicator core
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(rh.x, rh.y, 6, 0, Math.PI * 2);
      ctx.fill();

      // Station ID & resistance state label
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#eaf4ff";
      ctx.font = "bold 10px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(`[${rh.key}] ${rh.id}: ${mode}`, rh.x, rh.y + 28);

      if (nearPlayer && state.mode === "playing") {
        ctx.fillStyle = "#00e5ff";
        ctx.fillText("[E] / CLICK: ADJUST", rh.x, rh.y - 24);
      }
      ctx.restore();
    }
  }

  function render() {
    ctx.save();
    ctx.fillStyle = "#04070d";
    ctx.fillRect(0, 0, W, H);

    if (state.shake > 0) {
      const sx = (Math.random() - 0.5) * state.shake;
      const sy = (Math.random() - 0.5) * state.shake;
      ctx.translate(sx, sy);
    }

    drawSubstationEnvironment(state.elapsed);

    // Level 2: Arcing voltage surges & warning lights
    for (const s of voltageSurges) {
      ctx.save();
      if (s.warn > 0) {
        const flash = Math.floor(s.warn * 10) % 2 === 0;
        ctx.fillStyle = flash ? "rgba(255, 183, 3, 0.35)" : "rgba(255, 42, 95, 0.2)";
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.strokeStyle = "#ffb703";
        ctx.lineWidth = 2;
        ctx.strokeRect(s.x, s.y, s.w, s.h);
      } else {
        ctx.fillStyle = "rgba(0, 229, 255, 0.28)";
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.strokeStyle = "#00e5ff";
        ctx.shadowColor = "#00e5ff";
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (s.w > s.h) {
          const midY = s.y + s.h / 2;
          ctx.moveTo(s.x, midY);
          for (let ax = s.x + 18; ax <= s.x + s.w; ax += 18) {
            ctx.lineTo(ax, midY + (Math.random() - 0.5) * 14);
          }
        } else {
          const midX = s.x + s.w / 2;
          ctx.moveTo(midX, s.y);
          for (let ay = s.y + 18; ay <= s.y + s.h; ay += 18) {
            ctx.lineTo(midX + (Math.random() - 0.5) * 14, ay);
          }
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // Pulse rings
    for (const r of pulseRings) {
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(0, 240, 255, ${r.alpha})`;
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Pickups
    for (const p of pickups) {
      const glow = 10 + Math.sin(p.pulse) * 3;
      ctx.save();
      ctx.shadowColor = p.color;
      ctx.shadowBlur = glow;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Hazards
    for (const h of hazards) {
      ctx.save();
      ctx.shadowColor = h.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = h.color;
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Player trail
    for (let i = 0; i < player.trail.length; i++) {
      const t = player.trail[i];
      const alpha = ((i + 1) / player.trail.length) * 0.25;
      ctx.fillStyle = `rgba(0, 240, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, player.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rheostat Dampener field
    if (player.damping) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.radius + 18, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(0, 240, 255, 0.85)";
      ctx.fillStyle = "rgba(0, 240, 255, 0.12)";
      ctx.lineWidth = 2.5;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Futuristic Substation Engineer Sprite
    ctx.save();
    const bob = player.isMoving ? Math.sin(player.animTime) * 2.2 : Math.sin(player.animTime) * 1.1;
    const stride = player.isMoving ? Math.sin(player.animTime) * 5 : 0;
    const suitAccent = player.overheated
      ? "#ff2a5f"
      : player.invuln > 0 && Math.floor(player.invuln * 20) % 2 === 0
      ? "#ffffff"
      : "#00e5ff";

    ctx.translate(player.x, player.y + bob);
    ctx.rotate(player.facing + Math.PI / 2);

    // Boots / stride
    ctx.fillStyle = "#101a2b";
    ctx.fillRect(-8, 6 + stride * 0.5, 6, 8);
    ctx.fillRect(2, 6 - stride * 0.5, 6, 8);

    // Exo-suit torso & orange industrial harness
    ctx.fillStyle = "#1c2b42";
    ctx.strokeStyle = "#ff7b00";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-11, -9, 22, 18, 5);
    ctx.fill();
    ctx.stroke();

    // Backpack power cell
    ctx.fillStyle = suitAccent;
    ctx.shadowColor = suitAccent;
    ctx.shadowBlur = 10;
    ctx.fillRect(-5, 6, 10, 4);
    ctx.shadowBlur = 0;

    // Helmet & glowing cyan visor
    ctx.fillStyle = "#263957";
    ctx.beginPath();
    ctx.arc(0, -3, 8.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = suitAccent;
    ctx.shadowColor = suitAccent;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.roundRect(-5.5, -9, 11, 4.5, 2);
    ctx.fill();
    ctx.restore();

    // Particles
    // Glowing electrical particles & sparks
    ctx.save();
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 8;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    // Continuously rotating spotlight cone lighting mask
    lightCtx.clearRect(0, 0, W, H);
    lightCtx.fillStyle = "rgba(3, 5, 10, 0.78)";
    lightCtx.fillRect(0, 0, W, H);

    lightCtx.save();
    lightCtx.globalCompositeOperation = "destination-out";

    // Subtle personal halo around the engineer
    const halo = lightCtx.createRadialGradient(player.x, player.y, 12, player.x, player.y, 85);
    halo.addColorStop(0, "rgba(0, 0, 0, 0.95)");
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    lightCtx.fillStyle = halo;
    lightCtx.beginPath();
    lightCtx.arc(player.x, player.y, 85, 0, Math.PI * 2);
    lightCtx.fill();

    // Rotating spotlight cone from substation center
    const sx = W / 2;
    const sy = H / 2;
    const coneRange = state.level1Completed ? 460 : 520;
    const halfSpread = state.level1Completed ? 0.36 : 0.44;
    const coneGrad = lightCtx.createRadialGradient(sx, sy, 20, sx, sy, coneRange);
    coneGrad.addColorStop(0, "rgba(0, 0, 0, 1)");
    coneGrad.addColorStop(0.75, "rgba(0, 0, 0, 0.85)");
    coneGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    lightCtx.fillStyle = coneGrad;
    lightCtx.beginPath();
    lightCtx.moveTo(sx, sy);
    lightCtx.arc(sx, sy, coneRange, spotlightAngle - halfSpread, spotlightAngle + halfSpread);
    lightCtx.closePath();
    lightCtx.fill();
    lightCtx.restore();

    ctx.drawImage(lightCanvas, 0, 0);

    if (state.transitionAlpha > 0) {
      ctx.fillStyle = `rgba(0, 229, 255, ${state.transitionAlpha * 0.25})`;
      ctx.fillRect(0, 0, W, H);
    }

    // Level-specific warm-up / objective banner
    if (state.mode === "playing" && !state.level1Completed && state.elapsed < 10) {
      const remaining = Math.ceil(10 - state.elapsed);
      ctx.save();
      ctx.fillStyle = "rgba(8, 14, 24, 0.86)";
      ctx.strokeStyle = "#00e5ff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(W / 2 - 310, 14, 620, 32, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#eaf4ff";
      ctx.font = "bold 11px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        `LEVEL 1 OBJECTIVE: Survive 120s & prevent cargo collisions | Adjust [1-3]/[-/+]/[E] | Surges in ${remaining}s`,
        W / 2,
        34
      );
      ctx.restore();
    } else if (state.mode === "playing" && state.level1Completed && state.level2Elapsed < 10) {
      ctx.save();
      ctx.fillStyle = "rgba(24, 10, 14, 0.88)";
      ctx.strokeStyle = "#ff7b00";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(W / 2 - 310, 14, 620, 32, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#eaf4ff";
      ctx.font = "bold 11px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        `LEVEL 2 OBJECTIVE: Survive 150s with 2 lives | Control 3 conveyors [1-4]/[-/+]/[E]`,
        W / 2,
        34
      );
      ctx.restore();
    }

    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000);
    state.lastTime = now;

    if (state.mode === "playing") {
      update(dt);
    }
    render();
    requestAnimationFrame(loop);
  }

  // Input listeners
  window.addEventListener("keydown", (e) => {
    keys.add(e.code);
    if (e.code === "KeyP" || e.code === "Escape") {
      togglePause();
    } else if (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3" || e.code === "Digit4") {
      const idx = Number(e.code.replace("Digit", "")) - 1;
      const rh = rheostats[idx];
      if (rh && (!rh.level2Only || state.level1Completed)) selectAndCycleRheostat(rh);
    } else if (e.code === "Minus" || e.code === "BracketLeft") {
      adjustSelectedResistance(-10);
    } else if (e.code === "Equal" || e.code === "BracketRight") {
      adjustSelectedResistance(10);
    } else if (e.code === "KeyE") {
      if (!interactWithNearestPanel()) {
        triggerDischarge();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 0) {
      const pt = getCanvasCoords(e);
      const clickedRh = rheostats.find((rh) => Math.hypot(pt.x - rh.x, pt.y - rh.y) <= 28);
      if (clickedRh) {
        selectAndCycleRheostat(clickedRh);
      } else if (!interactWithNearestPanel()) {
        mouse.down = true;
      }
    }
    if (e.button === 2) triggerDischarge();
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) mouse.down = false;
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  function toggleMute() {
    AudioFX.muted = !AudioFX.muted;
    UI.muteBtn.textContent = AudioFX.muted ? "SFX: OFF" : "SFX: ON";
    UI.soundBtn.textContent = AudioFX.muted ? "SOUND: OFF" : "SOUND: ON";
  }

  UI.startBtn.addEventListener("click", () => { AudioFX.click(); startGame(); });
  UI.howtoBtn.addEventListener("click", () => { AudioFX.click(); setMode("howto"); });
  UI.howtoBackBtn.addEventListener("click", () => { AudioFX.click(); setMode("start"); });
  UI.soundBtn.addEventListener("click", () => { toggleMute(); AudioFX.click(); });
  UI.resumeBtn.addEventListener("click", () => { AudioFX.click(); togglePause(); });
  UI.restartPauseBtn.addEventListener("click", () => { AudioFX.click(); startGame(); });
  UI.menuPauseBtn.addEventListener("click", () => {
    AudioFX.click();
    resetGame();
    setMode("start");
  });
  UI.restartBtn.addEventListener("click", () => { AudioFX.click(); startGame(); });
  UI.continueBtn.addEventListener("click", () => {
    state.tier = 2;
    state.level2Elapsed = 0;
    player.lives = 2;
    player.integrity = 100;
    player.health = 100;
    player.heat = 0;
    player.overheated = false;
    hazards = [];
    voltageSurges = [];
    surgeTimer = 3.5;
    state.transitionAlpha = 0.85;
    state.lastTime = performance.now();
    syncHUD();
    setMode("playing");
    AudioFX.play(440, 0.18, "triangle", 0.08, 760);
  });
  UI.finalRestartBtn.addEventListener("click", () => { AudioFX.click(); startGame(); });
  UI.finalMenuBtn.addEventListener("click", () => {
    AudioFX.click();
    resetGame();
    setMode("start");
  });
  UI.pauseBtn.addEventListener("click", () => { AudioFX.click(); togglePause(); });
  UI.muteBtn.addEventListener("click", () => { toggleMute(); AudioFX.click(); });
  UI.rhDecBtn.addEventListener("click", () => adjustSelectedResistance(-10));
  UI.rhIncBtn.addEventListener("click", () => adjustSelectedResistance(10));
  syncRheostatPanel();

  state.lastTime = performance.now();
  requestAnimationFrame(loop);
})();
