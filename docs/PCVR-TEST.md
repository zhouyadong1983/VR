# HTC VIVE 和 PPGun 真机输入测试

这次用连接 HTC VIVE 的 Windows 电脑运行浏览器原型。已知硬件为 VIVE Tracker 2.0 和枪身标识 `TR0118` 的 PPGun。目标依次是头显有画面、外设可瞄准、扳机可触发，并确认瞄准与扳机来自同一个 `tracked-pointer` 输入源。

## 使用已通过原生动作测试的 PPGun 试玩

1. 让 Tracker 保持 SteamVR 测试通过时的手持角色，两只原装手柄保持关闭。退出原生诊断窗口、浏览器里之前的 VR 会话以及旧启动器，保留 SteamVR 运行。
2. 双击 `Start-PPGun-VR.cmd`，用 Edge 打开 [PPGun 游戏模式](http://127.0.0.1:8127/?ppgun=1)，点击「进入 VR」。SteamVR 的位姿和扳机由本机启动器读取，浏览器负责头显显示。
3. 收起头显里的 SteamVR Dashboard，站在防守位，面朝前方，平举 PPGun 并保持 Tracker 在枪身上方。
4. 首次进入时，保持 Tracker 在上，让实体枪口和视线自然朝同一方向，短暂停稳。已确认的手持 Tracker 型号使用 SteamVR −Y 作为开场预设。出现「安装方向已识别」后，第一扣开始防守，同时把当前配置保存在浏览器。再次进入且 Tracker 和 SteamVR 角色匹配时，会显示「已使用上次安装配置」并直接待命。
5. 如果重新安装了 Tracker，或自动识别后青线方向有偏差，进入 VR 后点电脑页面的「重新校准 PPGun」。对准橙色近靶和蓝色远靶各扣一次并松开，即可覆盖原来的配置。

虚拟模型以标注侧视照 `docs/1.png` 为准，枪口到枪托尾端全长 70 厘米。以 Tracker 底座接触面中心为追踪点，沿枪身从枪口往后量 12.5 厘米。该点高出枪口中心约 5.2 厘米，仍按照片比例估算。实物枪口朝 HTC 机械图中的 +X。程序锁定其对应的 SteamVR 本地轴后，枪身、青线和弹道都沿该轴随 Tracker 转动。[HTC VIVE Tracker (2018) 开发指南](https://developer.vive.com/documents/721/HTC-Vive-Tracker-2018-Developer-Guidelines_v1.5.pdf) [OpenVR 位姿随手持角色变化的实测记录](https://github.com/ValveSoftware/openvr/issues/1328)

头显上方和电脑右上角会显示扳机、发射次数，以及 HTC +X 对应的 SteamVR 轴。出现等号表示当前会话已锁定对应关系。电脑页面会保留最后一条读数。开始防守时的扣动同时发射第一发，此时「发射」会变为 1。

Dashboard 的「激光鼠标／副手激光鼠标」属于 SteamVR 界面操作。游戏窗口使用自己的 PPGun 扳机绑定。校准和游戏期间让头显返回游戏画面。

若位姿跟踪正常，但物理扳机无法开局，在游戏画面前台扣动并松开三次，记录电脑页面的「扣动、数字按下、最大行程」。扣动是本机输入桥承认的总次数，数字按下是 SteamVR 数字动作报告的按下次数，最大行程是当前 Tracker 读取到的模拟动作峰值。「无数据」表示当前绑定没有提供行程读数。三项可用于区分数字点击缺失、扣动过滤和硬件输入未转发。

备用试玩时，维持枪身跟踪与已确认的安装方向，把浏览器游戏页置于电脑前台，并让头显留在游戏画面。按键盘 `F` 开始防守，之后每次按 `F` 用 Tracker 瞄准发射一发，波间可对准选项再按 `F` 确认。[Valve SteamVR Input](https://github.com/ValveSoftware/openvr/wiki/SteamVR-Input)

如果枪身或弹道仍未出现，请拍下电脑页面右上角的完整状态，附上完成到哪个颜色的靶，以及移动实体 PPGun 时虚拟枪身是否跟随。若启动器报错，也一并记录。

十波候选中，Grip 切换主武器和虚拟榴弹。主武器可长按连发，弹匣 30 发。榴弹每扣一发，装填完成后再次扣动才发射。波次结束后用青色线指向防空炮、碉堡或武器升级，再扣扳机确认。选择「开始下一波」后战斗继续。

## 用 PPGun 侧键移动

| 前进 | 后退 | 左移 | 右移 |
| --- | --- | --- | --- |
| SteamVR Thumb | SteamVR Menu | `2/I` | `3/O` |

在 Windows 用新版 `Start-PPGun-VR.cmd` 启动并打开 PPGun 游戏模式。开始防守后，按住 SteamVR Thumb 前进，按住 Menu 后退，松开停止。方向以头显的水平朝向为准，移动限于防守平台。左右可以用 A、D 或方向键。

要改绑侧键，在进 VR 前点「移动按键」，选择方向，再把对应的侧键按住约一秒并松开。页面收到独立的 SteamVR 侧键、键盘或手柄按键事件后会保存绑定。升级时应用新的前后默认键，保留与其没有冲突的旧版左右绑定。

若移动或绑定没有反应，打开「检测侧键」，点击「开始检测」，把鼠标放下，依次按住并松开侧键。TR0118 真机记录已确认 SteamVR 能收到 Grip、Menu 和 Thumb 的按下和松开。「等待 Tracker」表示检测页当前缺少有效的 Tracker 追踪位姿。保留已验证的 SteamVR 扳机配置。[Tracker 手持输入配置](https://raw.githubusercontent.com/SteamTracking/GameTracking-SteamVR/master/drivers/htc/resources/input/tracker/vive_tracker_handed_profile.json)

## 连接设备

1. 启动 SteamVR。按头显对应的设置流程连接头显和基站。如第一次使用，完成房间设置，并清空测试区域。先用原装 VIVE 手柄确认头显画面和追踪正常。[HTC VIVE 设置说明](https://www.vive.com/hk/support/vive/category_howto/setting-up-for-the-first-time.html)
2. 把 Tracker 2.0 安装到 PPGun 对应底座。使用接收器时，先把接收器接到 Windows 电脑，再在 SteamVR 选择「设备 → 配对控制器」，按 Tracker 电源键约两秒进入配对。确认 Tracker 指示灯常绿，SteamVR 窗口有 Tracker 图标，移动外设时追踪正常。[HTC Tracker 2.0 配对说明](https://www.vive.com/us/support/wireless-tracker/category_howto/pairing-vive-tracker.html)
3. 在 SteamVR 桌面窗口打开「设置 → OpenXR」，将 SteamVR 设为当前 OpenXR 运行时，再启动 Windows 上的 Edge 或 Chrome。较旧的 SteamVR 版本可能在「开发者」设置中显示这个选项。若「控制器 → 管理追踪器」提供手持用途选项，可记录当前设置后选择手持角色再对照测试。[VIVE PC VR OpenXR 文档](https://developer.vive.com/resources/openxr/openxr-pcvr/overview/) · [Valve Tracker 角色说明](https://github.com/ValveSoftware/openvr/blob/master/docs/Driver_API_Documentation.md)

## 运行并测试

把试玩包拷到 Windows 电脑并完整解压。双击解压目录里的 `Start-VR.cmd`，保持启动窗口开启。它使用 Windows 自带的 PowerShell，测试页会在默认浏览器中打开。也可以复制 [输入测试页地址](http://127.0.0.1:8127/xr-check.html) 到 Edge 或 Chrome。

点「进入 VR 测试」，先用原装 VIVE 手柄测一次。退出后关闭原装手柄，只保留装着 Tracker 的 PPGun，再进入测试。

游戏、圆靶和十字测试使用基础画面图层 `XRWebGLLayer`。若记录停在 `visible-blurred`，关闭头显内的 SteamVR 菜单或其他提示，将测试切回前台，输入才会继续交给网页。[WebXR 会话可见状态](https://immersive-web.github.io/webxr/#enumdef-xrvisibilitystate)

如果圆靶仍显示“页面没有响应”，在 Windows 桌面浏览器结束上一轮会话，再点「只测头显画面」。若头显内看到青色背景和白色十字，把结果连同圆靶的启动记录发回。若两项都无画面，等十秒提示出现后复制记录，再用同一浏览器打开 [WebXR 标准示例](https://immersive-web.github.io/webxr-samples/immersive-vr-session.html) 做对照。

在头显里左右转动外设，观察青色线是否跟着移动。瞄准圆靶，靶变黄后扣下并松开扳机，命中时会闪绿。重复三次后退出，在电脑上复制记录。通过条件为枪身移动时瞄准线持续跟随，并且来自同一输入源的按下、松开、带位姿的按下和命中计数都随三次操作增加。浏览器报告的配置字符串是输入类型标识，实际设备由单独开关设备的对照确认。 [WebXR 输入规范](https://immersive-web.github.io/webxr/input-explainer.html)

两项通过后，打开 [余烬要塞](http://127.0.0.1:8127/)，在电脑上点「进入 VR」。戴上头显后扣扳机开始，瞄准无人机发射，长按连发。

## 按结果定位

| 看到的结果 | 检查位置 |
| --- | --- |
| SteamVR 里的 Tracker 不在线或丢追踪 | 检查接收器、配对、Tracker 电量和基站覆盖，先让 SteamVR 中的追踪稳定。 |
| 原装手柄对照也失败 | 检查 SteamVR 运行状态、OpenXR 运行时、Chrome 是否检测到 VR，以及头显内是否还停在 SteamVR 菜单。 |
| 原装手柄正常，Tracker 在 SteamVR 在线，但测试页无瞄准输入源 | 浏览器没有把这一配置当作 WebXR 瞄准设备提供给页面。记录角色并运行 [Tracker 原生诊断](TRACKER-TEST.md)。 [Chromium 的 OpenXR 输入文档](https://chromium.googlesource.com/chromium/src/+/HEAD/device/vr/openxr) |
| 有瞄准线，扣扳机计数始终是 0 | 在 SteamVR「设置 → 控制器 → 测试控制器」里查看该设备是否可选，若可选，观察扣扳机是否有信号。把 SteamVR 和网页两边的结果一起记录。 |
| 按下和松开有计数，带位姿的按下或命中始终是 0 | 查看两个信号是否来自同一输入源，再用瞄准线与圆靶位置核对朝向。如果是同源、但虚拟射线与外设指向有固定偏差，把偏差记录下来。 |

回报时提供头显型号、Tracker 在 SteamVR 的状态、原装手柄对照结果、PPGun 的瞄准跟随情况，以及测试页复制出来的记录。
