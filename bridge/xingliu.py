"""Use a trusted Xingliu decision from Python. Requires Node.js 18+ on PATH."""
import json
from pathlib import Path
from subprocess import Popen, PIPE, TimeoutExpired
from threading import Lock


class Xingliu:
    """Compile once per context. Each request starts with an independent state."""

    def __init__(self, source, *, node="node"):
        worker = Path(__file__).resolve().with_name("session.cjs")
        self._lock = Lock()
        self._process = Popen(
            [node, str(worker), str(Path(source).resolve())],
            stdin=PIPE, stdout=PIPE, text=True, encoding="utf-8",
        )
        try:
            self.info = self._receive()
        except BaseException:
            self.close()
            raise

    def _receive(self):
        line = self._process.stdout.readline()
        if not line:
            raise RuntimeError("星流进程已结束。请确认 Node.js 版本及源文件。")
        reply = json.loads(line)
        if "error" in reply:
            raise ValueError(reply["error"])
        return reply

    def run(self, *, params=None, state=None, seed=17, event=None, fields=(),
            view=None, input_data=None):
        """Run the initializer, then an optional app or web button, with no automatic game ticks."""
        data = dict(params={} if params is None else params, fields=list(fields), seed=seed)
        for name, value in (("state", state), ("view", view), ("event", event), ("input", input_data)):
            if value is not None:
                data[name] = value
        return self._request(data)

    def _request(self, data):
        text = json.dumps(data, ensure_ascii=False, allow_nan=False)
        if len(text) > 1_000_000:
            raise ValueError("请求过长。")
        with self._lock:
            stream = self._process.stdin
            if stream.closed:
                raise RuntimeError("星流会话已关闭。")
            stream.write(text + "\n")
            stream.flush()
            return self._receive()

    def decide(self, **params):
        result = self.run(params=params)["decision"]
        if result is None:
            raise ValueError("初始化阶段没有执行决策。需要按钮时请改用 run(event=...)。")
        return result

    def decide_many(self, parameters):
        """Evaluate independent configurations in order without caching outputs."""
        items = list(parameters)
        if len(items) > 64:
            raise ValueError("批量决策每次最多 64 组。")
        return self._request({"batch": items})["decisions"]

    def close(self):
        with self._lock:
            p = self._process
            if not p.stdin.closed:
                try:
                    p.stdin.close()
                except BrokenPipeError:
                    pass
            try:
                p.wait(timeout=2)
            except TimeoutExpired:
                p.kill()
                p.wait()
            p.stdout.close()

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()
