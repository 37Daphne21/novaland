import { cosmicVoyage, facilities } from './data.js';

const couponFacilities = [...facilities, cosmicVoyage];

const code39 = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
  A: 'wnnnnwnnw', N: 'wnwnnwnnn', O: 'nnwnnwnnw', V: 'wwnnnnnnw',
  '-': 'nwnnnnwnw', '*': 'nwnnwnwnn'
};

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

export function getCouponCode({ id, date }) {
  return 'NOVA-' + date.replaceAll('-', '') + '-' + (couponFacilities.findIndex((facility) => facility.id === id) + 1);
}

export function getCouponStamp(id) {
  return './assets/images/common/stamp-' + (id === 'cosmic' ? 'cosmic-boarding' : id + '-restored') + '.svg';
}

export async function writeCouponClipboard(value) {
  let timeout;
  try {
    await Promise.race([
      navigator.clipboard.writeText(value),
      new Promise((_, reject) => {
        timeout = window.setTimeout(reject, 2000);
      })
    ]);
  } finally {
    window.clearTimeout(timeout);
  }
}

export function drawCouponBarcode(barcode, value) {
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
