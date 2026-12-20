from pathlib import Path
from xingliu import Xingliu

teams = Path(__file__).resolve().parents[1] / "teams"
with Xingliu(teams / "星港突围" / "战术.xing") as brain:
    for hp in (2, 6, 7):
        print(hp, brain.decide(初始生命=hp)["方案"])

with Xingliu(teams / "三轮派单") as shop:
    first = shop.run(params={"件数": 18}, event="自动派单")
    print(first["decision"]["方案"], first["state"])
    again = shop.run(params={"件数": 18}, event="自动派单", state=first["state"])
    print(again["decision"]["成功"], again["state"])
