// Picks the internal resolution in "auto" mode from measured frame times.
// Goes down while frames are late, comes back when there is room again, and gives up
// when fewer pixels do not help (a throttled window or a busy CPU, not the graphics card).
export function governor(top = .67, low = .4, step = .08) {
  let s = top, ms = 16.7, slow = 0, good = 0, hold = 4, from = 0, wait = 4, rest = 60, up = 0;
  return {
    get s() { return s; }, get ms() { return ms; },
    add(r) {
      ms += (r * 1000 - ms) * .05; hold -= r; up -= r; if (hold > 0) return s;
      if (ms > 19.5) {
        good = 0; if (++slow <= 25) return s; slow = 0;
        if (!from) from = ms;
        if (up > 0) { wait = Math.min(wait * 2, 240); up = 0; } // the last step up was too much: wait longer before the next try
        if (s > low + 1e-6) { s = Math.max(low, s - step); hold = 1.5; }
        else if (ms > from * .93) { s = top; from = 0; hold = rest; rest = Math.min(rest * 2, 600); }
        else hold = 5;
      } else {
        slow = 0; from = 0; if (ms > 17.8 || s > top - 1e-6) { good = 0; return s; }
        good += r; if (good > wait) { good = 0; s = Math.min(top, s + step); hold = 1.5; up = 10; }
      }
      return s;
    },
  };
}
