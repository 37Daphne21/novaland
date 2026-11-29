import { createEveController } from './eve.js';
import { initializeLanguage, t } from './locales.js';
import { createModalController } from './ui.js';

const signalIds = ['coaster', 'luna', 'spark', 'wonder'];
const signalNames = {
  coaster: 'NOVA COASTER',
  luna: 'LUNA LIGHT GARDEN',
  spark: 'SPARK ENERGY TOWER',
  wonder: 'WONDER PARADE HALL'
};
const params = new URLSearchParams(window.location.search);
const embedded = params.get('embedded') === '1';
const previewPhase = params.get('mission-preview');
const stage = document.querySelector('[data-cosmic-stage]');
const signals = document.querySelector('[data-cosmic-signals]');
const progress = document.querySelector('[data-cosmic-progress]');
const gateLabel = document.querySelector('[data-cosmic-gate-label]');
const instruction = document.querySelector('[data-cosmic-instruction]');
const result = document.querySelector('[data-cosmic-result]');
const finishButton = document.querySelector('[data-cosmic-finish]');
const pause = document.querySelector('[data-cosmic-pause-dialog]');
const guide = document.querySelector('[data-cosmic-guide]');
const pauseModal = createModalController(pause);
const guideModal = createModalController(guide, { onCancel: closeGuide });
const eve = createEveController(document.querySelector('.cosmic-game__eve'), { persistent: true, focusMotion: false });
let activeSignals = previewPhase === 'completed' ? [...signalIds] : [];
let started = previewPhase === 'play' || previewPhase === 'completed';
let completed = previewPhase === 'completed';

function post(type, data = {}) {
  if (embedded) window.parent.postMessage({ type, ...data }, window.location.origin);
}

function render() {
  const count = activeSignals.length;
  document.body.dataset.scene = completed ? 'completed' : started ? 'play' : 'guide';
  stage.classList.toggle('is-complete', completed);
  progress.textContent = `${count} / ${signalIds.length}`;
  gateLabel.textContent = t(completed ? 'cosmic.game.gateOpen' : count ? 'cosmic.game.gateSyncing' : 'cosmic.game.gateStandby');
  instruction.textContent = t(completed ? 'cosmic.game.gateOpenCopy' : 'cosmic.game.activateHelp');
  result.hidden = !completed;
  signals.replaceChildren(...signalIds.map((id) => {
    const button = document.createElement('button');
    const active = activeSignals.includes(id);
    button.className = 'cosmic-game__signal';
    button.type = 'button';
    button.dataset.signal = id;
    button.disabled = active || completed || !started;
    button.setAttribute('aria-pressed', String(active));
    button.innerHTML = `<span aria-hidden="true"></span><strong>${signalNames[id]}</strong><small>${active ? t('cosmic.game.connected') : t('cosmic.game.ready')}</small>`;
    return button;
  }));
  document.querySelector('[data-cosmic-pause]').disabled = !started || completed;
  eve.speak(t(completed ? 'cosmic.game.eveComplete' : started ? count ? 'cosmic.game.eveConnecting' : 'cosmic.game.eveStart' : 'cosmic.game.eveGuide'));
}

function save() {
  post('novaland:cosmic-state', { checkpoint: { activeSignals, started }, complete: completed });
}

function begin() {
  started = true;
  guideModal.close();
  render();
  save();
}

function complete() {
  completed = true;
  render();
  save();
  finishButton.focus();
}

function closeGuide() {
  guideModal.close();
  if (!started) post('novaland:cosmic-exit', { destination: 'control-room' });
}

signals.addEventListener('click', (event) => {
  const button = event.target.closest('[data-signal]');
  if (!button || button.disabled) return;
  activeSignals.push(button.dataset.signal);
  if (activeSignals.length === signalIds.length) complete();
  else {
    render();
    save();
  }
});

document.querySelector('[data-cosmic-guide-open]').addEventListener('click', () => {
  document.querySelector('[data-cosmic-guide-return]').hidden = !started;
  guideModal.open({ focusTarget: document.querySelector('[data-cosmic-guide-close]'), opener: document.querySelector('[data-cosmic-guide-open]') });
});
document.querySelector('[data-cosmic-guide-close]').addEventListener('click', closeGuide);
document.querySelector('[data-cosmic-guide-start]').addEventListener('click', begin);
document.querySelector('[data-cosmic-guide-return]').addEventListener('click', () => guideModal.close());
document.querySelector('[data-cosmic-pause]').addEventListener('click', () => pauseModal.open({ focusTarget: document.querySelector('[data-cosmic-resume]'), opener: document.querySelector('[data-cosmic-pause]') }));
document.querySelector('[data-cosmic-resume]').addEventListener('click', () => pauseModal.close());
document.querySelector('[data-cosmic-pause-exit]').addEventListener('click', () => post('novaland:cosmic-exit', { destination: 'control-room' }));
document.querySelector('[data-cosmic-exit]').addEventListener('click', () => post('novaland:cosmic-exit', { destination: 'control-room' }));
finishButton.addEventListener('click', () => post('novaland:cosmic-finish'));
window.addEventListener('message', (event) => {
  if (!embedded || event.source !== window.parent || event.origin !== window.location.origin) return;
  if (event.data?.type === 'novaland:cosmic-pause') {
    if (started && !completed && !guide.open && !pause.open) document.querySelector('[data-cosmic-pause]').click();
    return;
  }
  if (event.data?.type !== 'novaland:cosmic-restore') return;
  const restoredSignals = event.data.checkpoint?.activeSignals;
  if (Array.isArray(restoredSignals)) activeSignals = signalIds.filter((id) => restoredSignals.includes(id));
  started = started || Boolean(event.data.checkpoint || activeSignals.length);
  completed = activeSignals.length === signalIds.length;
  render();
  if (previewPhase === 'completed' && completed) save();
  if (!started) {
    guideModal.open({ focusTarget: document.querySelector('[data-cosmic-guide-close]'), opener: document.querySelector('[data-cosmic-guide-open]') });
  }
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && started && !guide.open && !pause.open) {
    event.preventDefault();
    document.querySelector('[data-cosmic-pause]').click();
  }
});
initializeLanguage();
render();
if (embedded) {
  post('novaland:cosmic-ready');
}
