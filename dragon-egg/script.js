/* ==========================================================================
   DRAGON EGG — Fantasy 2D Browser Game (Vanilla ES6 + HTML5 Canvas)
   Covers Phases 1–20: Audio, Visuals, Egg States, Controls, Physics, 5 Levels,
   Obstacles, HUD, Scoring, Timer, Hatching, Win/Lose, LocalStorage Saving.
   ========================================================================== */

(() => {
  'use strict';

  const LOGICAL_WIDTH = 960;
  const LOGICAL_HEIGHT = 540;
  const STORAGE_KEY = 'dragon_egg_progress_v1';

  /* ------------------------------------------------------------------------
     1. STORAGE MANAGER (PHASE 18)
     ------------------------------------------------------------------------ */
  const StorageManager = {
    defaultState() {
      return {
        unlockedLevel: 1,
        completedLevels: [],
        levelBestScores: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
        totalBestScore: 0,
        sound: { enabled: true, musicVol: 0.55, sfxVol: 0.8 }
      };
    },
    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return this.defaultState();
        const parsed = JSON.parse(raw);
        const def = this.defaultState();
        return {
          unlockedLevel: Math.max(1, Math.min(5, Number(parsed.unlockedLevel) || 1)),
          completedLevels: Array.isArray(parsed.completedLevels) ? parsed.completedLevels : [],
          levelBestScores: { ...def.levelBestScores, ...(parsed.levelBestScores || {}) },
          totalBestScore: Number(parsed.totalBestScore) || 0,
          sound: { ...def.sound, ...(parsed.sound || {}) }
        };
      } catch {
        return this.defaultState();
      }
    },
    save(state) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Ignore storage quota / privacy mode errors gracefully
      }
    }
  };

  /* ------------------------------------------------------------------------
     2. WEB AUDIO FANTASY SYNTHESIZER (PHASE 16)
     ------------------------------------------------------------------------ */
  class AudioEngine {
    constructor(soundSettings) {
      this.settings = { ...soundSettings };
      this.ctx = null;
      this.musicTimer = null;
      this.noteIndex = 0;
      this.isPlayingMusic = false;
      // Dorian / Fantasy harp progression (D minor / F / C / G)
      this.melody = [293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 329.63, 392.0, 493.88, 587.33, 493.88, 392.0];
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    applySettings(newSettings) {
      this.settings = { ...this.settings, ...newSettings };
      if (!this.settings.enabled || this.settings.musicVol <= 0.01) {
        this.stopMusic();
      } else if (!this.isPlayingMusic) {
        this.startMusic();
      }
    }

    startMusic() {
      if (!this.settings.enabled || this.settings.musicVol <= 0.01 || this.isPlayingMusic) return;
      this.ensureContext();
      if (!this.ctx) return;
      this.isPlayingMusic = true;
      this.musicTimer = setInterval(() => {
        if (!this.settings.enabled || this.settings.musicVol <= 0.01 || !this.ctx || this.ctx.state !== 'running') {
          return;
        }
        const freq = this.melody[this.noteIndex % this.melody.length];
        this.noteIndex++;
        this._playTone(freq, 0.55, 'triangle', 0.065 * this.settings.musicVol, 0.02, 0.45);
        if (this.noteIndex % 4 === 1) {
          this._playTone(freq * 0.5, 1.3, 'sine', 0.05 * this.settings.musicVol, 0.08, 1.1);
        }
      }, 460);
    }

    stopMusic() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
      this.isPlayingMusic = false;
    }

    _playTone(freq, duration, type = 'sine', gainVal = 0.15, attack = 0.01, release = 0.15, slideTo = null) {
      if (!this.settings.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(Math.max(0.0001, gainVal), now + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(attack + 0.02, release));
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.04);
    }

    playClick() {
      this.ensureContext();
      this._playTone(660, 0.09, 'sine', 0.14 * this.settings.sfxVol, 0.005, 0.08, 880);
    }

    playBlock() {
      this.ensureContext();
      const v = this.settings.sfxVol;
      this._playTone(587.33, 0.14, 'triangle', 0.18 * v, 0.005, 0.13, 880);
      setTimeout(() => this._playTone(1046.5, 0.12, 'sine', 0.11 * v, 0.005, 0.11), 35);
    }

    playCrack() {
      this.ensureContext();
      const v = this.settings.sfxVol;
      this._playTone(170, 0.22, 'sawtooth', 0.2 * v, 0.005, 0.2, 72);
      setTimeout(() => this._playTone(320, 0.1, 'square', 0.09 * v, 0.004, 0.09, 140), 25);
    }

    playWarning() {
      this.ensureContext();
      this._playTone(440, 0.11, 'sine', 0.11 * this.settings.sfxVol, 0.005, 0.1, 392);
    }

    playHatch() {
      this.ensureContext();
      const v = this.settings.sfxVol;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, idx) => {
        setTimeout(() => this._playTone(n, 0.3, 'triangle', 0.18 * v, 0.01, 0.28), idx * 90);
      });
    }

    playVictory() {
      this.ensureContext();
      const v = this.settings.sfxVol;
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((n, idx) => {
        setTimeout(() => this._playTone(n, 0.55, 'triangle', 0.16 * v, 0.02, 0.5), idx * 80);
      });
    }

    playDefeat() {
      this.ensureContext();
      const v = this.settings.sfxVol;
      [349.23, 311.13, 261.63, 220.0].forEach((n, idx) => {
        setTimeout(() => this._playTone(n, 0.4, 'sine', 0.15 * v, 0.02, 0.36), idx * 120);
      });
    }
  }

  /* ------------------------------------------------------------------------
     3. LEVEL CONFIGURATIONS (PHASES 7–11)
     ------------------------------------------------------------------------ */
  const LEVELS = [
    {
      id: 1,
      name: 'Beginner Protection',
      realm: 'Starlit Meadow',
      theme: 'meadow',
      duration: 25,
      reward: 300,
      difficultyLabel: 'Gentle',
      description: 'Learn the guardian arts. Use static boulders and your Arcane Shield to guard one Dragon Egg.',
      isTutorial: true,
      eggs: [
        { id: 'ember', name: 'Ember Dragon Egg', x: 480, y: 446, maxHp: 4, primaryColor: '#fbbf24', secondaryColor: '#7c3aed' }
      ],
      shields: [
        { id: 1, x: 480, y: 315, width: 136, height: 22, angle: 0 }
      ],
      staticRocks: [
        { x: 255, y: 365, r: 34 },
        { x: 705, y: 365, r: 34 }
      ],
      movingPlatforms: [],
      barriers: [],
      protectionZones: [],
      spawnConfig: {
        interval: 1.55,
        fallingWeight: 1.0,
        movingWeight: 0.0,
        speedScale: 0.85,
        surges: []
      }
    },
    {
      id: 2,
      name: 'Dual Protection',
      realm: 'Twin Peaks Highlands',
      theme: 'highlands',
      duration: 34,
      reward: 500,
      difficultyLabel: 'Moderate',
      description: 'Protect two Dragon Eggs at once from sweeping wisps and angled hailstones using two Arcane Shields.',
      isTutorial: false,
      eggs: [
        { id: 'solar', name: 'Solar Egg', x: 305, y: 448, maxHp: 4, primaryColor: '#f59e0b', secondaryColor: '#b91c1c' },
        { id: 'lunar', name: 'Lunar Egg', x: 655, y: 448, maxHp: 4, primaryColor: '#38bdf8', secondaryColor: '#6d28d9' }
      ],
      shields: [
        { id: 1, x: 305, y: 315, width: 122, height: 20, angle: 0 },
        { id: 2, x: 655, y: 315, width: 122, height: 20, angle: 0 }
      ],
      staticRocks: [
        { x: 480, y: 375, r: 38 }
      ],
      movingPlatforms: [],
      barriers: [
        { x: 140, y: 270, w: 72, h: 14, activeDuration: 4.5, cycleDuration: 6.5, label: 'Rune Ward' },
        { x: 820, y: 270, w: 72, h: 14, activeDuration: 4.5, cycleDuration: 6.5, label: 'Rune Ward' }
      ],
      protectionZones: [],
      spawnConfig: {
        interval: 1.25,
        fallingWeight: 0.65,
        movingWeight: 0.35,
        speedScale: 1.0,
        surges: []
      }
    },
    {
      id: 3,
      name: 'Forest Challenge',
      realm: 'Whispering Elderwood',
      theme: 'forest',
      duration: 42,
      reward: 750,
      difficultyLabel: 'Challenging',
      description: 'Defend the forest egg and timed Mana Zones amidst moving canopy platforms and thorny barriers.',
      isTutorial: false,
      eggs: [
        { id: 'sylvan', name: 'Sylvan Dragon Egg', x: 480, y: 446, maxHp: 4, primaryColor: '#34d399', secondaryColor: '#0f766e' }
      ],
      shields: [
        { id: 1, x: 385, y: 305, width: 124, height: 20, angle: -0.22 },
        { id: 2, x: 575, y: 305, width: 124, height: 20, angle: 0.22 }
      ],
      staticRocks: [
        { x: 195, y: 390, r: 32 },
        { x: 765, y: 390, r: 32 }
      ],
      movingPlatforms: [
        { x: 480, y: 210, w: 130, h: 18, minX: 250, maxX: 710, speed: 125, dir: 1 }
      ],
      barriers: [
        { x: 315, y: 280, w: 88, h: 14, activeDuration: 3.8, cycleDuration: 6.0, label: 'Thorn Veil' },
        { x: 645, y: 280, w: 88, h: 14, activeDuration: 3.8, cycleDuration: 6.0, label: 'Thorn Veil' }
      ],
      protectionZones: [
        { x: 255, y: 442, r: 52, startAt: 28, endAt: 18, name: 'West Elder Shrine' },
        { x: 705, y: 442, r: 52, startAt: 15, endAt: 5, name: 'East Elder Shrine' }
      ],
      spawnConfig: {
        interval: 1.05,
        fallingWeight: 0.58,
        movingWeight: 0.42,
        speedScale: 1.12,
        surges: [{ startAt: 25, endAt: 18, title: 'Canopy Meteor Surge!' }]
      }
    },
    {
      id: 4,
      name: 'Dragon Cave',
      realm: 'Crystal Obsidian Cavern',
      theme: 'cave',
      duration: 48,
      reward: 1000,
      difficultyLabel: 'Hard',
      description: 'Navigate crystal stalactites, dual moving stone platforms, and pulsing obsidian barriers in the deep cave.',
      isTutorial: false,
      eggs: [
        { id: 'amethyst', name: 'Amethyst Cave Egg', x: 480, y: 448, maxHp: 4, primaryColor: '#e879f9', secondaryColor: '#4c1d95' }
      ],
      shields: [
        { id: 1, x: 410, y: 320, width: 118, height: 20, angle: -0.25 },
        { id: 2, x: 550, y: 320, width: 118, height: 20, angle: 0.25 }
      ],
      staticRocks: [
        { x: 290, y: 382, r: 30 },
        { x: 670, y: 382, r: 30 },
        { x: 480, y: 155, r: 28 }
      ],
      movingPlatforms: [
        { x: 310, y: 225, w: 115, h: 18, minX: 165, maxX: 435, speed: 145, dir: 1 },
        { x: 650, y: 265, w: 115, h: 18, minX: 525, maxX: 795, speed: 155, dir: -1 }
      ],
      barriers: [
        { x: 480, y: 285, w: 96, h: 14, activeDuration: 3.2, cycleDuration: 5.5, label: 'Crystal Gate' }
      ],
      protectionZones: [],
      spawnConfig: {
        interval: 0.88,
        fallingWeight: 0.5,
        movingWeight: 0.5,
        speedScale: 1.24,
        surges: [{ startAt: 24, endAt: 14, title: 'Stalactite Tremor!' }]
      }
    },
    {
      id: 5,
      name: 'Final Dragon Challenge',
      realm: 'Celestial Dragon Citadel',
      theme: 'citadel',
      duration: 55,
      reward: 1500,
      difficultyLabel: 'Master',
      description: 'Guard three Royal Dragon Eggs simultaneously through meteor storms and shadow wisps to witness the Grand Hatching!',
      isTutorial: false,
      eggs: [
        { id: 'amber', name: 'Amber Egg', x: 235, y: 450, maxHp: 4, primaryColor: '#fbbf24', secondaryColor: '#b45309' },
        { id: 'royal', name: 'Royal Dragon Egg', x: 480, y: 434, maxHp: 5, primaryColor: '#fde047', secondaryColor: '#7c3aed' },
        { id: 'void', name: 'Astral Egg', x: 725, y: 450, maxHp: 4, primaryColor: '#c084fc', secondaryColor: '#1e1b4b' }
      ],
      shields: [
        { id: 1, x: 345, y: 312, width: 132, height: 20, angle: -0.1 },
        { id: 2, x: 615, y: 312, width: 132, height: 20, angle: 0.1 }
      ],
      staticRocks: [
        { x: 358, y: 405, r: 26 },
        { x: 602, y: 405, r: 26 }
      ],
      movingPlatforms: [
        { x: 480, y: 195, w: 134, h: 18, minX: 200, maxX: 760, speed: 175, dir: 1 }
      ],
      barriers: [
        { x: 235, y: 260, w: 86, h: 14, activeDuration: 3.0, cycleDuration: 5.5, label: 'Citadel Aegis' },
        { x: 725, y: 260, w: 86, h: 14, activeDuration: 3.0, cycleDuration: 5.5, label: 'Citadel Aegis' }
      ],
      protectionZones: [
        { x: 480, y: 345, r: 54, startAt: 36, endAt: 26, name: 'Royal Altar Surge' }
      ],
      spawnConfig: {
        interval: 0.76,
        fallingWeight: 0.52,
        movingWeight: 0.48,
        speedScale: 1.32,
        surges: [
          { startAt: 36, endAt: 26, title: 'Timed Objective: Defend Royal Altar!' },
          { startAt: 13, endAt: 0, title: 'FINAL ECLIPSE STORM! Hold Fast!' }
        ]
      }
    }
  ];

  /* ------------------------------------------------------------------------
     4. PARTICLE & FLOATING TEXT SYSTEM
     ------------------------------------------------------------------------ */
  class EffectsSystem {
    constructor() {
      this.particles = [];
      this.popups = [];
      this.ambientDust = [];
      for (let i = 0; i < 38; i++) {
        this.ambientDust.push({
          x: Math.random() * LOGICAL_WIDTH,
          y: Math.random() * LOGICAL_HEIGHT,
          r: 1 + Math.random() * 2.2,
          vy: -12 - Math.random() * 22,
          vx: (Math.random() - 0.5) * 14,
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    burst(x, y, color, count = 14, speed = 170) {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = speed * (0.4 + Math.random() * 0.75);
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          r: 2 + Math.random() * 3.5,
          life: 0.45 + Math.random() * 0.4,
          maxLife: 0.85,
          color
        });
      }
    }

    addPopup(x, y, text, color = '#fde047') {
      this.popups.push({ x, y, text, color, life: 0.95, maxLife: 0.95 });
    }

    update(dt) {
      for (const d of this.ambientDust) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.phase += dt * 2.2;
        if (d.y < -10) {
          d.y = LOGICAL_HEIGHT + 10;
          d.x = Math.random() * LOGICAL_WIDTH;
        }
        if (d.x < -10) d.x = LOGICAL_WIDTH + 10;
        if (d.x > LOGICAL_WIDTH + 10) d.x = -10;
      }

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 180 * dt;
        p.life -= dt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y -= 36 * dt;
        pop.life -= dt;
        if (pop.life <= 0) this.popups.splice(i, 1);
      }
    }

    drawAmbient(ctx, theme) {
      const dustColor = theme === 'forest' ? '110, 231, 183' : theme === 'cave' ? '232, 121, 249' : '253, 224, 71';
      for (const d of this.ambientDust) {
        const alpha = 0.25 + 0.35 * Math.sin(d.phase);
        ctx.fillStyle = `rgba(${dustColor}, ${Math.max(0.08, alpha)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawForeground(ctx) {
      for (const p of this.particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.font = 'bold 15px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      for (const pop of this.popups) {
        ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
        ctx.fillStyle = '#090418';
        ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------------
     5. MAIN GAME ENGINE
     ------------------------------------------------------------------------ */
  class DragonEggGame {
    constructor() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d');
      this.saveState = StorageManager.load();
      this.audio = new AudioEngine(this.saveState.sound);
      this.effects = new EffectsSystem();

      // Load background SVG images for crisp Canvas layer blending
      this.bgImages = {};
      const bgMap = {
        meadow: 'assets/backgrounds/bg-meadow.svg',
        highlands: 'assets/backgrounds/bg-highlands.svg',
        forest: 'assets/backgrounds/bg-forest.svg',
        cave: 'assets/backgrounds/bg-cave.svg',
        citadel: 'assets/backgrounds/bg-citadel.svg'
      };
      Object.entries(bgMap).forEach(([key, src]) => {
        const img = new Image();
        img.src = src;
        this.bgImages[key] = img;
      });

      this.currentLevelIndex = 0;
      this.mode = 'menu'; // 'menu' | 'playing' | 'paused' | 'hatching' | 'ended'
      this.eggs = [];
      this.shields = [];
      this.activeShieldIdx = 0;
      this.staticRocks = [];
      this.movingPlatforms = [];
      this.barriers = [];
      this.protectionZones = [];
      this.hazards = [];
      this.telegraphs = [];

      this.timeRemaining = 0;
      this.elapsedTime = 0;
      this.score = 0;
      this.blockedCount = 0;
      this.spawnTimer = 0;
      this.lastWarningSecond = -1;
      this.hatchTimer = 0;
      this.shakeTimer = 0;
      this.lastHitReason = '';
      this.tutStep1Done = false;
      this.tutStep2Done = false;
      this.zoneBonusAwarded = new Set();

      // Input tracking
      this.keys = new Set();
      this.draggingShieldIdx = -1;
      this.dragOffset = { x: 0, y: 0 };
      this.lastFrameTime = 0;

      this._cacheDOM();
      this._bindUI();
      this._bindControls();
      this._createMenuParticles();
      this._syncSoundUI();
      this.refreshMenuStats();
      this.renderLevelSelect();

      requestAnimationFrame((ts) => this.loop(ts));
    }

    _cacheDOM() {
      this.screens = {
        menu: document.getElementById('screen-menu'),
        levels: document.getElementById('screen-levels'),
        game: document.getElementById('screen-game')
      };
      this.modals = {
        pause: document.getElementById('modal-pause'),
        win: document.getElementById('modal-win'),
        lose: document.getElementById('modal-lose'),
        howto: document.getElementById('modal-howto'),
        sound: document.getElementById('modal-sound')
      };

      this.el = {
        menuBestScore: document.getElementById('menu-best-score'),
        menuProgress: document.getElementById('menu-progress'),
        btnPlayLabel: document.getElementById('btn-play-label'),
        levelsBestScore: document.getElementById('levels-best-score'),
        levelsGrid: document.getElementById('levels-grid'),
        hudLevel: document.getElementById('hud-level'),
        hudEggStatus: document.getElementById('hud-egg-status'),
        hudTimerBox: document.getElementById('hud-timer-box'),
        hudTimer: document.getElementById('hud-timer'),
        hudProgressPct: document.getElementById('hud-progress-pct'),
        hudProgressFill: document.getElementById('hud-progress-fill'),
        hudScore: document.getElementById('hud-score'),
        btnHudMute: document.getElementById('btn-hud-mute'),
        stageBanner: document.getElementById('stage-banner'),
        tutBox: document.getElementById('tutorial-steps'),
        tutStep1: document.getElementById('tut-step-1'),
        tutStep2: document.getElementById('tut-step-2'),
        btnSwitchShield: document.getElementById('btn-switch-shield'),
        transition: document.getElementById('transition-overlay'),
        transitionTitle: document.getElementById('transition-title'),
        transitionSub: document.getElementById('transition-subtitle'),
        btnSoundToggle: document.getElementById('btn-sound-toggle'),
        sliderMusic: document.getElementById('slider-music'),
        sliderSfx: document.getElementById('slider-sfx')
      };
    }

    _createMenuParticles() {
      const container = document.getElementById('menu-particles');
      if (!container) return;
      for (let i = 0; i < 22; i++) {
        const mote = document.createElement('span');
        mote.className = 'magic-mote';
        const size = 3 + Math.random() * 6;
        mote.style.width = `${size}px`;
        mote.style.height = `${size}px`;
        mote.style.left = `${Math.random() * 100}%`;
        mote.style.bottom = `${-10 - Math.random() * 30}%`;
        mote.style.animationDuration = `${7 + Math.random() * 10}s`;
        mote.style.animationDelay = `${Math.random() * 7}s`;
        container.appendChild(mote);
      }
    }

    _bindUI() {
      const click = (fn) => () => {
        this.audio.playClick();
        this.audio.startMusic();
        fn();
      };

      document.getElementById('btn-play').addEventListener('click', click(() => {
        const targetIdx = Math.min(LEVELS.length - 1, Math.max(0, this.saveState.unlockedLevel - 1));
        this.startLevelWithTransition(targetIdx);
      }));

      document.getElementById('btn-levels').addEventListener('click', click(() => {
        this.renderLevelSelect();
        this.showScreen('levels');
      }));

      document.getElementById('btn-levels-back').addEventListener('click', click(() => this.showScreen('menu')));

      document.getElementById('btn-how-to-play').addEventListener('click', click(() => this.openModal('howto')));
      document.getElementById('btn-howto-close').addEventListener('click', click(() => this.closeModal('howto')));

      document.getElementById('btn-sound-settings').addEventListener('click', click(() => this.openModal('sound')));
      document.getElementById('btn-sound-close').addEventListener('click', click(() => this.closeModal('sound')));

      // HUD Controls
      document.getElementById('btn-pause').addEventListener('click', click(() => this.togglePause()));
      this.el.btnHudMute.addEventListener('click', () => {
        this.audio.ensureContext();
        this.toggleMute();
      });

      // Pause Modal
      document.getElementById('btn-resume').addEventListener('click', click(() => this.resumeGame()));
      document.getElementById('btn-pause-restart').addEventListener('click', click(() => {
        this.closeAllModals();
        this.loadLevel(this.currentLevelIndex);
      }));
      document.getElementById('btn-pause-sound').addEventListener('click', click(() => this.openModal('sound')));
      document.getElementById('btn-pause-menu').addEventListener('click', click(() => this.returnToMenu()));

      // Win Modal
      document.getElementById('btn-next-level').addEventListener('click', click(() => {
        this.closeAllModals();
        if (this.currentLevelIndex < LEVELS.length - 1) {
          this.startLevelWithTransition(this.currentLevelIndex + 1);
        } else {
          this.renderLevelSelect();
          this.showScreen('levels');
        }
      }));
      document.getElementById('btn-win-replay').addEventListener('click', click(() => {
        this.closeAllModals();
        this.loadLevel(this.currentLevelIndex);
      }));
      document.getElementById('btn-win-menu').addEventListener('click', click(() => this.returnToMenu()));

      // Lose Modal
      document.getElementById('btn-restart-level').addEventListener('click', click(() => {
        this.closeAllModals();
        this.loadLevel(this.currentLevelIndex);
      }));
      document.getElementById('btn-lose-levels').addEventListener('click', click(() => {
        this.closeAllModals();
        this.mode = 'menu';
        this.renderLevelSelect();
        this.showScreen('levels');
      }));
      document.getElementById('btn-lose-menu').addEventListener('click', click(() => this.returnToMenu()));

      // Sound Modal Settings
      this.el.btnSoundToggle.addEventListener('click', () => {
        this.audio.ensureContext();
        this.toggleMute();
        this.audio.playClick();
      });
      this.el.sliderMusic.addEventListener('input', (e) => {
        this.saveState.sound.musicVol = Number(e.target.value) / 100;
        this.audio.applySettings(this.saveState.sound);
        StorageManager.save(this.saveState);
      });
      this.el.sliderSfx.addEventListener('input', (e) => {
        this.saveState.sound.sfxVol = Number(e.target.value) / 100;
        this.audio.applySettings(this.saveState.sound);
        StorageManager.save(this.saveState);
      });

      // Quick shield mini buttons
      this.el.btnSwitchShield.addEventListener('click', () => {
        if (this.shields.length > 1) {
          this.activeShieldIdx = (this.activeShieldIdx + 1) % this.shields.length;
          this.audio.playClick();
        }
      });
      document.getElementById('btn-tilt-left').addEventListener('click', () => this.tiltActiveShield(-0.18));
      document.getElementById('btn-tilt-right').addEventListener('click', () => this.tiltActiveShield(0.18));
    }

    _bindControls() {
      window.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();
        if (this.mode === 'playing') {
          if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
            e.preventDefault();
          }
          if (key === 'escape' || key === 'p') {
            this.togglePause();
            return;
          }
          if (key === 'tab' || key === ' ') {
            e.preventDefault();
            if (this.shields.length > 1) {
              this.activeShieldIdx = (this.activeShieldIdx + 1) % this.shields.length;
              this.audio.playClick();
            }
            return;
          }
          if (key === '1' && this.shields[0]) {
            this.activeShieldIdx = 0;
          }
          if (key === '2' && this.shields[1]) {
            this.activeShieldIdx = 1;
          }
        } else if (this.mode === 'paused' && (key === 'escape' || key === 'p')) {
          this.resumeGame();
          return;
        }
        this.keys.add(key);
      });

      window.addEventListener('keyup', (e) => {
        this.keys.delete(e.key.toLowerCase());
      });
      window.addEventListener('blur', () => {
        this.keys.clear();
      });

      const toCanvasPos = (clientX, clientY) => {
        const rect = this.canvas.getBoundingClientRect();
        return {
          x: ((clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
          y: ((clientY - rect.top) / rect.height) * LOGICAL_HEIGHT
        };
      };

      const startDrag = (clientX, clientY) => {
        if (this.mode !== 'playing') return;
        this.audio.ensureContext();
        this.audio.startMusic();
        const pos = toCanvasPos(clientX, clientY);
        // Find closest shield within generous grab radius
        let bestIdx = -1;
        let bestDist = 115;
        this.shields.forEach((s, idx) => {
          const dist = Math.hypot(pos.x - s.x, pos.y - s.y);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        });
        if (bestIdx !== -1) {
          this.activeShieldIdx = bestIdx;
          this.draggingShieldIdx = bestIdx;
          this.dragOffset.x = this.shields[bestIdx].x - pos.x;
          this.dragOffset.y = this.shields[bestIdx].y - pos.y;
        } else if (this.shields[this.activeShieldIdx]) {
          // Clicking in arena smoothly moves active shield toward clicked spot
          this.draggingShieldIdx = this.activeShieldIdx;
          this.dragOffset.x = 0;
          this.dragOffset.y = 0;
          this.moveShieldTo(this.activeShieldIdx, pos.x, pos.y);
        }
      };

      const moveDrag = (clientX, clientY) => {
        if (this.mode !== 'playing' || this.draggingShieldIdx === -1) return;
        const pos = toCanvasPos(clientX, clientY);
        this.moveShieldTo(this.draggingShieldIdx, pos.x + this.dragOffset.x, pos.y + this.dragOffset.y);
      };

      const endDrag = () => {
        this.draggingShieldIdx = -1;
      };

      this.canvas.addEventListener('pointerdown', (e) => {
        this.canvas.setPointerCapture(e.pointerId);
        startDrag(e.clientX, e.clientY);
      });
      this.canvas.addEventListener('pointermove', (e) => moveDrag(e.clientX, e.clientY));
      this.canvas.addEventListener('pointerup', endDrag);
      this.canvas.addEventListener('pointercancel', endDrag);
    }

    tiltActiveShield(deltaAngle) {
      if (this.mode !== 'playing') return;
      const s = this.shields[this.activeShieldIdx];
      if (!s) return;
      s.angle = Math.max(-0.75, Math.min(0.75, s.angle + deltaAngle));
    }

    moveShieldTo(idx, nx, ny) {
      const s = this.shields[idx];
      if (!s) return;
      const halfW = s.width * 0.5;
      const clampedX = Math.max(halfW + 14, Math.min(LOGICAL_WIDTH - halfW - 14, nx));
      const clampedY = Math.max(70, Math.min(LOGICAL_HEIGHT - 85, ny));
      s.x = clampedX;
      s.y = clampedY;
      this._resolveShieldOverlaps(s);
      if (this.currentLevelIndex === 0 && !this.tutStep1Done) {
        this._checkTutorialStep1();
      }
    }

    _resolveShieldOverlaps(s) {
      // Keep shield from overlapping eggs or static rocks
      for (const egg of this.eggs) {
        const dx = s.x - egg.x;
        const dy = s.y - egg.y;
        const dist = Math.hypot(dx, dy);
        const minDist = egg.r + 30;
        if (dist < minDist && dist > 0.001) {
          s.x = egg.x + (dx / dist) * minDist;
          s.y = egg.y + (dy / dist) * minDist;
        }
      }
      for (const rock of this.staticRocks) {
        const dx = s.x - rock.x;
        const dy = s.y - rock.y;
        const dist = Math.hypot(dx, dy);
        const minDist = rock.r + 22;
        if (dist < minDist && dist > 0.001) {
          s.x = rock.x + (dx / dist) * minDist;
          s.y = rock.y + (dy / dist) * minDist;
        }
      }
    }

    _checkTutorialStep1() {
      const s = this.shields[0];
      const egg = this.eggs[0];
      if (!s || !egg) return;
      if (Math.abs(s.x - egg.x) < 130 && s.y < egg.y - 45 && s.y > 160) {
        this.tutStep1Done = true;
        this.el.tutStep1.classList.remove('active');
        this.el.tutStep1.classList.add('done');
        this.el.tutStep1.querySelector('.tut-check').innerHTML = '&#10003;';
        this.el.tutStep2.classList.add('active');
      }
    }

    toggleMute() {
      this.saveState.sound.enabled = !this.saveState.sound.enabled;
      this.audio.applySettings(this.saveState.sound);
      StorageManager.save(this.saveState);
      this._syncSoundUI();
    }

    _syncSoundUI() {
      const on = this.saveState.sound.enabled;
      this.el.btnSoundToggle.textContent = on ? 'Enabled' : 'Muted';
      this.el.btnSoundToggle.classList.toggle('on', on);
      this.el.btnSoundToggle.classList.toggle('off', !on);
      this.el.btnHudMute.textContent = on ? '\uD83D\uDD0A' : '\uD83D\uDD07';
      this.el.sliderMusic.value = Math.round(this.saveState.sound.musicVol * 100);
      this.el.sliderSfx.value = Math.round(this.saveState.sound.sfxVol * 100);
    }

    showScreen(name) {
      Object.entries(this.screens).forEach(([k, el]) => {
        el.classList.toggle('screen-active', k === name);
      });
    }

    openModal(name) {
      if (this.modals[name]) this.modals[name].classList.remove('hidden');
    }

    closeModal(name) {
      if (this.modals[name]) this.modals[name].classList.add('hidden');
    }

    closeAllModals() {
      Object.values(this.modals).forEach((m) => m.classList.add('hidden'));
    }

    refreshMenuStats() {
      this.el.menuBestScore.textContent = this.saveState.totalBestScore.toLocaleString();
      this.el.levelsBestScore.textContent = this.saveState.totalBestScore.toLocaleString();
      const done = this.saveState.completedLevels.length;
      this.el.menuProgress.textContent = `${done} / ${LEVELS.length} Hatched`;
      this.el.btnPlayLabel.textContent =
        this.saveState.unlockedLevel > 1 ? `Continue (Level ${this.saveState.unlockedLevel})` : 'Play Quest';
    }

    renderLevelSelect() {
      this.el.levelsGrid.innerHTML = '';
      LEVELS.forEach((lvl, idx) => {
        const unlocked = lvl.id <= this.saveState.unlockedLevel;
        const completed = this.saveState.completedLevels.includes(lvl.id);
        const best = this.saveState.levelBestScores[lvl.id] || 0;

        const card = document.createElement('article');
        card.className = `level-card ${unlocked ? 'unlocked' : 'locked'}`;

        const tagClass = completed ? 'tag-completed' : unlocked ? 'tag-open' : 'tag-locked';
        const tagText = completed ? 'Hatched \u2713' : unlocked ? 'Unlocked' : 'Locked';

        card.innerHTML = `
          <div>
            <div class="level-card-top">
              <span class="level-num-badge">Level ${lvl.id} &bull; ${lvl.difficultyLabel}</span>
              <span class="level-status-tag ${tagClass}">${tagText}</span>
            </div>
            <h3 style="margin-top:10px">${lvl.name}</h3>
            <p style="margin-top:4px;color:#fde68a;font-size:0.78rem;font-weight:600">${lvl.realm}</p>
            <p style="margin-top:6px">${lvl.description}</p>
          </div>
          <div>
            <div class="level-meta">
              <span>Duration: ${lvl.duration}s</span>
              <span>Best: ${best}</span>
            </div>
            <button class="btn ${unlocked ? 'btn-primary' : 'btn-ghost'}" style="width:100%;margin-top:10px;padding:10px 16px" ${unlocked ? '' : 'disabled'}>
              ${unlocked ? (completed ? 'Replay Realm' : 'Enter Realm') : 'Complete Previous Level'}
            </button>
          </div>
        `;

        if (unlocked) {
          card.querySelector('button').addEventListener('click', () => {
            this.audio.playClick();
            this.audio.startMusic();
            this.startLevelWithTransition(idx);
          });
        }
        this.el.levelsGrid.appendChild(card);
      });
    }

    startLevelWithTransition(levelIdx) {
      const lvl = LEVELS[levelIdx];
      this.el.transitionTitle.textContent = `Level ${lvl.id}: ${lvl.name}`;
      this.el.transitionSub.textContent = `${lvl.realm} — Guard for ${lvl.duration} seconds`;
      this.el.transition.classList.remove('hidden');
      this.showScreen('game');
      setTimeout(() => {
        this.loadLevel(levelIdx);
        this.el.transition.classList.add('hidden');
      }, 650);
    }

    loadLevel(levelIdx) {
      this.closeAllModals();
      this.currentLevelIndex = levelIdx;
      const lvl = LEVELS[levelIdx];

      this.mode = 'playing';
      this.timeRemaining = lvl.duration;
      this.elapsedTime = 0;
      this.score = 0;
      this.blockedCount = 0;
      this.spawnTimer = 0.7;
      this.lastWarningSecond = -1;
      this.hatchTimer = 0;
      this.shakeTimer = 0;
      this.lastHitReason = '';
      this.hazards = [];
      this.telegraphs = [];
      this.effects.particles = [];
      this.effects.popups = [];
      this.zoneBonusAwarded.clear();

      this.eggs = lvl.eggs.map((e) => ({
        ...e,
        r: 34,
        hp: e.maxHp,
        hitFlash: 0,
        bobPhase: Math.random() * Math.PI * 2,
        hatchOpen: 0
      }));

      this.shields = lvl.shields.map((s) => ({ ...s, pulse: 0 }));
      this.activeShieldIdx = 0;
      this.staticRocks = lvl.staticRocks.map((r) => ({ ...r }));
      this.movingPlatforms = lvl.movingPlatforms.map((p) => ({ ...p }));
      this.barriers = lvl.barriers.map((b, i) => ({ ...b, phase: i * 1.4, active: true }));
      this.protectionZones = lvl.protectionZones.map((z) => ({ ...z }));

      // Tutorial UI for Level 1
      this.tutStep1Done = false;
      this.tutStep2Done = false;
      if (lvl.isTutorial) {
        this.el.tutBox.classList.remove('hidden');
        this.el.tutStep1.className = 'tut-step active';
        this.el.tutStep1.querySelector('.tut-check').textContent = '1';
        this.el.tutStep2.className = 'tut-step';
        this.el.tutStep2.querySelector('.tut-check').textContent = '2';
      } else {
        this.el.tutBox.classList.add('hidden');
      }

      this.el.btnSwitchShield.classList.toggle('hidden', this.shields.length < 2);
      this.el.hudLevel.textContent = `Lv ${lvl.id}: ${lvl.realm}`;
      if (!lvl.isTutorial) {
        this.el.stageBanner.textContent = `Level ${lvl.id} — ${lvl.name}`;
        this.el.stageBanner.classList.remove('hidden');
        setTimeout(() => {
          if (this.mode === 'playing' && this.elapsedTime < 3.5) {
            this.el.stageBanner.classList.add('hidden');
          }
        }, 2600);
      } else {
        this.el.stageBanner.classList.add('hidden');
      }

      this.updateHUD();
    }

    togglePause() {
      if (this.mode === 'playing') {
        this.mode = 'paused';
        this.openModal('pause');
      } else if (this.mode === 'paused') {
        this.resumeGame();
      }
    }

    resumeGame() {
      if (this.mode === 'paused') {
        this.closeAllModals();
        this.mode = 'playing';
      }
    }

    returnToMenu() {
      this.closeAllModals();
      this.mode = 'menu';
      this.refreshMenuStats();
      this.showScreen('menu');
    }

    /* ----------------------------------------------------------------------
       GAME LOOP & UPDATE (PHASES 6, 12, 14, 15)
       ---------------------------------------------------------------------- */
    loop(ts) {
      if (!this.lastFrameTime) this.lastFrameTime = ts;
      const dt = Math.min(0.05, (ts - this.lastFrameTime) / 1000);
      this.lastFrameTime = ts;

      if (this.mode === 'playing') {
        this.updatePlaying(dt);
      } else if (this.mode === 'hatching') {
        this.updateHatching(dt);
      }

      if (this.mode !== 'menu') {
        this.renderScene();
      }

      requestAnimationFrame((t) => this.loop(t));
    }

    updatePlaying(dt) {
      const lvl = LEVELS[this.currentLevelIndex];
      this.elapsedTime += dt;
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.shakeTimer > 0) this.shakeTimer -= dt;

      // Keyboard movement for active shield (Phase 5)
      const active = this.shields[this.activeShieldIdx];
      if (active) {
        const moveSpeed = 380;
        let vx = 0;
        let vy = 0;
        if (this.keys.has('arrowleft') || this.keys.has('a')) vx -= 1;
        if (this.keys.has('arrowright') || this.keys.has('d')) vx += 1;
        if (this.keys.has('arrowup') || this.keys.has('w')) vy -= 1;
        if (this.keys.has('arrowdown') || this.keys.has('s')) vy += 1;
        if (vx !== 0 || vy !== 0) {
          const norm = Math.hypot(vx, vy);
          this.moveShieldTo(
            this.activeShieldIdx,
            active.x + (vx / norm) * moveSpeed * dt,
            active.y + (vy / norm) * moveSpeed * dt
          );
        }
        if (this.keys.has('q')) this.tiltActiveShield(-1.9 * dt);
        if (this.keys.has('e')) this.tiltActiveShield(1.9 * dt);
      }

      // Shield pulse decay
      for (const s of this.shields) {
        if (s.pulse > 0) s.pulse = Math.max(0, s.pulse - dt * 3.5);
      }

      // Egg bobbing & hit flash decay
      for (const egg of this.eggs) {
        egg.bobPhase += dt * 2.4;
        if (egg.hitFlash > 0) egg.hitFlash = Math.max(0, egg.hitFlash - dt * 2.5);
      }

      // Moving platforms
      for (const p of this.movingPlatforms) {
        p.x += p.speed * p.dir * dt;
        if (p.x >= p.maxX) {
          p.x = p.maxX;
          p.dir = -1;
        } else if (p.x <= p.minX) {
          p.x = p.minX;
          p.dir = 1;
        }
      }

      // Environmental Barriers (cycle active/recharging)
      for (const b of this.barriers) {
        b.phase = (b.phase + dt) % b.cycleDuration;
        b.active = b.phase <= b.activeDuration;
      }

      // Timed Protection Zone Bonus check (Levels 3 & 5)
      for (const z of this.protectionZones) {
        if (this.timeRemaining <= z.startAt && this.timeRemaining >= z.endAt) {
          this.el.stageBanner.textContent = `Timed Zone Active: Guard ${z.name}!`;
          this.el.stageBanner.classList.remove('hidden');
          const shieldedInZone = this.shields.some((s) => Math.hypot(s.x - z.x, s.y - z.y) < z.r + 36);
          if (shieldedInZone) {
            this.score += 18 * dt;
            if (!this.zoneBonusAwarded.has(z.name)) {
              this.zoneBonusAwarded.add(z.name);
              this.score += 120;
              this.effects.addPopup(z.x, z.y - 45, '+120 ZONE GUARDED!', '#34d399');
              this.effects.burst(z.x, z.y, '#34d399', 16, 150);
            }
          }
        }
      }

      // Surge banners
      let inSurge = false;
      for (const surge of lvl.spawnConfig.surges) {
        if (this.timeRemaining <= surge.startAt && this.timeRemaining >= surge.endAt) {
          inSurge = true;
          this.el.stageBanner.textContent = surge.title;
          this.el.stageBanner.classList.remove('hidden');
        }
      }
      if (!inSurge && this.elapsedTime > 3.5 && this.protectionZones.every((z) => this.timeRemaining > z.startAt || this.timeRemaining < z.endAt)) {
        this.el.stageBanner.classList.add('hidden');
      }

      // Spawn hazards via telegraphs
      const surgeMult = inSurge ? 0.68 : 1.0;
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.timeRemaining > 1.0) {
        this._spawnTelegraph(lvl.spawnConfig, inSurge);
        this.spawnTimer = lvl.spawnConfig.interval * surgeMult * (0.82 + Math.random() * 0.35);
      }

      // Update telegraphs -> launch hazards
      for (let i = this.telegraphs.length - 1; i >= 0; i--) {
        const t = this.telegraphs[i];
        t.delay -= dt;
        if (t.delay <= 0) {
          this.hazards.push(t.hazard);
          this.telegraphs.splice(i, 1);
        }
      }

      // Update hazards & resolve collisions (Phase 12)
      this._updateHazards(dt);
      this.effects.update(dt);

      // Low time warning sound (Phase 15)
      const secCeil = Math.ceil(this.timeRemaining);
      if (secCeil <= 10 && secCeil > 0 && secCeil !== this.lastWarningSecond) {
        this.lastWarningSecond = secCeil;
        this.audio.playWarning();
      }

      this.updateHUD();

      // Check Victory (Timer reached 0)
      if (this.timeRemaining <= 0) {
        this._beginHatchingSequence();
      }
    }

    _spawnTelegraph(cfg, inSurge) {
      const isMoving = Math.random() > cfg.fallingWeight;
      const targetEgg = this.eggs[Math.floor(Math.random() * this.eggs.length)];
      const speedScale = cfg.speedScale * (inSurge ? 1.15 : 1.0);

      if (!isMoving) {
        // Falling object (Embers / Icicles / Meteors)
        const spawnX = Math.max(50, Math.min(LOGICAL_WIDTH - 50, targetEgg.x + (Math.random() - 0.5) * 320));
        const spawnY = 24;
        const aimDx = targetEgg.x - spawnX + (Math.random() - 0.5) * 55;
        const aimDy = targetEgg.y - spawnY;
        const len = Math.hypot(aimDx, aimDy);
        const speed = (185 + Math.random() * 75) * speedScale;
        this.telegraphs.push({
          x: spawnX,
          y: spawnY,
          delay: 0.6,
          color: '#fb923c',
          hazard: {
            kind: 'falling',
            label: inSurge ? 'Meteor Shard' : 'Sky Ember',
            x: spawnX,
            y: spawnY,
            vx: (aimDx / len) * speed,
            vy: (aimDy / len) * speed,
            r: 13 + Math.random() * 4,
            bounces: 0,
            rot: 0,
            color: '#fb923c',
            glow: '#fde047'
          }
        });
      } else {
        // Moving horizontal/curved hazard (Shadow Wisp / Cave Bolt)
        const fromLeft = Math.random() < 0.5;
        const spawnX = fromLeft ? 22 : LOGICAL_WIDTH - 22;
        const spawnY = 140 + Math.random() * 210;
        const aimDx = targetEgg.x - spawnX;
        const aimDy = targetEgg.y - spawnY;
        const len = Math.hypot(aimDx, aimDy);
        const speed = (200 + Math.random() * 70) * speedScale;
        this.telegraphs.push({
          x: spawnX,
          y: spawnY,
          delay: 0.65,
          color: '#e879f9',
          hazard: {
            kind: 'wisp',
            label: 'Shadow Wisp',
            x: spawnX,
            y: spawnY,
            vx: (aimDx / len) * speed,
            vy: (aimDy / len) * speed,
            r: 14,
            bounces: 0,
            rot: 0,
            wavePhase: Math.random() * Math.PI * 2,
            color: '#c084fc',
            glow: '#f0abfc'
          }
        });
      }
    }

    _updateHazards(dt) {
      for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        h.rot += dt * 4;
        if (h.kind === 'wisp') {
          h.wavePhase += dt * 5;
          h.vy += Math.sin(h.wavePhase) * 75 * dt;
        } else {
          h.vy += 45 * dt;
        }

        h.x += h.vx * dt;
        h.y += h.vy * dt;

        // Off-screen removal
        if (h.x < -50 || h.x > LOGICAL_WIDTH + 50 || h.y > LOGICAL_HEIGHT + 50 || h.y < -60) {
          this.hazards.splice(i, 1);
          continue;
        }

        // 1. Check Player Protective Shields (OBB vs Circle)
        let shattered = false;
        for (const s of this.shields) {
          if (this._circleHitsOrientedBox(h.x, h.y, h.r, s.x, s.y, s.width, s.height, s.angle)) {
            s.pulse = 1;
            this.blockedCount++;
            this.score += h.kind === 'wisp' ? 35 : 25;
            this.audio.playBlock();
            this.effects.burst(h.x, h.y, '#fde047', 14, 190);
            this.effects.addPopup(h.x, h.y - 12, h.kind === 'wisp' ? '+35 DEFLECT!' : '+25 BLOCKED!', '#fde047');
            if (this.currentLevelIndex === 0 && !this.tutStep1Done) {
              this._checkTutorialStep1();
            }
            this.hazards.splice(i, 1);
            shattered = true;
            break;
          }
        }
        if (shattered) continue;

        // 2. Check Static Rocks (deflect & bounce)
        for (const rock of this.staticRocks) {
          const dx = h.x - rock.x;
          const dy = h.y - rock.y;
          const dist = Math.hypot(dx, dy);
          if (dist < rock.r + h.r && dist > 0.001) {
            const nx = dx / dist;
            const ny = dy / dist;
            const dot = h.vx * nx + h.vy * ny;
            if (dot < 0) {
              h.vx -= 2 * dot * nx;
              h.vy -= 2 * dot * ny;
              h.x = rock.x + nx * (rock.r + h.r + 2);
              h.y = rock.y + ny * (rock.r + h.r + 2);
              h.bounces++;
              this.effects.burst(h.x, h.y, '#94a3b8', 6, 95);
            }
          }
        }

        // 3. Check Moving Platforms (AABB bounce)
        for (const p of this.movingPlatforms) {
          if (this._circleHitsOrientedBox(h.x, h.y, h.r, p.x, p.y, p.w, p.h, 0)) {
            if (h.y <= p.y) {
              h.vy = -Math.abs(h.vy) * 0.92;
              h.y = p.y - p.h * 0.5 - h.r - 2;
            } else {
              h.vy = Math.abs(h.vy) * 0.92;
              h.y = p.y + p.h * 0.5 + h.r + 2;
            }
            h.bounces++;
            this.effects.burst(h.x, h.y, '#2dd4bf', 7, 110);
          }
        }

        // 4. Check Active Environmental Barriers
        for (const b of this.barriers) {
          if (b.active && this._circleHitsOrientedBox(h.x, h.y, h.r, b.x, b.y, b.w, b.h, 0)) {
            if (h.y <= b.y) {
              h.vy = -Math.abs(h.vy) * 0.95;
              h.y = b.y - b.h * 0.5 - h.r - 2;
            } else {
              h.vy = Math.abs(h.vy) * 0.95;
              h.y = b.y + b.h * 0.5 + h.r + 2;
            }
            h.vx += (Math.random() - 0.5) * 60;
            h.bounces++;
            this.effects.burst(h.x, h.y, '#a855f7', 8, 120);
          }
        }

        if (h.bounces >= 3) {
          this.effects.burst(h.x, h.y, '#cbd5e1', 8, 90);
          this.hazards.splice(i, 1);
          continue;
        }

        // 5. Check Dragon Eggs (Damage!)
        for (const egg of this.eggs) {
          const dist = Math.hypot(h.x - egg.x, h.y - egg.y);
          if (dist < egg.r + h.r - 3) {
            egg.hp = Math.max(0, egg.hp - 1);
            egg.hitFlash = 1;
            this.shakeTimer = 0.25;
            this.audio.playCrack();
            this.effects.burst(egg.x, egg.y - 10, '#fb7185', 18, 210);
            this.effects.addPopup(egg.x, egg.y - 44, 'CRACK! -1 Integrity', '#fb7185');
            this.lastHitReason = `A ${h.label} struck the ${egg.name} before the timer finished!`;
            this.hazards.splice(i, 1);

            if (egg.hp <= 0) {
              this._triggerDefeat(this.lastHitReason);
              return;
            }
            break;
          }
        }
      }
    }

    _circleHitsOrientedBox(cx, cy, cr, bx, by, bw, bh, angle) {
      const dx = cx - bx;
      const dy = cy - by;
      const cos = Math.cos(-angle);
      const sin = Math.sin(-angle);
      const localX = dx * cos - dy * sin;
      const localY = dx * sin + dy * cos;
      const halfW = bw * 0.5;
      const halfH = bh * 0.5;
      const closestX = Math.max(-halfW, Math.min(halfW, localX));
      const closestY = Math.max(-halfH, Math.min(halfH, localY));
      const distX = localX - closestX;
      const distY = localY - closestY;
      return distX * distX + distY * distY <= cr * cr;
    }

    _beginHatchingSequence() {
      this.mode = 'hatching';
      this.hatchTimer = 0;
      this.hazards = [];
      this.telegraphs = [];
      this.updateHUD();
      if (this.currentLevelIndex === 0) {
        this.tutStep2Done = true;
        this.el.tutStep2.classList.remove('active');
        this.el.tutStep2.classList.add('done');
        this.el.tutStep2.querySelector('.tut-check').innerHTML = '&#10003;';
      }
      this.audio.playHatch();
      this.el.stageBanner.textContent = 'Protection Complete! The Dragon Egg is Hatching!';
      this.el.stageBanner.classList.remove('hidden');
      for (const egg of this.eggs) {
        this.effects.burst(egg.x, egg.y, '#fde047', 26, 230);
      }
    }

    updateHatching(dt) {
      this.hatchTimer += dt;
      this.effects.update(dt);
      for (const egg of this.eggs) {
        egg.hatchOpen = Math.min(1, this.hatchTimer / 1.4);
      }
      if (Math.random() < 0.35) {
        const egg = this.eggs[Math.floor(Math.random() * this.eggs.length)];
        this.effects.burst(egg.x, egg.y - 18, '#fef08a', 4, 140);
      }
      if (this.hatchTimer >= 2.15) {
        this._triggerVictory();
      }
    }

    _triggerVictory() {
      this.mode = 'ended';
      this.audio.playVictory();
      const lvl = LEVELS[this.currentLevelIndex];

      // Calculate final score breakdown (Phase 14)
      const totalHp = this.eggs.reduce((acc, e) => acc + e.hp, 0);
      const totalMaxHp = this.eggs.reduce((acc, e) => acc + e.maxHp, 0);
      const integrityRatio = totalMaxHp > 0 ? totalHp / totalMaxHp : 1;
      const baseScore = Math.round(this.score);
      const integrityBonus = Math.round(integrityRatio * 350);
      const levelReward = lvl.reward;
      const finalLevelScore = baseScore + integrityBonus + levelReward;

      // Save progress to LocalStorage (Phase 18)
      if (!this.saveState.completedLevels.includes(lvl.id)) {
        this.saveState.completedLevels.push(lvl.id);
      }
      if (lvl.id >= this.saveState.unlockedLevel && lvl.id < LEVELS.length) {
        this.saveState.unlockedLevel = lvl.id + 1;
      }
      if (finalLevelScore > (this.saveState.levelBestScores[lvl.id] || 0)) {
        this.saveState.levelBestScores[lvl.id] = finalLevelScore;
      }
      this.saveState.totalBestScore = Object.values(this.saveState.levelBestScores).reduce((a, b) => a + b, 0);
      StorageManager.save(this.saveState);
      this.refreshMenuStats();

      // Populate Win Modal (Phase 17)
      document.getElementById('win-level-name').textContent = `Level ${lvl.id}: ${lvl.name} (${lvl.realm}) Completed!`;
      document.getElementById('win-base-score').textContent = baseScore;
      document.getElementById('win-bonus-score').textContent = `+${integrityBonus}`;
      document.getElementById('win-reward-score').textContent = `+${levelReward}`;
      document.getElementById('win-total-score').textContent = finalLevelScore;
      document.getElementById('win-best-score').textContent = this.saveState.levelBestScores[lvl.id];

      const nextBtn = document.getElementById('btn-next-level');
      if (this.currentLevelIndex < LEVELS.length - 1) {
        nextBtn.textContent = `Next Level: Lv ${lvl.id + 1} \u2192`;
      } else {
        nextBtn.textContent = 'All Realms Complete! View Levels';
      }
      this.openModal('win');
    }

    _triggerDefeat(reason) {
      this.mode = 'ended';
      this.audio.playDefeat();
      const lvl = LEVELS[this.currentLevelIndex];

      document.getElementById('lose-level-name').textContent = `Level ${lvl.id}: ${lvl.name}`;
      document.getElementById('lose-reason').textContent = reason || 'The dragon egg lost all protection integrity.';
      document.getElementById('lose-survived').textContent = `${Math.floor(this.elapsedTime)}s / ${lvl.duration}s`;
      document.getElementById('lose-score').textContent = Math.round(this.score);
      this.openModal('lose');
    }

    updateHUD() {
      const lvl = LEVELS[this.currentLevelIndex];
      const sec = Math.ceil(this.timeRemaining);
      const mins = String(Math.floor(sec / 60)).padStart(2, '0');
      const secs = String(sec % 60).padStart(2, '0');
      this.el.hudTimer.textContent = `${mins}:${secs}`;
      this.el.hudTimerBox.classList.toggle('timer-warning', sec <= 10 && sec > 0 && this.mode === 'playing');

      const pct = Math.min(100, Math.round(((lvl.duration - this.timeRemaining) / lvl.duration) * 100));
      this.el.hudProgressPct.textContent = `${pct}%`;
      this.el.hudProgressFill.style.width = `${pct}%`;
      this.el.hudScore.textContent = Math.round(this.score).toLocaleString();

      // Lowest egg integrity drives protection status indicator
      const minRatio = this.eggs.reduce((min, e) => Math.min(min, e.hp / e.maxHp), 1);
      const pctHealth = Math.round(minRatio * 100);
      this.el.hudEggStatus.className = 'status-badge';
      if (pctHealth > 60) {
        this.el.hudEggStatus.classList.add('status-protected');
        this.el.hudEggStatus.textContent = `Protected (${pctHealth}%)`;
      } else if (pctHealth > 30) {
        this.el.hudEggStatus.classList.add('status-attack');
        this.el.hudEggStatus.textContent = `Cracked! (${pctHealth}%)`;
      } else {
        this.el.hudEggStatus.classList.add('status-critical');
        this.el.hudEggStatus.textContent = `Critical! (${pctHealth}%)`;
      }
    }

    /* ----------------------------------------------------------------------
       CANVAS RENDERING (PHASES 3, 4, 12)
       ---------------------------------------------------------------------- */
    renderScene() {
      const ctx = this.ctx;
      const lvl = LEVELS[this.currentLevelIndex];
      ctx.save();

      if (this.shakeTimer > 0) {
        const mag = 5 * (this.shakeTimer / 0.25);
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // 1. Background SVG + Procedural Parallax Enhancements
      const bgImg = this.bgImages[lvl.theme];
      if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
        ctx.drawImage(bgImg, 0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      } else {
        const g = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
        g.addColorStop(0, '#0f0726');
        g.addColorStop(1, '#2b1357');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      }

      this._drawEnvironmentDetails(ctx, lvl.theme);
      this.effects.drawAmbient(ctx, lvl.theme);

      // 2. Protection Zones (Timed Objectives in Levels 3 & 5)
      for (const z of this.protectionZones) {
        const active = this.timeRemaining <= z.startAt && this.timeRemaining >= z.endAt;
        ctx.save();
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.r, 0, Math.PI * 2);
        ctx.strokeStyle = active ? '#34d399' : 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = active ? 3 : 1.5;
        ctx.setLineDash([7, 5]);
        ctx.stroke();
        if (active) {
          ctx.fillStyle = 'rgba(52, 211, 153, 0.14)';
          ctx.fill();
          ctx.fillStyle = '#6ee7b7';
          ctx.font = 'bold 12px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`GUARD: ${z.name}`, z.x, z.y - z.r - 8);
        }
        ctx.restore();
      }

      // 3. Static Rocks
      for (const rock of this.staticRocks) {
        this._drawStaticRock(ctx, rock);
      }

      // 4. Moving Platforms + Tracks
      for (const p of this.movingPlatforms) {
        this._drawMovingPlatform(ctx, p);
      }

      // 5. Environmental Barriers
      for (const b of this.barriers) {
        this._drawBarrier(ctx, b);
      }

      // 6. Dragon Eggs (Idle, Cracking, Hatching + Baby Dragon!)
      for (const egg of this.eggs) {
        this._drawDragonEgg(ctx, egg);
      }

      // 7. Player Protective Shields
      this.shields.forEach((s, idx) => {
        this._drawShield(ctx, s, idx === this.activeShieldIdx, idx + 1);
      });

      // 8. Telegraphs & Incoming Hazards
      for (const t of this.telegraphs) {
        ctx.save();
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.02);
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.45 + 0.45 * pulse;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 16 + pulse * 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', t.x, t.y + 4);
        ctx.restore();
      }

      for (const h of this.hazards) {
        this._drawHazard(ctx, h);
      }

      // 9. Foreground Spark Particles & Popups
      this.effects.drawForeground(ctx);
      ctx.restore();
    }

    _drawEnvironmentDetails(ctx, theme) {
      const t = performance.now() * 0.0005;
      // Drifting clouds
      ctx.save();
      ctx.fillStyle = 'rgba(233, 213, 255, 0.06)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 290 + t * (28 + i * 7)) % (LOGICAL_WIDTH + 220)) - 110;
        const cy = 72 + i * 34;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 85, 20, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ground Sanctuary Platform
      const groundGrad = ctx.createLinearGradient(0, 468, 0, LOGICAL_HEIGHT);
      if (theme === 'forest') {
        groundGrad.addColorStop(0, '#113832');
        groundGrad.addColorStop(1, '#061614');
      } else if (theme === 'cave') {
        groundGrad.addColorStop(0, '#2c123c');
        groundGrad.addColorStop(1, '#10051c');
      } else {
        groundGrad.addColorStop(0, '#221147');
        groundGrad.addColorStop(1, '#0c0620');
      }
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, 472, LOGICAL_WIDTH, 68);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 472);
      ctx.lineTo(LOGICAL_WIDTH, 472);
      ctx.stroke();
      ctx.restore();
    }

    _drawStaticRock(ctx, rock) {
      ctx.save();
      const grad = ctx.createRadialGradient(rock.x - 8, rock.y - 10, 4, rock.x, rock.y, rock.r);
      grad.addColorStop(0, '#64748b');
      grad.addColorStop(0.6, '#334155');
      grad.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rock.x, rock.y, rock.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing carved rune on boulder
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rock.x - 8, rock.y + 4);
      ctx.lineTo(rock.x, rock.y - 10);
      ctx.lineTo(rock.x + 8, rock.y + 4);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    _drawMovingPlatform(ctx, p) {
      ctx.save();
      // Track guide
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.25)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(p.minX - p.w * 0.4, p.y);
      ctx.lineTo(p.maxX + p.w * 0.4, p.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Platform slab
      const grad = ctx.createLinearGradient(p.x - p.w / 2, p.y - p.h / 2, p.x + p.w / 2, p.y + p.h / 2);
      grad.addColorStop(0, '#0f766e');
      grad.addColorStop(0.5, '#2dd4bf');
      grad.addColorStop(1, '#0f766e');
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#ccfbf1';
      ctx.lineWidth = 2;
      ctx.shadowColor = '#2dd4bf';
      ctx.shadowBlur = 12;
      this._roundRect(ctx, p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _drawBarrier(ctx, b) {
      ctx.save();
      if (b.active) {
        ctx.fillStyle = 'rgba(168, 85, 247, 0.72)';
        ctx.strokeStyle = '#f0abfc';
        ctx.shadowColor = '#a855f7';
        ctx.shadowBlur = 16;
      } else {
        ctx.fillStyle = 'rgba(168, 85, 247, 0.14)';
        ctx.strokeStyle = 'rgba(240, 171, 252, 0.3)';
        ctx.setLineDash([4, 4]);
      }
      ctx.lineWidth = 2;
      this._roundRect(ctx, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, 7);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    _drawDragonEgg(ctx, egg) {
      ctx.save();
      const bobY = egg.y + Math.sin(egg.bobPhase) * 3.5;

      // Nest pedestal
      ctx.fillStyle = '#2e1065';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(egg.x, egg.y + 30, 42, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Aura glow
      const aura = ctx.createRadialGradient(egg.x, bobY, 6, egg.x, bobY, 62);
      aura.addColorStop(0, egg.hitFlash > 0 ? 'rgba(251, 113, 133, 0.65)' : 'rgba(253, 224, 71, 0.42)');
      aura.addColorStop(1, 'rgba(124, 58, 237, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(egg.x, bobY, 62, 0, Math.PI * 2);
      ctx.fill();

      // Hatching Baby Dragon emergence (Phase 4 & 11)
      if (egg.hatchOpen > 0.2) {
        const rise = (egg.hatchOpen - 0.2) * 38;
        const wingFlap = Math.sin(performance.now() * 0.025) * 8;
        ctx.save();
        ctx.translate(egg.x, bobY - 12 - rise);
        // Baby dragon wings
        ctx.fillStyle = '#c084fc';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.quadraticCurveTo(-36, -18 + wingFlap, -30, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.quadraticCurveTo(36, -18 + wingFlap, 30, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Cute dragon head
        ctx.fillStyle = egg.primaryColor;
        ctx.beginPath();
        ctx.arc(0, -6, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath();
        ctx.arc(-5, -8, 3, 0, Math.PI * 2);
        ctx.arc(5, -8, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Egg shell body
      const eggGrad = ctx.createLinearGradient(egg.x - 24, bobY - 34, egg.x + 24, bobY + 34);
      eggGrad.addColorStop(0, egg.hitFlash > 0 ? '#fda4af' : '#fef08a');
      eggGrad.addColorStop(0.45, egg.primaryColor);
      eggGrad.addColorStop(1, egg.secondaryColor);

      ctx.fillStyle = eggGrad;
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(egg.x, bobY - 34);
      ctx.bezierCurveTo(egg.x + 26, bobY - 30, egg.x + 29, bobY + 12, egg.x + 20, bobY + 26);
      ctx.bezierCurveTo(egg.x + 10, bobY + 34, egg.x - 10, bobY + 34, egg.x - 20, bobY + 26);
      ctx.bezierCurveTo(egg.x - 29, bobY + 12, egg.x - 26, bobY - 30, egg.x, bobY - 34);
      ctx.fill();
      ctx.stroke();

      // Decorative dragon scale wave
      ctx.strokeStyle = 'rgba(254, 249, 195, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(egg.x - 18, bobY - 2);
      ctx.quadraticCurveTo(egg.x - 9, bobY + 6, egg.x, bobY - 2);
      ctx.quadraticCurveTo(egg.x + 9, bobY + 6, egg.x + 18, bobY - 2);
      ctx.stroke();

      // Dynamic Cracks based on damage (Phase 4)
      const damage = egg.maxHp - egg.hp;
      if (damage >= 1 || egg.hatchOpen > 0) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(egg.x - 4, bobY - 18);
        ctx.lineTo(egg.x + 3, bobY - 8);
        ctx.lineTo(egg.x - 5, bobY + 2);
        if (damage >= 2 || egg.hatchOpen > 0.1) {
          ctx.moveTo(egg.x + 10, bobY - 12);
          ctx.lineTo(egg.x + 3, bobY - 1);
          ctx.lineTo(egg.x + 12, bobY + 10);
        }
        if (damage >= 3 || egg.hatchOpen > 0.2) {
          ctx.moveTo(egg.x - 14, bobY + 4);
          ctx.lineTo(egg.x - 5, bobY + 12);
          ctx.lineTo(egg.x + 2, bobY + 20);
        }
        ctx.stroke();
      }

      // Integrity bar underneath egg
      const barW = 58;
      const hpRatio = egg.hp / egg.maxHp;
      ctx.fillStyle = 'rgba(9, 4, 24, 0.85)';
      this._roundRect(ctx, egg.x - barW / 2, egg.y + 44, barW, 8, 4);
      ctx.fill();
      ctx.fillStyle = hpRatio > 0.6 ? '#34d399' : hpRatio > 0.3 ? '#fbbf24' : '#fb7185';
      this._roundRect(ctx, egg.x - barW / 2 + 1, egg.y + 45, Math.max(4, (barW - 2) * hpRatio), 6, 3);
      ctx.fill();

      ctx.restore();
    }

    _drawShield(ctx, s, isSelected, num) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);

      const glowBoost = s.pulse * 16;
      ctx.shadowColor = isSelected ? '#fde047' : '#a855f7';
      ctx.shadowBlur = (isSelected ? 18 : 10) + glowBoost;

      const grad = ctx.createLinearGradient(-s.width / 2, 0, s.width / 2, 0);
      if (isSelected) {
        grad.addColorStop(0, '#a855f7');
        grad.addColorStop(0.5, '#fde047');
        grad.addColorStop(1, '#a855f7');
      } else {
        grad.addColorStop(0, '#4c1d95');
        grad.addColorStop(0.5, '#c084fc');
        grad.addColorStop(1, '#4c1d95');
      }

      ctx.fillStyle = grad;
      ctx.strokeStyle = isSelected ? '#fffbeb' : '#e9d5ff';
      ctx.lineWidth = isSelected ? 2.6 : 1.8;
      this._roundRect(ctx, -s.width / 2, -s.height / 2, s.width, s.height, s.height / 2);
      ctx.fill();
      ctx.stroke();

      // Center Shield Rune Badge
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), 0, 0.5);

      ctx.restore();
    }

    _drawHazard(ctx, h) {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rot);
      ctx.shadowColor = h.glow;
      ctx.shadowBlur = 14;

      if (h.kind === 'falling') {
        // Spiked glowing meteor/ember
        ctx.fillStyle = h.color;
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const spikes = 7;
        for (let i = 0; i < spikes * 2; i++) {
          const rad = i % 2 === 0 ? h.r : h.r * 0.62;
          const a = (Math.PI * i) / spikes;
          if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Arcane Shadow Wisp Orb
        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, h.r);
        grad.addColorStop(0, '#fff');
        grad.addColorStop(0.45, h.color);
        grad.addColorStop(1, '#4c1d95');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, h.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f0abfc';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    }

    _roundRect(ctx, x, y, w, h, r) {
      const radius = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    window.dragonEggGame = new DragonEggGame();
  });
})();
