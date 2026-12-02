// Gift card terms. One place for all wording; the version is stored on every order.
// STATUS: DRAFT, pending approval by Joe (especially clauses 4, 5 and 6). The cash voucher terms below are a second draft, also pending Joe.
import { CASH_EXPIRY_MONTHS } from './config.mjs';
export const TERMS_VERSION = 'GC-TERMS-2026-12-v1';

export const KEY_TERMS = [
  'Valid for 6 months.',
  'Not refundable.',
  'Can be given to someone else.',
  'Workshop only, for cryogenic services.',
];

// Clauses 1-10 are the brief's gift card terms. The last block reuses, in the site's voice,
// clauses from terms.html that still apply when the service is performed.
export const TERMS = [
  'A gift card is for one named service and one vehicle class, as shown on the card. It can be used once, for one visit.',
  'It is valid for six months from the date of purchase. The expiry date is printed on the card. An expired card cannot be redeemed, extended or refunded.',
  'Gift cards are not refundable and cannot be exchanged for cash.',
  'A gift card can be given to someone else. Whoever presents the valid redemption code can use it. Keep your code safe. Indigo is not responsible for lost, shared or stolen codes.',
  'To use your card, book on WhatsApp at +254 112 657 174 and quote your redemption code. Bookings depend on availability. The card must be redeemed on or before the expiry date.',
  'The card covers only the service and vehicle class shown. It cannot be used as part payment for another service. If the vehicle falls into a different class, the price difference is payable.',
  'Cryogenic and dry ice blasting services are done at the Indigo workshop in Industrial Area only. They are not done at your location.',
  'The festive discount applies only to the purchase price. The card is for the service, not for a cash value.',
  'A card that is invalid, expired, altered or already redeemed cannot be used.',
  "Indigo's standard service terms apply when the service is carried out.",
];

export const SERVICE_TIME_TERMS = [
  'We are not liable for pre-existing damage that is not documented before work begins. Before starting, our team will note visible scratches, dents, stains or other damage on the vehicle, and you will be asked to acknowledge this record.',
  'We are not liable for any loss of personal belongings or valuables left in the vehicle during the service. Please remove personal items before the service.',
  'If damage is caused by our team during the service, we will assess it in good faith and work with you to reach a fair resolution. Our liability is limited to the value of the service fee paid.',
];

export const DEFAULT_MESSAGE = 'Wishing you a bright and glossy festive season. Enjoy a fresh, beautifully detailed car, with our love.'; // Joe to confirm

// ── Cash voucher terms: a separate document and version, shown at /gift-cards/cash-terms. DRAFT, pending Joe. ──
export const CASH_TERMS_VERSION = 'CV-TERMS-2026-12-v1';
const CASH_MONTHS = `${CASH_EXPIRY_MONTHS} months`; // one source: CASH_EXPIRY_MONTHS in config.mjs

export const CASH_KEY_TERMS = [
  `Valid for ${CASH_MONTHS}.`,
  'Not refundable and not exchangeable for cash.',
  'Use it over more than one visit until the balance is used up.',
  'Workshop only, for cryogenic services.',
];

// The last block is SERVICE_TIME_TERMS above, reused from terms.html as for gift cards.
export const CASH_TERMS = [
  'A cash voucher is worth its face value, as shown on the voucher. It is sold at exactly that value.',
  `It is valid for ${CASH_MONTHS} from the date of purchase. The expiry date is printed on the voucher. An expired voucher cannot be redeemed, extended or refunded.`,
  'Cash vouchers are not refundable and cannot be exchanged for cash.',
  'A voucher can be used across more than one visit until its balance is used up. Indigo keeps the balance at booking. Please ask us for your balance when you book.',
  'A cash voucher can be given to someone else. Whoever presents the valid redemption code can use it. Keep your code safe. Indigo is not responsible for lost, shared or stolen codes.',
  'To use your voucher, book on WhatsApp at +254 112 657 174 and quote your redemption code. Bookings depend on availability.',
  'Cryogenic and dry ice blasting services are done at the Indigo workshop in Industrial Area only. They are not done at your location.',
  'No discount applies to a cash voucher. It is bought at its face value.',
  'A voucher that is invalid, expired or altered cannot be used.',
  "Indigo's standard service terms apply when a service is carried out.",
];

export const CASH_DEFAULT_MESSAGE = 'Wishing you a bright and glossy drive. Enjoy a fresh, beautifully detailed car, with our love.'; // Joe to confirm
