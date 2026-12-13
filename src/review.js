(function (global) {
  'use strict';

  var Stats = typeof module !== 'undefined' && module.exports ? require('./stats.js') : global.StarCubeStats;

  // The caller supplies one group's records in chronological order. Windowing
  // affects the summary only; rolling averages retain preceding solves.
  function build(records, limit, now) {
    records = Array.isArray(records) ? records : [];
    if (limit === 'today' || limit === '7days' || limit === '30days') return buildDateRange(records, limit, now);
    if (limit === 'all') return buildAll(records);
    limit = limit === 100 ? 100 : 50;
    var startIndex = Math.max(0, records.length - limit);
    var visible = records.slice(startIndex);
    var validCount = 0;
    var dnfCount = 0;
    var plus2Count = 0;
    var best = Stats.personalBest(visible);
    var points = visible.map(function (record, offset) {
      var index = startIndex + offset;
      var value = Stats.effectiveMs(record);
      if (value !== null) validCount++;
      if (record.penalty === 'dnf') dnfCount++;
      if (record.penalty === '+2') plus2Count++;
      return {
        uid: record.uid,
        number: index + 1,
        value: value,
        ao5: index < 4 ? null : Stats.aoN(records.slice(index - 4, index + 1), 5)
      };
    });

    return {
      total: records.length,
      shown: visible.length,
      startIndex: startIndex,
      validCount: validCount,
      dnfCount: dnfCount,
      plus2Count: plus2Count,
      average: Stats.overallAverage(visible),
      best: best === null ? null : best.value,
      points: points
    };
  }

  function buildAll(records) {
    var summary = emptySummary();
    records.forEach(function (record) { addToSummary(summary, record); });
    var summarized = summarize(summary);
    var startIndex = Math.max(0, records.length - 100);
    var visible = records.slice(startIndex);
    var points = visible.map(function (record, offset) {
      var index = startIndex + offset;
      return {
        uid: record.uid,
        number: index + 1,
        value: Stats.effectiveMs(record),
        ao5: index < 4 ? null : Stats.aoN(records.slice(index - 4, index + 1), 5)
      };
    });
    return {
      total: records.length,
      shown: records.length,
      startIndex: startIndex,
      validCount: summarized.validCount,
      dnfCount: summarized.dnfCount,
      plus2Count: summarized.plus2Count,
      average: summarized.average,
      best: summarized.best,
      chartShown: points.length,
      plotTruncated: records.length > points.length,
      points: points
    };
  }

  function dateRange(mode, now) {
    var nowMs = now === undefined ? Date.now() : typeof now === 'number' ? now :
      Object.prototype.toString.call(now) === '[object Date]' ? now.getTime() : NaN;
    var end = new Date(nowMs);
    if (!isFinite(end.getTime())) throw new RangeError('复盘时间必须是有效日期或毫秒时间戳');
    var days = mode === 'today' ? 1 : mode === '30days' ? 30 : 7;
    var start = new Date(end);
    // Calendar dates preserve local midnights across 23/25-hour DST days.
    start.setDate(start.getDate() - days + 1);
    start.setHours(0, 0, 0, 0);
    var prior = new Date(start);
    prior.setDate(prior.getDate() - days);
    prior.setHours(0, 0, 0, 0);
    var label = mode === 'today' ? '今天' : mode === '30days' ? '最近 30 天' : '最近 7 天';
    var priorLabel = mode === 'today' ? '昨天' : mode === '30days' ? '前 30 天' : '前 7 天';
    return {
      mode: mode,
      days: days,
      periodStart: start.getTime(),
      periodEnd: end.getTime(),
      priorStart: prior.getTime(),
      priorEnd: start.getTime(),
      label: label,
      currentLabel: label,
      priorLabel: priorLabel,
      dayKey: end.getFullYear() + '-' + String(end.getMonth() + 1).padStart(2, '0') + '-' + String(end.getDate()).padStart(2, '0')
    };
  }

  function emptySummary() {
    return { count: 0, validCount: 0, dnfCount: 0, plus2Count: 0,
      sum: 0, mean: 0, squaredDeviation: 0, best: null };
  }

  function addToSummary(summary, record) {
    summary.count++;
    if (record.penalty === 'dnf') summary.dnfCount++;
    if (record.penalty === '+2') summary.plus2Count++;
    var value = Stats.effectiveMs(record);
    if (value === null || !isFinite(value)) return;
    summary.validCount++;
    summary.sum += value;
    // Welford's update avoids cancellation for tightly clustered large values.
    var delta = value - summary.mean;
    summary.mean += delta / summary.validCount;
    summary.squaredDeviation += delta * (value - summary.mean);
    if (summary.best === null || value < summary.best) summary.best = value;
  }

  function summarize(summary) {
    return {
      count: summary.count,
      validCount: summary.validCount,
      dnfCount: summary.dnfCount,
      plus2Count: summary.plus2Count,
      average: summary.validCount ? summary.sum / summary.validCount : null,
      best: summary.best,
      stddev: summary.validCount < 2 ? null : Math.sqrt(Math.max(0, summary.squaredDeviation / summary.validCount)),
      dnfRate: summary.count ? summary.dnfCount / summary.count : null,
      smallSample: summary.validCount < 5
    };
  }

  function difference(current, previous) {
    return current === null || previous === null ? null : current - previous;
  }

  function buildDateRange(records, mode, now) {
    var range = dateRange(mode, now);
    var current = emptySummary(), previous = emptySummary();
    var plotIndices = [];
    records.forEach(function (record, index) {
      if (!record || typeof record.at !== 'string' || !record.at.trim()) return;
      var at = Date.parse(record.at);
      if (!isFinite(at)) return;
      if (at >= range.periodStart && at <= range.periodEnd) {
        addToSummary(current, record);
        // Keep at most 100 chart indices even for a very large date range.
        plotIndices[(current.count - 1) % 100] = index;
      } else if (at >= range.priorStart && at < range.priorEnd) {
        addToSummary(previous, record);
      }
    });
    if (current.count > 100) {
      var offset = current.count % 100;
      plotIndices = plotIndices.slice(offset).concat(plotIndices.slice(0, offset));
    }
    current = summarize(current);
    previous = summarize(previous);
    var points = plotIndices.map(function (index) {
      var record = records[index];
      return {
        uid: record.uid,
        number: index + 1,
        value: Stats.effectiveMs(record),
        ao5: index < 4 ? null : Stats.aoN(records.slice(index - 4, index + 1), 5)
      };
    });
    return {
      total: records.length,
      shown: current.count,
      startIndex: plotIndices.length ? plotIndices[0] : records.length,
      validCount: current.validCount,
      dnfCount: current.dnfCount,
      plus2Count: current.plus2Count,
      average: current.average,
      best: current.best,
      stddev: current.stddev,
      dnfRate: current.dnfRate,
      smallSample: current.smallSample,
      chartShown: points.length,
      plotTruncated: current.count > points.length,
      points: points,
      dateRange: range,
      comparison: {
        previous: previous,
        delta: {
          average: difference(current.average, previous.average),
          stddev: difference(current.stddev, previous.stddev),
          dnfRate: difference(current.dnfRate, previous.dnfRate)
        }
      }
    };
  }

  function filterHistory(records, limit, now) {
    records = Array.isArray(records) ? records : [];
    var range = (limit === 'today' || limit === '7days' || limit === '30days') ? dateRange(limit, now) : null;
    var entries = [];
    records.forEach(function (record, index) {
      if (!range) {
        entries.push({ record: record, index: index });
        return;
      }
      if (!record || typeof record.at !== 'string' || !record.at.trim()) return;
      var at = Date.parse(record.at);
      if (isFinite(at) && at >= range.periodStart && at <= range.periodEnd) {
        entries.push({ record: record, index: index });
      }
    });
    return { range: range, entries: entries };
  }

  function formatSecEdge(ms) {
    var sec = ms / 1000;
    if (Math.abs(sec - Math.round(sec)) < 1e-6) return String(Math.round(sec)) + 's';
    return sec.toFixed(1) + 's';
  }

  function recommendTargetSec(medianMs) {
    if (medianMs === null || !isFinite(medianMs)) return 15;
    var sec = medianMs / 1000;
    var presets = [5, 8, 10, 12, 15, 20, 25, 30, 45, 60, 90, 120];
    for (var i = 0; i < presets.length; i++) {
      if (presets[i] > sec) return presets[i];
    }
    return Math.ceil((sec + 1) / 30) * 30;
  }

  // Callers choose the window. Only effective times for full solves belong here.
  function targetProgress(values, seconds) {
    var count = values.length;
    var auto = !Number.isFinite(seconds) || seconds <= 0;
    if (auto) {
      var sorted = values.slice().sort(function (a, b) { return a - b; });
      var middle = count >> 1;
      seconds = recommendTargetSec(count ? (sorted[middle] + sorted[(count - 1) >> 1]) / 2 : null);
    }
    var targetMs = seconds * 1000;
    var met = 0;
    for (var i = 0; i < count; i++) if (values[i] <= targetMs) met++;
    return { targetSec: seconds, targetMs: targetMs, autoRecommended: auto,
      metCount: met, validTotal: count, metRate: count ? met / count : null };
  }

  function buildHistogram(validValues) {
    if (!validValues.length) return [];
    var min = validValues[0];
    var max = validValues[0];
    for (var i = 1; i < validValues.length; i++) {
      if (validValues[i] < min) min = validValues[i];
      if (validValues[i] > max) max = validValues[i];
    }
    if (max === min || validValues.length < 2) {
      return [{
        label: formatSecEdge(min),
        minMs: min,
        maxMs: max,
        count: validValues.length,
        ratio: 1,
        isPeak: true
      }];
    }
    var rawStep = (max - min) / 5;
    var steps = [500, 1000, 2000, 3000, 5000, 10000, 15000, 30000, 60000];
    var step = steps[steps.length - 1];
    for (var s = 0; s < steps.length; s++) {
      if (steps[s] >= rawStep) { step = steps[s]; break; }
    }
    var base = Math.floor(min / step) * step;
    while (base + step * 5 <= max) {
      var nextIdx = steps.indexOf(step) + 1;
      if (nextIdx >= steps.length) { step += 30000; }
      else step = steps[nextIdx];
      base = Math.floor(min / step) * step;
    }
    var buckets = [];
    for (var b = 0; b < 5; b++) {
      var lo = base + b * step;
      var hi = lo + step;
      buckets.push({
        label: formatSecEdge(lo) + '–' + formatSecEdge(hi),
        minMs: lo,
        maxMs: hi,
        count: 0,
        ratio: 0,
        isPeak: false
      });
    }
    for (var v = 0; v < validValues.length; v++) {
      var val = validValues[v];
      var idx = Math.floor((val - base) / step);
      if (idx < 0) idx = 0;
      if (idx > 4) idx = 4;
      buckets[idx].count++;
    }
    var nonEmpty = buckets.filter(function (item) { return item.count > 0; });
    var peakCount = 0;
    nonEmpty.forEach(function (item) {
      item.ratio = item.count / validValues.length;
      if (item.count > peakCount) peakCount = item.count;
    });
    nonEmpty.forEach(function (item) {
      if (peakCount > 0 && item.count === peakCount) item.isPeak = true;
    });
    return nonEmpty;
  }

  // 经典 CFOP 基准占比：Cross 12% / F2L 50% / OLL 16% / PLL 22%
  var CFOP_PHASES = [
    { key: 'cross', label: 'Cross', baseline: 0.12 },
    { key: 'f2l', label: 'F2L', baseline: 0.5 },
    { key: 'oll', label: 'OLL', baseline: 0.16 },
    { key: 'pll', label: 'PLL', baseline: 0.22 }
  ];

  // 与 store 相同约束的 splits：4 个非负整数且总和等于原始用时；DNF 一律排除。
  function validSplits(record) {
    if (!record || record.penalty === 'dnf') return null;
    var splits = record.splits;
    if (!Array.isArray(splits) || splits.length !== 4) return null;
    if (typeof record.ms !== 'number' || !isFinite(record.ms) || record.ms < 0) return null;
    var sum = 0;
    for (var i = 0; i < 4; i++) {
      var value = splits[i];
      if (typeof value !== 'number' || !isFinite(value) || value < 0 || Math.floor(value) !== value) return null;
      sum += value;
    }
    return sum === record.ms ? splits : null;
  }

  // 与 analyze 一致的范围筛选：日期范围 / 全部 / 最近 50 或 100 次。
  function scopedRecords(records, limit, now) {
    records = Array.isArray(records) ? records : [];
    var range = (limit === 'today' || limit === '7days' || limit === '30days') ? dateRange(limit, now) : null;
    if (range) {
      var scoped = [];
      records.forEach(function (record) {
        if (!record || typeof record.at !== 'string' || !record.at.trim()) return;
        var at = Date.parse(record.at);
        if (isFinite(at) && at >= range.periodStart && at <= range.periodEnd) scoped.push(record);
      });
      return scoped;
    }
    if (limit === 'all') return records.slice();
    var win = limit === 100 ? 100 : 50;
    return records.slice(Math.max(0, records.length - win));
  }

  // 筛选范围内带 splits 的有效成绩（排除 DNF）的四段均时、占比、与基准的偏差与最薄弱环节。
  function cfopPhases(records, limit, now) {
    var scoped = scopedRecords(records, limit, now);
    var sums = [0, 0, 0, 0];
    var count = 0;
    var totalMs = 0;
    scoped.forEach(function (record) {
      if (record && record.subset && record.subset !== 'full') return;
      var splits = validSplits(record);
      if (!splits) return;
      count++;
      totalMs += record.ms;
      for (var i = 0; i < 4; i++) sums[i] += splits[i];
    });
    if (!count) return { count: 0, avgTotalMs: null, phases: [], weakest: null, smallSample: true };
    var phases = CFOP_PHASES.map(function (phase, index) {
      var share = totalMs > 0 ? sums[index] / totalMs : 0;
      return {
        key: phase.key,
        label: phase.label,
        baseline: phase.baseline,
        avgMs: sums[index] / count,
        share: share,
        delta: share - phase.baseline
      };
    });
    var weakest = phases.reduce(function (worst, phase) {
      return !worst || phase.delta > worst.delta ? phase : worst;
    }, null);
    return {
      count: count,
      avgTotalMs: totalMs / count,
      phases: phases,
      weakest: weakest,
      smallSample: count < 5
    };
  }

  function analyze(records, limit, now, options) {
    records = Array.isArray(records) ? records : [];
    options = options || {};
    var isDate = limit === 'today' || limit === '7days' || limit === '30days';
    var range = isDate ? dateRange(limit, now) : null;
    var scopedEntries = [];
    var chartIndices = [];

    if (range) {
      records.forEach(function (record, index) {
        if (!record || typeof record.at !== 'string' || !record.at.trim()) return;
        var at = Date.parse(record.at);
        if (isFinite(at) && at >= range.periodStart && at <= range.periodEnd) {
          scopedEntries.push({ record: record, index: index });
        }
      });
      var chartStart = Math.max(0, scopedEntries.length - 100);
      for (var ci = chartStart; ci < scopedEntries.length; ci++) {
        chartIndices.push(scopedEntries[ci].index);
      }
    } else if (limit === 'all') {
      records.forEach(function (record, index) {
        scopedEntries.push({ record: record, index: index });
      });
      for (var ai = Math.max(0, records.length - 100); ai < records.length; ai++) {
        chartIndices.push(ai);
      }
    } else {
      var win = limit === 100 ? 100 : 50;
      var sIdx = Math.max(0, records.length - win);
      for (var wi = sIdx; wi < records.length; wi++) {
        scopedEntries.push({ record: records[wi], index: wi });
        chartIndices.push(wi);
      }
    }

    var ao12Series = chartIndices.map(function (idx) {
      return idx < 11 ? null : Stats.aoN(records.slice(idx - 11, idx + 1), 12);
    });

    var validValues = [];
    var fullValues = [];
    var plus2Count = 0;
    var dnfCount = 0;
    var cleanCount = 0;
    var currentCleanStreak = 0;
    var bestCleanStreak = 0;
    var runningStreak = 0;
    var sumStat = emptySummary();
    var tagCounts = Object.create(null);

    // 用进入该窗口前的历史最低有效成绩作为初始 PB 基准
    var firstScopedIdx = scopedEntries.length ? scopedEntries[0].index : 0;
    var priorBest = null;
    for (var pi = 0; pi < firstScopedIdx; pi++) {
      var pv = Stats.effectiveMs(records[pi]);
      if (pv !== null && (priorBest === null || pv < priorBest)) priorBest = pv;
    }
    var runningBest = priorBest;
    var pbUids = [];

    for (var i = 0; i < scopedEntries.length; i++) {
      var rec = scopedEntries[i].record;
      addToSummary(sumStat, rec);
      if (rec.penalty === '+2') plus2Count++;
      if (rec.penalty === 'dnf') dnfCount++;
      var val = Stats.effectiveMs(rec);
      if (val !== null && isFinite(val)) {
        validValues.push(val);
        if (!rec.subset || rec.subset === 'full') fullValues.push(val);
        if (runningBest === null) {
          runningBest = val;
        } else if (val < runningBest) {
          runningBest = val;
          if (rec.uid) pbUids.push(rec.uid);
        }
      }
      if (rec.penalty === 'ok' && val !== null) {
        cleanCount++;
        runningStreak++;
        if (runningStreak > bestCleanStreak) bestCleanStreak = runningStreak;
      } else {
        runningStreak = 0;
      }
      if (Array.isArray(rec.tags)) {
        for (var ti = 0; ti < rec.tags.length; ti++) {
          var tag = rec.tags[ti];
          if (typeof tag === 'string' && tag) tagCounts[tag] = (tagCounts[tag] || 0) + 1;
        }
      }
    }
    currentCleanStreak = runningStreak;

    var summarized = summarize(sumStat);
    var sorted = validValues.slice().sort(function (a, b) { return a - b; });
    var median = null;
    var fastest = null;
    var slowest = null;
    var spread = null;
    if (sorted.length) {
      fastest = sorted[0];
      slowest = sorted[sorted.length - 1];
      spread = slowest - fastest;
      var mid = sorted.length >> 1;
      median = (sorted.length % 2 === 1) ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }

    var target = targetProgress(fullValues, options.targetSec);

    var buckets = buildHistogram(validValues);
    var tagStats = Object.keys(tagCounts).map(function (tag) {
      return { tag: tag, count: tagCounts[tag] };
    }).sort(function (a, b) {
      return b.count - a.count || a.tag.localeCompare(b.tag);
    });

    var insights = [];
    if (scopedEntries.length === 0) {
      insights.push('当前范围内还没有成绩，完成复原后将自动生成分布与训练洞察。');
    } else if (validValues.length < 5) {
      insights.push('当前仅累计 ' + validValues.length + ' 次有效成绩，样本较少；满 5 次有效成绩后趋势与洞察更稳定。');
    } else {
      var peak = buckets.find(function (b) { return b.isPeak; });
      if (peak) {
        insights.push('主力成绩落在 ' + peak.label + '（' + peak.count + ' / ' + validValues.length + ' 次，占 ' +
          Math.round(peak.ratio * 100) + '%）' + (target.validTotal ? '，整拧 Sub-' + target.targetSec + 's 达标率 ' +
            (target.metRate * 100).toFixed(1) + '%' : '') + '。');
      }
      if (validValues.length >= 6) {
        var half = Math.floor(validValues.length / 2);
        var firstHalfSum = 0, secondHalfSum = 0;
        for (var h1 = 0; h1 < half; h1++) firstHalfSum += validValues[h1];
        for (var h2 = validValues.length - half; h2 < validValues.length; h2++) secondHalfSum += validValues[h2];
        var halfDelta = (secondHalfSum - firstHalfSum) / half;
        if (Math.abs(halfDelta) >= 150) {
          insights.push(halfDelta < 0
            ? '后半程节奏更快，后 ' + half + ' 把均时比前 ' + half + ' 把快 ' + (Math.abs(halfDelta) / 1000).toFixed(3) + ' 秒。'
            : '后半程有所放缓，后 ' + half + ' 把均时比前 ' + half + ' 把慢 ' + (halfDelta / 1000).toFixed(3) + ' 秒，注意观察专注度。');
        } else {
          insights.push('前后半程用时差距在 0.15 秒以内，整体出手节奏平稳。');
        }
      }
      if (plus2Count + dnfCount > 0) {
        var penaltyRate = ((plus2Count + dnfCount) / scopedEntries.length * 100).toFixed(1);
        insights.push('范围内共出现 +2 ' + plus2Count + ' 次、DNF ' + dnfCount + ' 次（合计占比 ' + penaltyRate + '%），控制 AUFs 与停表判罚可直接压低均值。');
      } else if (currentCleanStreak >= 5) {
        insights.push('当前已连续 ' + currentCleanStreak + ' 把无罚时干净完成，判罚控制表现出色。');
      }
      if (tagStats.length) {
        insights.push('高频复盘标签：「' + tagStats[0].tag + '」共出现 ' + tagStats[0].count + ' 次，建议针对性巩固对应环节。');
      }
    }

    return {
      summary: {
        count: scopedEntries.length,
        validCount: validValues.length,
        median: median,
        stddev: summarized.stddev,
        fastest: fastest,
        slowest: slowest,
        spread: spread,
        plus2Count: plus2Count,
        dnfCount: dnfCount,
        cleanCount: cleanCount,
        cleanRate: scopedEntries.length ? cleanCount / scopedEntries.length : null,
        currentCleanStreak: currentCleanStreak,
        bestCleanStreak: bestCleanStreak,
        pbBreakCount: pbUids.length,
        pbUids: pbUids
      },
      target: target,
      buckets: buckets,
      ao12Series: ao12Series,
      tagStats: tagStats,
      insights: insights
    };
  }

  function formatDayKey(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }

  function activityLevel(count) {
    if (!count) return 0;
    if (count <= 4) return 1;
    if (count <= 14) return 2;
    if (count <= 29) return 3;
    return 4;
  }

  function activityStats(records, now, weeks) {
    records = Array.isArray(records) ? records : [];
    var nowMs = now === undefined ? Date.now() : typeof now === 'number' ? now :
      Object.prototype.toString.call(now) === '[object Date]' ? now.getTime() : NaN;
    var end = new Date(nowMs);
    if (!isFinite(end.getTime())) throw new RangeError('统计时间必须是有效日期或毫秒时间戳');
    var w = Math.max(1, Math.min(52, Math.floor(Number(weeks) || 16)));

    var dayCounts = Object.create(null);
    var totalEffectiveMs = 0;
    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      if (!rec) continue;
      var eff = Stats.effectiveMs(rec);
      if (eff !== null && isFinite(eff)) totalEffectiveMs += eff;
      if (typeof rec.at !== 'string' || !rec.at.trim()) continue;
      var atMs = Date.parse(rec.at);
      if (!isFinite(atMs) || atMs > nowMs) continue;
      var k = formatDayKey(new Date(atMs));
      dayCounts[k] = (dayCounts[k] || 0) + 1;
    }

    var todayMidnight = new Date(end);
    todayMidnight.setHours(0, 0, 0, 0);
    var todayKey = formatDayKey(todayMidnight);
    var yesterday = new Date(todayMidnight);
    yesterday.setDate(yesterday.getDate() - 1);
    var yesterdayKey = formatDayKey(yesterday);

    var streakDays = 0;
    var cursor = dayCounts[todayKey] > 0 ? new Date(todayMidnight) :
      (dayCounts[yesterdayKey] > 0 ? new Date(yesterday) : null);
    if (cursor) {
      while (dayCounts[formatDayKey(cursor)] > 0) {
        streakDays++;
        cursor.setDate(cursor.getDate() - 1);
      }
    }

    var endDow = (todayMidnight.getDay() + 6) % 7; // 0=周一 .. 6=周日
    var sunday = new Date(todayMidnight);
    sunday.setDate(sunday.getDate() + (6 - endDow));
    var totalCells = w * 7;
    var startMonday = new Date(sunday);
    startMonday.setDate(startMonday.getDate() - (totalCells - 1));

    var cells = [];
    for (var c = 0; c < totalCells; c++) {
      var cellDate = new Date(startMonday);
      cellDate.setDate(startMonday.getDate() + c);
      cellDate.setHours(0, 0, 0, 0);
      var cellKey = formatDayKey(cellDate);
      var isFuture = cellDate.getTime() > todayMidnight.getTime();
      var cnt = isFuture ? 0 : (dayCounts[cellKey] || 0);
      cells.push({
        dayKey: cellKey,
        dateLabel: cellKey,
        count: cnt,
        level: activityLevel(cnt),
        isToday: cellKey === todayKey,
        isFuture: isFuture
      });
    }

    return {
      totalSolves: records.length,
      totalEffectiveMs: totalEffectiveMs,
      activeDays: Object.keys(dayCounts).length,
      streakDays: streakDays,
      weeks: w,
      cells: cells
    };
  }

  function escapeCsvCell(value) {
    var text = value === null || value === undefined ? '' : String(value);
    if (/[",\r\n]/.test(text)) {
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function formatCsvDateTime(iso) {
    if (typeof iso !== 'string' || !iso.trim()) return '';
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '';
    function pad(value) { return String(value).padStart(2, '0'); }
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' +
      pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds());
  }

  function csvStatus(penalty) {
    if (penalty === '+2') return '+2';
    if (penalty === 'dnf') return 'DNF';
    return '正常';
  }

  // 生成与历史列表顺序一致（最新在前）的 CSV，带 UTF-8 BOM 以兼容 Excel 中文显示。
  function historyCsv(entries) {
    entries = Array.isArray(entries) ? entries : [];
    var lines = ['记录时间,原始用时,状态,打乱公式'];
    for (var i = entries.length - 1; i >= 0; i--) {
      var item = entries[i];
      var record = item && item.record ? item.record : item;
      if (!record) continue;
      var rawTime = typeof record.ms === 'number' && isFinite(record.ms) ? Stats.formatMs(record.ms) : '';
      var scramble = typeof record.scramble === 'string' ? record.scramble : '';
      lines.push([
        escapeCsvCell(formatCsvDateTime(record.at)),
        escapeCsvCell(rawTime),
        escapeCsvCell(csvStatus(record.penalty)),
        escapeCsvCell(scramble)
      ].join(','));
    }
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  global.StarCubeReview = {
    build: build,
    analyze: analyze,
    targetProgress: targetProgress,
    cfopPhases: cfopPhases,
    CFOP_PHASES: CFOP_PHASES,
    activityStats: activityStats,
    dateRange: dateRange,
    filterHistory: filterHistory,
    historyCsv: historyCsv
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = global.StarCubeReview;
})(typeof self !== 'undefined' ? self : globalThis);
