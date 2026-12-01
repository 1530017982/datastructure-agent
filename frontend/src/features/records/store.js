import { publicQuestion, parseAnswer, gradeFeedback } from '../exercises/model.js';
import { createClientId } from '../../services/client-id.js';
export const STORAGE_KEY = 'datastructure-agent:learning:v1';
export const MAX_RECORDS = 200;
const clone = value => JSON.parse(JSON.stringify(value));
const readWarning = '本机记录无法读取或格式已损坏，原数据未覆盖；新记录仅保留在本页，可清除后重新开始。';
const writeWarning = '本机记录写入失败，刷新可能丢失未保存的记录。下次作答或查看提示时会重试写入。';

function validAttempt(record) {
  try {
    publicQuestion(record.question);
    const parsed = parseAnswer(record.question, String(record.answer));
    if (parsed !== record.answer) return false;
    if (!record.correct && (!record.hintsUsed.length || record.hintsUsed.some((level, i) => level !== i + 1))) return false;
    if (record.correct && record.hintsUsed.length) return false;
    for (const level of record.hintsUsed) if (gradeFeedback(record.feedbackByLevel[level], level).correct) return false;
  } catch { return false; }
  return record && typeof record.id === 'string' && record.id &&
    Number.isFinite(Date.parse(record.createdAt)) && Number.isFinite(Date.parse(record.updatedAt)) &&
    record.question && ['id', 'version', 'topicId', 'prompt'].every(key => typeof record.question[key] === 'string') &&
    ['value', 'choice', 'judgement'].includes(record.question.type) && Array.isArray(record.question.options) &&
    ['string', 'boolean', 'number'].includes(typeof record.answer) && typeof record.correct === 'boolean' &&
    Array.isArray(record.hintsUsed) && record.hintsUsed.every(level => [1, 2, 3].includes(level)) &&
    new Set(record.hintsUsed).size === record.hintsUsed.length &&
    record.feedbackByLevel && typeof record.feedbackByLevel === 'object' &&
    (record.origin === null || (typeof record.origin?.runId === 'string' && Number.isSafeInteger(record.origin.stepIndex) && record.origin.stepIndex >= 0));
}

export function createRecordStore(options = {}) {
  let storage = null, memory = [], warning = '', protectedData = false;
  const pending = new Map();
  const listeners = new Set();
  const now = options.now || (() => new Date().toISOString());
  const newId = options.newId || createClientId;
  try {
    storage = Object.hasOwn(options, 'storage') ? options.storage : globalThis.localStorage;
    if (!storage) throw new Error('STORAGE_DISABLED');
  } catch { warning = '无法访问本机存储，本次记录仅在当前页面有效，刷新后会丢失。'; }

  function diskRecords() {
    const text = storage.getItem(STORAGE_KEY);
    if (text === null) return [];
    if (text.length > 2000000) throw new Error('INVALID_RECORDS');
    const data = JSON.parse(text);
    if (data?.schemaVersion !== 1 || !Array.isArray(data.attempts) || data.attempts.length > MAX_RECORDS || !data.attempts.every(validAttempt)) throw new Error('INVALID_RECORDS');
    return data.attempts;
  }
  function keepRecent(records) {
    memory = records.slice(-MAX_RECORDS);
    const retained = new Set(memory.map(record => record.id));
    for (const id of pending.keys()) if (!retained.has(id)) pending.delete(id);
  }

  function mergeDisk(disk) {
    if (pending.size === 0) {
      memory = disk;
      return;
    }
    const byId = new Map(disk.map(record => [record.id, record]));
    let addedNew = false;
    for (const [id, { record, isNew }] of pending) {
      const saved = byId.get(id);
      if (!saved) {
        if (isNew) {
          byId.set(id, record);
          addedNew = true;
        }
        continue;
      }
      const localIsNewer = Date.parse(record.updatedAt) >= Date.parse(saved.updatedAt);
      const latest = localIsNewer ? record : saved;
      const older = localIsNewer ? saved : record;
      const merged = {
        ...latest,
        hintsUsed: latest.hintsUsed.length >= older.hintsUsed.length ? latest.hintsUsed : older.hintsUsed,
        feedbackByLevel: { ...older.feedbackByLevel, ...latest.feedbackByLevel },
      };
      byId.set(id, merged);
      pending.set(id, { record: merged, isNew: false });
    }
    const records = [...byId.values()];
    if (addedNew) records.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    keepRecent(records);
  }

  function reload({ cleared = false } = {}) {
    if (cleared) {
      pending.clear();
      memory = [];
    }
    if (!storage) return;
    try {
      mergeDisk(diskRecords());
      protectedData = false;
      warning = pending.size ? writeWarning : '';
    } catch {
      protectedData = true;
      warning = readWarning;
    }
  }
  reload();
  function emit() { for (const listener of listeners) listener(); }
  function prepare() {
    if (!protectedData) reload();
  }
  function persist() {
    keepRecent(memory);
    if (storage && !protectedData) {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: 1, attempts: memory }));
        pending.clear();
        warning = '';
      } catch { warning = writeWarning; }
    }
    emit();
  }
  function addAttempt({ question, answer, correct, feedback, origin = null }) {
    prepare();
    const stamp = now();
    const attempt = clone({ id: newId(), createdAt: stamp, updatedAt: stamp, question, answer, correct, origin,
      hintsUsed: correct ? [] : [1], feedbackByLevel: correct ? {} : { 1: feedback } });
    if (!validAttempt(attempt)) throw new Error('作答记录格式无效。');
    memory.push(attempt);
    pending.set(attempt.id, { record: attempt, isNew: true });
    persist();
    return clone(attempt);
  }
  function addHint(id, level, feedback) {
    prepare(); const record = memory.find(item => item.id === id);
    if (!record) return false;
    if (record.correct || ![2, 3].includes(level) || level > Math.max(...record.hintsUsed) + 1) throw new Error('提示必须依次使用。');
    if (!record.hintsUsed.includes(level)) record.hintsUsed.push(level);
    record.feedbackByLevel[level] = clone(feedback);
    record.updatedAt = now();
    pending.set(id, { record, isNew: pending.get(id)?.isNew ?? false });
    persist();
    return true;
  }
  function clear() {
    memory = [];
    pending.clear();
    try {
      if (!storage) throw new Error('STORAGE_DISABLED');
      storage.removeItem(STORAGE_KEY); protectedData = false; warning = '';
    } catch { warning = '本页记录已清空，但无法删除浏览器中的记录；请恢复存储权限后再次清除。'; }
    emit();
  }
  return {
    list: () => clone(memory), status: () => ({ warning, persistent: Boolean(storage) && !protectedData && pending.size === 0 }),
    addAttempt, addHint, clear, reload(options) { reload(options); emit(); },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); }
  };
}

export function learningSummary(records, catalog) {
  const current = records.filter(record => catalog.some(q => q.id === record.question.id && q.version === record.question.version));
  const key = record => `${record.question.id}@${record.question.version}`;
  return { total: catalog.length, attempted: new Set(current.map(key)).size,
    solved: [...new Map(current.map(r => [key(r), r])).values()].filter(r => r.correct).length,
    wrongAttempts: records.filter(r => !r.correct).length, attempts: records.length };
}
