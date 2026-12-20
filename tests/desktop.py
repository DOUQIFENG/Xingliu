"""Real Node + Python process test. Uses an isolated save, never touches a desktop session."""
import runpy
import tempfile
import subprocess
from pathlib import Path
project=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as t:
    app=Path(t)/"todo.py"
    subprocess.run(["node",str(project/"xing.js"),"desktop",str(project/"examples/本地清单.xing"),str(app)],check=True)
    Session=runpy.run_path(str(app))["Session"]
    path=Path(t)/"save.json"
    s=Session(t,path)
    try:
        original=s.call(init=True)
        assert len(original["state"]["事项"])==2
        added=s.call(id=1,inputs={0:"准备新关卡"})
        assert added["state"]["事项"][-1]=="准备新关卡"
        complete=s.call(id=4)
        assert complete["state"]["完成数"]==1 and len(complete["state"]["事项"])==2
        undo=s.call(id=4)
        assert undo["state"]==added["state"]
        redo=s.call(id=6)
        assert redo["state"]==complete["state"]
    finally:
        s.close()
    s=Session(t,path)
    try:
        assert s.call(init=True)["state"]==complete["state"]
        print("PASS · desktop bridge, add, complete, undo, redo, restore")
    finally:
        s.close()
