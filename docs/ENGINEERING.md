# 十波防守构建与集成

## VR-014 本地基线

| 项目 | 核对结果 |
| --- | --- |
| Windows x64 候选 | `/private/tmp/VR-PPGun-Ten-Waves-Candidate.zip`，41 个文件，完整性检查通过 |
| 原包标识 | `win-x64-local-0a1a4a5d2596` |
| 原包 SHA-256 | `0a1a4a5d2596a0c4eb79a60855ca2be3a92979cc2b4166d04949bfc882599505` |
| 源文件比对 | 开工时 36 个文件逐字节一致。另有 5 个根目录 `.cmd`／`.ps1` 脚本在候选包内为 CRLF，在工作区为 LF，统一换行后内容一致。任务推进期间工作区的 `docs/STATUS.md` 已更新，复现时取原包中的版本。 |
| Git | `main` 尚无提交，索引为空，项目文件未跟踪。`user.name`、`user.email` 均无配置，Git 无法解析作者或提交者身份。远端列表为空。 |

原包目前位于本机临时目录。00 总控移交 Windows 验证时，应保存原包并随包记录上述标识与 SHA-256，避免临时目录清理后失去基线。

## 运行与编译

网页原型直接使用 `prototype/` 中的静态文件。Three.js 0.180.0、音频和所需许可随包提供。Mac 桌面预览在源目录运行 `python3 -m http.server 8127 --bind localhost --directory prototype`，然后用浏览器打开 `http://localhost:8127/`。

Windows x64 完整解压后，保留启动脚本、`prototype/` 和 `native/` 的相对位置。Windows 使用自带的 64 位 Windows PowerShell，试玩包无需另装 Python 或预编译原生桥。

| 入口 | 用途 |
| --- | --- |
| `Start-VR.cmd` | 启动本机服务，默认打开 `http://127.0.0.1:8127/xr-check.html`。同一服务的 `/` 是桌面游戏入口，`/pc-input-check.html` 是独立 PC 输入检查。 |
| `Start-PPGun-VR.cmd` | 在 SteamVR 运行时启动。`Start-VR.ps1` 用 `Add-Type` 编译 `native/` 下的三个 C# 源文件，装载随包提供的 x64 `openvr_api.dll`（OpenVR SDK v2.5.1）和动作清单，再打开 `http://127.0.0.1:8127/?ppgun=1`。在 Edge 中使用这个地址进入 VR。 |
| `Test-Tracker.cmd` | 退出浏览器的 VR 会话，保留 SteamVR 后运行。脚本即时编译原生诊断工具，将 `tracker-report-*.txt` 写入解压目录。 |

试玩时保持启动器开启。切换启动方式前用 `Ctrl+C` 结束旧启动器，释放默认端口 `8127`。头显、Tracker 角色和 SteamVR OpenXR 设置见 [真机试玩说明](PCVR-TEST.md) 与 [原生诊断](TRACKER-TEST.md)。

## 在 macOS 打包 Windows 试玩包

在指定源目录中使用 Python 3、`unzip` 和 `shasum` 执行以下步骤。当前仓库没有专用打包脚本。下方命令复现候选包的文件布局及脚本换行。

**重打当前候选。** 先核对原包 SHA-256，再解压到临时目录作为打包源。这一步保留候选打包当时的项目台账。

```sh
baseline_zip='/private/tmp/VR-PPGun-Ten-Waves-Candidate.zip'
baseline_hash='0a1a4a5d2596a0c4eb79a60855ca2be3a92979cc2b4166d04949bfc882599505'
commit=''
build_id='win-x64-local-0a1a4a5d2596'
output_dir=$(mktemp -d /private/tmp/vr-package.XXXXXX)
source_root="$output_dir/source"
output="$output_dir/VR-PPGun-Ten-Waves-Repack.zip"
printf '%s  %s\n' "$baseline_hash" "$baseline_zip" | shasum -a 256 -c - &&
  unzip -q "$baseline_zip" -d "$source_root"
```

**从已提交版本打包。** 在指定提交的任务检出目录执行，导出该提交并把导出目录作为打包源。首轮使用 `rc01`，同一提交重新发包时递增 `rc` 序号。日期按北京时间计算。

```sh
commit=$(git rev-parse --verify 'HEAD^{commit}')
revision=$(git rev-parse --short=12 "$commit")
build_day=$(TZ=Asia/Shanghai date +%Y%m%d)
build_id="win-x64-${build_day}-g${revision}-rc01"
output_dir=$(mktemp -d /private/tmp/vr-package.XXXXXX)
source_root="$output_dir/source"
output="$output_dir/VR-PPGun-Ten-Waves-${build_id}.zip"
mkdir "$source_root" &&
  git archive --format=tar --output="$output_dir/source.tar" "$commit" &&
  tar -xf "$output_dir/source.tar" -C "$source_root"
```

**生成和校验 ZIP。** 完成上面对应的准备步骤后，在同一终端执行。

```sh
python3 - "$source_root" "$output" "$build_id" "$commit" <<'PY' && unzip -tq "$output" && shasum -a 256 "$output"
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

source, output, build_id, commit = sys.argv[1:]
root = Path(source)
windows_scripts = [
    'Start-VR.cmd', 'Start-VR.ps1', 'Start-PPGun-VR.cmd',
    'Test-Tracker.cmd', 'Test-Tracker.ps1',
]
required = [
    'README.md', 'AGENTS.md', *windows_scripts,
    'docs/PCVR-TEST.md', 'docs/TRACKER-TEST.md', 'docs/STATUS.md', 'docs/1.png',
    'prototype/index.html', 'prototype/xr-check.html', 'prototype/pc-input-check.html',
    'prototype/vendor/LICENSE.three.txt', 'prototype/assets/CREDITS.txt',
    'prototype/assets/Q009-LICENSE.txt', 'native/actions/actions.json',
    'native/vendor/openvr_api.dll', 'native/vendor/LICENSE.openvr.txt',
]
for name in required:
    if not (root / name).is_file():
        raise SystemExit(f'Missing package file: {name}')

names = set(required)
for directory in ('prototype', 'native'):
    for path in (root / directory).rglob('*'):
        relative = path.relative_to(root)
        if path.is_file() and all(not part.startswith('.') for part in relative.parts):
            names.add(relative.as_posix())

with ZipFile(output, 'x', compression=ZIP_DEFLATED) as package:
    for name in sorted(names):
        data = (root / name).read_bytes()
        if name in windows_scripts:
            data = data.replace(b'\r\n', b'\n').replace(b'\n', b'\r\n')
        package.writestr(name, data)
    if commit:
        package.writestr('BUILD.txt', f'Build: {build_id}\r\nCommit: {commit}\r\n')
PY
```

复现当前候选时，按 ZIP 内路径逐文件比较解压内容。压缩参数、条目顺序和时间戳会影响 ZIP 的整体 SHA-256。当前原包用 `win-x64-local-0a1a4a5d2596` 指认，重打包的验证记录应注明 `Repack` 并附上实际 ZIP 的 SHA-256。后续候选以文件名和根目录 `BUILD.txt` 中的构建标识关联完整提交 SHA。发包和测试回报都记录构建标识、完整提交 SHA（当前原包填「无」）及实际 ZIP 的 SHA-256。在 Windows 可用 `Get-FileHash -Algorithm SHA256 -LiteralPath <ZIP路径>` 核对。

发给 05 测试前，在 Windows 空目录解压，先确认输入测试页和游戏首页可打开，再核对脚本能启动 PPGun 模式以及原生诊断能生成报告。VR-011 与 VR-013 按任务卡记录设备型号、SteamVR／OpenXR、浏览器版本和实际构建。

## VR-014 验证记录

- macOS 15.7.3（arm64）、Python 3.9.6 上执行了原包校验、解压和重打包。重打包通过 ZIP 完整性检查，41 个文件的路径和内容均与原包逐字节一致。核对了 Windows 启动器的 21 个静态路由及动作清单引用的 2 个绑定文件。
- 在进程内调用 Python 静态服务的请求处理器，首页、两个诊断入口、主模块、Three.js 和三个音频文件均返回预期内容。当前沙箱禁止绑定监听端口，实际浏览器预览未覆盖。Windows PowerShell 原生编译、SteamVR 和 VIVE／PPGun 操作留给 Windows 测试环境验证。
- 五个任务分支名均通过 `git check-ref-format --branch`。Git 导出命令已通过 shell 语法检查。实际提交导出、独立检出与 PR 验证待集成基线接通。

## 独立检出与 PR 顺序

1. **VR-002 接通集成基线。** 由用户提供 Git 作者姓名和邮箱，并确认 GitHub 所有者、仓库地址、使用现有仓库还是新建仓库、访问方式及权限。01 工程先审查拟纳入基线的路径。若现有远端已有历史，先查远端默认分支和历史，由 00 总控确认导入方案。经确认后，以获准的首个集成提交固定 `main`。当前缺少身份、远端信息及首个提交，无法验证远端可达性或从 `main` 创建任务检出。
2. **各任务使用独立检出。** `main` 有已确认的提交后，由 00 总控先登记基线提交和文件归属，再为各任务从同一提交准备独立目录。使用 Codex 的工作树功能，或在终端从主检出运行 `git worktree add -b task/vr-012-input ../VR-vr-012 <基线提交SHA>`。设计、硬件和测试若各自有文件要提交，分别使用 `task/vr-010-design`、`task/vr-011-hardware`、`task/vr-013-qa`。提交前用 `git worktree list` 和 `git status --short --branch` 核对所在检出和分支。`docs/STATUS.md` 由 00 总控负责。VR-012 修改 `native/` 前由 00 总控协调。
3. **先验收依赖，再合并实现。** VR-014 工程文档可作为任务 PR `task/vr-014-engineering` 交审。VR-010 设计与 VR-011 硬件可并行，VR-013 可先提交测试矩阵。00 总控先确认设计验收条目、硬件约定与共享文件归属，再让 VR-012 从含已批准依赖的 `main` 开工。VR-012 PR 标注任务编号、基线提交、改动范围、验证结果和候选标识。05 对该候选完成正式回归，再由 00 总控审核、协调合并并作发布判断。若合并后的 `main` commit 用于发包，从该提交重新标识、打包并核对正式发布件。
