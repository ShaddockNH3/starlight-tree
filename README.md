# starlight-tree

基于 Vite + Vue 3 + Three.js Shader 与 MediaPipe 的全屏交互星光粒子树，支持手势、触控与音频律动。

## 快速开始

```bash
pnpm install
pnpm dev
```

生产构建与本地预览：

```bash
pnpm typecheck && pnpm build
pnpm preview
```

## 交互方式

| 模式 | 触发方式 | 交互效果 |
| :--- | :--- | :--- |
| 摄像头手势 | 点击引导卡「开启摄像头手势」或底部「手势」 | 移动手掌平移树体、捏合缩放与绽放、转动手腕控制旋转、手掌前后仰控制倾角 |
| 鼠标 / 触控 | 无需授权，随时直接操作 | 单指/左键拖拽 360° 惯性旋转，滚轮/双指缩放与触发绽放，双击切换绽放态 |
| 音乐律动 | 点击底部「律动」按钮 | 支持**麦克风实时收音**或**选择本地音频文件（MP3/WAV）**，驱动粒子与光晕跳动 |
| 视频录制 | 点击右上角「录制」按钮 | 基于 `captureStream` 导出当前画布为 `.webm` 视频文件 |

## 主题与结构

- **多主题与顶部信标**：支持切换「冰蓝星夜 / 暖金圣诞 / 极光星云 / 樱粉星愿」，顶部支持「五角星 / 爱心 / 雪花 / 自定义文字」，支持 `?theme=&shape=&text=` URL 参数直达搭配。
- **核心目录**：`src/engine/`（GPU 着色器粒子层、`InstancedMesh` 装饰球、`UnrealBloomPass`）、`src/input/`（手势/触控/音频输入）、`src/components/`（引导卡与主题弹窗）。

## 配置与部署

| 配置项 | 默认值 / 路径 | 说明 |
| :--- | :--- | :--- |
| 主题与粒子参数 | `src/config/themes.ts` | 控制 4 套主题配色、Bloom 阈值及各层粒子数量 |
| 构造基路径 | `vite.config.ts` (`base: './'`) | 适配 GitHub Pages 子路径与自定义域名部署，并自动打包 MediaPipe WASM |
| 自定义域名 | `public/CNAME` | 绑定 GitHub Pages 域名 `starlight-tree.attilio.cc` |
| 自动部署工作流 | `.github/workflows/deploy.yml` | 推送至 `main` 分支后自动执行构建并发布到 GitHub Pages |

在 GitHub 仓库中启用 **Settings → Pages → Build and deployment → Source: GitHub Actions**，
推送至 `main` 即可自动构建部署到 `http://starlight-tree.attilio.cc`（如需使用摄像头与麦克风，请完成 DNS 解析后开启 HTTPS）。

## 校验命令

```bash
pnpm typecheck && pnpm build
```

## 已知问题

- 浏览器摄像头与麦克风 API 仅在 `https://` 或 `http://localhost` 安全上下文下可用。
- 首次开启手势识别时，需要网络访问 `hand_landmarker.task` 模型文件；若加载失败或未授权权限，页面将提示并自动退回至触控 / 鼠标交互模式。

## 致谢

本项目在构思上参考了 [HairuFan/interactive-xmas-tree](https://github.com/HairuFan/interactive-xmas-tree)
的粒子树与 Canvas 蒙版采样创意，并基于现代 GPU Shader、Three.js 后处理与新版 MediaPipe Tasks Vision 进行了全面重构。

## License

MIT License — 详见 [MIT License](MIT%20License)。
