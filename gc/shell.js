// Shared header and footer for the gift card pages. Same brand shell as the rest of the site.
(function () {
  var WA = 'https://wa.me/254112657174';
  var path = location.pathname;
  var nav = '<nav class="gc-nav">' +
    '<div class="nav-logo"><a href="/"><img src="/images/indigo-logo-cropped-transparent.png" alt="Indigo Car Care Club" width="210" height="76"></a></div>' +
    '<ul class="nav-links">' +
      '<li><a href="/#services">Services</a></li>' +
      '<li><a href="/#booking">Book Now</a></li>' +
      '<li><a href="/#contact">Contact</a></li>' +
      '<li><a href="/products">Products</a></li>' +
      '<li><a href="/careers">Careers</a></li>' +
      '<li><a href="/gift-cards" class="active">Gift Cards &amp; Vouchers</a></li>' +
    '</ul>' +
    '<div class="nav-end"><a href="/#booking" class="nav-cta">Book the Spa</a>' +
      '<button class="nav-hamburger" id="navHamburger" aria-label="Toggle navigation"><span></span><span></span><span></span></button></div>' +
    '<div class="nav-mobile" id="navMobile">' +
      '<a href="/gift-cards" class="active">Gift Cards &amp; Vouchers</a>' +
      '<a href="/#services">Services</a><a href="/products">Products</a><a href="/careers">Careers</a><a href="/#contact">Contact</a>' +
      '<a href="/#booking" class="nav-mobile-cta">Book the Spa</a>' +
    '</div></nav>';
  var footer = '<footer class="gc-footer">' +
    '<div class="footer-tagline">Nairobi-Based · Dry Ice Blasting at Our Industrial Area Location</div>' +
    '<div class="footer-links"><a href="/">Home</a><a href="/#booking">Book Now</a><a href="/gift-cards">Gift Cards</a>' +
    '<a href="/gift-cards/terms">Gift Card Terms</a><a href="/terms">Booking Terms</a><a href="/#contact">Contact</a></div>' +
    '<div class="footer-copy">© 2026 Indigo Car Care Club. All rights reserved.</div></footer>';
  document.body.insertAdjacentHTML('afterbegin', nav);
  document.body.insertAdjacentHTML('beforeend', footer);
  var mob = document.getElementById('navMobile'), btn = document.getElementById('navHamburger');
  btn.addEventListener('click', function () { mob.classList.toggle('open'); btn.classList.toggle('open'); });
  mob.addEventListener('click', function () { mob.classList.remove('open'); btn.classList.remove('open'); });
})();
