history = [(18, 1)]
future = []

def propose():
    coins, level = history[-1]
    after = (coins - level * 8, level + 1)
    return after, "" if after[0] >= 0 else "金币不足"

def preview():
    after, error = propose()
    fields = zip(("金币", "等级"), history[-1], after)
    diff = [(k, a, b) for k, a, b in fields if a != b]
    return not error, error, diff

def upgrade():
    after, error = propose()
    if error:
        raise ValueError(error)
    history.append(after)
    del history[:-81]
    future.clear()

def undo():
    if len(history) > 1:
        future.append(history.pop())

def redo():
    if future:
        history.append(future.pop())
