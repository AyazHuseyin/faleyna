function pad(n: number) { return n < 10 ? `0${n}` : `${n}`; }
function toYMD(d: Date) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function toHM(d: Date) { return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }

/** API’den gelebilecek farklı biçimleri güvenle "YYYY-MM-DDTHH:mm"e indirger (TZ’yi YOK SAYAR). */
export function normalizeIncomingBirthDate(raw?: string | null): string {
  if (raw == null) return '';
  const s = String(raw).trim();
  if (!s) return '';

  // sentinel min date
  if (/^0001-0?1-0?1/i.test(s)) return '';

  // /Date(1693881600000)/
  const ms = s.match(/^\/Date\((\d+)\)\/$/);
  if (ms) {
    const dObj = new Date(Number(ms[1])); // yalnızca alanları okumak için
    return `${toYMD(dObj)}T${toHM(dObj)}`;
  }

  // ISO (frac-second & timezone destekli) → TZ’yi düş
  const iso = s.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(?:Z|[+\-]\d{2}:\d{2})?)?$/
  );
  if (iso) {
    const [, y, m, d, hh, mm] = iso;
    return `${y}-${m}-${d}T${hh ? `${hh}:${mm}` : '00:00'}`;
  }

  // TR noktalı: d.M.yyyy[ HH:mm[:ss]]
  const trDot = s.match(
    /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?)?$/
  );
  if (trDot) {
    const [, d, m, y, hh, mm] = trDot;
    return `${y}-${pad(Number(m))}-${pad(Number(d))}T${hh ? `${pad(Number(hh))}:${pad(Number(mm || '0'))}` : '00:00'}`;
  }

  // US slash + AM/PM: M/D/YYYY[ HH:mm[:ss]] [AM|PM]
  const usSlash = s.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?)?(?:\s*(AM|PM))?$/i
  );
  if (usSlash) {
    let [, mStr, dStr, yStr, hhStr, mmStr, ampm] = usSlash;
    const y = Number(yStr);
    const m = pad(Number(mStr));
    const d = pad(Number(dStr));
    let hh = Number(hhStr || '0');
    const mm = pad(Number(mmStr || '0'));
    if (ampm) {
      const up = ampm.toUpperCase();
      if (up === 'PM' && hh < 12) hh += 12;
      if (up === 'AM' && hh === 12) hh = 0;
    }
    return `${y}-${m}-${d}T${pad(hh)}:${mm}`;
  }

  // Slash D/M/YYYY[ HH:mm[:ss]]
  const dmySlash = s.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?)?$/
  );
  if (dmySlash) {
    const [, a, b, yStr, hhStr, mmStr] = dmySlash;
    let dNum = Number(a);
    let mNum = Number(b);
    if (dNum <= 12 && mNum > 12) { const tmp = dNum; dNum = mNum; mNum = tmp; }
    return `${yStr}-${pad(mNum)}-${pad(dNum)}T${pad(Number(hhStr || '0'))}:${pad(Number(mmStr || '0'))}`;
  }

  return '';
}


export function formatCalendarDay(value: string) {
  return value.split('-').reverse().join('.');
}

export function formatLocalHM(d: Date): string {
  return toHM(d);
}

/**
 * Anchors time-only values on today's local date so iOS UIDatePicker (mode="time")
 * does not apply pre-2016 Turkey DST (UTC+2 -> UTC+3) +1 hour shifts.
 */
export function makeTodayTimeDate(hours = 12, minutes = 0): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0);
}

export function toTodayTimeDate(source?: Date | string | null): Date {
  if (source instanceof Date && !Number.isNaN(source.getTime())) {
    return makeTodayTimeDate(source.getHours(), source.getMinutes());
  }
  if (typeof source === 'string') {
    const tMatch = source.match(/T(\d{1,2}):(\d{2})/) || source.trim().match(/^(\d{1,2}):(\d{2})/);
    if (tMatch) {
      return makeTodayTimeDate(Number(tMatch[1]), Number(tMatch[2]));
    }
  }
  const now = new Date();
  return makeTodayTimeDate(now.getHours(), now.getMinutes());
}

/** Calendar fields shared by profile and fortune forms, without Intl or UTC conversion. */
export function profileCalendarDay(value: string) {
  return value.split('T')[0];
}

export function displayCalendarDay(value: string) {
  return value.split('-').reverse().join('.');
}

export function getMissingProfileFields(
  profile?: {
    birthDate?: string | null;
    birthCity?: string | null;
    gender?: string | null;
    relationshipStatus?: string | null;
    jobStatus?: string | null;
  } | null
): string[] {
  const missing: string[] = [];
  if (!normalizeIncomingBirthDate(profile?.birthDate)) missing.push('Doğum Tarihi');
  if (!profile?.birthCity?.trim()) missing.push('Doğum İli');
  if (!profile?.gender?.trim()) missing.push('Cinsiyet');
  if (!profile?.relationshipStatus?.trim()) missing.push('İlişki Durumu');
  if (!profile?.jobStatus?.trim()) missing.push('İş Durumu');
  return missing;
}
