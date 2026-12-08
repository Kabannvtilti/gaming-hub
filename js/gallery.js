const gallery = document.querySelector('.gallery');
const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = 'https://cdn.jsdelivr.net/npm/swiper@11.2.10/swiper-bundle.min.css';
const styled = new Promise((resolve, reject) => {
  css.addEventListener('load', resolve, {once: true});
  css.addEventListener('error', reject, {once: true});
});
document.head.append(css);
try {
  const [{default: Swiper}] = await Promise.all([
    import('https://cdn.jsdelivr.net/npm/swiper@11.2.10/swiper-bundle.min.mjs'),
    styled
  ]);
  const prevEl = document.querySelector('#gallery-prev');
  const nextEl = document.querySelector('#gallery-next');
  new Swiper(gallery, {
    navigation: {prevEl, nextEl},
    a11y: {prevSlideMessage: 'Попередня ілюстрація', nextSlideMessage: 'Наступна ілюстрація'},
    speed: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300
  });
} catch {
  // Both figures remain visible if the external library is unavailable.
  css.remove();
}
