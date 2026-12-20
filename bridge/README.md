# 让 Python 调用星流决策

把完整仓库放在本地，进入仓库根目录。需要 Python 3.9 以上与 Node.js 18 以上。以下命令无需联网或额外软件包。

~~~sh
python3 -B bridge/demo.py
python3 -B bridge/verify.py
python3 -B bridge/verify.py --bench
~~~

## 游戏

~~~python
from bridge.xingliu import Xingliu

with Xingliu("teams/星港突围/战术.xing") as model:
    decision = model.decide(初始生命=6)
    print(decision["方案"], decision["已执行步数"])
    print(decision["分支"][0]["原因"])
    batch = model.decide_many([{"初始生命": n} for n in [2, 6, 7]])
    print([d["方案"] for d in batch])
    result = model.run(params={"初始生命": 6}, fields=["生命", "伤害"])
    print(result["values"])  # 生命 5，伤害 3
~~~

## 派单

~~~python
from bridge.xingliu import Xingliu

with Xingliu("teams/三轮派单") as shop:
    a = shop.run(params={"件数": 18}, event="自动派单")
    b = shop.run(params={"件数": 18}, state=a["state"], event="自动派单")
    assert not b["decision"]["成功"]
    assert a["state"] == b["state"]
~~~

会话把本地项目读入一个常驻 Node.js 子进程，启动时编译一次。每次请求都创建独立运行时。代码修改后需重开会话。只加载自己信任的项目，不要把接口直接开放给任意上传的源码。请求和结果经本机管道传输。

- decide 适合初始化时就有决策的程序，参数名对应星流的「参数」。结果为含分支轨迹的字典。
- decide_many 保序，一批最多 64 组，默认种子 17，批量结果最多 200 万个 UTF-16 码元。不会缓存计算结果。
- run 支持 params、state、seed、view、event、fields、input_data。它初始化程序，可触发一个唯一命名的按钮，不会自动运行游戏帧。fields 只可读取已声明的全局数字、文本、布尔或空值。返回决策、标量、记忆快照、输出、提交次数和随机种子。要延续状态，请显式传回 state 和 seed。
- 所有请求最多 100 万个 UTF-16 码元。「外部数据」解析仍遵循语言内 JSON 的长度限制。错误请求抛出 ValueError。会话结束时关闭子进程。

## 复核方式

[独立 Python 版本](reference.py) 直接计算三步战术和最少运费。verify.py 对照 12 种生命下的方案、每步预测和真实落地值，以及 31 种库存与 18 种件数组成的 558 个订单。库存不足的 171 项还会核实提交次数为零、线路、运费和库存没有变化。

[一次计时](../validation/future-results.json) 在同一台 x64 机器上使用 Python 3.12.16 与 Node.js 24.24.0。每种路径预热 48 个角色，计 7 轮，每轮 240 个角色，取每个角色平均耗时的中位数。批量每批 24 个角色，按 1 到 12 的生命值循环两次。

| 路径 | 每个角色的时间 |
| --- | ---: |
| 手写 Python 计算及构造轨迹 | 1.692 微秒 |
| Python 单次调用星流 | 224.727 微秒 |
| Python 批量调用星流 | 175.755 微秒 |

两种桥接计时包括状态初始化、管道传输、JSON 编解码和完整决策记录，不含启动进程和编译。Python 对照产生轨迹元组，不生成星流的结构化诊断。此结果用于判断调用成本，不能用来比较语言的普遍速度。

node validation/future.js 还分别测量本机直接调用和编译。无缓存编译每轮 240 次，同一源码命中缓存及热决策每轮 2400 次。各预热 60 次，取七轮均值的中位数。直接调用复用一个已初始化的游戏实例，不跨进程、不解析 JSON，也不绘图。
