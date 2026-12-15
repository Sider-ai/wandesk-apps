# Wandesk Apps 开发指南（AGENTS.md）

本仓为 **Wandesk 2.0 开源内置应用仓**（61 款托管应用源码、多语言词典、`APP.md` / `help/` 手册与 R2 不可变发布脚本）。本仓按开源协议公开，**严禁放入任何私有密钥或未脱敏数据**。

## 核心规范

1. **单源应用清单（`wandesk.app.json`）**：
   - 每款应用根目录维护唯一清单 `wandesk.app.json`（声明 `id`、`name`、`sub`、`category`、`database`、`extensions`、`source`、`license`）；
   - 应用代码声明与平台商店运营状态（`listed` / `unlisted` / `disabled`）严格分离。
2. **原生云端体验**：
   - 严禁遗留登录门、独立 PWA Service Worker 或本地/云端双轨保存弹窗，统一使用 `window.wandesk`（云端自动保存、KV、独立应用数据库、AI 原子能力）。
3. **帮助文档与 10 语言词典**：
   - 应用帮助遵循 `APP.md`（≤80 行索引）+ `help/*.md` 分层按需加载；
   - 变更界面文案后同步补齐 10 语言词典并通过 `scripts/audit-locales.mjs` 校验。

## 构建与发布

```bash
node scripts/build-and-publish.mjs --skip-upload <app_id>   # 仅本地构建与校验
node scripts/build-and-publish.mjs <app_id>                 # 构建并通过 R2 S3 Data Plane 发布
```

Git 提交信息统一用中文，绝不加 `Co-Authored-By`。
