'use strict';

// 离线内联顺序也是回归环境的加载顺序。求解器独立内联到 Worker 模板。
const scripts = [
  'stats.js', 'review.js', 'store.js', 'importers.js', 'audio.js', 'backup.js',
  'puzzles.js', 'stat-scopes.js', 'poster.js', 'formula-catalog.js', 'formula-moves.js',
  'formula-trainer.js', 'coach.js', 'cube3d.js', 'cross-solver.js', 'formulas.js',
  'scramble-engine.js', 'ui-feedback.js', 'mobile-sheets.js', 'app-update.js',
  'preferences.js', 'scramble-view.js', 'record-views.js', 'review-view.js',
  'record-details.js', 'data-transfer.js', 'training-groups.js', 'timer-gestures.js',
  'app.js'
];

const styles = [
  'styles/base.css', 'styles/timer.css', 'styles/records.css',
  'styles/review.css', 'styles/sheets.css', 'styles/formulas.css', 'styles/motion.css'
];

module.exports = { scripts, styles };
