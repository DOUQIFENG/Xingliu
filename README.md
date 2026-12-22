# 星流 0.9

**[手机玩《逐暮》](https://douqifeng.github.io/Xingliu/race/)** · **[试一次物理预测](https://douqifeng.github.io/Xingliu/physics/)** · [修改赛车源码](https://douqifeng.github.io/Xingliu/?demo=race) · [项目工作台](https://douqifeng.github.io/Xingliu/) · [离线工作台](https://github.com/DOUQIFENG/Xingliu/raw/refs/heads/main/dist/Xingliu-0.9.html)

## 先预测碰撞，再真的打一球

打开[物理试验场](https://douqifeng.github.io/Xingliu/physics/)，换靶心或移动挡板。三个方向分别推演两秒，画面列出每条轨迹的终点距靶心多远。点任意方向再发射，结算显示实际结果和预测误差。可以故意选直行，观察球撞上中间的挡板后怎样反弹。

[试投.xing](teams/物理试验场/试投.xing) 中的 `滚动` 函数同时用于预演和实际运动。改变摩擦、弹性或者障碍物位置，两边一起生效。这里对照的是同一个离散物理模型的两次执行。`采用 仅推演` 让三条分支独立运行，结束时保留预测轨迹，现实中的球还在发球点。手动实现三份世界副本、保存与恢复随机种子、隔离音画副作用的工作由运行时负责。

## 用星流编写 3D 赛车

《逐暮》是面向 0.9 的低多边形赛车示例。选择赛道、赛制、车辆调校和辅助后点开始。默认自动油门，横屏时左手控制方向，右手可同时刹车、拉手刹或开氮气。电脑用方向键或 WASD，空格手刹，左 Shift 增压，R 复位，P 暂停。点「视角」可切换跟车、车头和高位镜头。声音在点击画面后启用。

| 文件 | 可以修改的内容 |
| --- | --- |
| [驾驶.xing](teams/逐暮/驾驶.xing) | 100 Hz 车辆模型、轮胎受力、三种赛制和对手四条车道的两秒预演 |
| [车身.xing](teams/逐暮/车身.xing) | 车漆、轮毂、车身姿态、尾灯和尾翼 |
| [赛道.xing](teams/逐暮/赛道.xing) | 相机、山脊、天际线、道路、路灯和雨 |
| [比赛.xing](teams/逐暮/比赛.xing) | 发车、暂停、结算、多点触控、合成配乐和引擎声 |

项目代码全部用 `.xing` 写。运行时用 JavaScript 实现，浏览器通过 WebGL 绘制三角形，通过 Web Audio 发声，缺少 WebGL 时使用软件深度缓冲。赛车沿用逐暮的车辆和对手逻辑，重新制作了场景、合成音效与操作界面。通用刚体求解器支持平移球体和轴对齐长方体。赛车的转向、载荷转移和侧滑另见驾驶模型。

[3D、物理、音频和触控接口](language.md#09--三维游戏) · [编辑物理试验场](https://douqifeng.github.io/Xingliu/?demo=physics) · [星港突围](https://douqifeng.github.io/Xingliu/?demo=future) · [派单软件](https://douqifeng.github.io/Xingliu/?demo=orders)


## 如果能预判三秒，这一步该怎么走？

打开星港突围，初始生命是 6。点「追击」能看到第三秒护盾归零。按生命旁的 **＋** 调到 7，追击就能撑满三秒，此时它的 15 点累计伤害最高。点一下战场，再从真实状态重新推演。选「查看源码」可以修改自己的策略。以下代码可单独运行。

~~~text
变量 生命 = 6
变量 伤害 = 0
令 决策 = 想象未来 3秒 {
  方案 追击 { 生命 -= 2; 伤害 += 5 }
  方案 伏击 { 生命 -= 1; 伤害 += 3 }
  方案 躲避 { 生命 += 2; 伤害 += 1 }
  始终 生命 > 0, "护盾耗尽"
  优先 最大 伤害
  观察 {生命: 生命, 伤害: 伤害}
  采用 首步
}
输出(决策.方案, 生命, 伤害)
~~~

输出「伏击 5 3」。星流分别运行三个未来，用同一初始状态和随机种子验证它们，记录首个违反条件的步骤。第三秒的伤害用于排序，现实只执行获胜方案的第一步。想保留全部三步可改用「采用 最优未来」。想看结果、保持业务状态不变，可用「采用 仅推演」。[完整语法与边界](language.md#08--时间分支)

[星港突围](teams/星港突围) 由星流代码绘制并按回合运行。拖动或点击参数会重新开局。战斗决策与绘图分别存放，方便直接把规则用在原有项目中。

[三轮派单](teams/三轮派单) 在软件与网页之间共享状态。点「自动派单」发 8 件，客货车两趟共 10 元，库存从 30 变成 22。一键撤销，所有持久字段一起恢复。把件数调到 18，连续派两单，第二单没有可行线路，库存和运费保持原值。工作台预览使用临时存档，关闭预览后请勿依赖它保存进度。

## 已有 Python 项目可以只用决策部分

下载完整仓库，在根目录运行下面的 Python 代码。需要 Node.js 18 以上和 Python 3.9 以上。无需安装第三方包。

~~~python
from bridge.xingliu import Xingliu

with Xingliu("teams/星港突围/战术.xing") as brain:
    print(brain.decide(初始生命=6)["方案"])  # 伏击
    print(brain.decide(初始生命=7)["方案"])  # 追击
~~~

[接口示例](bridge) · [Python 独立对照实现](bridge/reference.py) · [本机检查及计时结果](validation/future-results.json)

星流把分支隔离、过程约束、评分、提交与可视化放进同一个可执行规则。纯 Python 也能实现同样的战术。在这个小例子上，手写 Python 的计算更快。需要多处复用规则、比较落选路径或原子地提交多个字段时，可以先用一条规则验证收益。

~~~sh
node xing.js run teams/星港突围/战术.xing --trace
node xing.js study teams/三轮派单 --quick
node xing.js join teams/星港突围 --out 游戏.xing
node xing.js build 游戏.xing 游戏.html
python3 -B bridge/verify.py
node validation/future.js
~~~

单入口的纯脚本与游戏支持编译后的时间分支。含记忆、动作或多入口的程序由事务解释器运行。观察只描述你在程序中写出的模型，无法预测未建模的玩家行为、外部服务或现实事件。

## 550 组全过，为什么还会多扣血？

[在手机上打开隐藏伤害](https://douqifeng.github.io/Xingliu/?demo=audit)

游戏的样例都通过了，区间检查也证明生命值不会变成负数。星流找到另一条同样通过验收的规则，把两种算法放到相同输入下比较，发现 546 组输入中仍有 100 组结果不同。两种规则对奇数伤害的理解不同，作者才知道游戏应该采用哪一种。

1. 在橙色格子上点一下，可以看到具体数值。生命为 2，伤害为 1 时，应该剩 0 还是 1？
2. 选 0 可以保留奇数额外扣血的玩法。选 1 后查看修改，再点「采用并复验」。结果选择会写进一条新样例。
3. 点「导出 Python / JavaScript 测试」。参考值来自你采用的版本，包括 546 个区间输入和 2 个区间外样例。同一输入出现多次只保留一份。
4. 在现有项目里执行导出的文件，检查行为是否一致。测试函数在你自己的机器上运行。想重新体验，打开「帮助」并复制初始示例。

~~~sh
cd interop
python3 check_xingliu.py battle damage
node check_xingliu.mjs ./battle.mjs damage
~~~

把 damage 换成 odd_bonus，可以观察 100 项差异。离散输入上的结果相同不能证明其他输入也相同。参见[复核记录](validation/upgrade-results.json)。

## 写目标，让编译器选择实现

[打开自动装箱](https://douqifeng.github.io/Xingliu/?demo=goals)，点「运行程序」，拖动货量滑杆。

~~~text
目标 箱数(件数 在 0..240) 最小 0..20 预算 0 => 结果 * 12 >= 件数
目标 边长(件数 在 0..240) 最小 0..16 预算 256 => 结果 * 结果 >= 件数
~~~

编译器求出每个输入的可行结果，然后尝试生成公式、直接查表和分段查找。上面的第一个目标推导出向上取整。第二个目标使用 136 字节的分段数据，直接查表需要 964 字节。预算只限制整数表大小。可在箭头前写「优先 速度」选择本次微基准里更快的合格方案。

[打开动态画质](https://douqifeng.github.io/Xingliu/?demo=fps)，查看动画下方的实测帧率、画布分辨率和调节次数。在游戏或动画源文件顶部写「帧率目标 60」，浏览器就会根据连续帧间隔调整真实像素数量，游戏逻辑和输入坐标不变。设备性能和逻辑耗时仍可能使实际帧率低于目标。

## 手机和离线使用

用支持 JavaScript 的浏览器打开上方链接，无需登录。聊天应用的内置浏览器运行失败时，可选择「在浏览器中打开」。离线版可从下载目录用浏览器打开。想分享作品，点「导出」选择独立 HTML。想继续编辑，请导出完整备份并自行保管，里面包含源文件和失败记录。浏览器存储不足或在隐私模式下，请在关闭前完成备份。

在顶部项目菜单可以切换到星港防线、集市结算、精准靠岸、联合补全、星河之心和其他程序。工作台适用于有限数值规则、二维与三维互动和应用原型。它能生成受约束的函数，还不能从一句自然语言独立完成大型游戏。

## 电脑上运行

Node.js 18 或更高版本。工作台与核心不需要安装 npm 依赖。编译器源码位于 engine.js 和 compiler/*.inc，改动 inc 后需重新链接。构建时会更新根目录的 index.html。

~~~sh
npm run build
npm test
npm run verify:upgrade
node xing.js study teams/隐藏伤害 --quick
node xing.js export-test teams/自动装箱 --name 箱数 --out check_xingliu.py
node xing.js lint teams/星港防线
node xing.js study teams/星港防线 --quick
node xing.js study teams/集市结算 --goal speed
node xing.js study teams/集市结算 --goal memory
node xing.js optimize teams/集市结算 --out 优化副本.json --history 集市.jsonl
node xing.js watch teams/精准靠岸 --history 靠岸.jsonl --quick
node xing.js join 优化副本.json --out 单文件.xing
node xing.js build 单文件.xing 运行.html
node xing.js desktop examples/本地清单.xing 本地清单.py
~~~

星港防线的原始项目故意留有反例，lint 会报告错误并返回非零状态。study 只给建议。optimize 每次写一个未占用的新文件。已采用的条件发生改变时，需要用 --reason 记录变更原因。watch 每隔 600 毫秒比较内容，检测到变动就再次评估，按 Ctrl+C 结束。历史文件为本地逐条追加的 JSONL，包含代码。不同项目请用不同的文件。--quick 跳过进程内存测试。在浏览器中勾选「停笔后自动推演」可获得类似体验。

多文件项目放在一个目录，用 project.json 的 files 字段按顺序列出文件名。工作台导出的项目 JSON 则直接内含文件正文，两个格式都能在命令行运行。所有文件按清单顺序共享名字，初始化仍有先后顺序。

## 验证范围

- 公式补全有固定的数值表达式搜索空间，最多同时处理四个目标。保证逐项检查有限整数输入，最多 4096 组。只要需要作者决定业务语义，工作台就会保留问题。
- 列表改写支持特定的纯筛选、映射和求和组合。按相同输入回放，对比输出、状态、控件树、绘图与声音指令。实际屏幕、声音设备、外部服务和未覆盖输入仍须另测。
- 调参时在验收页写明一个参数和最多 8 个值。项目最多有 20 个自定义场景，合计最多 480 步。没有可靠的验收条件时不能新建已验证版本。
- 浏览器不会测量整个进程的峰值内存。命令行在独立 Node 子进程中实测。运行计时排除了编译、检查样例和屏幕绘制。结果不可直接推算其他设备上的表现。
- 语言当前主要面向二维与三维互动、界面、静态网页和数值规则。桌面导出依赖 Python、Tk 和 Node。HTML 文件没有打包为 Android APK。

详见 [架构、证据与边界](ARCHITECTURE.md)、[语法说明](language.md) 和 [各项目源码](teams)。在线工作台通过 GitHub Pages 发布，使用 `gh-pages` 分支的根目录。更新站点时请把构建生成的 `index.html` 同步到该分支，将 `dist/Duskline.html` 和 `dist/Physics.html` 分别放入 `race/index.html` 和 `physics/index.html`，保留 `.nojekyll`。见 [GitHub 发布目录说明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

