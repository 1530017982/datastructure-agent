# 业务路由（成员04，Agent handler由05提供）

`runs.js` 提供创建运行、整次查询及单步读取。`exercises.js` 读取八章自拟题及原有过程题，共 310 道，按专题查询并使用公开字段白名单。判分检查答案类型、题目版本和提示档位。`server.js` 负责路由分发、请求体字节上限、静态文件和健康检查。

Agent已接入服务端真实步骤、源码、最多10轮历史及直接DeepSeek调用。显式Mock优先；只有未开Mock且无Key时返回503 MODEL_NOT_CONFIGURED。知识卡GET目录/查询已实现，无Key可用；聊天独立于知识检索，不以无匹配拒答。字段和状态码见[API契约](../../../docs/architecture/api-contract.md)。公共后端入口由04整合，变更同步文档与消费者。
