# Agents Radar 系统骨架设计

状态：五阶段功能已逐步实现；实际部署验收状态以 README 和第五阶段交付为准。各阶段实际文件及学习路线见对应交付文档。

需求依据：[已确认的方案设计](agents-radar-design.md)。本文保留系统边界与契约，并按实际实现统一文件名称和运行行为；每阶段文件职责及验证见交付文档。

## 1. 系统结构与技术约定

系统采用**一个本地应用、一个数据库、一份原文档案**。应用同时提供网页、API 和后台同步；网页关闭不影响同步。运行目标为 Windows 单人自用，不引入用户、租户或权限体系，也不建设自有 MCP 服务。

```text
上游 manifest / Markdown ─┐
                         ├→ 来源适配 → 同步编排 → 原文档案 + 数据库 / 搜索索引
GitHub / Skills 等来源 ───┘                                  ↕
                                                       本地 API
                                                           ↕
                                                    复用后的 Web UI
                                                           ↓
                                                      反馈 / 关注清单
                                                           ↓
                                                       下一轮采集
```

**实现基线**

| 范围 | 决策 | 目的 |
| --- | --- | --- |
| 语言与运行时 | TypeScript、Node.js 24 LTS、pnpm；具体补丁版本写入锁文件与运行说明 | 与上游 TypeScript 生态保持接近，固定本地运行环境 |
| 网页与 API | 原生 HTML / CSS / TypeScript，Vite 构建；Fastify 5 提供同源静态资源与 JSON API | 复用既有页面，避免额外引入大型前端框架 |
| 持久化与检索 | SQLite + better-sqlite3；FTS5 trigram 索引，短查询走字面包含匹配 | 本机文件即可保存历史、反馈和关注清单，并支持中英文搜索 |
| 开机运行 | WinSW 稳定 2.x 包装 Node 进程为 Windows 自动启动服务 | 提供真正的开机启动和崩溃重启，无需保持终端或 Codex 打开 |
| 内容处理 | Markdown / JSON 原文归档，确定性生成补充内容；Markdown 渲染使用 marked + DOMPurify | 原文可追溯、页面可离线阅读，不依赖模型筛选 |

默认访问地址为 `http://127.0.0.1:8788`，时区固定 `Asia/Shanghai`。上游报告直接导入；DeepSeek 与 Skills 补充内容先展示结构化动态、正文及来源，初版不要求配置 LLM。网页字体、脚本等阅读依赖打包到本地，断网时仍可阅读已同步内容。

**复用边界**：保留上游布局、主题、日期导航、中英切换和 Markdown 阅读方式，将静态文件读取替换为本地 API。仅复用必要页面、许可及经过核验的工具逻辑；不运行上游全量日报生成、GitHub Issues 发布或推送工作流。上游参考文件保留提交版本与许可，后续更新由人工合并，运行任务只同步资讯数据。

## 2. 目录结构、模块划分与边界

以下为已形成的主要目录；应用源码、数据和构建产物分开存放。

```text
agents-radar/
├─ AGENTS.md
├─ README.md                         # 本地安装、启动、备份和故障定位
├─ package.json / pnpm-lock.yaml
├─ tsconfig.json / vite.config.ts
├─ .env.example                      # 凭证名称示例
├─ .env.local                        # 本机 API 凭证；不提交
├─ config/
│  ├─ app.json                       # 端口、时区、同步和重试参数
│  ├─ sources.seed.json              # 首次初始化的来源与关注对象
│  └─ upstream.json                  # 上游仓库、参考提交、复用文件与许可
├─ vendor/agents-radar/              # 必要上游参考文件；不存整份历史日报
├─ src/
│  ├─ main.ts / app.ts / config.ts    # 启动、依赖组装、配置加载
│  ├─ contracts/                     # 核心实体、HTTP schema、适配器契约
│  ├─ platform/                      # SQLite、归档文件、HTTP 客户端、日志
│  ├─ sources/
│  │  ├─ registry.ts                 # 来源类型到适配器的注册
│  │  ├─ upstream.ts                 # manifest 与完整 Markdown 导入
│  │  ├─ github.ts                   # 仓库动态；按通道独立抓取
│  │  ├─ skills-github.ts            # 仓库中的 Skills / 插件目录与更新
│  │  └─ skills-directory.ts         # 技能榜单等目录来源
│  └─ features/
│     ├─ reports/                    # 日报、条目、原文与展示块
│     ├─ contents/                     # 技能目录、来源关系、兼容性和指标
│     ├─ search/                     # 索引维护、条件查询、结果定位
│     ├─ feedback/                   # 有用、稍后阅读状态
│     ├─ watchlist/                  # 关注对象、启停与来源配置
│     └─ sync/                       # 任务队列、调度、检查点、重试与补跑
├─ web/
│  ├─ index.html / styles.css
│  ├─ main.ts / api.ts               # 页面启动与 API 客户端
│  └─ article / catalog / search / feedback / watchlist.ts # 按职责拆分页面
├─ migrations/                      # 顺序执行的 SQLite schema 迁移
├─ scripts/                         # 安装 / 卸载服务、状态、备份、重建索引
├─ service/                         # WinSW 可执行文件与本机服务配置
├─ tests/                           # 模块、契约、链路测试及来源响应样本
├─ dist/                            # 可重新构建的服务端和网页产物
├─ data/                            # 本地运行数据；不提交
│  ├─ radar.sqlite
│  ├─ archive/objects/               # 按内容散列存储原文与修订版本
│  ├─ backups/
│  └─ logs/
└─ docs/                            # 正式设计、五阶段交付文档及 assets/
```

每个业务模块按需要设置 `service.ts`、`repository.ts` 和 `routes.ts`，分别负责业务、数据访问和 HTTP 映射。小模块无需机械拆文件，但路由不直接抓外部来源，采集器不直接操作数据库。

| 模块 | 对外责任 | 依赖与边界 |
| --- | --- | --- |
| `sources` | 将不同远端响应转换为统一采集批次 | 只访问网络并解析来源；不写反馈、不改变关注清单、不安装技能 |
| `features/sync` | 选择待执行任务、调用适配器、提交采集结果、更新检查点 | 使用报告、Skills、搜索的写入接口；调度和手动触发共用同一队列 |
| `reports` / `contents` | 保存内容身份、原文版本和展示关系，提供读取 | 不自行发起远端采集；保留来源，不做价值筛除 |
| `search` | 维护本地索引，返回命中与原文定位信息 | 读取已提交内容；不临时联网补搜索结果 |
| `feedback` / `watchlist` | 持久保存阅读反馈、管理持续关注对象 | 新关注立即保存，下一轮任务读取；不直接执行采集 |
| `web` / `routes` | 展示数据、校验请求、返回统一结果 | 网页只调用本地 API；外部请求、凭证及文件路径由后端处理 |
| `platform` | 提供数据库事务、归档、网络超时及日志工具 | 不包含日报类型、关注偏好或来源排序等业务规则 |

依赖方向为 `web → routes → service → repository / platform`；同步入口为 `sync → sources → 网络`，返回后再统一持久化。不同功能模块通过公开 service 契约协作，禁止跨模块直接修改内部表。API、内部实体和采集批次的名称统一在 `src/contracts/` 定义。

## 3. 数据结构与 API 接口契约

**数据保存与身份**

SQLite 是内容元数据、反馈、关注清单和任务状态的唯一事实来源；原始 Markdown / JSON 保存在归档目录，FTS 是可以重建的派生索引。所有实体使用不透明字符串 `id`，API 使用 camelCase。事件时间保存为 UTC ISO 8601；日报日期 `date` 使用上海时区的 `YYYY-MM-DD`。

| 实体 / 表 | 关键字段 | 唯一性与用途 |
| --- | --- | --- |
| `sources` | `id, sourceKey, kind, target, displayName, options, enabled, createdAt` | `sourceKey` 由类型、规范化目标、技能子路径生成且唯一；内置来源和用户关注对象使用同一清单 |
| `contents` | `id, identityKey, kind, title, category, language, date, updatedAt, currentObservationId` | `identityKey` 唯一；类别为 report / entry / skill / plugin / mcp，不因更新更换 ID |
| `observations` | `id, contentId, sourceId, sourceUrl, fetchedAt, contentHash, archivePath, rawFormat`；远端附加字段保存在原始 JSON / metadata | 来源记录与内容散列共同识别版本；保留跨来源证据及原始正文 |
| `report_items` | `reportId, contentId, position, origin` | 将补充条目关联到日报；`origin` 为 upstream / local，保留展示顺序 |
| `skill_metadata` | `contentId, repo, path, format, compatibleAgents, compatibilityStatus, requirements` | 仓库与子路径识别技能；兼容状态为 declared / checked / unknown，记录依据而非猜测 |
| `feedback` | `contentId, useful, readLater, updatedAt` | 每个内容对象一条当前状态；更新正文、重建索引均不清除反馈 |
| `sync_runs` | `id, mode, trigger, status, startedAt, finishedAt, counts` | 记录一次任务及整体结果；不以重复日期生成新内容身份 |
| `sync_tasks` | `id, runId, sourceId, channel, windowStart, windowEnd, status, attempts, cursor, error, nextAttemptAt` | 按来源、通道和时间范围保存执行与续传状态；失败通道不推进成功水位 |

报告的 `identityKey` 为 `report:agents-radar:{date}:{type}:{language}`，本地先生成的同日报告容器也使用该键；type 去掉 `-en` 后缀，语言另存。GitHub 动态由仓库、通道和远端 ID 确定；Skills 以规范化的仓库及目录为主，只有名称相同不能自动合并。相同实体的不同来源记录保存在 `observations`，名称、指标和兼容性冲突均保留出处。目录类来源缺少稳定仓库映射时使用提供方自己的稳定 ID。

写入顺序为“原文写入散列路径 → 数据库短事务更新内容、关系和索引 → 提交检查点”。文件只追加不覆盖，事务失败不会使数据库指向半写文件；未被引用的文件可在维护时清理。远端请求在事务外完成，SQLite 启用外键、WAL 和忙等待。关注清单首次由 seed 初始化，之后以数据库为准，应用重启不能覆盖用户修改。

**HTTP 通用约定**

API 前缀为 `/api/v1`，网页与 API 同源，写请求使用 JSON。成功返回 `{data: ...}`；列表增加 `page: {number, size, total}`。`page` 默认 1、`pageSize` 默认 20，最大 100；时间筛选 `from/to` 均含边界，日期范围换算为上海时区的整日。除搜索外，列表按日期或更新时间倒序，ID 作为稳定次序。对象不存在返回 404，参数或日期非法返回 400，重复关注或同步冲突返回 409，暂不可读返回 503，内部异常返回 500；错误统一为 `{error: {code, message, details?}}`。未知请求字段拒绝，缺少可选字段与显式 null 的规则由 JSON schema 固定。

以下响应名称是 `contracts` 中的正式 DTO。`ReportSummary` 包含 `id, date, type, title, language, sourceUrl, updatedAt, completeness`；`ContentSummary` 包含 `id, kind, title, category, sourceUrl, updatedAt`。`ReportDetail` / `ContentDetail` 在相应摘要基础上增加 `markdown, sources, feedback`；ReportDetail 再增加 `supplements: ContentSummary[]`。`SkillSummary` 为 ContentSummary 加 `repo, path, format, compatibleAgents, compatibilityStatus, requirements, metrics`，技能 ContentDetail 也携带这些字段。language 为 zh / en / und；尚无上游正文的本地容器 markdown 为明确标识的本地补充说明、completeness 为 partial。`sources` 使用 `{sourceId, url, fetchedAt}`；指标使用 `{name, value, measuredAt, sourceId}`，缺失值为 null，不能补成零。`completeness` 为 complete / partial，只说明导入与补充的完成情况，不承诺远端全网覆盖。

| 方法与路径 | 请求契约 | `data` / 行为 |
| --- | --- | --- |
| `GET /health` | 无 | `{status, version, databaseReady}`；数据库不可用时 503 |
| `GET /api/v1/reports` | `date? / from? / to? / type? / language? / sourceId? / page? / pageSize?`；date 与 from/to 互斥 | `ReportSummary[]`；不含排除的报告类型 |
| `GET /api/v1/reports/:id` | 报告 ID | `ReportDetail`；上游原文与本地补充独立返回 |
| `GET /api/v1/contents/:id` | 内容 ID | `ContentDetail`；搜索及反馈使用同一 ID |
| `GET /api/v1/skills` | `q? / format? / agent? / sourceId? / page? / pageSize?` | `SkillSummary[]`，即 ContentSummary 加技能字段；agent 只匹配有依据的兼容标签 |
| `GET /api/v1/search` | `q`，长度 1–200；`from? / to? / category? / sourceId? / kind? / language? / page? / pageSize?` | `SearchHit[]`：`contentId, reportId?, title, snippet, sourceUrl, kind, date, language` |
| `GET /api/v1/feedback` | `flag=useful\|readLater`、分页参数 | 标记为 true 的 `ContentSummary[]`，用于收藏 / 稍后阅读页面 |
| `PUT /api/v1/feedback/:contentId` | `{useful: boolean, readLater: boolean}`，两项必填 | `{contentId, useful, readLater, updatedAt}`；重复提交结果相同 |
| `GET /api/v1/watchlist` | `enabled? / kind? / page? / pageSize?` | `WatchItem[]`：`id, kind, target, displayName, options, enabled, createdAt, lastResult` |
| `POST /api/v1/watchlist` | `{kind, target, displayName?, options?}` | 201，返回 WatchItem；规范化后重复返回 `WATCH_EXISTS`，details 含已有 ID |
| `PATCH /api/v1/watchlist/:id` | `{enabled?, displayName?, options?}`，至少一项 | 更新后的 WatchItem；kind / target 不可修改，停用保留历史 |
| `POST /api/v1/sync-runs` | `{mode: incremental\|backfill, from?, to?, sourceIds?, skipExisting?}`；backfill 必须有起止日期 | 202，`{runId, status: queued}`；已有活动任务返回 `SYNC_BUSY` 及 runId |
| `GET /api/v1/sync-runs` / `GET /api/v1/sync-runs/:id` | 列表支持分页；详情使用 runId | `RunSummary[]` / `RunDetail`；详情含各来源通道的结果和待重试项 |
| `GET /api/v1/status` | 无 | `{activeRunId, lastCompletedRunId, latestReportDate, nextScheduledAt, upstreamReady, backfillPending, pendingSources}` |

`lastResult` 为 `{status, checkedAt, message?}` 或 null。`RunSummary` 为 `{id, mode, trigger, status, startedAt, finishedAt, counts}`，`RunDetail` 增加 `tasks`；任务返回上表 `sync_tasks` 除 cursor 外的公开字段，不返回凭证、本地文件路径和不透明续传内容。trigger 为 daily / manual / late-upstream / history-gaps / watchlist-change；运行状态为 queued / running / succeeded / partial / failed / interrupted，任务另支持 pending / blocked / unsupported。`counts` 为 `{inserted, updated, unchanged, failed}`。`pendingSources` 使用 `{sourceId, channel, status, nextAttemptAt, error}`。

关注对象首批支持 `github_repo`、`skills_repo` 和预置的 `skills_directory`：仓库 target 为 `owner/repo`；Skills 可通过 `options.path` 指定子目录；目录 target 初版仅支持 `skills.sh`。GitHub options 可指定 `category` 及 `channels`，通道为 issues / pulls / releases / discussions；未指定时探测可用能力。新增对象保存后启用，网络暂不可达只记录待检查状态，不丢弃用户操作。RSS 和关键词属于后续新适配器，不接受后端尚不支持的来源类型。

新增关注请求示例；这是接口数据示例，不是应用实现：

```json
{
  "kind": "github_repo",
  "target": "deepseek-ai/deepseek-harness",
  "displayName": "DeepSeek Harness",
  "options": {"category": "ai-cli", "channels": ["releases", "discussions"]}
}
```

**采集适配器契约**

适配器先由 `plan(source, window, signal) → Promise<SourceTask[]>` 建立通道任务，再使用 `collect(request) → Promise<CollectResult>` 执行每页。request 包含 `source`、`window: {from, to}`、`cursor?` 和 `signal`；返回 `{items, nextCursor, complete, channelResults}`。每个 item 包含 `identityKey, remoteId, kind, title, category, language, date, sourceUrl, sourceUpdatedAt, rawBody, rawFormat, metadata`；`rawFormat` 为 markdown / json。技能 metadata 按技能 DTO 定义，榜单指标必须携带观测时间与来源。

`channelResults` 按通道返回 `{channel, status}`；异常通过 SourceError 交给编排器保存 error / nextAttemptAt，status 为 succeeded / unsupported / partial / failed / blocked。nextCursor 是适配器私有的 JSON 续传对象，由编排器原样保存；complete 仅在本次范围内所有可用通道都读完时为 true。渠道不支持是能力信息，401 / 403 等凭证问题为 blocked，不能误当作“没有新内容”。完整批次由编排器调用内容写入、技能更新及索引接口提交；适配器不自行推进水位。

实际内部写入使用 `reports.importReport(input)` 和 `contents.importItem(item, source) → contentId`；编排器在同一短事务中组合写入、关联与检查点，FTS 通过内容表触发器同步维护。技能元数据由 contents 一并写入，不另外创建空的 skills 模块。sync 从启用的 sources 读取配置和检查点，`sync.enqueue(command) → RunSummary` 负责入队；HTTP、CLI 和调度共用该入口，适配器不直接访问数据库。

## 4. 核心链路与本地运行

**上游导入与内容展示**

读取 `https://duanyytop.github.io/agents-radar/manifest.json` 的 `generated` 与 `dates: [{date, reports}]`，按清单下载 `digests/{date}/{type}.md`。只排除 `ai-agents`、`ai-agents-en`；其他报告中的 Agent 关键词、趋势分类或项目提及不做全局删除。新报告类型默认作为普通报告接收，避免上游新增板块被本地固定白名单漏掉。

每份上游 Markdown 原样归档并保留链接；前端按原顺序阅读。JSON 来源由 contents 模块确定性转换为展示 Markdown，保留主帖全文和原始 JSON，不经过模型摘要。本地条目通过 `report_items` 展示为 CLI 等板块的补充区，不覆盖上游正文。没有对应上游报告时创建标有“本地补充”的同日容器，之后补到上游正文时仍维持稳定 ID。若上游已经包含相同 DeepSeek 动态，按原文链接关联并默认折叠重复补充，来源仍可查看；未能可靠匹配时并列保留，不依赖模糊模型去重。

Skills 使用独立导航整合官方、社区和榜单目录；原 CLI 报告中的 Claude Code Skills 内容继续保留，新增目录从该处提供入口。首批仓库来源为 `anthropics/skills` 与 `openai/plugins`，社区仓库由关注清单补充。采集完整目录、SKILL.md、依赖说明、路径及提交版本，插件中的技能保留所属插件关系；兼容性未知时明确标注，不因未知而删除。页面上的 mcp 内容类型只表示外部能力资料，不代表本项目部署 MCP。

技能榜单以官方提供的 all-time / trending / hot 视图作为热度证据。skills.sh 当前 API 文档要求 Vercel OIDC，不能假设本机免认证可用；适配器可在可访问时解析公开榜单页面并归档快照，失败时保留最近一次数据、显示更新时间及不可用原因。首次无法获取榜单时明确显示缺失，不能用仓库 star 或评论数伪装成安装榜；GitHub 技能目录继续更新。

**同步、补跑与历史回填**

服务内只有一个持久任务队列，当前串行请求，每批最多 50 个采集任务；优先保证可理解的恢复边界与来源额度。每日上海时间 09:00 入队一次；任务以实际时间戳计算调度，不用固定 24 小时间隔替代时区日期。运行记录防止同日同窗口重复提交，单实例写入数据库；服务重启时只接管所属进程已退出的 running / interrupted 任务；活跃进程不会被重复认领，从已提交检查点续跑。

每轮 run 在可执行工作完成后释放活动锁，等待远端重试的任务只保留检查点，不长期占用运行槽位；到期重试沿用原 runId 和未完成分页任务，保留累计尝试记录，成功页不重抓。历史回填按日期分批让出队列，优先处理当天更新和用户新增关注对象，避免首次回填阻塞日常使用。

首次启动优先读取最新可用日报，再后台回填清单中的全部保留日期和语言，历史回填可续传。之后先补缺失日期，并重校验最近 7 天报告；当前使用内容散列比较；历史补缺会跳过已保存且原文文件存在的对象，最近七天仍重新抓取。更早的历史修订通过指定时间范围重拉，同身份报告新增 observation，反馈继续保留。

09:00 后若当天 manifest 尚无日报，记录 pending 并在 15 分钟后重查，随后每 30 分钟补查，至当天 21:00；仍缺失则留为次日和启动时的补抓事项。每日基本就绪判断只要求 `ai-cli` 和 `ai-infra` 两类核心报告；官网、模型等条件性报告以实际清单为准，不强求每天存在。最近 7 天的清单重查会补入迟到的可选报告。已取得的内容立即可读，页面同时展示来源缺失状态。

GitHub 动态按“上次该通道完整成功时间减 1 小时”到本次运行时间抓取，首轮使用同步命令的日期范围，默认最近七天；重叠部分按远端身份合并。分页读到范围结束才提交该通道成功水位，达到请求预算则将 cursor 保存在当前任务并继续排队；共享检查点只保存完整增量的成功水位，新的运行不会继承其他任务的分页游标。DeepSeek 默认采集 Releases / Discussions；不支持的 Issues / PR 独立跳过，其他通道继续。讨论主帖正文完整保留，回复通过原始讨论链接查看，界面注明未同步回复及其数量。Skills 榜单的历史从首次实际观测起积累，不能把今日热度回填成过去日期的热度。

超时和临时网络失败按来源重试；429 尊重远端 Retry-After，凭证缺失或失效显示 blocked 并等待配置修复。部分来源成功时任务状态为 partial，成功内容保留；重试只补失败范围。停用来源不删除历史，运行中的请求可完成当前页，但不会再调度新页；下次启用按成功水位补齐中断期间内容。

**检索与反馈**

检索覆盖各日期报告、补充条目和 Skills 的当前正文；同一对象的旧修订保留在归档中，默认不重复列入结果。归档提交时同步更新 FTS5；长度至少 3 个字符的字面查询使用 trigram，1–2 字符使用包含查询，可叠加日期和来源筛选，避免中文短词无法命中。初版按字面短语搜索，不暴露复杂查询语法，也不依赖向量模型。默认按匹配相关性、内容日期、ID 排序；结果片段返回纯文本，页面转义后展示，并使用 contentId / reportId 定位到正文。

用户反馈只更新标记；关注对象先写数据库，再由调度读取。在已存在日报和补充条目上都能加入持续关注，前端从具体项目链接识别规范化目标，无法识别时提供目标编辑框，不把整篇日报当成一个 GitHub 仓库。新增类型实现适配器和 schema 后再开放。

**本地自启动与维护**

WinSW 自动延迟启动单个 Node 应用，配置项目根目录、Node 和编译产物的绝对路径；服务不依赖终端 PATH 或交互 shell 的环境变量。读取项目根目录 `.env.local` 中的 GitHub 等来源凭证，默认只监听回环地址。它提供开机启动，不以“用户登录后才启动”替代；浏览器由用户需要阅读时打开。

服务启动、系统从休眠恢复后均检查到期任务：当日未到 09:00 时等待定时，到达或已过 09:00 时补执行；多日关机则先补最新内容，再后台补缺口。网络未就绪不阻塞网页和本地搜索，待恢复后续传。安装时实际配置并核验自动启动；安装 / 停止 / 重启 / 卸载脚本仅管理本项目服务，卸载不删除 data。

升级前停止服务并备份数据库和归档，迁移顺序执行；运行中备份使用 SQLite backup 接口，避免只复制主文件漏掉 WAL。按天轮换日志并保留最近 14 天，日志记录 runId、来源和错误，不打印凭证。原文和反馈默认长期保留；重建索引只重建派生表，不重抓、不清空反馈。

## 5. 实现顺序与验证标准

按可运行的完整链路逐步交付，每个阶段都复用已定义的 DTO 和 service 契约。先固定数据身份与本地读取，再补采集和互动，最后接入无人值守运行；初版最终交付仍包含全部阶段。

| 阶段 | 主要落点与交付结果 | 验证标准 |
| --- | --- | --- |
| 1. 本地基础与原文读取 | `contracts / platform / reports / web`，数据库迁移、样例报告 API、复用后的阅读页面 | 本地页面可读完整双语 Markdown，条目 ID 稳定；重启数据仍在，断网能读本地内容 |
| 2. 上游同步与历史 | `sources/upstream / sync / reports`，manifest 导入、排除规则、分页归档和历史回填 | 清单内保留类型均可导入；仅排除指定两种类型；重复执行不重复，修订产生新版本，404 不清空既有正文 |
| 3. CLI 与 Skills 补充 | `sources/github / skills-* / features/skills`，DeepSeek、多个技能仓库、榜单接入与补充区 | PR 404 不影响 Releases / Discussions；目录和出处齐全；无法获取的热度显示缺失或陈旧，不伪造指标 |
| 4. 历史检索与反馈 | `search / feedback / watchlist / web/views`，搜索、收藏、稍后阅读、关注管理 | 中英文及 1–2 字符词可搜索；反馈重启不丢失；新增关注在下轮出现，停用后停止后续抓取，历史仍可读 |
| 5. 自动运行与恢复 | `sync / scripts / service`，09:00 调度、开机服务、迟到补抓、备份恢复与运行说明 | 重启机器后本地服务可用；错过 09:00、休眠、断网和任务中断均可恢复；浏览器和 Codex 关闭时照常运行 |

验证分为三层：模块测试覆盖时间、水位、身份合并和中文检索；Fastify 注入测试验证请求 schema、响应 DTO 和错误；本地浏览器及重启验证串联“新增关注 → 同步 → 阅读 → 搜索 → 标记反馈”。外部来源使用保存的响应样本验证分页、修订和异常，另做少量真实请求核验；真实联网失败不能用样本测试成功替代。

每阶段的检查命令在实施时形成统一脚本：`pnpm typecheck`、`pnpm test`、`pnpm build`、`pnpm start`；构建产物用于 Windows 服务。README 交付本地地址、依赖版本、凭证配置、自启动管理、日志位置及备份恢复说明。未经实际重启测试，不宣称开机自启动已验证；本文件完成只表示系统结构和接口设计已经形成。

关键外部依据：[上游页面](https://github.com/duanyytop/agents-radar/blob/master/index.html)、[上游 manifest 结构](https://github.com/duanyytop/agents-radar/blob/master/src/generate-manifest.ts)、[Node.js 版本周期](https://nodejs.org/en/about/previous-releases)、[Fastify 支持周期](https://fastify.dev/docs/latest/Reference/LTS/)、[SQLite trigram 规则](https://www.sqlite.org/fts5.html#the_trigram_tokenizer)、[better-sqlite3 事务与备份](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md)、[WinSW 稳定版说明](https://github.com/winsw/winsw)、[skills.sh 接口与认证](https://www.skills.sh/docs/api)。外部来源事实按 2026-10-29 核验；实施时需固定实际引用版本。
