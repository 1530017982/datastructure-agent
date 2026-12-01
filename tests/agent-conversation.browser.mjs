import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath,pathToFileURL} from 'node:url';
const {chromium}=await import(process.env.TEST_PLAYWRIGHT_MODULE?pathToFileURL(process.env.TEST_PLAYWRIGHT_MODULE).href:'playwright');
const child=spawn(process.execPath,['backend/src/server.js'],{cwd:fileURLToPath(new URL('../',import.meta.url)),windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,PORT:'0',HOST:'127.0.0.1',AGENT_MOCK:'true',DEEPSEEK_API_KEY:'',RATE_LIMIT:'false'}});
let browser;
try{
 const base=await new Promise((resolve,reject)=>{let out='';const timer=setTimeout(()=>reject(Error('server timeout')),10000);child.on('error',reject);child.stdout.on('data',b=>{out+=b;const m=out.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});});
 browser=await chromium.launch({
   channel:process.env.TEST_BROWSER_CHANNEL||'msedge', headless:true,
   args:['--no-proxy-server','--host-resolver-rules=MAP learning.test 127.0.0.1'],
 });
 const page=await browser.newPage({viewport:{width:1440,height:1050}}),errors=[],requests=[],responses=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.url().endsWith('/api/agent/explain'))requests.push(r.postDataJSON());});
 await page.goto(base);await page.click('#fillDemo');if(await page.locator('#tutor-window').isVisible())await page.click('#tutor-close');await page.click('#startBtn');await page.waitForFunction(()=>document.querySelector('#stepText').textContent.includes('第 1 步'));
 await page.click('#nextBtn');await page.click('#nextBtn');
 await page.click('#tutor-toggle');
 await page.fill('#question-input','为什么是到7不是到5');
 // IME candidate confirmation must not submit or suppress the character being committed.
 const composing=await page.locator('#question-input').evaluate(node=>{const event=new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true});node.dispatchEvent(event);return event.defaultPrevented;});assert.equal(composing,false);assert.equal(requests.length,0);
 const legacyComposition=await page.locator('#question-input').evaluate(node=>{const event=new KeyboardEvent('keydown',{key:'Enter',keyCode:229,bubbles:true,cancelable:true});node.dispatchEvent(event);return event.defaultPrevented;});assert.equal(legacyComposition,false);assert.equal(requests.length,0);
 const groundedResponse=page.waitForResponse(r=>r.url().endsWith('/api/agent/explain'));
 await page.click('#send-btn');const grounded=await(await groundedResponse).json();
 await page.waitForFunction(()=>!document.querySelector('#send-btn').disabled);
 assert.equal(grounded.retrieval.status,'disabled');assert.deepEqual(grounded.sourceRefs,[]);
 assert.ok(!grounded.answer.includes('没有找到'));await page.click('#resetBtn');
 const ask=async question=>{if(!await page.locator('#tutor-window').isVisible())await page.click('#tutor-toggle');await page.fill('#question-input',question);const waiting=page.waitForResponse(r=>r.url().endsWith('/api/agent/explain'));await page.click('#send-btn');responses.push(await(await waiting).json());await page.waitForFunction(()=>!document.querySelector('#send-btn').disabled);};
 await ask('为什么必须有序？');const first=requests.at(-1);assert.ok(first.conversationId);assert.ok(first.turnId);
 await page.click('#nextBtn');await ask('能再讲详细一点吗？');
 assert.equal(requests.at(-1).conversationId,first.conversationId);assert.notEqual(requests.at(-1).turnId,first.turnId);assert.equal(requests.at(-1).stepIndex,1);
 assert.equal(responses.at(-1).retrieval.status,'disabled');assert.equal(responses.at(-1).stepRefs[0].mid,2);
 assert.deepEqual(responses.at(-1).sourceRefs,[]);assert.ok(!('history' in requests.at(-1)));
 assert.ok(!responses.at(-1).answer.includes('📖'));assert.ok(!(await page.locator('.message.assistant').last().innerText()).includes('依据：'));
 await page.click('#tutor-close');await page.click('#tutor-toggle');await ask('换个说法');assert.equal(responses.at(-1).retrieval.status,'disabled');
 let firstFailure=true;await page.route('**/api/agent/explain',route=>{if(firstFailure){firstFailure=false;return route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({error:{message:'测试失败'}})});}return route.continue();});
 await ask('为什么中点向下取整');const failure=requests.at(-1);await page.click('#retry-btn');await page.waitForFunction(()=>!document.querySelector('#send-btn').disabled);assert.deepEqual(requests.at(-1),failure);
 await page.unroute('**/api/agent/explain');
 const oldId=requests.at(-1).conversationId;await page.fill('#targetInput','9');if(await page.locator('#tutor-window').isVisible())await page.click('#tutor-close');await page.click('#startBtn');await page.waitForFunction(()=>document.querySelector('#stepText').textContent.includes('第 1 步'));await ask('能再讲详细一点吗？');
 assert.notEqual(requests.at(-1).conversationId,oldId);assert.equal(responses.at(-1).retrieval.status,'disabled');
 // A late answer for the invalidated run cannot appear or seed the new conversation.
 let held;await page.route('**/api/agent/explain',route=>{held=route;});await page.fill('#question-input','为什么必须有序');await page.click('#send-btn');while(!held)await new Promise(r=>setTimeout(r,5));
 await page.fill('#targetInput','7');await held.fulfill({status:200,contentType:'application/json',body:JSON.stringify({answer:'不该出现的旧回答'})}).catch(()=>{});await page.waitForTimeout(50);
 assert.equal(await page.getByText('不该出现的旧回答',{exact:true}).count(),0);assert.equal(await page.locator('#send-btn').isDisabled(),true);
 await page.unroute('**/api/agent/explain');
 await page.goto(base + '/#workbench?algorithm=quick-sort');
 if (await page.locator('#tutor-window').isVisible()) await page.click('#tutor-close');
 await page.fill('#arrInput', '4, 2, 7, 1, 5');
 await page.click('#startBtn');
 const timeline = page.locator('[data-tl-ruler]');
 const questionBox = page.locator('#question-input');
 await page.waitForFunction(() => Number(document.querySelector('[data-tl-ruler]')?.getAttribute('aria-valuemax')) > 1);
 assert.match(await questionBox.getAttribute('placeholder'), /算法从哪里开始/);
 await timeline.press('ArrowRight');
 assert.match(await questionBox.getAttribute('placeholder'), /枢轴/);
 await page.click('#tutor-toggle');
 await page.fill('#question-input', '保留这条草稿');
 await page.click('#tutor-close');
 await timeline.press('End');
 assert.match(await questionBox.getAttribute('placeholder'), /运行结束/);
 await timeline.press('Home');
 assert.match(await questionBox.getAttribute('placeholder'), /算法从哪里开始/);
 assert.equal(await questionBox.inputValue(), '保留这条草稿');

 const sharedOrigin = base.replace('127.0.0.1', 'learning.test');
 await page.goto(sharedOrigin + '/#workbench?algorithm=binary-search');
 assert.deepEqual(await page.evaluate(() => [isSecureContext, typeof crypto.randomUUID, typeof crypto.getRandomValues]),
   [false, 'undefined', 'function']);
 await page.click('#fillDemo');
 await page.click('#startBtn');
 await page.waitForFunction(() => document.querySelector('#stepText').textContent.includes('第 1 步'));
 await ask('为什么先看中间元素？');
 const sharedFirst = requests.at(-1);
 const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
 assert.match(sharedFirst.conversationId, uuid);
 assert.match(sharedFirst.turnId, uuid);
 assert.equal(typeof responses.at(-1).answer, 'string');
 await ask('能再讲详细一点吗？');
 assert.equal(requests.at(-1).conversationId, sharedFirst.conversationId);
 assert.notEqual(requests.at(-1).turnId, sharedFirst.turnId);
 assert.equal(typeof responses.at(-1).answer, 'string');

 await page.goto(sharedOrigin + '/#practice');
 await page.locator('#exercise-value').fill('3');
 await page.click('#submit-exercise');
 await page.waitForFunction(() => document.querySelector('#exercise-feedback').textContent.includes('回答正确'));
 await page.reload();
 await page.waitForFunction(() => document.querySelectorAll('.learning-record').length === 1);
 const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('datastructure-agent:learning:v1')).attempts[0]);
 assert.equal(stored.correct, true);
 assert.match(stored.id, uuid);
 assert.deepEqual(errors,[]);
 console.log('Browser passed: conversation, retry, quick-sort prompts, and ordinary HTTP chat and practice storage.');
}finally{await browser?.close();child.kill();if(child.exitCode===null)await once(child,'exit');}
