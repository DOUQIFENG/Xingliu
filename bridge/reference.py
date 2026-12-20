"""Independent ordinary Python implementations for an external behavior check."""


def combat(hp):
    """Compare three continuations and take one turn."""
    winner, best, first, branches = "", None, None, []
    for name, health, damage in (("追击", -2, 5), ("伏击", -1, 3), ("躲避", 2, 1)):
        life, points = hp, 0
        path = []
        for step in range(1, 4):
            life = min(12, life + health)
            points += damage
            path.append((life, points))
            if life <= 0:
                break
        score = (points, life) if life > 0 else None
        branches.append((name, path, score, step if score is None else 0))
        if score and (best is None or score > best):
            winner, best, first = name, score, path[0]
    return winner, first, branches


def shipment(stock, count):
    """Closed-form independent oracle, without simulating individual deliveries."""
    if count > stock:
        return "", stock, 0
    routes = (("单车", 2, 2), ("客货车", 4, 5), ("卡车", 6, 9))
    candidates = []
    for name, size, cost in routes:
        trips = (count + size - 1) // size
        if trips <= 3:
            candidates.append((name, trips * cost))
    if not candidates:
        return "", stock, 0
    name, cost = min(candidates, key=lambda p: p[1])
    return name, stock - count, cost
