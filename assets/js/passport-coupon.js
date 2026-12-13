import { drawCouponBarcode, getCouponCode, getCouponStamp, readCouponLink, writeCouponClipboard } from './coupon.js';
import { t } from './locales.js';
import qrcode from './vendor/qrcode.mjs';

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
  const share = dialog.querySelector('[data-coupon-share]');
  const shareLabel = share.querySelector('span');
  const handoff = dialog.querySelector('#passport-coupon-handoff');
  const qrImage = handoff.querySelector('[data-coupon-qr]');
  const desktop = window.matchMedia('(hover: hover) and (pointer: fine)');
  let opener;
  let copyRequest = 0;

  function setHandoffOpen(open) {
    handoff.hidden = !open;
    if (!open) qrImage.removeAttribute('src');
    if (desktop.matches) share.setAttribute('aria-expanded', String(open));
  }

  function syncShareAction() {
    const key = desktop.matches ? 'passport.openOnPhone' : 'passport.shareCoupon';
    shareLabel.dataset.i18n = key;
    shareLabel.textContent = t(key);
    if (desktop.matches) {
      share.setAttribute('aria-controls', handoff.id);
    } else {
      share.removeAttribute('aria-controls');
      share.removeAttribute('aria-expanded');
    }
    setHandoffOpen(false);
  }

  async function copy(input, messageKey) {
    const request = ++copyRequest;
    feedback.textContent = t('passport.copyPending');
    try {
      await writeCouponClipboard(input.value);
      if (request === copyRequest && dialog.open) feedback.textContent = t(messageKey);
    } catch {
      if (request !== copyRequest || !dialog.open) return;
      input.hidden = false;
      input.focus();
      input.select();
      feedback.textContent = t('passport.copySelected');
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
    stamp.src = getCouponStamp(selected.id);
    stamp.hidden = false;
    code.value = getCouponCode(selected);
    drawCouponBarcode(barcode, code.value);
    shareUrl.value = url.href;
    shareUrl.hidden = true;
    syncShareAction();
    feedback.textContent = '';
    copyRequest++;
    dialog.showModal();
  });

  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') event.stopPropagation();
  });
  dialog.addEventListener('close', () => opener?.focus());
  desktop.addEventListener('change', syncShareAction);
  dialog.querySelector('[data-coupon-copy]').addEventListener('click', () => copy(code, 'passport.couponCodeCopied'));
  handoff.querySelector('[data-coupon-copy-link]').addEventListener('click', () => copy(shareUrl, 'passport.couponLinkCopied'));
  share.addEventListener('click', async () => {
    copyRequest++;
    const url = new URL(shareUrl.value);
    if (url.protocol === 'file:' || /^(localhost|127\.|\[::1\])/.test(url.hostname)) {
      feedback.textContent = t('passport.couponLocalLink');
      return;
    }
    if (desktop.matches) {
      if (!handoff.hidden) {
        setHandoffOpen(false);
        return;
      }
      const qr = qrcode(0, 'M');
      qr.addData(url.href);
      qr.make();
      qrImage.src = qr.createDataURL(6, 24);
      feedback.textContent = '';
      setHandoffOpen(true);
      handoff.scrollIntoView({ block: 'nearest' });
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
