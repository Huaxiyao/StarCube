(function () {
  'use strict';

  var Stats = window.StarCubeStats;
  const CrossSolver = window.StarCubeCrossSolver || null;

  var RECORDS_KEY = 'starcube.records.v1';
  var SETTINGS_KEY = 'starcube.settings.v1';
  const Scopes = window.StarCubeStatScopes;
  const SCRAMBLE_SUBSETS = Scopes.subsets;
  var SELECTION_KEY = 'starcube.currentGroup.v1';
  const { THEMES, CUBE_SKIN_LABELS } = window.StarCubePreferences;
  const { PHASE_LABELS } = window.StarCubeRecordViews;
  var C = {
    normal: 'var(--text)',
    dim: 'var(--muted)',
    white: 'var(--text)',
    hold: 'var(--yellow)',
    ready: 'var(--green-bright)',
    bad: 'var(--red-text)'
  };

  function $(id) { return document.getElementById(id); }

  var el = {
    app: $('app'), navIndicator: $('navIndicator'), navTimer: $('navTimer'), navRecords: $('navRecords'), navReview: $('navReview'),
    navFormulas: $('navFormulas'), formulasView: $('formulasView'),
    timerView: $('timerView'), recordsView: $('recordsView'), reviewView: $('reviewView'), recentReview: $('recentReview'),
    confettiCanvas: $('confettiCanvas'), pbCelebrateBanner: $('pbCelebrateBanner'),
    timerMoreBtn: $('timerMoreBtn'), timerMoreMenu: $('timerMoreMenu'),
    menuPrevScramble: $('menuPrevScramble'), menuNextScramble: $('menuNextScramble'),
    menuManualScramble: $('menuManualScramble'), menuAddRecord: $('menuAddRecord'),
    menuBluetoothInfo: $('menuBluetoothInfo'), menuOpenSettings: $('menuOpenSettings'),
    manualScrambleDialog: $('manualScrambleDialog'), manualScrambleClose: $('manualScrambleClose'),
    manualScrambleForm: $('manualScrambleForm'), manualScrambleInput: $('manualScrambleInput'),
    manualScrambleError: $('manualScrambleError'),
    manualRecordDialog: $('manualRecordDialog'), manualRecordClose: $('manualRecordClose'),
    manualRecordForm: $('manualRecordForm'), manualRecordTime: $('manualRecordTime'),
    manualRecordPenalty: $('manualRecordPenalty'), manualRecordError: $('manualRecordError'),
    recordsHeading: $('recordsHeading'), recSumCount: $('recSumCount'), recSumPb: $('recSumPb'), recSumMean: $('recSumMean'), recSumAo100: $('recSumAo100'),
    recordsType: $('recordsType'), reviewType: $('reviewType'), recBestLabel: $('recBestLabel'),
    recordsTypeBar: $('recordsTypeBar'), reviewTypeBar: $('reviewTypeBar'),
    corePbLabel: $('corePbLabel'), statsTitle: $('statsTitle'), pbLabel: $('pbLabel'), globalPbLabel: $('globalPbLabel'),
    projectBests: $('projectBests'), projectBestsTitle: $('projectBestsTitle'), projectBestsList: $('projectBestsList'),
    recordsFilters: $('recordsFilters'), recordsSortBtn: $('recordsSortBtn'), recordsCsvBtn: $('recordsCsvBtn'),
    recordsGrid: $('recordsGrid'), recordsEmpty: $('recordsEmpty'), recordsMoreBtn: $('recordsMoreBtn'),
    recordsEmptyTitle: $('recordsEmptyTitle'), recordsEmptyHint: $('recordsEmptyHint'), recordsEmptyAction: $('recordsEmptyAction'),
    timerGroupName: $('timerGroupName'), coreAo5: $('coreAo5'), coreAo12: $('coreAo12'),
    coreAo50: $('coreAo50'), coreAo100: $('coreAo100'), coreMean: $('coreMean'),
    corePb: $('corePb'), coreCount: $('coreCount'), coreGlobalPb: $('coreGlobalPb'),
    recentList: $('recentList'), recentEmpty: $('recentEmpty'),
    themeToggle: $('themeToggle'), themeLabel: $('themeLabel'),
    mobileGroupBtn: $('mobileGroupBtn'), mobileGroupName: $('mobileGroupName'), mobilePuzzleBadge: $('mobilePuzzleBadge'), mobileSettingsBtn: $('mobileSettingsBtn'),
    puzzleBar: $('puzzleBar'), scramblePuzzleLabel: $('scramblePuzzleLabel'), reviewScopePills: $('reviewScopePills'),
    holdDelayGroup: $('holdDelayGroup'), precisionGroup: $('precisionGroup'), hideTimerToggle: $('hideTimerToggle'),
    cfopSplitsToggle: $('cfopSplitsToggle'),
    hapticsToggle: $('hapticsToggle'), keepScreenToggle: $('keepScreenToggle'), themePickerGroup: $('themePickerGroup'), showNetToggle: $('showNetToggle'),
    padGesturesToggle: $('padGesturesToggle'), twoHandToggle: $('twoHandToggle'), twoHandZones: $('twoHandZones'), padSwipeHint: $('padSwipeHint'),
    cubeSkinPickerGroup: $('cubeSkinPickerGroup'),
    trainingPanel: $('trainingPanel'), settingsPanel: $('settingsPanel'),
    groupSheetClose: $('groupSheetClose'), settingsSheetClose: $('settingsSheetClose'), mobileSheetBackdrop: $('mobileSheetBackdrop'),
    metaColorScheme: $('metaColorScheme'), metaThemeColor: $('metaThemeColor'),
    toast: $('toast'),
    status: $('status'),
    switchBtn: $('inspectionToggle'),
    storageBanner: $('storageBanner'),
    scrambleText: $('scrambleText'),
    scrambleSubsetBtn: $('scrambleSubsetBtn'), scrambleSubsetDialog: $('scrambleSubsetDialog'),
    scrambleSubsetOptions: $('scrambleSubsetOptions'), scrambleSubsetClose: $('scrambleSubsetClose'),
    scrambleHintWrap: $('scrambleHintWrap'),
    scrambleHint: $('scrambleHint'),
    retryBtn: $('retryBtn'),
    copyScrambleBtn: $('copyScramble'),
    newScrambleBtn: $('newScramble'),
    netPreviewTrigger: $('netPreviewTrigger'),
    netPreviewDialog: $('netPreviewDialog'),
    netPreviewClose: $('netPreviewClose'),
    netPreviewToolbar: $('netPreviewToolbar'),
    netPreviewModeGroup: $('netPreviewModeGroup'),
    netPreview3dControls: $('netPreview3dControls'),
    netPreviewSkinSelect: $('netPreviewSkinSelect'),
    netPreviewResetCam: $('netPreviewResetCam'),
    netPreviewCanvas: $('netPreviewCanvas'),
    netPreview3dHost: $('netPreview3dHost'),
    netPreviewOrient: $('netPreviewOrient'),
    netPreviewScramble: $('netPreviewScramble'),
    exportBtn: $('exportData'),
    importBtn: $('importData'),
    importFile: $('importFile'),
    feedback: $('dataFeedback'),
    soundToggle: $('soundToggle'), soundPreview: $('soundPreview'), soundFeedback: $('soundFeedback'),
    soundCompetition: $('soundCompetition'), soundWood: $('soundWood'),
    pbSoundToggle: $('pbSoundToggle'), pbPreview: $('pbPreview'), pacePreview: $('pacePreview'),
    paceToggle: $('paceToggle'), paceTargetInput: $('paceTargetInput'), paceHint: $('paceHint'),
    backupReminder: $('backupReminder'), backupMessage: $('backupMessage'), backupLater: $('backupLater'), backupExport: $('backupExport'), backupStatus: $('backupStatus'),
    aboutVersion: $('aboutVersion'), aboutActions: $('aboutActions'), checkUpdateBtn: $('checkUpdateBtn'), downloadUpdateBtn: $('downloadUpdateBtn'), openReleaseBtn: $('openReleaseBtn'), updateProgressWrap: $('updateProgressWrap'), updateProgressFill: $('updateProgressFill'), updateStatus: $('updateStatus'), updateNotes: $('updateNotes'),
    coreAo5Detail: $('coreAo5Detail'), coreAo12Detail: $('coreAo12Detail'), ao5Detail: $('ao5Detail'), ao12Detail: $('ao12Detail'),
    averageDialog: $('averageDialog'), averageClose: $('averageClose'), averageContinue: $('averageContinue'), averageTitle: $('averageTitle'), averageGroup: $('averageGroup'),
    averageResult: $('averageResult'), averageFormula: $('averageFormula'), averageRows: $('averageRows'),
    corePbDetail: $('corePbDetail'), pbDetail: $('pbDetail'), bestAo5Detail: $('bestAo5Detail'),
    coreGlobalPbDetail: $('coreGlobalPbDetail'), globalPbDetail: $('globalPbDetail'),
    undoNotice: $('undoNotice'), undoMessage: $('undoMessage'), undoDelete: $('undoDelete'), undoDismiss: $('undoDismiss'),
    recordUndoNotice: $('recordUndoNotice'), recordUndoMessage: $('recordUndoMessage'), recordUndo: $('recordUndo'),
    averageUndoNotice: $('averageUndoNotice'), averageUndoMessage: $('averageUndoMessage'), averageUndo: $('averageUndo'),
    historyMore: $('historyMore'),
    net: $('net'),
    pad: $('pad'),
    timer: $('timer'),
    pbBadge: $('pbBadge'),
    subStatus: $('subStatus'),
    cancelBtn: $('cancelInspection'),
    ao5: $('ao5'),
    ao12: $('ao12'),
    ao50: $('ao50'),
    ao100: $('ao100'),
    avg: $('avg'),
    count: $('count'),
    pb: $('pb'),
    globalPb: $('globalPb'),
    groupSelect: $('groupSelect'),
    groupNew: $('groupNew'),
    groupRename: $('groupRename'),
    groupDelete: $('groupDelete'),
    groupForm: $('groupForm'),
    groupName: $('groupName'),
    groupSave: $('groupSave'),
    groupCancel: $('groupCancel'),
    groupError: $('groupError'),
    groupLabel: $('groupNameLabel'),
    groupDeleteDialog: $('groupDeleteDialog'),
    groupDeleteTitle: $('groupDeleteTitle'),
    groupDeleteClose: $('groupDeleteClose'),
    groupDeleteMessage: $('groupDeleteMessage'),
    groupDeleteTip: $('groupDeleteTip'),
    groupDeleteFeedback: $('groupDeleteFeedback'),
    groupDeleteExport: $('groupDeleteExport'),
    groupDeleteConfirm: $('groupDeleteConfirm'),
    bestAo5: $('bestAo5'),
    actions: $('actions'),
    plusBtn: $('penaltyPlus'),
    dnfBtn: $('penaltyDnf'),
    deleteBtn: $('deleteLatest'),
    historyToggle: $('historyToggle'),
    historyBody: $('historyBody'),
    historyList: $('historyList'),
    historyEmpty: $('historyEmpty'),
    historyCount: $('historyCount'),
    historyTitle: $('historyTitle'), historyScope: $('historyScope'), historyScopeBar: $('historyScopeBar'),
    historyAll: $('historyAll'), exportHistoryCsv: $('exportHistoryCsv'), reviewHistory: $('reviewHistory'),
    reviewToggle: $('reviewToggle'), reviewBody: $('reviewBody'), reviewRange: $('reviewRange'),
    coachHeading: $('coachHeading'), coachProgress: $('coachProgress'), coachList: $('coachList'),
    coachEdit: $('coachEdit'), coachEditor: $('coachEditor'), coachCancel: $('coachCancel'),
    dailyGoalInput: $('dailyGoalInput'), coachTargetInput: $('coachTargetInput'),
    coachDailyLabel: $('coachDailyLabel'), coachDailyCount: $('coachDailyCount'), coachDailyFill: $('coachDailyFill'),
    coachTargetLabel: $('coachTargetLabel'), coachTargetCount: $('coachTargetCount'), coachTargetFill: $('coachTargetFill'),
    reviewChart: $('reviewChart'), reviewSummary: $('reviewSummary'), reviewEmpty: $('reviewEmpty'),
    reviewContent: $('reviewContent'), reviewAverage: $('reviewAverage'), reviewBest: $('reviewBest'),
    reviewMetrics: $('reviewMetrics'), reviewComparison: $('reviewComparison'), reviewPeriod: $('reviewPeriod'),
    reviewCurrentLabel: $('reviewCurrentLabel'), reviewPreviousLabel: $('reviewPreviousLabel'), reviewCompareNote: $('reviewCompareNote'),
    compareCountCurrent: $('compareCountCurrent'), compareCountPrevious: $('compareCountPrevious'), compareCountDelta: $('compareCountDelta'),
    compareAverageCurrent: $('compareAverageCurrent'), compareAveragePrevious: $('compareAveragePrevious'), compareAverageDelta: $('compareAverageDelta'),
    compareStddevCurrent: $('compareStddevCurrent'), compareStddevPrevious: $('compareStddevPrevious'), compareStddevDelta: $('compareStddevDelta'),
    compareDnfCurrent: $('compareDnfCurrent'), compareDnfPrevious: $('compareDnfPrevious'), compareDnfDelta: $('compareDnfDelta'),
    reviewRecord: $('reviewRecord'), reviewInspect: $('reviewInspect'), reviewSelected: $('reviewSelected'),
    reviewToggleAo12: $('reviewToggleAo12'), reviewToggleTarget: $('reviewToggleTarget'),
    reviewDeepGrid: $('reviewDeepGrid'), reviewTargetBar: $('reviewTargetBar'), reviewTargetInput: $('reviewTargetInput'),
    distributionTitle: $('distributionTitle'), reviewTargetProgress: $('reviewTargetProgress'),
    reviewTargetLabel: $('reviewTargetLabel'), reviewTargetRate: $('reviewTargetRate'), reviewTargetFill: $('reviewTargetFill'),
    reviewHistogram: $('reviewHistogram'), reviewMedian: $('reviewMedian'), reviewStddev: $('reviewStddev'),
    reviewSpread: $('reviewSpread'), reviewStreak: $('reviewStreak'), reviewPbBreaks: $('reviewPbBreaks'),
    reviewCleanRate: $('reviewCleanRate'), reviewInsightsList: $('reviewInsightsList'), reviewTagStats: $('reviewTagStats'),
    reviewHeatmap: $('reviewHeatmap'), reviewHeatmapInfo: $('reviewHeatmapInfo'),
    reviewHeatmapRange: $('reviewHeatmapRange'), reviewHeatmapPeriods: $('reviewHeatmapPeriods'),
    reviewCfopCard: $('reviewCfopCard'), reviewCfopMeta: $('reviewCfopMeta'), reviewCfopBar: $('reviewCfopBar'),
    reviewCfopList: $('reviewCfopList'), reviewCfopHint: $('reviewCfopHint'),
    recordDialog: $('recordDialog'), recordClose: $('recordClose'), recordContinue: $('recordContinue'), recordTitle: $('recordTitle'),
    recordResult: $('recordResult'), recordRaw: $('recordRaw'), recordDate: $('recordDate'),
    recordPosterBtn: $('recordPosterBtn'), reviewPosterBtn: $('reviewPosterBtn'),
    posterDialog: $('posterDialog'), posterTitle: $('posterTitle'), posterCanvas: $('posterCanvas'),
    posterThemes: [$('posterLight'), $('posterWarm'), $('posterDark')],
    posterStatus: $('posterStatus'), posterSave: $('posterSave'), posterClose: $('posterClose'),
    recordScramble: $('recordScramble'), recordCopyScramble: $('recordCopyScramble'), recordReplayScramble: $('recordReplayScramble'),
    recordCrossSection: $('recordCrossSection'), recordSolveCross: $('recordSolveCross'),
    recordOpenCross3D: $('recordOpenCross3D'), recordCrossResult: $('recordCrossResult'),
    recordReviewTags: $('recordReviewTags'), recordNoteInput: $('recordNoteInput'), recordNoteSave: $('recordNoteSave'),
    recordNoteHint: $('recordNoteHint'),
    recordGroup: $('recordGroup'), recordAo5: $('recordAo5'),
    recordTypeBar: $('recordTypeBar'), recordType: $('recordType'), recordTypeHint: $('recordTypeHint'),
    recordAo5Detail: $('recordAo5Detail'), recordDelete: $('recordDelete'),
    recordOk: $('recordOk'), recordPlus: $('recordPlus'), recordDnf: $('recordDnf'), recordFeedback: $('recordFeedback'),
    recordSplitsSection: $('recordSplitsSection'), recordSplitsBar: $('recordSplitsBar'), recordSplitsList: $('recordSplitsList'),
    solverSrc: $('solver-src')
  };

  var state = 'BOOT';
  // 每次读库都会替换数组。各视图持有同一个会话，在事件触发时读取最新数据。
  const session = {
    currentView: 'timer', currentGroupId: window.StarCubeStore.defaultGroupId,
    records: [], allRecords: [], groups: [], dataVersion: 0,
    editingGroup: null, deletingGroupId: null, importing: false, memoryMode: false
  };
  var formulaPractice = null;

  var timerMoreOpen = false;
  var manualScrambleOpen = false;
  var manualRecordOpen = false;
  var scrambleHistory = [];
  var scrambleHistoryIdx = -1;

  const settings = window.StarCubePreferences.defaults();
  var backup = null;
  function showAudioStatus(status) {
    el.soundFeedback.textContent = status.message || '试听不影响开关状态';
    [el.soundPreview, el.pacePreview, el.pbPreview].forEach(function (button) {
      button.setAttribute('aria-busy', String(status.state === 'loading'));
    });
  }
  var audio = window.StarCubeAudio.create({ AudioContext: window.AudioContext || window.webkitAudioContext, onStatus: showAudioStatus });
  var nextId = 1;

  var store = null;
  var dataNotice = '';

  var pendingStorageRefresh = false;
  var storageRefreshTimer = 0;

  var coachTimerOrigin = null;
  var coachFormulaOrigin = null;
  var coachCrossGroup = null;
  var undoDeletions = [];
  var undoMessage = '';

  var currentScramble = null;
  var scrambleUsed = false;
  var activeScramble = null;
  var lastStoppedUid = null;

  const { normalizeScrambleText, computeFacelets } = window.StarCubeScrambleEngine;
  const { showToast, hideToast, copyPlainText, copyScramble, celebrateMilestone, hidePbCelebration } =
    window.StarCubeFeedback.create(el, {
      triggerNativeHaptic,
      useTimerCaption: () => isTouchOnlyUi() && session.currentView === 'timer' &&
        !sheets.active && !controlsLocked() && el.pbCelebrateBanner.hidden
    });

  function controlsLocked() {
    return detailsOpen() || !!press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY';
  }

  const sheets = window.StarCubeSheets.create(el, {
    canOpen: () => !controlsLocked(), triggerNativeHaptic,
    onClose: () => { if (session.editingGroup !== null) groupView.closeGroupEditor(); }
  });
  const engine = window.StarCubeScrambleEngine.create(el, {
    currentPuzzle, settings, render,
    canRequest: force => !press && !activeScramble && (force || !scrambleUsed) &&
      (state === 'BOOT' || state === 'IDLE' || state === 'STOPPED'),
    canAccept: () => supportsSubsets(currentPuzzleId()) && !activeScramble &&
      (!press || (state === 'STOPPED' && press.suppressed)) &&
      (state === 'BOOT' || state === 'IDLE' || state === 'STOPPED'),
    onResult(scramble) {
      currentScramble = scramble;
      if (scramble) pushScrambleHistory(scramble);
      scrambleUsed = false;
      if (state === 'BOOT') state = 'IDLE';
      render();
    }
  });

  var press = null;
  var holdTimer = 0;
  var readyFrom = '';

  var inspectStart = 0;
  var inspectionRaf = 0;
  var runStart = 0;
  var runPenalty = 'ok';
  var usedScramble = '';
  var runSplitsActive = false;
  var runSplitMarks = null;
  var runLastSplitAt = 0;
  var SPLIT_DEBOUNCE_MS = 180;
  var runRaf = 0;

  function loadData() {
    var storage = preferences.load();
    store = window.StarCubeStore.create({ storage: storage });
    backup = window.StarCubeBackup.create({ storage: storage, threshold: 100, deferFingerprint: true });
    try { session.currentGroupId = window.sessionStorage.getItem(SELECTION_KEY) || session.currentGroupId; } catch (err) {}
    readStore();
    el.groupForm.hidden = true;
  }

  function dataChanged() {
    // 分组、罚时或成绩已改变，上一条纪录提示不再可靠。
    if (!el.pbCelebrateBanner.hidden) hidePbCelebration();
    session.dataVersion++;
    if (backup) backup.observe(session.allRecords, session.groups, store.formulaStudy.load(), store.formulaTrainer.load());
    session.records = session.allRecords.filter(function (record) { return record.groupId === session.currentGroupId; });

    nextId = session.allRecords.reduce(function (max, record) {
      return Math.max(max, record.id);
    }, 0) + 1;
    if (!Number.isSafeInteger(nextId)) {
      var ids = new Set(session.allRecords.map(function (record) { return record.id; }));
      nextId = 1;
      while (ids.has(nextId)) nextId++;
    }
  }

  function readStore() {
    var previousGroupId = session.currentGroupId;
    var loaded = store.load();
    session.allRecords = loaded.records;
    session.groups = loaded.groups;
    var groupIds = new Set(session.groups.map(function (group) { return group.id; }));
    if (!groupIds.has(session.currentGroupId)) {
      session.currentGroupId = window.StarCubeStore.defaultGroupId;
      try { window.sessionStorage.setItem(SELECTION_KEY, session.currentGroupId); } catch (err) {}
    }
    if (session.currentGroupId !== previousGroupId) {
      lastStoppedUid = null;
      if (reviewView) reviewView.resetHistory();
    }
    if (groupView) groupView.reconcile(groupIds);
    var hadUndo = undoDeletions.length;
    undoDeletions = undoDeletions.filter(function (entry) {
      return entry.record.groupId === window.StarCubeStore.defaultGroupId || groupIds.has(entry.record.groupId);
    });
    if (hadUndo && !undoDeletions.length) undoMessage = '';
    session.memoryMode = !loaded.writable;
    dataNotice = loaded.notice || '';
    pendingStorageRefresh = false;
    dataChanged();
  }

  function saveRecord(record) {
    if (lastStoppedUid && record.uid === lastStoppedUid && Scopes.typeOf(latestRecord()) !== Scopes.typeOf(record)) {
      lastStoppedUid = null;
    }
    if (!record.uid) {
      record.uid = window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() :
        'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    }
    if (!session.memoryMode) {
      try {
        // 先同步持久化。单条保存返回的是已校验、规范化的成绩，不需要重读整个库。
        record = store.put(record);
        if (pendingStorageRefresh || dataNotice || !session.groups.some(group => group.id === record.groupId)) {
          readStore();
          return session.allRecords.some(item => item.uid === record.uid);
        }
      }
      catch (err) {
        if (err.code === 'RECORD_DELETED') {
          readStore();
          el.feedback.textContent = '该成绩已在另一页面删除，列表已更新。';
          return false;
        }
        setMemoryMode('记录写入失败');
      }
    }
    var index = session.allRecords.findIndex(function (item) { return item.uid === record.uid; });
    const compare = window.StarCubeStore.compareRecords;
    if (index < 0) {
      const previous = session.allRecords.at(-1);
      session.allRecords.push(record);
      if (previous && compare(previous, record) > 0) session.allRecords.sort(compare);
    } else {
      const previous = session.allRecords[index];
      session.allRecords[index] = record;
      if (compare(previous, record) !== 0) session.allRecords.sort(compare);
    }
    dataChanged();
    return true;
  }

  function persistSettings() {
    if (session.memoryMode) return;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (err) {
      setMemoryMode('设置写入失败');
    }
  }

  function setMemoryMode(reason) {
    if (!session.memoryMode) console.warn('浏览器存储不可用，切换到内存模式：' + reason);
    session.memoryMode = true;
    dataNotice = reason + '；请导出备份，避免关闭页面后丢失本次成绩。';
  }

  function timerType() {
    if (activeScramble) return Scopes.typeOf(activeScramble);
    if (!engine.generating && currentScramble) return Scopes.typeOf(currentScramble);
    return supportsSubsets(currentPuzzleId()) && !engine.dead ? settings.scrambleSubset : 'full';
  }

  function latestRecord() {
    // 手动打乱或重测后，下一条可能自动切回其他类型。停表数字和改判始终指向刚完成的那把。
    if (lastStoppedUid) {
      const last = session.records.at(-1);
      if (last?.uid === lastStoppedUid) return last;
      // 旧设备的时钟可能超前，按日期排序后刚停表的成绩未必在末尾。
      const stopped = session.records.find(item => item.uid === lastStoppedUid);
      if (stopped) return stopped;
      lastStoppedUid = null;
    }
    return scopes.timer.records.at(-1) || null;
  }

  function canStart() {
    if (session.currentView !== 'timer' || session.importing || session.editingGroup !== null || sheets.active || detailsOpen() || el.scrambleSubsetDialog.open) return false;
    if (state !== 'IDLE' && state !== 'STOPPED') return false;
    if (engine.dead) return true;
    if (!engine.ready || engine.generating || engine.failed) return false;
    if (!currentScramble || scrambleUsed) return false;
    return true;
  }

  // 每帧只写发生变化的数字。在跨分钟或显示罚时时换字号，不读取布局。
  function setTimerText(text) {
    if (el.timer.textContent === text) return;
    el.timer.textContent = text;
    const size = text.length > 14 ? 'extra-long' : text.length > 10 ? 'extended' :
      text.length >= 9 ? 'long' : text.length >= 7 ? 'wide' : 'normal';
    if (el.timer.dataset.size !== size) el.timer.dataset.size = size;
  }

  function setTimer(text, color, empty) {
    setTimerText(text);
    el.timer.style.color = color;
    el.timer.classList.toggle('is-empty', !!empty);
  }

  function render() {
    if (pendingStorageRefresh && !press && !activeScramble && state !== 'RUNNING' && !session.memoryMode) readStore();
    renderViews();
    renderStatus();
    scrambleView.render({ state, currentScramble, activeScramble, press });
    renderTimerAndPad();
    recordViews.render();
    reviewView.renderHistory();
    renderActions();
    renderControls();
    groupView.render();
    reviewView.renderReview();

    details.render();
    transfer.renderBackup();
    renderUndo();
    el.storageBanner.textContent = (session.memoryMode ? '成绩不会被保存：' : '') + dataNotice;
    el.storageBanner.hidden = !session.memoryMode && !dataNotice;
  }

  var VIEW_ORDER = ['timer', 'records', 'review', 'formulas'];
  var renderedView = null;

  function syncNavIndicator() {
    if (!el.navIndicator) return;
    var activeBtn = session.currentView === 'timer' ? el.navTimer
      : session.currentView === 'records' ? el.navRecords
      : session.currentView === 'review' ? el.navReview
      : el.navFormulas;
    var nav = el.navIndicator.parentNode;
    if (!activeBtn || activeBtn.hidden || !activeBtn.offsetWidth || !nav) return;
    el.navIndicator.style.width = activeBtn.offsetWidth + 'px';
    el.navIndicator.style.transform = 'translateX(' + activeBtn.offsetLeft + 'px)';
    if (nav.classList) nav.classList.add('has-indicator');
  }

  function renderViews() {
    // 只在换页时读取导航几何。旋转和窗口变化由 resize 重新定位。
    if (renderedView === session.currentView) return;
    renderedView = session.currentView;
    el.app.dataset.view = session.currentView;
    el.timerView.hidden = session.currentView !== 'timer';
    if (el.recordsView) el.recordsView.hidden = session.currentView !== 'records';
    el.reviewView.hidden = session.currentView !== 'review';
    el.navTimer.setAttribute('aria-pressed', String(session.currentView === 'timer'));
    if (el.navRecords) el.navRecords.setAttribute('aria-pressed', String(session.currentView === 'records'));
    el.navReview.setAttribute('aria-pressed', String(session.currentView === 'review'));
    el.formulasView.hidden = session.currentView !== 'formulas';
    el.navFormulas.setAttribute('aria-pressed', String(session.currentView === 'formulas'));
    syncNavIndicator();
  }

  function ensureFormulaPractice() {
    if (formulaPractice) return formulaPractice;
    if (!window.StarCubeFormulas || !el.formulasView) return null;
    formulaPractice = window.StarCubeFormulas.create(el.formulasView, {
      study: store.formulaStudy,
      trainer: store.formulaTrainer,
      onCoachCrossReveal: function () {
        if (!coachCrossGroup || session.currentView !== 'formulas') return;
        var today = localDayKey(Date.now());
        if (!settings.coachCross || settings.coachCross.day !== today) {
          settings.coachCross = { day: today, counts: Object.create(null) };
        }
        var counts = settings.coachCross.counts;
        counts[coachCrossGroup] = Math.min(5, (counts[coachCrossGroup] || 0) + 1);
        reviewView.invalidateCoach();
        persistSettings();
        return counts[coachCrossGroup];
      },
      onCoachReturn: function (message) {
        returnToCoach(coachFormulaOrigin);
        coachFormulaOrigin = null;
        coachCrossGroup = null;
        if (message) showToast(message, 'subset');
      },
      onTrainerChange: function () {
        reviewView.invalidateCoach();
        backup.observe(session.allRecords, session.groups, store.formulaStudy.load(), store.formulaTrainer.load());
        transfer.renderBackup();
      },
      onStudyChange: function (message) {
        reviewView.invalidateCoach();
        backup.observe(session.allRecords, session.groups, store.formulaStudy.load(), store.formulaTrainer.load());
        transfer.renderBackup();
        showToast(message);
      },
      getCurrentScramble: function () {
        var pid = currentPuzzleId();
        if (pid !== '333' && pid !== '333oh') return '';
        return currentCopyableScramble();
      },
      getCubeSkin: function () { return settings.cubeSkin; },
      onCubeSkinChange: selectSkin,
      copyText: copyPlainText,
      haptic: triggerNativeHaptic
    });
    return formulaPractice;
  }

  function openCrossInFormulas(scrambleText) {
    if (el.navFormulas.hidden || !window.StarCubeFormulas) return;
    details.leave();
    switchView('formulas');
    var fp = ensureFormulaPractice();
    if (fp && typeof fp.openCross === 'function') fp.openCross(scrambleText || '');
  }

  function switchView(view) {
    if (!canChangeGroup() || session.editingGroup !== null || !VIEW_ORDER.includes(view)) return;
    if (view === 'formulas') {
      if (el.navFormulas.hidden || !window.StarCubeFormulas) return;
      ensureFormulaPractice();
    }
    closeTimerMoreMenu();
    sheets.close();
    if (session.currentView !== view) {
      if (el.toast.parentNode === el.pad || el.toast.classList.contains('is-subset')) hideToast();
      var prevIdx = VIEW_ORDER.indexOf(session.currentView);
      var nextIdx = VIEW_ORDER.indexOf(view);
      if (session.currentView === 'formulas') formulaPractice.pause();
      if (session.currentView === 'review') reviewView.setCoachEditor(false);
      if (session.currentView === 'timer') {
        coachTimerOrigin = null;
        hidePbCelebration();
      }
      session.currentView = view;
      if (view === 'records') recordViews.resetPage();
      if (!undoDeletions.length) undoMessage = '';
      triggerNativeHaptic('tap');
      render();
      var viewPanels = [el.timerView, el.recordsView, el.reviewView, el.formulasView];
      viewPanels.forEach(function (panel) {
        if (panel && panel.classList) panel.classList.remove('view-enter-right', 'view-enter-left');
      });
      var entered = view === 'timer' ? el.timerView : view === 'records' ? el.recordsView : view === 'review' ? el.reviewView : el.formulasView;
      if (entered && entered.classList && prevIdx >= 0 && nextIdx >= 0) {
        if (typeof entered.offsetWidth === 'number') void entered.offsetWidth;
        entered.classList.add(nextIdx > prevIdx ? 'view-enter-right' : 'view-enter-left');
      }
      window.scrollTo(0, 0);
    }
    if (view === 'formulas') formulaPractice.focus();
    else if (view === 'timer') el.pad.focus({ preventScroll: true });
    else if (view === 'records' && el.recordsView) el.recordsView.focus({ preventScroll: true });
    else el.reviewView.focus({ preventScroll: true });
  }

  function returnTimerFocus(event) {
    // Mouse/touch actions hand the next Space back to the timer. Keyboard and
    // assistive-technology clicks (detail = 0) retain normal control semantics.
    if (event && event.detail > 0 && !sheets.active && session.currentView === 'timer' && canChangeGroup() && session.editingGroup === null) {
      el.pad.focus({ preventScroll: true });
    }
  }

  function renderStatus() {
    var text = '';
    var tone = '';
    if (state === 'RUNNING') {
      text = '计时中';
      tone = 'active';
    } else if (state === 'INSPECTING') {
      text = '观察中';
      tone = 'active';
    } else if (state === 'READY') {
      text = '按住';
      tone = 'active';
    } else if (engine.dead) {
      text = '打乱不可用';
      tone = 'warn';
    } else if (!engine.ready) {
      text = '初始化中…';
    } else if (engine.generating) {
      text = '生成中…';
    } else if (engine.failed) {
      text = '生成失败';
      tone = 'warn';
    } else if (state === 'IDLE') {
      text = '就绪';
    } else if (state === 'STOPPED') {
      text = '已停止';
    } else {
      text = '初始化中…';
    }
    el.status.textContent = text;
    el.status.dataset.tone = tone;
  }

  function currentCopyableScramble() {
    if (activeScramble) return normalizeScrambleText(activeScramble.algorithm);
    if (engine.generating || engine.failed || !currentScramble) return '';
    return normalizeScrambleText(currentScramble.algorithm);
  }

  var Puzzles = window.StarCubePuzzles || null;

  function currentPuzzleId() {
    var selected = session.groups.find(function (group) { return group.id === session.currentGroupId; });
    var raw = selected && selected.puzzle ? selected.puzzle : '333';
    return Puzzles ? Puzzles.normalize(raw) : '333';
  }

  function currentPuzzle() {
    return Puzzles ? Puzzles.get(currentPuzzleId()) : { id: '333', name: '3×3', fullName: '3×3 三阶', usesWorker: true, netType: 'nxn', size: 3 };
  }

  function formatDisplayMs(ms) {
    var text = Stats.formatMs(ms);
    if (settings.precision === 2 && /\.\d{3}$/.test(text)) {
      return text.slice(0, -1);
    }
    return text;
  }

  function formatDisplayResult(record) {
    if (!record) return settings.precision === 2 ? '0.00' : '0.000';
    if (record.penalty === 'dnf') return 'DNF';
    return formatDisplayMs(Stats.effectiveMs(record)) + (record.penalty === '+2' ? '+' : '');
  }

  function holdDelayLabel() {
    if (settings.holdMs <= 0) return '松开即起表';
    return '按住 ' + (settings.holdMs / 1000) + ' 秒起表';
  }

  function supportsSubsets(id) {
    return id === '333' || id === '333oh';
  }

  function canSelectSubset() {
    return session.currentView === 'timer' && supportsSubsets(currentPuzzleId()) && engine.ready && !engine.dead &&
      !press && !activeScramble && !session.importing && !detailsOpen() && session.editingGroup === null &&
      (state === 'IDLE' || state === 'STOPPED' || state === 'BOOT');
  }

  function closeSubsetDialog() {
    if (el.scrambleSubsetDialog.open) el.scrambleSubsetDialog.close();
  }

  function selectScrambleSubset(key) {
    if (key === settings.scrambleSubset && !(currentScramble && currentScramble.source) && !engine.failed) {
      if (lastStoppedUid && Scopes.typeOf(latestRecord()) !== key) {
        lastStoppedUid = null;
        hidePbCelebration();
        render();
      }
      return;
    }
    settings.scrambleSubset = key;
    lastStoppedUid = null;
    hidePbCelebration();
    if (state === 'STOPPED') state = 'IDLE';
    persistSettings();
    resetScrambleSequence();
    engine.request(true);
    triggerNativeHaptic('tap');
    showToast('已切换到 ' + SCRAMBLE_SUBSETS[key].label, 'subset');
  }

  function bindSubsetPicker() {
    var dialog = el.scrambleSubsetDialog;
    Object.keys(SCRAMBLE_SUBSETS).forEach(function (key) {
      var option = SCRAMBLE_SUBSETS[key];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'subset-option';
      btn.dataset.subset = key;
      btn.textContent = option.label;
      var hint = document.createElement('small');
      hint.textContent = option.hint;
      btn.appendChild(hint);
      btn.addEventListener('click', function (event) {
        if (!dialog.open || !canSelectSubset()) return;
        closeSubsetDialog();
        selectScrambleSubset(key);
        returnTimerFocus(event);
      });
      el.scrambleSubsetOptions.appendChild(btn);
    });
    el.scrambleSubsetBtn.addEventListener('click', function () {
      if (!canSelectSubset() || dialog.open || scrambleView.open) return;
      closeTimerMoreMenu();
      sheets.close();
      el.scrambleSubsetOptions.querySelectorAll('button').forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(btn.dataset.subset === settings.scrambleSubset));
      });
      dialog.showModal();
    });
    el.scrambleSubsetClose.addEventListener('click', closeSubsetDialog);
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) closeSubsetDialog();
    });
    sheets.bindDialog(dialog, closeSubsetDialog);
  }

  function inspectionColor(elapsed, holding) {
    if (holding) return C.hold;
    if (elapsed >= 12000) return C.bad;
    if (elapsed >= 8000) return C.hold;
    return C.normal;
  }

  function updateInspectionDisplay() {
    if (!inspectStart) return;
    var elapsed = performance.now() - inspectStart;
    var seconds = Math.max(0, Math.ceil(elapsed / 1000));
    var holding = !!press && !press.suppressed && !press.ready;
    var penalty = Stats.inspectionPenalty(elapsed, true);
    el.pad.dataset.penalty = penalty;
    var mark = penalty === 'dnf' ? ' · DNF' : penalty === '+2' ? ' · +2' : '';
    setTimer(String(seconds), inspectionColor(elapsed, holding));
    if (holding) {
      el.subStatus.textContent = '按住，保持到变绿' + mark;
      return;
    }
    el.subStatus.textContent = '观察中' + mark + ' · ' + (gestures.twoHandEnabled() ? '双手按住左右拇指区' : holdDelayLabel());
  }

  function inspectionFrame() {
    if (state !== 'INSPECTING' && state !== 'READY') {
      inspectionRaf = 0;
      return;
    }
    if (state === 'INSPECTING') updateInspectionDisplay();
    if (state === 'READY') renderReadyHint();
    if (settings.inspection) audio.updateInspection(performance.now() - inspectStart);
    inspectionRaf = requestAnimationFrame(inspectionFrame);
  }

  function renderReadyHint() {
    var penalty = settings.inspection && inspectStart > 0 ? Stats.inspectionPenalty(performance.now() - inspectStart, true) : 'ok';
    el.pad.dataset.penalty = penalty;
    el.subStatus.textContent = (gestures.twoHandEnabled() ? '准备好了 · 双手同时抬起起表' : '准备好了 · 松开起表') +
      (penalty === 'dnf' ? ' · DNF' : penalty === '+2' ? ' · +2' : '');
  }

  function isTouchOnlyUi() {
    var nativeBridge = getNativeBridge();
    if (nativeBridge) return true;
    return typeof window !== 'undefined' && typeof window.innerWidth === 'number' && window.innerWidth <= 720;
  }

  function triggerNativeHaptic(kind) {
    if (!settings.haptics) return;
    var nativeBridge = getNativeBridge();
    if (nativeBridge && typeof nativeBridge.haptic === 'function') {
      try { nativeBridge.haptic(kind); } catch (err) {}
    }
  }

  function idleHintText() {
    var touchOnly = isTouchOnlyUi();
    var puzzle = currentPuzzle();
    if (state === 'BOOT' && puzzle.usesWorker) return '打乱引擎初始化中…';
    if (engine.dead && puzzle.usesWorker) return '打乱不可用，仍可计时';
    if (engine.generating) return (state === 'STOPPED' ? (session.memoryMode ? '已留在本页 · ' : '已保存 · ') : '') + '下一条打乱生成中…';
    if (engine.failed) return touchOnly ? '打乱生成失败，点击重试' : '打乱生成失败，按 N 或点击重试';
    if (state === 'STOPPED') {
      return (session.memoryMode ? '已留在本页 · ' : '已保存 · ') + (settings.inspection ? (touchOnly ? '轻点进入观察' : '空格 / 轻点进入观察') : holdDelayLabel());
    }
    return settings.inspection ? (touchOnly ? '轻点进入 15 秒观察' : '空格 / 轻点进入 15 秒观察') : holdDelayLabel();
  }

  function renderTimerAndPad() {
    var latest = latestRecord();
    var holding = !!press && !press.suppressed && !press.ready;
    var focusing = holding || state === 'INSPECTING' || state === 'READY' || state === 'RUNNING';
    if (focusing && !el.toast.hidden && (el.toast.parentNode === el.pad || el.toast.classList.contains('is-subset'))) hideToast();
    if (el.app && el.app.dataset) el.app.dataset.focus = focusing ? 'true' : 'false';
    if (el.app && el.app.dataset) el.app.dataset.twoHand = gestures.twoHandEnabled() ? 'true' : 'false';
    gestures.renderTwoHand();
    if (focusing && sheets.active) sheets.close();
    el.pad.dataset.state = holding && state !== 'INSPECTING' ? 'holding' : state.toLowerCase();
    el.pad.dataset.holding = holding ? 'true' : 'false';
    if (state !== 'INSPECTING') el.pad.dataset.penalty = 'ok';
    el.cancelBtn.hidden = !(settings.inspection && (state === 'INSPECTING' || state === 'READY'));
    el.pbBadge.hidden = true;

    var zeroText = settings.precision === 2 ? '0.00' : '0.000';
    if (state === 'RUNNING') {
      setTimer(settings.hideTimer ? '计时中' : formatDisplayMs(performance.now() - runStart), C.white);
      el.subStatus.textContent = splitsStatusText();
      return;
    }
    if (state === 'READY') {
      setTimer(zeroText, C.ready);
      renderReadyHint();
      return;
    }
    if (state === 'INSPECTING') {
      updateInspectionDisplay();
      return;
    }
    if (holding) {
      setTimer(zeroText, C.hold);
      el.subStatus.textContent = '按住准备 · 保持 ' + (settings.holdMs / 1000) + ' 秒';
      return;
    }

    if (latest) {
      setTimer(formatDisplayResult(latest), latest.penalty === 'dnf' ? C.bad : C.normal);
    } else {
      setTimer(zeroText, C.dim);
    }

    if (latest && (state === 'IDLE' || state === 'STOPPED')) {
      const type = Scopes.typeOf(latest);
      const comparable = scopes.group(latest.groupId, type);
      const isPb = comparable.records.length > 1 && comparable.best?.record.uid === latest.uid;
      if (type !== scopes.timer.type || isPb) {
        el.pbBadge.textContent = type !== scopes.timer.type ? '上一把 · ' + comparable.label :
          latest.subset ? comparable.label + ' PB' : '本组 PB';
        el.pbBadge.hidden = false;
      }
    }
    el.subStatus.textContent = idleHintText();
    if (gestures.twoHandEnabled() && canStart()) {
      el.subStatus.textContent = gestures.hasThumb
        ? '另一只手按住对侧拇指区'
        : '双手同时按住左右拇指区';
    }
  }

  function renderActions() {
    var latest = latestRecord();
    var show = (state === 'STOPPED' || state === 'IDLE') && !press && !activeScramble && !session.importing && !!latest;
    el.actions.hidden = !show;
    if (!show) return;
    var plus = latest.penalty === '+2';
    var dnf = latest.penalty === 'dnf';
    el.plusBtn.classList.toggle('is-active', plus);
    el.plusBtn.setAttribute('aria-pressed', String(plus));
    el.dnfBtn.classList.toggle('is-active', dnf);
    el.dnfBtn.setAttribute('aria-pressed', String(dnf));
  }

  function renderControls() {
    el.switchBtn.setAttribute('aria-checked', String(settings.inspection));
    var canToggle = canChangeGroup() && session.editingGroup === null;
    recordViews.syncControls(canToggle);
    reviewView.syncControls(canToggle);
    [el.navTimer, el.navRecords, el.navReview, el.navFormulas, el.recentReview].forEach(function (button) {
      if (!button) return;
      button.disabled = !canToggle;
      button.title = canToggle ? '' : '请先完成当前操作';
    });
    el.switchBtn.disabled = !canToggle;
    if (el.themeToggle) el.themeToggle.disabled = controlsLocked();
    if (el.mobileGroupBtn) el.mobileGroupBtn.disabled = !canToggle;
    if (el.mobileSettingsBtn) el.mobileSettingsBtn.disabled = controlsLocked();
    if (el.timerMoreBtn) el.timerMoreBtn.disabled = !canToggle;
    if (el.menuPrevScramble) el.menuPrevScramble.disabled = !canToggle || scrambleHistoryIdx <= 0;
    if (el.menuNextScramble) {
      var canNextMenu = canToggle && (scrambleHistoryIdx < scrambleHistory.length - 1 ||
        (!engine.generating && (!currentPuzzle().usesWorker || (engine.ready && !engine.dead))));
      el.menuNextScramble.disabled = !canNextMenu;
    }
    if (el.menuManualScramble) el.menuManualScramble.disabled = !canToggle;
    if (el.menuAddRecord) el.menuAddRecord.disabled = !canToggle;
    el.soundToggle.disabled = !canToggle;
    el.switchBtn.title = canToggle ? '切换 15 秒观察' : '观察开关仅在就绪或停止后可切换';
    el.importBtn.disabled = !canToggle || session.memoryMode;
    el.exportBtn.disabled = state === 'RUNNING' || state === 'INSPECTING' || state === 'READY' || !!press || session.importing;
    preferences.render(canToggle);
  }

  function canChangeGroup() {
    return (state === 'IDLE' || state === 'STOPPED') && !press && !activeScramble && !session.importing && !detailsOpen();
  }

  function detailsOpen() {
    return !!details.posterOpen || !!details.recordUid || details.average !== null || session.deletingGroupId !== null ||
      manualScrambleOpen || manualRecordOpen;
  }

  function canEditRecords() {
    return (state === 'IDLE' || state === 'STOPPED') && !press && !activeScramble && !session.importing && session.editingGroup === null;
  }

  function groupRecords(id) { return session.allRecords.filter(function (record) { return record.groupId === id; }); }

  function selectGroup(id) {
    if (!canChangeGroup() || session.editingGroup !== null || !session.groups.some(function (group) { return group.id === id; })) {
      el.groupSelect.value = session.currentGroupId; return;
    }
    var prevPuzzle = currentPuzzleId();
    activateGroup(id);
    renderGroupChange(prevPuzzle);
  }

  function activateGroup(id) {
    lastStoppedUid = null;
    session.currentGroupId = id;
    try { window.sessionStorage.setItem(SELECTION_KEY, id); }
    catch (err) { el.feedback.textContent = '本页无法记住训练选择；刷新后可能恢复默认训练。'; }
    reviewView.resetHistory();

    if (sheets.active === 'groups') sheets.close();
    dataChanged();
  }

  function renderGroupChange(prevPuzzle) {
    if (currentPuzzleId() !== prevPuzzle) {
      resetScrambleSequence();
      if (state === 'STOPPED') state = 'IDLE';
      render();
      engine.request(true);
      return;
    }
    render();
  }

  function returnToCoach(origin) {
    switchView('review');
    if (session.currentView !== 'review') return;
    var trigger = Array.from(el.coachList.querySelectorAll('button')).find(function (button) {
      return button.dataset.coachKey === origin;
    });
    (trigger || el.coachHeading).focus({ preventScroll: true });
  }

  function startPrescription(action, trigger) {
    if (session.currentView !== 'review' || !canChangeGroup() || session.editingGroup !== null || sheets.active ||
        !el.coachEditor.hidden || !trigger.isConnected || trigger.disabled) return;
    if (action.type === 'timer') {
      switchView('timer');
      if (session.currentView !== 'timer') return;
      coachTimerOrigin = trigger.dataset.coachKey;
      if (canSelectSubset()) selectScrambleSubset(action.subset);
      return;
    }
    switchView('formulas');
    if (session.currentView !== 'formulas') return;
    coachFormulaOrigin = trigger.dataset.coachKey;
    coachCrossGroup = action.type === 'cross' ? session.currentGroupId : null;
    if (!formulaPractice.startCoachRun(action)) {
      reviewView.invalidateCoach();
      returnToCoach(coachFormulaOrigin);
      coachFormulaOrigin = null;
      coachCrossGroup = null;
      showToast('练习内容已变化，请重新选择');
    }
  }

  function resetScrambleSequence() {
    engine.cancel();
    scrambleHistory = [];
    scrambleHistoryIdx = -1;
    currentScramble = null;
    scrambleUsed = false;
  }

  function pushScrambleHistory(entry) {
    if (!entry || !entry.algorithm || entry.algorithm === '—') return;
    var top = scrambleHistory[scrambleHistoryIdx];
    if (top && top.algorithm === entry.algorithm && top.puzzle === entry.puzzle && top.source === entry.source && top.subset === entry.subset) return;
    if (scrambleHistoryIdx < scrambleHistory.length - 1) {
      scrambleHistory = scrambleHistory.slice(0, scrambleHistoryIdx + 1);
    }
    scrambleHistory.push({
      algorithm: entry.algorithm,
      source: entry.source,
      subset: entry.subset,
      facelets: entry.facelets || null,
      puzzle: entry.puzzle || currentPuzzleId()
    });
    if (scrambleHistory.length > 30) scrambleHistory.shift();
    scrambleHistoryIdx = scrambleHistory.length - 1;
  }

  function closeTimerMoreMenu() {
    if (!timerMoreOpen) return;
    timerMoreOpen = false;
    if (el.timerMoreMenu) el.timerMoreMenu.hidden = true;
    if (el.timerMoreBtn) el.timerMoreBtn.setAttribute('aria-expanded', 'false');
  }

  function toggleTimerMoreMenu() {
    if (!el.timerMoreMenu || !canChangeGroup() || session.editingGroup !== null) return;
    timerMoreOpen = !timerMoreOpen;
    el.timerMoreMenu.hidden = !timerMoreOpen;
    if (el.timerMoreBtn) el.timerMoreBtn.setAttribute('aria-expanded', String(timerMoreOpen));
    if (timerMoreOpen) triggerNativeHaptic('tap');
  }

  function restoreScramble(index) {
    lastStoppedUid = null;
    hidePbCelebration();
    engine.cancel();
    scrambleHistoryIdx = index;
    currentScramble = Object.assign({}, scrambleHistory[index], { requestId: engine.nextId() });
    scrambleUsed = false;
    if (state === 'BOOT' || state === 'STOPPED') state = 'IDLE';
    render();
  }

  function prevScrambleInHistory() {
    closeTimerMoreMenu();
    if (!canChangeGroup() || session.editingGroup !== null || scrambleHistoryIdx <= 0) return;
    restoreScramble(scrambleHistoryIdx - 1);
    showToast('已切回上一条打乱');
  }

  function nextScrambleInHistory() {
    closeTimerMoreMenu();
    if (!canChangeGroup() || session.editingGroup !== null) return;
    if (scrambleHistoryIdx < scrambleHistory.length - 1) {
      restoreScramble(scrambleHistoryIdx + 1);
      return;
    }
    newScramble();
  }

  function openManualScrambleDialog() {
    closeTimerMoreMenu();
    if (!el.manualScrambleDialog || detailsOpen() || !canChangeGroup() || session.editingGroup !== null) return;
    sheets.close();
    manualScrambleOpen = true;
    if (el.manualScrambleError) el.manualScrambleError.textContent = '';
    if (el.manualScrambleInput) el.manualScrambleInput.value = currentCopyableScramble() || '';
    if (!el.manualScrambleDialog.open && typeof el.manualScrambleDialog.showModal === 'function') {
      el.manualScrambleDialog.showModal();
    }
    if (el.manualScrambleInput && typeof el.manualScrambleInput.focus === 'function') {
      el.manualScrambleInput.focus({ preventScroll: true });
    }
  }

  function closeManualScrambleDialog() {
    if (!manualScrambleOpen && (!el.manualScrambleDialog || !el.manualScrambleDialog.open)) return;
    manualScrambleOpen = false;
    if (el.manualScrambleDialog && el.manualScrambleDialog.open) el.manualScrambleDialog.close();
    render();
  }

  function applyManualScramble(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!el.manualScrambleInput) return;
    var raw = el.manualScrambleInput.value;
    var cleaned = normalizeScrambleText(raw);
    if (!cleaned) {
      if (el.manualScrambleError) el.manualScrambleError.textContent = '请输入打乱公式';
      return;
    }
    var pid = currentPuzzleId();
    var facelets = null;
    if (pid === '333' || pid === '333oh') {
      if (CrossSolver) {
        var parsed = CrossSolver.parseScramble(cleaned);
        if (!parsed.ok) {
          if (el.manualScrambleError) el.manualScrambleError.textContent = parsed.error;
          return;
        }
        cleaned = parsed.text;
        facelets = computeFacelets(cleaned);
      } else {
        facelets = computeFacelets(cleaned);
        if (!facelets) {
          if (el.manualScrambleError) el.manualScrambleError.textContent = '无法识别该三阶打乱记号';
          return;
        }
      }
    } else if (Puzzles) {
      facelets = Puzzles.replayScramble(pid, cleaned);
    }
    engine.cancel();
    activeScramble = null;
    lastStoppedUid = null;
    hidePbCelebration();
    currentScramble = {
      algorithm: cleaned,
      facelets: facelets,
      puzzle: pid,
      requestId: engine.nextId(),
      source: '手动打乱'
    };
    pushScrambleHistory(currentScramble);
    scrambleUsed = false;
    if (state === 'BOOT' || state === 'STOPPED') state = 'IDLE';
    closeManualScrambleDialog();
    showToast('已载入自定义打乱');
  }

  function parseManualTimeMs(raw) {
    var text = String(raw || '').trim();
    if (!text) return null;
    var m = /^(?:(\d+):)?(\d{1,2}(?:\.\d{1,3})?|\d+(?:\.\d{1,3})?)$/.exec(text);
    if (!m) return null;
    var mins = m[1] ? Number(m[1]) : 0;
    var secs = Number(m[2]);
    if (!isFinite(mins) || !isFinite(secs)) return null;
    if (m[1] && secs >= 60) return null;
    var ms = Math.round((mins * 60 + secs) * 1000);
    if (!Number.isSafeInteger(ms) || ms < 0 || ms > 36000000) return null;
    return ms;
  }

  function openManualRecordDialog() {
    closeTimerMoreMenu();
    if (!el.manualRecordDialog || detailsOpen() || !canChangeGroup() || session.editingGroup !== null) return;
    sheets.close();
    manualRecordOpen = true;
    if (el.manualRecordError) el.manualRecordError.textContent = '';
    if (el.manualRecordTime) el.manualRecordTime.value = '';
    if (el.manualRecordPenalty) el.manualRecordPenalty.value = 'ok';
    if (!el.manualRecordDialog.open && typeof el.manualRecordDialog.showModal === 'function') {
      el.manualRecordDialog.showModal();
    }
    if (el.manualRecordTime && typeof el.manualRecordTime.focus === 'function') {
      el.manualRecordTime.focus({ preventScroll: true });
    }
  }

  function closeManualRecordDialog() {
    if (!manualRecordOpen && (!el.manualRecordDialog || !el.manualRecordDialog.open)) return;
    manualRecordOpen = false;
    if (el.manualRecordDialog && el.manualRecordDialog.open) el.manualRecordDialog.close();
    render();
  }

  function saveManualRecord(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!el.manualRecordTime) return;
    var ms = parseManualTimeMs(el.manualRecordTime.value);
    if (ms === null) {
      if (el.manualRecordError) el.manualRecordError.textContent = '请输入有效用时，例如 12.345 或 1:05.20';
      return;
    }
    var penalty = el.manualRecordPenalty ? el.manualRecordPenalty.value : 'ok';
    if (!['ok', '+2', 'dnf'].includes(penalty)) penalty = 'ok';
    var record = {
      id: nextId++,
      groupId: session.currentGroupId,
      ms: ms,
      penalty: penalty,
      scramble: currentCopyableScramble() || '—',
      at: new Date().toISOString()
    };
    if (record.scramble !== '—' && currentScramble && currentScramble.subset) record.subset = currentScramble.subset;
    saveRecord(record);
    lastStoppedUid = record.uid;
    if (state === 'BOOT' || state === 'IDLE') state = 'STOPPED';
    closeManualRecordDialog();
    showToast('已添加成绩：' + formatDisplayResult(record));
  }

  function replayRecordScramble() {
    if (!details.recordUid || !canEditRecords()) return;
    var record = session.allRecords.find(function (item) { return item.uid === details.recordUid; });
    if (!record) { render(); return; }
    var algorithm = normalizeScrambleText(record.scramble);
    if (!algorithm) return;
    var group = session.groups.find(function (item) { return item.id === record.groupId; });
    if (group && Puzzles && Puzzles.normalize(group.puzzle || '333') !== currentPuzzleId()) {
      activateGroup(group.id);
      resetScrambleSequence();
    } else {
      engine.cancel();
    }
    var pid = currentPuzzleId();
    activeScramble = null;
    lastStoppedUid = null;
    currentScramble = {
      algorithm: algorithm,
      puzzle: pid,
      facelets: Puzzles ? Puzzles.replayScramble(pid, algorithm) : computeFacelets(algorithm),
      requestId: engine.nextId(),
      source: '重测历史打乱'
    };
    if (record.subset) currentScramble.subset = record.subset;
    pushScrambleHistory(currentScramble);
    scrambleUsed = false;
    if (state === 'BOOT' || state === 'STOPPED') state = 'IDLE';

    details.leave();

    session.currentView = 'timer';
    if (!undoDeletions.length) undoMessage = '';
    render();
    window.scrollTo(0, 0);
    el.pad.focus({ preventScroll: true });
    el.feedback.textContent = '已载入历史打乱，准备就绪后即可开始计时。';
    showToast('已载入该条打乱，可开始计时');
  }

  function activeIsReady() {
    return !!activeScramble && (engine.dead || (!engine.generating && !engine.failed && !scrambleUsed &&
      currentScramble && activeScramble.requestId === currentScramble.requestId));
  }

  function freezeScramble() {
    activeScramble = currentScramble ? { algorithm: currentScramble.algorithm, facelets: currentScramble.facelets,
      puzzle: currentScramble.puzzle || currentPuzzleId(), requestId: currentScramble.requestId } : { algorithm: '—', facelets: null, puzzle: currentPuzzleId(), requestId: null };
    activeScramble.groupId = session.currentGroupId;
    if (currentScramble && currentScramble.subset) activeScramble.subset = currentScramble.subset;
  }

  function armHold() {
    clearTimeout(holdTimer);
    var delay = settings.holdMs;
    if (delay <= 0) {
      if (!press || press.suppressed || press.ready) return;
      if (state !== 'IDLE' && state !== 'STOPPED' && state !== 'INSPECTING') return;
      if (!activeIsReady()) { abortPress(); return; }
      press.ready = true;
      readyFrom = state;
      state = 'READY';
      triggerNativeHaptic('ready');
      render();
      return;
    }
    holdTimer = setTimeout(function () {
      holdTimer = 0;
      if (!press || press.suppressed || press.ready) return;
      if (state !== 'IDLE' && state !== 'STOPPED' && state !== 'INSPECTING') return;
      if (!activeIsReady()) { abortPress(); return; }
      press.ready = true;
      readyFrom = state;
      state = 'READY';
      triggerNativeHaptic('ready');
      render();
    }, delay);
  }

  // CFOP 四段分段计时：仅在开关打开且当前项目为三阶（333 / 333oh）时生效。
  function splitsEligible() {
    if (settings.cfopSplits !== true || (activeScramble && activeScramble.subset)) return false;
    var puzzle = currentPuzzleId();
    return puzzle === '333' || puzzle === '333oh';
  }

  function splitPhaseMs(index) {
    if (!runSplitMarks || index >= runSplitMarks.length) return 0;
    return index === 0 ? runSplitMarks[0] : runSplitMarks[index] - runSplitMarks[index - 1];
  }

  function splitsStatusText() {
    if (!runSplitsActive || !runSplitMarks) {
      return isTouchOnlyUi() ? '轻点任意处停表' : '空格 / 轻点停表';
    }
    var index = runSplitMarks.length;
    var done = [];
    for (var i = 0; !settings.hideTimer && i < index; i++) done.push(PHASE_LABELS[i] + ' ' + (splitPhaseMs(i) / 1000).toFixed(2) + 's');
    var head = '阶段 ' + (index + 1) + '/4 · ' + PHASE_LABELS[index];
    var tail = index < 3 ? '轻点记下一段' : '轻点停表';
    return done.length ? head + '（' + done.join(' · ') + '）· ' + tail : head + ' · ' + tail;
  }

  // 记录一次阶段边界（累计毫秒），触发轻触觉并刷新阶段提示，不中断计时。
  function markSplitPhase() {
    if (!runSplitsActive || !runSplitMarks || runSplitMarks.length >= 3) return;
    var now = performance.now();
    runLastSplitAt = now;
    runSplitMarks.push(Math.max(0, Math.round(now - runStart)));
    triggerNativeHaptic('tap');
    renderTimerAndPad();
  }

  function beginPress(source) {
    if (state === 'RUNNING') {
      if (runSplitsActive && runSplitMarks) {
        // 防多指同拍连触：上一次分段后 180ms 内或同源手指尚未抬起时，忽略重复拍屏，避免双指同落连切两段或误停表。
        var inSplitCooldown = runLastSplitAt > 0 && (performance.now() - runLastSplitAt) < SPLIT_DEBOUNCE_MS;
        if (press || inSplitCooldown) return;
        if (runSplitMarks.length < 3) {
          markSplitPhase();
          press = { source: source, suppressed: true, ready: false };
          renderControls();
          return;
        }
      }
      stopRun();
      press = { source: source, suppressed: true, ready: false };
      renderControls();
      return;
    }
    if (press) return;
    if (state === 'BOOT' || state === 'READY') return;

    if (state === 'INSPECTING') {
      press = { source: source, suppressed: false, ready: false };
      armHold();
      renderTimerAndPad();
      return;
    }
    if (state === 'IDLE' || state === 'STOPPED') {
      if (!canStart()) return;
      hidePbCelebration();
      audio.stop();
      if ((settings.inspectionSound && settings.inspection) || settings.pbSound || (settings.paceCue && settings.reviewTargetSec)) audio.unlock();
      freezeScramble();
      if (settings.inspection) {
        press = { source: source, suppressed: true, ready: false };
        startInspection(performance.now());
      } else {
        press = { source: source, suppressed: false, ready: false };
        armHold();
        render();
      }
    }
  }

  function endPress(source) {
    if (!press || press.source !== source) return;
    var current = press;
    press = null;
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = 0;
    }
    if (current.ready) {
      startRun();
      return;
    }
    // 分段轻拍后计时仍在运行，绝不能清掉本次打乱。
    if (state !== 'INSPECTING' && state !== 'RUNNING') activeScramble = null;
    render();
  }

  function abortPress() {
    gestures.releaseCapture();
    if (!press) return;
    var current = press;
    press = null;
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = 0;
    }
    if (current.ready && state === 'READY') {
      state = readyFrom || 'IDLE';
      readyFrom = '';
    }
    if (state !== 'INSPECTING' && state !== 'RUNNING') activeScramble = null;
    render();
  }

  function startInspection(now) {
    audio.startInspection();
    state = 'INSPECTING';
    inspectStart = now;
    cancelAnimationFrame(inspectionRaf);
    inspectionRaf = requestAnimationFrame(inspectionFrame);
    render();
  }

  function cancelInspection() {
    if (state !== 'INSPECTING' && state !== 'READY') return;
    audio.stop();
    cancelAnimationFrame(inspectionRaf);
    inspectionRaf = 0;
    inspectStart = 0;
    readyFrom = '';
    activeScramble = null;
    gestures.resetTwoHand(false);
    if (press) {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = 0;
      }
      press = null;
    }
    state = 'IDLE';
    render();
  }

  function startRun() {
    audio.stop();
    if (state !== 'READY' || !activeIsReady()) {
      cancelInspection();
      return;
    }
    var now = performance.now();
    var penalty = 'ok';
    if (settings.inspection && inspectStart > 0) {
      penalty = Stats.inspectionPenalty(now - inspectStart, true);
    }
    state = 'RUNNING';
    runStart = now;
    if (settings.paceCue && settings.reviewTargetSec) audio.startPace(settings.reviewTargetSec);
    runPenalty = penalty;
    scrambleUsed = true;
    usedScramble = activeScramble.algorithm;
    inspectStart = 0;
    readyFrom = '';
    cancelAnimationFrame(inspectionRaf);
    inspectionRaf = 0;
    press = null;
    runSplitsActive = splitsEligible();
    runSplitMarks = runSplitsActive ? [] : null;
    runLastSplitAt = 0;
    render();
    cancelAnimationFrame(runRaf);
    runRaf = requestAnimationFrame(runFrame);
  }

  function runFrame() {
    if (state !== 'RUNNING') {
      runRaf = 0;
      return;
    }
    var elapsed = performance.now() - runStart;
    if (settings.paceCue && settings.reviewTargetSec) audio.updatePace(elapsed);
    if (!settings.hideTimer) setTimerText(formatDisplayMs(elapsed));
    runRaf = requestAnimationFrame(runFrame);
  }

  function stopRun() {
    if (state !== 'RUNNING') return;
    var ms = Math.max(0, Math.round(performance.now() - runStart));
    audio.stop();
    cancelAnimationFrame(runRaf);
    runRaf = 0;
    if (pendingStorageRefresh && !session.memoryMode) readStore();
    // Short drills and full solves have different PBs, even in a shared group.
    const previous = scopes.group(activeScramble.groupId, Scopes.typeOf(activeScramble));
    var prevGroupRecords = previous.records;
    var prevPb = previous.best;
    var prevBestAo5 = previous.bestAo5?.value ?? null;
    var record = {
      id: nextId++,
      groupId: activeScramble.groupId,
      ms: ms,
      penalty: runPenalty,
      scramble: usedScramble || '—',
      at: new Date().toISOString()
    };
    if (activeScramble.subset) record.subset = activeScramble.subset;
    // 累计边界取整后单调不减，四段之和严格等于 record.ms。
    if (runSplitsActive && runSplitMarks && runSplitMarks.length === 3) {
      var c1 = runSplitMarks[0], c2 = runSplitMarks[1], c3 = runSplitMarks[2];
      if (c1 <= c2 && c2 <= c3 && c3 <= ms) record.splits = [c1, c2 - c1, c3 - c2, ms - c3];
    }
    saveRecord(record);
    lastStoppedUid = record.uid;
    state = 'STOPPED';
    triggerNativeHaptic('stop');
    runStart = 0;
    runPenalty = 'ok';
    usedScramble = '';
    runSplitsActive = false;
    runSplitMarks = null;
    runLastSplitAt = 0;
    activeScramble = null;
    if (engine.dead) currentScramble = null;

    var discipline = previous.label;
    if (record.penalty !== 'dnf' && prevGroupRecords.length >= 1) {
      var newEff = Stats.effectiveMs(record);
      if (prevPb && newEff < prevPb.value) {
        if (settings.pbSound) audio.playPB();
        const deltaMs = prevPb.value - newEff;
        const diffSec = (deltaMs / 1000).toFixed(deltaMs < 10 ? 3 : 2);
        celebrateMilestone(discipline + ' NEW PB · 快 ' + diffSec + ' 秒');
      } else {
        var currAo5 = Stats.aoN(prevGroupRecords.slice(-4).concat(record), 5);
        if (typeof currAo5 === 'number' && prevGroupRecords.length >= 5 && (prevBestAo5 === null || currAo5 < prevBestAo5)) {
          celebrateMilestone(discipline + ' NEW BEST Ao5 · ' + formatDisplayMs(currAo5));
        }
      }
    }

    render();
    engine.request(true);
  }

  function togglePenalty(kind) {
    if (session.currentView !== 'timer' || detailsOpen()) return;
    if ((state !== 'STOPPED' && state !== 'IDLE') || press || activeScramble || session.importing || !latestRecord()) return;
    var uid = latestRecord().uid;
    if (!session.memoryMode) readStore();
    var existing = session.records.find(function (item) { return item.uid === uid; });
    if (!existing) { render(); return; }
    var record = Object.assign({}, existing);
    if (kind === '+2') {
      record.penalty = record.penalty === '+2' ? 'ok' : '+2';
    } else {
      record.penalty = record.penalty === 'dnf' ? 'ok' : 'dnf';
    }
    const saved = saveRecord(record);
    render();
    return saved ? record : null;
  }

  function deleteLatest() {
    if (session.currentView !== 'timer' || detailsOpen()) return;
    if ((state !== 'STOPPED' && state !== 'IDLE') || press || activeScramble || session.importing || !latestRecord()) return;
    return deleteRecord(latestRecord().uid);
  }

  function renderUndo() {
    var pending = undoDeletions.length;
    [[el.undoNotice, el.undoMessage, el.undoDelete], [el.recordUndoNotice, el.recordUndoMessage, el.recordUndo],
      [el.averageUndoNotice, el.averageUndoMessage, el.averageUndo]].forEach(function (parts) {
      parts[0].hidden = !undoMessage;
      parts[1].textContent = undoMessage;
      parts[2].hidden = !pending;
      parts[2].disabled = !canEditRecords();
      parts[2].textContent = pending > 1 ? '撤销删除（' + pending + '）' : '撤销删除';
    });
  }

  function focusUndo() {
    var button = details.recordUid ? el.recordUndo : details.average ? el.averageUndo : el.undoDelete;
    // Long Ao12 dialogs must bring the recovery action into view after deletion.
    if (!button.hidden && !button.disabled) button.focus();
  }

  function deleteRecord(uid) {
    if (!canEditRecords()) return;
    if (!session.memoryMode) readStore();
    var record = session.allRecords.find(function (item) { return item.uid === uid; });
    if (!record) { render(); return; }
    var group = session.groups.find(function (item) { return item.id === record.groupId; });
    var entry = { record: Object.assign({}, record), memoryOnly: session.memoryMode,
      groupName: group ? group.name : '训练', number: groupRecords(record.groupId).findIndex(function (item) { return item.uid === uid; }) + 1 };
    if (!session.memoryMode) {
      try { entry.token = store.remove(uid).token; }
      catch (err) {
        var message = '删除未完成，成绩仍保留：' + err.message;
        if (details.recordUid) el.recordFeedback.textContent = message;
        else { undoMessage = message; render(); }
        return;
      }
      readStore();
    } else {
      session.allRecords = session.allRecords.filter(function (item) { return item.uid !== uid; });
      dataChanged();
    }
    undoDeletions.push(entry);
    undoMessage = (entry.memoryOnly ? '仅在本页删除「' : '已删除「') + entry.groupName + '」第 ' + entry.number + ' 次 · ' + Stats.formatResult(record) + '。本页可撤销。';
    if (!groupRecords(session.currentGroupId).length && state === 'STOPPED') state = 'IDLE';
    if (details.recordUid === uid) details.closeDetail(); else render();
    focusUndo();
    return true;
  }

  function undoDelete() {
    if (!canEditRecords() || !undoDeletions.length) return;
    var entry = undoDeletions[undoDeletions.length - 1];
    try {
      if (!entry.memoryOnly && !session.memoryMode) readStore();
      var groupExists = entry.record.groupId === window.StarCubeStore.defaultGroupId ||
        session.groups.some(function (group) { return group.id === entry.record.groupId; });
      if (!groupExists) {
        undoDeletions.pop();
        undoMessage = '未能撤销：该成绩所属的训练已删除。';
        render();
        return;
      }
      if (entry.memoryOnly) {
        if (!session.allRecords.some(function (item) { return item.uid === entry.record.uid; })) session.allRecords.push(entry.record);
        session.allRecords.sort(window.StarCubeStore.compareRecords);
        dataChanged();
      } else {
        var restored = store.restore(entry.record.uid, entry.token);
        if (session.memoryMode) {
          if (!session.allRecords.some(function (item) { return item.uid === restored.uid; })) session.allRecords.push(restored);
          session.allRecords.sort(window.StarCubeStore.compareRecords);
          dataChanged();
        } else readStore();
      }
      undoDeletions.pop();
      undoMessage = '已恢复「' + entry.groupName + '」的 ' + Stats.formatResult(entry.record) + '，统计已更新。' +
        (entry.memoryOnly ? '仅保留在本页，请导出备份。' : '');
    } catch (err) {
      if (err.code === 'RESTORE_CONFLICT' || err.code === 'RECORD_UNAVAILABLE') undoDeletions.pop();
      undoMessage = '未能撤销：' + err.message;
    }
    render();
    if (undoDeletions.length) focusUndo();
    else if (details.recordUid) el.recordClose.focus({ preventScroll: true });
    else if (details.average) el.averageClose.focus({ preventScroll: true });
    else if (session.currentView === 'timer') el.pad.focus({ preventScroll: true });
    else el.historyToggle.focus({ preventScroll: true });
  }

  function toggleInspection() {
    if (detailsOpen()) return;
    if ((state !== 'IDLE' && state !== 'STOPPED') || press || activeScramble) return;
    settings.inspection = !settings.inspection;
    persistSettings();
    render();
  }

  function newScramble() {
    if (session.currentView !== 'timer' || detailsOpen()) return;
    if (press || activeScramble) return;
    if (state !== 'IDLE' && state !== 'STOPPED') return;
    if ((currentPuzzle().usesWorker && (engine.dead || !engine.ready)) || engine.generating) return;
    if (engine.failed) {
      engine.request(true);
      return;
    }
    if (!currentScramble) {
      engine.request(true);
      return;
    }
    if (scrambleUsed) return;
    engine.request(true);
  }

  function runSwipeAction(direction, uid) {
    if (press || activeScramble || session.importing || session.currentView !== 'timer' || detailsOpen()) return;
    if (direction !== 'up' && uid !== latestRecord()?.uid) {
      showToast('显示的成绩已变化，请重新滑动');
      return;
    }
    if (direction === 'left') {
      if (!uid) { showToast('暂无可删除的成绩'); return; }
      if (!deleteLatest()) { showToast('未删除成绩，请查看当前记录'); return; }
      triggerNativeHaptic('warn');
      showToast('已删除这把成绩');
      return;
    }
    if (direction === 'right' || direction === 'down') {
      if (!uid) { showToast('暂无可标记的成绩'); return; }
      const kind = direction === 'right' ? '+2' : 'dnf';
      const edited = togglePenalty(kind);
      if (!edited) { showToast('未改判，请查看当前记录'); return; }
      triggerNativeHaptic(kind === '+2' ? 'tap' : 'warn');
      showToast((edited.penalty === kind ? '这把已判 ' : '已取消 ') + kind.toUpperCase());
      return;
    }
    if (direction === 'up') {
      var puzzle = currentPuzzle();
      var canRefresh = !engine.generating && (!puzzle.usesWorker || (engine.ready && !engine.dead)) &&
        (engine.failed || !currentScramble || !scrambleUsed);
      if (!canRefresh) return;
      newScramble();
      triggerNativeHaptic('tap');
      showToast('已换一条打乱');
    }
  }

  function beginTwoHandPress() {
    if (!press) beginPress('pointer');
    // 双手仍在屏上时，观察启动后直接进入蓄力。
    if (press && press.source === 'pointer' && press.suppressed && state === 'INSPECTING') {
      press = null;
      beginPress('pointer');
    }
  }

  function localDayKey(ms) {
    var date = new Date(ms);
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }

  function getNativeBridge() {
    return typeof window !== 'undefined' && window.StarCubeNative ? window.StarCubeNative : null;
  }

  function bindEvents() {
    function editableTarget(event) {
      var target = event.target;
      return event.isComposing || (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName)));
    }
    window.addEventListener('keydown', function (event) {
      if (detailsOpen() || el.scrambleSubsetDialog.open || scrambleView.open || sheets.active) return;
      if (session.currentView === 'review' && !el.coachEditor.hidden && event.key === 'Escape') {
        event.preventDefault();
        el.coachCancel.click();
        return;
      }
      // A timer stop must still work when a control retained focus after a touch start.
      if (state === 'RUNNING' && !event.isComposing && !event.ctrlKey && !event.metaKey && !event.altKey && (event.code === 'Space' || event.key === ' ')) {
        event.preventDefault();
        if (!event.repeat) beginPress('key');
        return;
      }
      if (session.currentView !== 'timer') return;
      if (editableTarget(event)) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        if (event.repeat) return;
        beginPress('key');
        return;
      }
      if (event.key === 'Escape') {
        if (state === 'INSPECTING' || state === 'READY') {
          event.preventDefault();
          cancelInspection();
        }
        return;
      }
      if (event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        newScramble();
        return;
      }
      if (event.key === '1' || event.key === '2') {
        event.preventDefault();
        if (event.repeat) return;
        togglePenalty(event.key === '1' ? '+2' : 'dnf');
      }
    });

    window.addEventListener('keyup', function (event) {
      if (detailsOpen()) return;
      if (editableTarget(event) && !(press && press.source === 'key')) return;
      if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        endPress('key');
      }
    });

    window.addEventListener('blur', function () { audio.stop(); gestures.abortInput(); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { audio.stop(); gestures.abortInput(); hidePbCelebration(); }
      reviewView.refresh();
    });
    window.addEventListener('focus', reviewView.refresh);

    gestures.bind();

    el.navTimer.addEventListener('click', function () { switchView('timer'); });
    if (el.navRecords) el.navRecords.addEventListener('click', function () { switchView('records'); });
    el.navReview.addEventListener('click', function () { switchView('review'); });
    bindSubsetPicker();
    if (el.timerMoreBtn) el.timerMoreBtn.addEventListener('click', function (event) {
      if (event && event.stopPropagation) event.stopPropagation();
      toggleTimerMoreMenu();
    });
    if (el.menuPrevScramble) el.menuPrevScramble.addEventListener('click', prevScrambleInHistory);
    if (el.menuNextScramble) el.menuNextScramble.addEventListener('click', nextScrambleInHistory);
    if (el.menuManualScramble) el.menuManualScramble.addEventListener('click', openManualScrambleDialog);
    if (el.menuAddRecord) el.menuAddRecord.addEventListener('click', openManualRecordDialog);
    if (el.menuBluetoothInfo) el.menuBluetoothInfo.addEventListener('click', function () {
      closeTimerMoreMenu();
      showToast('蓝牙智能魔方 / 计时器支持敬请期待');
    });
    if (el.menuOpenSettings) el.menuOpenSettings.addEventListener('click', function () {
      closeTimerMoreMenu();
      if (isTouchOnlyUi()) {
        sheets.open('settings');
      } else {
        if (el.settingsPanel && typeof el.settingsPanel.scrollIntoView === 'function') {
          el.settingsPanel.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
        if (el.soundToggle && typeof el.soundToggle.focus === 'function') {
          el.soundToggle.focus({ preventScroll: true });
        }
      }
    });
    document.addEventListener('click', function (event) {
      if (!timerMoreOpen) return;
      var target = event && event.target;
      if (el.timerMoreMenu && target && target.closest && (target.closest('#timerMoreMenu') || target.closest('#timerMoreBtn'))) return;
      closeTimerMoreMenu();
    });
    if (el.manualScrambleClose) el.manualScrambleClose.addEventListener('click', closeManualScrambleDialog);
    if (el.manualScrambleForm) el.manualScrambleForm.addEventListener('submit', applyManualScramble);
    if (el.manualScrambleDialog) {
      el.manualScrambleDialog.addEventListener('cancel', function (event) { event.preventDefault(); closeManualScrambleDialog(); });
      el.manualScrambleDialog.addEventListener('close', function () { if (!el.manualScrambleDialog.open && manualScrambleOpen) closeManualScrambleDialog(); });
      el.manualScrambleDialog.addEventListener('click', function (event) { if (event.target === el.manualScrambleDialog) closeManualScrambleDialog(); });
    }
    if (el.manualRecordClose) el.manualRecordClose.addEventListener('click', closeManualRecordDialog);
    if (el.manualRecordForm) el.manualRecordForm.addEventListener('submit', saveManualRecord);
    if (el.manualRecordDialog) {
      el.manualRecordDialog.addEventListener('cancel', function (event) { event.preventDefault(); closeManualRecordDialog(); });
      el.manualRecordDialog.addEventListener('close', function () { if (!el.manualRecordDialog.open && manualRecordOpen) closeManualRecordDialog(); });
      el.manualRecordDialog.addEventListener('click', function (event) { if (event.target === el.manualRecordDialog) closeManualRecordDialog(); });
    }
    el.navFormulas.hidden = !window.StarCubeFormulas;
    el.navFormulas.addEventListener('click', function () { switchView('formulas'); });
    window.addEventListener('resize', syncNavIndicator);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(syncNavIndicator);
    sheets.bind();
    scrambleView.bind();
    groupView.bind();
    sheets.bindDialog(el.manualScrambleDialog, closeManualScrambleDialog);
    sheets.bindDialog(el.manualRecordDialog, closeManualRecordDialog);
    el.switchBtn.addEventListener('click', function (event) { toggleInspection(); returnTimerFocus(event); });

    el.plusBtn.addEventListener('click', function (event) { togglePenalty('+2'); returnTimerFocus(event); });
    el.dnfBtn.addEventListener('click', function (event) { togglePenalty('dnf'); returnTimerFocus(event); });
    el.deleteBtn.addEventListener('click', function (event) { deleteLatest(); returnTimerFocus(event); });
    [el.undoDelete, el.recordUndo, el.averageUndo].forEach(function (button) { button.addEventListener('click', undoDelete); });
    el.cancelBtn.addEventListener('pointerdown', function (event) { event.stopPropagation(); });
    el.cancelBtn.addEventListener('click', function (event) {
      event.stopPropagation();
      cancelInspection();
      returnTimerFocus(event);
    });
    el.retryBtn.addEventListener('click', function (event) {
      if (!engine.dead && engine.ready && !engine.generating) engine.request(true);
      returnTimerFocus(event);
    });
    el.copyScrambleBtn.addEventListener('click', function (event) {
      if (el.copyScrambleBtn.disabled) return;
      copyScramble(currentCopyableScramble(), { inDialog: false });
      returnTimerFocus(event);
    });
    el.newScrambleBtn.addEventListener('click', function (event) { newScramble(); returnTimerFocus(event); });
    if (el.undoDismiss) el.undoDismiss.addEventListener('click', function () {
      undoMessage = '';
      renderUndo();
    });

    window.addEventListener('storage', function (event) {
      var key = event.key;
      if (key === SETTINGS_KEY) {
        try {
          var nextSettings = JSON.parse(event.newValue || localStorage.getItem(SETTINGS_KEY) || 'null');
          preferences.applyTheme(nextSettings && nextSettings.theme);
          preferences.applyCubeSkin(nextSettings && nextSettings.cubeSkin);
        } catch (err) {
          preferences.applyTheme('light');
          preferences.applyCubeSkin('classic');
        }
        return;
      }
      if (key === 'starcube.backup.v1') { backup.refresh(); transfer.renderBackup(); return; }
      var studyChanged = !key || key === window.StarCubeStore.keys.formulaStudy;
      if (studyChanged || key === window.StarCubeStore.keys.formulaTrainer) {
        reviewView.invalidateCoach();
        if (session.currentView === 'review') reviewView.renderReview();
        if (studyChanged && formulaPractice) formulaPractice.refreshStudy();
        backup.observe(session.allRecords, session.groups, store.formulaStudy.load(), store.formulaTrainer.load());
        transfer.renderBackup();
        if (key) return;
      }
      if (key && key !== RECORDS_KEY && key.indexOf('starcube.records.v2.item.') !== 0 &&
          key.indexOf('starcube.records.v2.deleted.') !== 0 && key.indexOf(window.StarCubeStore.keys.restoredPrefix) !== 0 &&
          key.indexOf(window.StarCubeStore.keys.groupPrefix) !== 0) return;
      pendingStorageRefresh = true;
      clearTimeout(storageRefreshTimer);
      storageRefreshTimer = setTimeout(function () { render(); }, 40);
    });
  }

  function handleNativeBack() {
    if (details.posterOpen) {
      details.closePoster();
      return true;
    }
    if (el.scrambleSubsetDialog.open) {
      closeSubsetDialog();
      return true;
    }
    if (timerMoreOpen) {
      closeTimerMoreMenu();
      return true;
    }
    if (manualScrambleOpen || (el.manualScrambleDialog && el.manualScrambleDialog.open)) {
      closeManualScrambleDialog();
      return true;
    }
    if (manualRecordOpen || (el.manualRecordDialog && el.manualRecordDialog.open)) {
      closeManualRecordDialog();
      return true;
    }
    if (scrambleView.open || (el.netPreviewDialog && el.netPreviewDialog.open)) {
      scrambleView.close();
      return true;
    }
    if (session.deletingGroupId !== null) {
      groupView.closeGroupDeleteDialog();
      return true;
    }
    if (details.recordUid || details.average !== null) {
      details.closeDetail();
      return true;
    }
    if (session.editingGroup !== null) {
      groupView.closeGroupEditor();
      return true;
    }
    if (sheets.active) {
      sheets.close();
      return true;
    }
    if (state === 'INSPECTING') {
      if (!press) cancelInspection();
      return true;
    }
    if (state === 'READY' || state === 'RUNNING') {
      if (state === 'RUNNING') showToast('计时中，请先停表');
      return true;
    }
    // 蓄力和停表抬手之间也可能处于空闲状态，不能把这时的返回计入双击退出。
    if (press || gestures.hasContact || session.importing) return true;
    if (session.currentView === 'review' && !el.coachEditor.hidden) {
      el.coachCancel.click();
      return true;
    }
    if (session.currentView === 'timer' && coachTimerOrigin) {
      if (!press && !activeScramble) returnToCoach(coachTimerOrigin);
      return true;
    }
    if (session.currentView !== 'timer') {
      if (session.currentView === 'formulas' && formulaPractice.back()) return true;
      switchView('timer');
      return true;
    }
    return false;
  }

  function selectSkin(skin) {
    preferences.applyCubeSkin(skin);
    persistSettings();
    render();
    showToast('已切换 3D 魔方皮肤：' + CUBE_SKIN_LABELS[settings.cubeSkin]);
  }

  // 装配离线模块。先恢复设置与存储，再绑定事件，避免初始化过程中触发重复渲染。
  let reviewView, groupView;
  const gestures = window.StarCubeTimerGestures.create(el, {
    settings, session, canStart, isTouchOnlyUi, detailsOpen, triggerNativeHaptic,
    timer: { get state() { return state; }, get press() { return press; } },
    renderTimerAndPad, beginPress, beginTwoHandPress, endPress, abortPress, cancelInspection, runSwipeAction, latestRecord
  });
  const preferences = window.StarCubePreferences.create(el, {
    settings, session, audio, showAudioStatus, SCRAMBLE_SUBSETS, SETTINGS_KEY, localDayKey, getNativeBridge,
    canChangeGroup, controlsLocked, persistSettings, render, returnTimerFocus, showToast, triggerNativeHaptic,
    saveTarget: value => reviewView.saveTarget(value),
    syncSkin: skin => { if (formulaPractice) formulaPractice.syncSkin(skin); },
    resetGestures: gestures.resetGestures
  });
  loadData();
  const scopes = Scopes.create(session, timerType);
  const scrambleView = window.StarCubeScrambleView.create(el, {
    settings, SCRAMBLE_SUBSETS, engine, sheets, isTouchOnlyUi, currentPuzzle, currentPuzzleId,
    getScramble: () => currentScramble, supportsSubsets, canSelectSubset, closeSubsetDialog,
    currentCopyableScramble, controlsLocked, closeTimerMoreMenu, selectSkin
  });
  reviewView = window.StarCubeReviewView.create(el, {
    session, settings, scopes, store, engine, sheets, currentPuzzleId, supportsSubsets, localDayKey,
    canChangeGroup, persistSettings, render, startPrescription,
    openRecord: (uid, trigger) => details.openRecord(uid, trigger)
  });
  const transfer = window.StarCubeDataTransfer.create(el, {
    session, scopes, store, backup, reviewView, canChangeGroup, detailsOpen, readStore, render,
    localDayKey, getNativeBridge, showToast, refreshStudy: () => { if (formulaPractice) formulaPractice.refreshStudy(); }
  });
  groupView = window.StarCubeTrainingGroups.create(el, {
    session, store, sheets, audio, render, readStore, setMemoryMode, canChangeGroup,
    canEditRecords, currentPuzzle, currentPuzzleId, groupRecords, selectGroup, returnTimerFocus,
    showToast, exportData: transfer.exportData,
    onRemoved(id, prevPuzzle) {
      undoDeletions = undoDeletions.filter(entry => entry.record.groupId !== id);
      if (!undoDeletions.length) undoMessage = '';
      activateGroup(window.StarCubeStore.defaultGroupId);
      renderGroupChange(prevPuzzle);
    }
  });
  const details = window.StarCubeRecordDetails.create(el, {
    session, settings, scopes, audio, sheets, reviewView, THEMES, supportsSubsets,
    readStore, saveRecord, groupRecords, canChangeGroup, canEditRecords, render, deleteRecord,
    detailsOpen, clearUndoMessage: () => { if (!undoDeletions.length) undoMessage = ''; },
    replayRecordScramble, openCrossInFormulas, copyScramble,
    triggerNativeHaptic, showToast, localDayKey, getNativeBridge
  });
  const recordViews = window.StarCubeRecordViews.create(el, {
    session, settings, scopes, currentPuzzle, formatDisplayMs, formatDisplayResult,
    canChangeGroup, supportsSubsets, renderApp: render,
    openRecord: details.openRecord, switchView, exportHistoryCsv: transfer.exportHistoryCsv
  });
  preferences.bind();
  transfer.bind();
  details.bind();
  recordViews.bind();
  reviewView.bind();
  window.StarCubeAppUpdate.create(el, { getNativeBridge, showToast });
  bindEvents();
  if (typeof window !== 'undefined') {
    window.StarCubeApp = {
      handleBack: handleNativeBack,
      showToast: showToast
    };
  }
  render();
  engine.boot();
  if (!currentPuzzle().usesWorker) engine.request(false);
  var readyBridge = getNativeBridge();
  if (readyBridge && typeof readyBridge.onReady === 'function') {
    try { readyBridge.onReady(); } catch (err) {}
  }
})();
