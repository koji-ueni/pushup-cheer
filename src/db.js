const DB_NAME = 'pushup_cheer_db';
const DB_VERSION = 1;
const STORE_NAME = 'workouts';

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('date', 'date', { unique: false });
        store.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function formatDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function saveWorkoutRecord({ reps, target, photoDataUrl, cheerNote = '' }) {
  const db = await openDB();
  const now = new Date();
  const record = {
    id: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
    date: formatDateKey(now),
    timestamp: now.getTime(),
    reps,
    target,
    photoDataUrl,
    cheerNote,
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllWorkouts() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const items = req.result || [];
      items.sort((a, b) => b.timestamp - a.timestamp);
      resolve(items);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteWorkoutRecord(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function computeStats(records, year, monthIndex) {
  const todayKey = formatDateKey(new Date());
  const byDate = new Map();
  let todayReps = 0;
  let monthReps = 0;
  const monthDays = new Set();

  const targetYearMonth = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

  for (const r of records) {
    if (!byDate.has(r.date)) byDate.set(r.date, []);
    byDate.get(r.date).push(r);

    if (r.date === todayKey) {
      todayReps += r.reps;
    }
    if (r.date.startsWith(targetYearMonth)) {
      monthReps += r.reps;
      monthDays.add(r.date);
    }
  }

  // Compute current streak (consecutive days ending today or yesterday)
  let streak = 0;
  const cursor = new Date();
  if (!byDate.has(formatDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (byDate.has(formatDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    byDate,
    todayReps,
    monthReps,
    monthDaysCount: monthDays.size,
    streak,
  };
}
