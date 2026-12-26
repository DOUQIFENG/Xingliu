# 星界纪元 · 钟湾镇

**第 1 轮美术预览已交付，等选方向。** 两版为原创 AI 概念图，人物与环境合在一张图中。没有可操作角色、可漫游的城镇或成品网格。项目名、角色造型、时间与天气仍可调整。

接手时请先读[交接说明](HANDOFF.md)，在 `skybell-art` 分支的 `skybell/` 中继续。当前只比较二次元旅人与写实山城的融合效果。尚未选定 A、B 或日夜并存。

[原图 A](art/A-day.png) · [原图 B](art/B-dusk.png) · [Blender 参考工程](Skybell-Reference.blend) · [对比页源码](index.html)

## A · 晴昼

观察发丝亮边、肩披的明暗分区、靴底长投影，以及通往钟楼的石板路是否清晰。

![晴昼。佩剑旅人回望，山谷另一侧可见钟楼、石桥与悬岛。](art/A-day.png)

## B · 雨暮

同机位意图，保留短发、橙色围巾与佩剑。观察路灯怎样照亮脸颊与衣袖，以及脚边积水是否承接了人物和灯光。

![雨暮。湿石板反射夜灯，湖面映出暖色桥灯与蓝调天空。](art/B-dusk.png)

## 查看方法

- 直接看图可点上面的 A、B 原图，均为 1672 × 941。GitHub 文件页只预览 HTML 代码。
- 本地保留 `index.html` 与 `art/` 的相对位置，用浏览器打开。左右拖动分割线，或点晴昼、分屏、雨暮。竖屏下方单独放大细节。电脑按 1、2、3 切换。
- 在本目录运行 `node bundle.mjs` 可生成单文件离线版 `Skybell.html`，方便传到手机。两图原始 PNG 字节均内嵌，无外部依赖。
- Blender 4.3.2 中打开参考工程，切换顶部场景选择框的 A 和 B。相机背景只在视口内显示，按 F12 不会渲染原画。详见交接说明。

## 进度 · 2026-12-26

| 提交 | 已完成 |
| --- | --- |
| [01](https://github.com/DOUQIFENG/Xingliu/commit/77de8512d3183ae937b3c9cf5f3d3b41803c8dc2) | 确定范围，建立独立分支和进度记录 |
| [02](https://github.com/DOUQIFENG/Xingliu/commit/6478ffde22bafef9e1c7f3f6699a9476c6db6611) | A 晴昼原图 |
| [03](https://github.com/DOUQIFENG/Xingliu/commit/34fd1e7732c7462a0d3f20a51cfc1ddba1dee739) | B 雨暮原图 |
| [04](https://github.com/DOUQIFENG/Xingliu/commit/74fdc2182c5cdc6b778344306f2c017c702c8d44) | 同步分屏、五处细节与离线打包 |
| [05](https://github.com/DOUQIFENG/Xingliu/commit/09eaa052c1f5f574362dd81b1816cacbe2add79d) | 9 组视口的浏览器模拟测试与复测脚本 |
| [06](https://github.com/DOUQIFENG/Xingliu/commit/436cfe0b3b4241eeb8d280e10522364faaa8cebe) | Blender 双场景构图、姿态线、地标和灯光起点 |
| 07 | 汇总交接说明和复现步骤，等用户选择 |

[查看该目录最新提交](https://github.com/DOUQIFENG/Xingliu/commits/skybell-art/skybell)
