import { TERMS_VERSION, KEY_TERMS, TERMS, SERVICE_TIME_TERMS } from './terms.mjs';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
document.getElementById('root').innerHTML = `
  <p class="eyebrow">Indigo's Gift of Gloss</p>
  <h1>Gift Card Terms</h1>
  <p class="ver">VERSION ${esc(TERMS_VERSION)}</p>
  <div class="keyterms"><b>Key terms</b><ul>${KEY_TERMS.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
  <h2>Your gift card</h2>
  <ol>${TERMS.map(t => `<li><span>${esc(t)}</span></li>`).join('')}</ol>
  <h2>When the service is carried out</h2>
  <ol style="counter-reset: t 10">${SERVICE_TIME_TERMS.map(t => `<li><span>${esc(t)}</span></li>`).join('')}</ol>
  <h2>Contact</h2>
  <p class="contact">WhatsApp: +254 112 657 174<br>Phone: +254 793 556 794<br>Email: <a href="mailto:jkcartage2015@gmail.com">jkcartage2015@gmail.com</a><br>Indigo Car Care Club, Nairobi</p>
  <p class="back"><a class="btn-line" href="/gift-cards">Back to gift cards</a></p>`;
