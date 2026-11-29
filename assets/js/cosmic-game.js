import { initializeLanguage, t } from './locales.js';
import { createSparkRide } from './cosmic-ride.js';

const stage = document.querySelector('[data-cosmic-stage]');
const caption = document.querySelector('[data-cosmic-caption]');
const result = document.querySelector('[data-cosmic-result]');
const skip = document.querySelector('[data-cosmic-skip]');
const finish = document.querySelector('[data-cosmic-finish]');
const params = new URLSearchParams(window.location.search);
const embedded = params.get('embedded') === '1';
const isRidePreview = params.get('mission-preview') === 'spark-ride';
const timers = [];
let started = false;
let stopRide;

function post(type) {
  if (embedded) window.parent.postMessage({ type }, window.location.origin);
}

function showScene(scene) {
  stage.dataset.scene = scene;
  caption.textContent = scene === 'ending' ? '' : t('cosmic.voyage.' + scene);
}

function showEnding() {
  if (stage.dataset.scene === 'ending') return;
  stopRide?.();
  timers.forEach((timer) => window.clearTimeout(timer));
  showScene('ending');
  skip.hidden = true;
  result.hidden = false;
  result.querySelector('h2').focus();
  post('novaland:cosmic-arrived');
}

function begin() {
  if (started) return;
  started = true;
  if (isRidePreview) {
    stage.dataset.scene = 'ride';
    skip.hidden = true;
    createSparkRide(stage, caption);
    return;
  }
  if (params.get('mission-preview') === 'completed') {
    showEnding();
    return;
  }
  stage.dataset.scene = 'ride';
  stopRide = createSparkRide(stage, caption, () => {
    stopRide?.();
    showScene('departure');
    timers.push(window.setTimeout(() => showScene('earth'), 6500));
    timers.push(window.setTimeout(showEnding, 13000));
  });
}

skip.addEventListener('click', showEnding);
finish.addEventListener('click', () => post('novaland:cosmic-finish'));

window.addEventListener('message', (event) => {
  if (!embedded || event.source !== window.parent || event.origin !== window.location.origin) return;
  if (event.data?.type === 'novaland:cosmic-restore') begin();
  if (event.data?.type === 'novaland:cosmic-pause' && !isRidePreview) showEnding();
});

initializeLanguage();
if (embedded) post('novaland:cosmic-ready');
else begin();
