import { requestJSON } from '../../services/api.js';
import { createRecordStore, STORAGE_KEY } from '../records/store.js';
import { createRecordsPanel } from '../records/panel.js';
import { publicQuestion, parseAnswer, gradeFeedback, answerText, contextText, exerciseText } from './model.js';
import { exerciseChapters, exerciseTopic, exerciseTopicForRun } from './catalog.js';
import { examReferences } from './exam-references.js';

export function createExercises(container, { onBeforeAnswer = () => {}, store = createRecordStore(), recordsContainer = null, onPracticeRequested = () => {}, onTopicChanged = () => {} } = {}) {
  container.innerHTML = `<div class="learning-layout${recordsContainer ? ' exercise-layout-only' : ''}"><div class="exercise-practice">
    <div class="exercise-filters">
      <label for="exercise-chapter">选择章节<select id="exercise-chapter"></select></label>
      <label for="exercise-topic">选择专题<select id="exercise-topic"></select></label>
    </div>
    <p id="exercise-load-status" role="status">正在读取题库…</p><button id="reload-exercises" class="secondary" type="button">刷新题库</button>
    <form id="exercise-form"><label for="exercise-select">选择题目<select id="exercise-select" disabled></select></label>
    <p id="exercise-version" class="learning-note"></p><h4 id="exercise-prompt" tabindex="-1"></h4><p id="exercise-scenario" class="exercise-scenario" hidden></p>
    <fieldset id="exercise-answer" disabled><legend>你的答案</legend></fieldset>
    <div class="exercise-actions">
      <button id="submit-exercise" type="submit" disabled>提交答案</button>
      <button id="next-hint-btn" class="secondary" type="button" disabled>提示 2：理解规则</button>
      <button id="next-question-btn" class="secondary" type="button" hidden>下一题</button>
    </div></form>
    <p id="exercise-status" role="status" aria-live="polite"></p><div id="exercise-feedback" aria-live="polite"></div>
    <details class="exercise-references" id="exercise-references" hidden><summary>本章相关 408 真题出处</summary><ul id="exercise-references-list"></ul></details>
    </div>${recordsContainer ? '' : '<div id="records-mount"></div>'}</div>`;
  const $ = id => container.querySelector('#' + id);
  const lifetime = new AbortController(); let catalog = [], selected = null, context = null, attempt = null;
  let controller = null, loadController = null, generation = 0, loadGeneration = 0, busy = false, alive = true, loaded = false;
  const listen = (node, type, fn) => node.addEventListener(type, fn, { signal: lifetime.signal });
  const records = createRecordsPanel(recordsContainer || $('records-mount'), { store, onRetry(id, old) {
    const question = catalog.find(item => item.id === id);
    if (!question) return;
    setTopic(question.topicId, id);
    if (old) $('exercise-status').textContent = '已载入当前版本；旧版本作答仅作回顾。';
    onPracticeRequested(); $('exercise-select').focus();
  }, onClear() { cancel('作答记录已清除；需要提示时请重新提交答案。'); } });

  function nextQuestionInGroup() {
    if (!selected) return;
    const written = selected.context.kind === 'written';
    const group = catalog.filter(question => question.topicId === selected.topicId && (question.context.kind === 'written') === written);
    return group[group.indexOf(selected) + 1];
  }

  function controls() {
    $('exercise-answer').disabled = busy || !selected;
    $('exercise-answer').toggleAttribute('data-correct', !busy && attempt?.correct === true);
    $('submit-exercise').disabled = busy || !selected;
    $('submit-exercise').textContent = busy ? '正在判分…' : '提交答案';
    const level = attempt?.level || 1;
    $('next-hint-btn').disabled = busy || !attempt || attempt.correct || level >= 3;
    $('next-hint-btn').textContent = level >= 2 ? '提示 3：查看完整解析' : '提示 2：理解规则';
    $('next-question-btn').hidden = busy || !attempt?.correct || !nextQuestionInGroup();
    $('exercise-form').setAttribute('aria-busy', String(busy));
  }
  function cancel(message = '') {
    generation++; controller?.abort(); controller = null; busy = false; attempt = null;
    $('exercise-feedback').replaceChildren(); $('exercise-status').textContent = message; controls();
  }
  function append(tag, text, parent = $('exercise-feedback')) { const node = document.createElement(tag); node.textContent = text; parent.append(node); return node; }
  function selectQuestion() {
    cancel(); selected = catalog.find(question => question.id === $('exercise-select').value) || null;
    const field = $('exercise-answer'); field.replaceChildren(); append('legend', '你的答案', field);
    if (!selected) {
      $('exercise-prompt').textContent = '';
      $('exercise-scenario').textContent = '';
      $('exercise-scenario').hidden = true;
      $('exercise-version').textContent = '';
      controls();
      return;
    }
    $('exercise-prompt').textContent = exerciseText(selected.prompt, selected);
    const scenario = contextText(selected.context, selected.topicId);
    $('exercise-scenario').textContent = scenario;
    $('exercise-scenario').hidden = !scenario;
    $('exercise-version').textContent = selected.context.kind === 'written' ? selected.context.title : '固定过程题';
    if (selected.type === 'value') {
      const label = append('label', '整数答案', field); label.htmlFor = 'exercise-value';
      const input = document.createElement('input'); input.id = 'exercise-value'; input.name = 'answer'; input.type = 'text'; input.inputMode = 'numeric'; input.autocomplete = 'off'; label.append(input);
    } else {
      const options = selected.type === 'judgement' ? [{ id: 'true', text: '正确' }, { id: 'false', text: '错误' }] : selected.options;
      for (const option of options) {
        const label = document.createElement('label'); label.className = 'exercise-option';
        const input = document.createElement('input'); input.type = 'radio'; input.name = 'answer'; input.value = option.id;
        label.append(input, document.createTextNode((selected.type === 'choice' ? option.id + ' · ' : '') + exerciseText(option.text, selected))); field.append(label);
      }
    }
    controls();
  }
  function showTopic(questionId) {
    const topic = $('exercise-topic').value;
    const questions = catalog.filter(question => question.topicId === topic);
    const picker = $('exercise-select');
    picker.replaceChildren();
    for (const [i, question] of questions.entries()) {
      const option = document.createElement('option');
      option.value = question.id;
      option.textContent = `${i + 1}. ${question.context.title ?? exerciseText(question.prompt, question)}`;
      picker.append(option);
    }
    if (questions.some(question => question.id === questionId)) picker.value = questionId;
    picker.disabled = !questions.length;
    selectQuestion();
    $('exercise-load-status').textContent = questions.length
      ? `已读取 ${questions.length} 道题。答错后可逐级查看提示和解析。` : '当前专题暂无题目。';
  }
  function showReferences(chapter) {
    const references = examReferences[chapter];
    const list = $('exercise-references-list');
    list.replaceChildren();
    for (const source of references) {
      const item = append('li', `${source.name} · ${source.topic} `, list);
      const link = append('a', `试卷第 ${source.page} 页`, item);
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    $('exercise-references').hidden = !references.length;
    $('exercise-references').open = false;
  }
  function setTopic(topic, questionId) {
    const info = exerciseTopic(topic);
    if (!info) return;
    const { title, chapter } = info;
    const chapterPicker = $('exercise-chapter'), topicPicker = $('exercise-topic');
    if (topicPicker.options.length === 0 || !Array.from(topicPicker.options).some(option => option.value === topic)) {
      topicPicker.replaceChildren(...chapter.topics.map(([id, label]) => new Option(label, id)));
      showReferences(chapter.chapter);
    }
    chapterPicker.value = String(chapter.chapter);
    topicPicker.value = topic;
    if (loaded) showTopic(questionId);
    onTopicChanged(topic, title);
  }
  async function load() {
    const ticket = ++loadGeneration; loadController?.abort(); loadController = new AbortController();
    loaded = false; cancel(); selected = null; catalog = []; records.setCatalog(catalog); controls(); $('exercise-select').disabled = true;
    $('exercise-prompt').textContent = ''; $('exercise-scenario').textContent = ''; $('exercise-scenario').hidden = true; $('exercise-version').textContent = '';
    $('exercise-answer').replaceChildren(); $('exercise-select').replaceChildren(); $('exercise-load-status').textContent = '正在读取题库…';
    try {
      const data = await requestJSON('/api/exercises?topicId=all', { signal: loadController.signal });
      if (!alive || ticket !== loadGeneration) return;
      if (!Array.isArray(data.exercises)) throw new Error('题库响应格式不正确。');
      catalog = data.exercises.map(publicQuestion);
      if (new Set(catalog.map(q => q.id)).size !== catalog.length) throw new Error('题库包含重复题号。');
      loaded = true; records.setCatalog(catalog); showTopic();
    } catch (error) {
      if (!alive || ticket !== loadGeneration || error.name === 'AbortError') return;
      catalog = []; selected = null; records.setCatalog(catalog); controls(); $('exercise-load-status').textContent = `题库读取失败：${error.message} 可点击刷新重试。`;
    }
  }
  function showFeedback(result, level, question, origin) {
    $('exercise-feedback').replaceChildren();
    append('p', origin ? `本次作答附带工作台第 ${origin.stepIndex + 1} 步的关联；判分使用上方固定题目情境。` : '本次为独立练习，判分使用上方固定题目情境。').className = 'learning-note';
    if (result.correct) append('p', '回答正确。').className = 'exercise-correct';
    else {
      append('p', '回答不正确。').className = 'exercise-incorrect';
      if (level < 3) append('p', `提示 ${level}：${exerciseText(result.hint, question)}`);
      else {
        append('p', `参考答案：${answerText(question, result.correctAnswer)}`);
        append('p', exerciseText(result.explanation, question)).className = 'exercise-multiline';
      }
    }
  }
  async function submit(level) {
    if (busy || !selected) return;
    let answer;
    try { answer = level === 1 ? parseAnswer(selected, selected.type === 'value' ? $('exercise-value').value : container.querySelector('input[name="answer"]:checked')?.value) : attempt?.answer; }
    catch (error) { $('exercise-status').textContent = error.message; return; }
    if (level > 1 && (!attempt || attempt.correct || level !== attempt.level + 1)) return;
    onBeforeAnswer();
    const question = selected, previous = attempt, ticket = ++generation;
    const origin = exerciseTopicForRun(context) === question.topicId
      ? { runId: context.runId, stepIndex: context.stepIndex, sourceVersion: context.sourceVersion } : null;
    controller = new AbortController(); busy = true; controls(); $('exercise-status').textContent = '正在提交给程序判分…';
    try {
      const data = await requestJSON('/api/exercises/check', { signal: controller.signal, body: { exerciseId: question.id, exerciseVersion: question.version, answer, hintLevel: level } });
      if (!alive || ticket !== generation) return;
      const result = gradeFeedback(data, level);
      if (level > 1 && result.correct) throw new Error('判分结果与上次不一致，请刷新题库后重新作答。');
      const linked = level > 1 ? previous.origin : origin;
      showFeedback(result, level, question, linked);
      if (level === 1) {
        const saved = store.addAttempt({ question, answer, correct: result.correct, feedback: result, origin: linked });
        attempt = { id: saved.id, answer, correct: result.correct, level: 1, origin: linked };
      } else {
        if (!store.addHint(previous.id, level, result)) { attempt = null; throw new Error('原作答记录已被清除，请重新提交答案。'); }
        attempt = { ...previous, level };
      }
      if (result.correct) {
        $('exercise-status').textContent = nextQuestionInGroup()
          ? '已完成程序判分，结果已加入本机学习记录。' : '已答对本组最后一道题。';
      } else {
        $('exercise-status').textContent = level < 3 ? '可以修改答案重试，或继续查看下一级提示。' : '已展示完整解析，可重新作答或手动选择其他题目。';
      }
    } catch (error) {
      if (!alive || ticket !== generation || error.name === 'AbortError') return;
      $('exercise-status').textContent = `提交失败：${error.message}`;
    } finally { if (alive && ticket === generation) { busy = false; controller = null; controls(); } }
  }
  listen($('exercise-form'), 'submit', event => { event.preventDefault(); submit(1); });
  listen($('next-hint-btn'), 'click', () => { if (attempt) submit(attempt.level + 1); });
  listen($('next-question-btn'), 'click', () => {
    if (busy || !attempt?.correct) return;
    const next = nextQuestionInGroup();
    if (!next) return;
    $('exercise-select').value = next.id;
    selectQuestion();
    $('exercise-prompt').focus();
  });
  listen($('exercise-chapter'), 'change', () => {
    const chapter = exerciseChapters.find(item => String(item.chapter) === $('exercise-chapter').value);
    setTopic(chapter.topics[0][0]);
  });
  listen($('exercise-topic'), 'change', () => setTopic($('exercise-topic').value));
  listen($('exercise-select'), 'change', selectQuestion); listen($('reload-exercises'), 'click', load);
  listen($('exercise-answer'), 'input', () => { if (attempt) cancel('答案已修改，请重新提交。'); });
  window.addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    cancel('本机记录已在其他页面更新，请重新提交答案。');
    store.reload({ cleared: event.newValue === null });
  }, { signal: lifetime.signal });
  $('exercise-chapter').replaceChildren(...exerciseChapters.map(({ title, chapter }) => new Option(title, String(chapter))));
  setTopic('binary-search');
  load();
  return { setTopic, setContext(next) {
    const changed = (context?.runId ?? null) !== (next?.runId ?? null);
    context = next;
    if (changed) cancel('工作台运行已更改。练习仍使用题目自己的固定情境；请重新提交答案。');
  }, destroy() { alive = false; generation++; loadGeneration++; controller?.abort(); loadController?.abort(); lifetime.abort(); records.destroy(); container.replaceChildren(); } };
}
