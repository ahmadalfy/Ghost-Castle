import { RoomId } from './types';
import { haptics } from './haptics';

export type SoundCueName =
  | 'click'
  | 'dice'
  | 'hop'
  | 'ghost_laugh'
  | 'skull_rattle'
  | 'axe_slam'
  | 'bookcase'
  | 'portrait'
  | 'stairs'
  | 'scream'
  | 'shield'
  | 'magic'
  | 'celebration';

const CUSTOM_SOUND_FILES: Record<SoundCueName, string> = {
  click: '/sounds/click.mp3',
  dice: '/sounds/dice.mp3',
  hop: '/sounds/hop.mp3',
  ghost_laugh: '/sounds/ghost_laugh.mp3',
  skull_rattle: '/sounds/skull_rattle.mp3',
  axe_slam: '/sounds/axe_slam.mp3',
  bookcase: '/sounds/bookcase.mp3',
  portrait: '/sounds/portrait.mp3',
  stairs: '/sounds/stairs.mp3',
  scream: '/sounds/scream.mp3',
  shield: '/sounds/shield.mp3',
  magic: '/sounds/magic.mp3',
  celebration: '/sounds/celebration.mp3',
};

/**
 * Hybrid Spooky-Fun Audio Engine:
 * 1. Automatically plays royalty-free CC0 audio files from `public/sounds/*.mp3` if present.
 * 2. Falls back seamlessly to a rich procedural Web Audio synthesizer (cartoon screams,
 *    wah-wah crying, spooky ghost giggles, metallic axe clangs, confetti cheering, and
 *    an optional gentle haunted music-box ambience!).
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private ambienceEnabled = false;
  private ambienceTimer: number | null = null;
  private ambienceStep = 0;

  private audioBuffers = new Map<SoundCueName, AudioBuffer>();
  private triedLoading = new Set<SoundCueName>();
  private noiseBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /**
   * Preloads optional custom CC0 `.mp3` files from `/sounds/` silently in the background.
   */
  public preloadCustomSounds() {
    if (typeof window === 'undefined') return;
    (Object.keys(CUSTOM_SOUND_FILES) as SoundCueName[]).forEach((cue) => {
      if (this.triedLoading.has(cue)) return;
      this.triedLoading.add(cue);
      fetch(CUSTOM_SOUND_FILES[cue])
        .then((res) => {
          if (!res.ok) return null;
          const ct = res.headers.get('content-type') || '';
          if (!ct.includes('audio') && !ct.includes('octet-stream')) return null;
          return res.arrayBuffer();
        })
        .then(async (buf) => {
          if (!buf) return;
          const ctx = this.ensureContext();
          if (!ctx) return;
          const decoded = await ctx.decodeAudioData(buf);
          this.audioBuffers.set(cue, decoded);
        })
        .catch(() => {
          // Silently use rich built-in synth fallback
        });
    });
  }

  private playCustomIfLoaded(cue: SoundCueName, volume = 0.7): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return true;
    const buffer = this.audioBuffers.get(cue);
    if (!buffer) return false;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffer;
    gain.gain.value = volume;
    src.connect(gain).connect(ctx.destination);
    src.start();
    return true;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopAmbienceLoop();
    } else if (this.ambienceEnabled) {
      this.startAmbienceLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setAmbienceEnabled(enabled: boolean) {
    this.ambienceEnabled = enabled;
    if (enabled && !this.muted) {
      this.startAmbienceLoop();
    } else {
      this.stopAmbienceLoop();
    }
  }

  public isAmbienceEnabled(): boolean {
    return this.ambienceEnabled;
  }

  private startAmbienceLoop() {
    this.stopAmbienceLoop();
    // Gentle playful spooky music-box arpeggio in D minor (kid-friendly Luigi's Mansion vibe!)
    const notes = [293.66, 349.23, 440.0, 466.16, 440.0, 349.23, 329.63, 277.18];
    const playStep = () => {
      if (!this.ambienceEnabled || this.muted) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freq = notes[this.ambienceStep % notes.length];
      this.ambienceStep++;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.032, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.65);

      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.68);
    };

    playStep();
    this.ambienceTimer = window.setInterval(playStep, 680);
  }

  private stopAmbienceLoop() {
    if (this.ambienceTimer !== null) {
      clearInterval(this.ambienceTimer);
      this.ambienceTimer = null;
    }
  }

  public playClick() {
    haptics.tap();
    if (this.playCustomIfLoaded('click', 0.45)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.06);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playDiceRoll() {
    haptics.diceRoll();
    if (this.playCustomIfLoaded('dice', 0.7)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const noiseBuf = this.getNoiseBuffer(ctx);

    // Resonant wooden clacks as the die tumbles
    for (let i = 0; i < 7; i++) {
      const t = now + i * 0.095 + Math.random() * 0.02;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(900 + Math.random() * 900, t);
      filter.Q.value = 6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.05);
    }
  }

  public playHop(stepIndex = 0) {
    haptics.hop();
    if (this.playCustomIfLoaded('hop', 0.55)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = 350 + (stepIndex % 6) * 48;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.5, now + 0.085);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playGhostLaugh() {
    if (this.playCustomIfLoaded('ghost_laugh', 0.75)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Playful "He-he-he-WOOOOO!" spooky ghost giggle
    const giggleNotes = [580, 520, 480, 660];
    giggleNotes.forEach((freq, i) => {
      const t = now + i * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.82, t + 0.11);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.13);
    });

    // Classic theremin ghost "WoooOOOooo" tail
    const wailStart = now + 0.55;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, wailStart);
    osc.frequency.linearRampToValueAtTime(640, wailStart + 0.25);
    osc.frequency.linearRampToValueAtTime(310, wailStart + 0.75);
    lfo.frequency.setValueAtTime(10, wailStart);
    lfoGain.gain.setValueAtTime(28, wailStart);
    lfo.connect(lfoGain).connect(osc.frequency);
    gain.gain.setValueAtTime(0.001, wailStart);
    gain.gain.linearRampToValueAtTime(0.14, wailStart + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, wailStart + 0.8);
    osc.connect(gain).connect(ctx.destination);
    osc.start(wailStart);
    lfo.start(wailStart);
    osc.stop(wailStart + 0.82);
    lfo.stop(wailStart + 0.82);
  }

  public playSkullRattle() {
    haptics.skullRattle();
    if (this.playCustomIfLoaded('skull_rattle', 0.75)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 10; i++) {
      const t = now + i * 0.1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(180 + (i % 3) * 48 + Math.random() * 28, t);
      osc.frequency.exponentialRampToValueAtTime(85, t + 0.06);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.08);
    }
  }

  public playTrapTrigger(room: RoomId) {
    haptics.trapImpact();
    const cueMap: Record<RoomId, SoundCueName> = {
      hall: 'axe_slam',
      library: 'bookcase',
      gallery: 'portrait',
      stairs: 'stairs',
    };
    if (this.playCustomIfLoaded(cueMap[room], 0.8)) return;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (room === 'hall') {
      // Axe whoosh + heavy metallic CLANG + sub thud!
      const thud = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thud.type = 'sawtooth';
      thud.frequency.setValueAtTime(150, now);
      thud.frequency.exponentialRampToValueAtTime(34, now + 0.36);
      thudGain.gain.setValueAtTime(0.28, now);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      thud.connect(thudGain).connect(ctx.destination);
      thud.start(now);
      thud.stop(now + 0.44);

      // Metallic clang overtones
      [620, 930, 1410].forEach((f) => {
        const clang = ctx.createOscillator();
        const cg = ctx.createGain();
        clang.type = 'square';
        clang.frequency.setValueAtTime(f, now);
        cg.gain.setValueAtTime(0.06, now);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        clang.connect(cg).connect(ctx.destination);
        clang.start(now);
        clang.stop(now + 0.36);
      });
    } else if (room === 'gallery') {
      // Spooky creaking portrait + eerie BOO!
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.linearRampToValueAtTime(520, now + 0.24);
      osc.frequency.linearRampToValueAtTime(190, now + 0.52);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.56);
    } else if (room === 'library') {
      // Bookcase burst open + tumbling books!
      for (let i = 0; i < 5; i++) {
        const t = now + i * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(210 - i * 26, t);
        osc.frequency.exponentialRampToValueAtTime(62, t + 0.12);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.14);
      }
    } else {
      // Grand Staircase: rapid descending skull bounces!
      for (let i = 0; i < 6; i++) {
        const t = now + i * 0.1;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(460 - i * 48, t);
        osc.frequency.exponentialRampToValueAtTime(160, t + 0.085);
        gain.gain.setValueAtTime(0.17, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.1);
      }
    }
  }

  public playSpooked() {
    haptics.spooked();
    if (this.playCustomIfLoaded('scream', 0.8)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Silly cartoon shriek ("Eeeek!")
    const scream = ctx.createOscillator();
    const sGain = ctx.createGain();
    scream.type = 'triangle';
    scream.frequency.setValueAtTime(540, now);
    scream.frequency.exponentialRampToValueAtTime(1180, now + 0.18);
    scream.frequency.exponentialRampToValueAtTime(680, now + 0.34);
    sGain.gain.setValueAtTime(0.16, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    scream.connect(sGain).connect(ctx.destination);
    scream.start(now);
    scream.stop(now + 0.38);

    // 2. Funny cartoon "wah-wah-waaaah" sad trombone cry!
    const sadNotes = [
      { f: 311.13, start: 0.36, dur: 0.2 },
      { f: 293.66, start: 0.58, dur: 0.2 },
      { f: 277.18, start: 0.8, dur: 0.45 },
    ];
    sadNotes.forEach(({ f, start, dur }, idx) => {
      const t = now + start;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, t);
      osc.frequency.setValueAtTime(f, t);
      if (idx === 2) {
        osc.frequency.linearRampToValueAtTime(f * 0.9, t + dur);
      }
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(filter).connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  public playShieldBlock() {
    if (this.playCustomIfLoaded('shield', 0.75)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [660, 880, 1175, 1320];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playMagicItem() {
    haptics.magicItem();
    if (this.playCustomIfLoaded('magic', 0.7)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523, 659, 784, 1046, 1318];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playVictory() {
    haptics.victory();
    if (this.playCustomIfLoaded('celebration', 0.85)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Joyful victory fanfare melody + celebratory shimmer!
    const melody = [523.25, 659.25, 783.99, 659.25, 1046.5];
    const durations = [0.14, 0.14, 0.14, 0.14, 0.65];
    let offset = 0;
    melody.forEach((freq, i) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + durations[i] + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + durations[i] + 0.14);
      offset += durations[i];
    });

    // Confetti pop + cheerful applause noise swell
    const cheerStart = now + 0.56;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, cheerStart);
    filter.Q.value = 0.8;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, cheerStart);
    nGain.gain.linearRampToValueAtTime(0.12, cheerStart + 0.15);
    nGain.gain.exponentialRampToValueAtTime(0.001, cheerStart + 1.15);
    noise.connect(filter).connect(nGain).connect(ctx.destination);
    noise.start(cheerStart);
    noise.stop(cheerStart + 1.2);
  }

  public playThunder() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 1.35);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);

    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 1.45);
  }
}

export const soundEngine = new SoundEngine();
