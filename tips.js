'use strict';
(() => {
  const GAP = 8;
  const DELAY_MS = 700;
  const tip = document.getElementById('tip');
  let owner = null;
  let timer = 0;

  const controlOf = element => (element.matches('button') ? element : element.querySelector('button, select'));
  const hide = () => {
    clearTimeout(timer);
    if (owner) controlOf(owner)?.removeAttribute('aria-describedby');
    owner = null;
    tip.hidden = true;
  };
  const show = element => {
    if (owner === element) return;
    if ('tipTruncated' in element.dataset && element.scrollWidth <= element.clientWidth) return;
    hide();
    owner = element;
    tip.textContent = element.dataset.tip;
    tip.hidden = false;
    const control = controlOf(element);
    if (control && control.getAttribute('aria-label') !== element.dataset.tip) control.setAttribute('aria-describedby', 'tip');
    const target = element.getBoundingClientRect();
    const box = tip.getBoundingClientRect();
    const above = target.top - box.height - GAP;
    const left = target.left + target.width / 2 - box.width / 2;
    tip.style.top = `${above >= GAP ? above : target.bottom + GAP}px`;
    tip.style.left = `${Math.max(GAP, Math.min(left, document.documentElement.clientWidth - box.width - GAP))}px`;
  };
  const tipped = target => (target instanceof Element ? target.closest('[data-tip]') : null);

  document.addEventListener('pointerover', event => {
    // A finger has no hover, so a touch would leave the tip hanging over the page.
    if (event.pointerType === 'touch') return;
    const element = tipped(event.target);
    clearTimeout(timer);
    if (element === owner) return;
    hide();
    if (element) timer = setTimeout(() => show(element), DELAY_MS);
  });
  document.addEventListener('focusin', event => {
    const element = tipped(event.target);
    if (element && event.target.matches(':focus-visible')) show(element);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', event => {
    hide();
    const element = tipped(event.target);
    if (event.pointerType === 'touch' && element && !controlOf(element)) show(element);
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
  window.addEventListener('scroll', hide, { passive: true });
})();
