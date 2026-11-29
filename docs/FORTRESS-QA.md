# VR-013｜余烬要塞十波防守测试

2026-11-29 · 05 测试｜质量与发布 · 候选基线

测试包为 `/private/tmp/VR-PPGun-Ten-Waves-Candidate.zip`，SHA-256 为 `0a1a4a5d2596a0c4eb79a60855ca2be3a92979cc2b4166d04949bfc882599505`。从该 ZIP 独立解包执行本机检查。正式发布回归等待 04 交付 VR-012 的带版本候选。以下预期取自当前候选，收到 00 确认的设计验收条目、硬件约定和目标环境后，按正式候选更新。

## 测试矩阵

逻辑自动化用固定随机源和时间步验证游戏状态。桌面浏览器与模拟头显验证操作、界面和模拟输入链路。Windows 栏的结果均待真机执行。

| 编号与场景 | 逻辑自动化 | 桌面浏览器与模拟头显 | Windows VIVE 真机 |
| --- | --- | --- | --- |
| QA-01 十波通关 | 逐波核对波次、敌人数和护盾。第 1–9 波清场后结算并等待确认，第 10 波直接胜利，无第 11 波。 | 正式回归用正常入口完成一局，检查波次、剩余敌人和胜利结算中的分数、击落数、命中率。模拟头显复核波间面板与结算可读性。 | 仅用 PPGun 通关一局，逐波记护盾、补给和异常，保留第 10 波及胜利结算证据。 |
| QA-02 失守与重开 | 护盾归零只触发一次失败，清掉敌人、投射物和待生成队列。胜败后均从第 1 波、100% 护盾、30 发主武器、1 发榴弹和零升级重开。 | 走失败与胜利两个重开入口，核对结算及 HUD 复位。 | 放任敌人攻破核心，从失败面板扣扳机重开。在通关局重复一次，确认开局只触发一次。 |
| QA-03 主武器装填 | 30 发打空后自动装填，装填中拒绝发射与重复装填，完成回到 30。提前装填可用，满弹匣时拒绝。 | 鼠标长按连发、松开停止。用 `R` 提前装填，再打空观察 HUD 和提示，与逻辑状态一致。 | 用扳机验收单扣、长按、松开及打空自动装填。若 VR-012 提供 PPGun 提前装填操作，按交付说明补测。 |
| QA-04 榴弹 | 初始 1 发，扣发后为 0，产生一次爆炸，约 1.65 秒自动补回 1 发。 | 桌面用 `G`，模拟头显用 Grip 切换。持续按住发射跨过补弹完成，只发一发，松开后再次扣发。验证发射物、爆炸和两种武器的独立弹量。 | 在第一波和高负载波次各重复，确认榴弹出现在预期虚拟发射点，装填中无第二发，长扣跨补弹只发一发。 |
| QA-05 补给与升级 | 清场奖励为 `80 + 5 × 波次`，击落按敌种给补给。主武器与榴弹起价分别为 70、65，每升一级加价 35，上限各 3。核对升级效果、余额、满级与波内拒购。 | 核对桌面与模拟 VR 面板的价格、禁用态、扣款、下一波；空白区域扣扳机无购买。 | 用青线逐项购买，记录触发前后余额与等级。扣住扳机通过面板或开启下一波时，检查重复购买及意外连发。 |
| QA-06 防空炮与碉堡 | 防空炮起价 85、碉堡 70，每级涨价 35、各限 2 座。防空炮自动拦截并归属击落与奖励。碉堡每次部署回 18 护盾、上限 100，每座减伤 18%，伤害向上取整。 | 先验证四个购买入口，核对两座设施的场景位置、可见数与升级状态同步，自动拦截有反馈。 | 在同一局部署两种设施各至少 1 座，分别观察拦截反馈和受击前后护盾。另测第二座、满额和重开后清空。 |
| QA-07 Grip 切换 | 验证主武器与榴弹双向切换，非法阶段拒绝。 | 注入 Grip 按下、持续按住、松开和再次按下。每次新按下一次切换。扳机若已按住，先松开再允许用新武器发射。 | 实物各做短按、长按和 Grip 与扳机叠加，记 HUD 与扣动、发射计数。复核波次开始、菜单切换、追踪恢复后无误发。 |
| QA-08 Thumb 与 Menu 移动 | 比较前进、后退、相反输入抵消及平台边界。 | 模拟 Thumb 前进、Menu 后退、各自松开即停及双按抵消。正式回归补测转头后方向随头显水平朝向、边缘限位、恢复焦点和重新绑键。 | 前后各按住并松开，面朝另一方向重复，再测试双按、平台边缘和离开、返回 SteamVR Dashboard。记录位移方向、停止与恢复情况。 |
| QA-09 枪口轴与双眼跟踪 | 用已知桥接位姿核对轴及发射方向的几何一致性。 | 模拟已知安装 `HTC +X = SteamVR −Y`，检查青线、虚拟枪身、虚拟弹道一致及双眼显示。覆盖新配置、已保存配置和需要手动校准的分支。 | 记录 Tracker 角色和固定安装方向，先用无保存配置进场，观察平举时的轴读数与青线。用场景中近、远参照物重复核对方向，再重进观察保存配置。两眼均查看枪身、青线和发射反馈。 |
| QA-10 头显与输入桥 | 分别核对位姿、动作活跃、扳机按下与松开、过期数据处理。 | 模拟追踪中断、扳机按住时恢复、会话失焦和退出。恢复后须先松开并重新扣动才发射。 | 分开记录头显有效帧、Tracker 位姿、按下／松开和实际发射。关闭原装手柄做 PPGun 主测，再单独做原装手柄对照。暂时遮挡 Tracker 或打开 Dashboard，检查恢复后无误发和卡键。 |
| QA-11 音频 | 核对三份 Ogg 可解码且含有效信号，随包附来源和许可。 | 用正常启动手势测试首发、连续发射、榴弹发射与爆炸、装填起止、命中、波间和胜败。验证静音与恢复及重新进入 VR 后的声音。 | 核对实际输出到 VIVE 的设备，记录首发是否缺声、音画同步、高负载时提示是否可辨、静音／恢复与重连。听感按确认后的设计条目验收。 |
| QA-12 帧率与稳定性 | 记录模拟运行是否出现未捕获异常。 | 桌面记录 `requestAnimationFrame` 间隔和采样条件。模拟头显检查左右眼绘制路径和会话退出。 | 录制 SteamVR 应用与合成器帧时间，按下方采样方案记录帧率、掉帧和重投影。在实际头显中观察卡顿、黑帧和可读性。 |

## 本机基线结果

环境为 macOS 15.7.3（24G419，arm64）、Node.js 24.22.3、WKWebView 及 Chrome 158.0.8127.89。Node 测试直接导入 ZIP 中未修改的模块。浏览器使用临时副本，添加只供测试脚本读取和布置状态的入口。模拟头显使用双眼 WebXR 会话及模拟本机输入桥数据。面板用例通过设置补给和清场状态到达波间，其覆盖范围为操作链路。

| 检查 | 本次证据与范围 |
| --- | --- |
| 包与语法 | ZIP 完整性检查通过。项目根层 `prototype/*.mjs` 均通过 `node --check`，三个 SteamVR 动作 JSON 可解析。 |
| QA-01、02｜确定性逻辑 | 十波击落数为 6、7、8、9、9、10、11、12、13、14，共 99 架，分数 24,120，最终护盾 100%，其中防空炮完成 29 次击落。前 9 波进入补给，第 10 波胜利。无操作且主动确认进下一波的对照局在第 2 波失败，胜败后重开均复位。 |
| QA-03–06｜确定性逻辑 | 手动及自动装填、装填锁定、榴弹装填和爆炸事件通过。补给阶段限制、级数上限、余额不足、升级效果、两类部署及碉堡减伤通过。在独立的单碉堡对照局，第 2 波七次突破使护盾由 76% 降至 25%，符合逐次减伤和取整。 |
| QA-03–06｜桌面 WebKit | 开场 HUD 为 30 发。发射、`R` 提前装填、`G` 切换、发射键长按只发一枚榴弹且随后补弹通过。桌面面板可选择防空炮、碉堡和第 2 波。 |
| QA-04、06–10、12｜模拟头显 WebKit | 两眼视口均调用绘制，已知安装显示 `HTC +X = SteamVR -Y`，首扣开局并发射。Grip 长按只切换一次、再次按下切回，榴弹出现并补弹。Thumb 前进、松开即停，Menu 后退，两键相抵。追踪中断时模型隐藏，按住扳机恢复时未误发，松开后新扣可发射。射线选中防空炮、碉堡和下一波，且可退出会话。枪口实际对齐与双眼视觉检查待真机执行。 |
| QA-11｜离线音频 | Chrome Web Audio 解码三份候选音频成功，均有非零信号。主武器 1.500 秒（双声道），榴弹发射 0.700 秒（双声道），爆炸 1.395 秒（单声道）。包内有 `CREDITS.txt` 和 `Q009-LICENSE.txt`。实际游戏出声、混音与头显听感待测。 |
| QA-12｜桌面帧间隔 | WKWebView 窗口内容区 960 × 680，首波轻负载采样 120 个 `requestAnimationFrame` 间隔。中位数 17 ms，p95 为 18 ms，最大 19 ms。Windows VIVE 帧率、掉帧和重投影待测。 |

### 本机复跑

准备独立解包目录，复核候选哈希和基础语法。

```sh
vr_zip=/private/tmp/VR-PPGun-Ten-Waves-Candidate.zip
vr_qa=$(mktemp -d /private/tmp/vr-013-repeat.XXXXXXXX)
shasum -a 256 "$vr_zip"
unzip -tq "$vr_zip" && unzip -q "$vr_zip" -d "$vr_qa"
(
  cd "$vr_qa" || exit 1
  for vr_module in prototype/*.mjs; do node --check "$vr_module" || exit 1; done
  for vr_action in native/actions/*.json; do
    python3 -m json.tool "$vr_action" >/dev/null || exit 1
  done
  file prototype/assets/*.ogg
)
```

用 `python3 -m http.server 8127 --bind 127.0.0.1 --directory "$vr_qa/prototype"` 启动桌面试玩。在 `http://127.0.0.1:8127/` 按矩阵验证装填、面板、声音和重开，记录浏览器版本。桌面窗口保持前台，采集帧间隔时注明窗口尺寸、屏幕刷新率和采样时长。

<details>
<summary>在解包目录复跑十波胜败逻辑</summary>

```sh
(
  cd "$vr_qa" || exit 1
  node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { createGame, WAVES, DEFENSES } from './prototype/game.mjs';

const origin = { x: 0, y: 1.6, z: 0 };
const win = createGame(() => 0.5);
win.start();
assert.equal(WAVES.length, 10);
for (const [index, wave] of WAVES.entries()) {
  assert.equal(win.state.wave, index + 1);
  const kills = win.state.kills;
  for (let frame = 0; frame < 6000 && win.state.phase === 'wave'; frame++) {
    const enemy = win.state.enemies.reduce((nearest, current) =>
      !nearest || current.z > nearest.z ? current : nearest, null);
    if (enemy && enemy.z > -32) {
      const x = enemy.x - origin.x, y = enemy.y - origin.y, z = enemy.z - origin.z;
      const length = Math.hypot(x, y, z);
      win.shoot(origin, { x: x / length, y: y / length, z: z / length });
    }
    win.tick(0.02);
  }
  assert.equal(win.state.kills - kills, wave.types.length);
  assert.equal(win.state.phase, index === 9 ? 'won' : 'intermission');
  if (win.state.phase === 'intermission') {
    for (const { id } of DEFENSES) win.buy(id);
    assert.equal(win.nextWave(), true);
  }
}
assert.equal(win.state.kills, 99);
assert.equal(win.nextWave(), false);
const loss = createGame(() => 0.5);
loss.start();
for (let frame = 0; frame < 6000 && loss.state.phase !== 'lost'; frame++) {
  loss.tick(0.02);
  if (loss.state.phase === 'intermission') assert.equal(loss.nextWave(), true);
}
assert.deepEqual([loss.state.phase, loss.state.wave, loss.state.shield], ['lost', 2, 0]);
for (const game of [win, loss]) {
  game.start();
  assert.deepEqual([game.state.wave, game.state.shield, game.state.ammo, game.state.credits], [1, 100, 30, 0]);
}
console.log('通过：十波胜利、第二波失守、胜败后重开');
JS
)
```

</details>

本轮临时目录为 `/private/tmp/vr-013.ir0MPtzd`。自动化复跑可在该目录执行 `node logic.mjs` 和 `./browser-qa`（后者需要 macOS 图形会话），离线音频复跑可用 Chrome 打开 `audio-check.html`。原始输出在同目录的 `evidence/logic.log`、`evidence/browser.log` 和 `evidence/audio.log`。

## 正式回归与证据交接

1. 收到 04 的 VR-012 版本、完整候选包、改动及已知问题清单后，记录版本或提交和 ZIP SHA-256。关联 00 确认的 VR-010 验收条目与 VR-011 硬件约定。依次重跑逻辑、桌面／模拟头显、Windows VIVE 矩阵。
2. Windows x64 安装条件按 [PCVR 试玩说明](PCVR-TEST.md) 与 [Tracker 诊断](TRACKER-TEST.md)。用 `Start-PPGun-VR.cmd` 打开 Edge 的 `http://127.0.0.1:8127/?ppgun=1`，保留启动窗口。开始前记录 Windows、Edge、SteamVR、OpenXR 运行时、VIVE 头显型号、刷新率与渲染缩放、GPU 与驱动、Tracker 2.0 及其角色、PPGun 枪身标识和音频输出。位姿和扳机分别取证，诊断页或旧包数据只用于对照。
3. 帧率以运行时设置的头显刷新率为参考，单帧预算为 `1000 ÷ 刷新率` 毫秒。固定同一渲染设置，分别记录第 1 波、第 9–10 波有防空炮和榴弹爆炸的片段，以及一段波间操作。每段稳定采集约 30 秒，保存应用／合成器帧时间、实际 FPS、掉帧数、重投影比例、可见卡顿及发生波次；如采样可导出，记录 p95 和 p99 帧时间。发布性能门槛待 00 按确认的设备、刷新率与体验目标确定。
4. 每条结果记录矩阵编号、构建、环境、步骤、预期与实际、复现次数和日志／截图／帧时间采样位置。异常记录发生波次、输入与是否有可复现条件，由 04 修复并给出新构建，涉及硬件的证据关联 02。05 完成正式回归后将结果与未验证项交 00 作发布判断。

当前发布回归待 VR-012 交付。Windows VIVE 全部待测，包含完整十波胜败、装填和部署、枪口方向、动作绑定、实际声音和性能。本机基线仅适用于上文标识的候选包。
