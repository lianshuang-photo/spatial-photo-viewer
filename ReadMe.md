# Spatial Photo Viewer 空间照片查看器

基于 Gaussian Splatting 的 3D 空间照片查看器，通过手机陀螺仪控制相机产生视差效果，模拟 Apple Spatial Scene 体验。

> PLY 模型文件可通过 [sharp-ply-generator](https://github.com/baotianyi/sharp-ply-generator) 从单张照片生成。

## 功能特性

- **陀螺仪控制** — 倾斜手机即可产生自然的视差效果。支持 iOS DeviceOrientation API，灵敏度可调（0.5x–3x），easeOutCubic 平滑插值消除卡顿。
- **效果强度调节** — 单一滑块控制 3D 效果强度，自动计算 Scale（16→2）和相机 XY 范围（0.1→0.7），使用 1.5 次幂映射符合人眼感知。
- **手动相机控制** — 2D 摇杆控制 XY 位置，鼠标滚轮/滑块控制 Z 轴深度。
- **边缘处理** — 两种可切换模式：
  - **动态裁剪** — 裁剪条根据 Scale 动态调整（100–105px），遮挡边缘瑕疵。
  - **FOV 补偿** — 自动调整相机 Z 轴靠近场景，补偿裁剪导致的画面损失。
- **文件加载** — 通过文件选择器加载任意 `.ply` Gaussian Splat 文件。
- **响应式 UI** — 简洁控制面板支持最小化，桌面端侧边栏布局，移动端底部抽屉。

## 技术栈

- [Vite](https://vitejs.dev/) — 开发服务器和构建工具
- [@mkkellogg/gaussian-splats-3d](https://github.com/mkkellogg/GaussianSplats3D) — Gaussian Splatting 渲染引擎
- [Three.js](https://threejs.org/) — 3D 渲染基础

## 快速开始

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

开发服务器默认启动在 `http://localhost:5173/`，已开启局域网访问。

### iOS 陀螺仪 HTTPS 配置

iOS 要求 HTTPS 环境才能使用 DeviceOrientation API。生成自签名证书：

```bash
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 365
```

将 `key.pem` 和 `cert.pem` 放在项目根目录，开发服务器会自动启用 HTTPS。

> iPhone 上需要到 设置 → 通用 → 关于本机 → 证书信任设置 中信任该证书。

### 加载 PLY 文件

将 `.ply` 文件放入 `public/` 目录，或使用控制面板中的「加载文件」按钮从设备选择。

## 项目结构

```
├── index.html          # 主页面（UI + 样式）
├── src/
│   └── main.js         # 核心逻辑（渲染、控制、陀螺仪）
├── vite.config.js      # Vite 配置（自动检测 HTTPS 证书）
└── package.json
```

## 设计要点

- **仅移动相机位置** — 不使用 lookAt 或 rotation，只改变 position 才能产生正确的视差效果。
- **非线性强度映射** — `Math.pow(intensity, 1.5)` 提供更自然的感知曲线。
- **按需渲染** — 仅在相机更新时触发渲染，减少 GPU 负载和发热，但长时间使用还是会发热，需要注意。

## 相关项目

- [sharp-ply-generator](https://github.com/baotianyi/sharp-ply-generator) — 基于 Apple SHARP 模型，从单张照片生成 PLY 文件

## License

[MIT](LICENSE)
