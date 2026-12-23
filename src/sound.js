class SoundEngine {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  _ensureCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playDownBeep() {
    if (!this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.08);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  }

  playRepCount() {
    if (!this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.setValueAtTime(880, now + 0.06); // A5
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  playShutter() {
    if (!this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Short white-noise click
    const bufferSize = ctx.sampleRate * 0.06;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    noise.connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  playFanfare() {
    if (!this.enabled) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.15, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  speak(text, lang = 'ja') {
    if (!this.enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang === 'en' ? 'en-US' : 'ja-JP';
      utter.rate = 1.12;
      utter.pitch = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on restricted devices
    }
  }
}

export const sound = new SoundEngine();

export function getCheerMessage(count, target, lang = 'ja') {
  if (lang === 'en') {
    if (count >= target) return 'MISSION CLEAR! YOU CRUSHED IT!';
    const remaining = target - count;
    if (remaining === 1) return 'LAST ONE! GIVE IT ALL!';
    if (remaining === 2) return '2 MORE! KEEP PUSHING!';
    if (remaining === 3) return '3 TO GO! YOU GOT THIS!';
    if (count === Math.ceil(target / 2) && target >= 6) return 'HALFWAY THERE! GREAT PACE!';
    const pool = [
      'AWESOME! SOLID FORM!',
      'BOOM! KEEP GOING!',
      'BEAST MODE! NICE REP!',
      'POW! STRONG PUSH!',
      'UNSTOPPABLE! GREAT WORK!',
    ];
    return pool[(count - 1) % pool.length];
  }

  if (count >= target) {
    return '目標達成！最高の頑張りだ！';
  }
  const remaining = target - count;
  if (remaining === 1) return 'ラスト1回！出し切れ！';
  if (remaining === 2) return 'あと2回！そのまま！';
  if (remaining === 3) return 'あと3回！いけるぞ！';
  if (count === Math.ceil(target / 2) && target >= 6) return '半分クリア！ナイスペース！';

  const pool = [
    'ナイス！いいフォーム！',
    'その調子！効いてるぞ！',
    '素晴らしい！リズム最高！',
    'いいね！しっかり下がれてる！',
    'ファイト！筋肉が喜んでる！',
  ];
  return pool[(count - 1) % pool.length];
}
