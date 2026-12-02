/**
 * Testy jednostkowe stanu slotu (frontend/src/utils/slots.js) — WF-03, WF-07.
 */
import { describe, test, expect } from 'vitest';
import { getSlotTimingState } from '../utils/slots';

const at = (h, m = 0) => new Date(2026, 11, 3, h, m).getTime(); // 3 grudnia 2026, czas lokalny

describe('getSlotTimingState', () => {
  test('[TC-F-01] slot w przyszłości: nie minął, nie trwa, można anulować', () => {
    expect(getSlotTimingState('2026-12-03', '18:00 - 20:00', at(12))).toEqual({
      isPast: false,
      isCurrent: false,
      canCancel: true,
    });
  });

  test('[TC-F-02] trwający slot ma etykietę „Teraz” i nie można go anulować', () => {
    expect(getSlotTimingState('2026-12-03', '16:00 - 18:00', at(17))).toEqual({
      isPast: false,
      isCurrent: true,
      canCancel: false,
    });
  });

  test('[TC-F-03] zakończony slot jest oznaczony jako miniony', () => {
    expect(getSlotTimingState('2026-12-03', '14:00 - 16:00', at(16)).isPast).toBe(true);
  });

  test('[TC-F-04] granica 30 minut przed startem (WF-07)', () => {
    expect(getSlotTimingState('2026-12-03', '18:00 - 20:00', at(17, 30)).canCancel).toBe(true);
    expect(getSlotTimingState('2026-12-03', '18:00 - 20:00', at(17, 31)).canCancel).toBe(false);
  });

  test('[TC-F-05] slot z innego dnia oceniany jest względem pełnej daty', () => {
    expect(getSlotTimingState('2026-12-02', '20:00 - 22:00', at(9)).isPast).toBe(true);
    expect(getSlotTimingState('2026-12-04', '14:00 - 16:00', at(21)).isPast).toBe(false);
  });
});
