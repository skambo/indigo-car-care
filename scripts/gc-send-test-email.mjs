// Sends ONE clearly marked TEST copy of Joe's gift card email through your real Resend setup.
//   RESEND_API_KEY=re_... RESEND_FROM_ADDRESS=... node scripts/gc-send-test-email.mjs jkcartage2015@gmail.com
// The address is required on purpose. Nothing is stored; no database is used.
try { process.loadEnvFile('.env.local'); } catch { /* optional */ }
const to = process.argv[2];
if (!to) { console.error('Usage: node scripts/gc-send-test-email.mjs <recipient email>'); process.exit(2); }
if (!process.env.RESEND_API_KEY) { console.error('RESEND_API_KEY is not set.'); process.exit(2); }
const { buildOwnerEmail } = await import('../api/_gc/ownerEmail.js');
const { renderFull } = await import('../api/_gc/render.js');
const card = { id: 'x', token: 'T'.repeat(32), code: 'TEST-CODE', sku: 'BUMPER_TO_BUMPER_CRYO_ALL', service_name: 'Bumper to Bumper Restoration', vehicle_class: 'ALL', workshop_only: true,
  recipient_name: 'Test Recipient', purchaser_name: 'Test Purchaser', purchaser_phone: '254712345678', purchaser_email: 'test@example.com', message: null,
  paystack_reference: 'IGCTESTONLY', purchase_date: '2026-12-02', expires_on: '2027-06-02' };
const mail = buildOwnerEmail(card, { amount_paid: 67500, paid_after_promo_deadline: false }, 'https://indigocarcare.com');
const jpg = await renderFull(card);
const res = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ from: process.env.RESEND_FROM_ADDRESS || 'onboarding@resend.dev', to: [to], subject: '[TEST] ' + mail.subject, html: mail.html, text: mail.text,
    attachments: [{ filename: 'Indigo-Gift-Card-TEST.jpg', content: jpg.toString('base64') }] }) });
const body = await res.json().catch(() => ({}));
console.log(res.ok ? `Sent. Resend id ${body.id}. Check the inbox (and spam) of ${to}.` : `FAILED ${res.status}: ${JSON.stringify(body)}`);
process.exit(res.ok ? 0 : 1);
