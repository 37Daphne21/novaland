import { createEveController } from './eve.js';
import { initializeLanguage, t } from './locales.js';
import { createModalController } from './ui.js';
import { getSwapTarget, isParadeReady, normalizeParadeCheckpoint, paradeOrder, paradeRhythms } from './wonder-game-state.js';

const rhythm = document.querySelector('[data-wonder-rhythm]');
const stageTitle = document.querySelector('#wonder-stage-title');
const stageProgress = document.querySelector('[data-wonder-progress]');
const revealToast = document.querySelector('[data-wonder-reveal-toast]');
const revealMessage = document.querySelector('[data-wonder-reveal-message]');
const revealCountdown = document.querySelector('[data-wonder-reveal-countdown]');
const rhythmCountdown = document.querySelector('[data-wonder-rhythm-countdown]');
const pause = document.querySelector('[data-wonder-pause-dialog]');
const pauseButton = document.querySelector('[data-wonder-pause]');
const resumeButton = document.querySelector('[data-wonder-resume]');
const pauseModal = createModalController(pause);
const controls = document.querySelector('[data-wonder-controls]');
const rhythmStart = document.querySelector('[data-wonder-rhythm-start]');
const rhythmInput = document.querySelector('[data-wonder-rhythm-input]');
const roundLabel = document.querySelector('[data-wonder-round]');
const patternLabel = document.querySelector('[data-wonder-pattern]');
const finale = document.querySelector('[data-wonder-finale]');
const recordButton = document.querySelector('[data-wonder-record]');
const arrows = { ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', ArrowRight: '→' };
const stage = document.querySelector('[data-wonder-stage]');
const eve = createEveController(document.querySelector('.wonder-game__eve'), { persistent: true, focusMotion: false });
let lastEveMessage = '';

function speakEve(message) {
  if (message === lastEveMessage) return;
  lastEveMessage = message;
  eve.speak(message);
}
const referenceButton = document.querySelector('[data-wonder-reference]');
const directions = ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'];
const title = document.querySelector('[data-wonder-title]');
const guide = document.querySelector('[data-wonder-guide]');
const guideOpenButton = document.querySelector('[data-wonder-guide-open]');
const guideCloseButton = document.querySelector('[data-wonder-guide-close]');
const guideStartButton = document.querySelector('[data-wonder-guide-start]');
const guideReturnButton = document.querySelector('[data-wonder-guide-return]');
const params = new URLSearchParams(window.location.search);
const embedded = params.get('embedded') === '1';
const previewPhase = params.get('mission-preview');

let lineup = [...paradeOrder];
let selected = -1;
let drag = null;
let swapping = false;
let phase = 'reveal';
let showingReference = false;
let round = 0;
let beat = 0;
const patternDuration = 4000;
let rhythmPhase = 'input';
let rhythmTimer;
let demoTimer;
let positionTimer;
let practiceTimer;
let practiceCountdownTimer;
let revealCountdownTimer;
let revealCountdownValue = Math.ceil(patternDuration / 1000);
let rhythmCountdownTimer;
let rhythmCountdownValue = Math.ceil(patternDuration / 1000);
let rhythmRetry = false;
let restored = !embedded;
let started = previewPhase === 'play';
const guideModal = createModalController(guide, { onCancel: closeGuide });

function createCard(list) {
  const item = document.createElement('li');
  const button = document.createElement('button');
  const symbol = document.createElement('span');
  const label = document.createElement('span');
  button.className = 'ui-button ui-button--secondary';
  button.type = 'button';
  symbol.className = 'wonder-game__symbol';
  label.className = 'wonder-stage__position-status';
  symbol.setAttribute('aria-hidden', 'true');
  button.append(symbol, label);
  item.append(button);
  list.append(item);
  return { button, symbol, label };
}

const board = document.querySelector('[data-wonder-lineup]');
const positions = paradeOrder.map(() => createCard(board));
function renderBeatSlots(container, pattern, visibleBeats) {
  if (container.children.length !== pattern.length) {
    container.replaceChildren(...pattern.map(() => document.createElement('span')));
  }
  [...container.children].forEach((slot, index) => {
    const filled = index < visibleBeats;
    slot.textContent = filled ? arrows[pattern[index]] : '·';
    slot.classList.toggle('is-filled', filled);
  });
}

function describePattern(pattern) {
  return t('wonder.game.practiceRhythmRemember', {
    pattern: pattern.map(key => t('wonder.game.' + key.slice(5).toLowerCase())).join(', ')
  });
}

function renderPosition({ button, label }, index, character, selectedIndex, pointer, correct) {
  const selected = !button.disabled && (pointer?.from ?? selectedIndex) === index;
  const target = !button.disabled && pointer?.target === index;
  button.classList.toggle('is-swap-target', target);
  button.classList.toggle('is-correct', correct);
  button.setAttribute('aria-pressed', String(selected));
  const state = target ? t('wonder.game.dropSwap') : selected ? t('wonder.game.selection') : '';
  label.textContent = correct ? `✓ ${t('wonder.game.correctPosition')}` : state;
  const name = t('wonder.game.position', { number: index + 1, name: t('wonder.game.' + character) });
  button.setAttribute('aria-label', correct ? name + ', ' + t('wonder.game.correctPosition') : name);
}

function render() {
  document.body.dataset.scene = showingReference ? 'reveal' : phase;
  revealToast.hidden = !started || !['reveal', 'shuffling'].includes(phase);
  revealMessage.textContent = t(phase === 'shuffling' ? 'wonder.game.shuffling' : 'wonder.game.revealToast');
  revealCountdown.hidden = phase !== 'reveal';
  revealCountdown.textContent = String(revealCountdownValue);
  const correctCount = swapping ? null : lineup.filter((character, index) => character === paradeOrder[index]).length;
  if (!swapping) stageProgress.textContent = phase === 'restored' ? `${round + 1} / ${paradeRhythms.length}` : `${phase === 'swap' || phase === 'completed' ? correctCount : 0} / ${paradeOrder.length}`;
  positions.forEach((card, index) => {
    const character = (showingReference ? paradeOrder : lineup)[index];
    card.button.classList.toggle('is-performing', phase === 'restored' && index === round);
    card.button.parentElement.classList.toggle('is-in-formation', index < round);
    card.button.classList.toggle('is-on-beat', phase === 'restored' && index === round && beat % 2 === 1);
    card.symbol.dataset.character = character;
    const correct = !swapping && !showingReference && ['swap', 'restored', 'completed'].includes(phase) && character === paradeOrder[index];
    card.button.classList.toggle('is-correct', correct);
    card.button.disabled = swapping || !restored || showingReference || phase !== 'swap';
    renderPosition(card, index, character, selected, drag, correct);
  });
  stageTitle.textContent = t(phase === 'completed' ? 'wonder.game.finale' : phase === 'restored' ? 'wonder.game.rhythmTitle' : 'wonder.game.title');
  pauseButton.disabled = !started;
  controls.hidden = phase === 'restored' || phase === 'completed';
  rhythm.hidden = phase !== 'restored';
  finale.hidden = phase !== 'completed';
  stage.classList.toggle('is-celebrating', phase === 'completed');
  if (phase === 'restored') {
    const pattern = paradeRhythms[round];
    roundLabel.textContent = t('wonder.game.round', { current: round + 1, name: t('wonder.game.' + paradeOrder[round]) });
    renderBeatSlots(patternLabel, pattern, rhythmPhase === 'show' ? pattern.length : beat);
    patternLabel.classList.toggle('is-error', rhythmRetry);
    rhythmStart.disabled = rhythmPhase === 'show';
    rhythmStart.hidden = rhythmPhase === 'show';
    rhythmInput.hidden = rhythmPhase !== 'input';
    rhythmCountdown.hidden = rhythmPhase !== 'show';
    rhythmCountdown.textContent = String(rhythmCountdownValue);
    rhythm.classList.toggle('is-revealing', rhythmPhase === 'show');
    rhythm.classList.toggle('is-input', rhythmPhase === 'input');
  }
  referenceButton.hidden = phase !== 'swap';
  referenceButton.disabled = swapping || showingReference;
  referenceButton.textContent = t(showingReference ? 'wonder.game.referenceActive' : 'wonder.game.showReference');
  stage.classList.toggle('is-reference', showingReference);
  guideOpenButton.disabled = swapping || !restored || !started;
  stage.classList.toggle('is-shuffling', phase === 'shuffling');
  stage.classList.toggle('is-restored', phase === 'restored');
  if (phase === 'restored') {
    if (rhythmPhase === 'show') {
      const pattern = describePattern(paradeRhythms[round]);
      speakEve(round === 0 ? t('wonder.game.firstRhythm', { pattern }) : pattern);
    }
    else if (rhythmRetry) speakEve(t('wonder.game.practiceRhythmRetry'));
    else if (rhythmPhase === 'input') speakEve(beat
      ? t('wonder.game.beats', { count: beat, total: paradeRhythms[round].length })
      : t('wonder.game.rhythmInputHelp'));
    else speakEve(t('wonder.game.guideRhythm'));
    return;
  }
  const messageKey = showingReference ? 'reference' : drag || selected >= 0 ? 'swapHelp' : phase === 'reveal' ? 'lineupStory' : phase;
  speakEve(t(`wonder.game.${messageKey}`));
}

function saveLineup() {
  if (embedded) window.parent.postMessage({ type: 'novaland:wonder-state', checkpoint: { lineup, round } }, window.location.origin);
}

async function swap(from, target, { focusTarget = false } = {}) {
  if (swapping || phase !== 'swap' || showingReference || guide.open || pause.open) return;
  if (target < 0 || from === target) return;
  [lineup[from], lineup[target]] = [lineup[target], lineup[from]];
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    swapping = true;
    render();
    const movingCards = [positions[from].button, positions[target].button];
    movingCards.forEach(button => button.classList.add('is-moving'));
    const first = positions[from].symbol.getBoundingClientRect();
    const second = positions[target].symbol.getBoundingClientRect();
    const dx = second.left - first.left;
    const dy = second.top - first.top;
    try {
      await Promise.allSettled([from, target].map((index, order) => {
        const direction = order === 0 ? 1 : -1;
        positions[index].symbol.getAnimations().forEach(animation => animation.cancel());
        return positions[index].symbol.animate([
          { transform: `translate(${dx * direction}px, ${dy * direction}px) scale(.98)` },
          { transform: `translate(${dx * direction * .48}px, ${dy * direction * .48 - 30}px) scale(1.035)` },
          { transform: 'translate(0, 0) scale(1)' }
        ], { duration: 440, easing: 'cubic-bezier(.2, .8, .2, 1)' }).finished;
      }));
    }
    finally {
      movingCards.forEach(button => button.classList.remove('is-moving'));
    }
    swapping = false;
  }
  const solved = isParadeReady(lineup);
  selected = solved ? -1 : target;
  if (solved) phase = 'restored';
  saveLineup();
  render();
  if (phase === 'restored') revealRhythm();
  else if (focusTarget) positions[target].button.focus();
}

positions.forEach(({ button }, index) => {
  button.addEventListener('click', event => {
    if (event.detail && event.target.closest('button') !== document.elementFromPoint(event.clientX, event.clientY)?.closest('button')) return;
    selected = index;
    render();
  });
});

function bindSwapDrag(board, positions, onDrop, onDrag = () => {}) {
  let drag = null;
  let preview;

  function updatePreview(event) {
    if (!preview) return;
    preview.style.left = `${event.clientX}px`;
    preview.style.top = `${event.clientY}px`;
  }

  function clearDrag() {
    if (!drag) return;
    positions[drag.from].button.classList.remove('is-dragging');
    preview?.remove();
    preview = null;
    drag = null;
  }

  board.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    const from = positions.findIndex(({ button }) => button.contains(event.target));
    if (from < 0 || positions[from].button.disabled) return;
    drag = { from, pointerId: event.pointerId, target: -1 };
    const source = positions[from];
    const bounds = source.symbol.getBoundingClientRect();
    preview = document.createElement('span');
    preview.className = 'wonder-drag-preview';
    preview.setAttribute('aria-hidden', 'true');
    const symbol = document.createElement('span');
    symbol.className = 'wonder-game__symbol';
    symbol.dataset.character = source.symbol.dataset.character;
    symbol.style.width = `${bounds.width}px`;
    preview.append(symbol);
    document.body.append(preview);
    source.button.classList.add('is-dragging');
    updatePreview(event);
    source.button.setPointerCapture(event.pointerId);
    event.preventDefault();
    onDrag(drag);
  });

  board.addEventListener('pointermove', event => {
    if (drag?.pointerId !== event.pointerId) return;
    updatePreview(event);
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const target = positions.findIndex(({ button }, index) => index !== drag.from && button.contains(hit));
    if (target === drag.target) return;
    drag.target = target;
    onDrag(drag);
  });

  board.addEventListener('pointerup', event => {
    if (drag?.pointerId !== event.pointerId) return;
    const { from } = drag;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const target = positions.findIndex(({ button }) => button.contains(hit));
    clearDrag();
    onDrop(from, target);
    onDrag(drag);
  });

  board.addEventListener('lostpointercapture', event => {
    if (drag?.pointerId !== event.pointerId) return;
    clearDrag();
    onDrag(drag);
  });

  board.addEventListener('pointercancel', event => {
    if (drag?.pointerId !== event.pointerId) return;
    clearDrag();
    onDrag(drag);
  });
}

bindSwapDrag(board, positions, swap, nextDrag => {
  drag = nextDrag;
  render();
});

const practiceBoard = document.querySelector('[data-wonder-practice]');
const practiceStatus = document.querySelector('[data-wonder-practice-status]');
const practiceReset = document.querySelector('[data-wonder-practice-reset]');
const practiceCountdown = document.querySelector('[data-wonder-practice-countdown]');
const practicePositions = paradeOrder.map(() => createCard(practiceBoard));
let practiceLineup = [];
let practiceMode = 'position';
let practiceReveal = true;
let practicePhase = 'observe';
let practiceCountdownValue = Math.ceil(patternDuration / 1000);
let demoPhase = 'ready';
let demoBeat = 0;
const demoPattern = paradeRhythms[0];
const demoLabel = document.querySelector('[data-practice-pattern]');
const demoFeedback = document.querySelector('[data-practice-feedback]');
const demoStart = document.querySelector('[data-practice-rhythm-start]');
const demoInput = document.querySelector('[data-practice-rhythm-input]');

function renderDemoRhythm() {
  const visibleBeats = demoPhase === 'show' || demoPhase === 'success' ? demoPattern.length : demoPhase === 'input' ? demoBeat : 0;
  renderBeatSlots(demoLabel, demoPattern, visibleBeats);
  const message = {
    ready: 'guideRhythm',
    show: 'practiceRhythmRemember',
    input: 'rhythmInputHelp',
    retry: 'practiceRhythmRetry',
    success: 'practiceRhythmDone'
  }[demoPhase];
  demoFeedback.textContent = demoPhase === 'show'
    ? describePattern(demoPattern)
    : t('wonder.game.' + message);
  demoFeedback.classList.toggle('is-error', demoPhase === 'retry');
  demoStart.disabled = demoPhase === 'show';
  demoStart.textContent = t(demoPhase === 'success' ? 'mission.demoReset' : 'wonder.game.hint');
  demoInput.hidden = demoPhase === 'show' || demoPhase === 'success' || demoPhase === 'ready';
}

function enterDemoBeat(key) {
  if (demoPhase !== 'input' && demoPhase !== 'retry') return;
  demoPhase = 'input';
  if (key !== demoPattern[demoBeat]) {
    demoBeat = 0;
    demoPhase = 'retry';
  }
  else if (++demoBeat === demoPattern.length) demoPhase = 'success';
  renderDemoRhythm();
  if (demoPhase !== 'input') demoStart.focus();
}

function revealDemo() {
  if (demoPhase === 'success') demoBeat = 0;
  window.clearTimeout(demoTimer);
  demoPhase = 'show';
  renderDemoRhythm();
  demoTimer = window.setTimeout(() => {
    demoPhase = 'input';
    renderDemoRhythm();
  }, patternDuration);
}
demoStart.addEventListener('click', revealDemo);

demoInput.addEventListener('click', event => {
  const button = event.target.closest('[data-beat]');
  if (button) enterDemoBeat(button.dataset.beat);
});

guide.addEventListener('keydown', event => {
  if (practiceMode !== 'rhythm' || !['input', 'retry'].includes(demoPhase) || !directions.includes(event.key)) return;
  event.preventDefault();
  if (!event.repeat) enterDemoBeat(event.key);
});

const practiceTabs = [...guide.querySelectorAll('[data-practice-mode]')];
const practicePanels = [...guide.querySelectorAll('[data-practice-panel]')];
function selectPractice(mode) {
  const previous = practiceMode;
  practiceMode = mode;
  practiceTabs.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.practiceMode === mode)));
  practicePanels.forEach(panel => { panel.hidden = panel.dataset.practicePanel !== mode; });
  if (mode === 'rhythm' && previous !== mode) revealDemo();
  else if (mode !== 'rhythm') window.clearTimeout(demoTimer);
  window.clearTimeout(practiceTimer);
  window.clearInterval(practiceCountdownTimer);
  if (mode === 'position' && practiceReveal) schedulePracticeShuffle();
}

practiceTabs.forEach(button => button.addEventListener('click', () => selectPractice(button.dataset.practiceMode)));
let practiceSelected = -1;
let practiceDrag = null;

function setPracticeStatus(lines) {
  const fragment = document.createDocumentFragment();
  lines.forEach((line, index) => {
    if (index) fragment.append(document.createElement('br'));
    fragment.append(line);
  });
  practiceStatus.replaceChildren(fragment);
}

function renderPractice() {
  const solved = !practiceReveal && isParadeReady(practiceLineup);
  practicePositions.forEach((card, index) => {
    const character = practiceLineup[index];
    card.button.disabled = practiceReveal || practicePhase === 'shuffle';
    card.symbol.dataset.character = character;
    renderPosition(card, index, character, practiceSelected, practiceDrag, !practiceReveal && character === paradeOrder[index]);
  });
  practiceReset.disabled = practiceReveal || practicePhase === 'shuffle';
  practiceReset.textContent = t('mission.demoReset');
  practiceCountdown.hidden = practicePhase !== 'observe';
  practiceCountdown.textContent = String(practiceCountdownValue);
  practiceCountdown.setAttribute('aria-label', t('wonder.game.practiceCountdown', { count: practiceCountdownValue }));
  if (practicePhase === 'restore' && !solved && !practiceDrag && practiceSelected < 0) setPracticeStatus([t('wonder.game.practiceShuffleStatusTitle'), t('wonder.game.practiceShuffleStatusCopy')]);
  else setPracticeStatus([practicePhase === 'restore' ? solved ? t('wonder.game.restored') : t('wonder.game.swapHelp') : t('wonder.game.practiceObserveStatus')]);
}

function resetPractice() {
  window.clearTimeout(practiceTimer);
  window.clearInterval(practiceCountdownTimer);
  practiceReveal = true;
  practicePhase = 'observe';
  practiceCountdownValue = Math.ceil(patternDuration / 1000);
  practiceLineup = [...paradeOrder];
  practiceSelected = -1;
  renderPractice();
}

function swapPractice(from, target, { focusTarget = false } = {}) {
  if (practiceReveal || target < 0 || target === from) return;
  [practiceLineup[from], practiceLineup[target]] = [practiceLineup[target], practiceLineup[from]];
  practiceSelected = target;
  renderPractice();
  if (focusTarget) practicePositions[target].button.focus();
}

practicePositions.forEach(({ button }, index) => {
  button.addEventListener('click', event => {
    if (event.detail && !button.contains(document.elementFromPoint(event.clientX, event.clientY))) return;
    practiceSelected = index;
    renderPractice();
  });
  button.addEventListener('keydown', event => {
    if (!directions.includes(event.key)) return;
    event.preventDefault();
    if (!event.repeat) swapPractice(index, getSwapTarget(index, event.key), { focusTarget: true });
  });
});
bindSwapDrag(practiceBoard, practicePositions, swapPractice, nextDrag => {
  practiceDrag = nextDrag;
  renderPractice();
});
function schedulePracticeShuffle() {
  window.clearTimeout(practiceTimer);
  window.clearInterval(practiceCountdownTimer);
  const deadline = Date.now() + patternDuration;
  const updateCountdown = () => {
    practiceCountdownValue = Math.max(1, Math.ceil((deadline - Date.now()) / 1000));
    renderPractice();
  };
  updateCountdown();
  practiceCountdownTimer = window.setInterval(updateCountdown, 200);
  practiceTimer = window.setTimeout(() => {
    window.clearInterval(practiceCountdownTimer);
    practiceReveal = false;
    practicePhase = 'shuffle';
    [practiceLineup[0], practiceLineup[1]] = [practiceLineup[1], practiceLineup[0]];
    renderPractice();
    practiceTimer = window.setTimeout(() => {
      practicePhase = 'restore';
      renderPractice();
    }, 700);
  }, patternDuration);
}

practiceReset.addEventListener('click', () => {
  resetPractice();
  schedulePracticeShuffle();
});

referenceButton.addEventListener('click', () => {
  showingReference = true;
  selected = -1;
  schedulePosition();
});

function schedulePosition() {
  window.clearTimeout(positionTimer);
  window.clearInterval(revealCountdownTimer);
  if (phase === 'reveal' && !showingReference) {
    const deadline = Date.now() + patternDuration;
    const updateCountdown = () => {
      revealCountdownValue = Math.max(1, Math.ceil((deadline - Date.now()) / 1000));
      render();
    };
    updateCountdown();
    revealCountdownTimer = window.setInterval(updateCountdown, 200);
  }
  render();
  positionTimer = window.setTimeout(() => {
    if (showingReference) {
      showingReference = false;
      render();
      return;
    }
    window.clearInterval(revealCountdownTimer);
    phase = 'shuffling';
    render();
    positionTimer = window.setTimeout(() => {
      lineup = [paradeOrder[3], paradeOrder[0], paradeOrder[1], paradeOrder[2]];
      phase = 'swap';
      saveLineup();
      render();
    }, 1200);
  }, patternDuration);
}

function resumePosition() {
  if (phase === 'shuffling') phase = 'reveal';
  if (phase === 'reveal' || showingReference) schedulePosition();
}

function revealRhythm() {
  window.clearTimeout(rhythmTimer);
  window.clearInterval(rhythmCountdownTimer);
  rhythmRetry = false;
  rhythmPhase = 'show';
  const deadline = Date.now() + patternDuration;
  const updateCountdown = () => {
    rhythmCountdownValue = Math.max(1, Math.ceil((deadline - Date.now()) / 1000));
    render();
  };
  updateCountdown();
  rhythmCountdownTimer = window.setInterval(updateCountdown, 200);
  render();
  rhythmTimer = window.setTimeout(() => {
    window.clearInterval(rhythmCountdownTimer);
    rhythmPhase = 'input';
    render();
  }, patternDuration);
}
rhythmStart.addEventListener('click', revealRhythm);

function enterBeat(key) {
  if (phase !== 'restored' || rhythmPhase !== 'input' || guide.open || pause.open) return;
  if (key !== paradeRhythms[round][beat]) {
    beat = 0;
    rhythmRetry = true;
    render();
    rhythmStart.focus();
    return;
  }
  const performer = positions[round].symbol;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const distance = performer.offsetWidth * .24;
    const x = key === 'ArrowLeft' ? -distance : key === 'ArrowRight' ? distance : 0;
    const y = key === 'ArrowUp' ? -distance : key === 'ArrowDown' ? distance : 0;
    performer.getAnimations().forEach(animation => animation.cancel());
    performer.animate([
      { transform: 'none' },
      { transform: `translate(${x}px, ${y}px)`, offset: .4 },
      { transform: 'none' }
    ], { duration: 280, easing: 'ease-out' });
  }
  beat += 1;
  if (beat < paradeRhythms[round].length) {
    render();
    return;
  }
  beat = 0;
  round += 1;
  if (round === paradeRhythms.length) phase = 'completed';
  saveLineup();
  render();
  if (phase === 'completed') {
    if (embedded) recordButton.focus();
    else finale.querySelector('h2').focus();
  } else revealRhythm();
}

rhythmInput.addEventListener('click', event => {
  const button = event.target.closest('[data-beat]');
  if (button) enterBeat(button.dataset.beat);
});

recordButton.hidden = !embedded;
recordButton.addEventListener('click', () => {
  window.parent.postMessage({ type: 'novaland:wonder-record' }, window.location.origin);
});

function exitMission() {
  if (embedded) window.parent.postMessage({ type: 'novaland:wonder-exit', destination: 'control-room' }, window.location.origin);
  else window.location.assign('./index.html');
}

function openGuide() {
  window.clearTimeout(positionTimer);
  window.clearInterval(revealCountdownTimer);
  window.clearTimeout(rhythmTimer);
  window.clearInterval(rhythmCountdownTimer);
  resetPractice();
  selectPractice('position');
  demoPhase = 'ready';
  renderDemoRhythm();
  guideStartButton.hidden = started;
  guideReturnButton.hidden = !started;
  guideModal.open({ focusTarget: guideCloseButton, opener: started ? guideOpenButton : null });
}

function closeGuide() {
  window.clearTimeout(practiceTimer);
  window.clearInterval(practiceCountdownTimer);
  window.clearTimeout(demoTimer);
  if (started) {
    guideModal.close();
    resumePosition();
    if (phase === 'restored' && rhythmPhase === 'show') revealRhythm();
  }
  else exitMission();
}

guideOpenButton.addEventListener('click', openGuide);
guideCloseButton.addEventListener('click', closeGuide);
guideReturnButton.addEventListener('click', closeGuide);
guideStartButton.addEventListener('click', () => {
  started = true;
  render();
  guideModal.close();
  window.clearTimeout(practiceTimer);
  resumePosition();
});
function openPause() {
  if (swapping) return;
  if (!started || pause.open || guide.open) return;
  window.clearTimeout(rhythmTimer);
  window.clearInterval(rhythmCountdownTimer);
  window.clearTimeout(positionTimer);
  window.clearInterval(revealCountdownTimer);
  pauseModal.open({ focusTarget: resumeButton, opener: document.activeElement });
}
pause.addEventListener('close', () => {
  resumePosition();
  if (phase === 'restored' && rhythmPhase === 'show') revealRhythm();
});
pauseButton.addEventListener('click', openPause);
resumeButton.addEventListener('click', pauseModal.close);
document.querySelector('[data-wonder-pause-exit]').addEventListener('click', exitMission);
document.addEventListener('keydown', event => {
  if (!guide.open && !pause.open && phase === 'restored' && rhythmPhase === 'input' && directions.includes(event.key)) {
    event.preventDefault();
    if (!event.repeat) enterBeat(event.key);
    return;
  }
  if (!guide.open && !pause.open && phase === 'swap' && selected >= 0 && directions.includes(event.key)) {
    event.preventDefault();
    if (!event.repeat) swap(selected, getSwapTarget(selected, event.key), { focusTarget: true });
    return;
  }
  if (event.key !== 'Escape' || event.repeat || guide.open || pause.open) return;
  event.preventDefault();
  openPause();
});
window.addEventListener('message', event => {
  if (!embedded || event.source !== window.parent || event.origin !== window.location.origin) return;
  if (event.data?.type === 'novaland:wonder-pause') {
    if (guide.open) closeGuide();
    else if (pause.open) pauseModal.close();
    else openPause();
  }
  if (event.data?.type === 'novaland:wonder-restore' && !restored) {
    const checkpoint = previewPhase === 'guide' ? null : normalizeParadeCheckpoint(event.data.checkpoint ?? (previewPhase === 'rhythm' ? { lineup: paradeOrder } : null));
    if (checkpoint) {
      lineup = checkpoint.lineup;
      round = checkpoint.round;
      phase = round === paradeRhythms.length ? 'completed' : isParadeReady(lineup) ? 'restored' : 'swap';
    }
    restored = true;
    started = previewPhase === 'play' || Boolean(checkpoint);
    render();
    if (phase === 'restored') revealRhythm();
    else if (!started) openGuide();
    else resumePosition();
  }
});
window.addEventListener('storage', event => {
  if (event.key !== 'novaLandLanguage') return;
  initializeLanguage();
  render();
  if (guide.open) {
    renderPractice();
    renderDemoRhythm();
  }
});

initializeLanguage();
render();
if (embedded) window.parent.postMessage({ type: 'novaland:wonder-ready' }, window.location.origin);
else if (!started) openGuide();
else resumePosition();
