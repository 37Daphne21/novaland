import { getExplorerProfile } from './data.js';
import { t } from './locales.js';
import { createCouponLink } from './coupon.js';
import { getRestorationState, readProgress } from './progress.js';

function setText(root, selector, value) {
  root.querySelectorAll(selector).forEach((element) => {
    element.textContent = value;
  });
}

export function renderPassportData(root, explorer) {
  if (!root || !explorer) {
    return;
  }

  const profile = getExplorerProfile(explorer.gender);
  const progress = readProgress(explorer);
  const restoration = getRestorationState(progress);
  const passport = root.matches?.('[data-passport]') ? root : root.querySelector('[data-passport]');
  passport?.classList.toggle('is-restored', restoration.completed > 0);
  root.querySelectorAll('[data-passport-coupon]').forEach((element) => {
    const coupon = progress.coupons.find(({ facilityId }) => facilityId === element.dataset.passportCoupon);
    element.hidden = !coupon;
    if (!coupon) {
      element.removeAttribute('href');
      return;
    }
    const label = t('passport.openCoupon');
    const caption = element.querySelector('span');
    if (caption) caption.textContent = label;
    element.setAttribute('aria-haspopup', 'dialog');
    element.href = createCouponLink(progress.coupons, coupon.facilityId);
  });
  const coasterStamp = restoration.stamps.find((stamp) => stamp.facilityId === 'coaster');
  const lunaStamp = restoration.stamps.find((stamp) => stamp.facilityId === 'luna');
  const wonderStamp = restoration.stamps.find((stamp) => stamp.facilityId === 'wonder');
  const sparkStamp = restoration.stamps.find((stamp) => stamp.facilityId === 'spark');
  setText(root, '[data-passport-name]', explorer.name);
  setText(root, '[data-passport-id]', explorer.id);
  setText(root, '[data-passport-date]', explorer.issueDate);
  setText(root, '[data-passport-gender]', profile.label);
  setText(root, '[data-passport-restoration]', `${restoration.completed} / ${restoration.total}`);
  setText(root, '[data-passport-coaster-date]', coasterStamp ? new Intl.DateTimeFormat('en-CA').format(new Date(coasterStamp.earnedAt)).replaceAll('-', '.') : '—');
  setText(root, '[data-passport-luna-date]', lunaStamp ? new Intl.DateTimeFormat('en-CA').format(new Date(lunaStamp.earnedAt)).replaceAll('-', '.') : '—');
  setText(root, '[data-passport-spark-date]', sparkStamp ? new Intl.DateTimeFormat('en-CA').format(new Date(sparkStamp.earnedAt)).replaceAll('-', '.') : '—');
  setText(root, '[data-passport-wonder-date]', wonderStamp ? new Intl.DateTimeFormat('en-CA').format(new Date(wonderStamp.earnedAt)).replaceAll('-', '.') : '—');
  setText(root, '[data-passport-cover-name]', explorer.name);
  setText(root, '[data-passport-serial]', `${explorer.id} · INITIAL ISSUE`);
  root.querySelectorAll('[data-passport-portrait]').forEach((element) => {
    element.src = profile.image;
    element.alt = profile.alt;
  });
}
