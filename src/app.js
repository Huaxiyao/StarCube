(function () {
  'use strict';

  var Stats = window.StarCubeStats;
  var Review = window.StarCubeReview;
  var Poster = window.StarCubePoster;
  var HOLD_MS = 300;
  var TOUCH_MOVE_PX = 10;
  var GEN_TIMEOUT = 5000;
  var INIT_TIMEOUT = 30000;
  var RECORDS_KEY = 'starcube.records.v1';
  var SETTINGS_KEY = 'starcube.settings.v1';
  var SCRAMBLE_SUBSETS = {
    full: { label: '随机打乱', hint: '全随机状态' },
    f2l:  { label: 'F2L+LL', hint: '底层十字已完成' },
    lsll: { label: 'LS+LL', hint: '只练前右槽和顶层' },
    ll:   { label: '顶层 LL', hint: '前两层已完成' },
    zbll: { label: 'ZBLL', hint: '顶层十字已完成' },
    pll:  { label: '纯 PLL', hint: '顶面同色，只练排列' }
  };
  var SELECTION_KEY = 'starcube.currentGroup.v1';
  var THEMES = ['light', 'warm', 'dark'];
  var THEME_META = {
    light: { label: '纯净纸白', shortLabel: '纸白', colorScheme: 'light', themeColor: '#f3f4f6' },
    warm: { label: '复古暖纸', shortLabel: '暖纸', colorScheme: 'light', themeColor: '#efe6d5' },
    dark: { label: '极简曜黑', shortLabel: '曜黑', colorScheme: 'dark', themeColor: '#0c0f14' }
  };
  var CUBE_SKINS = ['classic', 'stickerless', 'white', 'carbon', 'pastel', 'contrast'];
  var CUBE_SKIN_LABELS = {
    classic: '经典黑底',
    stickerless: '炫彩无贴纸',
    white: '纯净白底',
    carbon: '极客碳纤',
    pastel: '马卡龙粉彩',
    contrast: '高对比色觉'
  };
  var VALID_REVIEW_RANGES = ['50', '100', 'today', '7days', '30days', 'all'];
  var CrossSolver = window.StarCubeCrossSolver || null;
  var TOAST_MS = 2000;
  var TOAST_LEAVE_MS = 160;
  var SOLVED_COLORS = { U: '#F2F2F2', R: '#C62828', F: '#2E7D32', D: '#F2C230', L: '#E06C00', B: '#1565C0' };
  var FACE_ORDER = ['U', 'R', 'F', 'D', 'L', 'B'];
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var NET_FACE_POS = { U: [3, 0], L: [0, 3], F: [3, 3], R: [6, 3], B: [9, 3], D: [3, 6] };
  var CELL = 15;
  var GAP = 1;
  var NET_W = 12 * CELL + 11 * GAP;
  var NET_H = 9 * CELL + 8 * GAP;
  var C = {
    normal: 'var(--text)',
    dim: 'var(--muted)',
    white: 'var(--text)',
    hold: 'var(--yellow)',
    ready: 'var(--green-bright)',
    bad: 'var(--red-text)'
  };
  var ALG_RE = /^[URFDLB](2|')?$/;
  var SOLVED_FACELETS = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
  var MOVE_CYCLES = {
    U: [[0, 2, 8, 6], [1, 5, 7, 3], [18, 36, 45, 9], [19, 37, 46, 10], [20, 38, 47, 11]],
    R: [[9, 11, 17, 15], [10, 14, 16, 12], [20, 2, 51, 29], [23, 5, 48, 32], [26, 8, 45, 35]],
    F: [[18, 20, 26, 24], [19, 23, 25, 21], [6, 9, 29, 44], [7, 12, 28, 41], [8, 15, 27, 38]],
    D: [[27, 29, 35, 33], [28, 32, 34, 30], [24, 15, 51, 42], [25, 16, 52, 43], [26, 17, 53, 44]],
    L: [[36, 38, 44, 42], [37, 41, 43, 39], [0, 18, 27, 53], [3, 21, 30, 50], [6, 24, 33, 47]],
    B: [[45, 47, 53, 51], [46, 50, 52, 48], [2, 36, 33, 17], [1, 39, 34, 14], [0, 42, 35, 11]]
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
    recordsFilters: $('recordsFilters'), recordsSortBtn: $('recordsSortBtn'), recordsCsvBtn: $('recordsCsvBtn'),
    recordsGrid: $('recordsGrid'), recordsEmpty: $('recordsEmpty'), recordsMoreBtn: $('recordsMoreBtn'),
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
    reviewTargetLabel: $('reviewTargetLabel'), reviewTargetRate: $('reviewTargetRate'), reviewTargetFill: $('reviewTargetFill'),
    reviewHistogram: $('reviewHistogram'), reviewMedian: $('reviewMedian'), reviewStddev: $('reviewStddev'),
    reviewSpread: $('reviewSpread'), reviewStreak: $('reviewStreak'), reviewPbBreaks: $('reviewPbBreaks'),
    reviewCleanRate: $('reviewCleanRate'), reviewInsightsList: $('reviewInsightsList'), reviewTagStats: $('reviewTagStats'),
    reviewHeatmap: $('reviewHeatmap'), reviewHeatmapInfo: $('reviewHeatmapInfo'),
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
    recordGroup: $('recordGroup'), recordAo5: $('recordAo5'),
    recordAo5Detail: $('recordAo5Detail'), recordDelete: $('recordDelete'),
    recordOk: $('recordOk'), recordPlus: $('recordPlus'), recordDnf: $('recordDnf'), recordFeedback: $('recordFeedback'),
    recordSplitsSection: $('recordSplitsSection'), recordSplitsBar: $('recordSplitsBar'), recordSplitsList: $('recordSplitsList'),
    solverSrc: $('solver-src')
  };

  var state = 'BOOT';
  var currentView = 'timer';
  var formulaPractice = null;
  var records = [];
  var allRecords = [];
  var groups = [];
  var currentGroupId = window.StarCubeStore.defaultGroupId;
  var editingGroup = null;
  var deletingGroupId = null;
  var deleteGroupFocus = null;
  var activeMobileSheet = null;
  var netPreviewOpen = false;
  var netPreviewMode = '2d';
  var netPreviewScene = null;
  var timerMoreOpen = false;
  var manualScrambleOpen = false;
  var manualRecordOpen = false;
  var scrambleHistory = [];
  var scrambleHistoryIdx = -1;
  var reviewAnalysis = null;
  var recordCrossAnalyzedUid = null;
  var checkingUpdate = false;
  var downloadingUpdate = false;
  var pendingUpdateUrl = '';
  var pendingReleaseHtmlUrl = '';
  var pendingUpdateAssetName = '';
  var pendingUpdateIsApk = false;
  var pendingUpdateLabel = '';
  var currentAppVersion = '';
  var groupsVersion = -1;
  var settings = {
    scrambleSubset: 'full',
    inspection: true,
    inspectionSound: false,
    soundStyle: 'competition',
    pbSound: false,
    paceCue: false,
    dailyGoal: 20,
    reviewRange: '50',
    theme: 'light',
    cubeSkin: 'classic',
    holdMs: 300,
    precision: 3,
    hideTimer: false,
    haptics: true,
    keepScreenOn: true,
    showNet: true,
    padGestures: true,
    twoHandStart: false,
    cfopSplits: false,
    reviewTargetSec: null,
    reviewShowAo12: false,
    reviewShowTarget: false
  };
  var VALID_HOLD_MS = [0, 200, 300, 500];
  var recordsFilter = 'all';
  var recordsSort = 'latest';
  var recordsPageLimit = 60;
  var pbCelebrateTimer = 0;
  var confettiRaf = 0;
  var toastLeaveTimer = 0;
  var toastHideTimer = 0;
  var backup = null;
  function showAudioStatus(status) {
    el.soundFeedback.textContent = status.message || '试听不影响开关状态';
    [el.soundPreview, el.pacePreview, el.pbPreview].forEach(function (button) {
      button.setAttribute('aria-busy', String(status.state === 'loading'));
    });
  }
  var audio = window.StarCubeAudio.create({ AudioContext: window.AudioContext || window.webkitAudioContext, onStatus: showAudioStatus });
  var nextId = 1;
  var memoryMode = false;
  var historyOpen = window.innerWidth >= 720;
  var store = null;
  var dataNotice = '';
  var dataVersion = 0;
  var statsVersion = -1;
  var historyVersion = -1;
  var historyDataVersion = -1;
  var historyScopeKey = null;
  var historyDateKey = null;
  var historyEntries = [];
  var historyDetailButtons = [];
  var recentVersion = -1;
  var recentDetailButtons = [];
  var historyLimit = 50;
  var netKey = undefined;
  var pendingStorageRefresh = false;
  var storageRefreshTimer = 0;
  var importing = false;
  var reviewOpen = true;
  var reviewLimit = 50;
  var reviewVersion = -1;
  var reviewTimeKey = null;
  var reviewRefreshTimer = 0;
  var coachCacheKey = null;
  var coachTimerOrigin = null;
  var coachFormulaOrigin = null;
  var coachCrossGroup = null;
  var reviewData = null;
  var reviewSelectedUid = null;
  var selectedRecordUid = null;
  var posterPreview = null;
  var selectedAverage = null;
  var averageVersion = -1;
  var detailTrail = [];
  var detailRootFocus = null;
  var detailRootView = null;
  var detailRootScroll = null;
  var undoDeletions = [];
  var undoMessage = '';

  var currentScramble = null;
  var scrambleUsed = false;
  var generating = false;
  var genFailed = false;
  var genTimer = 0;
  var requestSerial = 0;
  var pendingRequestId = null;
  var activeScramble = null;

  var engineMode = 'worker';
  var engineReady = false;
  var engineFallback = false;
  var engineDead = false;
  var solverSource = '';
  var worker = null;
  var blobUrl = '';
  var initTimer = 0;

  var press = null;
  var holdTimer = 0;
  var readyFrom = '';
  var pointerId = null;
  var pointerGesture = null;
  var swipe = null;
  var twoHand = { left: null, right: null, active: false, releaseTimer: 0 };
  var SWIPE_THRESHOLD_PX = 56;
  var SWIPE_AXIS_RATIO = 1.5;
  var TWO_HAND_RELEASE_MS = 160;
  var SWIPE_HINT_TEXT = { left: '← 删除最新成绩', right: '→ 切换 +2', up: '↑ 换一条打乱', down: '↓ 切换 DNF' };
  var touchContacts = new Set();
  var touchGestureBlocked = false;
  var groupPointerSelection = false;
  var inspectStart = 0;
  var inspectionRaf = 0;
  var runStart = 0;
  var runPenalty = 'ok';
  var usedScramble = '';
  var runSplitsActive = false;
  var runSplitMarks = null;
  var runLastSplitAt = 0;
  var SPLIT_DEBOUNCE_MS = 180;
  var recordSplitsRenderedUid = null;
  var runRaf = 0;

  function normalizeCubeSkin(value) {
    return typeof value === 'string' && CUBE_SKINS.includes(value) ? value : 'classic';
  }

  function applyCubeSkin(skin) {
    var normalized = normalizeCubeSkin(skin);
    settings.cubeSkin = normalized;
    if (document.documentElement && document.documentElement.dataset) {
      document.documentElement.dataset.cubeSkin = normalized;
    }
    if (el.netPreviewSkinSelect) el.netPreviewSkinSelect.value = normalized;
    if (formulaPractice && typeof formulaPractice.syncSkin === 'function') {
      formulaPractice.syncSkin(normalized);
    }
  }

  function normalizeTheme(value) {
    return typeof value === 'string' && THEMES.includes(value) ? value : 'light';
  }

  function applyTheme(theme) {
    var normalized = normalizeTheme(theme);
    settings.theme = normalized;
    var meta = THEME_META[normalized];
    var next = THEMES[(THEMES.indexOf(normalized) + 1) % THEMES.length];
    if (document.documentElement) {
      document.documentElement.dataset.theme = normalized;
      if (document.documentElement.style) document.documentElement.style.colorScheme = meta.colorScheme;
    }
    var colorSchemeMeta = el.metaColorScheme || (document.querySelector ? document.querySelector('meta[name="color-scheme"]') : null);
    if (colorSchemeMeta) colorSchemeMeta.setAttribute('content', meta.colorScheme);
    var themeColorMeta = el.metaThemeColor || (document.querySelector ? document.querySelector('meta[name="theme-color"]') : null);
    if (themeColorMeta) themeColorMeta.setAttribute('content', meta.themeColor);
    if (el.themeToggle) {
      el.themeToggle.dataset.theme = normalized;
      el.themeToggle.setAttribute('aria-label', '切换主题，当前：' + meta.label + '，点击切换为' + THEME_META[next].label);
      el.themeToggle.title = '当前主题：' + meta.label + '（点击切换为' + THEME_META[next].label + '）';
    }
    if (el.themeLabel) el.themeLabel.textContent = meta.shortLabel;
    var nativeBridge = typeof window !== 'undefined' && window.StarCubeNative;
    if (nativeBridge && typeof nativeBridge.setTheme === 'function') {
      try { nativeBridge.setTheme(meta.themeColor, meta.colorScheme === 'dark'); } catch (err) {}
    }
  }

  function clearToastTimers() {
    if (toastLeaveTimer) { clearTimeout(toastLeaveTimer); toastLeaveTimer = 0; }
    if (toastHideTimer) { clearTimeout(toastHideTimer); toastHideTimer = 0; }
  }

  function hideToast() {
    clearToastTimers();
    if (!el.toast) return;
    el.toast.classList.remove('is-leaving');
    el.toast.hidden = true;
    el.toast.textContent = '';
  }

  function showToast(message, variant) {
    if (!el.toast || !message) return;
    var duration = variant === 'subset' ? 1200 : TOAST_MS;
    el.toast.classList.toggle('is-subset', variant === 'subset');
    clearToastTimers();
    el.toast.classList.remove('is-leaving');
    el.toast.hidden = true;
    el.toast.textContent = String(message);
    if (typeof el.toast.offsetWidth === 'number') void el.toast.offsetWidth;
    el.toast.hidden = false;
    toastLeaveTimer = setTimeout(function () {
      toastLeaveTimer = 0;
      if (el.toast && !el.toast.hidden) el.toast.classList.add('is-leaving');
    }, Math.max(0, duration - TOAST_LEAVE_MS));
    toastHideTimer = setTimeout(function () {
      toastHideTimer = 0;
      hideToast();
    }, duration);
  }

  function loadData() {
    var storage = null;
    try {
      storage = window.localStorage;
      var settingsRaw = storage.getItem(SETTINGS_KEY);
      var parsedSettings = settingsRaw ? JSON.parse(settingsRaw) : null;
      if (parsedSettings && typeof parsedSettings.scrambleSubset === 'string' &&
          Object.prototype.hasOwnProperty.call(SCRAMBLE_SUBSETS, parsedSettings.scrambleSubset)) {
        settings.scrambleSubset = parsedSettings.scrambleSubset;
      }
      if (parsedSettings && typeof parsedSettings.inspection === 'boolean') settings.inspection = parsedSettings.inspection;
      if (parsedSettings && typeof parsedSettings.inspectionSound === 'boolean') settings.inspectionSound = parsedSettings.inspectionSound;
      if (parsedSettings && parsedSettings.soundStyle === 'wood') settings.soundStyle = 'wood';
      if (parsedSettings && typeof parsedSettings.pbSound === 'boolean') settings.pbSound = parsedSettings.pbSound;
      if (parsedSettings && typeof parsedSettings.paceCue === 'boolean') settings.paceCue = parsedSettings.paceCue;
      if (parsedSettings && Number.isInteger(parsedSettings.dailyGoal) && parsedSettings.dailyGoal >= 1 && parsedSettings.dailyGoal <= 999) {
        settings.dailyGoal = parsedSettings.dailyGoal;
      }
      var blind = parsedSettings && parsedSettings.coachCross;
      if (blind && blind.day === localDayKey(Date.now()) && blind.counts && typeof blind.counts === 'object') {
        settings.coachCross = { day: blind.day, counts: Object.create(null) };
        Object.keys(blind.counts).forEach(function (id) {
          var n = blind.counts[id];
          if (Number.isInteger(n) && n > 0 && n <= 5) settings.coachCross.counts[id] = n;
        });
      }
      if (parsedSettings && VALID_REVIEW_RANGES.includes(parsedSettings.reviewRange)) settings.reviewRange = parsedSettings.reviewRange;
      if (parsedSettings && VALID_HOLD_MS.includes(parsedSettings.holdMs)) settings.holdMs = parsedSettings.holdMs;
      if (parsedSettings && (parsedSettings.precision === 2 || parsedSettings.precision === 3)) settings.precision = parsedSettings.precision;
      if (parsedSettings && typeof parsedSettings.hideTimer === 'boolean') settings.hideTimer = parsedSettings.hideTimer;
      if (parsedSettings && typeof parsedSettings.haptics === 'boolean') settings.haptics = parsedSettings.haptics;
      if (parsedSettings && typeof parsedSettings.padGestures === 'boolean') settings.padGestures = parsedSettings.padGestures;
      if (parsedSettings && typeof parsedSettings.twoHandStart === 'boolean') settings.twoHandStart = parsedSettings.twoHandStart;
      if (parsedSettings && typeof parsedSettings.cfopSplits === 'boolean') settings.cfopSplits = parsedSettings.cfopSplits;
      if (parsedSettings && typeof parsedSettings.keepScreenOn === 'boolean') settings.keepScreenOn = parsedSettings.keepScreenOn;
      if (parsedSettings && typeof parsedSettings.showNet === 'boolean') settings.showNet = parsedSettings.showNet;
      if (parsedSettings && typeof parsedSettings.reviewTargetSec === 'number' && isFinite(parsedSettings.reviewTargetSec) && parsedSettings.reviewTargetSec > 0) {
        settings.reviewTargetSec = parsedSettings.reviewTargetSec;
      }
      if (parsedSettings && typeof parsedSettings.reviewShowAo12 === 'boolean') settings.reviewShowAo12 = parsedSettings.reviewShowAo12;
      if (parsedSettings && typeof parsedSettings.reviewShowTarget === 'boolean') settings.reviewShowTarget = parsedSettings.reviewShowTarget;
      settings.theme = normalizeTheme(parsedSettings && parsedSettings.theme);
      settings.cubeSkin = normalizeCubeSkin(parsedSettings && parsedSettings.cubeSkin);
    } catch (err) {
      settings.theme = 'light';
      settings.cubeSkin = 'classic';
      console.warn('设置读取失败，使用默认设置', err);
    }
    applyTheme(settings.theme);
    applyCubeSkin(settings.cubeSkin);
    var initBridge = getNativeBridge();
    if (initBridge && typeof initBridge.setKeepScreenOn === 'function') {
      try { initBridge.setKeepScreenOn(settings.keepScreenOn); } catch (err) {}
    }
    store = window.StarCubeStore.create({ storage: storage });
    reviewLimit = settings.reviewRange === '100' ? 100 : settings.reviewRange === '50' ? 50 : settings.reviewRange;
    el.reviewRange.value = String(reviewLimit);
    backup = window.StarCubeBackup.create({ storage: storage, threshold: 100 });
    audio.setEnabled(settings.inspectionSound);
    if (settings.soundStyle !== 'competition') audio.setStyle(settings.soundStyle);
    showAudioStatus(audio.getStatus());
    try { currentGroupId = window.sessionStorage.getItem(SELECTION_KEY) || currentGroupId; } catch (err) {}
    readStore();
    el.groupForm.hidden = true;
  }

  function dataChanged() {
    dataVersion++;
    if (backup) backup.observe(allRecords, groups, store.formulaStudy.load(), store.formulaTrainer.load());
    records = allRecords.filter(function (record) { return record.groupId === currentGroupId; });
    historyLimit = Math.max(50, historyLimit);
    nextId = allRecords.reduce(function (max, record) {
      return Math.max(max, record.id);
    }, 0) + 1;
    if (!Number.isSafeInteger(nextId)) {
      var ids = new Set(allRecords.map(function (record) { return record.id; }));
      nextId = 1;
      while (ids.has(nextId)) nextId++;
    }
  }

  function readStore() {
    var previousGroupId = currentGroupId;
    var loaded = store.load();
    allRecords = loaded.records;
    groups = loaded.groups;
    var groupIds = new Set(groups.map(function (group) { return group.id; }));
    if (!groupIds.has(currentGroupId)) {
      currentGroupId = window.StarCubeStore.defaultGroupId;
      try { window.sessionStorage.setItem(SELECTION_KEY, currentGroupId); } catch (err) {}
    }
    if (currentGroupId !== previousGroupId) {
      historyLimit = 50;
      reviewSelectedUid = null;
      if (el.historyBody) el.historyBody.scrollTop = 0;
    }
    if (editingGroup && !groupIds.has(editingGroup)) {
      editingGroup = null;
      el.groupForm.hidden = true;
    }
    if (deletingGroupId && !groupIds.has(deletingGroupId)) {
      deletingGroupId = null;
      deleteGroupFocus = null;
      if (el.groupDeleteDialog && el.groupDeleteDialog.open) el.groupDeleteDialog.close();
      el.feedback.textContent = '该训练已在另一页面删除，已切回默认训练。';
    }
    var hadUndo = undoDeletions.length;
    undoDeletions = undoDeletions.filter(function (entry) {
      return entry.record.groupId === window.StarCubeStore.defaultGroupId || groupIds.has(entry.record.groupId);
    });
    if (hadUndo && !undoDeletions.length) undoMessage = '';
    memoryMode = !loaded.writable;
    dataNotice = loaded.notice || '';
    pendingStorageRefresh = false;
    dataChanged();
  }

  function saveRecord(record) {
    if (!record.uid) {
      record.uid = window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() :
        'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    }
    if (!memoryMode) {
      try { store.put(record); readStore(); return; }
      catch (err) {
        if (err.code === 'RECORD_DELETED') {
          readStore();
          el.feedback.textContent = '该成绩已在另一页面删除，列表已更新。';
          return;
        }
        setMemoryMode('记录写入失败');
      }
    }
    var index = allRecords.findIndex(function (item) { return item.uid === record.uid; });
    if (index < 0) allRecords.push(record); else allRecords[index] = record;
    allRecords.sort(window.StarCubeStore.compareRecords);
    dataChanged();
  }

  function persistSettings() {
    if (memoryMode) return;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (err) {
      setMemoryMode('设置写入失败');
    }
  }

  function setMemoryMode(reason) {
    if (!memoryMode) console.warn('浏览器存储不可用，切换到内存模式：' + reason);
    memoryMode = true;
    dataNotice = reason + '；请导出备份，避免关闭页面后丢失本次成绩。';
  }

  function latestRecord() {
    return records.length ? records[records.length - 1] : null;
  }

  function canStart() {
    if (currentView !== 'timer' || importing || editingGroup !== null || activeMobileSheet || detailsOpen() || el.scrambleSubsetDialog.open) return false;
    if (state !== 'IDLE' && state !== 'STOPPED') return false;
    if (engineDead) return true;
    if (!engineReady || generating || genFailed) return false;
    if (!currentScramble || scrambleUsed) return false;
    return true;
  }

  function setTimer(text, color, empty) {
    el.timer.textContent = text;
    el.timer.style.color = color;
    el.timer.classList.toggle('is-empty', !!empty);
  }

  function render() {
    if (pendingStorageRefresh && !press && !activeScramble && state !== 'RUNNING' && !memoryMode) readStore();
    renderViews();
    renderStatus();
    renderScramblePanel();
    renderTimerAndPad();
    renderStats();
    renderHistory();
    renderRecent();
    renderActions();
    renderControls();
    renderGroups();
    renderReview();
    renderRecordsView();
    renderRecordDialog();
    renderAverageDialog();
    renderBackup();
    renderUndo();
    el.storageBanner.textContent = (memoryMode ? '成绩不会被保存：' : '') + dataNotice;
    el.storageBanner.hidden = !memoryMode && !dataNotice;
  }

  var VIEW_ORDER = ['timer', 'records', 'review', 'formulas'];

  function syncNavIndicator() {
    if (!el.navIndicator) return;
    var activeBtn = currentView === 'timer' ? el.navTimer
      : currentView === 'records' ? el.navRecords
      : currentView === 'review' ? el.navReview
      : el.navFormulas;
    var nav = el.navIndicator.parentNode;
    if (!activeBtn || activeBtn.hidden || !activeBtn.offsetWidth || !nav) return;
    el.navIndicator.style.width = activeBtn.offsetWidth + 'px';
    el.navIndicator.style.transform = 'translateX(' + activeBtn.offsetLeft + 'px)';
    if (nav.classList) nav.classList.add('has-indicator');
  }

  function renderViews() {
    el.app.dataset.view = currentView;
    el.timerView.hidden = currentView !== 'timer';
    if (el.recordsView) el.recordsView.hidden = currentView !== 'records';
    el.reviewView.hidden = currentView !== 'review';
    el.navTimer.setAttribute('aria-pressed', String(currentView === 'timer'));
    if (el.navRecords) el.navRecords.setAttribute('aria-pressed', String(currentView === 'records'));
    el.navReview.setAttribute('aria-pressed', String(currentView === 'review'));
    el.formulasView.hidden = currentView !== 'formulas';
    el.navFormulas.setAttribute('aria-pressed', String(currentView === 'formulas'));
    syncNavIndicator();
  }

  function copyPlainText(text, toastMsg) {
    var normalized = normalizeScrambleText(text);
    if (!normalized) return;
    function ok() { showToast(toastMsg || '已复制'); }
    function fail() { showToast('不支持自动复制，请手动选中复制'); }
    var clipboard = typeof navigator !== 'undefined' && navigator && navigator.clipboard;
    if (clipboard && typeof clipboard.writeText === 'function') {
      try {
        Promise.resolve(clipboard.writeText(normalized)).then(ok, function () {
          if (fallbackCopyText(normalized, document.body)) ok(); else fail();
        });
        return;
      } catch (err) {}
    }
    if (fallbackCopyText(normalized, document.body)) ok(); else fail();
  }

  function ensureFormulaPractice() {
    if (formulaPractice) return formulaPractice;
    if (!window.StarCubeFormulas || !el.formulasView) return null;
    formulaPractice = window.StarCubeFormulas.create(el.formulasView, {
      study: store.formulaStudy,
      trainer: store.formulaTrainer,
      onCoachCrossReveal: function () {
        if (!coachCrossGroup || currentView !== 'formulas') return;
        var today = localDayKey(Date.now());
        if (!settings.coachCross || settings.coachCross.day !== today) {
          settings.coachCross = { day: today, counts: Object.create(null) };
        }
        var counts = settings.coachCross.counts;
        counts[coachCrossGroup] = Math.min(5, (counts[coachCrossGroup] || 0) + 1);
        coachCacheKey = null;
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
        coachCacheKey = null;
        backup.observe(allRecords, groups, store.formulaStudy.load(), store.formulaTrainer.load());
        renderBackup();
      },
      onStudyChange: function (message) {
        coachCacheKey = null;
        backup.observe(allRecords, groups, store.formulaStudy.load(), store.formulaTrainer.load());
        renderBackup();
        showToast(message);
      },
      getCurrentScramble: function () {
        var pid = currentPuzzleId();
        if (pid !== '333' && pid !== '333oh') return '';
        return currentCopyableScramble();
      },
      getCubeSkin: function () { return settings.cubeSkin; },
      onCubeSkinChange: function (skin) {
        applyCubeSkin(skin);
        persistSettings();
        render();
        showToast('已切换 3D 魔方皮肤：' + CUBE_SKIN_LABELS[settings.cubeSkin]);
      },
      copyText: copyPlainText,
      haptic: triggerNativeHaptic
    });
    return formulaPractice;
  }

  function openCrossInFormulas(scrambleText) {
    if (el.navFormulas.hidden || !window.StarCubeFormulas) return;
    if (selectedRecordUid || selectedAverage !== null) {
      selectedRecordUid = null;
      selectedAverage = null;
      detailTrail = [];
      detailRootFocus = null;
      detailRootView = null;
      detailRootScroll = null;
      if (el.recordDialog && el.recordDialog.open) el.recordDialog.close();
      if (el.averageDialog && el.averageDialog.open) el.averageDialog.close();
    }
    switchView('formulas');
    var fp = ensureFormulaPractice();
    if (fp && typeof fp.openCross === 'function') fp.openCross(scrambleText || '');
  }

  function switchView(view) {
    if (!canChangeGroup() || editingGroup !== null || !VIEW_ORDER.includes(view)) return;
    if (view === 'formulas') {
      if (el.navFormulas.hidden || !window.StarCubeFormulas) return;
      ensureFormulaPractice();
    }
    closeTimerMoreMenu();
    closeMobileSheet();
    if (currentView !== view) {
      if (el.toast.classList.contains('is-subset')) hideToast();
      var prevIdx = VIEW_ORDER.indexOf(currentView);
      var nextIdx = VIEW_ORDER.indexOf(view);
      if (currentView === 'formulas') formulaPractice.pause();
      if (currentView === 'review') setCoachEditor(false);
      if (currentView === 'timer') coachTimerOrigin = null;
      currentView = view;
      if (view === 'records') recordsPageLimit = 60;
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
    if (event && event.detail > 0 && !activeMobileSheet && currentView === 'timer' && canChangeGroup() && editingGroup === null) {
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
    } else if (engineDead) {
      text = '打乱不可用';
      tone = 'warn';
    } else if (!engineReady) {
      text = '初始化中…';
    } else if (generating) {
      text = '生成中…';
    } else if (genFailed) {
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

  function normalizeScrambleText(text) {
    var cleaned = String(text || '').replace(/\s+/g, ' ').trim();
    if (!cleaned || cleaned === '—') return '';
    return cleaned;
  }

  function computeFacelets(algorithm) {
    var cleaned = normalizeScrambleText(algorithm);
    if (!cleaned) return null;
    var moves = cleaned.split(' ');
    var stickers = SOLVED_FACELETS.split('');
    for (var i = 0; i < moves.length; i++) {
      var move = moves[i];
      if (!ALG_RE.test(move)) return null;
      var turns = move.charAt(1) === '2' ? 2 : move.charAt(1) === "'" ? 3 : 1;
      var cycles = MOVE_CYCLES[move.charAt(0)];
      for (var t = 0; t < turns; t++) {
        for (var c = 0; c < cycles.length; c++) {
          var cycle = cycles[c];
          var last = stickers[cycle[3]];
          stickers[cycle[3]] = stickers[cycle[2]];
          stickers[cycle[2]] = stickers[cycle[1]];
          stickers[cycle[1]] = stickers[cycle[0]];
          stickers[cycle[0]] = last;
        }
      }
    }
    return stickers.join('');
  }

  function currentCopyableScramble() {
    if (activeScramble) return normalizeScrambleText(activeScramble.algorithm);
    if (generating || genFailed || !currentScramble) return '';
    return normalizeScrambleText(currentScramble.algorithm);
  }

  function fallbackCopyText(text, container) {
    if (typeof document.execCommand !== 'function' || typeof document.createElement !== 'function') return false;
    var host = container && container.isConnected ? container : document.body;
    if (!host || typeof host.appendChild !== 'function') return false;
    var active = document.activeElement;
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-9999px';
    area.style.left = '-9999px';
    area.style.opacity = '0';
    host.appendChild(area);
    var copied = false;
    try {
      if (typeof area.focus === 'function') area.focus({ preventScroll: true });
      if (typeof area.select === 'function') area.select();
      if (typeof area.setSelectionRange === 'function') area.setSelectionRange(0, text.length);
      copied = !!document.execCommand('copy');
    } catch (err) {
      copied = false;
    } finally {
      area.remove();
      if (active && active.isConnected && typeof active.focus === 'function') {
        try { active.focus({ preventScroll: true }); } catch (err) {}
      }
    }
    return copied;
  }

  function copyScramble(text, options) {
    options = options || {};
    var normalized = normalizeScrambleText(text);
    if (!normalized) return;
    var inDialog = !!options.inDialog;
    function onSuccess() {
      if (inDialog && selectedRecordUid) el.recordFeedback.textContent = '已复制打乱公式。';
      else el.feedback.textContent = '已复制打乱公式。';
      showToast('已复制打乱');
    }
    function onFailure() {
      var message = '当前浏览器不支持自动复制，请手动选中上方打乱公式复制。';
      if (inDialog && selectedRecordUid) el.recordFeedback.textContent = message;
      else el.feedback.textContent = message;
      showToast('不支持自动复制，请手动选中复制');
    }
    var clipboard = typeof navigator !== 'undefined' && navigator && navigator.clipboard;
    if (clipboard && typeof clipboard.writeText === 'function') {
      try {
        Promise.resolve(clipboard.writeText(normalized)).then(onSuccess, function () {
          if (fallbackCopyText(normalized, inDialog ? el.recordDialog : document.body)) onSuccess();
          else onFailure();
        });
        return;
      } catch (err) {
        // 同步异常时继续走降级逻辑
      }
    }
    if (fallbackCopyText(normalized, inDialog ? el.recordDialog : document.body)) onSuccess();
    else onFailure();
  }

  var Puzzles = window.StarCubePuzzles || null;

  function currentPuzzleId() {
    var selected = groups.find(function (group) { return group.id === currentGroupId; });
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
    return currentView === 'timer' && supportsSubsets(currentPuzzleId()) && engineReady && !engineDead &&
      !press && !activeScramble && !importing && !detailsOpen() && editingGroup === null &&
      (state === 'IDLE' || state === 'STOPPED' || state === 'BOOT');
  }

  function closeSubsetDialog() {
    if (el.scrambleSubsetDialog.open) el.scrambleSubsetDialog.close();
  }

  function selectScrambleSubset(key) {
    if (key === settings.scrambleSubset && !(currentScramble && currentScramble.source) && !genFailed) return;
    settings.scrambleSubset = key;
    persistSettings();
    resetScrambleSequence();
    requestScramble(true);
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
      if (!canSelectSubset() || dialog.open || netPreviewOpen) return;
      closeTimerMoreMenu();
      closeMobileSheet();
      el.scrambleSubsetOptions.querySelectorAll('button').forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(btn.dataset.subset === settings.scrambleSubset));
      });
      dialog.showModal();
    });
    el.scrambleSubsetClose.addEventListener('click', closeSubsetDialog);
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) closeSubsetDialog();
    });
    attachPullToDismiss(dialog, {
      isOpen: function () { return dialog.open; },
      onDismiss: closeSubsetDialog,
      headerSelector: '.record-heading'
    });
  }

  function renderScramblePanel() {
    var puzzle = currentPuzzle();
    var subsetBtn = el.scrambleSubsetBtn;
    subsetBtn.hidden = !supportsSubsets(puzzle.id);
    subsetBtn.disabled = !canSelectSubset();
    if (subsetBtn.disabled) closeSubsetDialog();
    var source = !generating && !genFailed && currentScramble && currentScramble.source;
    subsetBtn.textContent = source || SCRAMBLE_SUBSETS[settings.scrambleSubset].label;
    subsetBtn.classList.toggle('is-special', !source && settings.scrambleSubset !== 'full');
    var text = '—';
    var message = false;
    var hint = '';
    var showRetry = false;
    var facelets = null;
    var puzzleForNet = puzzle.id;

    if (activeScramble) {
      text = activeScramble.algorithm;
      facelets = activeScramble.facelets;
      puzzleForNet = activeScramble.puzzle || puzzle.id;
      hint = '本次打乱 · 已固定';
    } else if (generating) {
      text = '生成中…';
      message = true;
      hint = '随机状态打乱生成中';
    } else if (genFailed) {
      text = '生成失败';
      message = true;
      hint = isTouchOnlyUi() ? '打乱未就绪，点击重试' : '打乱未就绪，按 N 或点击重试';
      showRetry = true;
    } else if (currentScramble) {
      text = currentScramble.algorithm;
      facelets = currentScramble.facelets;
      puzzleForNet = currentScramble.puzzle || puzzle.id;
      var isRandomState = puzzle.scrambleMode === 'random-state' || puzzle.usesWorker;
      hint = (source || (isRandomState ? '随机状态' : puzzle.name)) + ' · ' + currentScramble.algorithm.split(' ').length + ' 步';
    } else if (engineDead && puzzle.usesWorker) {
      text = '打乱不可用';
      message = true;
      hint = '仍可计时，记录中打乱显示 —';
    } else if ((!engineReady || state === 'BOOT') && puzzle.usesWorker) {
      text = '打乱引擎初始化中…';
      message = true;
      hint = engineFallback ? '主线程初始化，可能卡顿数秒' : '首次初始化约需数秒';
    }

    if (el.scramblePuzzleLabel) el.scramblePuzzleLabel.textContent = puzzle.name.replace('×', ' × ');
    el.scrambleText.textContent = text;
    el.scrambleText.classList.toggle('is-message', message);
    el.scrambleHint.textContent = hint;
    if (el.scrambleHintWrap) {
      el.scrambleHintWrap.dataset.important = String(showRetry || !!source || (engineDead && puzzle.usesWorker));
    }
    el.retryBtn.hidden = !showRetry;
    el.copyScrambleBtn.disabled = !currentCopyableScramble() || !!press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY';
    var canNew = !press && !activeScramble && !generating && (state === 'IDLE' || state === 'STOPPED') &&
      (!puzzle.usesWorker || (engineReady && !engineDead));
    el.newScrambleBtn.disabled = !canNew;
    if (el.netPreviewTrigger) {
      el.netPreviewTrigger.hidden = !settings.showNet;
      el.netPreviewTrigger.disabled = !facelets || !!press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY';
    }
    renderNet(facelets, puzzleForNet);
  }

  function buildNetSvg(facelets, puzzleId) {
    var pid = puzzleId || currentPuzzleId();
    if (Puzzles && pid !== '333' && pid !== '333oh') {
      return Puzzles.buildNetSvg(document, facelets, pid);
    }
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + NET_W + ' ' + NET_H);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.setAttribute('focusable', 'false');

    var valid = typeof facelets === 'string' && /^[URFDLB]{54}$/.test(facelets);
    for (var f = 0; f < FACE_ORDER.length; f++) {
      var face = FACE_ORDER[f];
      var pos = NET_FACE_POS[face];
      var segment = valid ? facelets.slice(f * 9, f * 9 + 9) : null;
      for (var i = 0; i < 9; i++) {
        var col = i % 3;
        var row = Math.floor(i / 3);
        var rect = document.createElementNS(SVG_NS, 'rect');
        var x = (pos[0] + col) * (CELL + GAP);
        var y = (pos[1] + row) * (CELL + GAP);
        rect.setAttribute('x', String(x));
        rect.setAttribute('y', String(y));
        rect.setAttribute('width', String(CELL));
        rect.setAttribute('height', String(CELL));
        rect.setAttribute('rx', '1');
        rect.setAttribute('ry', '1');
        rect.setAttribute('fill', valid ? SOLVED_COLORS[segment.charAt(i)] : 'var(--line-soft)');
        svg.appendChild(rect);
      }
    }
    return svg;
  }

  function renderNet(facelets, puzzleId) {
    var pid = puzzleId || currentPuzzleId();
    var cacheKey = pid + ':' + String(facelets || '');
    if (cacheKey === netKey) return;
    netKey = cacheKey;
    el.net.replaceChildren(buildNetSvg(facelets, pid));
  }

  function resetSheetTransform(panel, backdrop) {
    if (panel) {
      if (panel.classList) panel.classList.remove('is-sheet-dragging', 'is-sheet-settling');
      if (panel.style) panel.style.transform = '';
    }
    if (backdrop && backdrop.style) backdrop.style.opacity = '';
  }

  function attachPullToDismiss(panel, options) {
    if (!panel || typeof panel.addEventListener !== 'function') return;
    var drag = null;
    var settleTimer = 0;

    function clearSettle() {
      if (settleTimer) {
        clearTimeout(settleTimer);
        settleTimer = 0;
      }
      if (panel.classList) panel.classList.remove('is-sheet-settling');
    }

    function computeVelocity(samples, now) {
      if (!samples || samples.length < 2) return 0;
      var last = samples[samples.length - 1];
      var i = samples.length - 2;
      while (i > 0 && last[0] - samples[i][0] < 100) i--;
      var dt = last[0] - samples[i][0];
      if (dt <= 0) return 0;
      if (now - last[0] > 120) return 0;
      return (last[1] - samples[i][1]) / dt;
    }

    panel.addEventListener('pointerdown', function (event) {
      if (window.innerWidth > 720 || !options.isOpen()) return;
      if (drag || event.isPrimary === false || (event.pointerType === 'mouse' && event.button !== 0)) return;
      var target = event.target;
      if (target && target.closest && target.closest('#netPreview3dHost')) return;
      var header = options.headerSelector && panel.querySelector ? panel.querySelector(options.headerSelector) : null;
      var rect = panel.getBoundingClientRect ? panel.getBoundingClientRect() : null;
      var inTopEdge = !!(rect && (event.clientY - rect.top) <= 40);
      var inHeader = !!(header && target && (header === target || (header.contains && header.contains(target))));
      var fromHeader = inTopEdge || inHeader;
      if (fromHeader) {
        if (target && target.closest && target.closest('button, a, input, select, textarea')) return;
      } else {
        if (target && target.closest && target.closest('button, a, input, select, textarea, .formula-orbit')) return;
        if ((panel.scrollTop || 0) > 2) return;
      }
      clearSettle();
      var now = event.timeStamp || Date.now();
      drag = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        active: false,
        dy: 0,
        fromHeader: fromHeader,
        samples: [[now, event.clientY]]
      };
    });

    panel.addEventListener('pointermove', function (event) {
      if (!drag || drag.id !== event.pointerId) return;
      var dx = event.clientX - drag.startX;
      var dy = event.clientY - drag.startY;
      if (!drag.active) {
        if (Math.hypot(dx, dy) < 8) return;
        if (Math.abs(dx) >= Math.abs(dy) || (!drag.fromHeader && dy < 0)) {
          drag = null;
          return;
        }
        drag.active = true;
        if (panel.classList) {
          panel.classList.remove('is-sheet-settling');
          panel.classList.add('is-sheet-dragging');
        }
        try { if (panel.setPointerCapture) panel.setPointerCapture(event.pointerId); } catch (err) {}
      }
      if (event.cancelable) event.preventDefault();
      var events = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : null;
      var list = events && events.length ? events : [event];
      for (var i = 0; i < list.length; i++) {
        drag.samples.push([list[i].timeStamp || Date.now(), list[i].clientY]);
      }
      if (drag.samples.length > 10) drag.samples.splice(0, drag.samples.length - 10);
      drag.dy = dy;
      var offset = dy >= 0 ? dy : -24 * (1 - Math.exp(dy / 48));
      if (panel.style) panel.style.transform = 'translateY(' + offset.toFixed(1) + 'px)';
      if (options.backdrop && options.backdrop.style) {
        var h = Math.max(200, (panel.getBoundingClientRect && panel.getBoundingClientRect().height) || 320);
        var ratio = Math.min(0.85, Math.max(0, offset) / h);
        options.backdrop.style.opacity = String((1 - ratio).toFixed(2));
      }
    });

    function finishDrag(event, cancelled) {
      if (!drag || drag.id !== event.pointerId) return;
      var current = drag;
      drag = null;
      if (!current.active) return;
      var rect = panel.getBoundingClientRect ? panel.getBoundingClientRect() : null;
      var panelH = Math.max(200, (rect && rect.height) || 320);
      var velocity = computeVelocity(current.samples, event.timeStamp || Date.now());
      var shouldDismiss = !cancelled && (current.dy > Math.min(110, panelH * 0.28) || (current.dy > 24 && velocity > 0.55));
      if (shouldDismiss) {
        resetSheetTransform(panel, options.backdrop);
        triggerNativeHaptic('tap');
        options.onDismiss();
        return;
      }
      if (panel.classList) {
        panel.classList.remove('is-sheet-dragging');
        panel.classList.add('is-sheet-settling');
      }
      if (panel.style) panel.style.transform = 'translateY(0)';
      if (options.backdrop && options.backdrop.style) options.backdrop.style.opacity = '';
      settleTimer = setTimeout(function () {
        settleTimer = 0;
        resetSheetTransform(panel, options.backdrop);
      }, 250);
    }

    panel.addEventListener('pointerup', function (event) { finishDrag(event, false); });
    panel.addEventListener('pointercancel', function (event) { finishDrag(event, true); });
  }

  function openMobileSheet(kind) {
    if (kind !== 'groups' && kind !== 'settings') return;
    if (detailsOpen() || !!press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY') return;
    activeMobileSheet = kind;
    resetSheetTransform(el.trainingPanel, el.mobileSheetBackdrop);
    resetSheetTransform(el.settingsPanel, el.mobileSheetBackdrop);
    if (el.trainingPanel) el.trainingPanel.classList.toggle('is-sheet-open', kind === 'groups');
    if (el.settingsPanel) el.settingsPanel.classList.toggle('is-sheet-open', kind === 'settings');
    if (el.mobileSheetBackdrop) el.mobileSheetBackdrop.hidden = false;
    var closeButton = kind === 'groups' ? el.groupSheetClose : el.settingsSheetClose;
    closeButton.focus({ preventScroll: true });
    triggerNativeHaptic('tap');
  }

  function closeMobileSheet() {
    if (!activeMobileSheet) return;
    var opener = activeMobileSheet === 'groups' ? el.mobileGroupBtn : el.mobileSettingsBtn;
    activeMobileSheet = null;
    resetSheetTransform(el.trainingPanel, el.mobileSheetBackdrop);
    resetSheetTransform(el.settingsPanel, el.mobileSheetBackdrop);
    if (el.trainingPanel) el.trainingPanel.classList.remove('is-sheet-open');
    if (el.settingsPanel) el.settingsPanel.classList.remove('is-sheet-open');
    if (el.mobileSheetBackdrop) el.mobileSheetBackdrop.hidden = true;
    if (editingGroup !== null) closeGroupEditor();
    if (!opener.disabled) opener.focus({ preventScroll: true });
  }

  function canPreview3D() {
    if (!currentScramble || !currentScramble.algorithm) return false;
    var pid = currentScramble.puzzle || currentPuzzleId();
    return (pid === '333' || pid === '333oh') && !!window.StarCubeFormulas &&
      typeof window.StarCubeFormulas.createScene === 'function' && !!CrossSolver;
  }

  function renderNetPreviewStage() {
    if (!currentScramble) return;
    var pid = currentScramble.puzzle || currentPuzzleId();
    var allow3d = canPreview3D();
    if (!allow3d) netPreviewMode = '2d';
    if (el.netPreviewToolbar) el.netPreviewToolbar.hidden = !allow3d;
    if (el.netPreviewModeGroup && el.netPreviewModeGroup.querySelectorAll) {
      el.netPreviewModeGroup.querySelectorAll('button').forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(btn.getAttribute('data-preview-mode') === netPreviewMode));
      });
    }
    var is3d = allow3d && netPreviewMode === '3d';
    if (el.netPreview3dControls) el.netPreview3dControls.hidden = !is3d;
    if (el.netPreviewCanvas) {
      el.netPreviewCanvas.hidden = is3d;
      if (!is3d) el.netPreviewCanvas.replaceChildren(buildNetSvg(currentScramble.facelets, pid));
    }
    if (el.netPreview3dHost) el.netPreview3dHost.hidden = !is3d;
    if (el.netPreviewSkinSelect) el.netPreviewSkinSelect.value = settings.cubeSkin;
    if (el.netPreviewOrient) {
      el.netPreviewOrient.textContent = is3d
        ? '标准朝向：白顶（U）· 绿前（F） · 拖动旋转查看 3D 状态'
        : '标准朝向：白顶（U）· 绿前（F）';
    }
    if (is3d && el.netPreview3dHost) {
      var parsed = CrossSolver.parseScramble(currentScramble.algorithm);
      if (parsed.ok) {
        if (!netPreviewScene) {
          netPreviewScene = window.StarCubeFormulas.createScene(el.netPreview3dHost);
        }
        var colors = CrossSolver.applyTokens(CrossSolver.WCA_SOLVED, parsed.moves);
        netPreviewScene.show(colors, 'cubeColor');
      } else {
        netPreviewMode = '2d';
        renderNetPreviewStage();
      }
    }
  }

  function openNetPreview() {
    if (!el.netPreviewDialog || !currentScramble || !currentScramble.facelets) return;
    if (detailsOpen() || !!press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY') return;
    closeTimerMoreMenu();
    closeMobileSheet();
    netPreviewOpen = true;
    renderNetPreviewStage();
    if (el.netPreviewScramble) el.netPreviewScramble.textContent = currentScramble.algorithm || '';
    if (!el.netPreviewDialog.open && typeof el.netPreviewDialog.showModal === 'function') {
      el.netPreviewDialog.showModal();
    }
    if (el.netPreviewClose && typeof el.netPreviewClose.focus === 'function') {
      el.netPreviewClose.focus({ preventScroll: true });
    }
  }

  function closeNetPreview() {
    if (!netPreviewOpen && (!el.netPreviewDialog || !el.netPreviewDialog.open)) return;
    netPreviewOpen = false;
    netPreviewMode = '2d';
    if (el.netPreview3dHost) el.netPreview3dHost.hidden = true;
    if (el.netPreviewCanvas) el.netPreviewCanvas.hidden = false;
    if (el.netPreviewDialog && el.netPreviewDialog.open) el.netPreviewDialog.close();
    el.netPreviewTrigger.focus({ preventScroll: true });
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
    el.subStatus.textContent = '观察中' + mark + ' · ' + (twoHandEnabled() ? '双手按住左右拇指区' : holdDelayLabel());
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
    el.subStatus.textContent = (twoHandEnabled() ? '准备好了 · 双手同时抬起起表' : '准备好了 · 松开起表') +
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
    if (engineDead && puzzle.usesWorker) return '打乱不可用，仍可计时';
    if (generating) return (state === 'STOPPED' ? (memoryMode ? '已留在本页 · ' : '已保存 · ') : '') + '下一条打乱生成中…';
    if (genFailed) return touchOnly ? '打乱生成失败，点击重试' : '打乱生成失败，按 N 或点击重试';
    if (state === 'STOPPED') {
      return (memoryMode ? '已留在本页 · ' : '已保存 · ') + (settings.inspection ? (touchOnly ? '轻点进入观察' : '空格 / 轻点进入观察') : holdDelayLabel());
    }
    return settings.inspection ? (touchOnly ? '轻点进入 15 秒观察' : '空格 / 轻点进入 15 秒观察') : holdDelayLabel();
  }

  function renderTimerAndPad() {
    var latest = latestRecord();
    var holding = !!press && !press.suppressed && !press.ready;
    var focusing = holding || state === 'INSPECTING' || state === 'READY' || state === 'RUNNING';
    if (focusing && !el.toast.hidden && el.toast.classList.contains('is-subset')) hideToast();
    if (el.app && el.app.dataset) el.app.dataset.focus = focusing ? 'true' : 'false';
    if (el.app && el.app.dataset) el.app.dataset.twoHand = twoHandEnabled() ? 'true' : 'false';
    renderTwoHand();
    if (focusing && activeMobileSheet) closeMobileSheet();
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

    if (latest && records.length >= 2 && latest.penalty !== 'dnf' &&
        (state === 'IDLE' || state === 'STOPPED')) {
      var comparable = records.filter(function (item) { return item.subset === latest.subset; });
      var pb = comparable.length > 1 && Stats.personalBest(comparable);
      if (pb && Stats.effectiveMs(latest) === pb.value) {
        el.pbBadge.textContent = latest.subset ? SCRAMBLE_SUBSETS[latest.subset].label + ' PB' : '本组 PB';
        el.pbBadge.hidden = false;
      }
    }
    el.subStatus.textContent = idleHintText();
    if (twoHandEnabled() && canStart()) {
      el.subStatus.textContent = (twoHand.left !== null || twoHand.right !== null)
        ? '另一只手按住对侧拇指区'
        : '双手同时按住左右拇指区';
    }
  }

  function setStatValue(node, value) {
    if (value === null) {
      node.textContent = '—';
      node.classList.remove('is-dnf');
      return;
    }
    if (value === 'DNF') {
      node.textContent = 'DNF';
      node.classList.add('is-dnf');
      return;
    }
    node.textContent = formatDisplayMs(value);
    node.classList.remove('is-dnf');
  }

  function renderStats() {
    if (statsVersion === dataVersion) return;
    statsVersion = dataVersion;
    setStatValue(el.ao5, Stats.aoN(records, 5));
    setStatValue(el.ao12, Stats.aoN(records, 12));
    setStatValue(el.ao50, Stats.aoN(records, 50));
    setStatValue(el.ao100, Stats.aoN(records, 100));
    setStatValue(el.avg, Stats.overallAverage(records));
    el.count.textContent = String(records.length);

    var pb = Stats.personalBest(records);
    if (pb) {
      el.pb.textContent = formatDisplayMs(pb.value) + (pb.record.penalty === '+2' ? '+' : '');
      el.pb.classList.remove('is-dnf');
    } else {
      el.pb.textContent = '—';
      el.pb.classList.remove('is-dnf');
    }
    setStatValue(el.bestAo5, Stats.bestAo5(records));
    var globalBest = Stats.personalBest(allRecords);
    setStatValue(el.globalPb, globalBest ? globalBest.value : null);
    var corePairs = [[el.coreAo5, el.ao5], [el.coreAo12, el.ao12], [el.corePb, el.pb],
      [el.coreCount, el.count], [el.coreGlobalPb, el.globalPb]];
    if (el.coreAo50) corePairs.push([el.coreAo50, el.ao50]);
    if (el.coreAo100) corePairs.push([el.coreAo100, el.ao100]);
    if (el.coreMean) corePairs.push([el.coreMean, el.avg]);
    corePairs.forEach(function (pair) {
      pair[0].textContent = pair[1].textContent;
      pair[0].classList.toggle('is-dnf', pair[1].textContent === 'DNF');
    });
  }

  function formatAt(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '—';
    function pad(value) { return String(value).padStart(2, '0'); }
    return pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' +
      pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  function syncHistoryExportControl() {
    var canExport = canChangeGroup() && editingGroup === null && historyEntries.length > 0;
    el.exportHistoryCsv.disabled = !canExport;
    el.exportHistoryCsv.title = historyEntries.length ?
      '导出当前训练当前筛选范围内的全部成绩（CSV）' : '当前筛选范围内没有可导出的成绩';
  }

  function renderHistory() {
    var now = Date.now();
    var range = dateReview() ? Review.dateRange(reviewLimit, now) : null;
    var scopeKey = range ? reviewLimit + ':' + Math.floor(now / 60000) + ':' + new Date(now).getTimezoneOffset() : 'all';
    if (historyDataVersion !== dataVersion || historyScopeKey !== scopeKey) {
      var filtered = Review.filterHistory(records, reviewLimit, now);
      range = filtered.range;
      var entries = filtered.entries;
      var dateKey = range ? range.dayKey + ':' + new Date(now).getTimezoneOffset() : null;
      if (historyDataVersion !== dataVersion || historyDateKey !== dateKey || entries.length !== historyEntries.length ||
          entries.some(function (entry, index) { return entry.index !== historyEntries[index].index || entry.record.uid !== historyEntries[index].record.uid; })) {
        historyVersion = -1;
      }
      historyEntries = entries;
      historyDataVersion = dataVersion;
      historyScopeKey = scopeKey;
      historyDateKey = dateKey;
    }
    var total = historyEntries.length;
    el.historyTitle.textContent = range ? range.currentLabel + '成绩' : '本组历史';
    el.historyCount.textContent = String(total);
    el.historyScopeBar.hidden = !range;
    el.historyScope.textContent = range ? '当前训练 · ' + reviewDateSpan(range.periodStart, range.periodEnd) : '';
    el.historyEmpty.hidden = total > 0;
    el.historyEmpty.textContent = range ? range.currentLabel + '还没有成绩，可切换范围或查看全部历史。' : '还没有记录';
    el.historyMore.hidden = !historyOpen || total <= historyLimit;
    el.historyMore.textContent = '再显示 50 条 · 已显示 ' + Math.min(historyLimit, total) + ' / ' + total;
    el.reviewHistory.hidden = !range;
    el.reviewHistory.textContent = range ? '查看' + range.currentLabel + '的成绩 · ' + total + ' 次 →' : '';
    el.historyAll.disabled = !canChangeGroup() || editingGroup !== null;
    syncHistoryExportControl();
    if (currentView !== 'review' || !historyOpen) {
      if (historyVersion !== -1) { el.historyList.replaceChildren(); historyDetailButtons = []; historyVersion = -1; }
      return;
    }
    if (historyVersion === dataVersion) return;
    historyVersion = dataVersion;
    var scrollTop = el.historyBody.scrollTop;
    var focusUid = historyDetailButtons.includes(document.activeElement) ? document.activeElement.getAttribute('data-record-uid') : null;
    var fragment = document.createDocumentFragment();
    historyDetailButtons = [];
    var previousDate = null;
    for (var j = total - 1; j >= Math.max(0, total - historyLimit); j--) {
      var entry = historyEntries[j], record = entry.record, i = entry.index;
      var item = document.createElement('li');
      item.className = 'history-item';
      if (range) {
        var date = reviewDate(Date.parse(record.at));
        if (date !== previousDate) {
          var heading = document.createElement('h3');
          heading.className = 'history-date';
          heading.textContent = date;
          item.appendChild(heading);
          previousDate = date;
        }
      }

      var top = document.createElement('div');
      top.className = 'history-top';

      var id = document.createElement('span');
      id.className = 'history-id';
      id.textContent = '#' + (i + 1);

      var result = document.createElement('button');
      result.type = 'button';
      result.className = 'history-result history-detail' + (record.penalty === 'dnf' ? ' is-dnf' : '');
      result.setAttribute('data-record-uid', record.uid);
      result.setAttribute('aria-label', '第 ' + (i + 1) + ' 次，' + Stats.formatResult(record) + '，查看详情与罚时');
      result.disabled = !canChangeGroup() || editingGroup !== null;
      historyDetailButtons.push(result);
      result.textContent = Stats.formatResult(record);

      top.appendChild(id);
      top.appendChild(result);
      if (i === records.length - 1) {
        var newest = document.createElement('span');
        newest.className = 'history-latest';
        newest.textContent = '最新';
        top.appendChild(newest);
      }
      if ((Array.isArray(record.tags) && record.tags.length) || record.note) {
        var noteMark = document.createElement('span');
        noteMark.className = 'history-note-mark';
        noteMark.textContent = (Array.isArray(record.tags) && record.tags.length) ? record.tags[0] : '笔记';
        top.appendChild(noteMark);
      }

      var at = document.createElement('span');
      at.className = 'history-at';
      at.textContent = range ? formatAt(record.at).slice(6) : formatAt(record.at);
      top.appendChild(at);

      var scramble = document.createElement('div');
      scramble.className = 'history-scramble';
      scramble.textContent = record.scramble || '—';

      item.appendChild(top);
      item.appendChild(scramble);
      fragment.appendChild(item);
    }
    el.historyList.replaceChildren(fragment);
    el.historyBody.scrollTop = scrollTop;
    if (focusUid) {
      var focus = historyDetailButtons.find(function (button) { return button.getAttribute('data-record-uid') === focusUid; });
      (focus || el.historyToggle).focus({ preventScroll: true });
    }
  }

  function renderRecent() {
    el.recentEmpty.hidden = records.length > 0;
    if (recentVersion === dataVersion) return;
    recentVersion = dataVersion;
    var fragment = document.createDocumentFragment();
    recentDetailButtons = [];
    for (var i = records.length - 1; i >= Math.max(0, records.length - 5); i--) {
      var record = records[i];
      var item = document.createElement('li');
      item.className = 'recent-item';
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'recent-result' + (record.penalty === 'dnf' ? ' is-dnf' : '');
      button.setAttribute('data-record-uid', record.uid);
      button.setAttribute('aria-label', '第 ' + (i + 1) + ' 次，' + Stats.formatResult(record) + '，查看详情与罚时');
      var number = document.createElement('span'); number.className = 'recent-number'; number.textContent = '#' + (i + 1);
      var value = document.createElement('span'); value.className = 'recent-value'; value.textContent = Stats.formatResult(record);
      var time = document.createElement('span'); time.className = 'recent-at'; time.textContent = formatAt(record.at);
      button.append(number, value, time);
      recentDetailButtons.push(button);
      item.appendChild(button);
      fragment.appendChild(item);
    }
    el.recentList.replaceChildren(fragment);
  }

  function renderActions() {
    var latest = latestRecord();
    var show = (state === 'STOPPED' || state === 'IDLE') && !press && !activeScramble && !importing && !!latest;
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
    var canToggle = canChangeGroup() && editingGroup === null;
    historyDetailButtons.forEach(function (button) { button.disabled = !canToggle; });
    recentDetailButtons.forEach(function (button) { button.disabled = !canToggle; });
    [el.navTimer, el.navRecords, el.navReview, el.navFormulas, el.recentReview].forEach(function (button) {
      if (!button) return;
      button.disabled = !canToggle;
      button.title = canToggle ? '' : '请先完成当前操作';
    });
    el.switchBtn.disabled = !canToggle;
    if (el.themeToggle) el.themeToggle.disabled = detailsOpen() || !!press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY';
    if (el.mobileGroupBtn) el.mobileGroupBtn.disabled = !canToggle;
    if (el.mobileSettingsBtn) el.mobileSettingsBtn.disabled = detailsOpen() || !!press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY';
    if (el.timerMoreBtn) el.timerMoreBtn.disabled = !canToggle;
    if (el.menuPrevScramble) el.menuPrevScramble.disabled = !canToggle || scrambleHistoryIdx <= 0;
    if (el.menuNextScramble) {
      var canNextMenu = canToggle && (scrambleHistoryIdx < scrambleHistory.length - 1 ||
        (!generating && (!currentPuzzle().usesWorker || (engineReady && !engineDead))));
      el.menuNextScramble.disabled = !canNextMenu;
    }
    if (el.menuManualScramble) el.menuManualScramble.disabled = !canToggle;
    if (el.menuAddRecord) el.menuAddRecord.disabled = !canToggle;
    el.soundToggle.disabled = !canToggle;
    el.soundToggle.setAttribute('aria-checked', String(settings.inspectionSound));
    el.soundPreview.disabled = !canToggle;
    [el.soundCompetition, el.soundWood, el.pbSoundToggle, el.pbPreview, el.pacePreview, el.paceTargetInput, el.paceToggle].forEach(function (control) {
      control.disabled = !canToggle;
    });
    el.soundCompetition.setAttribute('aria-pressed', String(settings.soundStyle === 'competition'));
    el.soundWood.setAttribute('aria-pressed', String(settings.soundStyle === 'wood'));
    el.pbSoundToggle.setAttribute('aria-checked', String(settings.pbSound));
    el.paceToggle.setAttribute('aria-checked', String(settings.paceCue));
    if (document.activeElement !== el.paceTargetInput) el.paceTargetInput.value = settings.reviewTargetSec === null ? '' : String(settings.reviewTargetSec);
    el.paceHint.textContent = settings.reviewTargetSec === null ? '先填目标秒数，计时到 50% 和 80% 时各响一声' :
      '计时到 ' + Number((settings.reviewTargetSec * 0.5).toFixed(2)) + ' 秒和 ' +
        Number((settings.reviewTargetSec * 0.8).toFixed(2)) + ' 秒时各响一声';
    [[el.coreAo5Detail, 5], [el.ao5Detail, 5], [el.coreAo12Detail, 12], [el.ao12Detail, 12]].forEach(function (pair) {
      pair[0].disabled = !canToggle || records.length < pair[1];
      pair[0].title = records.length < pair[1] ? '本组满 ' + pair[1] + ' 次后可查看明细' : '查看 Ao' + pair[1] + ' 计算明细';
    });
    [el.corePbDetail, el.pbDetail].forEach(function (button) { button.disabled = !canToggle || el.pb.textContent === '—'; });
    [el.coreGlobalPbDetail, el.globalPbDetail].forEach(function (button) { button.disabled = !canToggle || el.globalPb.textContent === '—'; });
    el.bestAo5Detail.disabled = !canToggle || el.bestAo5.textContent === '—';
    el.switchBtn.title = canToggle ? '切换 15 秒观察' : '观察开关仅在就绪或停止后可切换';
    el.importBtn.disabled = !canToggle || memoryMode;
    el.exportBtn.disabled = state === 'RUNNING' || state === 'INSPECTING' || state === 'READY' || !!press || importing;
    renderSettingsPanel(canToggle);
    syncHistoryExportControl();
  }

  function renderSettingsPanel(canToggle) {
    var locked = !canToggle;
    if (el.hideTimerToggle) {
      el.hideTimerToggle.setAttribute('aria-checked', String(settings.hideTimer));
      el.hideTimerToggle.disabled = locked;
    }
    if (el.hapticsToggle) {
      el.hapticsToggle.setAttribute('aria-checked', String(settings.haptics));
      el.hapticsToggle.disabled = locked;
    }
    if (el.keepScreenToggle) {
      el.keepScreenToggle.setAttribute('aria-checked', String(settings.keepScreenOn));
      el.keepScreenToggle.disabled = locked;
    }
    if (el.padGesturesToggle) {
      el.padGesturesToggle.setAttribute('aria-checked', String(settings.padGestures));
      el.padGesturesToggle.disabled = locked;
    }
    if (el.twoHandToggle) {
      el.twoHandToggle.setAttribute('aria-checked', String(settings.twoHandStart));
      el.twoHandToggle.disabled = locked;
    }
    if (el.showNetToggle) {
      el.showNetToggle.setAttribute('aria-checked', String(settings.showNet));
      el.showNetToggle.disabled = locked;
    }
    if (el.cfopSplitsToggle) {
      el.cfopSplitsToggle.setAttribute('aria-checked', String(settings.cfopSplits));
      el.cfopSplitsToggle.disabled = locked;
    }
    if (el.holdDelayGroup && el.holdDelayGroup.querySelectorAll) {
      el.holdDelayGroup.querySelectorAll('button').forEach(function (btn) {
        var val = Number(btn.getAttribute('data-hold-ms'));
        btn.setAttribute('aria-pressed', String(val === settings.holdMs));
        btn.disabled = locked;
      });
    }
    if (el.precisionGroup && el.precisionGroup.querySelectorAll) {
      el.precisionGroup.querySelectorAll('button').forEach(function (btn) {
        var val = Number(btn.getAttribute('data-precision'));
        btn.setAttribute('aria-pressed', String(val === settings.precision));
        btn.disabled = locked;
      });
    }
    if (el.themePickerGroup && el.themePickerGroup.querySelectorAll) {
      var themeDisabled = detailsOpen() || !!press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY';
      el.themePickerGroup.querySelectorAll('button').forEach(function (btn) {
        var t = btn.getAttribute('data-theme-pick');
        btn.setAttribute('aria-pressed', String(t === settings.theme));
        btn.disabled = themeDisabled;
      });
    }
    if (el.cubeSkinPickerGroup && el.cubeSkinPickerGroup.querySelectorAll) {
      var skinDisabled = detailsOpen() || !!press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY';
      el.cubeSkinPickerGroup.querySelectorAll('button').forEach(function (btn) {
        var sk = btn.getAttribute('data-cube-skin-pick');
        btn.setAttribute('aria-pressed', String(sk === settings.cubeSkin));
        btn.disabled = skinDisabled;
      });
    }
    if (el.reviewScopePills && el.reviewScopePills.querySelectorAll) {
      el.reviewScopePills.querySelectorAll('button').forEach(function (btn) {
        var r = btn.getAttribute('data-range');
        btn.setAttribute('aria-pressed', String(r === String(reviewLimit)));
        btn.disabled = locked;
      });
    }
  }

  function canChangeGroup() {
    return (state === 'IDLE' || state === 'STOPPED') && !press && !activeScramble && !importing && !detailsOpen();
  }

  function hidePbCelebration() {
    if (pbCelebrateTimer) { clearTimeout(pbCelebrateTimer); pbCelebrateTimer = 0; }
    if (el.pbCelebrateBanner) el.pbCelebrateBanner.hidden = true;
    if (el.timer && el.timer.classList) el.timer.classList.remove('is-pb-pop');
  }

  function launchConfetti() {
    var canvas = el.confettiCanvas;
    if (!canvas || typeof canvas.getContext !== 'function') return;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (err) {}
    }
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    cancelAnimationFrame(confettiRaf);
    var dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    var width = (typeof window !== 'undefined' && window.innerWidth) || 390;
    var height = (typeof window !== 'undefined' && window.innerHeight) || 800;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var palette = ['#2563eb', '#f59e0b', '#10b981', '#ef4444', '#8b5cf6', '#ec4899'];
    var particles = [];
    for (var i = 0; i < 68; i++) {
      var angle = (-Math.PI / 2) + (Math.random() - 0.5) * 1.4;
      var speed = 5 + Math.random() * 7;
      particles.push({
        x: width * (0.2 + Math.random() * 0.6),
        y: height * 0.28 + (Math.random() - 0.5) * 30,
        vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 3,
        vy: Math.sin(angle) * speed - 2,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.24,
        color: palette[i % palette.length],
        alpha: 1
      });
    }
    var startAt = performance.now();
    function frame(now) {
      var elapsed = now - startAt;
      ctx.clearRect(0, 0, width, height);
      var alive = false;
      for (var k = 0; k < particles.length; k++) {
        var p = particles[k];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.24;
        p.vx *= 0.99;
        p.rot += p.vrot;
        if (elapsed > 1100) p.alpha = Math.max(0, 1 - (elapsed - 1100) / 700);
        if (p.alpha > 0.02 && p.y < height + 30) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      }
      if (alive && elapsed < 1900) {
        confettiRaf = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
        confettiRaf = 0;
      }
    }
    confettiRaf = requestAnimationFrame(frame);
  }

  function celebrateMilestone(label) {
    hidePbCelebration();
    if (el.pbCelebrateBanner) {
      el.pbCelebrateBanner.textContent = label;
      el.pbCelebrateBanner.hidden = false;
    }
    if (el.timer && el.timer.classList) {
      el.timer.classList.remove('is-pb-pop');
      el.timer.classList.add('is-pb-pop');
    }
    launchConfetti();
    triggerNativeHaptic('ready');
    setTimeout(function () { triggerNativeHaptic('stop'); }, 110);
    pbCelebrateTimer = setTimeout(function () {
      pbCelebrateTimer = 0;
      if (el.timer && el.timer.classList) el.timer.classList.remove('is-pb-pop');
    }, 650);
  }

  function renderHeatmap(container, infoNode, activity) {
    if (!container || !activity) return;
    var fragment = document.createDocumentFragment();
    var cells = activity.cells || [];
    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'heatmap-cell';
      btn.setAttribute('data-level', String(cell.level));
      if (cell.isFuture) btn.setAttribute('data-future', 'true');
      if (cell.isToday) btn.setAttribute('data-today', 'true');
      var desc = cell.dateLabel + ' · ' + cell.count + ' 次复原';
      btn.setAttribute('data-day-info', desc);
      btn.setAttribute('aria-label', desc);
      btn.title = desc;
      fragment.appendChild(btn);
    }
    container.replaceChildren(fragment);
    if (infoNode) {
      infoNode.textContent = '近 ' + activity.weeks + ' 周 · 活跃 ' + activity.activeDays + ' 天 · 连续 ' + activity.streakDays + ' 天';
    }
  }

  function computePbUidSet(list) {
    var pbUids = new Set();
    var best = Infinity;
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      if (!r || r.penalty === 'dnf') continue;
      var eff = Stats.effectiveMs(r);
      if (eff < best) {
        best = eff;
        pbUids.add(r.uid);
      }
    }
    return pbUids;
  }

  function renderRecordsView() {
    if (currentView !== 'records' || !el.recordsGrid) return;
    var selected = groups.find(function (g) { return g.id === currentGroupId; });
    var puzzle = currentPuzzle();
    if (el.recordsHeading) el.recordsHeading.textContent = (selected ? selected.name : '默认训练') + ' · ' + puzzle.name;
    if (el.recSumCount) el.recSumCount.textContent = String(records.length);
    var pb = Stats.personalBest(records);
    if (el.recSumPb) el.recSumPb.textContent = pb ? formatDisplayMs(pb.value) + (pb.record.penalty === '+2' ? '+' : '') : '—';
    var mean = Stats.overallAverage(records);
    if (el.recSumMean) el.recSumMean.textContent = mean === null ? '—' : mean === 'DNF' ? 'DNF' : formatDisplayMs(mean);
    var ao100 = Stats.aoN(records, 100);
    if (el.recSumAo100) el.recSumAo100.textContent = ao100 === null ? '—' : ao100 === 'DNF' ? 'DNF' : formatDisplayMs(ao100);

    if (el.recordsFilters && el.recordsFilters.querySelectorAll) {
      el.recordsFilters.querySelectorAll('button').forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(btn.getAttribute('data-filter') === recordsFilter));
      });
    }
    if (el.recordsSortBtn) el.recordsSortBtn.textContent = recordsSort === 'fastest' ? '最快在前' : '最新在前';
    if (el.recordsCsvBtn) el.recordsCsvBtn.disabled = !records.length;

    var pbUids = computePbUidSet(records);
    var indexed = records.map(function (r, idx) { return { record: r, index: idx, isPb: pbUids.has(r.uid) }; });
    var filtered = indexed.filter(function (entry) {
      if (recordsFilter === 'pb') return entry.isPb;
      if (recordsFilter === '+2') return entry.record.penalty === '+2';
      if (recordsFilter === 'dnf') return entry.record.penalty === 'dnf';
      return true;
    });
    if (recordsSort === 'fastest') {
      filtered.sort(function (a, b) {
        var av = a.record.penalty === 'dnf' ? Infinity : Stats.effectiveMs(a.record);
        var bv = b.record.penalty === 'dnf' ? Infinity : Stats.effectiveMs(b.record);
        return av !== bv ? av - bv : a.index - b.index;
      });
    } else {
      filtered.reverse();
    }

    var total = filtered.length;
    if (el.recordsEmpty) el.recordsEmpty.hidden = total > 0;
    if (el.recordsMoreBtn) {
      el.recordsMoreBtn.hidden = total <= recordsPageLimit;
      el.recordsMoreBtn.textContent = '再显示 60 条 · 已显示 ' + Math.min(recordsPageLimit, total) + ' / ' + total;
    }

    var fragment = document.createDocumentFragment();
    var slice = filtered.slice(0, recordsPageLimit);
    slice.forEach(function (entry) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'record-tile' + (entry.record.penalty === 'dnf' ? ' is-dnf' : entry.record.penalty === '+2' ? ' is-plus' : '');
      btn.setAttribute('data-record-uid', entry.record.uid);

      var top = document.createElement('span');
      top.className = 'record-tile-top';
      var num = document.createElement('span');
      num.textContent = '#' + (entry.index + 1);
      top.appendChild(num);
      if (entry.isPb) {
        var badge = document.createElement('span');
        badge.className = 'record-tile-pb';
        badge.textContent = 'PB';
        top.appendChild(badge);
      }

      var time = document.createElement('span');
      time.className = 'record-tile-time';
      time.textContent = formatDisplayResult(entry.record);

      var date = document.createElement('span');
      date.className = 'record-tile-date';
      date.textContent = formatAt(entry.record.at);

      btn.appendChild(top);
      btn.appendChild(time);
      btn.appendChild(date);
      li.appendChild(btn);
      fragment.appendChild(li);
    });
    el.recordsGrid.replaceChildren(fragment);
  }

  function detailsOpen() {
    return !!posterPreview || !!selectedRecordUid || selectedAverage !== null || deletingGroupId !== null ||
      manualScrambleOpen || manualRecordOpen;
  }

  function renderBackup() {
    var status = backup.status();
    el.backupReminder.hidden = !status.due;
    if (el.mobileSettingsBtn && el.mobileSettingsBtn.dataset) {
      el.mobileSettingsBtn.dataset.badge = status.due ? 'true' : 'false';
    }
    // Keep the reminder in its place during a solve; only its actions become unavailable.
    el.backupExport.disabled = el.exportBtn.disabled || detailsOpen() || editingGroup !== null;
    el.backupLater.disabled = !canChangeGroup() || editingGroup !== null;
    el.backupMessage.textContent = '自上次导出净新增 ' + status.pendingCount + ' 条成绩，建议备份一份。';
    el.backupStatus.textContent = status.lastExportRequestedAt ?
      '上次发起导出：' + new Date(status.lastExportRequestedAt).toLocaleString('zh-CN', { hour12: false }) +
      (status.changed ? ' · 此后数据有更改' : ' · 请确认文件已保存') : '尚未发起过备份导出';
    if (!status.metadataWritable) el.backupStatus.textContent += ' · 提醒状态仅保留在本页';
  }

  function canEditRecords() {
    return (state === 'IDLE' || state === 'STOPPED') && !press && !activeScramble && !importing && editingGroup === null;
  }

  function groupRecords(id) { return allRecords.filter(function (record) { return record.groupId === id; }); }

  function averageDetail(selection) {
    return Stats.averageDetails(groupRecords(selection.groupId), selection.n, selection.endUid);
  }

  function validDetail(entry) {
    return entry.kind === 'record' ? allRecords.some(function (record) { return record.uid === entry.uid; }) : !!averageDetail(entry.average);
  }

  function showDetail(entry, trigger, returning) {
    if (!canEditRecords()) return;
    if (!memoryMode && !returning) readStore();
    if (!validDetail(entry)) { render(); return; }
    if (!returning) {
      if (detailsOpen()) {
        var previous = selectedRecordUid ? { kind: 'record', uid: selectedRecordUid } : { kind: 'average', average: selectedAverage };
        previous.scrollTop = (selectedRecordUid ? el.recordDialog : el.averageDialog).scrollTop;
        previous.focusId = trigger && trigger.id;
        previous.focusUid = trigger && trigger.getAttribute('data-record-uid');
        detailTrail.push(previous);
      } else {
        detailTrail = [];
        detailRootFocus = trigger || document.activeElement;
        detailRootView = currentView;
        detailRootScroll = { x: window.scrollX, y: window.scrollY };
        if (!undoDeletions.length) undoMessage = '';
      }
    }
    // Set selection before closing: native close events must not pop the new page.
    selectedRecordUid = entry.kind === 'record' ? entry.uid : null;
    selectedAverage = entry.kind === 'average' ? entry.average : null;
    averageVersion = -1;
    el.recordContinue.hidden = detailRootView !== 'timer';
    el.averageContinue.hidden = detailRootView !== 'timer';
    if (!selectedRecordUid && el.recordDialog.open) el.recordDialog.close();
    if (!selectedAverage && el.averageDialog.open) el.averageDialog.close();
    audio.stop();
    el.recordFeedback.textContent = '';
    render();
    var dialog = selectedRecordUid ? el.recordDialog : el.averageDialog;
    if (!dialog.open) dialog.showModal();
    var focus = selectedRecordUid ? el.recordClose : el.averageClose;
    if (returning && entry.focusId) focus = $(entry.focusId) || focus;
    if (returning && entry.focusUid && selectedAverage) {
      focus = Array.from(el.averageRows.querySelectorAll('button')).find(function (button) {
        return button.getAttribute('data-record-uid') === entry.focusUid;
      }) || focus;
    }
    if (focus.disabled) focus = selectedRecordUid ? el.recordClose : el.averageClose;
    focus.focus({ preventScroll: true });
    dialog.scrollTop = returning ? entry.scrollTop || 0 : 0;
  }

  function closeDetail(event, resumeTimer) {
    if (posterPreview) closePoster();
    selectedRecordUid = null;
    selectedAverage = null;
    if (el.recordDialog.open) el.recordDialog.close();
    if (el.averageDialog.open) el.averageDialog.close();
    if (resumeTimer) detailTrail = [];
    while (detailTrail.length) {
      var parent = detailTrail.pop();
      if (validDetail(parent)) { showDetail(parent, null, true); return; }
    }
    render();
    var returnToTimer = currentView === 'timer' && detailRootView === 'timer' &&
      (resumeTimer || (event && event.detail > 0));
    var target = returnToTimer ? el.pad : detailRootFocus;
    var scroll = detailRootScroll;
    detailRootFocus = null;
    detailRootView = null;
    detailRootScroll = null;
    el.recordContinue.hidden = true;
    el.averageContinue.hidden = true;
    if (scroll) window.scrollTo(scroll.x, scroll.y);
    if (target && target.isConnected && !target.disabled) target.focus({ preventScroll: true });
    else if (currentView === 'timer') el.pad.focus({ preventScroll: true });
    else el.historyToggle.focus({ preventScroll: true });
  }

  function continueTiming() {
    if (detailRootView !== 'timer' || currentView !== 'timer' || !detailsOpen() || !canEditRecords()) return;
    closeDetail(null, true);
  }

  function detailCloseLabel() {
    if (!detailTrail.length) return '关闭';
    return detailTrail[detailTrail.length - 1].kind === 'average' ? '返回明细' : '返回成绩';
  }

  function openAverage(n, trigger, endUid, groupId) {
    if (!canEditRecords()) return;
    if (!memoryMode) readStore();
    var id = groupId || currentGroupId;
    var list = groupRecords(id);
    var detail = endUid === undefined ? Stats.averageDetails(list, n) : Stats.averageDetails(list, n, endUid);
    if (!detail) { render(); return; }
    showDetail({ kind: 'average', average: { n: n, endUid: detail.endUid, groupId: id } }, trigger);
  }

  function closeAverage(event) { closeDetail(event); }

  function renderAverageDialog() {
    if (selectedAverage === null || averageVersion === dataVersion) return;
    averageVersion = dataVersion;
    var detail = averageDetail(selectedAverage);
    if (!detail) {
      el.feedback.textContent = '当前训练成绩数量已变化，平均值明细已关闭。';
      closeAverage(); return;
    }
    var group = groups.find(function (item) { return item.id === selectedAverage.groupId; });
    el.averageClose.textContent = detailCloseLabel();
    el.averageTitle.textContent = 'Ao' + detail.n + ' 明细';
    el.averageGroup.textContent = (group ? group.name : '') + ' · 第 ' + detail.rows[0].number + '–' + detail.rows[detail.rows.length - 1].number + ' 次';
    el.averageResult.textContent = reviewValue(detail.value);
    el.averageResult.classList.toggle('is-dnf', detail.value === 'DNF');
    el.averageFormula.textContent = detail.sum === null ? '去尾后仍有 DNF，本次平均为 DNF。' :
      '计入总用时 ' + Stats.formatMs(detail.sum) + ' ÷ ' + detail.includedCount + ' = ' + Stats.formatMs(detail.value);
    var fragment = document.createDocumentFragment();
    detail.rows.forEach(function (row) {
      var item = document.createElement('li');
      item.className = 'average-row' + (row.excluded ? ' is-excluded' : '');
      item.setAttribute('data-record-uid', row.uid);
      item.setAttribute('data-excluded', row.excluded || '');
      var number = document.createElement('span'); number.className = 'average-number'; number.textContent = '#' + row.number;
      var value = document.createElement('button'); value.type = 'button'; value.className = 'average-value average-record'; value.textContent = Stats.formatResult(row.record);
      value.setAttribute('data-record-uid', row.uid);
      value.setAttribute('aria-label', '第 ' + row.number + ' 次，' + Stats.formatResult(row.record) + '，查看详情与罚时');
      var label = document.createElement('span'); label.className = 'average-disposition';
      label.textContent = row.excluded === 'best' ? '去掉 · 最好' : row.excluded === 'worst' ? '去掉 · 最差' : '计入平均';
      item.append(number, value, label);
      if (row.record.penalty === '+2') {
        var raw = document.createElement('small'); raw.className = 'average-penalty'; raw.textContent = '原始 ' + Stats.formatMs(row.record.ms) + ' + 2 秒'; item.appendChild(raw);
      }
      fragment.appendChild(item);
    });
    el.averageRows.replaceChildren(fragment);
  }

  function renderGroups() {
    if (groupsVersion !== dataVersion) {
      groupsVersion = dataVersion;
      var fragment = document.createDocumentFragment();
      groups.forEach(function (group, index) {
        var option = document.createElement('option');
        option.value = group.id;
        var sameName = groups.filter(function (other) { return other.name === group.name; }).length > 1;
        option.textContent = group.name + (sameName ? ' · ' + (index + 1) : '');
        fragment.appendChild(option);
      });
      el.groupSelect.replaceChildren(fragment);
    }
    el.groupSelect.value = currentGroupId;
    var selected = groups.find(function (group) { return group.id === currentGroupId; });
    el.groupSelect.title = selected ? selected.name : '';
    el.timerGroupName.textContent = selected ? selected.name : '';
    var activePuzzle = currentPuzzle();
    if (el.mobileGroupName) el.mobileGroupName.textContent = selected ? selected.name : '默认训练';
    if (el.mobilePuzzleBadge) el.mobilePuzzleBadge.textContent = activePuzzle.name;
    var disabled = !canChangeGroup() || editingGroup !== null;
    if (el.puzzleBar && el.puzzleBar.querySelectorAll) {
      el.puzzleBar.querySelectorAll('button').forEach(function (btn) {
        var pid = btn.getAttribute('data-puzzle');
        btn.setAttribute('aria-pressed', String(pid === activePuzzle.id));
        btn.disabled = disabled;
      });
    }
    var isDefault = currentGroupId === window.StarCubeStore.defaultGroupId;
    el.groupSelect.disabled = disabled;
    el.groupNew.disabled = disabled;
    el.groupRename.disabled = disabled;
    el.groupDelete.disabled = disabled || isDefault;
    el.groupDelete.title = isDefault ? '默认训练不可删除' : '删除当前训练';
    if (el.groupDeleteExport) el.groupDeleteExport.disabled = el.exportBtn.disabled;
    if (el.groupDeleteConfirm) el.groupDeleteConfirm.disabled = !canEditRecords();
  }

  function selectGroup(id) {
    if (!canChangeGroup() || editingGroup !== null || !groups.some(function (group) { return group.id === id; })) {
      el.groupSelect.value = currentGroupId; return;
    }
    var prevPuzzle = currentPuzzleId();
    activateGroup(id);
    renderGroupChange(prevPuzzle);
  }

  function activateGroup(id) {
    currentGroupId = id;
    try { window.sessionStorage.setItem(SELECTION_KEY, id); }
    catch (err) { el.feedback.textContent = '本页无法记住训练选择；刷新后可能恢复默认训练。'; }
    historyLimit = 50;
    reviewSelectedUid = null;
    el.historyBody.scrollTop = 0;
    if (activeMobileSheet === 'groups') closeMobileSheet();
    dataChanged();
  }

  function renderGroupChange(prevPuzzle) {
    if (currentPuzzleId() !== prevPuzzle) {
      resetScrambleSequence();
      if (state === 'STOPPED') state = 'IDLE';
      render();
      requestScramble(true);
      return;
    }
    render();
  }

  function switchPuzzle(puzzleId) {
    if (!Puzzles || !canChangeGroup() || editingGroup !== null) return;
    var targetId = Puzzles.normalize(puzzleId);
    if (targetId === currentPuzzleId()) {
      if (activeMobileSheet === 'groups') closeMobileSheet();
      return;
    }
    var existing = groups.find(function (g) { return Puzzles.normalize(g.puzzle) === targetId; });
    if (existing) {
      selectGroup(existing.id);
      showToast('已切换项目：' + Puzzles.get(targetId).name);
      return;
    }
    var puzzle = Puzzles.get(targetId);
    var group = {
      id: window.StarCubeStore.newUid(),
      origin: window.StarCubeStore.newUid(),
      name: puzzle.name + ' 训练'
    };
    if (targetId !== '333') group.puzzle = targetId;
    if (!memoryMode) {
      try { store.putGroup(group); readStore(); }
      catch (err) { setMemoryMode('训练保存失败'); groups.push(group); }
    } else {
      groups.push(group);
    }
    selectGroup(group.id);
    showToast('已切换项目：' + puzzle.name);
  }

  function openGroupEditor(rename) {
    if (!canChangeGroup() || editingGroup !== null) return;
    editingGroup = rename ? currentGroupId : '';
    el.groupLabel.textContent = rename ? '重命名训练' : '新建训练';
    el.groupName.value = rename ? groups.find(function (g) { return g.id === currentGroupId; }).name : '';
    el.groupError.textContent = '';
    el.groupForm.hidden = false;
    render();
    el.groupName.focus();
  }

  function closeGroupEditor() {
    editingGroup = null;
    el.groupForm.hidden = true;
    render();
    el.groupSelect.focus();
  }

  function saveGroup(event) {
    event.preventDefault();
    if (editingGroup === null || !canChangeGroup()) return;
    var group;
    try {
      var name = window.StarCubeStore.validateName(el.groupName.value);
      if (editingGroup && !memoryMode) {
        readStore();
        if (!groups.some(function (g) { return g.id === editingGroup; })) {
          closeGroupEditor();
          el.feedback.textContent = '该训练已在其他页面删除，无法重命名。';
          return;
        }
      }
      var existing = groups.find(function (g) { return g.id === editingGroup; });
      if (existing) {
        group = Object.assign({}, existing, { name: name });
      } else {
        var activePid = currentPuzzleId();
        group = { id: window.StarCubeStore.newUid(), origin: window.StarCubeStore.newUid(), name: name };
        if (activePid !== '333') group.puzzle = activePid;
      }
      if (!memoryMode) {
        try { store.putGroup(group); readStore(); }
        catch (err) {
          if (err.code === 'GROUP_CONFLICT') throw err;
          setMemoryMode('训练分组写入失败');
        }
      }
      var index = groups.findIndex(function (g) { return g.id === group.id; });
      if (index < 0) groups.push(group); else groups[index] = group;
      closeGroupEditor();
      selectGroup(group.id);
      if (currentView === 'timer') el.pad.focus(); else el.groupSelect.focus();
      el.feedback.textContent = '已保存训练「' + group.name + '」' + (memoryMode ? '，请导出备份保存本页数据。' : '。');
      showToast('已保存训练「' + group.name + '」');
    } catch (err) { el.groupError.textContent = err.message; el.groupName.focus(); }
  }

  function openGroupDeleteDialog(group, count) {
    closeMobileSheet();
    deletingGroupId = group.id;
    deleteGroupFocus = el.groupDelete;
    el.groupDeleteTitle.textContent = '删除训练「' + group.name + '」';
    el.groupDeleteMessage.textContent = '该训练包含 ' + count + ' 条成绩，删除后将连同全部成绩一起移除。建议先导出全量 JSON 备份，再确认删除。';
    el.groupDeleteFeedback.textContent = '';
    audio.stop();
    render();
    if (!el.groupDeleteDialog.open) el.groupDeleteDialog.showModal();
    el.groupDeleteClose.focus({ preventScroll: true });
  }

  function closeGroupDeleteDialog(restoreFocus) {
    if (deletingGroupId === null && !el.groupDeleteDialog.open) return;
    deletingGroupId = null;
    if (el.groupDeleteDialog.open) el.groupDeleteDialog.close();
    var target = deleteGroupFocus;
    deleteGroupFocus = null;
    render();
    if (restoreFocus === false) return;
    if (target && target.isConnected && !target.disabled) target.focus({ preventScroll: true });
    else if (el.groupSelect && !el.groupSelect.disabled) el.groupSelect.focus({ preventScroll: true });
  }

  function performDeleteGroup(group) {
    if (!group || group.id === window.StarCubeStore.defaultGroupId) return;
    var prevPuzzle = currentPuzzleId();
    var removedCount = groupRecords(group.id).length;
    if (!memoryMode) {
      try {
        var result = store.removeGroup(group.id);
        removedCount = result.removedRecords;
        readStore();
      } catch (err) {
        if (err.code === 'INVALID_GROUP') {
          el.feedback.textContent = '删除未完成：' + err.message;
          render();
          return;
        }
        // 存储不可写或写入中断时降级为内存只读模式，保留其余训练与成绩
        setMemoryMode('训练分组删除失败');
        groups = groups.filter(function (item) { return item.id !== group.id; });
        allRecords = allRecords.filter(function (item) { return item.groupId !== group.id; });
      }
    } else {
      groups = groups.filter(function (item) { return item.id !== group.id; });
      allRecords = allRecords.filter(function (item) { return item.groupId !== group.id; });
    }
    undoDeletions = undoDeletions.filter(function (entry) { return entry.record.groupId !== group.id; });
    if (!undoDeletions.length) undoMessage = '';
    activateGroup(window.StarCubeStore.defaultGroupId);
    renderGroupChange(prevPuzzle);
    var detail = removedCount ? '（已移除 ' + removedCount + ' 条成绩）' : '';
    el.feedback.textContent = (memoryMode ? '仅在本页删除训练「' : '已删除训练「') + group.name + '」' + detail + '，已切回默认训练。' +
      (memoryMode ? '请导出备份保存当前数据。' : '');
    showToast('已删除训练「' + group.name + '」');
    if (currentView === 'timer') el.pad.focus({ preventScroll: true });
    else el.groupSelect.focus({ preventScroll: true });
  }

  function requestDeleteGroup() {
    if (!canChangeGroup() || editingGroup !== null || deletingGroupId !== null) return;
    if (!memoryMode) readStore();
    if (currentGroupId === window.StarCubeStore.defaultGroupId) { render(); return; }
    var group = groups.find(function (item) { return item.id === currentGroupId; });
    if (!group) { render(); return; }
    var count = groupRecords(group.id).length;
    if (count > 0) {
      openGroupDeleteDialog(group, count);
      return;
    }
    performDeleteGroup(group);
  }

  function confirmDeleteGroup() {
    if (!deletingGroupId || !canEditRecords()) return;
    var targetId = deletingGroupId;
    if (!memoryMode) readStore();
    var group = groups.find(function (item) { return item.id === targetId; });
    deletingGroupId = null;
    deleteGroupFocus = null;
    if (el.groupDeleteDialog.open) el.groupDeleteDialog.close();
    if (!group) {
      render();
      el.feedback.textContent = '该训练已不存在，已切回默认训练。';
      return;
    }
    performDeleteGroup(group);
  }

  function reviewValue(value) { return value === null ? '—' : value === 'DNF' ? 'DNF' : Stats.formatMs(value); }

  function dateReview() { return reviewLimit === 'today' || reviewLimit === '7days' || reviewLimit === '30days'; }

  function reviewDate(ms) {
    var date = new Date(ms);
    return date.getFullYear() + '/' + (date.getMonth() + 1) + '/' + date.getDate();
  }

  function reviewDateSpan(start, end) {
    var first = reviewDate(start), last = reviewDate(end);
    return first === last ? first : first + '–' + last;
  }

  function reviewPercent(value) { return value === null ? '—' : (value * 100).toFixed(1) + '%'; }

  function renderComparison(data) {
    var range = data.dateRange;
    el.reviewComparison.hidden = !range;
    el.reviewMetrics.hidden = !!range;
    if (!range) return;
    var previous = data.comparison.previous, delta = data.comparison.delta;
    el.reviewCurrentLabel.textContent = range.currentLabel;
    el.reviewPreviousLabel.textContent = range.priorLabel;
    el.reviewPeriod.textContent = range.currentLabel + '：' + reviewDateSpan(range.periodStart, range.periodEnd) +
      '；' + range.priorLabel + '：' + reviewDateSpan(range.priorStart, range.priorEnd - 1) + '。按设备本地日期。';
    el.compareCountCurrent.textContent = String(data.shown);
    el.compareCountPrevious.textContent = String(previous.count);
    var countDelta = data.shown - previous.count;
    el.compareCountDelta.textContent = countDelta ? (countDelta > 0 ? '多 ' : '少 ') + Math.abs(countDelta) + ' 次' : '持平';
    el.compareAverageCurrent.textContent = reviewValue(data.average);
    el.compareAveragePrevious.textContent = reviewValue(previous.average);
    el.compareStddevCurrent.textContent = reviewValue(data.stddev);
    el.compareStddevPrevious.textContent = reviewValue(previous.stddev);
    el.compareDnfCurrent.textContent = reviewPercent(data.dnfRate);
    el.compareDnfPrevious.textContent = reviewPercent(previous.dnfRate);
    function difference(node, value, type) {
      var rounded = value === null ? null : type === 'dnf' ? Math.round(value * 1000) / 10 : Math.round(value);
      node.classList.toggle('is-better', rounded !== null && rounded < 0);
      node.classList.toggle('is-worse', rounded !== null && rounded > 0);
      if (rounded === null) { node.textContent = '—'; return; }
      if (rounded === 0) { node.textContent = '持平'; return; }
      if (type === 'dnf') {
        var change = document.createElement('span');
        change.textContent = (rounded < 0 ? '下降 ' : '上升 ') + Math.abs(rounded).toFixed(1) + ' ';
        var unit = document.createElement('span'); unit.className = 'comparison-unit'; unit.textContent = '个百分点';
        node.replaceChildren(change, unit);
      }
      else node.textContent = (type === 'average' ? (rounded < 0 ? '快 ' : '慢 ') : (rounded < 0 ? '减小 ' : '增大 ')) +
        (Math.abs(rounded) / 1000).toFixed(3) + ' 秒';
    }
    difference(el.compareAverageDelta, delta.average, 'average');
    difference(el.compareStddevDelta, delta.stddev, 'stddev');
    difference(el.compareDnfDelta, delta.dnfRate, 'dnf');
    var note = '当前时段含今天，尚未结束。有效成绩 ' + data.validCount + ' / ' + previous.validCount + ' 次';
    note += data.smallSample || previous.smallSample ? '，样本较少，变化仅供参考。' : '。';
    if (!data.shown) note += '当前时段没有成绩。';
    if (!previous.count) note += '前一时段没有成绩，暂不能比较。';
    note += '平均与波动排除 DNF，+2 计入；波动为标准差，越小越稳定，至少需 2 次有效成绩。';
    el.reviewCompareNote.textContent = note;
  }

  function refreshReviewPanels() {
    renderHistory();
    renderReview();
  }

  function setCoachEditor(open) {
    el.coachEditor.hidden = !open;
    el.coachProgress.hidden = open;
    el.coachEdit.setAttribute('aria-expanded', String(open));
    if (open) {
      el.dailyGoalInput.value = String(settings.dailyGoal);
      el.coachTargetInput.value = settings.reviewTargetSec === null ? '' : String(settings.reviewTargetSec);
      el.dailyGoalInput.focus({ preventScroll: true });
    }
  }

  function saveTarget(value) {
    var seconds = Number(value);
    settings.reviewTargetSec = isFinite(seconds) && seconds > 0 ? Math.min(600, Math.max(1, Math.round(seconds * 100) / 100)) : null;
    persistSettings();
    reviewVersion = -1;
    render();
  }

  function returnToCoach(origin) {
    switchView('review');
    if (currentView !== 'review') return;
    var trigger = Array.from(el.coachList.querySelectorAll('button')).find(function (button) {
      return button.dataset.coachKey === origin;
    });
    (trigger || el.coachHeading).focus({ preventScroll: true });
  }

  function startPrescription(action, trigger) {
    if (currentView !== 'review' || !canChangeGroup() || editingGroup !== null || activeMobileSheet ||
        !el.coachEditor.hidden || !trigger.isConnected || trigger.disabled) return;
    if (action.type === 'timer') {
      switchView('timer');
      if (currentView !== 'timer') return;
      coachTimerOrigin = trigger.dataset.coachKey;
      if (canSelectSubset()) selectScrambleSubset(action.subset);
      return;
    }
    switchView('formulas');
    if (currentView !== 'formulas') return;
    coachFormulaOrigin = trigger.dataset.coachKey;
    coachCrossGroup = action.type === 'cross' ? currentGroupId : null;
    if (!formulaPractice.startCoachRun(action)) {
      coachCacheKey = null;
      returnToCoach(coachFormulaOrigin);
      coachFormulaOrigin = null;
      coachCrossGroup = null;
      showToast('练习内容已变化，请重新选择');
    }
  }

  // The plan follows the current group and local day, independently of chart filters.
  function renderCoach(now) {
    var locked = !canChangeGroup() || editingGroup !== null;
    el.coachEdit.disabled = locked;
    var focused = null;
    var key = [dataVersion, currentGroupId, Math.floor(now / 60000), new Date(now).getTimezoneOffset(),
      settings.dailyGoal, settings.reviewTargetSec, settings.cfopSplits].join('|');
    if (key !== coachCacheKey) {
      var blind = settings.coachCross;
      var plan = window.StarCubeCoach.build(records, {
        puzzle: currentPuzzleId(), now: now, dailyGoal: settings.dailyGoal, targetSec: settings.reviewTargetSec,
        cfopSplits: settings.cfopSplits,
        crossCount: blind && blind.day === localDayKey(now) ? blind.counts[currentGroupId] : 0,
        study: store.formulaStudy.load(), stats: store.formulaTrainer.load()
      });
      coachCacheKey = key;
      var daily = plan.daily, target = plan.target;
      el.coachDailyLabel.textContent = daily.remaining ? '本组今日有效' : '今日目标已完成';
      el.coachDailyCount.textContent = daily.count + ' / ' + daily.goal + ' 把';
      el.coachDailyFill.style.width = (daily.ratio * 100) + '%';
      el.coachTargetLabel.textContent = 'Sub-' + target.targetSec + (target.autoRecommended ? '（自动）' : '') + ' · 整拧';
      el.coachTargetCount.textContent = target.validTotal ? target.metCount + ' / ' + target.validTotal + ' 把达标' : '待首把成绩';
      el.coachTargetFill.style.width = ((target.metRate || 0) * 100) + '%';
      focused = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.coachKey;
      var rows = plan.prescriptions.map(function (item) {
        var row = document.createElement('li');
        row.className = 'coach-task';
        var title = document.createElement('h4');
        title.textContent = item.title;
        var reason = document.createElement('p');
        reason.textContent = item.reason;
        var button = document.createElement('button');
        button.type = 'button';
        button.dataset.coachAction = item.action.type;
        button.dataset.coachKey = item.action.type + ':' + (item.action.subset || item.action.moves || item.action.filters.series);
        button.textContent = item.label;
        button.setAttribute('aria-label', item.label + '，' + item.title);
        button.addEventListener('click', function () { startPrescription(item.action, button); });
        row.append(title, button, reason);
        return row;
      });
      el.coachList.replaceChildren.apply(el.coachList, rows);
    }
    var focusTarget = null;
    el.coachList.querySelectorAll('button').forEach(function (button) {
      var timer = button.dataset.coachAction === 'timer';
      button.disabled = locked || !el.coachEditor.hidden || (timer
        ? supportsSubsets(currentPuzzleId()) && (!engineReady || engineDead)
        : el.navFormulas.hidden);
      if (button.dataset.coachKey === focused && !button.disabled) focusTarget = button;
    });
    if (focused) (focusTarget || el.coachHeading).focus({ preventScroll: true });
  }

  function renderReview() {
    el.reviewPosterBtn.hidden = currentView !== 'review' || !reviewOpen || !records.length;
    el.reviewInspect.disabled = !canChangeGroup() || editingGroup !== null || !reviewSelectedUid;
    var now = Date.now();
    // Today's goals and spaced reviews still advance when the chart is collapsed.
    var refreshDates = currentView === 'review' && !document.hidden;
    if (refreshDates) renderCoach(now);
    if (refreshDates && !reviewRefreshTimer) {
      reviewRefreshTimer = setTimeout(function () { reviewRefreshTimer = 0; refreshReviewPanels(); }, 60000 - now % 60000);
    } else if (!refreshDates && reviewRefreshTimer) {
      clearTimeout(reviewRefreshTimer); reviewRefreshTimer = 0;
    }
    if (currentView !== 'review' || !reviewOpen) {
      if (reviewVersion !== -1) {
        el.reviewChart.replaceChildren();
        el.reviewRecord.replaceChildren();
        if (el.reviewHistogram) el.reviewHistogram.replaceChildren();
        if (el.reviewInsightsList) el.reviewInsightsList.replaceChildren();
        if (el.reviewTagStats) el.reviewTagStats.replaceChildren();
        if (el.reviewHeatmap) el.reviewHeatmap.replaceChildren();
        if (el.reviewCfopBar) el.reviewCfopBar.replaceChildren();
        if (el.reviewCfopList) el.reviewCfopList.replaceChildren();
        if (el.reviewDeepGrid) el.reviewDeepGrid.hidden = true;
        reviewVersion = -1;
      }
      return;
    }
    var timeKey = dateReview() ? Math.floor(now / 60000) + ':' + new Date(now).getTimezoneOffset() : null;
    if (reviewVersion === dataVersion && reviewTimeKey === timeKey) return;
    reviewVersion = dataVersion;
    reviewTimeKey = timeKey;
    reviewData = Review.build(records, reviewLimit, now);
    reviewAnalysis = Review.analyze ? Review.analyze(records, reviewLimit, now, { targetSec: settings.reviewTargetSec }) : null;
    var data = reviewData;
    el.reviewPosterBtn.disabled = !data.shown;
    renderComparison(data);
    el.reviewContent.hidden = !data.shown;
    el.reviewEmpty.hidden = !!data.shown;
    el.reviewEmpty.textContent = data.dateRange ? data.dateRange.currentLabel + '还没有成绩，可换一个范围查看。' :
      '先完成一把，成绩就会出现在这里。练习满 5 次后可查看 Ao5 趋势。';
    var scope = data.dateRange ? data.dateRange.currentLabel + ' · 共 ' + data.shown + ' 次' :
      reviewLimit === 'all' ? '全部 · 共 ' + data.shown + ' 次' :
      '第 ' + (data.startIndex + 1) + '–' + data.total + ' 次';
    el.reviewSummary.textContent = data.shown ? scope + ' · 有效 ' + data.validCount + ' · DNF ' + data.dnfCount + ' · +2 ' + data.plus2Count :
      data.dateRange ? data.dateRange.currentLabel + ' · 共 0 次' : '本组还没有成绩';
    if (data.plotTruncated) el.reviewSummary.textContent += ' · 曲线仅显示最近 ' + data.points.length + ' 次，对比统计涵盖本期全部成绩';
    el.reviewAverage.textContent = reviewValue(data.average);
    el.reviewBest.textContent = reviewValue(data.best);
    if (!data.points.some(function (p) { return p.uid === reviewSelectedUid; })) {
      reviewSelectedUid = data.points.length ? data.points[data.points.length - 1].uid : null;
    }
    var options = document.createDocumentFragment();
    data.points.forEach(function (p) {
      var option = document.createElement('option');
      option.value = p.uid;
      option.textContent = '#' + p.number + ' · ' + Stats.formatResult(records[p.number - 1]) + ' · Ao5 ' + reviewValue(p.ao5);
      options.appendChild(option);
    });
    el.reviewRecord.replaceChildren(options);
    el.reviewRecord.value = reviewSelectedUid || '';
    el.reviewInspect.disabled = !canChangeGroup() || editingGroup !== null || !reviewSelectedUid;
    drawReviewChart();
    renderReviewDeep(now);
  }

  function renderReviewCfop(now) {
    if (!el.reviewCfopCard) return;
    var data = Review.cfopPhases ? Review.cfopPhases(records, reviewLimit, now || Date.now()) : null;
    var puzzle = currentPuzzleId();
    var isCfopPuzzle = puzzle === '333' || puzzle === '333oh';
    if (!isCfopPuzzle && (!data || !data.count)) {
      el.reviewCfopCard.hidden = true;
      if (el.reviewCfopBar) el.reviewCfopBar.replaceChildren();
      if (el.reviewCfopList) el.reviewCfopList.replaceChildren();
      if (el.reviewCfopMeta) el.reviewCfopMeta.textContent = '';
      if (el.reviewCfopHint) el.reviewCfopHint.textContent = '';
      return;
    }
    el.reviewCfopCard.hidden = false;
    if (!data || !data.count) {
      if (el.reviewCfopBar) el.reviewCfopBar.replaceChildren();
      if (el.reviewCfopList) el.reviewCfopList.replaceChildren();
      if (el.reviewCfopMeta) el.reviewCfopMeta.textContent = '';
      if (el.reviewCfopHint) {
        el.reviewCfopHint.textContent = '还没有带分段的成绩：在设置里打开「CFOP 四段分段计时」，用三阶训练组完成一把，这里就会给出四段占比与最值得突破的环节。';
      }
      return;
    }
    var weak = data.weakest;
    if (el.reviewCfopMeta) {
      el.reviewCfopMeta.textContent = '样本 ' + data.count + ' 把 · 平均 ' + Stats.formatMs(Math.round(data.avgTotalMs));
    }
    if (el.reviewCfopBar) {
      el.reviewCfopBar.replaceChildren.apply(el.reviewCfopBar,
        buildPhaseSegments(data.phases.map(function (phase) { return phase.share; }), 1));
    }
    if (el.reviewCfopList) {
      el.reviewCfopList.replaceChildren.apply(el.reviewCfopList, data.phases.map(function (phase, index) {
        return buildPhaseRow(phase.key, PHASE_LABELS[index],
          '均时 ' + Stats.formatMs(Math.round(phase.avgMs)) + ' · 基准 ' + Math.round(phase.baseline * 100) + '%',
          (phase.share * 100).toFixed(1) + '%', !!weak && weak.key === phase.key);
      }));
    }
    if (el.reviewCfopHint && weak) {
      var points = (weak.delta * 100).toFixed(1);
      el.reviewCfopHint.textContent = weak.delta > 0
        ? '优先突破 ' + weak.label + '：占比 ' + (weak.share * 100).toFixed(1) + '%，比经典基准 ' +
          Math.round(weak.baseline * 100) + '% 高 ' + points + ' 个百分点。'
        : '四段占比都在经典基准之内，其中 ' + weak.label + ' 相对最接近上限（' +
          (weak.share * 100).toFixed(1) + '% / 基准 ' + Math.round(weak.baseline * 100) + '%）。';
      if (data.smallSample) el.reviewCfopHint.textContent += ' 当前样本不足 5 把，结论仅供参考。';
    }
  }

  function renderReviewDeep(now) {
    if (!el.reviewDeepGrid) return;
    if (currentView !== 'review' || !reviewOpen || !reviewAnalysis || !records.length) {
      el.reviewDeepGrid.hidden = true;
      if (el.reviewHistogram) el.reviewHistogram.replaceChildren();
      if (el.reviewInsightsList) el.reviewInsightsList.replaceChildren();
      if (el.reviewTagStats) el.reviewTagStats.replaceChildren();
      if (el.reviewHeatmap) el.reviewHeatmap.replaceChildren();
      if (el.reviewCfopBar) el.reviewCfopBar.replaceChildren();
      if (el.reviewCfopList) el.reviewCfopList.replaceChildren();
      return;
    }
    el.reviewDeepGrid.hidden = false;
    var a = reviewAnalysis;
    var sum = a.summary;
    var tgt = a.target;

    if (el.reviewTargetBar && el.reviewTargetBar.querySelectorAll) {
      var activeTarget = settings.reviewTargetSec === null ? 'auto' : String(settings.reviewTargetSec);
      el.reviewTargetBar.querySelectorAll('button').forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(btn.getAttribute('data-target-sec') === activeTarget));
      });
    }
    if (el.reviewTargetInput) {
      el.reviewTargetInput.value = settings.reviewTargetSec !== null ? String(settings.reviewTargetSec) : '';
    }
    if (el.reviewTargetLabel) {
      el.reviewTargetLabel.textContent = '整拧 Sub-' + tgt.targetSec + 's' + (tgt.autoRecommended ? '（自动）' : '');
    }
    if (el.reviewTargetRate) {
      el.reviewTargetRate.textContent = tgt.metRate === null ? '—' :
        (tgt.metRate * 100).toFixed(1) + '%（' + tgt.metCount + ' / ' + tgt.validTotal + '）';
    }
    if (el.reviewTargetFill && el.reviewTargetFill.style) {
      el.reviewTargetFill.style.width = tgt.metRate === null ? '0%' : Math.round(tgt.metRate * 100) + '%';
    }

    if (el.reviewHistogram) {
      var histFrag = document.createDocumentFragment();
      if (!a.buckets.length) {
        var emptyHist = document.createElement('p');
        emptyHist.className = 'review-note';
        emptyHist.textContent = '暂无有效用时，无法绘制分布直方图。';
        histFrag.appendChild(emptyHist);
      } else {
        var maxCount = a.buckets.reduce(function (m, b) { return Math.max(m, b.count); }, 1);
        a.buckets.forEach(function (b) {
          var row = document.createElement('div');
          row.className = 'review-bucket-row' + (b.isPeak ? ' is-peak' : '');
          var lbl = document.createElement('span');
          lbl.className = 'review-bucket-label';
          lbl.textContent = b.label;
          var track = document.createElement('div');
          track.className = 'review-bucket-track';
          var fill = document.createElement('div');
          fill.className = 'review-bucket-fill';
          fill.style.width = Math.max(6, Math.round(b.count / maxCount * 100)) + '%';
          track.appendChild(fill);
          var cnt = document.createElement('span');
          cnt.className = 'review-bucket-count';
          cnt.textContent = b.count + '次 · ' + Math.round(b.ratio * 100) + '%';
          row.append(lbl, track, cnt);
          histFrag.appendChild(row);
        });
      }
      el.reviewHistogram.replaceChildren(histFrag);
    }

    if (el.reviewMedian) el.reviewMedian.textContent = reviewValue(sum.median);
    if (el.reviewStddev) el.reviewStddev.textContent = reviewValue(sum.stddev);
    if (el.reviewSpread) el.reviewSpread.textContent = reviewValue(sum.spread);
    if (el.reviewStreak) el.reviewStreak.textContent = sum.currentCleanStreak + ' / 最佳 ' + sum.bestCleanStreak;
    if (el.reviewPbBreaks) el.reviewPbBreaks.textContent = sum.pbBreakCount + ' 次';
    if (el.reviewCleanRate) el.reviewCleanRate.textContent = reviewPercent(sum.cleanRate);

    if (el.reviewInsightsList) {
      var insFrag = document.createDocumentFragment();
      a.insights.forEach(function (text) {
        var li = document.createElement('li');
        li.textContent = text;
        insFrag.appendChild(li);
      });
      el.reviewInsightsList.replaceChildren(insFrag);
    }

    if (el.reviewTagStats) {
      if (!a.tagStats.length) {
        el.reviewTagStats.hidden = true;
        el.reviewTagStats.replaceChildren();
      } else {
        el.reviewTagStats.hidden = false;
        var tagFrag = document.createDocumentFragment();
        a.tagStats.slice(0, 8).forEach(function (t) {
          var pill = document.createElement('span');
          pill.className = 'review-tag-pill';
          pill.textContent = t.tag + ' ';
          var num = document.createElement('strong');
          num.textContent = '×' + t.count;
          pill.appendChild(num);
          tagFrag.appendChild(pill);
        });
        el.reviewTagStats.replaceChildren(tagFrag);
      }
    }

    if (el.reviewHeatmap && Review.activityStats) {
      renderHeatmap(el.reviewHeatmap, el.reviewHeatmapInfo, Review.activityStats(records, now || Date.now(), 16));
    }
    renderReviewCfop(now);
  }

  function drawReviewChart() {
    if (currentView !== 'review' || !reviewOpen) return;
    el.reviewChart.replaceChildren();
    if (el.reviewToggleAo12) el.reviewToggleAo12.setAttribute('aria-pressed', String(settings.reviewShowAo12));
    if (el.reviewToggleTarget) el.reviewToggleTarget.setAttribute('aria-pressed', String(settings.reviewShowTarget));
    if (!reviewData || !reviewData.shown) { el.reviewSelected.textContent = ''; return; }
    var points = reviewData.points;
    var ao12Series = (settings.reviewShowAo12 && reviewAnalysis && Array.isArray(reviewAnalysis.ao12Series)) ? reviewAnalysis.ao12Series : null;
    var pbUidSet = new Set(reviewAnalysis && reviewAnalysis.summary ? reviewAnalysis.summary.pbUids : []);
    var width = Math.max(280, el.reviewChart.clientWidth || 760), height = Math.max(236, el.reviewChart.clientHeight || 236);
    var left = 74, right = width - 14, top = 22, bottom = height - 62, dnfY = height - 38;
    var values = [];
    points.forEach(function (p, i) {
      if (p.value !== null) values.push(p.value);
      if (typeof p.ao5 === 'number') values.push(p.ao5);
      if (ao12Series && typeof ao12Series[i] === 'number') values.push(ao12Series[i]);
    });
    var minimum = values.length ? Math.min.apply(null, values) : 0;
    var maximum = values.length ? Math.max.apply(null, values) : 1000;
    var padding = Math.max(500, (maximum - minimum) * 0.12);
    minimum = Math.max(0, minimum - padding); maximum += padding;
    function x(i) { return points.length === 1 ? (left + right) / 2 : left + i * (right - left) / (points.length - 1); }
    function y(value) { return bottom - (value - minimum) / (maximum - minimum) * (bottom - top); }
    function mark(tag, attrs, text) {
      var node = document.createElementNS(SVG_NS, tag);
      Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
      if (text !== undefined) node.textContent = text;
      el.reviewChart.appendChild(node); return node;
    }
    el.reviewChart.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    mark('title', { id: 'reviewChartTitle' }, '本组成绩趋势：单次实线，Ao5 虚线，越低越快');
    mark('desc', {}, '横轴为本组次数，纵轴为用时。DNF 在下方单独以叉号标记，不计为零。每次具体数值可在下方选择成绩查看。');
    for (var t = 0; t < 4; t++) {
      var value = minimum + (maximum - minimum) * t / 3, yy = y(value);
      mark('line', { x1: left, x2: right, y1: yy, y2: yy, 'class': 'review-grid' });
      mark('text', { x: left - 8, y: yy + 4, 'text-anchor': 'end', 'class': 'review-axis' }, Stats.formatMs(value));
    }
    if (settings.reviewShowTarget && reviewAnalysis && reviewAnalysis.target) {
      var tMs = reviewAnalysis.target.targetMs;
      var inRange = tMs >= minimum && tMs <= maximum;
      var ty = inRange ? y(tMs) : (tMs < minimum ? bottom - 4 : top + 4);
      mark('line', { x1: left, x2: right, y1: ty, y2: ty, 'class': 'review-target-line', 'data-series': 'target' });
      var tSuffix = inRange ? '' : (tMs < minimum ? ' ↓' : ' ↑');
      mark('text', { x: right - 2, y: Math.max(top + 10, ty - 4), 'text-anchor': 'end', 'class': 'review-target-label' },
        'Sub-' + reviewAnalysis.target.targetSec + 's' + tSuffix);
    }
    mark('text', { x: left - 8, y: dnfY + 4, 'text-anchor': 'end', 'class': 'review-axis' }, 'DNF');
    mark('text', { x: x(0), y: height - 8, 'text-anchor': points.length === 1 ? 'middle' : 'start', 'class': 'review-axis' }, '#' + points[0].number);
    if (points.length > 1) mark('text', { x: right, y: height - 8, 'text-anchor': 'end', 'class': 'review-axis' }, '#' + points[points.length - 1].number);
    ['value', 'ao5'].forEach(function (key) {
      var path = '', connected = false;
      points.forEach(function (p, i) {
        if (typeof p[key] !== 'number') { connected = false; return; }
        path += (connected ? ' L' : ' M') + x(i).toFixed(2) + ',' + y(p[key]).toFixed(2); connected = true;
      });
      mark('path', { d: path.trim(), 'class': key === 'value' ? 'review-single' : 'review-ao5', 'data-series': key });
    });
    if (ao12Series) {
      var ao12Path = '', ao12Connected = false;
      ao12Series.forEach(function (val, i) {
        if (typeof val !== 'number') { ao12Connected = false; return; }
        ao12Path += (ao12Connected ? ' L' : ' M') + x(i).toFixed(2) + ',' + y(val).toFixed(2); ao12Connected = true;
      });
      mark('path', { d: ao12Path.trim(), 'class': 'review-ao12', 'data-series': 'ao12' });
    }
    points.forEach(function (p, i) {
      if (typeof p.ao5 === 'number') mark('circle', { cx: x(i), cy: y(p.ao5), r: 2.5, 'class': 'review-ao5-dot' });
      if (p.value === null) {
        mark('path', { d: 'M' + (x(i)-3) + ',' + (dnfY-3) + 'l6,6m-6,0l6,-6', 'class': 'review-dnf', 'data-dnf': p.uid });
      } else {
        var isPb = pbUidSet.has(p.uid);
        mark('circle', { cx: x(i), cy: y(p.value), r: isPb ? 3.8 : 2.5, 'class': isPb ? 'review-dot-pb' : 'review-dot' });
      }
      if (p.uid === reviewSelectedUid) {
        var selectedY = p.value === null ? dnfY : y(p.value);
        mark('line', { x1: x(i), x2: x(i), y1: top, y2: dnfY + 8, 'class': 'review-cursor' });
        mark('circle', { cx: x(i), cy: selectedY, r: 6, 'class': 'review-selection' });
        el.reviewSelected.textContent = '#' + p.number + ' · ' + Stats.formatResult(records[p.number - 1]) + ' · Ao5 ' + reviewValue(p.ao5);
      }
    });
    if (!values.length) mark('text', { x: (left + right) / 2, y: 100, 'text-anchor': 'middle', 'class': 'review-axis' }, '暂无有效用时');
  }

  function paintPoster(theme) {
    var preview = posterPreview;
    if (!preview || preview.saving) return;
    el.posterSave.disabled = true;
    try {
      Poster.draw(el.posterCanvas, preview.data, theme);
      el.posterThemes.forEach(function (btn, i) {
        btn.setAttribute('aria-pressed', String(THEMES[i] === theme));
      });
      el.posterStatus.textContent = '1080 × 1440 px · PNG';
      el.posterSave.disabled = false;
    } catch (err) {
      el.posterStatus.textContent = '海报绘制失败，请重新打开预览';
    }
  }

  function openPoster(single) {
    if (posterPreview || !canEditRecords()) return;
    if (single ? !selectedRecordUid : (currentView !== 'review' || !reviewOpen || detailsOpen())) return;
    var record = single && allRecords.find(function (r) { return r.uid === selectedRecordUid; });
    if (single && !record) return;
    var groupId = single ? record.groupId : currentGroupId;
    var group = groups.find(function (g) { return g.id === groupId; });
    if (!group) return;
    var now = Date.now();
    var data = single ? Poster.single(groupRecords(groupId), record.uid, group) :
      Poster.review(records, reviewLimit, now, group);
    if (!data) return;
    posterPreview = { data: data, saving: false,
      filename: 'StarCube-' + data.kind + '-' + localDayKey(now) + '-' + now + '.png' };
    el.posterTitle.textContent = single ? '成绩海报' : '复盘海报';
    el.posterCanvas.setAttribute('aria-label', data.puzzle + ' ' + el.posterTitle.textContent +
      (single ? '，成绩 ' : '，有效均时 ') + data.result);
    el.posterThemes.forEach(function (btn) { btn.disabled = false; });
    paintPoster(settings.theme);
    el.posterDialog.showModal();
    el.posterDialog.scrollTop = 0;
    triggerNativeHaptic('tap');
  }

  function closePoster() {
    if (!posterPreview) return;
    posterPreview = null;
    if (el.posterDialog.open) el.posterDialog.close();
    el.posterCanvas.width = el.posterCanvas.height = 0;
    if (!selectedRecordUid) render();
  }

  async function savePoster() {
    var preview = posterPreview;
    if (!preview || preview.saving || el.posterSave.disabled) return;
    preview.saving = true;
    el.posterSave.disabled = true;
    el.posterThemes.forEach(function (btn) { btn.disabled = true; });
    el.posterStatus.textContent = '请选择保存位置…';
    try {
      var base64 = Poster.png(el.posterCanvas);
      var bridge = getNativeBridge();
      if (bridge) {
        if (typeof bridge.exportBinaryFile !== 'function') throw new Error('当前版本不支持保存 PNG');
        var result = await bridge.exportBinaryFile({ filename: preview.filename, mimeType: 'image/png', base64: base64 });
        if (preview !== posterPreview) return;
        if (result && result.status === 'saved') el.posterStatus.textContent = 'PNG 海报已保存';
        else if (result && result.status === 'cancelled') el.posterStatus.textContent = '已取消保存';
        else throw new Error((result && result.message) || '无法写入文件');
      } else {
        var link = document.createElement('a');
        link.href = 'data:image/png;base64,' + base64;
        link.download = preview.filename;
        el.posterDialog.appendChild(link);
        link.click();
        link.remove();
        el.posterStatus.textContent = '已发起 PNG 下载，请检查下载目录';
      }
    } catch (err) {
      if (preview === posterPreview) el.posterStatus.textContent = '保存失败，' + ((err && err.message) || '请重试');
    } finally {
      if (preview === posterPreview) {
        preview.saving = false;
        el.posterSave.disabled = false;
        el.posterThemes.forEach(function (btn) { btn.disabled = false; });
      }
    }
  }

  function openRecord(uid, trigger) {
    showDetail({ kind: 'record', uid: uid }, trigger);
  }

  function closeRecord(event) { closeDetail(event); }

  function renderRecordDialog() {
    if (!selectedRecordUid) return;
    var record = allRecords.find(function (item) { return item.uid === selectedRecordUid; });
    if (!record) {
      el.feedback.textContent = '该成绩已删除，详情已关闭。';
      closeRecord(); return;
    }
    var list = groupRecords(record.groupId);
    var index = list.findIndex(function (item) { return item.uid === record.uid; });
    var group = groups.find(function (item) { return item.id === record.groupId; });
    el.recordClose.textContent = detailCloseLabel();
    el.recordTitle.textContent = '第 ' + (index + 1) + ' 次成绩';
    el.recordGroup.textContent = (group ? group.name : '') + (record.subset ? ' · ' + SCRAMBLE_SUBSETS[record.subset].label : '');
    el.recordResult.textContent = Stats.formatResult(record);
    el.recordResult.classList.toggle('is-dnf', record.penalty === 'dnf');
    el.recordRaw.textContent = Stats.formatMs(record.ms);
    el.recordDate.textContent = new Date(record.at).toLocaleString('zh-CN', { hour12: false });
    el.recordScramble.textContent = record.scramble || '—';
    var hasScramble = !!normalizeScrambleText(record.scramble);
    el.recordCopyScramble.disabled = !hasScramble;
    el.recordCopyScramble.title = hasScramble ? '复制该条打乱公式' : '该次成绩没有可复制的打乱公式';
    el.recordReplayScramble.disabled = !hasScramble || !canEditRecords();
    el.recordReplayScramble.title = hasScramble ? '关闭详情并回到计时页，将当前打乱替换为该条打乱' : '该次成绩没有可用的打乱公式';
    el.recordAo5.textContent = reviewValue(Stats.aoN(list.slice(Math.max(0, index - 4), index + 1), 5));
    el.recordAo5Detail.disabled = index < 4;
    el.recordAo5Detail.title = index < 4 ? '截至该次不足 5 把' : '查看截至该次的 Ao5 明细';
    renderRecordSplits(record);
    [el.recordOk, el.recordPlus, el.recordDnf].forEach(function (button, i) {
      var active = record.penalty === ['ok', '+2', 'dnf'][i];
      button.setAttribute('aria-pressed', String(active)); button.classList.toggle('is-active', active);
    });
    var groupPuzzle = Puzzles ? Puzzles.normalize(group && group.puzzle) : '333';
    var showCrossBox = hasScramble && !!CrossSolver && (groupPuzzle === '333' || groupPuzzle === '333oh');
    if (el.recordCrossSection) {
      el.recordCrossSection.hidden = !showCrossBox;
      if (el.recordOpenCross3D) el.recordOpenCross3D.hidden = !showCrossBox || !el.navFormulas || el.navFormulas.hidden || !window.StarCubeFormulas;
      if (el.recordCrossResult && recordCrossAnalyzedUid !== record.uid) {
        el.recordCrossResult.hidden = true;
        el.recordCrossResult.replaceChildren();
      }
    }
    var tags = Array.isArray(record.tags) ? record.tags : [];
    if (el.recordReviewTags && el.recordReviewTags.querySelectorAll) {
      el.recordReviewTags.querySelectorAll('button').forEach(function (btn) {
        var t = btn.getAttribute('data-review-tag');
        btn.setAttribute('aria-pressed', String(tags.includes(t)));
        btn.disabled = !canEditRecords();
      });
    }
    if (el.recordNoteInput && document.activeElement !== el.recordNoteInput) {
      el.recordNoteInput.value = record.note || '';
    }
    if (el.recordNoteSave) el.recordNoteSave.disabled = !canEditRecords();
  }

  function analyzeRecordCross() {
    if (!selectedRecordUid || !CrossSolver) return;
    var record = allRecords.find(function (item) { return item.uid === selectedRecordUid; });
    if (!record || !el.recordCrossResult) return;
    var solved = CrossSolver.solveAll(record.scramble, { maxSolutions: 1 });
    if (!solved.ok) {
      el.recordCrossResult.hidden = false;
      el.recordCrossResult.textContent = solved.error || '当前打乱暂无法分析 Cross';
      return;
    }
    recordCrossAnalyzedUid = record.uid;
    var best = solved.resultsByColor[solved.bestColor];
    var sol = best.solutions && best.solutions[0];
    var formulaText = ((best.setup ? best.setup + (sol && sol.text ? ' ' : '') : '') + (sol && sol.text ? sol.text : '')).trim() || '无需转动';
    var head = document.createElement('div');
    head.textContent = '推荐 ' + best.label + '十字（' + best.optimalMoves + ' 步最优' + (best.setup ? ' · ' + best.orientation : '') + '）';
    var code = document.createElement('code');
    code.textContent = formulaText;
    el.recordCrossResult.replaceChildren(head, code);
    el.recordCrossResult.hidden = false;
  }

  function toggleRecordReviewTag(tag) {
    if (!selectedRecordUid || !canEditRecords() || !tag) return;
    var uid = selectedRecordUid;
    if (!memoryMode) readStore();
    var record = allRecords.find(function (item) { return item.uid === uid; });
    if (!record) { render(); return; }
    var currentTags = Array.isArray(record.tags) ? record.tags.slice() : [];
    var idx = currentTags.indexOf(tag);
    if (idx >= 0) currentTags.splice(idx, 1);
    else currentTags.push(tag);
    var next = Object.assign({}, record);
    if (currentTags.length) next.tags = currentTags; else delete next.tags;
    try {
      window.StarCubeStore.validateRecord(next);
      saveRecord(next);
      render();
      if (selectedRecordUid) el.recordFeedback.textContent = '已更新复盘标签。';
    } catch (err) {
      if (el.recordFeedback) el.recordFeedback.textContent = err.message;
    }
  }

  function saveRecordReviewNote() {
    if (!selectedRecordUid || !canEditRecords() || !el.recordNoteInput) return;
    var uid = selectedRecordUid;
    if (!memoryMode) readStore();
    var record = allRecords.find(function (item) { return item.uid === uid; });
    if (!record) { render(); return; }
    var text = el.recordNoteInput.value.trim();
    var next = Object.assign({}, record);
    if (text) next.note = text; else delete next.note;
    try {
      window.StarCubeStore.validateRecord(next);
      saveRecord(next);
      render();
      if (selectedRecordUid) el.recordFeedback.textContent = text ? '已保存复盘笔记。' : '已清除复盘笔记。';
      showToast(text ? '已保存复盘笔记' : '已清除复盘笔记');
    } catch (err) {
      if (el.recordFeedback) el.recordFeedback.textContent = err.message;
    }
  }

  // 项目或专项切换后，上下条导航和异步回包都不能带回旧模式的打乱。
  function cancelScrambleRequest() {
    if (genTimer) { clearTimeout(genTimer); genTimer = 0; }
    generating = false;
    pendingRequestId = null;
    genFailed = false;
  }

  function resetScrambleSequence() {
    cancelScrambleRequest();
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
    if (!el.timerMoreMenu || !canChangeGroup() || editingGroup !== null) return;
    timerMoreOpen = !timerMoreOpen;
    el.timerMoreMenu.hidden = !timerMoreOpen;
    if (el.timerMoreBtn) el.timerMoreBtn.setAttribute('aria-expanded', String(timerMoreOpen));
    if (timerMoreOpen) triggerNativeHaptic('tap');
  }

  function restoreScramble(index) {
    cancelScrambleRequest();
    scrambleHistoryIdx = index;
    currentScramble = Object.assign({}, scrambleHistory[index], { requestId: ++requestSerial });
    scrambleUsed = false;
    if (state === 'BOOT' || state === 'STOPPED') state = 'IDLE';
    render();
  }

  function prevScrambleInHistory() {
    closeTimerMoreMenu();
    if (!canChangeGroup() || editingGroup !== null || scrambleHistoryIdx <= 0) return;
    restoreScramble(scrambleHistoryIdx - 1);
    showToast('已切回上一条打乱');
  }

  function nextScrambleInHistory() {
    closeTimerMoreMenu();
    if (!canChangeGroup() || editingGroup !== null) return;
    if (scrambleHistoryIdx < scrambleHistory.length - 1) {
      restoreScramble(scrambleHistoryIdx + 1);
      return;
    }
    newScramble();
  }

  function openManualScrambleDialog() {
    closeTimerMoreMenu();
    if (!el.manualScrambleDialog || detailsOpen() || !canChangeGroup() || editingGroup !== null) return;
    closeMobileSheet();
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
    cancelScrambleRequest();
    activeScramble = null;
    currentScramble = {
      algorithm: cleaned,
      facelets: facelets,
      puzzle: pid,
      requestId: ++requestSerial,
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
    if (!el.manualRecordDialog || detailsOpen() || !canChangeGroup() || editingGroup !== null) return;
    closeMobileSheet();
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
      groupId: currentGroupId,
      ms: ms,
      penalty: penalty,
      scramble: currentCopyableScramble() || '—',
      at: new Date().toISOString()
    };
    if (record.scramble !== '—' && currentScramble && currentScramble.subset) record.subset = currentScramble.subset;
    saveRecord(record);
    if (state === 'BOOT' || state === 'IDLE') state = 'STOPPED';
    closeManualRecordDialog();
    showToast('已添加成绩：' + formatDisplayResult(record));
  }

  function replayRecordScramble() {
    if (!selectedRecordUid || !canEditRecords()) return;
    var record = allRecords.find(function (item) { return item.uid === selectedRecordUid; });
    if (!record) { render(); return; }
    var algorithm = normalizeScrambleText(record.scramble);
    if (!algorithm) return;
    var group = groups.find(function (item) { return item.id === record.groupId; });
    if (group && Puzzles && Puzzles.normalize(group.puzzle || '333') !== currentPuzzleId()) {
      activateGroup(group.id);
      resetScrambleSequence();
    } else {
      cancelScrambleRequest();
    }
    var pid = currentPuzzleId();
    activeScramble = null;
    currentScramble = {
      algorithm: algorithm,
      puzzle: pid,
      facelets: Puzzles ? Puzzles.replayScramble(pid, algorithm) : computeFacelets(algorithm),
      requestId: ++requestSerial,
      source: '重测历史打乱'
    };
    if (record.subset) currentScramble.subset = record.subset;
    pushScrambleHistory(currentScramble);
    scrambleUsed = false;
    if (state === 'BOOT' || state === 'STOPPED') state = 'IDLE';

    // 关闭所有嵌套详情弹窗并切回计时页，保持原有状态机与防误触边界，不自动起表
    selectedRecordUid = null;
    selectedAverage = null;
    detailTrail = [];
    detailRootFocus = null;
    detailRootView = null;
    detailRootScroll = null;
    el.recordContinue.hidden = true;
    el.averageContinue.hidden = true;
    if (el.recordDialog.open) el.recordDialog.close();
    if (el.averageDialog.open) el.averageDialog.close();

    currentView = 'timer';
    if (!undoDeletions.length) undoMessage = '';
    render();
    window.scrollTo(0, 0);
    el.pad.focus({ preventScroll: true });
    el.feedback.textContent = '已载入历史打乱，准备就绪后即可开始计时。';
    showToast('已载入该条打乱，可开始计时');
  }

  function setRecordPenalty(penalty) {
    if (!selectedRecordUid || !['ok', '+2', 'dnf'].includes(penalty) || press || activeScramble || importing || (state !== 'IDLE' && state !== 'STOPPED')) return;
    var uid = selectedRecordUid;
    if (!memoryMode) readStore();
    var record = allRecords.find(function (item) { return item.uid === uid; });
    if (!record) { render(); return; }
    saveRecord(Object.assign({}, record, { penalty: penalty }));
    render();
    if (selectedRecordUid) el.recordFeedback.textContent = memoryMode ? '已在本页修改；请导出备份保存。' : '已保存，统计与曲线已更新。';
  }

  function activeIsReady() {
    return !!activeScramble && (engineDead || (!generating && !genFailed && !scrambleUsed &&
      currentScramble && activeScramble.requestId === currentScramble.requestId));
  }

  function freezeScramble() {
    activeScramble = currentScramble ? { algorithm: currentScramble.algorithm, facelets: currentScramble.facelets,
      puzzle: currentScramble.puzzle || currentPuzzleId(), requestId: currentScramble.requestId } : { algorithm: '—', facelets: null, puzzle: currentPuzzleId(), requestId: null };
    activeScramble.groupId = currentGroupId;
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

  var PHASE_KEYS = ['cross', 'f2l', 'oll', 'pll'];
  var PHASE_LABELS = ['Cross', 'F2L', 'OLL', 'PLL'];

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

  function buildPhaseSegments(values, total) {
    return PHASE_KEYS.map(function (key, index) {
      var seg = document.createElement('span');
      seg.className = 'phase-seg is-' + key;
      seg.setAttribute('data-phase', key);
      seg.style.width = (total > 0 ? Math.round(values[index] / total * 1000) / 10 : 0) + '%';
      return seg;
    });
  }

  function buildPhaseRow(key, label, metaText, valueText, isWeak) {
    var li = document.createElement('li');
    li.className = 'phase-row is-' + key + (isWeak ? ' is-weak' : '');
    var name = document.createElement('span');
    name.className = 'phase-name';
    name.append(document.createElement('i'), document.createTextNode(label));
    var meta = document.createElement('span');
    meta.className = 'phase-meta';
    meta.textContent = metaText;
    var value = document.createElement('span');
    value.className = 'phase-value';
    value.textContent = valueText;
    li.append(name, meta, value);
    return li;
  }

  function renderRecordSplits(record) {
    if (!el.recordSplitsSection) return;
    var splits = record && Array.isArray(record.splits) && record.splits.length === 4 ? record.splits : null;
    el.recordSplitsSection.hidden = !splits;
    if (!splits) {
      recordSplitsRenderedUid = null;
      if (el.recordSplitsBar) el.recordSplitsBar.replaceChildren();
      if (el.recordSplitsList) el.recordSplitsList.replaceChildren();
      return;
    }
    if (recordSplitsRenderedUid === record.uid) return;
    recordSplitsRenderedUid = record.uid;
    var total = splits.reduce(function (sum, value) { return sum + value; }, 0);
    if (el.recordSplitsBar) el.recordSplitsBar.replaceChildren.apply(el.recordSplitsBar, buildPhaseSegments(splits, total));
    if (el.recordSplitsList) {
      el.recordSplitsList.replaceChildren.apply(el.recordSplitsList, PHASE_KEYS.map(function (key, index) {
        return buildPhaseRow(key, PHASE_LABELS[index], Stats.formatMs(splits[index]),
          (total > 0 ? (splits[index] / total * 100).toFixed(1) : '0.0') + '%', false);
      }));
    }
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
    var oldPointer = pointerId;
    pointerId = null;
    pointerGesture = null;
    if (oldPointer !== null) { try { el.pad.releasePointerCapture(oldPointer); } catch (err) {} }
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
    resetTwoHand(false);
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
    el.timer.textContent = settings.hideTimer ? '计时中' : formatDisplayMs(elapsed);
    el.timer.style.color = C.white;
    runRaf = requestAnimationFrame(runFrame);
  }

  function stopRun() {
    if (state !== 'RUNNING') return;
    var ms = Math.max(0, Math.round(performance.now() - runStart));
    audio.stop();
    cancelAnimationFrame(runRaf);
    runRaf = 0;
    // Short drills and full solves have different PBs, even in a shared group.
    var prevGroupRecords = groupRecords(activeScramble.groupId).filter(function (item) {
      return item.subset === activeScramble.subset;
    });
    var prevPb = Stats.personalBest(prevGroupRecords);
    var prevBestAo5 = Stats.bestAo5(prevGroupRecords);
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
    state = 'STOPPED';
    triggerNativeHaptic('stop');
    runStart = 0;
    runPenalty = 'ok';
    usedScramble = '';
    runSplitsActive = false;
    runSplitMarks = null;
    runLastSplitAt = 0;
    activeScramble = null;
    if (engineDead) currentScramble = null;

    var discipline = record.subset ? SCRAMBLE_SUBSETS[record.subset].label : '整拧';
    if (record.penalty !== 'dnf' && prevGroupRecords.length >= 1) {
      var newEff = Stats.effectiveMs(record);
      if (prevPb && newEff < prevPb.value) {
        if (settings.pbSound) audio.playPB();
        var diffSec = ((prevPb.value - newEff) / 1000).toFixed(2);
        celebrateMilestone('🎉 ' + discipline + ' NEW PB · 快 ' + diffSec + 's');
      } else {
        var currAo5 = Stats.aoN(prevGroupRecords.slice(-4).concat(record), 5);
        if (typeof currAo5 === 'number' && prevGroupRecords.length >= 5 && (prevBestAo5 === null || currAo5 < prevBestAo5)) {
          celebrateMilestone('🏆 ' + discipline + ' NEW BEST Ao5 · ' + formatDisplayMs(currAo5));
        }
      }
    }

    render();
    requestScramble(true);
  }

  function isValidAlgorithm(algorithm) {
    var moves = algorithm.split(' ');
    if (moves.length < 1 || moves.length > 22) return false;
    for (var i = 0; i < moves.length; i++) {
      if (!ALG_RE.test(moves[i])) return false;
    }
    return true;
  }

  function acceptScramble(data) {
    if (!generating || pendingRequestId === null || !data || data.requestId !== pendingRequestId ||
        !supportsSubsets(currentPuzzleId()) || (data.subset === undefined ? 'full' : data.subset) !== settings.scrambleSubset ||
        activeScramble || (press && !(state === 'STOPPED' && press.suppressed)) ||
        (state !== 'BOOT' && state !== 'IDLE' && state !== 'STOPPED')) return;
    if (genTimer) {
      clearTimeout(genTimer);
      genTimer = 0;
    }
    var algorithm = String((data && data.algorithm) || '').replace(/\s+/g, ' ').trim();
    var facelets = String((data && data.facelets) || '');
    if (!isValidAlgorithm(algorithm) || !/^[URFDLB]{54}$/.test(facelets)) {
      onGenFailure(new Error('打乱数据校验失败'));
      return;
    }
    for (var faceIndex = 0; faceIndex < FACE_ORDER.length; faceIndex++) {
      var letter = FACE_ORDER[faceIndex];
      if (facelets.charAt(faceIndex * 9 + 4) !== letter || facelets.split(letter).length - 1 !== 9) {
        onGenFailure(new Error('打乱配色数据校验失败'));
        return;
      }
    }
    generating = false;
    genFailed = false;
    currentScramble = { algorithm: algorithm, facelets: facelets, puzzle: currentPuzzleId(), requestId: pendingRequestId };
    if (data.subset && data.subset !== 'full') currentScramble.subset = data.subset;
    pushScrambleHistory(currentScramble);
    pendingRequestId = null;
    scrambleUsed = false;
    if (state === 'BOOT') state = 'IDLE';
    render();
  }

  function onGenFailure(err, requestId) {
    if (requestId !== undefined && requestId !== pendingRequestId) return;
    if (activeScramble || (press && !(state === 'STOPPED' && press.suppressed)) || !generating) return;
    if (genTimer) {
      clearTimeout(genTimer);
      genTimer = 0;
    }
    console.warn('打乱生成失败：' + (err && err.message ? err.message : err));
    generating = false;
    pendingRequestId = null;
    genFailed = true;
    currentScramble = null;
    scrambleUsed = false;
    if (state === 'BOOT') state = 'IDLE';
    render();
  }

  function requestScramble(force) {
    var puzzle = currentPuzzle();
    if (generating || press || activeScramble) return;
    if (state === 'RUNNING' || state === 'INSPECTING' || state === 'READY') return;
    if (!force && scrambleUsed) return;
    if (!puzzle.usesWorker && Puzzles) {
      var generated = Puzzles.generateScramble(puzzle.id);
      if (generated) {
        genFailed = false;
        currentScramble = {
          algorithm: generated.algorithm,
          facelets: generated.facelets,
          puzzle: generated.puzzle,
          requestId: ++requestSerial
        };
        pushScrambleHistory(currentScramble);
        scrambleUsed = false;
        if (state === 'BOOT') state = 'IDLE';
        render();
      }
      return;
    }
    if (engineDead || !engineReady) return;
    generating = true;
    var subset = settings.scrambleSubset;
    var requestId = ++requestSerial;
    pendingRequestId = requestId;
    genFailed = false;
    render();
    genTimer = setTimeout(function () {
      genTimer = 0;
      if (!generating || pendingRequestId !== requestId) return;
      console.warn('打乱生成超时');
      generating = false;
      pendingRequestId = null;
      genFailed = true;
      currentScramble = null;
      scrambleUsed = false;
      if (state === 'BOOT') state = 'IDLE';
      render();
    }, GEN_TIMEOUT);

    if (engineMode === 'worker') {
      if (!worker) {
        onGenFailure(new Error('Worker 不可用'));
        return;
      }
      try {
        worker.postMessage({ cmd: 'scramble', requestId: requestId, subset: subset });
      } catch (err) {
        onGenFailure(err);
      }
      return;
    }

    setTimeout(function () {
      if (!generating || pendingRequestId !== requestId) return;
      try {
        var result = self.StarCubeSolver.scramble({ subset: subset });
        if (!generating || pendingRequestId !== requestId) return;
        result.requestId = requestId;
        result.subset = subset;
        acceptScramble(result);
      } catch (err) {
        onGenFailure(err);
      }
    }, 0);
  }

  function handleWorkerMessage(event) {
    var data = event.data || {};
    if (data.cmd === 'ready') {
      if (engineReady || engineMode !== 'worker') return;
      if (initTimer) {
        clearTimeout(initTimer);
        initTimer = 0;
      }
      engineReady = true;
      engineMode = 'worker';
      render();
      if (currentPuzzle().usesWorker) requestScramble(false);
      return;
    }
    if (data.cmd === 'scramble') {
      acceptScramble(data);
      return;
    }
    if (data.cmd === 'error') {
      if (!engineReady) {
        fallbackToMain(data.message || 'Worker 初始化失败');
      } else {
        onGenFailure(new Error(data.message || 'Worker 运行错误'), data.requestId);
      }
    }
  }

  function handleWorkerError(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!engineReady) {
      fallbackToMain('Worker 启动失败');
    } else {
      onGenFailure(new Error('Worker 运行错误'));
    }
  }

  function fallbackToMain(reason) {
    if (engineReady || engineMode === 'main' || engineMode === 'dead') return;
    console.warn('Worker 不可用，改用主线程：' + reason);
    engineMode = 'main';
    engineFallback = true;
    if (initTimer) {
      clearTimeout(initTimer);
      initTimer = 0;
    }
    if (worker) {
      try { worker.terminate(); } catch (err) {}
      worker = null;
    }
    if (blobUrl) {
      try { URL.revokeObjectURL(blobUrl); } catch (err) {}
      blobUrl = '';
    }
    render();

    setTimeout(function () {
      if (engineMode !== 'main' || engineReady) return;
      try {
        new Function(solverSource)();
        if (!self.StarCubeSolver || typeof self.StarCubeSolver.init !== 'function') {
          throw new Error('求解器加载失败');
        }
        self.StarCubeSolver.init();
        engineReady = true;
        engineFallback = false;
        render();
        if (currentPuzzle().usesWorker) requestScramble(false);
      } catch (err) {
        console.warn('主线程初始化失败：' + (err && err.message ? err.message : err));
        engineMode = 'dead';
        engineDead = true;
        engineReady = false;
        engineFallback = false;
        generating = false;
        currentScramble = null;
        if (state === 'BOOT') state = 'IDLE';
        render();
      }
    }, 60);
  }

  function bootSolver() {
    solverSource = el.solverSrc ? el.solverSrc.textContent : '';
    if (!solverSource || solverSource.length < 1000) {
      engineMode = 'dead';
      engineDead = true;
      if (state === 'BOOT') state = 'IDLE';
      render();
      return;
    }
    var url;
    try {
      url = URL.createObjectURL(new Blob([solverSource], { type: 'text/javascript' }));
    } catch (err) {
      fallbackToMain('Blob 创建失败');
      return;
    }
    try {
      worker = new Worker(url);
    } catch (err) {
      try { URL.revokeObjectURL(url); } catch (revokeErr) {}
      fallbackToMain('Worker 创建失败');
      return;
    }
    blobUrl = url;
    worker.onmessage = handleWorkerMessage;
    worker.onerror = handleWorkerError;
    worker.onmessageerror = handleWorkerError;
    try {
      worker.postMessage({ cmd: 'init' });
    } catch (err) {
      fallbackToMain('Worker 通信失败');
      return;
    }
    initTimer = setTimeout(function () {
      initTimer = 0;
      if (!engineReady) fallbackToMain('初始化超时');
    }, INIT_TIMEOUT);
  }

  function togglePenalty(kind) {
    if (currentView !== 'timer' || detailsOpen()) return;
    if ((state !== 'STOPPED' && state !== 'IDLE') || press || activeScramble || importing || !records.length) return;
    var uid = latestRecord().uid;
    if (!memoryMode) readStore();
    var existing = records.find(function (item) { return item.uid === uid; });
    if (!existing) { render(); return; }
    var record = Object.assign({}, existing);
    if (kind === '+2') {
      record.penalty = record.penalty === '+2' ? 'ok' : '+2';
    } else {
      record.penalty = record.penalty === 'dnf' ? 'ok' : 'dnf';
    }
    saveRecord(record);
    render();
  }

  function deleteLatest() {
    if (currentView !== 'timer' || detailsOpen()) return;
    if ((state !== 'STOPPED' && state !== 'IDLE') || press || activeScramble || importing || !records.length) return;
    deleteRecord(latestRecord().uid);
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
    var button = selectedRecordUid ? el.recordUndo : selectedAverage ? el.averageUndo : el.undoDelete;
    // Long Ao12 dialogs must bring the recovery action into view after deletion.
    if (!button.hidden && !button.disabled) button.focus();
  }

  function deleteRecord(uid) {
    if (!canEditRecords()) return;
    if (!memoryMode) readStore();
    var record = allRecords.find(function (item) { return item.uid === uid; });
    if (!record) { render(); return; }
    var group = groups.find(function (item) { return item.id === record.groupId; });
    var entry = { record: Object.assign({}, record), memoryOnly: memoryMode,
      groupName: group ? group.name : '训练', number: groupRecords(record.groupId).findIndex(function (item) { return item.uid === uid; }) + 1 };
    if (!memoryMode) {
      try { entry.token = store.remove(uid).token; }
      catch (err) {
        var message = '删除未完成，成绩仍保留：' + err.message;
        if (selectedRecordUid) el.recordFeedback.textContent = message;
        else { undoMessage = message; renderUndo(); }
        return;
      }
      readStore();
    } else {
      allRecords = allRecords.filter(function (item) { return item.uid !== uid; });
      dataChanged();
    }
    undoDeletions.push(entry);
    undoMessage = (entry.memoryOnly ? '仅在本页删除「' : '已删除「') + entry.groupName + '」第 ' + entry.number + ' 次 · ' + Stats.formatResult(record) + '。本页可撤销。';
    if (!groupRecords(currentGroupId).length && state === 'STOPPED') state = 'IDLE';
    if (selectedRecordUid === uid) closeRecord(); else render();
    focusUndo();
  }

  function undoDelete() {
    if (!canEditRecords() || !undoDeletions.length) return;
    var entry = undoDeletions[undoDeletions.length - 1];
    try {
      if (!entry.memoryOnly && !memoryMode) readStore();
      var groupExists = entry.record.groupId === window.StarCubeStore.defaultGroupId ||
        groups.some(function (group) { return group.id === entry.record.groupId; });
      if (!groupExists) {
        undoDeletions.pop();
        undoMessage = '未能撤销：该成绩所属的训练已删除。';
        render();
        return;
      }
      if (entry.memoryOnly) {
        if (!allRecords.some(function (item) { return item.uid === entry.record.uid; })) allRecords.push(entry.record);
        allRecords.sort(window.StarCubeStore.compareRecords);
        dataChanged();
      } else {
        var restored = store.restore(entry.record.uid, entry.token);
        if (memoryMode) {
          if (!allRecords.some(function (item) { return item.uid === restored.uid; })) allRecords.push(restored);
          allRecords.sort(window.StarCubeStore.compareRecords);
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
    else if (selectedRecordUid) el.recordClose.focus({ preventScroll: true });
    else if (selectedAverage) el.averageClose.focus({ preventScroll: true });
    else if (currentView === 'timer') el.pad.focus({ preventScroll: true });
    else el.historyToggle.focus({ preventScroll: true });
  }

  function toggleInspection() {
    if (detailsOpen()) return;
    if ((state !== 'IDLE' && state !== 'STOPPED') || press || activeScramble) return;
    settings.inspection = !settings.inspection;
    persistSettings();
    render();
  }

  function cycleTheme() {
    if (detailsOpen() || press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY') return;
    var next = THEMES[(THEMES.indexOf(normalizeTheme(settings.theme)) + 1) % THEMES.length];
    applyTheme(next);
    persistSettings();
    render();
    showToast('已切换主题：' + THEME_META[next].label);
  }

  function newScramble() {
    if (currentView !== 'timer' || detailsOpen()) return;
    if (press || activeScramble) return;
    if (state !== 'IDLE' && state !== 'STOPPED') return;
    if ((currentPuzzle().usesWorker && (engineDead || !engineReady)) || generating) return;
    if (genFailed) {
      requestScramble(true);
      return;
    }
    if (!currentScramble) {
      requestScramble(true);
      return;
    }
    if (scrambleUsed) return;
    requestScramble(true);
  }

  // ===== 计时区快捷手势：仅触控端、仅 IDLE/STOPPED，识别瞬间取消蓄力绝不起表 =====
  function swipeEligible(event) {
    return settings.padGestures && !twoHandEnabled() && event.pointerType === 'touch' && isTouchOnlyUi() &&
      (state === 'IDLE' || state === 'STOPPED') && currentView === 'timer' && !detailsOpen();
  }

  function swipeStillActive() {
    if (!swipe) return false;
    if (state === 'IDLE' || state === 'STOPPED') return true;
    // 按下时是 IDLE/STOPPED、随后进入观察：手势依然有效，识别后连同观察一起取消
    return state === 'INSPECTING' && !!press && press.source === 'pointer';
  }

  function beginSwipe(event) {
    if (!swipeEligible(event)) { swipe = null; hideSwipeHint(); return; }
    if (swipe && swipe.id === event.pointerId) return;
    swipe = { id: event.pointerId, x: event.clientX || 0, y: event.clientY || 0, direction: '' };
  }

  function trackSwipe(event) {
    if (!swipe || swipe.id !== event.pointerId || swipe.direction) return;
    if (!swipeStillActive()) { swipe = null; hideSwipeHint(); return; }
    var dx = (event.clientX || 0) - swipe.x, dy = (event.clientY || 0) - swipe.y;
    var major = Math.max(Math.abs(dx), Math.abs(dy));
    var minor = Math.min(Math.abs(dx), Math.abs(dy));
    if (major < SWIPE_THRESHOLD_PX) return;
    if (minor * SWIPE_AXIS_RATIO > major) return;   // 斜向未锁定轴向，不识别
    swipe.direction = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down');
    // 滑动瞬间取消蓄力与观察，绝不起表
    if (pointerId === event.pointerId || press) abandonPointerGesture();
    showSwipeHint(swipe.direction);
  }

  function finishSwipe(event) {
    if (!swipe || swipe.id !== event.pointerId) return;
    var direction = swipe.direction;
    swipe = null;
    hideSwipeHint();
    if (event.type === 'pointercancel' || !direction) return;
    if (state !== 'IDLE' && state !== 'STOPPED') return;
    runSwipeAction(direction);
  }

  function runSwipeAction(direction) {
    if (press || activeScramble || importing) return;
    if (direction === 'left') {
      if (!records.length) { showToast('暂无可删除的成绩'); return; }
      deleteLatest();
      triggerNativeHaptic('warn');
      showToast('已删除最新成绩');
      return;
    }
    if (direction === 'right') {
      if (!records.length) { showToast('暂无可标记的成绩'); return; }
      togglePenalty('+2');
      triggerNativeHaptic('tap');
      showToast(swipeToast(direction));
      return;
    }
    if (direction === 'down') {
      if (!records.length) { showToast('暂无可标记的成绩'); return; }
      togglePenalty('dnf');
      triggerNativeHaptic('warn');
      showToast(swipeToast(direction));
      return;
    }
    if (direction === 'up') {
      var puzzle = currentPuzzle();
      var canRefresh = !generating && (!puzzle.usesWorker || (engineReady && !engineDead)) &&
        (genFailed || !currentScramble || !scrambleUsed);
      if (!canRefresh) return;
      newScramble();
      triggerNativeHaptic('tap');
      showToast('已换一条打乱');
    }
  }

  function swipeToast(direction) {
    var latest = latestRecord();
    if (direction === 'left') return '已删除最新成绩';
    if (direction === 'right') return latest && latest.penalty === '+2' ? '最新成绩已加 +2' : '已取消 +2';
    if (direction === 'down') return latest && latest.penalty === 'dnf' ? '最新成绩已判 DNF' : '已取消 DNF';
    return '已换一条打乱';
  }

  function showSwipeHint(direction) {
    if (el.padSwipeHint) {
      el.padSwipeHint.textContent = SWIPE_HINT_TEXT[direction] || '';
      if (el.padSwipeHint.classList) el.padSwipeHint.classList.add('is-visible');
    }
    if (el.pad && el.pad.dataset) el.pad.dataset.swipe = direction;
  }

  function hideSwipeHint() {
    if (el.padSwipeHint && el.padSwipeHint.classList) el.padSwipeHint.classList.remove('is-visible');
    if (el.pad && el.pad.dataset && el.pad.dataset.swipe) delete el.pad.dataset.swipe;
  }

  // ===== 双手放屏起表（Stackmat 模拟）：左右两区各一指同时按住才就绪，双手同时抬起才起表 =====
  function twoHandEnabled() {
    return settings.twoHandStart && isTouchOnlyUi();
  }

  function twoHandZone(event) {
    var rect = el.pad && typeof el.pad.getBoundingClientRect === 'function' ? el.pad.getBoundingClientRect() : null;
    var center = rect && rect.width ? rect.left + rect.width / 2 : (window.innerWidth || 0) / 2;
    return (event.clientX || 0) < center ? 'left' : 'right';
  }

  function renderTwoHand() {
    if (!el.twoHandZones || !el.twoHandZones.dataset) return;
    el.twoHandZones.dataset.left = twoHand.left === null ? 'idle' : 'down';
    el.twoHandZones.dataset.right = twoHand.right === null ? 'idle' : 'down';
  }

  function abortTwoHandPress() {
    if (state === 'INSPECTING' && press && press.source === 'pointer' && press.suppressed) cancelInspection();
    else if (press && press.source === 'pointer') abortPress();
  }

  function resetTwoHand(cancel) {
    clearTimeout(twoHand.releaseTimer);
    twoHand.releaseTimer = 0;
    twoHand.left = null;
    twoHand.right = null;
    twoHand.active = false;
    if (cancel) abortTwoHandPress();
    renderTwoHand();
  }

  function finishTwoHandStart() {
    clearTimeout(twoHand.releaseTimer);
    twoHand.releaseTimer = 0;
    twoHand.left = null;
    twoHand.right = null;
    twoHand.active = false;
    renderTwoHand();
    endPress('pointer');
  }

  function armTwoHandRelease() {
    clearTimeout(twoHand.releaseTimer);
    twoHand.releaseTimer = setTimeout(function () {
      twoHand.releaseTimer = 0;
      if (!twoHand.active || state !== 'READY') return;
      // 另一只手迟迟不抬：视为误触，取消就绪而不是起表
      twoHand.active = false;
      abortTwoHandPress();
      renderTwoHand();
    }, TWO_HAND_RELEASE_MS);
  }

  function twoHandDown(event) {
    if (!twoHandEnabled() || event.pointerType !== 'touch') return false;
    // 双手模式下计时区不再接受单指起表（计时中停表仍走既有的任意轻拍路径）
    if (currentView !== 'timer' || detailsOpen() || importing || editingGroup !== null) return true;
    if (state !== 'IDLE' && state !== 'STOPPED' && state !== 'INSPECTING') return true;
    if (state !== 'INSPECTING' && !canStart()) return true;
    var zone = twoHandZone(event);
    if (twoHand[zone] !== null) return true;
    twoHand[zone] = event.pointerId;
    triggerNativeHaptic('tap');
    if (twoHand.left !== null && twoHand.right !== null && !twoHand.active) {
      twoHand.active = true;
      if (!press) beginPress('pointer');
      // 观察已由按下触发且双手仍在屏上：直接转入蓄力，不必抬手重按
      if (press && press.source === 'pointer' && press.suppressed && state === 'INSPECTING') {
        press = null;
        beginPress('pointer');
      }
    }
    renderTwoHand();
    renderTimerAndPad();
    return true;
  }

  function twoHandRelease(event) {
    if (twoHand.left === null && twoHand.right === null) return;
    var id = event.pointerId;
    if (twoHand.left !== id && twoHand.right !== id) return;
    if (event.type === 'pointercancel') { resetTwoHand(true); renderTimerAndPad(); return; }
    if (twoHand.left === id) twoHand.left = null; else twoHand.right = null;
    var bothUp = twoHand.left === null && twoHand.right === null;
    if (twoHand.active) {
      if (state === 'READY') {
        if (bothUp) { finishTwoHandStart(); return; }
        armTwoHandRelease();
      } else {
        // 蓄力未就绪就抬手：取消本次蓄力，留在屏上的那只手仍可等另一只补上
        twoHand.active = false;
        abortTwoHandPress();
      }
    }
    renderTwoHand();
    renderTimerAndPad();
  }

  function trackTouchStart(event) {
    if (event.pointerType !== 'touch') return;
    touchContacts.add(event.pointerId);
    // 手机一屏沉浸模式允许双手起停表与掌缘轻触，不再因多指强制断触
    if (!isTouchOnlyUi() && touchContacts.size > 1) {
      touchGestureBlocked = true;
      abandonPointerGesture();
    }
  }

  function releaseTouchContact(event) {
    if (event.pointerType !== 'touch') return;
    touchContacts.delete(event.pointerId);
    if (!touchContacts.size) touchGestureBlocked = false;
  }

  function abandonPointerGesture() {
    var oldPointer = pointerId;
    pointerId = null;
    pointerGesture = null;
    // A cancelled first touch must not leave the observation it just started
    // running. A later cancelled preparation preserves an existing observation.
    if (state === 'INSPECTING' && press && press.source === 'pointer' && press.suppressed) cancelInspection();
    else if (press && press.source === 'pointer') abortPress();
    if (oldPointer !== null) { try { el.pad.releasePointerCapture(oldPointer); } catch (err) {} }
  }

  function abortInput() {
    touchContacts.clear();
    touchGestureBlocked = false;
    swipe = null;
    hideSwipeHint();
    var waitingForThumb = !press && (twoHand.left !== null || twoHand.right !== null);
    resetTwoHand(false);
    abortPress();
    if (waitingForThumb) renderTimerAndPad();
  }

  function getPointerPress(event) {
    trackTouchStart(event);
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    var touchMode = isTouchOnlyUi();
    // 手机计时中任意手指拍屏都能立刻停表，避免双手拍表漏停
    if (touchMode && state === 'RUNNING') {
      if (currentView !== 'timer' || detailsOpen() || importing || editingGroup !== null) return;
      // 被防抖忽略的触点不能接管上一段的抬手事件。
      if (press) return;
      beginPress('pointer');
      if (!press) return;
      pointerId = event.pointerId;
      pointerGesture = { x: event.clientX || 0, y: event.clientY || 0, type: event.pointerType };
      return;
    }
    if (twoHandDown(event)) return;
    if (!touchMode && event.pointerType === 'touch' && (touchGestureBlocked || touchContacts.size > 1)) return;
    if (currentView !== 'timer' || detailsOpen() || importing || editingGroup !== null) return;
    if (pointerId !== null || (swipe && swipe.direction)) return;
    if (press && press.source !== 'pointer') return;
    beginSwipe(event);
    pointerId = event.pointerId;
    pointerGesture = { x: event.clientX || 0, y: event.clientY || 0, type: event.pointerType };
    try { el.pad.setPointerCapture(event.pointerId); } catch (err) {}
    if (event.pointerType === 'mouse' && event.cancelable) event.preventDefault();
    beginPress('pointer');
  }

  function movePointer(event) {
    if (pointerId !== event.pointerId || !pointerGesture || pointerGesture.type === 'mouse') return;
    // 手机一屏模式：一旦进入 READY 变绿状态后永不因手指微移断触；蓄力中放宽容差至 80px
    var touchMode = isTouchOnlyUi();
    if (touchMode && (state === 'READY' || state === 'RUNNING')) return;
    var limit = touchMode ? 80 : TOUCH_MOVE_PX;
    var dx = (event.clientX || 0) - pointerGesture.x, dy = (event.clientY || 0) - pointerGesture.y;
    if (dx * dx + dy * dy >= limit * limit) abandonPointerGesture();
  }

  function releasePointer(event) {
    releaseTouchContact(event);
    if (pointerId !== event.pointerId) return;
    pointerId = null;
    pointerGesture = null;
    endPress('pointer');
    try { el.pad.releasePointerCapture(event.pointerId); } catch (err) {}
  }

  function cancelPointer(event) {
    if (event.type === 'pointercancel') releaseTouchContact(event);
    // Android WebView 专注模式淡出重绘时偶发 lostpointercapture，手机端忽略该误报避免断触
    if (event.type === 'lostpointercapture' && isTouchOnlyUi()) return;
    if (pointerId !== event.pointerId) return;
    abandonPointerGesture();
  }

  function csvFilenamePart(text, fallback) {
    var cleaned = String(text || '').trim().replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    return cleaned || fallback;
  }

  function localDayKey(ms) {
    var date = new Date(ms);
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }

  function getNativeBridge() {
    return typeof window !== 'undefined' && window.StarCubeNative ? window.StarCubeNative : null;
  }

  function normalizeVersionLabel(version) {
    var text = String(version || '').trim();
    if (!text) return '';
    return /^[vV]/.test(text) ? 'v' + text.slice(1) : 'v' + text;
  }

  function parseVersionParts(version) {
    var cleaned = String(version || '').trim().replace(/^[vV]/, '').split(/[-+]/)[0];
    if (!cleaned) return [];
    return cleaned.split('.').map(function (part) {
      var n = parseInt(part, 10);
      return Number.isFinite(n) ? n : 0;
    });
  }

  function compareVersionTags(current, latest) {
    var a = parseVersionParts(current);
    var b = parseVersionParts(latest);
    var len = Math.max(a.length, b.length);
    for (var i = 0; i < len; i++) {
      var av = i < a.length ? a[i] : 0;
      var bv = i < b.length ? b[i] : 0;
      if (bv !== av) return bv > av ? 1 : -1;
    }
    return 0;
  }

  function initAboutSection() {
    var nativeBridge = getNativeBridge();
    if (!nativeBridge) return;
    if (typeof nativeBridge.getVersion === 'function') {
      try { currentAppVersion = String(nativeBridge.getVersion() || '').trim(); } catch (err) {}
    }
    if (el.aboutVersion && currentAppVersion) {
      el.aboutVersion.textContent = normalizeVersionLabel(currentAppVersion);
    }
    if (el.aboutActions && typeof nativeBridge.checkUpdate === 'function') {
      el.aboutActions.hidden = false;
    }
  }

  function formatMegabytes(bytes) {
    return (Math.max(0, Number(bytes) || 0) / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function resetUpdateProgress() {
    if (el.updateProgressWrap) el.updateProgressWrap.hidden = true;
    if (el.updateProgressFill && el.updateProgressFill.style) el.updateProgressFill.style.width = '0%';
  }

  function checkForAppUpdate() {
    var nativeBridge = getNativeBridge();
    if (!nativeBridge || typeof nativeBridge.checkUpdate !== 'function' || checkingUpdate || downloadingUpdate) return;
    checkingUpdate = true;
    pendingUpdateUrl = '';
    pendingReleaseHtmlUrl = '';
    pendingUpdateAssetName = '';
    pendingUpdateIsApk = false;
    pendingUpdateLabel = '';
    resetUpdateProgress();
    if (el.checkUpdateBtn) {
      el.checkUpdateBtn.disabled = true;
      el.checkUpdateBtn.textContent = '检查中…';
    }
    if (el.downloadUpdateBtn) { el.downloadUpdateBtn.hidden = true; el.downloadUpdateBtn.disabled = false; }
    if (el.openReleaseBtn) el.openReleaseBtn.hidden = true;
    if (el.updateNotes) { el.updateNotes.hidden = true; el.updateNotes.textContent = ''; }
    if (el.updateStatus) el.updateStatus.textContent = '正在连接 GitHub 检查最新版本…';

    Promise.resolve().then(function () {
      return nativeBridge.checkUpdate();
    }).then(function (result) {
      checkingUpdate = false;
      if (el.checkUpdateBtn) {
        el.checkUpdateBtn.disabled = false;
        el.checkUpdateBtn.textContent = '检查更新';
      }
      if (!result || result.status === 'offline') {
        var offlineMsg = (result && result.message) || '当前未联网，离线模式不影响练习；联网后可再次检查更新';
        if (el.updateStatus) el.updateStatus.textContent = offlineMsg;
        showToast('当前处于离线状态');
        return;
      }
      if (result.status !== 'ok') {
        var errMsg = result.message || '检查更新失败，请稍后再试';
        if (el.updateStatus) el.updateStatus.textContent = errMsg;
        if (result.htmlUrl && el.downloadUpdateBtn) {
          pendingUpdateUrl = result.htmlUrl;
          pendingReleaseHtmlUrl = result.htmlUrl;
          pendingUpdateIsApk = false;
          el.downloadUpdateBtn.textContent = '查看 Releases';
          el.downloadUpdateBtn.hidden = false;
        }
        showToast('检查更新失败');
        return;
      }

      var latestTag = String(result.tag || '').trim();
      var latestLabel = normalizeVersionLabel(latestTag);
      var currentLabel = normalizeVersionLabel(currentAppVersion || '1.0.0');
      if (latestTag && compareVersionTags(currentAppVersion || '0.0.0', latestTag) > 0) {
        pendingUpdateUrl = result.downloadUrl || result.htmlUrl || '';
        pendingReleaseHtmlUrl = result.htmlUrl || pendingUpdateUrl;
        pendingUpdateAssetName = String(result.assetName || ('StarCube-' + latestLabel + '.apk'));
        pendingUpdateIsApk = !!(result.isApk || /\.apk(?:$|\?)/i.test(pendingUpdateUrl));
        pendingUpdateLabel = latestLabel;
        var canInAppDownload = pendingUpdateIsApk && typeof nativeBridge.downloadUpdate === 'function';
        if (el.updateStatus) {
          el.updateStatus.textContent = '发现新版本 ' + latestLabel + '（当前 ' + currentLabel + '）。更新前建议先导出备份。';
        }
        if (el.downloadUpdateBtn && pendingUpdateUrl) {
          el.downloadUpdateBtn.textContent = canInAppDownload ? ('下载并安装 ' + latestLabel) : ('下载 ' + latestLabel);
          el.downloadUpdateBtn.hidden = false;
        }
        var notes = String(result.notes || '').trim();
        if (el.updateNotes && notes) {
          el.updateNotes.textContent = notes.length > 360 ? notes.slice(0, 360) + '…' : notes;
          el.updateNotes.hidden = false;
        }
        showToast('发现新版本 ' + latestLabel);
      } else {
        if (el.updateStatus) {
          el.updateStatus.textContent = '当前已是最新版本（' + (currentLabel || latestLabel) + '）。';
        }
        showToast('当前已是最新版本');
      }
    }, function () {
      checkingUpdate = false;
      if (el.checkUpdateBtn) {
        el.checkUpdateBtn.disabled = false;
        el.checkUpdateBtn.textContent = '检查更新';
      }
      if (el.updateStatus) el.updateStatus.textContent = '检查更新失败，请稍后再试';
      showToast('检查更新失败');
    });
  }

  function startAppUpdateDownload() {
    var nativeBridge = getNativeBridge();
    if (!pendingUpdateUrl || !nativeBridge || downloadingUpdate) return;
    if (pendingUpdateIsApk && typeof nativeBridge.downloadUpdate === 'function') {
      downloadingUpdate = true;
      if (el.checkUpdateBtn) el.checkUpdateBtn.disabled = true;
      if (el.downloadUpdateBtn) {
        el.downloadUpdateBtn.disabled = true;
        el.downloadUpdateBtn.textContent = '下载中…';
      }
      if (el.openReleaseBtn) el.openReleaseBtn.hidden = true;
      if (el.updateProgressWrap) el.updateProgressWrap.hidden = false;
      if (el.updateProgressFill && el.updateProgressFill.style) el.updateProgressFill.style.width = '4%';
      if (el.updateStatus) el.updateStatus.textContent = '正在下载 ' + (pendingUpdateLabel || '新版') + ' 安装包…';

      Promise.resolve().then(function () {
        return nativeBridge.downloadUpdate({
          url: pendingUpdateUrl,
          filename: pendingUpdateAssetName || 'StarCube-update.apk',
          onProgress: function (info) {
            if (!info) return;
            var pct = info.percent;
            if (pct >= 0 && el.updateProgressFill && el.updateProgressFill.style) {
              el.updateProgressFill.style.width = Math.max(4, Math.min(100, pct)) + '%';
            }
            if (el.updateStatus) {
              if (info.total > 0 && pct >= 0) {
                el.updateStatus.textContent = '正在下载：' + formatMegabytes(info.loaded) + ' / ' + formatMegabytes(info.total) + '（' + pct + '%）';
              } else {
                el.updateStatus.textContent = '正在下载：已下载 ' + formatMegabytes(info.loaded) + '…';
              }
            }
          }
        });
      }).then(function (result) {
        downloadingUpdate = false;
        if (el.checkUpdateBtn) el.checkUpdateBtn.disabled = false;
        if (el.downloadUpdateBtn) {
          el.downloadUpdateBtn.disabled = false;
          el.downloadUpdateBtn.textContent = '重新下载 ' + (pendingUpdateLabel || '更新');
        }
        if (result && result.status === 'installing') {
          if (el.updateProgressFill && el.updateProgressFill.style) el.updateProgressFill.style.width = '100%';
          if (el.updateStatus) el.updateStatus.textContent = '下载完成，正在拉起系统安装界面…';
          showToast('已下载，正在打开安装器');
        } else if (result && result.status === 'need_permission') {
          if (el.updateProgressFill && el.updateProgressFill.style) el.updateProgressFill.style.width = '100%';
          if (el.updateStatus) el.updateStatus.textContent = result.message || '请先在系统设置中允许 StarCube 安装应用，返回后将自动继续';
          showToast('请允许安装未知应用');
        } else {
          resetUpdateProgress();
          if (el.updateStatus) el.updateStatus.textContent = (result && result.message) || '应用内下载失败，可重试或改用浏览器打开下载。';
          if (el.openReleaseBtn && pendingReleaseHtmlUrl) el.openReleaseBtn.hidden = false;
          showToast('下载失败');
        }
      }, function () {
        downloadingUpdate = false;
        resetUpdateProgress();
        if (el.checkUpdateBtn) el.checkUpdateBtn.disabled = false;
        if (el.downloadUpdateBtn) {
          el.downloadUpdateBtn.disabled = false;
          el.downloadUpdateBtn.textContent = '重新下载 ' + (pendingUpdateLabel || '更新');
        }
        if (el.updateStatus) el.updateStatus.textContent = '应用内下载失败，可重试或改用浏览器打开下载。';
        if (el.openReleaseBtn && pendingReleaseHtmlUrl) el.openReleaseBtn.hidden = false;
        showToast('下载失败');
      });
      return;
    }

    if (typeof nativeBridge.openUrl === 'function') {
      if (nativeBridge.openUrl(pendingUpdateUrl)) {
        showToast('正在打开下载页面…');
      } else {
        showToast('无法打开下载链接');
      }
    }
  }

  function exportHistoryCsv() {
    if (el.exportHistoryCsv.disabled || !canChangeGroup() || editingGroup !== null) return;
    if (!memoryMode) readStore();
    var now = Date.now();
    var filtered = Review.filterHistory(records, reviewLimit, now);
    if (!filtered.entries.length) {
      el.feedback.textContent = '当前筛选范围内没有可导出的成绩。';
      render();
      return;
    }
    var group = groups.find(function (item) { return item.id === currentGroupId; });
    var groupName = group ? group.name : '默认训练';
    var scopeLabel = filtered.range ? filtered.range.currentLabel : '全部历史';
    var scopeFile = filtered.range ? (filtered.range.mode === 'today' ? '今天' : filtered.range.mode === '30days' ? '最近30天' : '最近7天') : '全部';
    var csv = Review.historyCsv(filtered.entries);
    var filename = 'starcube-' + csvFilenamePart(groupName, '训练') + '-' + scopeFile + '-' + localDayKey(now) + '.csv';
    var count = filtered.entries.length;
    var nativeBridge = getNativeBridge();
    if (nativeBridge && typeof nativeBridge.exportFile === 'function') {
      el.feedback.textContent = '请选择 CSV 保存位置…';
      render();
      Promise.resolve().then(function () {
        return nativeBridge.exportFile({ filename: filename, mimeType: 'text/csv', content: csv });
      }).then(function (result) {
        if (result && result.status === 'saved') {
          el.feedback.textContent = '已保存 CSV：「' + groupName + '」' + scopeLabel + '，共 ' + count + ' 条成绩。';
          showToast('已保存 CSV（' + count + ' 条成绩）');
        } else if (result && result.status === 'cancelled') {
          el.feedback.textContent = '已取消 CSV 导出。';
          showToast('已取消 CSV 导出');
        } else {
          var message = (result && result.message) || '未能保存文件';
          el.feedback.textContent = 'CSV 导出失败：' + message;
          showToast('CSV 导出失败');
        }
        render();
      }, function (err) {
        el.feedback.textContent = 'CSV 导出失败：' + ((err && err.message) || '未知错误');
        showToast('CSV 导出失败');
        render();
      });
      return;
    }
    try {
      var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      var link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      el.feedback.textContent = '已发起 CSV 导出：「' + groupName + '」' + scopeLabel + '，共 ' + count + ' 条成绩。请确认文件已保存。';
      showToast('已导出 CSV（' + count + ' 条成绩）');
    } catch (err) {
      el.feedback.textContent = 'CSV 导出失败：' + err.message;
      showToast('CSV 导出失败');
    }
    render();
  }

  function exportData() {
    if (el.exportBtn.disabled) return;
    if (!memoryMode) readStore();
    var payload = store.exportData({ groups: groups, records: allRecords });
    payload.exportedAt = new Date().toISOString();
    var jsonText = JSON.stringify(payload, null, 2);
    var filename = 'starcube-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    var groupCount = groups.length;
    var recordCount = allRecords.length;
    backup.observe(payload.records, payload.groups, payload.formulaStudy, payload.formulaTrainer);
    var markExported = backup.captureExport();
    var nativeBridge = getNativeBridge();
    if (nativeBridge && typeof nativeBridge.exportFile === 'function') {
      el.feedback.textContent = '请选择备份文件保存位置…';
      if (deletingGroupId && el.groupDeleteFeedback) {
        el.groupDeleteFeedback.textContent = '请选择全量 JSON 备份保存位置…';
      }
      render();
      Promise.resolve().then(function () {
        return nativeBridge.exportFile({ filename: filename, mimeType: 'application/json', content: jsonText });
      }).then(function (result) {
        if (result && result.status === 'saved') {
          markExported();
          el.feedback.textContent = '已保存备份：全部 ' + groupCount + ' 个训练、' + recordCount + ' 条成绩及可恢复的原始备份。';
          if (deletingGroupId && el.groupDeleteFeedback) {
            el.groupDeleteFeedback.textContent = '已保存全量 JSON 备份，现在可以放心确认删除。';
          }
          showToast('已保存备份（' + recordCount + ' 条成绩）');
        } else if (result && result.status === 'cancelled') {
          el.feedback.textContent = '已取消备份导出。';
          if (deletingGroupId && el.groupDeleteFeedback) {
            el.groupDeleteFeedback.textContent = '已取消备份保存。';
          }
          showToast('已取消备份导出');
        } else {
          var message = (result && result.message) || '未能保存文件';
          el.feedback.textContent = '导出失败：' + message;
          if (deletingGroupId && el.groupDeleteFeedback) {
            el.groupDeleteFeedback.textContent = '导出失败：' + message;
          }
          showToast('备份导出失败');
        }
        render();
      }, function (err) {
        var message = (err && err.message) || '未知错误';
        el.feedback.textContent = '导出失败：' + message;
        if (deletingGroupId && el.groupDeleteFeedback) {
          el.groupDeleteFeedback.textContent = '导出失败：' + message;
        }
        showToast('备份导出失败');
        render();
      });
      return;
    }
    try {
      var url = URL.createObjectURL(new Blob([jsonText], { type: 'application/json' }));
      var link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      markExported();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      el.feedback.textContent = '已发起下载：全部 ' + groupCount + ' 个训练、' + recordCount + ' 条成绩及可恢复的原始备份。请确认文件已保存。';
      if (deletingGroupId && el.groupDeleteFeedback) {
        el.groupDeleteFeedback.textContent = '已发起全量 JSON 备份下载，请确认文件保存后再确认删除。';
      }
      showToast('已导出备份（' + recordCount + ' 条成绩）');
    } catch (err) {
      el.feedback.textContent = '导出失败：' + err.message;
      if (deletingGroupId && el.groupDeleteFeedback) {
        el.groupDeleteFeedback.textContent = '导出失败：' + err.message;
      }
      showToast('备份导出失败');
    }
    render();
  }

  function importData() {
    var file = el.importFile.files && el.importFile.files[0];
    if (!file) return;
    if (el.importBtn.disabled || importing) { el.importFile.value = ''; return; }
    if (file.size > 10 * 1024 * 1024) {
      el.feedback.textContent = '文件超过 10 MB，请拆分后导入。';
      showToast('文件超过 10 MB');
      el.importFile.value = '';
      return;
    }
    importing = true;
    el.feedback.textContent = '正在校验备份…';
    render();
    file.text().then(function (raw) {
      var parsed = window.StarCubeImporters.parse(raw, file.name);
      var result = store.importRecords(parsed.backup);
      var skipped = result.skipped + (parsed.stats.skipped || 0);
      var importedGroups = parsed.stats.source === 'starcube' ? 0 : parsed.backup.groups.length;
      readStore();
      if (result.formulaStudyAdded && formulaPractice) formulaPractice.refreshStudy();
      el.feedback.textContent = '已导入 ' + result.added + ' 条，跳过 ' + skipped + ' 条重复、已删除或损坏成绩' +
        (result.conflicts ? '，保留 ' + result.conflicts + ' 条编号冲突成绩' : '') +
        '；新增 ' + result.groupsAdded + ' 个训练' +
        (importedGroups ? '，合并 ' + Math.max(0, importedGroups - result.groupsAdded) + ' 个外部训练' : '') +
        (result.groupConflicts ? '，另存 ' + result.groupConflicts + ' 个 ID 冲突训练' : '') +
        (result.recoveredGroups ? '，恢复 ' + result.recoveredGroups + ' 个缺失分组' : '') + '（同名训练保留独立身份）。' +
        (result.formulaStudyAdded ? '已补充 ' + result.formulaStudyAdded + ' 条公式的学习数据。' : '');
      showToast('已导入 ' + result.added + ' 条成绩');
    }).catch(function (err) {
      if (err.partial) readStore();
      el.feedback.textContent = '导入失败：' + err.message;
      showToast('导入失败');
    }).finally(function () {
      importing = false;
      el.importFile.value = '';
      render();
    });
  }

  function bindEvents() {
    function editableTarget(event) {
      var target = event.target;
      return event.isComposing || (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName)));
    }
    window.addEventListener('keydown', function (event) {
      if (detailsOpen() || el.scrambleSubsetDialog.open || netPreviewOpen || activeMobileSheet) return;
      if (currentView === 'review' && !el.coachEditor.hidden && event.key === 'Escape') {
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
      if (currentView !== 'timer') return;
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

    window.addEventListener('blur', function () { audio.stop(); abortInput(); });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { audio.stop(); abortInput(); }
      refreshReviewPanels();
    });
    window.addEventListener('focus', refreshReviewPanels);

    window.addEventListener('pointerdown', trackTouchStart, true);
    el.pad.addEventListener('pointerdown', getPointerPress);
    el.pad.addEventListener('pointermove', movePointer);
    el.pad.addEventListener('pointermove', trackSwipe);
    el.pad.addEventListener('pointerup', releasePointer);
    el.pad.addEventListener('pointerup', finishSwipe);
    el.pad.addEventListener('pointerup', twoHandRelease);
    el.pad.addEventListener('pointercancel', cancelPointer);
    el.pad.addEventListener('pointercancel', finishSwipe);
    el.pad.addEventListener('pointercancel', twoHandRelease);
    el.pad.addEventListener('lostpointercapture', cancelPointer);
    el.pad.addEventListener('contextmenu', function (event) { event.preventDefault(); });
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointerup', finishSwipe);
    window.addEventListener('pointerup', twoHandRelease);
    window.addEventListener('pointercancel', cancelPointer);
    window.addEventListener('pointercancel', finishSwipe);
    window.addEventListener('pointercancel', twoHandRelease);

    el.navTimer.addEventListener('click', function () { switchView('timer'); });
    if (el.navRecords) el.navRecords.addEventListener('click', function () { switchView('records'); });
    el.navReview.addEventListener('click', function () { switchView('review'); });
    if (el.reviewHeatmap) el.reviewHeatmap.addEventListener('click', function (event) {
      var cell = event.target && event.target.closest ? event.target.closest('.heatmap-cell') : null;
      if (cell && el.reviewHeatmapInfo) {
        el.reviewHeatmapInfo.textContent = cell.getAttribute('data-day-info') || '';
      }
    });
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
        openMobileSheet('settings');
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
    if (el.recordsFilters && el.recordsFilters.querySelectorAll) {
      el.recordsFilters.querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var f = btn.getAttribute('data-filter');
          if (!f) return;
          recordsFilter = f;
          recordsPageLimit = 60;
          renderRecordsView();
        });
      });
    }
    if (el.recordsSortBtn) el.recordsSortBtn.addEventListener('click', function () {
      recordsSort = recordsSort === 'latest' ? 'fastest' : 'latest';
      recordsPageLimit = 60;
      renderRecordsView();
    });
    if (el.recordsCsvBtn) el.recordsCsvBtn.addEventListener('click', exportHistoryCsv);
    if (el.recordsMoreBtn) el.recordsMoreBtn.addEventListener('click', function () {
      recordsPageLimit += 60;
      renderRecordsView();
    });
    if (el.recordsGrid) el.recordsGrid.addEventListener('click', function (event) {
      if (currentView !== 'records') return;
      var button = event.target.closest('[data-record-uid]');
      if (button) openRecord(button.getAttribute('data-record-uid'), button);
    });
    el.navFormulas.hidden = !window.StarCubeFormulas;
    el.navFormulas.addEventListener('click', function () { switchView('formulas'); });
    window.addEventListener('resize', syncNavIndicator);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(syncNavIndicator);
    attachPullToDismiss(el.trainingPanel, {
      isOpen: function () { return activeMobileSheet === 'groups'; },
      onDismiss: closeMobileSheet,
      backdrop: el.mobileSheetBackdrop,
      headerSelector: '.sheet-head'
    });
    attachPullToDismiss(el.settingsPanel, {
      isOpen: function () { return activeMobileSheet === 'settings'; },
      onDismiss: closeMobileSheet,
      backdrop: el.mobileSheetBackdrop,
      headerSelector: '.sheet-head'
    });
    el.recordPosterBtn.addEventListener('click', function () { openPoster(true); });
    el.reviewPosterBtn.addEventListener('click', function () { openPoster(false); });
    el.posterThemes.forEach(function (btn, i) {
      btn.addEventListener('click', function () { paintPoster(THEMES[i]); });
    });
    el.posterSave.addEventListener('click', savePoster);
    el.posterClose.addEventListener('click', closePoster);
    el.posterDialog.addEventListener('cancel', function (event) { event.preventDefault(); closePoster(); });
    el.posterDialog.addEventListener('close', function () { if (!el.posterDialog.open) closePoster(); });
    el.posterDialog.addEventListener('click', function (event) { if (event.target === el.posterDialog) closePoster(); });
    attachPullToDismiss(el.posterDialog, {
      isOpen: function () { return el.posterDialog.open; },
      onDismiss: closePoster,
      headerSelector: '.record-heading'
    });
    attachPullToDismiss(el.recordDialog, {
      isOpen: function () { return !!(el.recordDialog && el.recordDialog.open); },
      onDismiss: closeDetail,
      headerSelector: '.record-heading'
    });
    attachPullToDismiss(el.averageDialog, {
      isOpen: function () { return !!(el.averageDialog && el.averageDialog.open); },
      onDismiss: closeAverage,
      headerSelector: '.record-heading'
    });
    attachPullToDismiss(el.netPreviewDialog, {
      isOpen: function () { return !!(el.netPreviewDialog && el.netPreviewDialog.open); },
      onDismiss: closeNetPreview,
      headerSelector: '.record-heading'
    });
    attachPullToDismiss(el.groupDeleteDialog, {
      isOpen: function () { return !!(el.groupDeleteDialog && el.groupDeleteDialog.open); },
      onDismiss: closeGroupDeleteDialog,
      headerSelector: '.record-heading'
    });
    attachPullToDismiss(el.manualScrambleDialog, {
      isOpen: function () { return !!(el.manualScrambleDialog && el.manualScrambleDialog.open); },
      onDismiss: closeManualScrambleDialog,
      headerSelector: '.record-heading'
    });
    attachPullToDismiss(el.manualRecordDialog, {
      isOpen: function () { return !!(el.manualRecordDialog && el.manualRecordDialog.open); },
      onDismiss: closeManualRecordDialog,
      headerSelector: '.record-heading'
    });
    el.recentReview.addEventListener('click', function () { switchView('review'); });
    el.recentList.addEventListener('click', function (event) {
      if (currentView !== 'timer') return;
      var button = event.target.closest('[data-record-uid]');
      if (button) openRecord(button.getAttribute('data-record-uid'), button);
    });
    el.switchBtn.addEventListener('click', function (event) { toggleInspection(); returnTimerFocus(event); });
    if (el.themeToggle) el.themeToggle.addEventListener('click', function (event) { cycleTheme(); returnTimerFocus(event); });
    el.soundToggle.addEventListener('click', function (event) {
      if (!canChangeGroup() || editingGroup !== null) return;
      settings.inspectionSound = !settings.inspectionSound;
      audio.setEnabled(settings.inspectionSound);
      if (settings.inspectionSound) audio.unlock();
      persistSettings();
      render();
      returnTimerFocus(event);
    });
    el.soundPreview.addEventListener('click', function (event) {
      if (canChangeGroup() && editingGroup === null) { audio.preview(); returnTimerFocus(event); }
    });
    [[el.soundCompetition, 'competition'], [el.soundWood, 'wood']].forEach(function (pair) {
      pair[0].addEventListener('click', function () {
        if (!canChangeGroup() || editingGroup !== null) return;
        settings.soundStyle = pair[1];
        audio.setStyle(pair[1]);
        persistSettings();
        render();
      });
    });
    [[el.pbSoundToggle, 'pbSound'], [el.paceToggle, 'paceCue']].forEach(function (pair) {
      pair[0].addEventListener('click', function () {
        if (!canChangeGroup() || editingGroup !== null) return;
        settings[pair[1]] = !settings[pair[1]];
        persistSettings();
        render();
        if (settings.paceCue && !settings.reviewTargetSec && pair[1] === 'paceCue') el.paceTargetInput.focus();
      });
    });
    [[el.pbPreview, 'pb'], [el.pacePreview, 'pace']].forEach(function (pair) {
      pair[0].addEventListener('click', function (event) {
        if (!canChangeGroup() || editingGroup !== null) return;
        audio.preview(pair[1]);
        returnTimerFocus(event);
      });
    });
    el.paceTargetInput.addEventListener('change', function () {
      if (!canChangeGroup() || editingGroup !== null) return;
      saveTarget(el.paceTargetInput.value);
      el.paceTargetInput.value = settings.reviewTargetSec === null ? '' : String(settings.reviewTargetSec);
    });
    [[el.coreAo5Detail, 5], [el.ao5Detail, 5], [el.coreAo12Detail, 12], [el.ao12Detail, 12]].forEach(function (pair) {
      pair[0].addEventListener('click', function () { openAverage(pair[1], pair[0]); });
    });
    [el.corePbDetail, el.pbDetail, el.coreGlobalPbDetail, el.globalPbDetail].forEach(function (button) {
      button.addEventListener('click', function () {
        if (!canChangeGroup() || editingGroup !== null) return;
        if (!memoryMode) readStore();
        var best = Stats.personalBest(button === el.coreGlobalPbDetail || button === el.globalPbDetail ? allRecords : records);
        if (best) openRecord(best.record.uid, button); else render();
      });
    });
    el.bestAo5Detail.addEventListener('click', function () {
      if (!canChangeGroup() || editingGroup !== null) return;
      if (!memoryMode) readStore();
      var best = Stats.bestAo5Details(records);
      if (best) openAverage(5, el.bestAo5Detail, best.endUid); else render();
    });
    el.averageRows.addEventListener('click', function (event) {
      if (!selectedAverage) return;
      var button = event.target.closest('[data-record-uid]');
      if (button) openRecord(button.getAttribute('data-record-uid'), button);
    });
    el.averageClose.addEventListener('click', closeAverage);
    el.averageContinue.addEventListener('click', continueTiming);
    el.averageDialog.addEventListener('cancel', function (event) { event.preventDefault(); closeAverage(); });
    el.averageDialog.addEventListener('close', function () { if (!el.averageDialog.open && selectedAverage !== null) closeAverage(); });
    el.backupExport.addEventListener('click', function () { if (!el.backupExport.disabled) exportData(); });
    el.backupLater.addEventListener('click', function () {
      if (el.backupLater.disabled) return;
      backup.snooze();
      renderBackup();
      showToast('已暂缓备份提醒');
      el.exportBtn.focus({ preventScroll: true });
    });
    el.groupSelect.addEventListener('pointerdown', function () { groupPointerSelection = true; });
    el.groupSelect.addEventListener('keydown', function () { groupPointerSelection = false; });
    el.groupSelect.addEventListener('change', function () {
      selectGroup(el.groupSelect.value);
      if (groupPointerSelection) returnTimerFocus({ detail: 1 });
      groupPointerSelection = false;
    });
    el.groupNew.addEventListener('click', function () { openGroupEditor(false); });
    el.groupRename.addEventListener('click', function () { openGroupEditor(true); });
    el.groupDelete.addEventListener('click', requestDeleteGroup);
    el.groupDeleteClose.addEventListener('click', function () { closeGroupDeleteDialog(true); });
    el.groupDeleteExport.addEventListener('click', function () { if (deletingGroupId) exportData(); });
    el.groupDeleteConfirm.addEventListener('click', confirmDeleteGroup);
    el.groupDeleteDialog.addEventListener('cancel', function (event) { event.preventDefault(); closeGroupDeleteDialog(true); });
    el.groupDeleteDialog.addEventListener('close', function () { if (!el.groupDeleteDialog.open && deletingGroupId !== null) closeGroupDeleteDialog(true); });
    el.groupForm.addEventListener('submit', saveGroup);
    el.groupCancel.addEventListener('click', closeGroupEditor);
    el.groupName.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { event.preventDefault(); closeGroupEditor(); }
    });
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
      if (!engineDead && engineReady && !generating) requestScramble(true);
      returnTimerFocus(event);
    });
    el.copyScrambleBtn.addEventListener('click', function (event) {
      if (el.copyScrambleBtn.disabled) return;
      copyScramble(currentCopyableScramble(), { inDialog: false });
      returnTimerFocus(event);
    });
    el.newScrambleBtn.addEventListener('click', function (event) { newScramble(); returnTimerFocus(event); });
    el.exportBtn.addEventListener('click', exportData);
    el.exportHistoryCsv.addEventListener('click', exportHistoryCsv);
    el.importBtn.addEventListener('click', function () { if (!el.importBtn.disabled) el.importFile.click(); });
    el.importFile.addEventListener('change', importData);
    el.historyToggle.addEventListener('click', function () {
      if (currentView !== 'review') return;
      historyOpen = !historyOpen;
      el.historyBody.hidden = !historyOpen;
      el.historyToggle.setAttribute('aria-expanded', String(historyOpen));
      refreshReviewPanels();
    });
    el.historyMore.addEventListener('click', function () {
      if (currentView !== 'review' || !historyOpen) return;
      historyLimit += 50;
      historyVersion = -1;
      renderHistory();
    });
    el.historyList.addEventListener('click', function (event) {
      if (currentView !== 'review') return;
      var button = event.target.closest('[data-record-uid]');
      if (button) openRecord(button.getAttribute('data-record-uid'), button);
    });
    el.reviewToggle.addEventListener('click', function () {
      if (currentView !== 'review') return;
      reviewOpen = !reviewOpen;
      el.reviewBody.hidden = !reviewOpen;
      el.reviewToggle.setAttribute('aria-expanded', String(reviewOpen));
      renderReview();
    });
    function changeReviewRange(value) {
      reviewLimit = (value === 'today' || value === '7days' || value === '30days' || value === 'all') ? value : value === '100' ? 100 : 50;
      el.reviewRange.value = String(reviewLimit);
      settings.reviewRange = String(reviewLimit);
      persistSettings();
      historyLimit = 50;
      historyVersion = -1;
      el.historyBody.scrollTop = 0;
      reviewVersion = -1;
      render();
    }
    if (el.reviewToggleAo12) el.reviewToggleAo12.addEventListener('click', function () {
      if (currentView !== 'review') return;
      settings.reviewShowAo12 = !settings.reviewShowAo12;
      persistSettings();
      drawReviewChart();
    });
    if (el.reviewToggleTarget) el.reviewToggleTarget.addEventListener('click', function () {
      if (currentView !== 'review') return;
      settings.reviewShowTarget = !settings.reviewShowTarget;
      persistSettings();
      drawReviewChart();
    });
    el.coachEdit.addEventListener('click', function () {
      if (currentView !== 'review' || !canChangeGroup() || editingGroup !== null || activeMobileSheet) return;
      if (!el.coachEditor.hidden) return el.coachCancel.click();
      setCoachEditor(true);
      renderCoach(Date.now());
    });
    el.coachCancel.addEventListener('click', function () {
      setCoachEditor(false);
      renderCoach(Date.now());
      el.coachEdit.focus({ preventScroll: true });
    });
    el.coachEditor.addEventListener('submit', function (event) {
      event.preventDefault();
      if (currentView !== 'review' || el.coachEditor.hidden || !canChangeGroup() || editingGroup !== null || activeMobileSheet) return;
      var goal = Number(el.dailyGoalInput.value);
      if (!Number.isInteger(goal) || goal < 1 || goal > 999) return;
      settings.dailyGoal = goal;
      setCoachEditor(false);
      saveTarget(el.coachTargetInput.value);
      el.coachEdit.focus({ preventScroll: true });
    });
    if (el.reviewTargetBar && el.reviewTargetBar.querySelectorAll) {
      el.reviewTargetBar.querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (currentView !== 'review' || !canChangeGroup()) return;
          var val = btn.getAttribute('data-target-sec');
          saveTarget(val);
        });
      });
    }
    if (el.reviewTargetInput) {
      el.reviewTargetInput.addEventListener('change', function () {
        if (currentView === 'review' && canChangeGroup()) saveTarget(el.reviewTargetInput.value);
      });
    }
    el.reviewRange.addEventListener('change', function () {
      changeReviewRange(el.reviewRange.value);
    });
    el.historyAll.addEventListener('click', function () {
      if (!canChangeGroup() || editingGroup !== null || currentView !== 'review') return;
      changeReviewRange('50');
      el.historyToggle.focus({ preventScroll: true });
    });
    el.reviewHistory.addEventListener('click', function () {
      if (currentView !== 'review' || !dateReview() || !canChangeGroup() || editingGroup !== null) return;
      historyOpen = true;
      el.historyBody.hidden = false;
      el.historyToggle.setAttribute('aria-expanded', 'true');
      refreshReviewPanels();
      el.historyToggle.scrollIntoView({ block: 'start', behavior: 'auto' });
      el.historyToggle.focus({ preventScroll: true });
    });
    el.reviewRecord.addEventListener('change', function () {
      reviewSelectedUid = el.reviewRecord.value; drawReviewChart();
    });
    el.reviewInspect.addEventListener('click', function () { if (currentView === 'review' && reviewOpen) openRecord(reviewSelectedUid, el.reviewInspect); });
    el.reviewChart.addEventListener('click', function (event) {
      if (!reviewData || !reviewData.points.length) return;
      var rect = el.reviewChart.getBoundingClientRect();
      var width = Math.max(280, el.reviewChart.clientWidth || 760);
      var horizontal = (event.clientX - rect.left) * width / rect.width;
      var i = Math.round((horizontal - 74) / (width - 88) * (reviewData.points.length - 1));
      i = Math.max(0, Math.min(reviewData.points.length - 1, i));
      reviewSelectedUid = reviewData.points[i].uid;
      el.reviewRecord.value = reviewSelectedUid; drawReviewChart();
    });
    window.addEventListener('resize', function () { if (currentView === 'review' && reviewOpen) drawReviewChart(); });
    el.recordClose.addEventListener('click', closeRecord);
    el.recordContinue.addEventListener('click', continueTiming);
    el.recordDialog.addEventListener('cancel', function (event) { event.preventDefault(); closeRecord(); });
    el.recordDialog.addEventListener('close', function () { if (!el.recordDialog.open && selectedRecordUid) closeRecord(); });
    el.recordOk.addEventListener('click', function () { setRecordPenalty('ok'); });
    el.recordPlus.addEventListener('click', function () { setRecordPenalty('+2'); });
    el.recordDnf.addEventListener('click', function () { setRecordPenalty('dnf'); });
    el.recordCopyScramble.addEventListener('click', function () {
      if (!selectedRecordUid || el.recordCopyScramble.disabled) return;
      var record = allRecords.find(function (item) { return item.uid === selectedRecordUid; });
      if (record) copyScramble(record.scramble, { inDialog: true });
    });
    el.recordReplayScramble.addEventListener('click', replayRecordScramble);
    if (el.recordSolveCross) el.recordSolveCross.addEventListener('click', analyzeRecordCross);
    if (el.recordOpenCross3D) el.recordOpenCross3D.addEventListener('click', function () {
      if (!selectedRecordUid) return;
      var record = allRecords.find(function (item) { return item.uid === selectedRecordUid; });
      if (record) openCrossInFormulas(record.scramble);
    });
    if (el.recordReviewTags && el.recordReviewTags.querySelectorAll) {
      el.recordReviewTags.querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          toggleRecordReviewTag(btn.getAttribute('data-review-tag'));
        });
      });
    }
    if (el.recordNoteSave) el.recordNoteSave.addEventListener('click', saveRecordReviewNote);
    if (el.recordNoteInput) el.recordNoteInput.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        saveRecordReviewNote();
      }
    });
    el.recordDelete.addEventListener('click', function () { if (selectedRecordUid) deleteRecord(selectedRecordUid); });
    el.recordAo5Detail.addEventListener('click', function () {
      if (!selectedRecordUid) return;
      var record = allRecords.find(function (item) { return item.uid === selectedRecordUid; });
      if (record) openAverage(5, el.recordAo5Detail, record.uid, record.groupId);
    });
    if (el.mobileGroupBtn) el.mobileGroupBtn.addEventListener('click', function () {
      if (activeMobileSheet === 'groups') closeMobileSheet(); else openMobileSheet('groups');
    });
    if (el.mobileSettingsBtn) el.mobileSettingsBtn.addEventListener('click', function () {
      if (activeMobileSheet === 'settings') closeMobileSheet(); else openMobileSheet('settings');
    });
    if (el.groupSheetClose) el.groupSheetClose.addEventListener('click', closeMobileSheet);
    if (el.settingsSheetClose) el.settingsSheetClose.addEventListener('click', closeMobileSheet);
    if (el.mobileSheetBackdrop) el.mobileSheetBackdrop.addEventListener('click', closeMobileSheet);
    if (el.undoDismiss) el.undoDismiss.addEventListener('click', function () {
      undoMessage = '';
      renderUndo();
    });
    if (el.netPreviewTrigger) el.netPreviewTrigger.addEventListener('click', openNetPreview);
    if (el.netPreviewClose) el.netPreviewClose.addEventListener('click', closeNetPreview);
    if (el.puzzleBar && el.puzzleBar.querySelectorAll) {
      el.puzzleBar.querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var pid = btn.getAttribute('data-puzzle');
          if (pid) switchPuzzle(pid);
        });
      });
    }
    if (el.reviewScopePills && el.reviewScopePills.querySelectorAll) {
      el.reviewScopePills.querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var rangeVal = btn.getAttribute('data-range');
          if (!rangeVal || btn.disabled) return;
          el.reviewRange.value = rangeVal;
          if (typeof el.reviewRange.dispatchEvent === 'function') {
            el.reviewRange.dispatchEvent(new Event('change'));
          } else if (typeof el.reviewRange.dispatch === 'function') {
            el.reviewRange.dispatch('change');
          }
        });
      });
    }
    if (el.holdDelayGroup && el.holdDelayGroup.querySelectorAll) {
      el.holdDelayGroup.querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (!canChangeGroup() || editingGroup !== null) return;
          var val = Number(btn.getAttribute('data-hold-ms'));
          if (!VALID_HOLD_MS.includes(val)) return;
          settings.holdMs = val;
          persistSettings();
          render();
          showToast('起表延迟已设为 ' + (val / 1000) + ' 秒');
        });
      });
    }
    if (el.precisionGroup && el.precisionGroup.querySelectorAll) {
      el.precisionGroup.querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (!canChangeGroup() || editingGroup !== null) return;
          var val = Number(btn.getAttribute('data-precision'));
          if (val !== 2 && val !== 3) return;
          settings.precision = val;
          statsVersion = -1;
          persistSettings();
          render();
          showToast('已切换为 ' + (val === 2 ? '0.01s（两位小数）' : '0.001s（三位小数）'));
        });
      });
    }
    if (el.hideTimerToggle) el.hideTimerToggle.addEventListener('click', function () {
      if (!canChangeGroup() || editingGroup !== null) return;
      settings.hideTimer = !settings.hideTimer;
      persistSettings();
      render();
      showToast(settings.hideTimer ? '已开启计时隐藏数字' : '已关闭计时隐藏数字');
    });
    if (el.hapticsToggle) el.hapticsToggle.addEventListener('click', function () {
      if (!canChangeGroup() || editingGroup !== null) return;
      settings.haptics = !settings.haptics;
      persistSettings();
      render();
      if (settings.haptics) triggerNativeHaptic('ready');
      showToast(settings.haptics ? '已开启触觉轻震动' : '已关闭触觉轻震动');
    });
    if (el.padGesturesToggle) el.padGesturesToggle.addEventListener('click', function () {
      if (!canChangeGroup() || editingGroup !== null) return;
      settings.padGestures = !settings.padGestures;
      swipe = null;
      hideSwipeHint();
      persistSettings();
      render();
      showToast(settings.padGestures ? '已开启计时区快捷手势' : '已关闭计时区快捷手势');
    });
    if (el.twoHandToggle) el.twoHandToggle.addEventListener('click', function () {
      if (!canChangeGroup() || editingGroup !== null) return;
      settings.twoHandStart = !settings.twoHandStart;
      swipe = null;
      hideSwipeHint();
      resetTwoHand(false);
      persistSettings();
      render();
      showToast(settings.twoHandStart ? '已开启双手放屏起表' : '已关闭双手放屏起表');
    });
    if (el.keepScreenToggle) el.keepScreenToggle.addEventListener('click', function () {
      if (!canChangeGroup() || editingGroup !== null) return;
      settings.keepScreenOn = !settings.keepScreenOn;
      persistSettings();
      var bridge = getNativeBridge();
      if (bridge && typeof bridge.setKeepScreenOn === 'function') {
        try { bridge.setKeepScreenOn(settings.keepScreenOn); } catch (err) {}
      }
      render();
      showToast(settings.keepScreenOn ? '已开启练习时屏幕常亮' : '已关闭屏幕常亮');
    });
    if (el.showNetToggle) el.showNetToggle.addEventListener('click', function () {
      if (!canChangeGroup() || editingGroup !== null) return;
      settings.showNet = !settings.showNet;
      persistSettings();
      render();
      showToast(settings.showNet ? '已显示魔方展开图' : '已隐藏魔方展开图');
    });
    if (el.cfopSplitsToggle) el.cfopSplitsToggle.addEventListener('click', function () {
      if (!canChangeGroup() || editingGroup !== null) return;
      settings.cfopSplits = !settings.cfopSplits;
      persistSettings();
      render();
      showToast(settings.cfopSplits ? '已开启 CFOP 四段分段计时' : '已关闭 CFOP 四段分段计时');
    });
    if (el.themePickerGroup && el.themePickerGroup.querySelectorAll) {
      el.themePickerGroup.querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (detailsOpen() || press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY') return;
          var chosen = normalizeTheme(btn.getAttribute('data-theme-pick'));
          applyTheme(chosen);
          persistSettings();
          render();
          showToast('已切换主题：' + THEME_META[chosen].label);
        });
      });
    }
    if (el.cubeSkinPickerGroup && el.cubeSkinPickerGroup.querySelectorAll) {
      el.cubeSkinPickerGroup.querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (detailsOpen() || press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY') return;
          var chosen = normalizeCubeSkin(btn.getAttribute('data-cube-skin-pick'));
          applyCubeSkin(chosen);
          persistSettings();
          render();
          showToast('已切换 3D 魔方皮肤：' + CUBE_SKIN_LABELS[chosen]);
        });
      });
    }
    if (el.netPreviewModeGroup && el.netPreviewModeGroup.querySelectorAll) {
      el.netPreviewModeGroup.querySelectorAll('button').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var mode = btn.getAttribute('data-preview-mode') === '3d' ? '3d' : '2d';
          if (netPreviewMode === mode) return;
          netPreviewMode = mode;
          renderNetPreviewStage();
        });
      });
    }
    if (el.netPreviewSkinSelect) {
      el.netPreviewSkinSelect.addEventListener('change', function () {
        var chosen = normalizeCubeSkin(el.netPreviewSkinSelect.value);
        applyCubeSkin(chosen);
        persistSettings();
        render();
        showToast('已切换 3D 魔方皮肤：' + CUBE_SKIN_LABELS[chosen]);
      });
    }
    if (el.netPreviewResetCam) {
      el.netPreviewResetCam.addEventListener('click', function () {
        if (netPreviewScene && typeof netPreviewScene.resetCamera === 'function') netPreviewScene.resetCamera();
      });
    }
    if (el.checkUpdateBtn) el.checkUpdateBtn.addEventListener('click', checkForAppUpdate);
    if (el.downloadUpdateBtn) el.downloadUpdateBtn.addEventListener('click', startAppUpdateDownload);
    if (el.openReleaseBtn) el.openReleaseBtn.addEventListener('click', function () {
      var nativeBridge = getNativeBridge();
      if (!pendingReleaseHtmlUrl || !nativeBridge || typeof nativeBridge.openUrl !== 'function') return;
      if (nativeBridge.openUrl(pendingReleaseHtmlUrl)) showToast('正在打开 Releases 页面…');
    });
    if (el.netPreviewDialog) {
      el.netPreviewDialog.addEventListener('cancel', function (event) { event.preventDefault(); closeNetPreview(); });
      el.netPreviewDialog.addEventListener('close', function () { if (!el.netPreviewDialog.open && netPreviewOpen) closeNetPreview(); });
      el.netPreviewDialog.addEventListener('click', function (event) {
        if (event.target === el.netPreviewDialog) closeNetPreview();
      });
    }
    window.addEventListener('storage', function (event) {
      var key = event.key;
      if (key === SETTINGS_KEY) {
        try {
          var nextSettings = JSON.parse(event.newValue || localStorage.getItem(SETTINGS_KEY) || 'null');
          applyTheme(nextSettings && nextSettings.theme);
          applyCubeSkin(nextSettings && nextSettings.cubeSkin);
        } catch (err) {
          applyTheme('light');
          applyCubeSkin('classic');
        }
        return;
      }
      if (key === 'starcube.backup.v1') { backup.refresh(); renderBackup(); return; }
      var studyChanged = !key || key === window.StarCubeStore.keys.formulaStudy;
      if (studyChanged || key === window.StarCubeStore.keys.formulaTrainer) {
        coachCacheKey = null;
        if (currentView === 'review') renderReview();
        if (studyChanged && formulaPractice) formulaPractice.refreshStudy();
        backup.observe(allRecords, groups, store.formulaStudy.load(), store.formulaTrainer.load());
        renderBackup();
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
    if (posterPreview) {
      closePoster();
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
    if (netPreviewOpen || (el.netPreviewDialog && el.netPreviewDialog.open)) {
      closeNetPreview();
      return true;
    }
    if (deletingGroupId !== null) {
      closeGroupDeleteDialog();
      return true;
    }
    if (selectedRecordUid || selectedAverage !== null) {
      closeDetail();
      return true;
    }
    if (editingGroup !== null) {
      closeGroupEditor();
      return true;
    }
    if (activeMobileSheet) {
      closeMobileSheet();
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
    if (currentView === 'review' && !el.coachEditor.hidden) {
      el.coachCancel.click();
      return true;
    }
    if (currentView === 'timer' && coachTimerOrigin) {
      if (!press && !activeScramble) returnToCoach(coachTimerOrigin);
      return true;
    }
    if (currentView !== 'timer') {
      if (currentView === 'formulas' && formulaPractice.back()) return true;
      switchView('timer');
      return true;
    }
    return false;
  }

  loadData();
  initAboutSection();
  setCoachEditor(false);
  el.historyBody.hidden = !historyOpen;
  el.historyToggle.setAttribute('aria-expanded', String(historyOpen));
  el.reviewBody.hidden = !reviewOpen;
  el.reviewToggle.setAttribute('aria-expanded', String(reviewOpen));
  bindEvents();
  if (typeof window !== 'undefined') {
    window.StarCubeApp = {
      handleBack: handleNativeBack,
      showToast: showToast
    };
  }
  render();
  bootSolver();
  if (!currentPuzzle().usesWorker) requestScramble(false);
  var readyBridge = getNativeBridge();
  if (readyBridge && typeof readyBridge.onReady === 'function') {
    try { readyBridge.onReady(); } catch (err) {}
  }
})();
