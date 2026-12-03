export type StreakSummaryData = {
  currentDays: number;
  longestDays: number;
  todayCompleted: boolean;
};

export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function previousDateKey(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const previous = new Date(year, month - 1, day - 1);
  return localDateKey(previous);
}

export function getStreakSummary(dateKeys: string[]): StreakSummaryData {
  const uniqueDates = [...new Set(dateKeys)].sort();
  const dateSet = new Set(uniqueDates);
  const todayKey = localDateKey(new Date());
  let currentDays = 0;
  let currentDate = dateSet.has(todayKey) ? todayKey : previousDateKey(todayKey);

  while (dateSet.has(currentDate)) {
    currentDays += 1;
    currentDate = previousDateKey(currentDate);
  }

  let longestDays = 0;
  let currentRun = 0;
  let previous: string | null = null;
  for (const dateKey of uniqueDates) {
    currentRun =
      previous && previousDateKey(dateKey) === previous ? currentRun + 1 : 1;
    longestDays = Math.max(longestDays, currentRun);
    previous = dateKey;
  }

  return {
    currentDays,
    longestDays,
    todayCompleted: dateSet.has(todayKey),
  };
}

export function getLastSevenCompletionDays(
  completedDates: string[],
  today = new Date(),
): boolean[] {
  const completed = new Set(completedDates);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - 6 + index);
    return completed.has(localDateKey(date));
  });
}
