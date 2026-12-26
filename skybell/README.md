# 星界纪元 · 钟湾镇

**已选定 A 晴昼。** 以二次元人物、写实湖畔城镇和清晰日光为美术基准。B 雨暮保留为早期对照。本轮加入 12 种职业和 66 对联动设定。人物是职业示例，性别和外貌不作为职业门槛。

接手请读[交接说明](HANDOFF.md)，继续使用 `skybell-art` 分支的 `skybell/`。

## 当前开发 · 旅人重制

- 26 · 保持晴昼原画的短发、橙色围巾和海军蓝披肩。重建人物造型、服饰、绑定过渡和动作，再统一替换游戏及 Blender 工程并执行回归测试。可玩包在整合验证后更新。

- 27 · [角色建模源文件](walk/avatar.py) 已完成重制。Blender 4.3.2 生成 39,084 个顶点和 24 根骨骼，增加眼睑、两侧鬓发及后发控制。已分别检查正面、侧面和背面。正在同步实时材质和动画。旧试玩包暂时保留。

- 28 · 完成 24 骨骼角色和整合场景。增加闭眼线条和眨眼动画后，网格为 39,240 个顶点。已在独立目录用 Blender 重新验证 144 帧时间轴、骨骼权重、8 张内嵌贴图与握剑挂点。后续更新离线包和游戏内查看功能。

- 29 · 新增可旋转的游戏内角色查看和跑动预览。补齐鸢盾、七弦琴、钓竿等职业装备的细节，同步整合场景。已通过骨骼、职业切换、全部试炼和存档回归测试，正在复核手机横竖屏与离线包。

## 早期 Blender 交付记录

[场景、时间轴和装备切换说明](walk/studio/README.md) · [下载完整工程](https://github.com/DOUQIFENG/Xingliu/raw/refs/heads/skybell-art/skybell/walk/studio/Skybell-Town.blend)

- 22 · [角色原始工程](walk/assets/Aster.blend) 已在 Blender 4.3.2 重新打开。包含 20 根骨骼的 Aster 与蒙皮网格 Traveler。正在将实际游戏街区和武器整理进同一工程。旧版 Skybell-Reference.blend 仅用于对齐构图。

- 23 · [场景提取脚本](walk/studio/export.cjs) 已从运行时提取 100 组物件和 144 帧姿态。正在生成可独立打开的 Blender 场景。

- 24 · [下载已整合的 Blender 工程](https://github.com/DOUQIFENG/Xingliu/raw/refs/heads/skybell-art/skybell/walk/studio/Skybell-Town.blend)。已验证 110 个对象、8 张内嵌贴图、3 个相机、20 根骨骼及 144 帧动作。场景和角色均为可编辑三维数据，远山与悬岛使用背景筒。
- 25 · 整合工程已从空目录重开，验证纹理、动作与握剑挂点，并完成相机试渲染。

## 第 3 轮 · 晨钟试炼 0.1

**[下载 3D 试玩包](https://github.com/DOUQIFENG/Xingliu/raw/refs/heads/skybell-art/skybell/walk/Skybell-Walk.zip)** · [操作和构建](walk/) · [接手当前版本](HANDOFF.md)

解压，用浏览器打开 Skybell-Walk.html。角色可走动、闪避和更换装备。可从战斗、调药、演奏、锻造、料理、裁衣和钓鱼中任选三项，收集钟印，过桥敲钟。只有一位角色，每次使用一个职业。图鉴的双职业联动还没有进入 3D 版。

### 开发记录

- 15 · 在独立目录 walk 搭建晴昼 3D 样片。先做带骨架的剑士与湖畔小镇，再接入触屏、键鼠和职业操作。旧版图鉴及原画保留。
- 16 · 新增宽幅湖面远景与石板、陶瓦、石墙和木板四种材质原图。
- 17 · [Blender 剑士](walk/assets/Aster.blend) 与 GLB 已生成，含 20 根骨骼、双手挂点和分段围巾，建模源码见 [avatar.py](walk/avatar.py)。
- 18 · [街区生成源码](walk/world.js) 已提交。浏览器中完成首次 3D 出图。
- 19 · [操作样片](walk/) 可本地构建，支持十二种职业切换。
- 20 · 垂钓要控制鱼线，烹饪要把握两面火候，裁缝要依次走针。优化移动端阴影和取景。
- 21 · 已交付离线试玩包。浏览器模拟触控、七项试炼、地图连通和存档回归通过，未在安卓真机测试。

## 第 2 轮 · 职业与人物

**从[职业图鉴](roles/)开始。** 下载分支，在本地打开 `skybell/roles/index.html`。点主职或副职头像，然后切换职业组并点人物。任意两种不同职业都可组合，生活职业也能当主职。对调主副职后，主要技艺和辅助专长改变，组合主题保留。可试试「盾卫 × 铁匠」「驯兽师 × 吟游诗人」「渔夫 × 厨师」。这是可交互的职业设计预览，暂未实现实际战斗、生产和交易。

### 阶段记录

- [x] 08 · 确定 A 晴昼。设定近战、远程及支援、生活三组人物，每组四人。职业组合为本轮设计提案。
- [x] 09 · 近战原画，剑士、盾卫、长枪手和拳师。
- [x] 10 · 远征原画，弓手、驯兽师、药师和吟游诗人。
- [x] 11 · 生活原画，铁匠、厨师、裁缝和渔夫。
- [x] 12 · [职业数据](roles/roles.js) 现有 12 种主业、12 种副业能力与 66 对专属联动设定。已验证所有 132 种主副顺序。
- [x] 13 · [职业图鉴源码](roles/index.html) 和 [打包工具](roles/pack.cjs) 已提交。可选主副职、切换职业组、随机搭配、查看原画与收藏。
- [x] 14 · 验证目录版和离线单文件，补充[复测脚本](roles/check.cjs)及交接流程。

[原图 A](art/A-day.png) · [原图 B](art/B-dusk.png) · [Blender 参考工程](Skybell-Reference.blend) · [对比页源码](index.html)

### 01 · 近战

![近战原画，剑士、盾卫、长枪手和拳师](roles/front.png)

### 02 · 远程与支援

![远征原画，弓手、驯兽师、药师和吟游诗人](roles/field.png)

### 03 · 生活

![生活原画，铁匠、厨师、裁缝和渔夫](roles/craft.png)

## A · 晴昼

观察发丝亮边、肩披的明暗分区、靴底长投影，以及通往钟楼的石板路是否清晰。

![晴昼。佩剑旅人回望，山谷另一侧可见钟楼、石桥与悬岛。](art/A-day.png)

## B · 雨暮（早期备选）

同机位意图，保留短发、橙色围巾与佩剑。观察路灯怎样照亮脸颊与衣袖，以及脚边积水是否承接了人物和灯光。

![雨暮。湿石板反射夜灯，湖面映出暖色桥灯与蓝调天空。](art/B-dusk.png)

## 查看方法

- 直接看图可点上面的 A、B 原图，均为 1672 × 941。GitHub 文件页只预览 HTML 代码。
- 本地保留 `index.html` 与 `art/` 的相对位置，用浏览器打开。左右拖动分割线，或点晴昼、分屏、雨暮。竖屏下方单独放大细节。电脑按 1、2、3 切换。
- 在本目录运行 `node bundle.mjs` 可生成单文件离线版 `Skybell.html`，方便传到手机。两图原始 PNG 字节均内嵌，无外部依赖。
- Blender 4.3.2 中打开参考工程，切换顶部场景选择框的 A 和 B。相机背景只在视口内显示，按 F12 不会渲染原画。详见交接说明。

## 第 1 轮进度 · 2026-12-26

| 提交 | 已完成 |
| --- | --- |
| [01](https://github.com/DOUQIFENG/Xingliu/commit/77de8512d3183ae937b3c9cf5f3d3b41803c8dc2) | 确定范围，建立独立分支和进度记录 |
| [02](https://github.com/DOUQIFENG/Xingliu/commit/6478ffde22bafef9e1c7f3f6699a9476c6db6611) | A 晴昼原图 |
| [03](https://github.com/DOUQIFENG/Xingliu/commit/34fd1e7732c7462a0d3f20a51cfc1ddba1dee739) | B 雨暮原图 |
| [04](https://github.com/DOUQIFENG/Xingliu/commit/74fdc2182c5cdc6b778344306f2c017c702c8d44) | 同步分屏、五处细节与离线打包 |
| [05](https://github.com/DOUQIFENG/Xingliu/commit/09eaa052c1f5f574362dd81b1816cacbe2add79d) | 9 组视口的浏览器模拟测试与复测脚本 |
| [06](https://github.com/DOUQIFENG/Xingliu/commit/436cfe0b3b4241eeb8d280e10522364faaa8cebe) | Blender 双场景构图、姿态线、地标和灯光起点 |
| 07 | 汇总交接说明和复现步骤，后续已选 A |

[查看该目录最新提交](https://github.com/DOUQIFENG/Xingliu/commits/skybell-art/skybell)
