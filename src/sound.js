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
    const valid = ['iron', 'thunder', 'titan', 'kong', 'zen', 'valkyrie'];
    const safeTrainer = valid.includes(trainerId) ? trainerId : 'iron';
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
  kong: {
    ja: {
      goal: '野獣覚醒！最強のパワーだウホッ！',
      last1: 'ラスト1回！大地を揺らすパワーを見せろ！',
      last2: 'あと2回！サイバー筋出力MAXだ！',
      last3: 'あと3回！野生の力を解き放て！',
      half: '半分突破！システム絶好調だ！',
      pool: [
        'ウホッ！凄まじいパワーだ！',
        '出力上昇中！もっとブーストしろ！',
        '野獣モード全開だ！止まるな！',
        '鋼の筋肉だ！最高だぜ！',
      ],
    },
    en: {
      goal: 'BEAST MODE UNLOCKED! MAXIMUM POWER!',
      last1: 'FINAL REP! SHAKE THE EARTH!',
      last2: '2 MORE! CYBER MUSCLES AT MAX!',
      last3: '3 TO GO! UNLEASH THE BEAST!',
      half: 'HALFWAY! ALL SYSTEMS OVERCHARGED!',
      pool: [
        'ROAR! MASSIVE POWER OUTPUT!',
        'BOOSTING! KEEP THAT FORCE UP!',
        'FULL BEAST MODE! DO NOT STOP!',
        'STEEL MUSCLES! INCREDIBLE!',
      ],
    },
  },
  zen: {
    ja: {
      goal: '見事じゃ！心技体、極まれり！',
      last1: '最後の一押しじゃ！無心で上げよ！',
      last2: 'あと二回！呼吸を整えよ！',
      last3: 'あと三回！己に打ち勝つのじゃ！',
      half: '半ばを越えたな。静かなる力じゃ。',
      pool: [
        'よい構えじゃ。気が満ちておる。',
        '焦るな。一押ごとに強くなる。',
        '見事な呼吸じゃ。そのまま続けよ。',
        '鍛錬は裏切らぬ。精進せよ。',
      ],
    },
    en: {
      goal: 'MAGNIFICENT! MIND AND BODY ARE ONE!',
      last1: 'THE FINAL PUSH! RISE WITH PURE FOCUS!',
      last2: '2 MORE! STEADY YOUR BREATH!',
      last3: '3 TO GO! CONQUER YOURSELF!',
      half: 'HALFWAY. FEEL THE CALM STRENGTH.',
      pool: [
        'EXCELLENT FORM. YOUR SPIRIT IS STRONG.',
        'STAY CALM. EVERY REP FORGES YOU.',
        'STEADY BREATHING. CONTINUE THE PATH.',
        'DISCIPLINE NEVER BETRAYS. WELL DONE.',
      ],
    },
  },
  valkyrie: {
    ja: {
      goal: '銀河最強！あなたの勝利よ！',
      last1: 'ラスト1回！星のように輝いて！',
      last2: 'あと2回！栄光は目の前よ！',
      last3: 'あと3回！宇宙一のパワーを見せて！',
      half: '折り返しね！圧倒的な力よ！',
      pool: [
        '銀河級のフォームよ！素晴らしい！',
        'その力、誰にも止められないわ！',
        '誇り高く押し上げて！最高よ！',
        '光速の成長ね！そのまま突き進んで！',
      ],
    },
    en: {
      goal: 'GALACTIC VICTORY! YOU ARE UNSTOPPABLE!',
      last1: 'FINAL REP! SHINE LIKE A SUPERNOVA!',
      last2: '2 MORE! GLORY IS RIGHT AHEAD!',
      last3: '3 TO GO! SHOW COSMIC POWER!',
      half: 'HALFWAY! TRULY UNMATCHED STRENGTH!',
      pool: [
        'COSMIC FORM! ABSOLUTELY STUNNING!',
        'NOTHING CAN STOP YOUR POWER!',
        'PUSH WITH PRIDE! YOU ARE AMAZING!',
        'LIGHT-SPEED PROGRESS! KEEP SOARING!',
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
  kong: {
    ja: {
      prep: 'ターゲット未検出！顔を映せウホッ！',
      cheat: '警告！スマホを床に固定しろ！',
    },
    en: {
      prep: 'TARGET NOT FOUND! SHOW YOUR FACE!',
      cheat: 'WARNING! PLACE PHONE FLAT ON FLOOR!',
    },
  },
  zen: {
    ja: {
      prep: '顔を映し、心を整えて構えよ。',
      cheat: '己を欺くな。スマホを床に置くのじゃ。',
    },
    en: {
      prep: 'CENTER YOUR FACE AND BEGIN.',
      cheat: 'DO NOT DECEIVE YOURSELF. PLACE THE PHONE DOWN.',
    },
  },
  valkyrie: {
    ja: {
      prep: 'カメラの前に構えて！戦いの始まりよ！',
      cheat: 'ズルは誇りに反するわ！スマホを床に置いて！',
    },
    en: {
      prep: 'TAKE YOUR STANCE IN FRONT OF THE CAMERA!',
      cheat: 'NO CHEATING! PLACE YOUR PHONE ON THE FLOOR!',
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
