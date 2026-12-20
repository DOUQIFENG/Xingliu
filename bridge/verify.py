"""Check parity before timing. Run python3 -B bridge/verify.py --bench."""
import json
from pathlib import Path
from statistics import median
from sys import argv
from time import perf_counter_ns

from reference import combat, shipment
from xingliu import Xingliu

root = Path(__file__).resolve().parents[1]
teams = root / "teams"
report = {}


def check_game(brain):
    cases = {}
    for start in range(1, 13):
        got = brain.run(params={"初始生命": start}, fields=["生命", "伤害", "战术", "回合"])
        decision, values = got["decision"], got["values"]
        plan, first, branches = combat(start)
        assert (values["生命"], values["伤害"]) == first
        assert values["回合"] == decision["已执行步数"] == 1
        assert values["战术"] == decision["方案"] == plan
        assert len(branches) == len(decision["分支"])
        for (name, path, score, rejected), row in zip(branches, decision["分支"]):
            assert name == row["名称"]
            assert path == [(p["观测"]["生命"], p["观测"]["伤害"]) for p in row["轨迹"]]
            assert rejected == row["淘汰步"]
            assert list(score or ()) == row["评分"]
        cases[start] = plan
    batch = brain.decide_many([{"初始生命": v} for v in cases])
    assert [d["方案"] for d in batch] == list(cases.values())
    return cases


def check_orders(shop):
    total = rejected = 0
    for stock in range(31):
        for count in range(1, 19):
            state = {"库存": stock, "订单": 2, "总运费": 17, "线路": "旧单"}
            got = shop.run(params={"件数": count}, event="自动派单", state=state)
            route, left, cost = shipment(stock, count)
            assert got["decision"]["方案"] == route
            assert got["decision"]["成功"] == bool(route)
            assert got["rev"] == int(bool(route))
            assert got["state"] == {"库存": left, "订单": 2 + bool(route),
                                    "总运费": 17 + cost, "线路": route or "旧单"}
            rejected += int(not route)
            total += 1
    return {"cases": total, "rejected": rejected}


def timing(fn, n=240, batch=1):
    for i in range(48 // batch):
        fn(i % 12 + 1)
    runs = []
    for _ in range(7):
        start = perf_counter_ns()
        for i in range(n // batch):
            fn(i % 12 + 1)
        runs.append((perf_counter_ns() - start) / (n * 1000))
    return round(median(runs), 3)


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("请启用 Python assert 检查。")
    with Xingliu(teams / "星港突围" / "战术.xing") as planner:
        report["game"] = check_game(planner)
        if "--bench" in argv:
            group = [{"初始生命": hp % 12 + 1} for hp in range(24)]
            report["microseconds"] = {
                "python_reference": timing(combat),
                "python_calls_persistent_node": timing(lambda hp: planner.decide(初始生命=hp)),
                "python_batch24_per_actor": timing(lambda _: planner.decide_many(group), batch=24),
            }
    with Xingliu(teams / "三轮派单") as planner:
        report["fulfillment"] = check_orders(planner)
    print(json.dumps(report, ensure_ascii=False, indent=2))
