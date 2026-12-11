import type { CalendarDay } from "./github";

// Current and longest runs of days with at least one contribution. Today counts
// only once it has activity, so a streak is not broken before the day is over.
export function streaks(days: CalendarDay[]) {
  let longest = 0, run = 0;
  for (const day of days) { if (day.count > 0) { run++; longest = Math.max(longest, run); } else run = 0; }
  let end = days.length - 1;
  if (end >= 0 && days[end].date === new Date().toISOString().slice(0, 10) && days[end].count === 0) end--;
  let current = 0;
  for (let i = end; i >= 0 && days[i].count > 0; i--) current++;
  return { current, longest };
}
