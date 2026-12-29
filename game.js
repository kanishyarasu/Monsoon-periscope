(() => {
  'use strict';

  // Canvas & DOM
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const hud = document.getElementById('hud');
  const hudLevel = document.getElementById('hud-level');
  const hudBuoys = document.getElementById('hud-buoys');
  const hudScore = document.getElementById('hud-score');
  const hudGravity = document.getElementById('hud-gravity');
  const hudHull = document.getElementById('hud-hull');
  const hudHullBar = document.getElementById('hud-hull-bar');
  const hudTime = document.getElementById('hud-time');
  const hullPill = hudHull.closest('.hud-pill');
  const timePill = hudTime.closest('.hud-pill');
  const controlsHint = document.getElementById('controls-hint');

  const menuScreen = document.getElementById('menu-screen');
  const menuMain = document.getElementById('menu-main');
  const menuLevels = document.getElementById('menu-levels');
  const menuInstructions = document.getElementById('menu-instructions');
  const menuSettings = document.getElementById('menu-settings');
  const menuSelectedLabel = document.getElementById('menu-selected-label');

  const pauseScreen = document.getElementById('pause-screen');
  const resultScreen = document.getElementById('result-screen');

  const resultBadge = document.getElementById('result-badge');
  const resultTitle = document.getElementById('result-title');
  const resultSubtitle = document.getElementById('result-subtitle');
  const resScore = document.getElementById('res-score');
  const resHull = document.getElementById('res-hull');
  const resTime = document.getElementById('res-time');

  const btnPlay = document.getElementById('btn-play');
  const btnLevelSelect = document.getElementById('btn-level-select');
  const btnInstructions = document.getElementById('btn-instructions');
  const btnSettings = document.getElementById('btn-settings');
  const btnStartSelected = document.getElementById('btn-start-selected');
  const btnBackLevels = document.getElementById('btn-back-levels');
  const btnBackInstructions = document.getElementById('btn-back-instructions');
  const btnBackSettings = document.getElementById('btn-back-settings');

  const setMusic = document.getElementById('set-music');
  const setSfx = document.getElementById('set-sfx');
  const setShake = document.getElementById('set-shake');
  const setHints = document.getElementById('set-hints');

  const btnMute = document.getElementById('btn-mute');
  const btnPause = document.getElementById('btn-pause');
  const btnResume = document.getElementById('btn-resume');
  const btnRestartPause = document.getElementById('btn-restart-pause');
  const btnMenuPause = document.getElementById('btn-menu-pause');
  const btnNext = document.getElementById('btn-next');
  const btnRetry = document.getElementById('btn-retry');
  const btnMenuResult = document.getElementById('btn-menu-result');
  const levelCards = Array.from(document.querySelectorAll('.level-card'));

  // World coordinate system (scaled cleanly to any viewport)
  const WORLD_W = 1280;
  const WORLD_H = 720;
  const SURFACE_Y = 122;

  // Web Audio SFX & Monsoon Music
  let audioCtx = null;
  let muted = false;
  let musicEnabled = true;
  let shakeEnabled = true;
  let hintsEnabled = true;
  let musicGain = null;
  let musicStarted = false;
  let moveSfxTimer = 0;
  let warnSfxTimer = 0;

  function ensureAudio() {
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) audioCtx = new AudioContextClass();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => { });
    }
    if (audioCtx && !musicStarted) {
      startMonsoonMusic();
    }
  }

  function startMonsoonMusic() {
    if (!audioCtx || musicStarted) return;
    musicStarted = true;
    musicGain = audioCtx.createGain();
    musicGain.gain.value = musicEnabled && !muted ? 0.045 : 0;
    musicGain.connect(audioCtx.destination);

    // Filtered noise for soft monsoon rain ambience
    const bufferSize = audioCtx.sampleRate * 2;
    const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;

    noise.connect(filter);
    filter.connect(musicGain);
    noise.start();
  }

  function syncMusicVolume() {
    if (musicGain && audioCtx) {
      musicGain.gain.setTargetAtTime(musicEnabled && !muted ? 0.045 : 0, audioCtx.currentTime, 0.1);
    }
  }

  function playTone(freq, duration, type = 'sine', gainVal = 0.08, endFreq = null) {
    if (muted || !audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function sfxPing() {
    playTone(620, 0.28, 'sine', 0.07, 1180);
  }
  function sfxCollect() {
    playTone(523, 0.14, 'triangle', 0.09, 784);
    setTimeout(() => playTone(784, 0.18, 'triangle', 0.08, 1046), 70);
  }
  function sfxHit() {
    playTone(150, 0.26, 'sawtooth', 0.11, 52);
  }
  function sfxWin() {
    playTone(523, 0.16, 'triangle', 0.09);
    setTimeout(() => playTone(659, 0.16, 'triangle', 0.09), 110);
    setTimeout(() => playTone(784, 0.28, 'triangle', 0.1), 220);
  }
  function sfxLose() {
    playTone(260, 0.22, 'sawtooth', 0.08, 180);
    setTimeout(() => playTone(180, 0.32, 'sawtooth', 0.09, 90), 170);
  }
  function sfxMove() {
    playTone(95, 0.1, 'sine', 0.025, 72);
  }
  function sfxEnemyWarn() {
    playTone(880, 0.08, 'square', 0.035);
    setTimeout(() => playTone(880, 0.08, 'square', 0.035), 110);
  }
  function sfxWaterWarn() {
    playTone(210, 0.18, 'sine', 0.05, 130);
  }

  // Exactly 3 Playable Levels
  const LEVELS = [
    {
      id: 0,
      label: '1 · EASY',
      name: 'Calm Backwaters',
      timeLimit: 110,
      rainCount: 55,
      rainSpeed: 360,
      currentX: -6,
      darkness: 0.08,
      lightning: false,
      start: { x: 110, y: 380 },
      gate: { x: 1175, y: 350, w: 66, h: 175 },
      rocks: [
        { x: 310, y: 590, w: 165, h: 130 },
        { x: 575, y: 245, w: 125, h: 64 },
        { x: 835, y: 575, w: 155, h: 145 }
      ],
      mines: [
        { x: 440, y: 375, r: 18, ax: 0, ay: 45, speed: 0.85, phase: 0 },
        { x: 750, y: 345, r: 18, ax: 0, ay: 50, speed: 0.95, phase: 1.8 }
      ],
      whirlpools: [],
      runoffs: [
        { x: 290, y: SURFACE_Y, w: 40, h: 175, flowSpeed: 110, damage: 10 }
      ],
      sentries: [
        { speed: 48, r: 17, path: [{ x: 480, y: 205 }, { x: 630, y: 205 }] }
      ],
      prisms: [
        { x: 390, y: 235, dir: 0 },
        { x: 755, y: 500, dir: 3 }
      ],
      buoys: [
        { x: 255, y: 260 },
        { x: 495, y: 515 },
        { x: 635, y: 420 },
        { x: 875, y: 240 },
        { x: 1030, y: 495 }
      ]
    },
    {
      id: 1,
      label: '2 · MEDIUM',
      name: 'Squall Channel',
      timeLimit: 105,
      rainCount: 120,
      rainSpeed: 560,
      currentX: -28,
      darkness: 0.28,
      lightning: true,
      start: { x: 95, y: 400 },
      gate: { x: 1175, y: 330, w: 62, h: 150 },
      rocks: [
        { x: 250, y: 122, w: 120, h: 145 },
        { x: 260, y: 560, w: 160, h: 160 },
        { x: 520, y: 340, w: 135, h: 115 },
        { x: 775, y: 122, w: 130, h: 165 },
        { x: 790, y: 540, w: 155, h: 180 }
      ],
      mines: [
        { x: 430, y: 300, r: 20, ax: 0, ay: 120, speed: 1.8, phase: 0.2 },
        { x: 695, y: 420, r: 20, ax: 0, ay: 135, speed: 2.0, phase: 1.5 },
        { x: 965, y: 300, r: 20, ax: 45, ay: 95, speed: 1.9, phase: 2.6 },
        { x: 1055, y: 510, r: 20, ax: 0, ay: 90, speed: 2.2, phase: 0.8 },
        { x: 170, y: 295, r: 18, ax: 0, ay: 75, speed: 1.6, phase: 2.1 }
      ],
      whirlpools: [
        { x: 690, y: 245, r: 82, pull: 90 }
      ],
      runoffs: [
        { x: 290, y: SURFACE_Y, w: 54, h: 255, flowSpeed: 220, damage: 18 },
        { x: 680, y: SURFACE_Y, w: 54, h: 270, flowSpeed: 240, damage: 18 }
      ],
      sentries: [
        { speed: 95, r: 19, path: [{ x: 380, y: 210 }, { x: 520, y: 210 }, { x: 520, y: 490 }] },
        { speed: 105, r: 19, path: [{ x: 890, y: 200 }, { x: 1060, y: 360 }, { x: 890, y: 510 }] }
      ],
      prisms: [
        { x: 395, y: 470, dir: 0 },
        { x: 660, y: 315, dir: 1 },
        { x: 920, y: 215, dir: 0 }
      ],
      buoys: [
        { x: 205, y: 500 },
        { x: 440, y: 205 },
        { x: 465, y: 595 },
        { x: 660, y: 540 },
        { x: 710, y: 195 },
        { x: 945, y: 465 },
        { x: 1045, y: 225 }
      ]
    },
    {
      id: 2,
      label: '3 · HARD',
      name: 'Cyclone Trench',
      timeLimit: 120,
      rainCount: 165,
      rainSpeed: 690,
      currentX: -46,
      darkness: 0.4,
      lightning: true,
      start: { x: 90, y: 410 },
      gate: { x: 1175, y: 290, w: 60, h: 138 },
      rocks: [
        { x: 225, y: 122, w: 115, h: 175 },
        { x: 225, y: 550, w: 140, h: 170 },
        { x: 455, y: 310, w: 115, h: 155 },
        { x: 690, y: 122, w: 115, h: 180 },
        { x: 690, y: 545, w: 130, h: 175 },
        { x: 930, y: 315, w: 110, h: 150 }
      ],
      mines: [
        { x: 385, y: 250, r: 21, ax: 0, ay: 145, speed: 2.4, phase: 0.1 },
        { x: 390, y: 525, r: 21, ax: 55, ay: 75, speed: 2.2, phase: 1.9 },
        { x: 625, y: 280, r: 21, ax: 0, ay: 150, speed: 2.6, phase: 2.7 },
        { x: 625, y: 520, r: 21, ax: 48, ay: 80, speed: 2.3, phase: 0.6 },
        { x: 865, y: 265, r: 21, ax: 0, ay: 140, speed: 2.7, phase: 3.4 },
        { x: 870, y: 515, r: 21, ax: 50, ay: 85, speed: 2.4, phase: 1.2 },
        { x: 1095, y: 365, r: 21, ax: 0, ay: 170, speed: 2.8, phase: 2.1 }
      ],
      whirlpools: [
        { x: 520, y: 575, r: 90, pull: 125 },
        { x: 875, y: 225, r: 86, pull: 120 }
      ],
      runoffs: [
        { x: 290, y: SURFACE_Y, w: 62, h: 295, flowSpeed: 290, damage: 22 },
        { x: 680, y: SURFACE_Y, w: 62, h: 310, flowSpeed: 310, damage: 22 },
        { x: 1020, y: SURFACE_Y, w: 62, h: 290, flowSpeed: 300, damage: 22 }
      ],
      sentries: [
        { speed: 120, r: 20, path: [{ x: 350, y: 195 }, { x: 560, y: 195 }, { x: 560, y: 500 }] },
        { speed: 130, r: 20, path: [{ x: 640, y: 220 }, { x: 830, y: 400 }, { x: 640, y: 580 }] },
        { speed: 140, r: 20, path: [{ x: 960, y: 190 }, { x: 1110, y: 360 }, { x: 960, y: 560 }] }
      ],
      prisms: [
        { x: 335, y: 325, dir: 0 },
        { x: 585, y: 465, dir: 3 },
        { x: 830, y: 345, dir: 0 }
      ],
      buoys: [
        { x: 165, y: 205 },
        { x: 175, y: 595 },
        { x: 395, y: 405 },
        { x: 530, y: 215 },
        { x: 625, y: 635 },
        { x: 760, y: 395 },
        { x: 865, y: 605 },
        { x: 990, y: 210 },
        { x: 1085, y: 595 }
      ]
    }
  ];

  // State
  const STORAGE_KEY = 'monsoon_periscope_unlocked';
  const SCORES_KEY = 'monsoon_periscope_scores';
  let unlockedLevel = 0;
  let levelScores = [0, 0, 0];
  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    if (!Number.isNaN(saved) && saved >= 0 && saved <= 2) unlockedLevel = saved;
    const savedScores = JSON.parse(localStorage.getItem(SCORES_KEY) || '[]');
    if (Array.isArray(savedScores) && savedScores.length === 3) {
      levelScores = savedScores.map((n) => Number(n) || 0);
    }
  } catch (_) { }

  let selectedLevel = 0;
  let currentLevelIndex = 0;
  let mode = 'menu'; // 'menu' | 'playing' | 'paused' | 'win' | 'lose'
  let timeLeft = 90;
  let elapsed = 0;
  let score = 0;
  let lightningAlpha = 0;
  let lightningCooldown = 4.5;
  let screenShake = 0;
  let gravityDir = 0; // 0: Down, 1: Left, 2: Up, 3: Right
  let actionCount = 0;

  let level = LEVELS[0];
  let player = null;
  let buoys = [];
  let mines = [];
  let sentries = [];
  let prisms = [];
  let rain = [];
  let particles = [];
  let sonarWaves = [];

  // Viewport transform cache
  let viewScale = 1;
  let viewOffsetX = 0;
  let viewOffsetY = 0;

  // Input
  const keys = new Set();
  const mouse = { x: WORLD_W / 2, y: WORLD_H / 2, active: false };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;

    viewScale = Math.min(w / WORLD_W, h / WORLD_H);
    viewOffsetX = (w - WORLD_W * viewScale) * 0.5;
    viewOffsetY = (h - WORLD_H * viewScale) * 0.5;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function screenToWorld(clientX, clientY) {
    return {
      x: (clientX - viewOffsetX) / viewScale,
      y: (clientY - viewOffsetY) / viewScale
    };
  }

  function initRain(cfg) {
    rain = [];
    for (let i = 0; i < cfg.rainCount; i++) {
      rain.push({
        x: Math.random() * (WORLD_W + 200) - 100,
        y: Math.random() * (SURFACE_Y + 40),
        len: 10 + Math.random() * 16,
        speed: cfg.rainSpeed * (0.8 + Math.random() * 0.45)
      });
    }
  }

  function loadLevel(index) {
    currentLevelIndex = index;
    level = LEVELS[index];
    timeLeft = level.timeLimit;
    elapsed = 0;
    score = 0;
    lightningAlpha = 0;
    lightningCooldown = 3.5 + Math.random() * 4;
    screenShake = 0;
    gravityDir = 0;
    actionCount = 0;
    particles = [];
    sonarWaves = [];

    player = {
      x: level.start.x,
      y: level.start.y,
      vx: 0,
      vy: 0,
      r: 22,
      hull: 100,
      invuln: 0,
      aimAngle: 0,
      pingCooldown: 0,
      facing: 1,
      tilt: 0,
      propPhase: 0,
      periscopeExtended: false,
      periscopeHeight: 0
    };

    buoys = level.buoys.map((b, i) => ({
      x: b.x,
      y: b.y,
      baseY: b.y,
      r: 16,
      collected: false,
      phase: i * 0.9
    }));

    mines = level.mines.map((m) => ({
      baseX: m.x,
      baseY: m.y,
      x: m.x,
      y: m.y,
      r: m.r,
      ax: m.ax,
      ay: m.ay,
      speed: m.speed,
      phase: m.phase
    }));

    prisms = (level.prisms || []).map((p) => ({
      x: p.x,
      y: p.y,
      dir: p.dir,
      angle: p.dir * (Math.PI / 2),
      targetAngle: p.dir * (Math.PI / 2),
      isSafe: true,
      scoredSafe: false,
      crossedSafe: false
    }));

    sentries = (level.sentries || []).map((s) => ({
      path: s.path,
      speed: s.speed,
      r: s.r,
      x: s.path[0].x,
      y: s.path[0].y,
      wpIndex: 1,
      dir: 1,
      angle: 0,
      alert: false
    }));
    evaluatePrismPathways();

    initRain(level);
    updateHUD();
  }

  function startLevel(index) {
    ensureAudio();
    loadLevel(index);
    mode = 'playing';
    menuScreen.classList.add('hidden');
    pauseScreen.classList.add('hidden');
    resultScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    controlsHint.classList.toggle('hidden', !hintsEnabled);
  }

  function showMenuPanel(panel) {
    [menuMain, menuLevels, menuInstructions, menuSettings].forEach((p) => {
      p.classList.toggle('hidden', p !== panel);
    });
  }

  function showMenu() {
    mode = 'menu';
    menuScreen.classList.remove('hidden');
    showMenuPanel(menuMain);
    pauseScreen.classList.add('hidden');
    resultScreen.classList.add('hidden');
    hud.classList.add('hidden');
    controlsHint.classList.add('hidden');
  }

  function togglePause() {
    if (mode === 'playing') {
      mode = 'paused';
      pauseScreen.classList.remove('hidden');
    } else if (mode === 'paused') {
      mode = 'playing';
      pauseScreen.classList.add('hidden');
    }
  }

  function finishLevel(won, reason = '') {
    mode = won ? 'win' : 'lose';
    resultScreen.classList.remove('hidden');

    if (won) {
      sfxWin();
      if (currentLevelIndex >= unlockedLevel && currentLevelIndex < 2) {
        unlockedLevel = currentLevelIndex + 1;
        try {
          localStorage.setItem(STORAGE_KEY, String(unlockedLevel));
        } catch (_) { }
        syncLevelCards();
      }
      const timeBonus = Math.round(timeLeft * 10);
      const hullBonus = Math.round(player.hull * 5);
      score += timeBonus + hullBonus;
      if (score > levelScores[currentLevelIndex]) {
        levelScores[currentLevelIndex] = score;
        try {
          localStorage.setItem(SCORES_KEY, JSON.stringify(levelScores));
        } catch (_) {}
      }
      resultBadge.textContent = 'SECTOR CLEAR';
      resultBadge.classList.remove('lose');
      resultTitle.textContent = currentLevelIndex === 2 ? 'MISSION COMPLETE' : 'EXTRACTION COMPLETE';
      resultSubtitle.textContent =
        currentLevelIndex === 2
          ? 'You conquered all 3 monsoon sectors!'
          : `${level.name} cleared with +${timeBonus} time & +${hullBonus} hull bonus.`;
      btnNext.textContent = currentLevelIndex < 2 ? 'NEXT LEVEL' : 'PLAY AGAIN';
      btnNext.classList.remove('hidden');
    } else {
      sfxLose();
      resultBadge.textContent = 'SIGNAL LOST';
      resultBadge.classList.add('lose');
      resultTitle.textContent = 'SUBMARINE DISABLED';
      resultSubtitle.textContent = reason || 'The monsoon claimed the vessel.';
      btnNext.classList.add('hidden');
    }

    resScore.textContent = String(score);
    resHull.textContent = `${Math.max(0, Math.round(player.hull))}%`;
    resTime.textContent = formatTime(timeLeft);
    updateHUD();
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  let lastHudKey = '';

  function updateHUD() {
    if (!player) return;
    const collected = buoys.filter((b) => b.collected).length;
    const arrows = ['↓', '←', '↑', '→'];
    const h = Math.max(0, Math.round(player.hull));
    const timeStr = formatTime(timeLeft);
    const gravStr = `${arrows[gravityDir]} · ${actionCount % 5}/5`;
    const key = `${level.label}|${collected}|${score}|${gravStr}|${h}|${timeStr}`;
    if (key === lastHudKey) return;
    lastHudKey = key;

    hudLevel.textContent = level.label;
    hudBuoys.textContent = `${collected} / ${buoys.length}`;
    hudScore.textContent = String(score);
    hudGravity.textContent = gravStr;
    hudHull.textContent = String(h);
    hudHullBar.style.width = `${h}%`;
    hudTime.textContent = timeStr;
    if (hullPill) hullPill.classList.toggle('danger', h <= 30);
    if (timePill) timePill.classList.toggle('danger', timeLeft <= 15);
  }

  function spawnParticles(x, y, color, count = 10, speed = 110) {
    if (particles.length > 120) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.85) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 2 + Math.random() * 3.5,
        life: 0.35 + Math.random() * 0.45,
        maxLife: 0.8,
        color
      });
    }
  }

  function registerAction() {
    actionCount += 1;
    if (actionCount % 5 === 0) {
      gravityDir = (gravityDir + 1) % 4;
      playTone(330, 0.22, 'sine', 0.08, 495);
      if (player) spawnParticles(player.x, player.y, '#a78bfa', 14, 110);
    }
  }

  function triggerSonarPing() {
    if (mode !== 'playing' || !player || player.pingCooldown > 0) return;
    player.pingCooldown = 0.65;
    sfxPing();
    registerAction();
    const pingRange = player.periscopeExtended ? 325 : 255;
    sonarWaves.push({
      x: player.x,
      y: player.y,
      r: 16,
      maxR: pingRange,
      alpha: 0.95
    });
  }

  function evaluatePrismPathways() {
    const beamLen = 290;
    const corridorHalfW = 36;
    for (const p of prisms) {
      const a = p.dir * (Math.PI / 2);
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      let blocked = false;

      // Check rock obstacles along beam corridor
      for (const r of level.rocks) {
        const cx = r.x + r.w * 0.5;
        const cy = r.y + r.h * 0.5;
        const vx = cx - p.x;
        const vy = cy - p.y;
        const proj = vx * dx + vy * dy;
        const perp = Math.abs(vx * -dy + vy * dx);
        const radius = Math.max(r.w, r.h) * 0.42;
        if (proj > 0 && proj < beamLen + radius && perp < corridorHalfW + radius) {
          blocked = true;
          break;
        }
      }

      // Check patrolling mines / sentries along beam corridor
      if (!blocked) {
        for (const m of mines) {
          const vx = m.x - p.x;
          const vy = m.y - p.y;
          const proj = vx * dx + vy * dy;
          const perp = Math.abs(vx * -dy + vy * dx);
          if (proj > 0 && proj < beamLen && perp < corridorHalfW + m.r) {
            blocked = true;
            break;
          }
        }
      }

      if (!blocked) {
        for (const s of sentries) {
          const vx = s.x - p.x;
          const vy = s.y - p.y;
          const proj = vx * dx + vy * dy;
          const perp = Math.abs(vx * -dy + vy * dx);
          if (proj > 0 && proj < beamLen && perp < corridorHalfW + s.r) {
            blocked = true;
            break;
          }
        }
      }

      p.isSafe = !blocked;
    }
  }

  function rotatePrism(prism) {
    prism.dir = (prism.dir + 1) % 4;
    prism.targetAngle += Math.PI / 2;
    evaluatePrismPathways();
    if (prism.isSafe && !prism.scoredSafe) {
      prism.scoredSafe = true;
      score += 100;
    }
    registerAction();
    playTone(prism.isSafe ? 520 : 310, 0.12, 'triangle', 0.06, prism.isSafe ? 740 : 220);
    spawnParticles(prism.x, prism.y, prism.isSafe ? '#4ade80' : '#ff5c67', 8, 70);
  }

  function rotateNearestPrism() {
    if (mode !== 'playing' || !player || prisms.length === 0) return;
    let best = null;
    let bestDist = 240;
    for (const p of prisms) {
      const d = Math.hypot(p.x - player.x, p.y - player.y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (best) rotatePrism(best);
  }

  function damagePlayer(amount, pushX = 0, pushY = 0) {
    if (player.invuln > 0 || mode !== 'playing') return;
    player.hull = Math.max(0, player.hull - amount);
    score = Math.max(0, score - (amount >= 20 ? 75 : 50));
    player.invuln = 1.05;
    player.vx += pushX;
    player.vy += pushY;
    if (shakeEnabled) screenShake = 9;
    sfxHit();
    spawnParticles(player.x, player.y, '#ff5c67', 16, 150);
    if (player.hull <= 0) {
      finishLevel(false, 'Your hull breached against the monsoon hazards.');
    }
  }

  function circleRectResolve(circle, rect) {
    const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.w));
    const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.h));
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    const distSq = dx * dx + dy * dy;
    if (distSq < circle.r * circle.r) {
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = circle.r - dist;
      const nx = dx / dist;
      const ny = dy / dist;
      circle.x += nx * overlap;
      circle.y += ny * overlap;
      return { hit: true, nx, ny };
    }
    return { hit: false };
  }

  // Update loop
  function update(dt) {
    // Animate rain even on menu backdrop
    for (const drop of rain) {
      drop.x -= 130 * dt;
      drop.y += drop.speed * dt;
      if (drop.y > SURFACE_Y + 18) {
        drop.y = -20;
        drop.x = Math.random() * (WORLD_W + 240);
      }
    }

    if (mode !== 'playing') return;

    elapsed += dt;
    timeLeft = Math.max(0, timeLeft - dt);
    if (timeLeft <= 0) {
      finishLevel(false, 'Battery reserves depleted before extraction.');
      return;
    }

    // Lightning
    if (level.lightning) {
      lightningCooldown -= dt;
      if (lightningCooldown <= 0) {
        lightningAlpha = 0.42;
        lightningCooldown = 4.2 + Math.random() * 5.2;
      }
      lightningAlpha = Math.max(0, lightningAlpha - dt * 1.4);
    }

    screenShake = Math.max(0, screenShake - dt * 28);
    if (player.invuln > 0) player.invuln -= dt;
    if (player.pingCooldown > 0) player.pingCooldown -= dt;

    // Periscope extension (Shift or E)
    player.periscopeExtended = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyE');
    const targetPeriscopeH = player.periscopeExtended ? 1 : 0;
    player.periscopeHeight += (targetPeriscopeH - player.periscopeHeight) * Math.min(1, dt * 10);

    // Movement input
    let ix = 0;
    let iy = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) ix -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) ix += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) iy -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) iy += 1;

    if (ix !== 0 || iy !== 0) {
      moveSfxTimer -= dt;
      if (moveSfxTimer <= 0) {
        sfxMove();
        moveSfxTimer = 0.28;
      }
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
      const accel = player.periscopeExtended ? 560 : 760;
      player.vx += ix * accel * dt;
      player.vy += iy * accel * dt;
      if (Math.abs(ix) > 0.1) player.facing = ix > 0 ? 1 : -1;

      if (Math.random() < 0.45) {
        particles.push({
          x: player.x - player.facing * 26,
          y: player.y + (Math.random() * 10 - 5),
          vx: -player.facing * (25 + Math.random() * 35),
          vy: -18 - Math.random() * 25,
          r: 2 + Math.random() * 2.5,
          life: 0.45,
          maxLife: 0.45,
          color: 'rgba(180, 240, 255, 0.7)'
        });
      }
    }

    // Smooth directional tilt & propeller animation
    const targetTilt = Math.max(-0.28, Math.min(0.28, (player.vy / 260) * 0.25)) * player.facing;
    player.tilt += (targetTilt - player.tilt) * Math.min(1, dt * 10);
    const speedMag = Math.hypot(player.vx, player.vy);
    player.propPhase += (4 + speedMag * 0.08) * dt;

    // Monsoon current + 90-degree rotating gravity
    const gravStrength = 75 + currentLevelIndex * 35;
    const gravAngles = [Math.PI / 2, Math.PI, -Math.PI / 2, 0]; // Down, Left, Up, Right
    const ga = gravAngles[gravityDir];
    const gx = Math.cos(ga) * gravStrength;
    const gy = Math.sin(ga) * gravStrength;

    player.vx += (level.currentX * 1.4 + gx) * dt;
    player.vy += gy * dt;

    // Whirlpool pull
    for (const wp of level.whirlpools) {
      const dx = wp.x - player.x;
      const dy = wp.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist < wp.r * 1.6 && dist > 1) {
        const strength = (1 - dist / (wp.r * 1.6)) * wp.pull;
        player.vx += (dx / dist) * strength * dt;
        player.vy += (dy / dist) * strength * dt;
      }
    }

    // Drag & clamp speed
    const drag = Math.pow(0.08, dt);
    player.vx *= drag;
    player.vy *= drag;

    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Bounds
    player.x = Math.max(player.r, Math.min(WORLD_W - player.r, player.x));
    player.y = Math.max(SURFACE_Y + player.r + 4, Math.min(WORLD_H - player.r, player.y));

    // Aim periscope toward mouse
    if (mouse.active) {
      player.aimAngle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
    }

    // Rock collisions
    for (const rock of level.rocks) {
      const res = circleRectResolve(player, rock);
      if (res.hit) {
        const speed = Math.hypot(player.vx, player.vy);
        if (speed > 130) {
          damagePlayer(12, res.nx * 140, res.ny * 140);
        } else {
          player.vx += res.nx * 40;
          player.vy += res.ny * 40;
        }
      }
    }

    // Terrace Sluice Prism Stalks & Safe/Dangerous Pathway Beams
    for (const p of prisms) {
      const safeColor = p.isSafe ? '74, 222, 128' : '255, 92, 103';

      // Light beam illuminating safe or blocked pathway
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      const pGrad = ctx.createRadialGradient(8, 0, 4, 150, 0, 290);
      pGrad.addColorStop(0, `rgba(${safeColor}, 0.34)`);
      pGrad.addColorStop(1, `rgba(${safeColor}, 0)`);
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 290, -0.22, 0.22);
      ctx.closePath();
      ctx.fill();

      // Pathway status label along the beam
      ctx.fillStyle = p.isSafe ? '#4ade80' : '#ff5c67';
      ctx.font = 'bold 10px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.isSafe ? 'SAFE' : 'BLOCKED', 120, -10);
      ctx.restore();

      // Prism stalk base & rotating crystal head
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.lineTo(0, 0);
      ctx.stroke();

      ctx.rotate(p.angle);
      ctx.fillStyle = p.isSafe ? '#4ade80' : '#ff5c67';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-6, -9);
      ctx.lineTo(-6, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Enemy Sentries with Patrol Scanner & Proximity Warning
    for (const s of sentries) {
      // Scanner cone
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      const scanGrad = ctx.createRadialGradient(0, 0, 4, 55, 0, 110);
      scanGrad.addColorStop(0, s.alert ? 'rgba(255, 92, 103, 0.35)' : 'rgba(251, 146, 60, 0.22)');
      scanGrad.addColorStop(1, 'rgba(255, 92, 103, 0)');
      ctx.fillStyle = scanGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 110, -0.32, 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Proximity warning ring
      if (s.alert) {
        const pulse = 1 + Math.sin(elapsed * 10) * 0.18;
        ctx.beginPath();
        ctx.arc(s.x, s.y, (s.r + 12) * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 92, 103, 0.78)';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = '#ff5c67';
        ctx.font = 'bold 13px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', s.x, s.y - s.r - 12);
      }

      // Sentry drone body
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = s.alert ? '#ff5c67' : '#fb923c';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(s.r + 4, 0);
      ctx.lineTo(-s.r * 0.8, -s.r * 0.85);
      ctx.lineTo(-s.r * 0.45, 0);
      ctx.lineTo(-s.r * 0.8, s.r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = s.alert ? '#ff5c67' : '#facc15';
      ctx.beginPath();
      ctx.arc(4, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Mines
    for (const mine of mines) {
      mine.x = mine.baseX + Math.sin(elapsed * mine.speed + mine.phase) * mine.ax;
      mine.y = mine.baseY + Math.cos(elapsed * mine.speed + mine.phase) * mine.ay;
      const dx = player.x - mine.x;
      const dy = player.y - mine.y;
      const dist = Math.hypot(dx, dy);
      if (dist < player.r + mine.r) {
        const nx = dx / (dist || 1);
        const ny = dy / (dist || 1);
        damagePlayer(25, nx * 240, ny * 240);
      }
    }

    // Sonar waves (collect buoys within wave ring too!)
    for (let i = sonarWaves.length - 1; i >= 0; i--) {
      const sw = sonarWaves[i];
      sw.r += 360 * dt;
      sw.alpha = Math.max(0, 1 - sw.r / sw.maxR);

      for (const b of buoys) {
        if (!b.collected) {
          const d = Math.hypot(b.x - sw.x, b.y - sw.y);
          if (Math.abs(d - sw.r) < 28) {
            b.collected = true;
            score += 200;
            sfxCollect();
            spawnParticles(b.x, b.y, '#f4b942', 14, 120);
          }
        }
      }

      if (sw.r >= sw.maxR) sonarWaves.splice(i, 1);
    }

    // Buoys direct pickup + gentle gravity drift
    for (const b of buoys) {
      if (b.collected) continue;
      b.x = Math.max(b.r + 12, Math.min(WORLD_W - b.r - 12, b.x + Math.cos(ga) * 14 * dt));
      b.baseY = Math.max(SURFACE_Y + b.r + 12, Math.min(WORLD_H - b.r - 12, b.baseY + Math.sin(ga) * 14 * dt));
      b.y = b.baseY + Math.sin(elapsed * 2.4 + b.phase) * 7;
      const dist = Math.hypot(player.x - b.x, player.y - b.y);
      if (dist < player.r + b.r + 6) {
        b.collected = true;
        score += 200;
        sfxCollect();
        spawnParticles(b.x, b.y, '#f4b942', 14, 120);
      }
    }

    // Extraction Gate check
    const allCollected = buoys.every((b) => b.collected);
    if (allCollected) {
      const g = level.gate;
      if (
        player.x + player.r > g.x &&
        player.x - player.r < g.x + g.w &&
        player.y + player.r > g.y &&
        player.y - player.r < g.y + g.h
      ) {
        finishLevel(true);
        return;
      }
    }

    // Overflowing Monsoon Runoff Channels
    for (const ro of level.runoffs || []) {
      if (
        player.x + player.r > ro.x - ro.w * 0.5 &&
        player.x - player.r < ro.x + ro.w * 0.5 &&
        player.y + player.r > ro.y &&
        player.y - player.r < ro.y + ro.h
      ) {
        player.vy += ro.flowSpeed * dt * 2.2;
        sfxWaterWarn();
        damagePlayer(ro.damage, (player.x < ro.x ? -1 : 1) * 110, 150);
      }
    }

    // Patrolling Enemy Sentries
    warnSfxTimer = Math.max(0, warnSfxTimer - dt);
    let anyAlert = false;
    for (const s of sentries) {
      const target = s.path[s.wpIndex];
      const dx = target.x - s.x;
      const dy = target.y - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) {
        s.wpIndex += s.dir;
        if (s.wpIndex >= s.path.length || s.wpIndex < 0) {
          s.dir *= -1;
          s.wpIndex += s.dir * 2;
        }
      } else {
        s.angle = Math.atan2(dy, dx);
        s.x += (dx / dist) * s.speed * dt;
        s.y += (dy / dist) * s.speed * dt;
      }

      const pdx = player.x - s.x;
      const pdy = player.y - s.y;
      const pdist = Math.hypot(pdx, pdy);
      s.alert = pdist < 175;
      if (s.alert) anyAlert = true;
      if (pdist < player.r + s.r) {
        const nx = pdx / (pdist || 1);
        const ny = pdy / (pdist || 1);
        damagePlayer(28, nx * 260, ny * 260);
      }
    }
    if (anyAlert && warnSfxTimer <= 0) {
      sfxEnemyWarn();
      warnSfxTimer = 1.1;
    }

    // Smooth 90-degree prism stalk rotation & live pathway detection
    for (const p of prisms) {
      p.angle += (p.targetAngle - p.angle) * Math.min(1, dt * 12);
    }
    evaluatePrismPathways();

    // Award points for crossing an identified safe pathway
    for (const p of prisms) {
      if (p.isSafe && !p.crossedSafe) {
        const a = p.dir * (Math.PI / 2);
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        const vx = player.x - p.x;
        const vy = player.y - p.y;
        const proj = vx * dx + vy * dy;
        const perp = Math.abs(vx * -dy + vy * dx);
        if (proj > 30 && proj < 270 && perp < 42) {
          p.crossedSafe = true;
          score += 150;
          spawnParticles(player.x, player.y, '#4ade80', 10, 90);
        }
      }
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    updateHUD();
  }

  // Render
  function draw() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.fillStyle = '#030d14';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    let sx = 0;
    let sy = 0;
    if (screenShake > 0) {
      sx = (Math.random() - 0.5) * screenShake;
      sy = (Math.random() - 0.5) * screenShake;
    }
    ctx.translate(viewOffsetX + sx, viewOffsetY + sy);
    ctx.scale(viewScale, viewScale);

    // Clip to world bounds
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_W, WORLD_H);
    ctx.clip();

    // Stormy monsoon sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, SURFACE_Y);
    skyGrad.addColorStop(0, '#132a33');
    skyGrad.addColorStop(0.55, '#244b52');
    skyGrad.addColorStop(1, '#3b6b63');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, WORLD_W, SURFACE_Y);

    // Distant misty hills
    ctx.fillStyle = '#1f453e';
    ctx.beginPath();
    ctx.moveTo(0, SURFACE_Y);
    ctx.quadraticCurveTo(180, 26, 380, 68);
    ctx.quadraticCurveTo(600, 18, 860, 64);
    ctx.quadraticCurveTo(1080, 22, 1280, 58);
    ctx.lineTo(1280, SURFACE_Y);
    ctx.closePath();
    ctx.fill();

    // Terraced paddy fields along the hillside
    const terraces = [
      { y: 66, color: '#2b5e46', ridge: '#4f8c68' },
      { y: 84, color: '#35704f', ridge: '#63a378' },
      { y: 102, color: '#25523b', ridge: '#467d5b' }
    ];
    for (let t = 0; t < terraces.length; t++) {
      const tr = terraces[t];
      ctx.fillStyle = tr.color;
      ctx.beginPath();
      ctx.moveTo(0, SURFACE_Y);
      for (let x = 0; x <= WORLD_W; x += 64) {
        const wave = Math.sin(x * 0.008 + t * 1.3) * 5;
        ctx.lineTo(x, tr.y + wave);
      }
      ctx.lineTo(WORLD_W, SURFACE_Y);
      ctx.closePath();
      ctx.fill();

      // Earthen bund / terrace ridge
      ctx.strokeStyle = tr.ridge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= WORLD_W; x += 64) {
        const wave = Math.sin(x * 0.008 + t * 1.3) * 5;
        if (x === 0) ctx.moveTo(x, tr.y + wave);
        else ctx.lineTo(x, tr.y + wave);
      }
      ctx.stroke();
    }

    // Scenic timber & stone sluice gates on the paddy bank
    const bankSluices = [290, 680, 1020];
    for (const sxPos of bankSluices) {
      ctx.fillStyle = '#3b2f26';
      ctx.fillRect(sxPos - 14, SURFACE_Y - 34, 28, 34);
      ctx.fillStyle = '#5c4938';
      ctx.fillRect(sxPos - 18, SURFACE_Y - 38, 36, 6);
      ctx.fillStyle = 'rgba(130, 225, 240, 0.45)';
      ctx.fillRect(sxPos - 7, SURFACE_Y - 22, 14, 22);
    }

    // Deep water channel background
    const seaGrad = ctx.createLinearGradient(0, SURFACE_Y, 0, WORLD_H);
    seaGrad.addColorStop(0, '#0f4752');
    seaGrad.addColorStop(0.45, '#092e39');
    seaGrad.addColorStop(1, '#04161e');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, SURFACE_Y, WORLD_W, WORLD_H - SURFACE_Y);

    // Subtle submerged channel ledges for depth
    ctx.fillStyle = 'rgba(20, 68, 72, 0.22)';
    ctx.fillRect(0, WORLD_H - 42, WORLD_W, 42);

    // Subtle underwater light shafts
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = '#7ad9e6';
    for (let i = 0; i < 5; i++) {
      const rx = 120 + i * 250 + Math.sin(elapsed * 0.6 + i) * 24;
      ctx.beginPath();
      ctx.moveTo(rx, SURFACE_Y);
      ctx.lineTo(rx + 90, SURFACE_Y);
      ctx.lineTo(rx - 30, WORLD_H);
      ctx.lineTo(rx - 140, WORLD_H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Animated waves along surface
    ctx.beginPath();
    ctx.moveTo(0, SURFACE_Y);
    for (let x = 0; x <= WORLD_W; x += 24) {
      const y = SURFACE_Y + Math.sin(x * 0.018 + elapsed * 3.2) * 5 + Math.cos(x * 0.032 - elapsed * 2.1) * 3;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(130, 225, 240, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Rain streaks + surface splashes
    ctx.strokeStyle = 'rgba(200, 236, 245, 0.38)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (const drop of rain) {
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - 4, drop.y + drop.len);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(180, 235, 245, 0.28)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const rx = ((i * 173 + elapsed * 120) % (WORLD_W - 40)) + 20;
      const rw = 4 + ((elapsed * 18 + i * 3) % 8);
      ctx.beginPath();
      ctx.ellipse(rx, SURFACE_Y + 2, rw, 1.8, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Overflowing Monsoon Runoff Channels
    for (const ro of level.runoffs || []) {
      const left = ro.x - ro.w * 0.5;
      const roGrad = ctx.createLinearGradient(0, ro.y, 0, ro.y + ro.h);
      roGrad.addColorStop(0, 'rgba(186, 242, 255, 0.55)');
      roGrad.addColorStop(0.7, 'rgba(94, 214, 232, 0.28)');
      roGrad.addColorStop(1, 'rgba(94, 214, 232, 0)');
      ctx.fillStyle = roGrad;
      ctx.fillRect(left, ro.y, ro.w, ro.h);

      // Animated cascading whitewater streaks
      ctx.strokeStyle = 'rgba(230, 250, 255, 0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const sx = left + 8 + (i * (ro.w - 16)) / 3;
        const offset = (elapsed * ro.flowSpeed + i * 45) % ro.h;
        ctx.beginPath();
        ctx.moveTo(sx, ro.y + offset);
        ctx.lineTo(sx, Math.min(ro.y + ro.h, ro.y + offset + 24));
        ctx.stroke();
      }
    }

    // Whirlpools
    for (const wp of level.whirlpools) {
      ctx.save();
      ctx.translate(wp.x, wp.y);
      ctx.rotate(elapsed * 2.2);
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, wp.r * (0.4 + i * 0.28), i * 1.4, i * 1.4 + 2.4);
        ctx.strokeStyle = `rgba(92, 214, 228, ${0.35 - i * 0.08})`;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Extraction Sluice Gate
    const allCollected = buoys.every((b) => b.collected);
    const g = level.gate;
    ctx.save();
    ctx.fillStyle = allCollected ? 'rgba(74, 222, 128, 0.22)' : 'rgba(148, 163, 184, 0.12)';
    ctx.strokeStyle = allCollected ? '#4ade80' : '#64748b';
    ctx.lineWidth = 3;
    ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.strokeRect(g.x, g.y, g.w, g.h);
    // Sluice gate horizontal bars when locked
    if (!allCollected) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 2;
      for (let by = g.y + 22; by < g.y + g.h - 10; by += 24) {
        ctx.beginPath();
        ctx.moveTo(g.x + 6, by);
        ctx.lineTo(g.x + g.w - 6, by);
        ctx.stroke();
      }
    }
    ctx.fillStyle = allCollected ? '#4ade80' : '#94a3b8';
    ctx.font = 'bold 11px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(allCollected ? 'SLUICE OPEN' : 'LOCKED', g.x + g.w / 2, g.y - 10);
    ctx.restore();

    // Mossy hillside terrace rocks
    for (const r of level.rocks) {
      ctx.fillStyle = '#143038';
      ctx.strokeStyle = '#3b6e68';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 14);
      ctx.fill();
      ctx.stroke();

      // Subtle moss highlight on top edge
      ctx.fillStyle = 'rgba(94, 179, 126, 0.28)';
      ctx.beginPath();
      ctx.roundRect(r.x + 4, r.y + 3, r.w - 8, 8, 6);
      ctx.fill();
    }

    // Terrace Sluice Prism Stalks & Safe/Dangerous Pathway Beams
    for (const p of prisms) {
      const safeColor = p.isSafe ? '74, 222, 128' : '255, 92, 103';

      // Light beam illuminating safe or blocked pathway
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      const pGrad = ctx.createRadialGradient(8, 0, 4, 150, 0, 290);
      pGrad.addColorStop(0, `rgba(${safeColor}, 0.34)`);
      pGrad.addColorStop(1, `rgba(${safeColor}, 0)`);
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 290, -0.22, 0.22);
      ctx.closePath();
      ctx.fill();

      // Pathway status label along the beam
      ctx.fillStyle = p.isSafe ? '#4ade80' : '#ff5c67';
      ctx.font = 'bold 10px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(p.isSafe ? 'SAFE' : 'BLOCKED', 120, -10);
      ctx.restore();

      // Prism stalk base & rotating crystal head
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.lineTo(0, 0);
      ctx.stroke();

      ctx.rotate(p.angle);
      ctx.fillStyle = p.isSafe ? '#4ade80' : '#ff5c67';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-6, -9);
      ctx.lineTo(-6, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Enemy Sentries with Patrol Scanner & Proximity Warning
    for (const s of sentries) {
      // Scanner cone
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      const scanGrad = ctx.createRadialGradient(0, 0, 4, 55, 0, 110);
      scanGrad.addColorStop(0, s.alert ? 'rgba(255, 92, 103, 0.35)' : 'rgba(251, 146, 60, 0.22)');
      scanGrad.addColorStop(1, 'rgba(255, 92, 103, 0)');
      ctx.fillStyle = scanGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 110, -0.32, 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Proximity warning ring
      if (s.alert) {
        const pulse = 1 + Math.sin(elapsed * 10) * 0.18;
        ctx.beginPath();
        ctx.arc(s.x, s.y, (s.r + 12) * pulse, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 92, 103, 0.78)';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.fillStyle = '#ff5c67';
        ctx.font = 'bold 13px Segoe UI, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', s.x, s.y - s.r - 12);
      }

      // Sentry drone body
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = s.alert ? '#ff5c67' : '#fb923c';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(s.r + 4, 0);
      ctx.lineTo(-s.r * 0.8, -s.r * 0.85);
      ctx.lineTo(-s.r * 0.45, 0);
      ctx.lineTo(-s.r * 0.8, s.r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = s.alert ? '#ff5c67' : '#facc15';
      ctx.beginPath();
      ctx.arc(4, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Mines
    for (const m of mines) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.strokeStyle = '#9aa8b2';
      ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + elapsed * 0.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (m.r - 3), Math.sin(a) * (m.r - 3));
        ctx.lineTo(Math.cos(a) * (m.r + 7), Math.sin(a) * (m.r + 7));
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, m.r, 0, Math.PI * 2);
      ctx.fillStyle = '#273138';
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fillStyle = Math.sin(elapsed * 6 + m.phase) > 0 ? '#ff5c67' : '#7f1d1d';
      ctx.fill();
      ctx.restore();
    }

    // Weather Buoys
    for (const b of buoys) {
      if (b.collected) continue;
      ctx.save();
      ctx.translate(b.x, b.y);
      const pulse = 1 + Math.sin(elapsed * 5 + b.phase) * 0.2;
      ctx.beginPath();
      ctx.arc(0, 0, b.r * 1.45 * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(244, 185, 66, 0.32)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fillStyle = '#f4b942';
      ctx.fill();
      ctx.strokeStyle = '#fff3c4';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#14242e';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Sonar waves
    for (const sw of sonarWaves) {
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(73, 209, 194, ${sw.alpha})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Player Submarine + Periscope Beam
    if (player) {
      const beamRange = 260 + player.periscopeHeight * 90;
      const beamSpread = 0.28 + player.periscopeHeight * 0.12;
      const mastTopY = -30 - player.periscopeHeight * 22;

      // Spotlight beam aimed at mouse from periscope lens
      ctx.save();
      ctx.translate(player.x, player.y + mastTopY * 0.35);
      ctx.rotate(player.aimAngle);
      const beamGrad = ctx.createRadialGradient(18, 0, 8, beamRange * 0.5, 0, beamRange);
      beamGrad.addColorStop(0, 'rgba(255, 238, 175, 0.3)');
      beamGrad.addColorStop(1, 'rgba(255, 238, 175, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.arc(10, 0, beamRange, -beamSpread, beamSpread);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Submarine body
      ctx.save();
      ctx.translate(player.x, player.y);
      if (player.invuln > 0 && Math.floor(elapsed * 16) % 2 === 0) {
        ctx.globalAlpha = 0.5;
      }

      // Extendable Periscope mast
      ctx.strokeStyle = '#d9a43d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(0, mastTopY);
      ctx.lineTo(Math.cos(player.aimAngle) * 10, mastTopY + Math.sin(player.aimAngle) * 4);
      ctx.stroke();

      // Periscope lens glow
      ctx.fillStyle = player.periscopeExtended ? '#fef08a' : '#5eead4';
      ctx.beginPath();
      ctx.arc(Math.cos(player.aimAngle) * 10, mastTopY + Math.sin(player.aimAngle) * 4, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Hull with smooth directional tilt
      ctx.scale(player.facing, 1);
      ctx.rotate(player.tilt);
      ctx.fillStyle = '#e5a933';
      ctx.strokeStyle = '#fff0c2';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Animated propeller blades
      const bladeScale = Math.sin(player.propPhase);
      ctx.fillStyle = '#73531a';
      ctx.fillRect(-34, -8 * Math.abs(bladeScale) - 2, 7, 16 * Math.abs(bladeScale) + 4);

      // Glass viewport
      ctx.fillStyle = '#5eead4';
      ctx.beginPath();
      ctx.arc(12, -1, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Overflowing Monsoon Runoff Channels
    for (const ro of level.runoffs || []) {
      if (
        player.x + player.r > ro.x - ro.w * 0.5 &&
        player.x - player.r < ro.x + ro.w * 0.5 &&
        player.y + player.r > ro.y &&
        player.y - player.r < ro.y + ro.h
      ) {
        player.vy += ro.flowSpeed * dt * 2.2;
        sfxWaterWarn();
        damagePlayer(ro.damage, (player.x < ro.x ? -1 : 1) * 110, 150);
      }
    }

    // Patrolling Enemy Sentries
    warnSfxTimer = Math.max(0, warnSfxTimer - dt);
    let anyAlert = false;
    for (const s of sentries) {
      const target = s.path[s.wpIndex];
      const dx = target.x - s.x;
      const dy = target.y - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) {
        s.wpIndex += s.dir;
        if (s.wpIndex >= s.path.length || s.wpIndex < 0) {
          s.dir *= -1;
          s.wpIndex += s.dir * 2;
        }
      } else {
        s.angle = Math.atan2(dy, dx);
        s.x += (dx / dist) * s.speed * dt;
        s.y += (dy / dist) * s.speed * dt;
      }

      const pdx = player.x - s.x;
      const pdy = player.y - s.y;
      const pdist = Math.hypot(pdx, pdy);
      s.alert = pdist < 175;
      if (s.alert) anyAlert = true;
      if (pdist < player.r + s.r) {
        const nx = pdx / (pdist || 1);
        const ny = pdy / (pdist || 1);
        damagePlayer(28, nx * 260, ny * 260);
      }
    }
    if (anyAlert && warnSfxTimer <= 0) {
      sfxEnemyWarn();
      warnSfxTimer = 1.1;
    }

    // Smooth 90-degree prism stalk rotation & live pathway detection
    for (const p of prisms) {
      p.angle += (p.targetAngle - p.angle) * Math.min(1, dt * 12);
    }
    evaluatePrismPathways();

    // Award points for crossing an identified safe pathway
    for (const p of prisms) {
      if (p.isSafe && !p.crossedSafe) {
        const a = p.dir * (Math.PI / 2);
        const dx = Math.cos(a);
        const dy = Math.sin(a);
        const vx = player.x - p.x;
        const vy = player.y - p.y;
        const proj = vx * dx + vy * dy;
        const perp = Math.abs(vx * -dy + vy * dx);
        if (proj > 30 && proj < 270 && perp < 42) {
          p.crossedSafe = true;
          score += 150;
          spawnParticles(player.x, player.y, '#4ade80', 10, 90);
        }
      }
    }

    // Particles
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Monsoon darkness tint
    if (level.darkness > 0) {
      ctx.fillStyle = `rgba(2, 10, 18, ${level.darkness})`;
      ctx.fillRect(0, SURFACE_Y, WORLD_W, WORLD_H - SURFACE_Y);
    }

    // Lightning flash
    if (lightningAlpha > 0) {
      ctx.fillStyle = `rgba(220, 240, 255, ${lightningAlpha})`;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }

    // Level 1 beginner tip
    if (mode === 'playing' && currentLevelIndex === 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(7, 24, 30, 0.72)';
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(WORLD_W * 0.5 - 270, SURFACE_Y + 14, 540, 28, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ccfbf1';
      ctx.font = '600 12px Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TIP: Collect 5 golden buoys, rotate prisms (R or Click), then enter the green Sluice Gate.', WORLD_W * 0.5, SURFACE_Y + 32);
      ctx.restore();
    }

    ctx.restore();
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Events
  window.addEventListener('resize', resize);

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
    if (e.code === 'Space') triggerSonarPing();
    if (e.code === 'KeyR') rotateNearestPrism();
    if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
  });

  canvas.addEventListener('mousemove', (e) => {
    const pt = screenToWorld(e.clientX, e.clientY);
    mouse.x = pt.x;
    mouse.y = pt.y;
    mouse.active = true;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const pt = screenToWorld(e.clientX, e.clientY);
    mouse.x = pt.x;
    mouse.y = pt.y;
    mouse.active = true;

    // Click directly on a prism stalk to rotate it 90 degrees
    for (const p of prisms) {
      if (Math.hypot(pt.x - p.x, pt.y - p.y) <= 28) {
        rotatePrism(p);
        return;
      }
    }

    triggerSonarPing();
  });

  const levelNames = [
    '1 · Calm Backwaters (Easy)',
    '2 · Squall Channel (Medium)',
    '3 · Cyclone Trench (Hard)'
  ];

  function syncLevelCards() {
    levelCards.forEach((card) => {
      const idx = Number(card.dataset.level);
      const isLocked = idx > unlockedLevel;
      card.classList.toggle('locked', isLocked);
      card.classList.toggle('selected', idx === selectedLevel);
      const lockBadge = card.querySelector('.lock-badge');
      const statusTag = card.querySelector('.status-tag');
      if (lockBadge) lockBadge.classList.toggle('hidden', !isLocked);
      if (statusTag) {
        statusTag.textContent = isLocked ? 'LOCKED' : idx < unlockedLevel ? 'CLEARED' : 'UNLOCKED';
      }
    });
  }

  levelCards.forEach((card) => {
    card.addEventListener('click', () => {
      const idx = Number(card.dataset.level);
      if (idx > unlockedLevel) return;
      selectedLevel = idx;
      syncLevelCards();
      menuSelectedLabel.textContent = levelNames[selectedLevel];
    });
  });
  syncLevelCards();

  btnPlay.addEventListener('click', () => startLevel(selectedLevel));
  btnStartSelected.addEventListener('click', () => startLevel(selectedLevel));
  btnLevelSelect.addEventListener('click', () => showMenuPanel(menuLevels));
  btnInstructions.addEventListener('click', () => showMenuPanel(menuInstructions));
  btnSettings.addEventListener('click', () => showMenuPanel(menuSettings));
  btnBackLevels.addEventListener('click', () => showMenuPanel(menuMain));
  btnBackInstructions.addEventListener('click', () => showMenuPanel(menuMain));
  btnBackSettings.addEventListener('click', () => {
    musicEnabled = setMusic.checked;
    muted = !setSfx.checked;
    shakeEnabled = setShake.checked;
    hintsEnabled = setHints.checked;
    btnMute.textContent = muted ? 'MUTE' : 'SFX';
    syncMusicVolume();
    showMenuPanel(menuMain);
  });
  btnPause.addEventListener('click', togglePause);
  btnResume.addEventListener('click', togglePause);
  btnRestartPause.addEventListener('click', () => startLevel(currentLevelIndex));
  btnMenuPause.addEventListener('click', showMenu);

  btnRetry.addEventListener('click', () => startLevel(currentLevelIndex));
  btnMenuResult.addEventListener('click', showMenu);
  btnNext.addEventListener('click', () => {
    const nextIdx = currentLevelIndex < 2 ? currentLevelIndex + 1 : 0;
    startLevel(nextIdx);
  });

  btnMute.addEventListener('click', () => {
    muted = !muted;
    setSfx.checked = !muted;
    btnMute.textContent = muted ? 'MUTE' : 'SFX';
    syncMusicVolume();
  });

  // Boot
  resize();
  loadLevel(0);
  requestAnimationFrame(loop);
})();
