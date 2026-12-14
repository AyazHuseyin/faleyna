export function formatCalendarDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseProfileDate(raw?: string | null): Date | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) {
    const d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return isNaN(d.getTime()) ? null : d;
  }
  const tr = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(s);
  if (tr) {
    const d = new Date(Number(tr[3]), Number(tr[2]) - 1, Number(tr[1]));
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

export function zodiacSlugFromDate(raw?: string | Date | null): string | null {
  const d = raw instanceof Date ? raw : parseProfileDate(raw);
  if (!d) return null;
  const m = d.getMonth() + 1;
  const day = d.getDate();
  if ((m === 3 && day >= 21) || (m === 4 && day <= 19)) return 'koc';
  if ((m === 4 && day >= 20) || (m === 5 && day <= 20)) return 'boga';
  if ((m === 5 && day >= 21) || (m === 6 && day <= 20)) return 'ikizler';
  if ((m === 6 && day >= 21) || (m === 7 && day <= 22)) return 'yengec';
  if ((m === 7 && day >= 23) || (m === 8 && day <= 22)) return 'aslan';
  if ((m === 8 && day >= 23) || (m === 9 && day <= 22)) return 'basak';
  if ((m === 9 && day >= 23) || (m === 10 && day <= 22)) return 'terazi';
  if ((m === 10 && day >= 23) || (m === 11 && day <= 21)) return 'akrep';
  if ((m === 11 && day >= 22) || (m === 12 && day <= 21)) return 'yay';
  if ((m === 12 && day >= 22) || (m === 1 && day <= 19)) return 'oglak';
  if ((m === 1 && day >= 20) || (m === 2 && day <= 18)) return 'kova';
  return 'balik';
}

const SLUG_TO_TR: Record<string, string> = {
  koc: 'Koç',
  boga: 'Boğa',
  ikizler: 'İkizler',
  yengec: 'Yengeç',
  aslan: 'Aslan',
  basak: 'Başak',
  terazi: 'Terazi',
  akrep: 'Akrep',
  yay: 'Yay',
  oglak: 'Oğlak',
  kova: 'Kova',
  balik: 'Balık',
};

export function zodiacNameFromSlug(slug?: string | null): string {
  if (!slug) return '';
  return SLUG_TO_TR[slug.toLowerCase()] || slug;
}
