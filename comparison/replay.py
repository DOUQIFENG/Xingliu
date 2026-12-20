"""JSON adapter around the Python example. Never modifies the module's state directly."""
import sys, json
from importlib import reload
import upgrade as app

def run(steps):
    reload(app)
    result = []
    actions = {"试装":app.preview, "升级":app.upgrade, "撤销":app.undo, "重做":app.redo}
    for name in steps:
        reason = ""
        value = None
        try:
            value = actions[name]()
        except ValueError as error:
            reason = str(error)
        result.append([name, app.history[-1], value if name == "试装" else None, reason,
                       len(app.history)>1, bool(app.future)])
    return result

if __name__=="__main__":
    print(json.dumps([run(steps) for steps in json.load(sys.stdin)], ensure_ascii=False))
