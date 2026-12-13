// 单指、快划和双手放屏的触点跟踪。由主计时器独占按压与计时状态。
(function (root) {
  'use strict';

  function create(el, options) {
    const { settings, session, timer, canStart, isTouchOnlyUi, detailsOpen, triggerNativeHaptic,
      renderTimerAndPad, beginPress, beginTwoHandPress, endPress, abortPress, cancelInspection, runSwipeAction, latestRecord } = options;
    var TOUCH_MOVE_PX = 10;
    var pointerId = null;
    var pointerGesture = null;
    var swipe = null;
    var twoHand = { left: null, right: null, active: false, releaseTimer: 0 };
    var SWIPE_THRESHOLD_PX = 56;
    var SWIPE_AXIS_RATIO = 1.5;
    var TWO_HAND_RELEASE_MS = 160;
    var SWIPE_HINT_TEXT = { left: '← 删除这把成绩', right: '→ 切换 +2', up: '↑ 换一条打乱', down: '↓ 切换 DNF' };
    var touchContacts = new Set();
    var touchGestureBlocked = false;

    // ===== 计时区快捷手势：仅触控端、仅 IDLE/STOPPED，识别瞬间取消蓄力绝不起表 =====
    function swipeEligible(event) {
      return settings.padGestures && !twoHandEnabled() && event.pointerType === 'touch' && isTouchOnlyUi() &&
        (timer.state === 'IDLE' || timer.state === 'STOPPED') && session.currentView === 'timer' && !detailsOpen();
    }

    function swipeStillActive() {
      if (!swipe) return false;
      if (timer.state === 'IDLE' || timer.state === 'STOPPED') return true;
      // 按下时是 IDLE/STOPPED、随后进入观察：手势依然有效，识别后连同观察一起取消
      return timer.state === 'INSPECTING' && !!timer.press && timer.press.source === 'pointer';
    }

    function beginSwipe(event) {
      if (!swipeEligible(event)) { swipe = null; hideSwipeHint(); return; }
      if (swipe && swipe.id === event.pointerId) return;
      swipe = { id: event.pointerId, uid: latestRecord()?.uid, x: event.clientX || 0, y: event.clientY || 0, direction: '' };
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
      if (pointerId === event.pointerId || timer.press) abandonPointerGesture();
      showSwipeHint(swipe.direction);
    }

    function finishSwipe(event) {
      if (!swipe || swipe.id !== event.pointerId) return;
      var direction = swipe.direction;
      var uid = swipe.uid;
      swipe = null;
      hideSwipeHint();
      if (event.type === 'pointercancel' || !direction) return;
      if (timer.state !== 'IDLE' && timer.state !== 'STOPPED') return;
      runSwipeAction(direction, uid);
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

    function abortPointerPress() {
      if (timer.state === 'INSPECTING' && timer.press && timer.press.source === 'pointer' && timer.press.suppressed) cancelInspection();
      else if (timer.press && timer.press.source === 'pointer') abortPress();
    }

    function resetTwoHand(cancel) {
      clearTimeout(twoHand.releaseTimer);
      twoHand.releaseTimer = 0;
      twoHand.left = null;
      twoHand.right = null;
      twoHand.active = false;
      if (cancel) abortPointerPress();
      renderTwoHand();
    }

    function finishTwoHandStart() {
      resetTwoHand(false);
      endPress('pointer');
    }

    function armTwoHandRelease() {
      clearTimeout(twoHand.releaseTimer);
      twoHand.releaseTimer = setTimeout(function () {
        twoHand.releaseTimer = 0;
        if (!twoHand.active || timer.state !== 'READY') return;
        // 另一只手迟迟不抬：视为误触，取消就绪而不是起表
        twoHand.active = false;
        abortPointerPress();
        renderTwoHand();
      }, TWO_HAND_RELEASE_MS);
    }

    function twoHandDown(event) {
      if (!twoHandEnabled() || event.pointerType !== 'touch') return false;
      // 双手模式下计时区不再接受单指起表（计时中停表仍走既有的任意轻拍路径）
      if (session.currentView !== 'timer' || detailsOpen() || session.importing || session.editingGroup !== null) return true;
      if (timer.state !== 'IDLE' && timer.state !== 'STOPPED' && timer.state !== 'INSPECTING') return true;
      if (timer.state !== 'INSPECTING' && !canStart()) return true;
      var zone = twoHandZone(event);
      if (twoHand[zone] !== null) return true;
      twoHand[zone] = event.pointerId;
      triggerNativeHaptic('tap');
      if (twoHand.left !== null && twoHand.right !== null && !twoHand.active) {
        twoHand.active = true;
        beginTwoHandPress();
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
        if (timer.state === 'READY') {
          if (bothUp) { finishTwoHandStart(); return; }
          armTwoHandRelease();
        } else {
          // 蓄力未就绪就抬手：取消本次蓄力，留在屏上的那只手仍可等另一只补上
          twoHand.active = false;
          abortPointerPress();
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
      if (!touchContacts.size) {
        touchGestureBlocked = false;
        delete el.pad.dataset.stopContact;
      }
    }

    function abandonPointerGesture() {
      var oldPointer = pointerId;
      pointerId = null;
      pointerGesture = null;
      // A cancelled first touch must not leave the observation it just started
      // running. A later cancelled preparation preserves an existing observation.
      abortPointerPress();
      if (oldPointer !== null) { try { el.pad.releasePointerCapture(oldPointer); } catch (err) {} }
    }

    function abortInput() {
      touchContacts.clear();
      delete el.pad.dataset.stopContact;
      touchGestureBlocked = false;
      swipe = null;
      hideSwipeHint();
      var waitingForThumb = !timer.press && (twoHand.left !== null || twoHand.right !== null);
      resetTwoHand(false);
      abortPress();
      if (waitingForThumb) renderTimerAndPad();
    }

    function getPointerPress(event) {
      trackTouchStart(event);
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      var touchMode = isTouchOnlyUi();
      // 手机计时中任意手指拍屏都能立刻停表，避免双手拍表漏停
      if (touchMode && timer.state === 'RUNNING') {
        if (session.currentView !== 'timer' || detailsOpen() || session.importing || session.editingGroup !== null) return;
        if (event.pointerType === 'touch') el.pad.dataset.stopContact = 'true';
        // 被防抖忽略的触点不能接管上一段的抬手事件。
        if (timer.press) return;
        beginPress('pointer');
        if (!timer.press) return;
        pointerId = event.pointerId;
        pointerGesture = { x: event.clientX || 0, y: event.clientY || 0, type: event.pointerType };
        return;
      }
      if (el.pad.dataset.stopContact) return;
      if (twoHandDown(event)) return;
      if (!touchMode && event.pointerType === 'touch' && (touchGestureBlocked || touchContacts.size > 1)) return;
      if (session.currentView !== 'timer' || detailsOpen() || session.importing || session.editingGroup !== null) return;
      if (pointerId !== null || (swipe && swipe.direction)) return;
      if (timer.press && timer.press.source !== 'pointer') return;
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
      if (touchMode && (timer.state === 'READY' || timer.state === 'RUNNING')) return;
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

    function releaseCapture() {
      var oldPointer = pointerId;
      pointerId = null;
      pointerGesture = null;
      if (oldPointer !== null) { try { el.pad.releasePointerCapture(oldPointer); } catch (err) {} }
    }

    function resetGestures(twoHands) {
      swipe = null;
      hideSwipeHint();
      if (twoHands) resetTwoHand(false);
    }

    function bind() {
      window.addEventListener('pointerdown', trackTouchStart, true);
      el.pad.addEventListener('pointerdown', getPointerPress);
      // 停表会在落指时恢复原来的界面。阻止 WebView 在抬手后再向原位置补发一次点击。
      el.pad.addEventListener('touchstart', function (event) {
        if (el.pad.dataset.stopContact && event.cancelable) event.preventDefault();
      }, { passive: false });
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
    }

    return {
      bind, abortInput, releaseCapture, resetGestures, resetTwoHand, renderTwoHand, twoHandEnabled,
      get hasContact() { return pointerId !== null || !!swipe || this.hasThumb || !!el.pad.dataset.stopContact; },
      get hasThumb() { return twoHand.left !== null || twoHand.right !== null; }
    };
  }

  root.StarCubeTimerGestures = { create };
})(window);
