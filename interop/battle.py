def damage(life, hit):
    return max(0, life-hit)

def odd_bonus(life, hit):
    return max(0, life-hit-hit%2)
