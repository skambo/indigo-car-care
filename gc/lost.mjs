// "Lost your gift card?" small menu. Two ways to reach Indigo; no find page, no login.
const MAIL_BODY = "Hello Indigo,\n\nI have lost my gift card. Please could you help me get it back.\n\nBuyer's name:\nBuyer's email:\nPaystack reference (from the Paystack receipt, starts with IGC):\n\nThank you.";
export const lostHtml = () =>
  `<details class="lost"><summary>Lost your gift card?</summary><div class="lost-menu">
    <p>Tell us the buyer's name, email and Paystack reference and we will help.</p>
    <a href="mailto:jkcartage2015@gmail.com?subject=${encodeURIComponent('Lost gift card')}&body=${encodeURIComponent(MAIL_BODY)}">Email us</a>
    <a href="tel:+254112657174">Call +254 112 657 174</a></div></details>`;
