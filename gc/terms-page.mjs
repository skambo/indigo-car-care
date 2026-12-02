import { TERMS_VERSION, KEY_TERMS, TERMS, SERVICE_TIME_TERMS, CASH_TERMS_VERSION, CASH_KEY_TERMS, CASH_TERMS } from './terms.mjs';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const root = document.getElementById('root');
const cash = root.dataset.kind === 'cash'; // /gift-cards/cash-terms uses the same page code
const [VER, KEY, MAIN, TITLE, LEAD] = cash
  ? [CASH_TERMS_VERSION, CASH_KEY_TERMS, CASH_TERMS, 'Cash Voucher Terms', 'Your cash voucher']
  : [TERMS_VERSION, KEY_TERMS, TERMS, 'Gift Card Terms', 'Your gift card'];
root.innerHTML = `
  <p class="eyebrow">Indigo's Gift of Gloss</p>
  <h1>${TITLE}</h1>
  <p class="ver">VERSION ${esc(VER)}</p>
  <div class="keyterms"><b>Key terms</b><ul>${KEY.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
  <h2>${LEAD}</h2>
  <ol>${MAIN.map(t => `<li><span>${esc(t)}</span></li>`).join('')}</ol>
  <h2>When the service is carried out</h2>
  <ol style="counter-reset: t ${MAIN.length}">${SERVICE_TIME_TERMS.map(t => `<li><span>${esc(t)}</span></li>`).join('')}</ol>
  <h2>Contact</h2>
  <p class="contact">WhatsApp: +254 112 657 174<br>Phone: +254 793 556 794<br>Email: <a href="mailto:jkcartage2015@gmail.com">jkcartage2015@gmail.com</a><br>Indigo Car Care Club, Nairobi</p>
  <p class="back"><a class="btn-line" href="/gift-cards">Back to gift cards</a></p>`;
