import { createArchiveController } from './archive.js?v=coupon-qr';
import { createCoasterRepair } from './coaster-repair.js';
import { createControlRoomController } from './control-room.js';
import { createEveController } from './eve.js';
import { cosmicVoyage, facilities, getExplorerProfile } from './data.js';
import { createIntroController } from './intro.js';
import { initializeLanguage, t } from './locales.js';
import { createMapController } from './map.js';
import { createMobileMapController } from './map-mobile.js';
import { createMissionController } from './mission.js';
import { createLightGarden } from './luna-light.js';
import { findRestorableMissionId } from './mission-state.js';
import { createNavigationController } from './navigation.js';
import { createProfileEditor } from './profile-editor.js';
import { clearProgress, finishCosmicVoyage, getMissionPreview, isMissionPreview, readProgress, updateMissionProgress } from './progress.js';
import { createSettingsController } from './settings.js';
import { createSparkPreviewCheckpoint, isSparkStageCorrect, normalizeSparkCheckpoint, sparkStages } from './spark-game-state.js';
import { normalizeParadeCheckpoint, paradeOrder, paradeRhythms } from './wonder-game-state.js';
import { createDialogController, createModalController, createOverlayController, createToast } from './ui.js';

initializeLanguage();

const missionPreview = getMissionPreview();
const shouldPreviewMission = isMissionPreview();
const previewIssuedAt = new Date(Date.now() - 60000);
const previewExplorer = { name: 'TEST EXPLORER', gender: 'female', id: 'NL-TEST-0000', introCompleted: true, issuedAt: previewIssuedAt.toISOString(), issueDate: new Intl.DateTimeFormat('en-CA').format(previewIssuedAt).replaceAll('-', '.') };

const screens = document.querySelectorAll('[data-screen]');
const explorerProfileName = document.querySelector('#explorer-profile-name');
const explorerProfileImage = document.querySelector('.explorer-profile__image');
const appBackButton = document.querySelector('[data-app-back]');
const worldTitle = document.querySelector('#world-title');
const toast = createToast();
window.addEventListener('novaland:progress-save-failed', () => toast.show(t('progress.saveFailed')));
const dialog = createDialogController();
let navigation = null;
let pendingStampAward = false;
const overlay = createOverlayController({ onRequestClose: () => navigation?.back() });
const archive = createArchiveController({
  showToast: toast.show,
  onTabChange: (archiveTab) => navigation?.replace({ ...navigation.current(), archiveTab }, { applyRoute: false })
});
const profileEditor = createProfileEditor({ onSave: updateExplorer });
const eve = createEveController();
const mobileMap = createMobileMapController();
let map = null;
let mapStarted = false;
let intro = null;
let currentExplorer = null;
let controlRoom = null;

function renderExplorerProfile(explorer) {
  const profile = getExplorerProfile(explorer.gender);
  if (explorerProfileName) {
    explorerProfileName.textContent = explorer.name;
  }
  if (explorerProfileImage) {
    explorerProfileImage.src = profile.image;
    explorerProfileImage.alt = profile.alt;
  }
}

function updateExplorer(explorer) {
  currentExplorer = explorer;
  archive.setExplorer(explorer);
  renderExplorerProfile(explorer);
  toast.show(t('profile.saved'));
}

function showScreen(screenName, { deferLighting = false } = {}) {
  if (screenName !== 'map') {
    eve.cancel();
  }
  if (screenName !== 'control-room') {
    controlRoom?.cancel();
  }
  screens.forEach((screen) => {
    const isActive = screen.dataset.screen === screenName;
    screen.hidden = !isActive;
    screen.classList.toggle('is-active', isActive);
  });

  if (screenName === 'map' && mapStarted) {
    map.render();
    map.playIntro();
    map.announceReturn({ deferLighting });
  }
}

controlRoom = createControlRoomController({
  getExplorer: () => currentExplorer,
  onShowScreen: (screenName) => {
    map?.restoreFacilitySelection(controlRoom.getFacility()?.id);
    showScreen(screenName);
  },
  showToast: toast.show
});

function createEmbeddedMission(facilityId) {
  const entry = document.querySelector(`[data-${facilityId}-entry]`);
  const frame = document.querySelector(`[data-${facilityId}-frame]`);
  const modal = createModalController(entry, {
    onCancel: () => frame.contentWindow.postMessage({ type: `novaland:${facilityId}-pause` }, window.location.origin),
    onClose: () => {
      if (!entry.open) {
        frame.contentWindow.location.replace('about:blank');
        controlRoom.refreshLanguage();
      }
    }
  });

  function open(previewPhase) {
    if (entry.open) return;
    controlRoom.cancel();
    // Replace the child document without adding an extra browser Back entry.
    const frameUrl = new URL(`./${facilityId}-game.html`, window.location.href);
    frameUrl.searchParams.set('embedded', '1');
    if (previewPhase && (previewPhase !== 'guide' || facilityId === 'wonder')) {
      frameUrl.searchParams.set('facility', facilityId);
      frameUrl.searchParams.set('mission-preview', previewPhase);
    }
    frame.contentWindow.location.replace(frameUrl.href);
    const opener = facilityId === 'cosmic' ? document.activeElement : document.querySelector('[data-mission-open]');
    modal.open({ focusTarget: frame, opener });
  }
  return { entry, frame, open, close: modal.close };
}

const { entry: lunaEntry, frame: lunaFrame, open: openLuna, close: closeLuna } = createEmbeddedMission('luna');
const { entry: sparkEntry, frame: sparkFrame, open: openSpark, close: closeSpark } = createEmbeddedMission('spark');
const { entry: wonderEntry, frame: wonderFrame, open: openWonder, close: closeWonder } = createEmbeddedMission('wonder');
const { entry: cosmicEntry, frame: cosmicFrame, open: openCosmic, close: closeCosmic } = createEmbeddedMission('cosmic');

function openMissionRecord(facilityId) {
  if (facilityId === 'wonder' && missionPreview?.valid && missionPreview.facility === 'wonder' && missionPreview.phase === 'completed') {
    map.queueCosmicLighting();
  }
  navigation.replace({ screen: 'map', deferLighting: true });
  navigation.push({ screen: 'map', overlay: 'explorer-archive-overlay', archiveTab: 'passport', archiveStamp: facilityId });
}

function exitEmbeddedMission(destination) {
  if (destination === 'control-room') navigation.back();
  else if (destination === 'map') {
    navigation.replace({ screen: 'map' });
    map.focusReturnTarget();
  }
}
window.addEventListener('message', (event) => {
  if (event.origin !== window.location.origin) return;
  if (event.source === cosmicFrame.contentWindow && cosmicEntry.open) {
    const progress = readProgress(currentExplorer);
    if (event.data?.type === 'novaland:cosmic-ready') {
      cosmicFrame.contentWindow.postMessage({ type: 'novaland:cosmic-restore', checkpoint: progress.missions.cosmic?.checkpoint }, window.location.origin);
    }
    if (event.data?.type === 'novaland:cosmic-arrived' && progress.missions.cosmic.phase !== 'completed'
      && facilities.every(({ id }) => progress.facilities[id].status === 'completed')) {
      const arrived = updateMissionProgress(progress, 'cosmic', {
        phase: 'testing',
        checkpoint: { activeSignals: facilities.map(({ id }) => id) }
      });
      finishCosmicVoyage(arrived);
    }
    if (event.data?.type === 'novaland:cosmic-finish') {
      const finished = finishCosmicVoyage(progress);
      if (finished.missions.cosmic.phase === 'completed') openMissionRecord('cosmic');
    }
    if (event.data?.type === 'novaland:cosmic-exit') {
      exitEmbeddedMission(event.data.destination);
    }
    return;
  }
  if (event.source === wonderFrame.contentWindow && wonderEntry.open) {
    const progress = readProgress(currentExplorer);
    if (event.data?.type === 'novaland:wonder-ready') {
      wonderFrame.contentWindow.postMessage({ type: 'novaland:wonder-restore', checkpoint: progress.facilities.wonder.status === 'completed' ? { lineup: paradeOrder, round: paradeRhythms.length } : progress.missions.wonder.checkpoint }, window.location.origin);
    }
    if (event.data?.type === 'novaland:wonder-state' && progress.facilities.wonder.status === 'available') {
      const checkpoint = normalizeParadeCheckpoint(event.data.checkpoint);
      if (checkpoint) {
        if (checkpoint.round === paradeRhythms.length) {
          if (map.completeFacility('wonder')) pendingStampAward = true;
        } else updateMissionProgress(progress, 'wonder', { phase: 'playing', checkpoint });
      }
    }
    if (event.data?.type === 'novaland:wonder-record' && progress.facilities.wonder.status === 'completed') openMissionRecord('wonder');
    if (event.data?.type === 'novaland:wonder-exit') exitEmbeddedMission(event.data.destination);
    return;
  }
  if (event.source === sparkFrame.contentWindow && sparkEntry.open) {
    if (event.data?.type === 'novaland:spark-ready') {
      const progress = readProgress(currentExplorer);
      const checkpoint = progress.missions.spark.checkpoint ?? (missionPreview?.valid && missionPreview.facility === 'spark' ? createSparkPreviewCheckpoint(missionPreview.phase, missionPreview.stageIndex) : null);
      sparkFrame.contentWindow.postMessage({ type: 'novaland:spark-restore', checkpoint }, window.location.origin);
    }
    if (event.data?.type === 'novaland:spark-state') {
      const progress = readProgress(currentExplorer);
      if (progress.facilities.spark.status !== 'available' || !event.data.started) return;
      const checkpoint = normalizeSparkCheckpoint(event.data.checkpoint);
      updateMissionProgress(progress, 'spark', { phase: event.data.paused ? 'paused' : 'playing', checkpoint });
      if (event.data.complete && checkpoint.stageIndex === sparkStages.length - 1 && isSparkStageCorrect(checkpoint.stageIndex, checkpoint.placements)) {
        if (map.completeFacility('spark')) pendingStampAward = true;
        controlRoom.refreshState();
      }
    }
    if (event.data?.type === 'novaland:spark-record' && readProgress(currentExplorer).facilities.spark.status === 'completed') {
      openMissionRecord('spark');
    }
    if (event.data?.type === 'novaland:spark-exit') {
      exitEmbeddedMission(event.data.destination);
    }
    return;
  }
  if (event.source !== lunaFrame.contentWindow || !lunaEntry.open) return;
  if (event.data?.type === 'novaland:luna-ready') {
    const progress = readProgress(currentExplorer);
    lunaFrame.contentWindow.postMessage({ type: 'novaland:luna-restore', checkpoint: progress.missions.luna.checkpoint }, window.location.origin);
    return;
  }
  if (event.data?.type === 'novaland:luna-state') {
    const progress = readProgress(currentExplorer);
    if (progress.facilities.luna.status !== 'available' || !event.data.started) return;
    const checkpoint = createLightGarden().restore(event.data.checkpoint);
    updateMissionProgress(progress, 'luna', { phase: event.data.paused ? 'paused' : 'playing', checkpoint });
    if (checkpoint.complete) {
      if (map.completeFacility('luna')) pendingStampAward = true;
      controlRoom.refreshState();
    }
    return;
  }
  if (event.data?.type === 'novaland:luna-record') {
    openMissionRecord('luna');
    return;
  }
  if (event.data?.type !== 'novaland:luna-exit') return;
  exitEmbeddedMission(event.data.destination);
});

function enterMap(explorer, { focusMap = false } = {}) {
  currentExplorer = explorer;
  archive.setExplorer(explorer);
  renderExplorerProfile(explorer);

  showScreen('map');
  if (!mapStarted) {
    map.start(eve.initialMessage, explorer);
    mapStarted = true;
  }

  navigation?.replace({ screen: 'map' }, { applyRoute: false });

  if (!shouldPreviewMission) {
    const progress = readProgress(explorer);
    const resumableMissionId = findRestorableMissionId(progress);
    const resumableFacility = getFacility(resumableMissionId);
    if (resumableFacility) {
      controlRoom.show(resumableFacility);
      navigation?.push({ screen: 'control-room', facilityId: resumableFacility.id }, { applyRoute: false });
      if (resumableFacility.id === 'coaster') window.setTimeout(() => mission.open(resumableFacility, controlRoom.getFocusTarget()), 120);
      return;
    }
  }

  if (focusMap) {
    window.setTimeout(() => worldTitle?.focus({ preventScroll: true }), 120);
  }
}

function getFacility(facilityId) {
  return [...facilities, cosmicVoyage].find((facility) => facility.id === facilityId) ?? null;
}

function enterControlRoom(facility) {
  if (facility.id === 'cosmic') {
    navigation.push({ screen: 'map', cosmicPlay: true });
    return;
  }
  window.setTimeout(() => {
    controlRoom.show(facility, { announce: true });
    navigation?.push({ screen: 'control-room', facilityId: facility.id }, { applyRoute: false });
  }, 180);
}

map = createMapController({
  cancelEveSpeech: eve.cancel,
  onEnterControlRoom: enterControlRoom,
  speakEve: eve.speak
});

const mission = createMissionController({
  showToast: toast.show,
  createGame: createCoasterRepair,
  duration: 90,
  getExplorer: () => currentExplorer,
  onComplete: (facility) => {
    map.completeFacility(facility.id);
    controlRoom.refreshState();
  },
  onControlRoom: () => controlRoom.refreshState(),
  onExit: () => {
    navigation?.replace({ screen: 'map' });
    map.focusReturnTarget();
  },
  onRecord: ({ award = false } = {}) => {
    navigation?.replace({ screen: 'map' });
    pendingStampAward = award;
    navigation?.push({ screen: 'map', overlay: 'explorer-archive-overlay', archiveTab: 'passport', archiveStamp: 'coaster' });
  },
  testSteps: ['connection', 'trial', 'safety']
});

intro = createIntroController({
  onComplete: enterMap,
  onRouteChange: (route, { replace = false } = {}) => {
    if (replace) {
      navigation?.replace(route, { applyRoute: false });
      return;
    }
    navigation?.push(route, { applyRoute: false });
  }
});

function applyNavigationRoute(route, { previousRoute, source } = {}) {
  if (!route) {
    return;
  }

  if (route.screen === 'intro' && currentExplorer?.introCompleted) {
    navigation?.back();
    return;
  }

  overlay.close();
  if (!route.lunaPlay) closeLuna();
  if (!route.sparkPlay) closeSpark();
  if (!route.wonderPlay) closeWonder();
  if (!route.cosmicPlay) closeCosmic();
  mobileMap.reset();
  if (mission.isOpen()) {
    mission.close();
  }

  if (route.screen === 'intro') {
    if (previousRoute?.screen !== 'intro') {
      showScreen('intro');
    }
    const introStateChanged = previousRoute?.screen !== 'intro'
      || previousRoute.scene !== route.scene
      || previousRoute.step !== route.step;
    if (introStateChanged) {
      intro.navigate(route);
    }
  } else if (route.screen === 'control-room') {
    const facility = getFacility(route.facilityId);
    if (facility) {
      if (previousRoute?.screen !== 'control-room' || previousRoute.facilityId !== facility.id) {
        controlRoom.show(facility);
      } else {
        controlRoom.refreshState();
      }
    }
  } else {
    if (previousRoute?.screen !== 'map') {
      showScreen('map', { deferLighting: Boolean(route.overlay || (source === 'replace' && route.deferLighting)) });
    }
    if (route.panel) {
      mobileMap.open(route.panel);
    } else if (previousRoute?.panel) {
      document.querySelector(`[data-mobile-panel-toggle="${previousRoute.panel}"]`)?.focus({ preventScroll: true });
    } else if (source === 'popstate' && previousRoute?.screen === 'control-room') {
      map.focusReturnTarget();
    }
  }

  if (route.screen === 'map' && !route.overlay && !(source === 'replace' && route.deferLighting)) map.revealCosmicLighting();
  if (route.overlay) {
    if (route.overlay === 'settings-overlay') {
      settings.setScope(route.settingsScope);
    } else if (route.overlay === 'explorer-archive-overlay') {
      archive.open(route.archiveTab, currentExplorer, { stamp: route.archiveStamp, award: pendingStampAward });
      pendingStampAward = false;
    }
    overlay.open(document.querySelector(`#${route.overlay}`));
  }
  if (route.screen === 'control-room' && route.facilityId === 'luna' && route.lunaPlay) {
    openLuna(route.previewPhase);
  }
  if (route.screen === 'control-room' && route.facilityId === 'spark' && route.sparkPlay) {
    openSpark(route.previewPhase);
  }
  if (route.screen === 'control-room' && route.facilityId === 'wonder' && route.wonderPlay && readProgress(currentExplorer).facilities.wonder.status !== 'locked') {
    openWonder(route.previewPhase);
  }
  if (route.screen === 'map' && route.cosmicPlay
    && facilities.every(({ id }) => readProgress(currentExplorer).facilities[id].status === 'completed')) {
    openCosmic(route.previewPhase);
  }
}

navigation = createNavigationController({ button: appBackButton, onNavigate: applyNavigationRoute });

const settings = createSettingsController({ showToast: toast.show });

async function handleDocumentClick(event) {
  const missionOpenButton = event.target.closest('[data-mission-open]');
  const controlFacility = controlRoom.getFacility();
  if (missionOpenButton && controlFacility?.id === 'coaster') {
    mission.open(controlFacility, missionOpenButton);
    return;
  }
  if (missionOpenButton && controlFacility?.id === 'luna') {
    navigation.push({ screen: 'control-room', facilityId: 'luna', lunaPlay: true });
    return;
  }
  if (missionOpenButton && controlFacility?.id === 'spark') {
    navigation.push({ screen: 'control-room', facilityId: 'spark', sparkPlay: true });
    return;
  }
  if (missionOpenButton && controlFacility?.id === 'wonder' && readProgress(currentExplorer).facilities.wonder.status === 'available') {
    navigation.push({ screen: 'control-room', facilityId: 'wonder', wonderPlay: true });
    return;
  }
  if (missionOpenButton && controlFacility?.id === 'cosmic') {
    if (readProgress(currentExplorer).missions.cosmic.phase === 'completed') {
      openMissionRecord('cosmic');
      return;
    }
    navigation.push({ screen: 'control-room', facilityId: 'cosmic', cosmicPlay: true });
    return;
  }

  const passportEditButton = event.target.closest('[data-passport-edit]');
  if (passportEditButton) {
    profileEditor.open(passportEditButton.dataset.passportEdit, currentExplorer, passportEditButton);
    return;
  }

  if (event.target.closest('[data-register-back]')) {
    navigation.back();
    return;
  }

  const facilityButton = event.target.closest('button[data-facility]');
  if (facilityButton) {
    if (facilityButton.closest('.mission-panel') && !map.hasEnteredMission()) {
      if (navigation.current()?.panel) {
        navigation.back();
      } else {
        mobileMap.collapseMission();
      }
    }
    map.selectFacility(facilityButton);
    return;
  }

  const mobilePanelToggle = event.target.closest('[data-mobile-panel-toggle]');
  if (mobilePanelToggle) {
    const panelName = mobilePanelToggle.dataset.mobilePanelToggle;
    const currentRoute = navigation.current();
    if (currentRoute?.panel === panelName) {
      navigation.back();
    } else if (currentRoute?.panel) {
      navigation.replace({ ...currentRoute, panel: panelName });
    } else {
      navigation.push({ ...currentRoute, panel: panelName });
    }
    return;
  }

  const toastButton = event.target.closest('[data-toast]');
  if (toastButton) {
    toast.show(toastButton.dataset.toast);
    return;
  }

  const overlayOpenButton = event.target.closest('[data-overlay-open]');
  if (overlayOpenButton) {
    const settingsScope = overlayOpenButton.dataset.settingsScope || 'full';
    settings.setScope(settingsScope);
    const archiveTab = overlayOpenButton.dataset.archiveTab;
    navigation.push({
      ...navigation.current(),
      overlay: overlayOpenButton.dataset.overlayOpen,
      ...(overlayOpenButton.dataset.overlayOpen === 'settings-overlay' ? { settingsScope } : {}),
      ...(archiveTab ? { archiveTab } : {})
    });
    return;
  }

  if (event.target.closest('[data-overlay-close]')) {
    if (navigation.current()?.overlay) {
      navigation.back();
    } else {
      overlay.close();
    }
    return;
  }

  if (event.target.closest('[data-fullscreen-toggle]')) {
    settings.toggleFullscreen();
    return;
  }

  if (event.target.closest('[data-reset-progress]')) {
    const shouldReset = await dialog.confirm({
      tone: 'danger',
      eyebrowText: t('common.resetDialogEyebrow'),
      titleText: t('common.resetDialogTitle'),
      descriptionText: t('common.resetDialogDescription'),
      cancelText: t('common.cancel'),
      confirmText: t('common.resetDialogConfirm')
    });
    if (shouldReset) {
      clearProgress();
      intro.reset();
      window.location.href = window.location.pathname;
    }
    return;
  }

  const languageButton = event.target.closest('[data-language]');
  if (languageButton) {
    settings.selectLanguage(languageButton);
    return;
  }

}

function handleLanguageChange() {
  settings.render();
  archive.refreshLanguage();
  profileEditor.refreshLanguage();
  navigation.refresh();
  mobileMap.refreshLanguage();
  intro.refreshLanguage();
  eve.refreshLanguage();
  controlRoom.refreshLanguage();
  mission.refreshLanguage();
  if (currentExplorer && explorerProfileImage) {
    explorerProfileImage.alt = getExplorerProfile(currentExplorer.gender).alt;
  }
  if (mapStarted) {
    map.render();
  }
}

function handleKeydown(event) {
  if (mission.isOpen()) {
    return;
  }
  if (dialog.isOpen()) {
    if (event.key === 'Escape') {
      event.preventDefault();
      dialog.cancel();
    }
    return;
  }
  if (profileEditor.isOpen()) {
    return;
  }
  if (overlay.handleKeydown(event)) {
    return;
  }
  if (event.key === 'Escape' && navigation.current()?.panel) {
    event.preventDefault();
    navigation.back();
    return;
  }
  mobileMap.handleKeydown(event);
}

settings.render();
if (shouldPreviewMission) {
  enterMap(previewExplorer);
  if (!missionPreview.valid) {
    toast.show('지원하지 않는 시설 또는 테스트 단계야. 테스트 주소를 확인해줘.');
  } else if (missionPreview.facility === 'cosmic') {
    navigation.push({ screen: 'map', cosmicPlay: true, previewPhase: missionPreview.phase });
  } else {
    const facility = getFacility(missionPreview.facility);
    controlRoom.show(facility);
    navigation?.push({ screen: 'control-room', facilityId: facility.id }, { applyRoute: false });
    if (!['control-room', 'control-room-completed'].includes(missionPreview.phase)) {
      if (['luna', 'spark', 'wonder', 'cosmic'].includes(facility.id)) {
        navigation.push({ screen: 'control-room', facilityId: facility.id, [`${facility.id}Play`]: true, previewPhase: missionPreview.phase });
      } else {
        window.setTimeout(() => mission.open(facility, controlRoom.getFocusTarget(), { previewPhase: missionPreview.phase }), 120);
      }
    }
  }
} else {
  intro.start();
}

document.addEventListener('click', handleDocumentClick);
document.addEventListener('keydown', handleKeydown);
document.addEventListener('fullscreenchange', settings.syncFullscreenToggle);
window.addEventListener('novaland:languagechange', handleLanguageChange);
window.addEventListener('storage', (event) => {
  if (event.key === 'novaLandLanguage' && (lunaEntry.open || sparkEntry.open || wonderEntry.open || cosmicEntry.open)) {
    initializeLanguage();
    handleLanguageChange();
  }
});
