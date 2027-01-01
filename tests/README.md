# tests · 验收脚本

需要 Node.js 与现代 Chromium（Playwright）。默认从 `node_modules` 或环境变量 `PLAYWRIGHT_PATH` 指向的目录加载 Playwright；测试产物写到系统临时目录下的 `qingshisuan-qa/`（可用 `QA_OUT_DIR` 覆盖），不会污染项目目录。

```bash
node tests/verify-all.js            # 税务计算引擎与主回归（默认组必须为 ¥25,791.96）
node tests/verify-modules-v31.js    # 多板块、注册向导、按月 12 格、冻结、超限、文案、PDF、手机端
node tests/verify-taxreg-v32.js     # 02 税务登记专项：默认个体户、21 处截图、切换公司、折叠、放大、页内导航、打印、手机端
node tests/verify-opening-v40.js    # 05 开票业务专项：点亮、5 步与主体切换、省份联动、链接合规、投毒、与 04 隔离、跳 03、高清灯箱、多端
node tests/verify-change-v41.js     # 06 执照信息变更专项：点亮、5 步与主体切换、未选引导/多选合并/取消回退、合并材料清单、模板下载、省份联动、投毒、与 04/05 隔离、跳 03、打印、高清灯箱、多端
node tests/verify-online-v31.js     # 线上 WorkBuddy 链接冒烟（需联网；含 02 板块截图加载）
node tests/verify-ghpages.js        # GitHub Pages 线上冒烟（需联网；含 02 板块截图加载）
```

- 本地脚本用 `__dirname/../index.html` 定位站点，不依赖本机绝对路径。
- PDF 内容与页数校验使用 Python：`pypdfium2`（读取临时目录下生成的 PDF）。
- 修改 `index.html` 引用的运行文件时，记得同步 `.github/workflows/deploy-pages.yml` 的 `Prepare site files` 白名单（已包含 `assets/` 目录）。
