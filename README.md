# Agents Radar

本地双语日报阅读器。第一阶段提供样例导入、原文归档、日报 API 和 Web 阅读页。

## 本地运行

在项目根目录运行。开发环境使用 Node.js 24.14.1 和 pnpm 10.33.0。安装 `better-sqlite3` 时会编译 SQLite 原生扩展，macOS 需要 Python 3 和 Xcode Command Line Tools。

```sh
pnpm install --frozen-lockfile
pnpm seed:sample
pnpm build
pnpm start
```

打开 [本地阅读页](http://127.0.0.1:8788)。样例包括 2024 年 4 月 1 日和 2 日的中英文日报，文中的项目及链接均为示例。可以切换日期、语言和明暗主题。再次运行 `pnpm seed:sample` 会复用已有的报告 ID。

服务监听 `127.0.0.1`。可从 `.env.example` 复制一份 `.env.local`，用 `RADAR_PORT` 修改端口，用 `RADAR_DATA_DIR` 修改数据目录。默认使用 `data/radar.sqlite` 保存元数据，原文保存在 `data/archive/objects`。访问 [健康检查](http://127.0.0.1:8788/health) 可查看数据库是否就绪。

## 验证

```sh
pnpm typecheck
pnpm test
pnpm build
```

## 第一阶段代码怎么读

1. 从 [样例导入脚本](scripts/seed-sample.ts) 看每篇 Markdown 怎样进入报告服务。
2. 从 [HTTP 契约](src/contracts/reports.ts) 和 [报告路由](src/features/reports/routes.ts) 看请求参数怎样校验，以及列表和详情各返回哪些字段。
3. 从 [报告服务](src/features/reports/service.ts) 跟到 [SQLite 访问代码](src/features/reports/repository.ts) 和 [原文归档](src/platform/archive.ts)，对照报告 ID 与文件散列各自标识什么。
4. 从 [网页 API 客户端](web/api.ts) 跟到 [页面入口](web/main.ts) 和 [Markdown 渲染](web/article.ts)，观察前后端怎样复用 TypeScript 类型。

[产品设计](docs/agents-radar-design.md) · [系统骨架](docs/agents-radar-system-skeleton.md)

## 许可证与上游来源

本项目的原创代码采用 [MIT 许可证](LICENSE)，版权归 Relifest 所有。

阅读页的布局、配色和 Markdown 展示参考了 [duanyytop/agents-radar 的 index.html](https://github.com/duanyytop/agents-radar/blob/acfe2016c920dd16ad1928b3e1ce7c3200c7e44d/index.html)。相关实现见 [页面结构](web/index.html)、[样式](web/styles.css) 和 [文章渲染](web/article.ts)。[复用清单](config/upstream.json) 记录了上游版本和文件对应关系，仓库保留了 [Dylan 的 MIT 版权声明及许可全文](vendor/agents-radar/LICENSE)。
