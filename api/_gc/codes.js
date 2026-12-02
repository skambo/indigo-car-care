import { randomBytes, randomInt } from 'node:crypto';

// No 0/O, 1/I/L, so a code read out over WhatsApp is hard to get wrong.
const ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const pick = n => Array.from({ length: n }, () => ALPHA[randomInt(ALPHA.length)]).join('');

// 17 symbols x log2(31) = 84 bits of randomness. The reference now unlocks the card (thanks page), so it must be unguessable.
export const makeReference = () => 'IGC' + pick(17); // searchable as "IGC" in the Paystack dashboard
export const makeCode = () => pick(4) + '-' + pick(4);
export const makeToken = () => randomBytes(24).toString('base64url'); // 192 bits, 32 chars

/** YYYY-MM-DD for a moment in Nairobi time. */
export function nairobiDate(d) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** Add calendar months to a YYYY-MM-DD, clamping to month end (31 Aug + 6 months = 28 Feb). */
export function addMonths(iso, months) {
  const [y, m, d] = iso.split('-').map(Number);
  const total = (m - 1) + months;
  const ny = y + Math.floor(total / 12), nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

export function longDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// Fonts are Latin only. Anything else is dropped so a card never prints empty boxes.
export function clean(s, max) {
  return String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/[^\n\x20-\x7E -ÿ–—…]/g, '').replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
}

/** 07xx / 01xx / +254... / 254... -> 2547xxxxxxxx, or null. */
export function normalisePhone(raw) {
  let p = String(raw ?? '').replace(/[\s\-().]/g, '');
  if (p.startsWith('+')) p = p.slice(1);
  if (/^0[17]\d{8}$/.test(p)) p = '254' + p.slice(1);
  return /^254[17]\d{8}$/.test(p) ? p : null;
}
