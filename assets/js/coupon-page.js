import { drawCouponBarcode, getCouponCode, getCouponStamp, readCouponLink, writeCouponClipboard } from './coupon.js';
import { initializeLanguage, t } from './locales.js';

const wallet = document.querySelector('[data-coupon-wallet]');
const tabs = document.querySelector('[data-coupon-tabs]');
const copyButton = document.querySelector('[data-coupon-copy]');
const linkInput = document.querySelector('[data-coupon-link]');
const status = document.querySelector('[data-coupon-status]');
const date = document.querySelector('[data-coupon-date]');
const stamp = document.querySelector('[data-coupon-stamp]');
const barcode = document.querySelector('[data-coupon-barcode]');
const code = document.querySelector('[data-coupon-code]');
const codeFeedback = document.querySelector('[data-ticket-feedback]');
const localAddress = location.protocol === 'file:' || /^(localhost|127\.|\[::1\])/.test(location.hostname);
let codeCopyRequest = 0;

function render() {
  codeCopyRequest++;
  codeFeedback.textContent = '';
  const { coupons, selected } = readCouponLink(location.hash);
  wallet.hidden = !selected;
  document.querySelector('[data-coupon-empty]').hidden = Boolean(selected);
  if (!selected) return;

  document.querySelector('[data-coupon-title]').textContent = t(selected.id === 'cosmic' ? 'passport.boardingPassTitle' : 'passport.couponTitle');
  document.querySelector('[data-coupon-facility]').textContent = selected.name;
  wallet.dataset.facility = selected.id;
  date.dateTime = selected.date;
  date.textContent = selected.date.replaceAll('-', '.');
  stamp.src = getCouponStamp(selected.id);
  code.value = getCouponCode(selected);
  drawCouponBarcode(barcode, code.value);
  tabs.replaceChildren(...coupons.map(({ id, name }) => {
    const params = new URLSearchParams(location.hash.slice(1));
    params.set('selected', id);
    const link = document.createElement('a');
    link.href = '#' + params.toString();
    link.textContent = name;
    if (id === selected.id) link.setAttribute('aria-current', 'true');
    return link;
  }));
  linkInput.value = location.href;
  linkInput.hidden = true;
  copyButton.hidden = localAddress;
  status.textContent = localAddress ? t('passport.couponLocalLink') : '';
}

document.querySelector('[data-copy-ticket-code]').addEventListener('click', async () => {
  const request = ++codeCopyRequest;
  codeFeedback.textContent = t('passport.copyPending');
  try {
    await writeCouponClipboard(code.value);
    if (request === codeCopyRequest) codeFeedback.textContent = t('passport.couponCodeCopied');
  } catch {
    if (request !== codeCopyRequest) return;
    code.focus();
    code.select();
    codeFeedback.textContent = t('passport.copySelected');
  }
});

function showCopyFallback() {
  linkInput.hidden = false;
  linkInput.focus();
  linkInput.select();
}

copyButton.addEventListener('click', async () => {
  if (!navigator.clipboard) {
    showCopyFallback();
    return;
  }
  try {
    await navigator.clipboard.writeText(linkInput.value);
    status.textContent = t('passport.couponLinkCopied');
  } catch {
    showCopyFallback();
  }
});

initializeLanguage();
render();
window.addEventListener('hashchange', render);
