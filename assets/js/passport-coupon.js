import { getCouponStamp, readCouponLink } from './coupon.js';
import { t } from './locales.js';
import qrcode from './vendor/qrcode.mjs';

export function bindPassportCoupon(archive) {
  const dialog = document.querySelector('#passport-coupon-dialog');
  if (!archive || !dialog) return;

  const facility = dialog.querySelector('[data-coupon-facility]');
  const couponType = dialog.querySelector('[data-coupon-type]');
  const stamp = dialog.querySelector('[data-coupon-stamp]');
  const qrImage = dialog.querySelector('[data-coupon-qr]');
  const desktop = window.matchMedia('(any-hover: hover) and (any-pointer: fine) and (min-width: 48rem)');
  let opener;

  archive.addEventListener('click', (event) => {
    const link = event.target.closest('[data-passport-coupon]');
    if (!link?.href || !desktop.matches || dialog.open || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const url = new URL(link.href);
    const { selected } = readCouponLink(url.hash);
    if (!selected) return;

    const qr = qrcode(0, 'M');
    qr.addData(url.href);
    qr.make();
    qrImage.src = qr.createDataURL(6, 24);

    event.preventDefault();
    opener = link;
    const isCosmic = selected.id === 'cosmic';
    dialog.dataset.facility = selected.id;
    facility.textContent = selected.name;
    couponType.textContent = t(isCosmic ? 'passport.boardingPassTitle' : 'passport.couponTitle');
    stamp.src = getCouponStamp(selected.id);
    stamp.hidden = false;
    dialog.showModal();
  });

  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') event.stopPropagation();
  });
  dialog.addEventListener('close', () => opener?.focus());
}
