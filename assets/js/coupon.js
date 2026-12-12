import { cosmicVoyage, facilities } from './data.js';

const couponFacilities = [...facilities, cosmicVoyage];

export function createCouponLink(coupons, selectedId, baseUrl = window.location.href) {
  const page = new URL('./coupon.html', baseUrl);
  const params = new URLSearchParams({ selected: selectedId });
  coupons.forEach(({ facilityId, earnedAt }) => params.set(facilityId, earnedAt.slice(0, 10)));
  page.hash = params.toString();
  return page.href;
}

export function readCouponLink(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const coupons = couponFacilities.flatMap(({ id, name }) => {
    const date = params.get(id);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return [];
    return [{ id, name, date }];
  });
  const selected = coupons.find(({ id }) => id === params.get('selected')) ?? coupons[0];
  return { coupons, selected };
}
