# 看懂每一步

面向 408 数据结构学习的可视化工作台。从八章笔记进入对应算法，输入数据后沿时间轴逐步查看动画、源码高亮和变量。遇到看不懂的步骤可以「问一步」，也可以按章节练习，并在「错题与记录」重做题目。

## 现在能做什么

| 功能 | 当前支持 |
| --- | --- |
| 查找 | 二分查找、顺序查找、分块查找。使用数组柱状图展示比较位置、块边界和命中结果。 |
| 比较排序 | 冒泡、直接插入、折半插入、希尔、快速、简单选择、堆、归并排序。播放时同步更新数组、变量和代码高亮。 |
| 图算法 | BFS、DFS、Prim、Kruskal、Dijkstra、Floyd 和拓扑排序。使用 Plus 动画展示顶点、边权、当前步骤及 Floyd 距离矩阵。 |
| 字符串、栈与 DAG | F 包七项，回放括号栈、表达式转换与求值、串匹配、表达式依赖和关键活动。KMP 支持 `next` 和 `nextval`，长串视图会平滑跟随当前比较位置。 |
| 归并与多路查找树 | 最佳归并树、多路平衡归并、置换选择、B 树、B+ 树。回放时可查看归并森林、缓冲区或多路树的动画及逐步状态表。 |
| 并查集与树 | 并查集、AVL 树、红黑树，以及 G 包的四种二叉树遍历、二叉树重建、线索化、树与森林转换及遍历、哈夫曼编码、二叉排序树。使用 Plus 动画查看并查集父指针森林、树的结构变化、线索、递归栈、队列、码字或查找路径，下方可查看状态表。 |
| 线性表、矩阵与非比较排序 | E 包九项，回放顺序表搬移、链表走针与改链、稀疏矩阵转置、基数排序分桶和计数排序。 |
| 哈希 | 线性探测、平方探测、双散列、拉链法，回放槽位探测、桶链比较及查询结果。 |
| 课程目录与笔记 | 八章笔记、71 个目录入口。各章提供小节定位和带注释的 C/C++ 示例，57 个内置工作台入口都可从对应笔记打开。 |
| 步骤辅导 | 动画上方的「本步解释」随步骤更新。「问一步」支持三级提示和同次运行内的连续追问，真实模型需本地配置。 |
| 过程练习与错题 | 八章共 310 道题，覆盖 58 个专题。题库由 290 道分章自拟题和 20 道原有过程题组成。程序判分，支持三级提示和错题重练，最近 200 次作答保存在当前浏览器。 |

工作台接入 56 项内置算法，包含 A–G 包的 54 项及原有的二分查找、冒泡排序。KMP 的 `next` 与 `nextval` 在界面上分设入口，因此共有 57 个入口。 [最终进度表](docs/team/final/progress.md) · [各模块当前状态](docs/architecture/current-status.md)

算法菜单按章节分组。打开「选择算法」并选中章节，即可展开子菜单。运行后可播放、单步回看，或拖动时间轴定位。代码框会随步骤平滑滚动，让高亮行尽量居中。数组和图视图支持 Ctrl 加滚轮缩放，宽结构和状态表可在视口内滚动。

A 包排序主图使用 Plus 帧适配器，堆树和归并临时区直接使用 Plus SVG 舞台。B、C、E、F、G 与 D 包的平衡树和哈希直接使用 Plus SVG 舞台。二分、顺序和分块查找沿用原数组视图。运行接口见 [API 约定](docs/architecture/api-contract.md)。

## 本地运行

使用 Node.js 22.9 或更高版本。在 PowerShell 中克隆并启动项目。

```powershell
git clone https://github.com/tw1l1ghtcc/datastructure-agent.git
Set-Location datastructure-agent
npm.cmd start
```

服务启动后，打开本机工作台，选择算法并点「填入示例」。内置算法、笔记和程序判分启动后即可使用。3000 端口已占用时，在启动前执行 `$env:PORT = '3001'`。 [本地工作台](http://127.0.0.1:3000/#workbench) · [备用端口](http://127.0.0.1:3001/#workbench)

| 试用入口 | 输入和预期结果 |
| --- | --- |
| 二分查找 | 输入 `1,3,5,7,9`，目标 `7`，命中下标 `3`。 |
| 分块查找 | 输入 `3,1,5; 9,7,11`，目标 `7`。分号分隔块，逗号分隔元素，命中展开数组的下标 `4`。 |
| 比较排序 | 在第八章选择直接插入、折半插入、希尔、快速、简单选择、堆或归并；输入 `3,1,2`，结果为 `[1,2,3]`，无需目标值。 |
| BFS | 点「填入示例」→「下一步」→「运行 BFS」，发现顺序为 A → B → C → D，孤立顶点 E 保持未访问。运行后可点「编辑输入」修改图。 |
| 二叉树中序遍历 | 在第五章选择算法，点「填入示例」→「下一步」→「运行 二叉树中序遍历」，访问顺序为 B → D → A → C。二叉排序树入口在第七章。 |
| 并查集 | 在工作台第五章选择并查集，播放合并与查找，对照父指针森林及父节点表。配套练习在第七章「查找与并查集」。 |

在「过程练习」按章选题，答错时可逐级查看提示，在「错题与记录」重练原题。各章的相关 408 真题以题号、考点和试卷页码链接列出。 [练习说明](frontend/src/features/exercises/README.md) · [本机记录](frontend/src/features/records/README.md)

### 步骤辅导

需要体验问答时，将 `.env.example` 复制为 `.env` 并重启服务。示例使用 `AGENT_MOCK=true` 返回开发模板。要调用真实模型，将其设为 `false` 并在本地 `.env` 填写 `DEEPSEEK_API_KEY`。 [步骤辅导配置与用量说明](backend/src/agent/README.md)

「问一步」的提示级别分为观察当前状态、理解更新规则和完整解释，默认选择第 2 档。每次发送时会把当前档位和所选步骤一起传给后端，追问也可以重新选档。

### 自定义代码

工作台暂时隐藏自定义代码入口。后端的识别与编译接口默认关闭。需要在 Windows x64 本机调试这些接口时，使用 `HOST=127.0.0.1` 并显式设置 `ENABLE_LOCAL_CUSTOM_CODE=true`。 [自定义代码实现](backend/src/custom-code/README.md) · [Open Watcom 说明](third_party/open-watcom/README.md)

### 局域网演示与部署

在同一局域网演示时，用以下 PowerShell 命令启动，然后在其他设备的浏览器打开 `http://<演示电脑的局域网 IP>:3000/`。

```powershell
$env:HOST = '0.0.0.0'
$env:PORT = '3000'
$env:ENABLE_LOCAL_CUSTOM_CODE = 'false'
$env:AGENT_MOCK = 'true'
npm.cmd start
```

普通 HTTP 下可使用步骤辅导和练习记录。记录按浏览器和访问地址保存。本机地址与局域网地址各有自己的记录。部署到公网时使用 HTTPS 反向代理，保持自定义代码接口关闭。运行缓存最多保留 128 次运行，按序列化体积估算上限为 32 MiB，过期或被淘汰后可重新运行算法。 [运行接口约定](docs/architecture/api-contract.md)

## 最终阶段分工

内置算法、动画工作台、八章笔记、练习与错题记录功能已基本完成。本轮本地通过 296 项自动化测试、27 组后端验收和 18 个 Edge 浏览器测试脚本。步骤辅导已实现模型调用，待用真实 DeepSeek 验收三档提示和跨步骤追问。 [当前项目状态](docs/architecture/current-status.md)

01 负责统筹和集成，02 负责动画和播放，03 负责 PPT、博客和演示。04–10 依次负责 A–G 七个算法包。分章题库与前一轮工作台改动已合入主分支。 [PR #86](https://github.com/tw1l1ghtcc/datastructure-agent/pull/86) · [最终阶段安排](docs/team/final/schedule.md)

| 要找什么 | 入口 |
| --- | --- |
| 本轮编号与负责人 | [最终任务登记表](docs/team/final/roster.md) |
| 算法分工、实现文件和验收要求 | [最终任务清单](docs/team/final/README.md) |
| PR、交付状态和验收证据 | [最终进度表](docs/team/final/progress.md) |

开发前看 [Fork / PR 协作规范](CONTRIBUTING.md)、[接口约定](docs/architecture/api-contract.md)和[执行状态约定](docs/architecture/trace-contract.md)。提交前运行 `npm.cmd run check` 和相关测试，附正常与边界样例。完整测试命令见[测试说明](tests/README.md)。

<a name="09原型预览"></a>

## 设计与展示资料

[正式程序演示脚本](docs/presentation/demo-script.md) · [墨刀交互原型](https://modao.cc/proto/3HJhnZvjtnx1qi8zOJuwJ2/sharing?view_mode=device&screen=rbpVZtVdCQxwcw14I&canvasId=rcVZvCWugvUqKI16) · [系统设计说明书](docs/design/看懂每一步_系统设计说明书.pdf) · [数据库设计说明书](docs/design/看懂每一步_数据库设计说明书.pdf)

第一次作业以二分查找演示为主。原分工、日程和验收记录见[第一阶段归档](docs/team/phase-1/README.md)。

## 代码目录

| 目录 | 内容 |
| --- | --- |
| `frontend/` | 学习页面、动画、步骤辅导和本地错题记录 |
| `backend/src/` | Node.js 服务、运行接口、判分、模型调用和本机编译 |
| `shared/algorithms/` | 算法实现与执行步骤，`final/` 按算法包组织 |
| `content/` | 章节笔记 Markdown、知识卡、题库、资料出处和覆盖规划 |
| `frontend/assets/notes/` | 八章笔记的网页产物。首次构建先运行 `npm.cmd ci`，修改笔记后执行 `npm.cmd run build:notes` 更新产物 |
| `docs/`、`tests/` | 设计与协作文档、自动化检查和回归测试 |
| `drivenengine/` | 引擎来源及测试样例。应用加载后端与前端各自的运行时副本 |
