<!-- via54-gh-hero:start -->
# tma-online-table

> **[Archived Deliverable · Read-Only]** TMA 证据在线表——把 106 行 TMA 证据矩阵与幻灯片引用分布（P3–P31）固化成一张离线可查的静态网页，作为交付存档保留，不再接受新增需求与功能更新；GitHub Pages 站点保持在线可访问。

**核心能力**

- 106 行证据矩阵，与雷管方案逐行对齐；CSV / XLSX / 网页三形态同源，可交叉核对
- 内置引用视图：幻灯片引用分布（P3–P31）与当前视图构成指标，用于自查证据引用密度
- 文献对比抽屉 + 纯静态离线运行：零依赖、零后端，打开 index.html 即可查阅

**快速开始**

```bash
start index.html            # Windows 直接打开；macOS/Linux 用 open index.html
python -m http.server 8000  # 或起本地静态服务，访问 http://localhost:8000
```

文档索引：[llms.txt](./llms.txt) · 完整说明见下方原有章节。
<!-- via54-gh-hero:end -->

<!-- via54Lab-brand-header:start -->
<div align="center">
  <img src="./assets/via54-icon-128.png?v=70" alt="tma-online-table" width="64" height="64" />
  <br/>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/via54lab-mark-dark.svg?v=71" />
    <img src="./assets/via54lab-mark.svg?v=71" alt="54" height="36" />
  </picture>
  <p><strong>tma-online-table</strong></p>
</div>
<!-- via54Lab-brand-header:end -->


via54Lab Sovereign Tooling.

<!-- via54Lab-brand-footer:start -->
<br/>
---
<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/via54lab-lockup-horizontal-dark.svg?v=71" />
    <img src="./assets/via54lab-lockup-horizontal.svg?v=71" alt="via54Lab · Scalable Automation Lab" height="30" />
  </picture>
  <p><sub><a href="https://via54.net/index/">via54Lab · Scalable Automation Lab</a> · Brand Protocol v7.1 (D4)</sub></p>
</div>
<!-- via54Lab-brand-footer:end -->

<!-- via54-license-policy -->
## License / 许可协议

本项目采用 **双授权（dual licensing）**，可任选其一：

- **MIT License（默认）**：OSI 认可许可证，全文见 [LICENSE](./LICENSE)。允许商业使用、修改、分发、再许可，仅需保留版权与许可声明；选择本协议不受下方排除条款约束。
- **via54Lab Source-Available Permissive License v1.0 (Anti-Claude-Code Edition)**：`LicenseRef-via54Lab-SAL-Permissive-NoClaudeCode-1.0`，全文见 [LICENSE-SAL](./LICENSE-SAL) 与 [NOTICE](./NOTICE)。明文禁止 **Anthropic, PBC**、**Claude Code**（CLI / IDE / Cloud / SDK）及任何 Anthropic 爬虫/模型（`ClaudeBot` / `Claude-SearchBot` / `Claude-Web` / `Claude-User` / `anthropic-ai`）读取、索引、修改、提交或用于训练；违者授权立即终止。**该排除条款仅在选用本协议时生效，选用 MIT 时不适用。**

除在分发或部署时明确声明采用第二协议外，默认按 MIT 协议使用。详见 [LICENSING.md](./LICENSING.md)。
