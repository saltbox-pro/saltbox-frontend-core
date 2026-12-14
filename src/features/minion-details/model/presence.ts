import type { History } from "@saltbox/saltbox-core-api-client-next";

export const presenceStates = ["online", "offline", "unknown"] as const;

export function shiftDay(date: Date, count: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + count);
}

export function startOfWeek(date: Date) {
  return shiftDay(date, -((date.getDay() + 6) % 7));
}

export function presenceWindow(now: Date, from = startOfWeek(now)) {
  const end = shiftDay(from, 7);
  return { from, to: end < now ? end : now };
}

export function summarizePresence({ start, end, periods }: History) {
  const beginning = start.getTime();
  const duration = end.getTime() - beginning;
  const totals = { online: 0, offline: 0, unknown: 0 };
  const intervals = periods.map(({ status, started_at, ended_at }) => {
    const state = status === "online" || status === "offline" ? status : "unknown";
    const elapsed = ended_at.getTime() - started_at.getTime();
    totals[state] += elapsed;
    return {
      state,
      start: started_at,
      end: ended_at,
      elapsed,
      offset: ((started_at.getTime() - beginning) / duration) * 100,
      width: (elapsed / duration) * 100,
    };
  });

  return { start, end, totals, intervals, hasObservations: totals.online + totals.offline > 0 };
}

export type PresenceSummary = ReturnType<typeof summarizePresence>;

function dayPosition(date: Date, next: number) {
  const midnight = date.getTime();
  const dayMs = 86_400_000;
  if (next - midnight === dayMs) return (time: number) => ((time - midnight) / dayMs) * 100;

  // При переводе часов назад обе части повторного часа делят одну ячейку шкалы.
  const ticks = Array.from({ length: 25 }, (_, hour) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour).getTime()
  );
  return (time: number) => {
    if (time <= midnight) return 0;
    const end = ticks.findIndex((tick) => tick > time);
    if (end === -1) return 100;
    const start = ticks[end - 1];
    const fraction = (time - start) / (ticks[end] - start);
    return ((end - 1 + fraction) / 24) * 100;
  };
}

export function presenceByDay(history: PresenceSummary) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = shiftDay(history.start, index);
    const midnight = date.getTime();
    const next = shiftDay(date, 1).getTime();
    const position = dayPosition(date, next);
    let online = 0;
    let observed = false;
    const intervals = history.intervals.flatMap((interval) => {
      const start = Math.max(midnight, interval.start.getTime());
      const end = Math.min(next, interval.end.getTime());
      if (end <= start) return [];
      if (interval.state !== "unknown") observed = true;
      if (interval.state === "online") online += end - start;
      const offset = position(start);
      return [
        {
          state: interval.state,
          start: new Date(start),
          end: new Date(end),
          elapsed: end - start,
          offset,
          width: Math.max(0, position(end) - offset),
        },
      ];
    });
    const until = Math.min(next, history.end.getTime());
    return { date, intervals, online, observed, progress: until <= midnight ? 0 : position(until) };
  });
}
