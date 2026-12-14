// Email-signature banner that follows the clock in Sfax (Africa/Tunis): the light version by day, the dark version
// at night, and, with bg=auto, a different background photo each day. Added 2026-12-14 for the email signature.
//
// Mail apps fetch this image when a message is shown. Gmail scans images through its own proxy, so the reader's
// time zone is not known here (Gmail Help, "Turn images on or off in Gmail", read 2026-12-14): Sfax time decides.
// Apple Mail Privacy Protection hides when a message was opened, so there the picture may not match the moment
// of reading (Apple Support, read 2026-12-14).
//
// Query: bg = k | q | m | s | o | d | h | auto (default s), pair = purple | neutral (default purple),
//        p = a | b | c (portrait, default a), at = ISO date-time to preview another moment (optional).
//        bg=h follows this site's own heroes: the light hero (l) by day, the dark hero (n) at night.
// Files: /public/signature/banner-<bg><palette><portrait>.jpg, palette 1 graphite, 2 bone, 3 plum, 4 mauve.
//
// Matched mode (2026-12-14, round 10: each photo has its own day and night palette): add v = t (tinted) or
// f (faded colours). bg = k | q | m | s | o | d | w | p | x | b | auto, or hv | hm | hh | ht = a crop of the light
// hero (valley, mountains, hut, trees) by day and the dark hero at night.
// Files: /public/signature/banner-<photo>-<v><d|n><portrait>.jpg.
// Optional tp = 1..8 (2026-12-14, round 11): a text-colour palette, file banner-<photo>-<v><d|n><portrait>-t<tp>.jpg;
// when that file does not exist the plain file is served.
import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const BACKGROUNDS = ['k', 'q', 'm', 's', 'o', 'd', 'h'];
const PAIRS: Record<string, { day: string; night: string }> = {
  neutral: { day: '2', night: '1' },
  purple: { day: '4', night: '3' },
};
const PORTRAITS = ['a', 'b', 'c'];
const MATCHED = ['k', 'q', 'm', 's', 'o', 'd', 'w', 'p', 'x', 'b'];
const HERO_DAY: Record<string, string> = { hv: 'lv', hm: 'lm', hh: 'lh', ht: 'lt' };
const DAY_STARTS = 7; // 07:00 in Sfax
const NIGHT_STARTS = 19; // 19:00 in Sfax

function sfaxClock(at: Date): { hour: number; dayNumber: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Tunis',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    hour: get('hour'),
    dayNumber: Math.floor(Date.UTC(get('year'), get('month') - 1, get('day')) / 86_400_000),
  };
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const pair = PAIRS[q.get('pair') ?? 'purple'] ?? PAIRS.purple;
  const portraitParam = q.get('p') ?? 'a';
  const portrait = PORTRAITS.includes(portraitParam) ? portraitParam : 'a';
  const atParam = q.get('at');
  const at = atParam && !Number.isNaN(Date.parse(atParam)) ? new Date(atParam) : new Date();
  const { hour, dayNumber } = sfaxClock(at);

  const bgParam = (q.get('bg') ?? 's').toLowerCase();
  const isDay = hour >= DAY_STARTS && hour < NIGHT_STARTS;
  const variant = q.get('v');
  let file: string;
  let fallback: string | null = null;
  if (variant === 't' || variant === 'f') {
    const pool = [...MATCHED, ...Object.keys(HERO_DAY)];
    const bg =
      bgParam === 'auto' ? MATCHED[dayNumber % MATCHED.length] : pool.includes(bgParam) ? bgParam : 's';
    const photo = bg in HERO_DAY ? (isDay ? HERO_DAY[bg] : 'n') : bg;
    const tp = q.get('tp');
    const plain = `/signature/banner-${photo}-${variant}${isDay ? 'd' : 'n'}${portrait}`;
    file = tp && /^[1-8]$/.test(tp) ? `${plain}-t${tp}.jpg` : `${plain}.jpg`;
    fallback = `${plain}.jpg`;
  } else {
    const bg =
      bgParam === 'auto'
        ? BACKGROUNDS[dayNumber % BACKGROUNDS.length]
        : BACKGROUNDS.includes(bgParam)
          ? bgParam
          : 's';
    const palette = isDay ? pair.day : pair.night;
    const photo = bg === 'h' ? (isDay ? 'l' : 'n') : bg;
    file = `/signature/banner-${photo}${palette}${portrait}.jpg`;
  }

  let image = await fetch(new URL(file, request.nextUrl.origin), { cache: 'no-store' });
  if (!image.ok && fallback && fallback !== file) {
    file = fallback;
    image = await fetch(new URL(file, request.nextUrl.origin), { cache: 'no-store' });
  }
  if (!image.ok) {
    return new Response('Banner not found', { status: 404 });
  }
  return new Response(image.body, {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'no-store, max-age=0',
      'X-Signature-Banner': file,
    },
  });
}
