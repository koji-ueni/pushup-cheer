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

  _pickVoice(langCode, preferFemale) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    const prefix = langCode.slice(0, 2).toLowerCase();
    const matching = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(prefix));
    if (matching.length === 0) return null;

    const femaleHints =
      /female|woman|kyoko|o-ren|haruka|nanami|sayaka|ayumi|samantha|victoria|karen|zira|ja-jp-x-jab|ja-jp-x-htm|standard-a|standard-b/i;
    const maleHints =
      /male|man|otoya|hattori|ichiro|keita|daichi|naoki|alex|daniel|fred|david|aaron|arthur|ja-jp-x-jac|ja-jp-x-jad|standard-c|standard-d/i;

    const preferred = matching.find((v) =>
      preferFemale ? femaleHints.test(v.name) : maleHints.test(v.name)
    );
    return preferred || matching[0];
  }

  speak(text, lang = 'ja', trainerId = 'iron') {
    if (!this.enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const langCode = lang === 'en' ? 'en-US' : 'ja-JP';
      utter.lang = langCode;

      // Distinct voice profiles per muscular trainer (extra-low pitch for male voices on female-default TTS)
      const profiles = {
        iron: { rate: 1.12, pitch: 0.55, female: false },
        thunder: { rate: 1.0, pitch: 0.35, female: false },
        titan: { rate: 1.16, pitch: 1.35, female: true },
      };
      const profile = profiles[trainerId] || profiles.iron;
      utter.rate = profile.rate;
      utter.pitch = profile.pitch;

      const voice = this._pickVoice(langCode, profile.female);
      if (voice) utter.voice = voice;

      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on restricted devices
    }
  }

  playVoiceClip(trainerId, lang, clipName, fallbackText = '') {
    if (!this.enabled || typeof Audio === 'undefined') return;
    this.stopSpeech();
    const safeTrainer = ['iron', 'thunder', 'titan'].includes(trainerId) ? trainerId : 'iron';
    const safeLang = lang === 'en' ? 'en' : 'ja';
    const src = `/voices/${safeTrainer}/${safeLang}/${clipName}.mp3`;

    try {
      const audio = new Audio(src);
      this.activeAudio = audio;
      audio.play().catch(() => {
        if (fallbackText) this.speak(fallbackText, safeLang, safeTrainer);
      });
    } catch {
      if (fallbackText) this.speak(fallbackText, safeLang, safeTrainer);
    }
  }

  playRepVoice(count, target, lang = 'ja', trainerId = 'iron', fallbackText = '') {
    if (!this.enabled) return;
    if (count >= target) {
      this.playVoiceClip(trainerId, lang, 'goal', fallbackText);
      return;
    }
    if (count >= 1 && count <= 10) {
      this.playVoiceClip(trainerId, lang, String(count), String(count));
      return;
    }
    // 11+ reps: energetic shouts ("はっ！", "もっとだ！", "ゴー！" / "Hah!", "More!", "Go!")
    const shoutIdx = ((count - 11) % 3) + 1;
    this.playVoiceClip(trainerId, lang, `shout_${shoutIdx}`, fallbackText || String(count));
  }

  stopSpeech() {
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.activeAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }
}

export const sound = new SoundEngine();

const TRAINER_LINES = {
  iron: {
    ja: {
      goal: '限界突破！これぞヒーローの筋肉だ！',
      last1: 'ラスト1回！魂を燃やして押し上げろ！',
      last2: 'あと2回！ヒーローは諦めない！',
      last3: 'あと3回！気合を見せろ！',
      half: '半分クリア！熱いパンプだ！',
      pool: [
        '魂の腕立てだ！燃えろ！',
        'いいフォームだ！筋肉が叫んでるぜ！',
        'ナイスパワー！その調子で突き進め！',
        '最高だ！限界の向こう側へ行こうぜ！',
      ],
    },
    en: {
      goal: 'LIMIT BROKEN! TRUE HERO POWER!',
      last1: 'LAST ONE! UNLEASH EVERYTHING!',
      last2: '2 MORE! HEROES NEVER QUIT!',
      last3: '3 TO GO! SHOW YOUR SPIRIT!',
      half: 'HALFWAY! FEEL THAT HERO PUMP!',
      pool: [
        'FEEL THE BURN! PURE POWER!',
        'SOLID FORM! MUSCLES ARE ROARING!',
        'UNSTOPPABLE! KEEP CHARGING!',
        'AWESOME! PUSH PAST YOUR LIMITS!',
      ],
    },
  },
  thunder: {
    ja: {
      goal: '任務完了だ！見事な根性だ兵士！',
      last1: 'ラスト1回！泣き言は許さん、上げろ！',
      last2: 'あと2回！腕を緩めるな！',
      last3: 'あと3回！気合を入れ直せ！',
      half: '折り返しだ！ここからが本番だぞ！',
      pool: [
        '甘いぞ！もっと深く沈め！',
        'よし！そのキレを維持しろ！',
        '止まるな！筋肉に休む暇を与えるな！',
        '悪くない！だがまだいけるはずだ！',
      ],
    },
    en: {
      goal: 'MISSION COMPLETE! OUTSTANDING, SOLDIER!',
      last1: 'FINAL REP! NO EXCUSES, PUSH IT!',
      last2: '2 MORE! LOCK THAT CORE!',
      last3: '3 TO GO! GIVE ME EVERYTHING!',
      half: 'HALFWAY! NOW THE REAL DRILL BEGINS!',
      pool: [
        'DROP LOWER, SOLDIER! MOVE IT!',
        'SHARP FORM! HOLD THAT PACE!',
        'NO STOPPING! EARN EVERY REP!',
        'NOT BAD! NOW PUSH HARDER!',
      ],
    },
  },
  titan: {
    ja: {
      goal: 'パーフェクト！あなたが最強のスターよ！',
      last1: 'ラスト1回！最高の笑顔でフィニッシュ！',
      last2: 'あと2回！そのまま輝き続けて！',
      last3: 'あと3回！すっごくカッコいいよ！',
      half: '半分クリア！リズム完璧だよ！',
      pool: [
        '最高にカッコいいよ！その調子！',
        'ナイスプッシュ！どんどん強くなってる！',
        'いい感じ！自分の力を信じて！',
        'パワフル！見てて元気が出るよ！',
      ],
    },
    en: {
      goal: "PERFECT! YOU'RE AN ABSOLUTE STAR!",
      last1: 'ONE LAST PUSH! FINISH WITH A SMILE!',
      last2: '2 MORE! KEEP SHINING BRIGHT!',
      last3: '3 TO GO! YOU LOOK AMAZING!',
      half: 'HALFWAY THERE! FLAWLESS RHYTHM!',
      pool: [
        'YOU LOOK AMAZING! KEEP IT UP!',
        'POWERFUL PUSH! GETTING STRONGER!',
        'LOVE THAT ENERGY! BELIEVE IN YOURSELF!',
        'FIERCE AND STRONG! YOU GOT THIS!',
      ],
    },
  },
};

export function getCheerMessage(count, target, lang = 'ja', trainerId = 'iron') {
  const persona = TRAINER_LINES[trainerId] || TRAINER_LINES.iron;
  const lines = persona[lang === 'en' ? 'en' : 'ja'];

  if (count >= target) return lines.goal;
  const remaining = target - count;
  if (remaining === 1) return lines.last1;
  if (remaining === 2) return lines.last2;
  if (remaining === 3) return lines.last3;
  if (count === Math.ceil(target / 2) && target >= 6) return lines.half;

  return lines.pool[(count - 1) % lines.pool.length];
}

const TRAINER_PROMPTS = {
  iron: {
    ja: {
      prep: '顔をカメラに映して構えろ！',
      cheat: 'こら！スマホを床に置いて勝負だ！',
    },
    en: {
      prep: 'GET IN POSITION! SHOW YOUR FACE!',
      cheat: 'HEY! PUT THE PHONE ON THE FLOOR!',
    },
  },
  thunder: {
    ja: {
      prep: 'おい兵士！顔が映ってないぞ！構えろ！',
      cheat: 'ズルは許さん！スマホを床に置け！',
    },
    en: {
      prep: 'SOLDIER! GET YOUR FACE IN FRAME!',
      cheat: 'NO CHEATING! PHONE ON THE FLOOR!',
    },
  },
  titan: {
    ja: {
      prep: 'カメラの前に来て準備してね！',
      cheat: 'スマホは床に置いてね！ズルはダメだよ！',
    },
    en: {
      prep: 'GET READY IN FRONT OF THE CAMERA!',
      cheat: 'PUT THE PHONE DOWN! NO CHEATING!',
    },
  },
};

export function getPrepMessage(lang = 'ja', trainerId = 'iron') {
  const p = TRAINER_PROMPTS[trainerId] || TRAINER_PROMPTS.iron;
  return p[lang === 'en' ? 'en' : 'ja'].prep;
}

export function getCheatWarningMessage(lang = 'ja', trainerId = 'iron') {
  const p = TRAINER_PROMPTS[trainerId] || TRAINER_PROMPTS.iron;
  return p[lang === 'en' ? 'en' : 'ja'].cheat;
}
