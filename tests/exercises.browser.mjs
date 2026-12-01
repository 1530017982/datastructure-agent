import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {mkdir, readFile} from 'node:fs/promises';
const {chromium}=await import(process.env.TEST_PLAYWRIGHT_MODULE?pathToFileURL(process.env.TEST_PLAYWRIGHT_MODULE).href:'playwright');
const child=spawn(process.execPath,['backend/src/server.js'],{cwd:fileURLToPath(new URL('../',import.meta.url)),windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,PORT:'0',HOST:'127.0.0.1',AGENT_MOCK:'false',DEEPSEEK_API_KEY:'',RATE_LIMIT:'false'}});
let browser;const passed=[];
try {
 const base=await new Promise((resolve,reject)=>{let out='';const timer=setTimeout(()=>reject(Error('server timeout')),10000);child.on('error',reject);child.stdout.on('data',b=>{out+=b;const m=out.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});});
 const health=await (await fetch(base+'/api/health')).json();assert.equal(health.modelCallsEnabled,false);
 const catalog=(await(await fetch(base+'/api/exercises')).json()).exercises;assert.equal(catalog.length,15);
 assert.ok(catalog.every(q=>!('answer'in q)&&!('hints'in q)&&!('explanation'in q)));
 async function check(body){const res=await fetch(base+'/api/exercises/check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:res.status,data:await res.json()};}
 assert.equal((await check({exerciseId:'bs-q01',answer:3})).data.correct,true);
 assert.equal((await check({exerciseId:'bs-q01',exerciseVersion:'old',answer:3})).status,409);
 assert.equal((await check({exerciseId:'bs-q01',exerciseVersion:1,answer:3})).status,400);
 assert.equal((await check({exerciseId:'bs-q04',answer:'false'})).status,400);
 assert.equal((await check({exerciseId:'bs-q04',answer:false})).data.correct,true);
 passed.push('real HTTP catalog whitelist, legacy callers, version mismatch and typed grading without a model');
 browser=await chromium.launch({channel:process.env.TEST_BROWSER_CHANNEL||'msedge',headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[],posts=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().endsWith('/api/exercises/check'))posts.push(r.postDataJSON());});
 const ready=()=>page.waitForFunction(()=>document.querySelector('#exercise-load-status').textContent.includes('已读取 15'));
 const status=text=>page.waitForFunction(text=>document.querySelector('#exercise-status').textContent.includes(text),text);
 const select=id=>page.selectOption('#exercise-select',id);
 const submit=async()=>{await page.click('#submit-exercise');await page.waitForFunction(()=>!document.querySelector('#submit-exercise').disabled);};
 // Existing grading scenarios now navigate to each independent view before interacting.
 for (const method of ['click','fill','selectOption','check']) {
   const original=page[method].bind(page);
   page[method]=async(selector,...args)=>{
     const node=page.locator(selector).first();
     if(await node.count()) {
       const name=await node.evaluate(n=>n.closest('[data-page-view]')?.dataset.pageView);
       if(name && await page.locator('body').getAttribute('data-page')!==name) {
         const link=page.locator('.nav-item[data-page-link="'+name+'"]');if(!await link.isVisible())await page.locator('#sidebar-toggle').click();
         await link.click();await page.waitForFunction(name=>document.body.dataset.page===name,name);
       }
     }
     return original(selector,...args);
   };
 }
 const key='datastructure-agent:learning:v1';
 const records=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)||'{"attempts":[]}').attempts,key);
 await page.goto(base);await ready();assert.equal(await page.locator('#next-hint-btn').isDisabled(),true);
 const before=posts.length;await submit();assert.equal(posts.length,before);assert.match(await page.locator('#exercise-status').innerText(),/整数/);
 await select('bs-q02');await page.check('input[name=answer][value=A]');await submit();
 assert.match(await page.locator('#exercise-feedback').innerText(),/提示 1/);assert.doesNotMatch(await page.locator('#exercise-feedback').innerText(),/参考答案/);
 await page.click('#next-hint-btn');await status('下一级');await page.waitForFunction(()=>document.querySelector('#exercise-feedback').textContent.includes('提示 2'));
 assert.doesNotMatch(await page.locator('#exercise-feedback').innerText(),/参考答案/);
 await page.click('#next-hint-btn');await status('完整解析');assert.match(await page.locator('#exercise-feedback').innerText(),/参考答案：B/);
 assert.equal((await records()).length,1);assert.deepEqual((await records())[0].hintsUsed,[1,2,3]);
 await page.check('input[name=answer][value=B]');await submit();assert.equal((await records()).length,2);assert.equal((await records()).at(-1).correct,true);
 assert.equal(await page.locator('#next-question-btn').isVisible(),true);
 assert.equal(await page.locator('#exercise-answer .exercise-option:has(input:checked)').evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(233, 248, 239)');
 await page.selectOption('#records-filter','pending');assert.equal(await page.locator('.learning-record').count(),0);
 await page.selectOption('#records-filter','wrong');assert.equal(await page.locator('.learning-record').count(),1);assert.match(await page.locator('.record-heading').innerText(),/已订正/);
 await page.getByRole('button',{name:'重练此题',exact:true}).click();assert.equal(await page.locator('input[name=answer]:checked').count(),0);
 passed.push('three hints are voluntary and share one record; correction, wrong/pending filters and retry');
 await select('bs-q04');await page.check('input[name=answer][value=false]');await submit();assert.equal(posts.at(-1).answer,false);
 await select('bs-q07');await page.fill('#exercise-value','0');await submit();assert.equal(posts.at(-1).answer,0);assert.match(await page.locator('#exercise-feedback').innerText(),/回答正确/);
 await select('bs-q06');await page.fill('#exercise-value','-1');await submit();assert.equal(posts.at(-1).answer,-1);assert.equal((await records()).length,5);
 await page.reload();await ready();assert.equal((await records()).length,5);assert.match(await page.locator('#learning-progress').innerText(),/最近作答答对 4 题/);
 await page.evaluate(()=>localStorage.setItem('unrelated','keep'));
 passed.push('false, zero and negative answers are typed; records/progress survive page reload');
 // A response for an obsolete selection must never appear or be saved.
 let held;await page.route('**/api/exercises/check',route=>{held=route;});
 await page.fill('#exercise-value','0');await page.click('#submit-exercise');await status('正在提交');
 await page.waitForFunction(()=>document.querySelector('#submit-exercise').disabled);while(!held)await new Promise(r=>setTimeout(r,5));
 await select('bs-q02');await held.fulfill({status:200,contentType:'application/json',body:'{"correct":false,"hint":"obsolete response"}'}).catch(()=>{});
 await page.waitForTimeout(70);assert.doesNotMatch(await page.locator('#exercise-feedback').innerText(),/obsolete/);assert.equal((await records()).length,5);
 await page.unroute('**/api/exercises/check');
 await page.click('#fillDemo');await page.click('#startBtn');await page.waitForFunction(()=>document.querySelector('#stepText').textContent.includes('第 1 步'));
 await page.check('input[name=answer][value=A]');await submit();assert.ok((await records()).at(-1).origin.runId);
 const count=(await records()).length;held=null;await page.route('**/api/exercises/check',r=>{held=r;});await page.click('#next-hint-btn');while(!held)await new Promise(r=>setTimeout(r,5));
 await page.fill('#targetInput','4');await held.fulfill({status:200,contentType:'application/json',body:'{"correct":false,"hint":"old run"}'}).catch(()=>{});await page.waitForTimeout(70);
 assert.equal((await records()).length,count);assert.deepEqual((await records()).at(-1).hintsUsed,[1]);assert.equal(await page.locator('#next-hint-btn').isDisabled(),true);
 await page.unroute('**/api/exercises/check');passed.push('selection and run changes abort stale answers/hints; historical association remains explicit');
 await page.route('**/api/exercises/check',r=>r.fulfill({status:503,contentType:'application/json',body:'{"error":{"message":"测试判分失败"}}'}));await submit();await status('测试判分失败');assert.equal((await records()).length,count);
 await page.unroute('**/api/exercises/check');await submit();assert.equal((await records()).length,count+1);
 held=null;await page.route('**/api/exercises/check',r=>{held=r;});await page.click('#next-hint-btn');while(!held)await new Promise(r=>setTimeout(r,5));
 await page.click('#clear-records-btn');await page.click('#confirm-clear-records');await held.fulfill({status:200,contentType:'application/json',body:'{"correct":false,"hint":"cleared"}'}).catch(()=>{});await page.waitForTimeout(70);
 assert.equal((await records()).length,0);assert.equal(await page.evaluate(()=>localStorage.getItem('unrelated')),'keep');await page.unroute('**/api/exercises/check');
 await page.reload();await ready();assert.equal((await records()).length,0);passed.push('HTTP failure creates no record, retry works; clear cancels requests and preserves other app data');
 // Version mismatch from the real server, not a fabricated grade.
 await page.route('**/api/exercises?*',async r=>{const data={exercises:catalog.map(q=>({...q,version:'obsolete'}))};await r.fulfill({json:data});});
 await page.click('#reload-exercises');await ready();await page.fill('#exercise-value','3');await submit();await status('版本已更新');assert.equal((await records()).length,0);await page.unroute('**/api/exercises?*');
 await page.route('**/api/exercises?*',r=>r.fulfill({json:{exercises:[]}}));await page.click('#reload-exercises');await page.waitForFunction(()=>document.querySelector('#exercise-load-status').textContent.includes('暂无题目'));assert.equal(await page.locator('#submit-exercise').isDisabled(),true);await page.unroute('**/api/exercises?*');
 await page.click('#reload-exercises');await ready();passed.push('stale question version is rejected before saving; empty catalog and reload recover');
 await page.evaluate(key=>localStorage.setItem(key,'{broken'),key);await page.reload();await ready();assert.match(await page.locator('#storage-warning').innerText(),/损坏/);
 await page.fill('#exercise-value','3');await submit();assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),'{broken');
 await page.click('#clear-records-btn');await page.click('#confirm-clear-records');
 await page.fill('#exercise-value','3');await submit();assert.equal((await records()).length,1);
 if(process.env.TEST_SCREENSHOT_DIR){await mkdir(process.env.TEST_SCREENSHOT_DIR,{recursive:true});await page.screenshot({path:process.env.TEST_SCREENSHOT_DIR+'/exercises-desktop.png',fullPage:true});}
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 if(process.env.TEST_SCREENSHOT_DIR)await page.screenshot({path:process.env.TEST_SCREENSHOT_DIR+'/exercises-mobile.png',fullPage:true});
 const denied=await browser.newPage();await denied.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('SecurityError');}}));await denied.goto(base+'/#practice');await denied.waitForFunction(()=>document.querySelector('#exercise-load-status').textContent.includes('已读取'));await denied.fill('#exercise-value','3');await denied.click('#submit-exercise');await denied.waitForFunction(()=>document.querySelectorAll('.learning-record').length===1);assert.match(await denied.locator('#storage-warning').innerText(),/当前页面有效/);await denied.close();
 assert.deepEqual(errors,[]);passed.push('corrupt storage is preserved, permission-denied storage falls back visibly; desktop/mobile have no overflow or uncaught errors');
 await page.selectOption('#exercise-chapter','1');
 assert.equal(await page.locator('#exercise-topic').inputValue(),'intro');
 assert.equal(await page.locator('#exercise-select option').count(),5);
 assert.equal(await page.locator('#exercise-scenario').isHidden(),true);
 await page.selectOption('#exercise-chapter','6');
 assert.equal(await page.locator('#exercise-topic').inputValue(),'bfs');
 assert.match(await page.locator('#exercise-scenario').innerText(),/顶点顺序 A B C D E F G/);
 await page.locator('#exercise-references summary').click();
 assert.equal(await page.locator('#exercise-references a').count(),4);
 await page.check('input[name=answer][value=A]');await submit();
 await page.click('#next-hint-btn');await status('下一级');
 await page.click('#next-hint-btn');await status('完整解析');
 assert.match(await page.locator('#exercise-feedback').innerText(),/提示 3/);
 assert.match(await page.locator('#exercise-feedback').innerText(),/解析：/);
 const saved=(await records()).at(-1);
 assert.deepEqual(saved.hintsUsed,[1,2,3]);assert.equal(saved.question.topicId,'bfs');
 await page.reload();await ready();
 await page.selectOption('#records-filter','wrong');
 await page.getByRole('button',{name:'重练此题',exact:true}).click();
 assert.equal(await page.locator('#exercise-chapter').inputValue(),'6');
 assert.equal(await page.locator('#exercise-select').inputValue(),saved.question.id);
 await page.goto(base+'/#workbench?algorithm=kmp-nextval');
 await page.click('#fillDemo');await page.click('#startBtn');
 await page.waitForFunction(()=>document.querySelector('#stepText').textContent.includes('第 1 步'));
 await page.click('#tutor-toggle');
 await page.locator('.tutor-practice').click();
 assert.equal(await page.locator('#exercise-topic').inputValue(),'kmp-nextval');
 await page.check('input[name=answer][value=A]');await submit();
 const linked=(await records()).at(-1);
 assert.equal(linked.question.topicId,'kmp-nextval');
 assert.ok(linked.origin.runId);
 passed.push('chapter filters, shared graph input, source links, third hint, cross-chapter retry and KMP variant workbench link');

 const chapterSeven = JSON.parse(await readFile(new URL('../content/exercises/chapter-7.json', import.meta.url), 'utf8'));
 const written = chapterSeven.filter(question => question.topicId === 'binary-search');
 assert.equal(written.length, 5);
 await page.selectOption('#exercise-chapter', '7');
 await select(written[0].id);
 const nextQuestion = page.getByRole('button', { name: '下一题', exact: true });
 await page.locator('#next-question-btn').waitFor({ state: 'hidden' });
 const wrongOption = written[0].options.find(option => option.id !== written[0].answer).id;
 await page.check(`input[name=answer][value="${wrongOption}"]`);
 await submit();
 assert.match(await page.locator('#exercise-feedback').innerText(), /回答不正确/);
 assert.equal(await page.locator('#next-question-btn').isHidden(), true);
 const beforeCorrect = (await records()).length;
 for (const [index, question] of written.entries()) {
   assert.equal(await page.locator('#exercise-select').inputValue(), question.id);
   await page.check(`input[name=answer][value="${question.answer}"]`);
   await submit();
   assert.match(await page.locator('#exercise-feedback').innerText(), /回答正确/);
   if (index === written.length - 1) {
     await status('已答对本组最后一道题');
     assert.equal(await page.locator('#next-question-btn').isHidden(), true);
     assert.equal(await page.locator('#exercise-select').inputValue(), question.id);
   } else {
     const requestsBeforeNext = posts.length;
     await nextQuestion.click();
     assert.equal(await page.locator('#exercise-topic').inputValue(), 'binary-search');
     assert.equal(await page.locator('input[name=answer]:checked').count(), 0);
     assert.equal(await page.locator('#exercise-feedback').innerText(), '');
     assert.equal(await page.locator('#exercise-prompt').evaluate(node => document.activeElement === node), true);
     assert.equal(await page.locator('#next-question-btn').isHidden(), true);
     assert.equal(posts.length, requestsBeforeNext);
   }
 }
 assert.deepEqual((await records()).slice(beforeCorrect).map(attempt => [attempt.question.id, attempt.correct]), written.map(question => [question.id, true]));
 passed.push('correct answers advance through five written questions in the same topic and stop at the last one');

 await select('bs-q01');
 await page.fill('#exercise-value', '3');
 await submit();
 assert.equal(await page.locator('#exercise-value').evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(233, 248, 239)');
 await nextQuestion.click();
 assert.equal(await page.locator('#exercise-select').inputValue(), 'bs-q02');
 assert.equal(await page.locator('#exercise-answer[data-correct]').count(), 0);
 assert.equal(await page.locator('#next-question-btn').isHidden(), true);

 const bubbleQuestions = JSON.parse(await readFile(new URL('../content/exercises/bubble-sort.json', import.meta.url), 'utf8'));
 await page.selectOption('#exercise-chapter', '8');
 assert.equal(await page.locator('#exercise-topic').inputValue(), 'bubble-sort');
 assert.equal(bubbleQuestions.length, 10);
 for (const [index, question] of bubbleQuestions.entries()) {
   assert.equal(await page.locator('#exercise-select').inputValue(), question.id);
   if (question.type === 'value') await page.fill('#exercise-value', String(question.answer));
   else await page.check(`input[name=answer][value="${question.answer}"]`);
   await submit();
   assert.match(await page.locator('#exercise-feedback').innerText(), /回答正确/);
   if (index < bubbleQuestions.length - 1) await nextQuestion.click();
 }
 await status('已答对本组最后一道题');
 assert.equal(await page.locator('#next-question-btn').isHidden(), true);
 assert.equal(await page.locator('#exercise-select').inputValue(), bubbleQuestions.at(-1).id);
 passed.push('correct numeric answers and the original bubble-sort exercises advance in their own group');

 await page.selectOption('#exercise-chapter', '1');
 const introQuestions = JSON.parse(await readFile(new URL('../content/exercises/chapter-1.json', import.meta.url), 'utf8'));
 assert.equal(await page.locator('#exercise-select').inputValue(), introQuestions[0].id);
 await page.check(`input[name=answer][value="${introQuestions[0].answer}"]`);
 await submit();
 await nextQuestion.click();
 assert.equal(await page.locator('#exercise-select').inputValue(), introQuestions[1].id);
 passed.push('chapter one continues within its five written questions');

 const sharedContext = await browser.newContext();
 try {
   const local = await sharedContext.newPage();
   const remote = await sharedContext.newPage();
   await local.addInitScript(key => {
     const setItem = Storage.prototype.setItem;
     window.failRecordWrite = true;
     Storage.prototype.setItem = function (name, value) {
       if (name === key && window.failRecordWrite) throw new DOMException('测试写入失败', 'QuotaExceededError');
       setItem.call(this, name, value);
     };
   }, key);
   const answer = async (tab, value) => {
     await tab.fill('#exercise-value', value);
     await tab.click('#submit-exercise');
     await tab.waitForFunction(() => !document.querySelector('#submit-exercise').disabled);
   };
   const countRecords = (tab, count) => tab.waitForFunction(count => document.querySelectorAll('.learning-record').length === count, count);
   const diskRecords = tab => tab.evaluate(key => JSON.parse(localStorage.getItem(key) || '{"attempts":[]}').attempts, key);
   await local.goto(base + '/#practice');
   await remote.goto(base + '/#practice');
   await answer(local, '0');
   assert.equal((await diskRecords(local)).length, 0);
   await answer(remote, '3');
   await countRecords(local, 2);
   assert.match(await local.locator('#storage-warning').textContent(), /写入失败/);

   await local.evaluate(() => { window.failRecordWrite = false; });
   await answer(local, '2');
   assert.deepEqual((await diskRecords(local)).map(record => record.answer), [0, 3, 2]);
   await countRecords(remote, 3);
   assert.equal(await local.locator('#storage-warning').textContent(), '');

   await local.evaluate(() => { window.failRecordWrite = true; });
   await answer(local, '1');
   await countRecords(local, 4);
   await remote.evaluate(key => localStorage.removeItem(key), key);
   await countRecords(local, 0);
   assert.equal(await local.locator('#storage-warning').textContent(), '');
 } finally {
   await sharedContext.close();
 }
 passed.push('storage events preserve unsaved attempts across other tabs’ writes and respect an explicit clear');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:passed.length,checks:passed},null,2));
} finally {await browser?.close();child.kill();if(child.exitCode===null)await once(child,'exit');}
