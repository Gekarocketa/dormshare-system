export const CANCEL_MIN_MINUTES_BEFORE_START = 30;

/**
 * Stan czasowy slotu pralni względem aktualnego czasu (`now`, domyślnie Date.now()):
 * - isPast: slot już się zakończył (szary i nieaktywny)
 * - isCurrent: slot właśnie trwa (etykieta "Teraz")
 * - canCancel: do startu zostało >= 30 min (aktywny przycisk "Anuluj", WF-07)
 */
export function getSlotTimingState(selectedDate, slotStr, now = Date.now()) {
  const [startTime, endTime] = slotStr.split(' - ').map((t) => t.trim());
  const start = new Date(`${selectedDate}T${startTime}:00`).getTime();
  const end = new Date(`${selectedDate}T${endTime}:00`).getTime();
  return {
    isPast: end <= now,
    isCurrent: start <= now && now < end,
    canCancel: start - now >= CANCEL_MIN_MINUTES_BEFORE_START * 60 * 1000,
  };
}
