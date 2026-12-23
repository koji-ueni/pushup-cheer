const STORAGE_KEY = 'pushup_cheer_lang';

const DICT = {
  ja: {
    langToggleLabel: 'EN',
    startCamera: 'カメラ起動',
    preparingCamera: '準備中…',
    cameraError:
      'カメラを起動できませんでした。カメラの許可を確認するか、「DEMO MODE」をお使いください。',
    demoMode: 'DEMO MODE',
    repUnit: '回',
    dayUnit: '日',
    settingsTitle: 'カウント・感度設定',
    achieveTitleGoal: '目標達成！',
    achieveTitleSaved: (reps) => `${reps}回の記録を保存！`,
    achieveSubtitle: (reps) => `${reps} REPS COMPLETED`,
    viewInCalendar: 'カレンダーで確認する',
    sharePhoto: 'SNSでシェア',
    shareBtn: 'シェア',
    shareText: (reps) => `腕立て伏せ ${reps}回 達成！💪 #PushUpCheer`,
    savePhoto: '写真保存',
    anotherSet: 'もう1セット！',
    saveBtn: '保存',
    deleteBtn: '削除',
    emptyRecords: 'この日の記録はまだありません。腕立て伏せを達成すると写真付きで残ります。',
    todayLogLabel: (m, d) => `今日（${m}/${d}）の記録`,
    dateLogLabel: (y, m, d) => `${y}年${m}月${d}日の記録`,
    monthLabel: (y, m) => `${y}年 ${m}月`,
    totalRepsBadge: (n) => `合計 ${n}回`,
    recordRepsLine: (reps, target) => `${reps}回 / 目標${target}回`,
    recordTimeLine: (time) => `${time} 達成`,
    photoModalReps: (reps, target) => `${reps}回達成（目標 ${target}回）`,
    stampGoal: (target) => `目標 ${target}回 達成`,
    recalibrated: '基準をリセット！腕を伸ばしてキープ！',
    manualNote: 'ナイスチャレンジ！',
    helpTitle: '腕立て伏せガイド',
    helpSteps: [
      {
        title: 'スマホを顔の下に置く',
        body: '腕立て伏せの姿勢をとり、床に置いたスマホのフロントカメラが自分の顔を映す位置にセットします。',
      },
      {
        title: '顔枠の大きさ変化で自動カウント',
        body: '開始直後に腕を伸ばした状態の顔サイズを自動記憶します。体を下げて顔がスマホに近づく（顔枠が大きくなる）と DOWN を検知し、押し上げるとカウントが +1 されます。',
      },
      {
        title: '目標達成の瞬間に自動撮影！',
        body: '設定した目標回数（TARGET）に到達した瞬間、頑張っている顔を自動でシャッター撮影。回数と日時スタンプ付きでカレンダーに保存されます。',
      },
      {
        title: '目標回数・感度の変更',
        body: '右上の設定ボタン（またはカレンダーの TARGET）から目標回数と下がり判定の感度をいつでも変更できます。姿勢を変えたときはカメラ画面の RESET ボタンで基準距離を再測定してください。',
      },
    ],
  },
  en: {
    langToggleLabel: 'JP',
    startCamera: 'START CAMERA',
    preparingCamera: 'LOADING…',
    cameraError:
      'Could not start the camera. Please check camera permissions or try DEMO MODE.',
    demoMode: 'DEMO MODE',
    repUnit: ' reps',
    dayUnit: 'd',
    settingsTitle: 'TARGET & SENSITIVITY',
    achieveTitleGoal: 'GOAL ACHIEVED!',
    achieveTitleSaved: (reps) => `${reps} REPS SAVED!`,
    achieveSubtitle: (reps) => `${reps} PUSH-UPS COMPLETED`,
    viewInCalendar: 'VIEW IN CALENDAR',
    sharePhoto: 'SHARE ON SNS',
    shareBtn: 'SHARE',
    shareText: (reps) => `Crushed ${reps} push-ups! 💪 #PushUpCheer`,
    savePhoto: 'SAVE PHOTO',
    anotherSet: 'ONE MORE SET!',
    saveBtn: 'SAVE',
    deleteBtn: 'DELETE',
    emptyRecords: 'No workouts logged on this day yet. Complete a set to save your photo!',
    todayLogLabel: (m, d) => `TODAY (${m}/${d})`,
    dateLogLabel: (y, m, d) => `${y}/${m}/${d} LOG`,
    monthLabel: (y, m) => {
      const names = [
        'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
        'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
      ];
      return `${names[m - 1]} ${y}`;
    },
    totalRepsBadge: (n) => `${n} REPS`,
    recordRepsLine: (reps, target) => `${reps} REPS / GOAL ${target}`,
    recordTimeLine: (time) => `Completed at ${time}`,
    photoModalReps: (reps, target) => `${reps} REPS (GOAL ${target})`,
    stampGoal: (target) => `GOAL ${target} REPS CLEAR`,
    recalibrated: 'CALIBRATION RESET! HOLD UP POSITION!',
    manualNote: 'NICE CHALLENGE!',
    helpTitle: 'PUSH-UP GUIDE',
    helpSteps: [
      {
        title: 'Place Phone Under Your Face',
        body: 'Get into push-up position with your phone on the floor so the front camera faces you.',
      },
      {
        title: 'Auto-Count via Face Box Size',
        body: 'Your starting arm-extended face size is calibrated automatically. Lowering your body enlarges the face box (DOWN), and pushing back up counts +1.',
      },
      {
        title: 'Auto-Capture at Goal!',
        body: 'The moment you hit your TARGET reps, the camera snaps your victory face with a rep & date stamp and saves it to your calendar.',
      },
      {
        title: 'Target & Sensitivity',
        body: 'Tap the settings icon (or TARGET on the Calendar tab) to adjust reps and depth sensitivity. Tap RESET on the camera screen to recalibrate.',
      },
    ],
  },
};

let currentLang = 'ja';
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === 'en' || saved === 'ja') currentLang = saved;
} catch {
  // Ignore storage errors
}

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  currentLang = lang === 'en' ? 'en' : 'ja';
  try {
    localStorage.setItem(STORAGE_KEY, currentLang);
  } catch {
    // Ignore storage errors
  }
  document.documentElement.lang = currentLang;
  return currentLang;
}

export function toggleLang() {
  return setLang(currentLang === 'ja' ? 'en' : 'ja');
}

export function t(key, ...args) {
  const val = DICT[currentLang]?.[key] ?? DICT.ja[key];
  return typeof val === 'function' ? val(...args) : val;
}
