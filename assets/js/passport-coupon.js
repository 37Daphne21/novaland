import { readCouponLink } from './coupon.js';
import { t } from './locales.js';

const code39 = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', N: 'wnwnnwnnn', O: 'nnwnnwnnw', V: 'wwnnnnnnw',
  '-': 'nwnnnnwnw', '*': 'nwnnwnwnn'
};
const facilityOrder = ['coaster', 'luna', 'spark', 'wonder', 'cosmic'];

export function bindPassportCoupon(archive) {
  const dialog = document.querySelector('#passport-coupon-dialog');
  if (!archive || !dialog) return;

  const facility = dialog.querySelector('[data-coupon-facility]');
  const couponType = dialog.querySelector('[data-coupon-type]');
  const stamp = dialog.querySelector('[data-coupon-stamp]');
  const barcode = dialog.querySelector('[data-coupon-barcode]');
  const code = dialog.querySelector('[data-coupon-code]');
  const feedback = dialog.querySelector('[data-coupon-feedback]');
  const shareUrl = dialog.querySelector('[data-coupon-share-url]');
  let opener;
  let copyRequest = 0;

  function drawBarcode(value) {
    const bars = document.createDocumentFragment();
    let position = 10;
    for (const character of '*' + value + '*') {
      [...code39[character]].forEach((width, index) => {
        const units = width === 'w' ? 3 : 1;
        if (index % 2 === 0) {
          const bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
          bar.setAttribute('x', position);
          bar.setAttribute('width', units);
          bar.setAttribute('height', 42);
          bars.append(bar);
        }
        position += units;
      });
      position += 1;
    }
    barcode.setAttribute('viewBox', '0 0 ' + (position + 10) + ' 42');
    barcode.replaceChildren(bars);
  }

  async function copy(input, messageKey) {
    const request = ++copyRequest;
    let timeout;
    feedback.textContent = t('passport.copyPending');
    try {
      await Promise.race([
        navigator.clipboard.writeText(input.value),
        new Promise((_, reject) => {
          timeout = window.setTimeout(reject, 2000);
        })
      ]);
      if (request === copyRequest && dialog.open) feedback.textContent = t(messageKey);
    } catch {
      if (request !== copyRequest || !dialog.open) return;
      input.hidden = false;
      input.focus();
      input.select();
      feedback.textContent = t('passport.copySelected');
    } finally {
      window.clearTimeout(timeout);
    }
  }

  archive.addEventListener('click', (event) => {
    const link = event.target.closest('[data-passport-coupon]');
    if (!link?.href || dialog.open) return;
    const url = new URL(link.href);
    const { selected } = readCouponLink(url.hash);
    if (!selected) return;

    event.preventDefault();
    opener = link;
    const isCosmic = selected.id === 'cosmic';
    dialog.dataset.facility = selected.id;
    facility.textContent = selected.name;
    couponType.textContent = t(isCosmic ? 'passport.boardingPassTitle' : 'passport.couponTitle');
    stamp.src = './assets/images/common/stamp-' + (isCosmic ? 'cosmic-boarding' : selected.id + '-restored') + '.svg';
    stamp.hidden = false;
    code.value = 'NOVA-' + selected.date.replaceAll('-', '') + '-' + (facilityOrder.indexOf(selected.id) + 1);
    drawBarcode(code.value);
    shareUrl.value = url.href;
    shareUrl.hidden = true;
    feedback.textContent = '';
    copyRequest++;
    dialog.showModal();
  });

  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') event.stopPropagation();
  });
  dialog.addEventListener('close', () => opener?.focus());
  dialog.querySelector('[data-coupon-copy]').addEventListener('click', () => copy(code, 'passport.couponCodeCopied'));
  dialog.querySelector('[data-coupon-share]').addEventListener('click', async () => {
    copyRequest++;
    const url = new URL(shareUrl.value);
    if (url.protocol === 'file:' || /^(localhost|127\.|\[::1\])/.test(url.hostname)) {
      feedback.textContent = t('passport.couponLocalLink');
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: facility.textContent, url: url.href });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    await copy(shareUrl, 'passport.couponLinkCopied');
  });
}
