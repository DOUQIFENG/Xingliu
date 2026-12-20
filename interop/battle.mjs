export const damage = (life, hit) => Math.max(0, life - hit);
export const odd_bonus = (life, hit) => Math.max(0, life - hit - hit % 2);
