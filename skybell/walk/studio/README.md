# 钟湾镇 · Blender 场景

[完整场景 Skybell-Town.blend](https://github.com/DOUQIFENG/Xingliu/raw/refs/heads/skybell-art/skybell/walk/studio/Skybell-Town.blend) · [单独角色 Aster.blend](https://github.com/DOUQIFENG/Xingliu/raw/refs/heads/skybell-art/skybell/walk/assets/Aster.blend)

用 Blender 4.3.2 打开整合场景。工程包含 110 个对象与 8 张内嵌贴图，单独下载即可编辑，不需要运行外部脚本。默认在相机视图，视口以实体模式显示材质色。按 Z 选择「材质预览」查看贴图，F12 用 Cycles 渲染当前帧。数字键盘 0 退出或返回相机。

03 号相机第 9 帧是旅人近景。角色采用独立的分段明暗材质，Eevee 材质预览与 Cycles 最终画面略有差异。Lids 驱动眼睑开合，LockL、LockR 和 Nape 驱动两侧鬓发与后发。第 32 帧可检查闭眼。

## 动作和装备

时间轴共 144 帧，每秒 30 帧。空格播放。角色采用原地运动，方便在动作编辑器里查看。跑步期间位置不沿街道前进。

| 帧 | 动作 |
| --- | --- |
| 1–36 | 待机、呼吸、眨眼、发束与围巾摆动 |
| 37–93 | 原地跑步 |
| 94–100 | 停步 |
| 101–115 | 第一次挥剑 |
| 116–130 | 反向挥剑 |
| 131–144 | 收剑回正 |

- 旅人使用 24 根骨骼与 39,240 顶点的蒙皮网格。选 Aster 并进入姿态模式。若想看骨骼，在视口右上打开叠加显示，再启用骨架的「在前面」选项。
- 直剑随 GripR 运动。11 号集合放有其他职业工具，包括双拳套、盾、枪、弓、兽笛、药瓶、琴、锤、锅、剪刀和钓竿。备用物件都已挂在手骨上，默认隐藏。换装备时请同时切换视口与渲染可见性。时间轴仅烘焙了剑士动作。
- 雪狐、晶灵和采集物为静态模型。街区含 39 栋可以分别选择的房屋，建筑主要为外立面。选中一栋房子进入编辑模式，鼠标放到要调整的部分，按 L 选择相连的几何体。
- 选择 10 号集合中的相机，再按 Ctrl + 数字键盘 0。01 是旅人与雪狐，02 是全镇俯视，03 是剑士近景。
- 远山和悬岛使用全景背景筒。湖面、材质与光照按 Blender 重建。实时交互与游戏逻辑保留在上一层浏览器项目中，编辑工程不会自动改写游戏。

## 复现

仅重新生成工程时才需要以下步骤。在 walk 目录运行。脚本读取原有 world.js、actor.js、game.js 与 assets，区分每栋建筑并保留原游戏的装备挂点。导出阶段的中间文件在 studio/.stage。

```sh
npm ci
npm install --no-save --no-package-lock playwright
npx playwright install chromium
node studio/export.cjs
blender --background --factory-startup --python-exit-code 1 -P studio/assemble.py
blender --background studio/Skybell-Town.blend --python-exit-code 1 -P studio/verify.py
```

如有现成的 Chromium，可设置 CHROME_PATH。组装脚本使用 assets/Aster.blend 作为基础，默认保护同名整合工程。重新生成前先将原整合工程另存。确实需要覆盖时才在组装命令最后添加 `-- --rebuild`。

验证脚本检查内嵌贴图、蒙皮修改器、场景物件和骨骼动画。该场景已复制到独立空目录并在 Blender 4.3.2 重开验证。
