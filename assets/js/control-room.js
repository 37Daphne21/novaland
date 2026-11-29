import { getFacilityText } from './data.js';
import { createEveController } from './eve.js';
import { t } from './locales.js';
import { readProgress } from './progress.js';
import { isParadeReady, normalizeParadeCheckpoint, paradeOrder } from './wonder-game-state.js';

const COASTER_STAGE_CONNECTIONS = [2, 3, 4];

function getCoasterProgress(progress, isCompleted) {
  if (isCompleted) {
    return { connections: 9, steps: 3 };
  }
  const completed = progress.missions.coaster?.checkpoint?.completed;
  if (!Array.isArray(completed)) {
    return { connections: 0, steps: 0 };
  }
  return completed.reduce((result, stageCompleted, index) => {
    if (stageCompleted) {
      result.connections += COASTER_STAGE_CONNECTIONS[index] ?? 0;
      result.steps += 1;
    }
    return result;
  }, { connections: 0, steps: 0 });
}

export function createControlRoomController({ getExplorer, onShowScreen, showToast } = {}) {
  const screen = document.querySelector('[data-screen="control-room"]');
  const title = document.querySelector('#control-room-title');
  const type = document.querySelector('#control-room-type');
  const alert = document.querySelector('[data-control-room-alert]');
  const status = document.querySelector('[data-control-room-status]');
  const objectiveEyebrow = document.querySelector('[data-control-room-objective-eyebrow]');
  const objectiveTitle = document.querySelector('[data-control-room-objective-title]');
  const objective = document.querySelector('[data-control-room-objective]');
  const objectiveSteps = [
    { title: document.querySelector('[data-control-room-objective-inspect]'), description: document.querySelector('[data-control-room-objective-inspect-help]'), key: 'Inspect' },
    { title: document.querySelector('[data-control-room-objective-repair]'), description: document.querySelector('[data-control-room-objective-repair-help]'), key: 'Repair' },
    { title: document.querySelector('[data-control-room-objective-test]'), description: document.querySelector('[data-control-room-objective-test-help]'), key: 'Test' }
  ];
  const service = document.querySelector('[data-control-room-service]');
  const rail = document.querySelector('[data-control-room-rail]');
  const railSegments = [...document.querySelectorAll('.control-room__segments i')];
  const step = document.querySelector('[data-control-room-step]');
  const checkItem = document.querySelector('[data-control-room-check-item]');
  const check = document.querySelector('[data-control-room-check]');
  const cosmicCore = document.querySelector('[data-control-room-cosmic-core]');
  const missionStart = document.querySelector('[data-mission-open]');
  const operationStatus = document.querySelector('[data-control-room-operation]');
  const eve = createEveController(document.querySelector('.eve-panel--control'), {
    persistent: true,
    focusMotion: false,
    initialMessage: () => t('control.coasterEve')
  });
  let facility = null;

  function getMessage(nextFacility, isCompleted) {
    if (nextFacility.id === 'cosmic') {
      return t('control.cosmicEve');
    }
    if (nextFacility.id === 'wonder') {
      if (isCompleted) return t('facility.wonder.restored');
      return t(normalizeParadeCheckpoint(readProgress(getExplorer?.()).missions.wonder?.checkpoint) ? 'facility.wonder.resume' : 'control.wonderEve');
    }
    if (isCompleted) {
      const restoredKey = nextFacility.id === 'luna' ? 'control.lunaRestoredEve' : nextFacility.id === 'spark' ? 'control.sparkRestoredEve' : 'control.restoredEve';
      return t(restoredKey, { facility: nextFacility.name });
    }
    if (readProgress(getExplorer?.()).missions[nextFacility.id]?.checkpoint) {
      const resumeKey = nextFacility.id === 'luna' ? 'control.lunaResumeEve' : nextFacility.id === 'spark' ? 'control.sparkResumeEve' : 'control.resumeEve';
      return t(resumeKey);
    }
    if (nextFacility.id === 'coaster') return t('control.coasterEve');
    if (nextFacility.id === 'luna') return t('control.lunaEve');
    if (nextFacility.id === 'spark') return t('control.sparkEve');
    return getFacilityText(nextFacility, 'controlRoomMessage');
  }

  function render(nextFacility) {
    facility = nextFacility;
    const progress = readProgress(getExplorer?.());
    const facilityStatus = progress.facilities[nextFacility.id]?.status;
    const isCompleted = facilityStatus === 'completed';
    const isCoaster = nextFacility.id === 'coaster';
    const isLuna = nextFacility.id === 'luna';
    const isSpark = nextFacility.id === 'spark';
    const isWonder = nextFacility.id === 'wonder';
    const isCosmic = nextFacility.id === 'cosmic';
    const savedCheckpoint = progress.missions[nextFacility.id]?.checkpoint;
    const checkpoint = isWonder ? normalizeParadeCheckpoint(savedCheckpoint) : savedCheckpoint;
    const wonderReady = isWonder && (isCompleted || (checkpoint && isParadeReady(checkpoint.lineup)));
    const wonderService = isCompleted ? 'control.wonderRunning' : wonderReady ? 'control.wonderLaunched' : 'control.wonderService';
    const sparkSteps = isCompleted ? 4 : checkpoint ? checkpoint.stageIndex + (checkpoint.phase === 'charged' ? 1 : 0) : 0;
    const restoredPrefix = isLuna ? 'control.lunaRestored' : isSpark ? 'control.sparkRestored' : 'control.restored';
    const objectivePrefix = isCosmic ? 'cosmicObjective' : isWonder ? 'wonderObjective' : isCompleted ? (isLuna ? 'lunaRestoredObjective' : isSpark ? 'sparkRestoredObjective' : 'restoredObjective') : isLuna ? 'lunaObjective' : isSpark ? 'sparkObjective' : 'objective';
    const detail = document.querySelector('[data-control-room-detail]');
    const objectivePanel = document.querySelector('.control-room__objective');
    const statusPanel = document.querySelector('.control-room__status');
    if (detail && objectivePanel && statusPanel) {
      detail.hidden = !isLuna;
      if (isLuna) {
        detail.append(statusPanel, objectivePanel);
      } else {
        document.querySelector('.control-room__column--brief').append(objectivePanel);
        document.querySelector('.control-room__layout').append(statusPanel);
      }
    }
    if (cosmicCore) {
      cosmicCore.hidden = !isCosmic;
    }
    const coasterProgress = isCoaster ? getCoasterProgress(progress, isCompleted) : { connections: 0, steps: 0 };

    if (screen) {
      screen.dataset.facility = nextFacility.id;
      screen.classList.toggle('is-state-completed', isCompleted);
    }
    if (title) {
      title.textContent = nextFacility.name;
    }
    if (type) {
      type.textContent = getFacilityText(nextFacility, 'type');
    }
    if (alert) {
      alert.textContent = t(isCosmic ? 'control.cosmicAlert' : isWonder ? (isCompleted ? 'control.wonderRunning' : wonderReady ? 'control.wonderLineupConfirmed' : 'control.wonderAlert') : isCompleted ? `${restoredPrefix}Alert` : isLuna ? 'control.lunaAlert' : isSpark ? 'control.sparkAlert' : 'control.systemAlert');
    }
    if (status) {
      status.textContent = t(isCosmic ? 'control.cosmicStatus' : isWonder ? (wonderReady ? wonderService : checkpoint ? 'control.inProgress' : 'control.wonderStatus') : isCompleted ? `${restoredPrefix}Status` : checkpoint ? 'control.inProgress' : isLuna ? 'control.lunaStatus' : isSpark ? 'control.sparkStatus' : isCoaster ? 'control.coasterStatus' : 'control.pendingStatus');
    }
    if (objectiveEyebrow) {
      objectiveEyebrow.textContent = t(isCosmic ? 'control.cosmicObjectiveEyebrow' : isCompleted ? 'control.restoredObjectiveEyebrow' : 'control.objectiveEyebrow');
    }
    if (objectiveTitle) {
      objectiveTitle.textContent = t(isCosmic ? 'control.cosmicObjectiveTitle' : isWonder ? (isCompleted ? 'control.wonderRunning' : 'control.wonderObjectiveTitle') : isCompleted ? `${restoredPrefix}ObjectiveTitle` : isLuna ? 'control.lunaObjectiveTitle' : isSpark ? 'control.sparkObjectiveTitle' : 'control.objectiveTitle');
    }
    if (objective) {
      objective.textContent = t(isCosmic ? 'control.cosmicObjective' : isWonder ? (isCompleted ? 'facility.wonder.restored' : 'control.wonderObjective') : isCompleted ? `${restoredPrefix}Objective` : isLuna ? 'control.lunaObjective' : isSpark ? 'control.sparkObjective' : isCoaster ? 'control.coasterObjective' : 'control.pendingObjective');
    }
    objectiveSteps.forEach((step) => {
      if (step.title) {
        step.title.textContent = t(`control.${objectivePrefix}${step.key}`);
      }
      if (step.description) {
        step.description.textContent = t(`control.${objectivePrefix}${step.key}Help`);
      }
    });
    if (service) {
      service.textContent = t(isCosmic ? 'control.cosmicService' : isWonder ? wonderService : isLuna ? (isCompleted ? 'control.lunaRestored' : 'control.lunaService') : isSpark ? (isCompleted ? 'control.sparkRestored' : 'control.sparkService') : isCompleted ? 'control.trainRunning' : 'control.trainStopped');
    }
    if (rail) {
      rail.textContent = isCosmic ? t('control.cosmicConnectionValue') : isWonder ? t(isCompleted ? 'control.wonderStageActive' : 'control.wonderStandby') : isLuna ? t('control.lunaPrisms') : isSpark ? t(isCompleted ? 'control.sparkCoreStable' : 'control.sparkCoreUnstable') : `${coasterProgress.connections} / 9`;
    }
    railSegments.forEach((segment, index) => { segment.classList.toggle('is-active', index < coasterProgress.connections); });
    document.querySelector('.control-room__segments').hidden = isLuna || isSpark || isWonder || isCosmic;
    [['connection', 'railConnection', 'lunaConnection', 'sparkConnection', 'wonderStage', 'cosmicConnection'], ['step', 'restorationStep', 'lunaFlowers', 'sparkSequence', 'wonderCast', 'cosmicStep'], ['check', 'systemCheck', 'lunaLotus', 'sparkCharge', 'wonderOrder', 'cosmicCheck']].forEach(([name, commonKey, lunaKey, sparkKey, wonderKey, cosmicKey]) => {
      const label = document.querySelector(`[data-control-room-${name}-label]`);
      label.textContent = t(`control.${isCosmic ? cosmicKey : isWonder ? wonderKey : isLuna ? lunaKey : isSpark ? sparkKey : commonKey}`);
    });
    document.querySelector('[data-control-room-start-description]').textContent = t(isLuna ? 'control.lunaStartDescription' : isSpark ? 'control.sparkStartDescription' : isWonder ? 'wonder.game.title' : 'control.startDescription');
    const roomIcons = screen.querySelectorAll('use');
    roomIcons.forEach(icon => {
      if (!icon.dataset.originalHref) icon.dataset.originalHref = icon.getAttribute('href');
      const original = icon.dataset.originalHref;
      const facilityIcon = isLuna || isSpark || isWonder || isCosmic ? original.replace('#icon-rail', '#icon-signal').replace('#icon-shield', '#icon-mission') : original;
      icon.setAttribute('href', facilityIcon);
    });
    if (step) {
      step.textContent = isCosmic ? t('control.cosmicStepValue') : isWonder ? `${isCompleted ? paradeOrder.length : checkpoint?.lineup.filter((character, index) => character === paradeOrder[index]).length ?? 0} / ${paradeOrder.length}` : isLuna ? `${isCompleted ? 3 : checkpoint?.collected?.length ?? 0} / 3` : isSpark ? `${sparkSteps} / 4` : `${coasterProgress.steps} / 3`;
    }
    checkItem?.classList.toggle('is-warning', isCosmic ? false : isWonder ? !wonderReady : !isCompleted);
    if (check) {
      check.textContent = t(isCosmic ? 'control.cosmicCheckValue' : isLuna ? (isCompleted ? 'control.lunaBloom' : checkpoint?.collected?.length === 3 ? 'control.lunaReady' : 'control.lunaSleeping') : isSpark ? (isCompleted ? 'control.sparkChargeComplete' : 'control.sparkChargeEmpty') : isCompleted ? 'control.inspectionComplete' : 'control.inspectionRequired');
      if (isSpark) check.textContent = `${sparkSteps * 25}%`;
      if (isWonder) check.textContent = wonderReady && !isCompleted ? t('wonder.game.rhythmProgress', { count: checkpoint.round }) : t(wonderReady ? 'control.wonderReady' : 'control.wonderPending');
    }
    if (missionStart) {
      missionStart.hidden = (!isCoaster && !isLuna && !isSpark && !isCosmic && !(isWonder && facilityStatus === 'available')) || isCompleted;
      missionStart.disabled = false;
      missionStart.classList.toggle('is-pending', false);
      const label = missionStart.querySelector('strong');
      label.dataset.i18n = checkpoint && !isCompleted ? 'mission.resume' : isCosmic ? 'cosmic.game.begin' : 'mission.start';
      label.textContent = t(label.dataset.i18n);
    }
    if (operationStatus) {
      operationStatus.hidden = (!isCoaster && !isLuna && !isSpark && !isWonder) || !isCompleted;
      ['Title', 'Description'].forEach(suffix => {
        const label = operationStatus.querySelector(suffix === 'Title' ? 'strong' : '.control-room__start-copy > span');
        label.dataset.i18n = 'control.' + (isWonder ? 'wonderOperation' : isLuna ? 'lunaOperation' : isSpark ? 'sparkOperation' : 'operation') + suffix;
        label.textContent = t(label.dataset.i18n);
      });
    }

    return { isCompleted };
  }

  function show(nextFacility, { announce = false } = {}) {
    const state = render(nextFacility);
    eve.speak(() => getMessage(nextFacility, state.isCompleted));
    onShowScreen?.('control-room');
    if (nextFacility.id === 'luna') screen.scrollTop = 0;
    title?.focus({ preventScroll: true });
    if (announce) {
      showToast?.(getFacilityText(nextFacility, 'controlRoomMessage'));
    }
  }

  function refreshLanguage() {
    eve.refreshLanguage();
    if (facility) {
      render(facility);
    }
  }

  return {
    cancel: eve.cancel,
    getFacility: () => facility,
    getFocusTarget: () => title,
    refreshState: () => {
      if (!facility) return null;
      const state = render(facility);
      eve.speak(() => getMessage(facility, state.isCompleted));
      return state;
    },
    refreshLanguage,
    show
  };
}
