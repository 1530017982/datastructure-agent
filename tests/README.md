# 测试与验收

保留的脚本用于08独立验收及后续修复回归；根目录npm run check仅检查JS语法和JSON可解析性，不代替业务测试。生产启动无需第三方依赖，浏览器测试单独需要Playwright及可用浏览器。

## 日常命令

在仓库根目录执行：

```powershell
npm run check
npm test
npm run test:backend
npm run check:content
```

| 文件 | 用途及保留理由 |
|---|---|
| backend-acceptance.mjs | 共 27 组。覆盖人工预期、882 组输入的轨迹不变量、源码映射、真实 HTTP、310 道题的公开目录、290 道分章自拟题的判分及三级提示、过期和进程关闭。失败时返回非零退出码 |
| playback-seek.test.mjs | 时间轴停止原计时器、复用原快照、只广播一次、非法跳步和销毁隔离 |
| workbench-input.test.mjs | 输入边界及完整run/源码映射校验 |
| bubble-sort-learning.test.mjs | 冒泡排序人工预期、问答快照与十道练习题格式 |
| custom-code.test.mjs | 本机请求限制、受限语法、实际 C/C++ 编译、数组写入及运行错误 |
| deployment.test.mjs | 运行缓存的条数和体积淘汰，以及自定义代码接口在本机和共享监听配置下的开关 |
| agent-conversation.test.mjs | 十轮/字符/TTL/容量上限、运行/来源隔离、幂等/并发、直接追问与prompt真实状态、空输出处理 |
| agent-explain.test.mjs | 真实步骤/来源、三档提示、请求限制及缺配置处理 |
| agent-provider.test.mjs | 超时、用量、来源限流、预算持久预留 |
| agent-real-mode.test.mjs | 本地模型桩下的直接模型调用、失败、预算、完整页面上下文及知识库故障隔离 |
| knowledge-retrieval.test.mjs | 问题匹配、空匹配、来源、排名、HTTP与prompt |
| exercises-records.test.mjs | 题型、版本进度、提示、存储恢复/损坏/配额及清除 |
| agent-*-prompts.test.mjs | 核对排序、查找、线性表、栈与矩阵等步骤提示和实际变量对应 |
| sorting-highlights.test.mjs | 核对排序回放的比较、写入、已就位区间及其解释 |
| fixtures/deepseek-fetch.mjs | Agent真实模式测试使用的本地桩，不是生产模型或效果证据 |
| *.browser.mjs | 正式入口、动画/代码/变量、聊天、三级提示、错题记录、旧请求隔离及手机布局 |

`npm test` 运行 `tests/` 下的 `.test.mjs`。本轮本地通过 296 项自动化测试及 27 组后端检查。并行编译负载较高时可用 `node --test --test-concurrency=2 tests/*.test.mjs` 降低并发。`npm run check:content` 验证首批二分查找资料，分章题库由 `npm run test:backend` 验证。缺少 Windows 工具链时，实际编译用例按各脚本条件跳过。后端验收可用 `TEST_REPORT_PATH` 将输出保存到 `artifacts/local/`。

## 浏览器检查

本机已有Playwright及Edge时执行：

```powershell
# 模块不在默认搜索路径时，TEST_PLAYWRIGHT_MODULE设置为已安装Playwright入口的绝对路径
node tests/workbench.browser.mjs
node tests/agent-chat.browser.mjs
node tests/agent-conversation.browser.mjs
node tests/exercises.browser.mjs
node tests/visualization-window.browser.mjs
node tests/a-workbench.browser.mjs
node tests/bfs-workbench.browser.mjs
node tests/union-find-workbench.browser.mjs
node tests/c-workbench.browser.mjs
node tests/final-c-preview.browser.mjs
node tests/d-workbench.browser.mjs
node tests/g-workbench.browser.mjs
node tests/level-order-workbench.browser.mjs
node tests/e-workbench.browser.mjs
node tests/f-workbench.browser.mjs
node tests/workbench-layout.browser.mjs
node tests/workbench-explanation.browser.mjs
node tests/learning-pages.browser.mjs
```

本轮 18 个 Edge 浏览器测试脚本均通过。分页面检查覆盖五页导航、71 个笔记入口、57 个内置工作台入口的笔记跳转、前进后退与窄屏布局。练习检查覆盖章节筛选、三级提示、跨章重练、题目版本和刷新后的记录。动画窗口检查覆盖二分查找新旧视图、冒泡排序交换和回退及步骤问答。工作台布局检查核对自定义菜单项和旧链接回退，保留的自定义编辑器浏览器用例随功能开关启用。

`workbench-explanation.browser.mjs` 逐项检查 57 个内置入口的「本步解释」、单步和首末步源码可见性，并测试末步结果标色。`visualization-window.browser.mjs` 核对代码面板双向平滑滚动、快速切步和系统减少动态效果设置。`f-workbench.browser.mjs` 核对 KMP 两种模式的长串跟随和回退，`union-find-workbench.browser.mjs` 核对第五章入口和父指针森林。`agent-conversation.browser.mjs` 也在普通 HTTP 地址验证连续追问和练习记录刷新后读回。

布局检查覆盖侧栏、330px源码/四变量、白底、自适应同排时间轴、浮窗保留草稿/回答/步骤归属、知识卡及320px适配。恢复窗口检查覆盖真实run、时间轴/源码及05/07同步、平移缩放、窗口拖动/全屏/销毁、100项取景与手机布局；截图输出包括工作区、全屏和手机视口。

默认使用msedge渠道；TEST_BROWSER_CHANNEL可切换本机渠道。TEST_SCREENSHOT_DIR可指定工作台/练习截图输出目录。脚本自动启动本地临时端口服务并回收进程；Agent只用显式Mock或本地桩，不访问付费模型。07练习脚本以无Key、关闭Mock的真实程序接口验证独立可用性。

## 证据和边界

截图、网络记录和历史输出集中在[docs/architecture/evidence](../docs/architecture/evidence/)，说明见各日期的architecture检查文档。原根目录pr10-full-results.json已原样归档到[evidence/backend-pr10/results.json](../docs/architecture/evidence/backend-pr10/results.json)，旧提交元数据不代表当前状态。新生成结果保存artifacts/local/并由Git忽略。

空unit/integration/acceptance/evidence目录的占位README已合并到本说明；新增真实测试直接放tests/，按后缀区分，确有数量需要时再拆目录。08的人工独立预期、真实模型三案例、学生试用仍需本人提供；现有脚本通过不等于这些任务完成。不要将敏感材料、伪造出处或模型效果写入证据。
