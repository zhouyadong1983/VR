# VR 射击游戏项目

《狼牙山防守》是一个受 1941 年狼牙山掩护转移任务启发的 3D 游戏原型。玩家和四名匿名 AI 队友守在棋盘陀峰顶，对手沿下方山道上攻。守住十波、完成转移并让五人会合是游戏的虚构结局。项目目标设备为 HTC VIVE 头显、PPGun（枪身标识 `TR0118`）和 VIVE Tracker 2.0，使用 GitHub 进行版本控制。

[史料与游戏改编说明](docs/LANGYASHAN.md)

## 本地试玩

在 Windows 上双击 [`Start-VR.cmd`](Start-VR.cmd) 并保留启动窗口，可直接打开真机输入测试页。已有 PPGun 的玩家可先启动 SteamVR，再运行 [`Start-PPGun-VR.cmd`](Start-PPGun-VR.cmd) 打开游戏。原型使用浏览器和随项目保存的 Three.js 0.180.0，可离线运行。Three.js 的许可文件位于 [`prototype/vendor/`](prototype/vendor/)。

在 Mac 上，在仓库根目录运行以下命令，然后打开 [本地试玩页](http://localhost:8127/)。

```sh
python3 -m http.server 8127 --bind localhost --directory prototype
```

- 点「开始防守」。鼠标瞄准，左键发射，主武器长按连发。弹匣 30 发，打空自动装填，`R` 可提前装填。`G` 切换榴弹，每发后自动装填。
- 浏览器检测到支持 WebXR `immersive-vr` 的运行时后，点击「进入 VR」。在头显内用支持目标射线和 `select` 事件的控制器开始、射击和重开。WebXR 要求可信来源，测试机本机可以使用 `localhost`，从其他机器访问需使用 HTTPS。
- HTC VIVE、VIVE Tracker 2.0 和 PPGun 的真机兼容性待验证。需确认浏览器能否拿到 Tracker 位姿和 PPGun 扳机事件，再决定正式接入方式。
- 连接真机后，可先用页面顶部的「输入测试」检查头显、瞄准和扳机。Windows 操作步骤见 [真机测试手册](docs/PCVR-TEST.md)。
- 如果 Tracker 在 SteamVR 在线、网页里却没有输入源，Windows 上可以运行 [`Test-Tracker.cmd`](Test-Tracker.cmd) 检查 SteamVR 原生位姿和扳机信号。见 [Tracker 原生诊断](docs/TRACKER-TEST.md)。
- 可用 [`Start-PPGun-VR.cmd`](Start-PPGun-VR.cmd) 打开 PPGun 试玩。首次进场保持 Tracker 在上，平举并停稳，确认青线后扣扳机开始。Grip 切换主武器和榴弹，波次间瞄准部署面板扣扳机选择。[PPGun 试玩说明](docs/PCVR-TEST.md)

## 项目协作

从 Codex 项目「VR」下的「00 总控｜VR 项目协调」开始。各窗口的职责、派工流程和 Git 约定见 [协作规则](AGENTS.md)，当前任务与待确认项见 [项目台账](docs/STATUS.md)。
