// 两个底部抽屉和原生对话框共用的下拉关闭手势。
(function (root) {
  'use strict';

  function create(el, options) {
    const { canOpen, triggerNativeHaptic, onClose } = options;

    var activeMobileSheet = null;
    const panels = [
      ['groups', el.trainingPanel, el.mobileGroupBtn],
      ['settings', el.settingsPanel, el.mobileSettingsBtn]
    ];
    const background = [el.app.querySelector('.topbar'), el.timerView, el.recordsView,
      el.reviewView, el.formulasView, el.undoNotice].filter(Boolean);

    function syncSheet() {
      const modal = !!activeMobileSheet && window.innerWidth <= 720;
      // 遮罩只拦截指针。抽屉打开时还需阻止键盘和读屏焦点回到背后的计时区。
      for (const node of background) node.inert = modal;
      for (const [kind, panel, opener] of panels) {
        const selected = kind === activeMobileSheet;
        panel.classList.toggle('is-sheet-open', selected);
        opener.setAttribute('aria-expanded', String(selected && modal));
        if (selected && modal) {
          panel.setAttribute('role', 'dialog');
          panel.setAttribute('aria-modal', 'true');
        } else {
          panel.removeAttribute('role');
          panel.removeAttribute('aria-modal');
        }
      }
      el.mobileSheetBackdrop.hidden = !activeMobileSheet;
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
      if (!canOpen()) return;
      activeMobileSheet = kind;
      resetSheetTransform(el.trainingPanel, el.mobileSheetBackdrop);
      resetSheetTransform(el.settingsPanel, el.mobileSheetBackdrop);
      syncSheet();
      const panel = kind === 'groups' ? el.trainingPanel : el.settingsPanel;
      panel.scrollTop = 0;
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
      syncSheet();
      onClose();
      if (!opener.disabled) opener.focus({ preventScroll: true });
    }

    function bindDialog(dialog, close) {
      attachPullToDismiss(dialog, {
        isOpen: () => dialog.open,
        onDismiss: close,
        headerSelector: '.record-heading'
      });
    }

    function bind() {
      for (const [, panel, opener] of panels) {
        opener.setAttribute('aria-controls', panel.id);
        opener.setAttribute('aria-expanded', 'false');
        opener.setAttribute('aria-haspopup', 'dialog');
      }
      window.addEventListener('resize', function () {
        if (!activeMobileSheet) return;
        if (window.innerWidth > 720 && el.groupForm.hidden) closeMobileSheet();
        else syncSheet();
      });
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
      if (el.mobileGroupBtn) el.mobileGroupBtn.addEventListener('click', function () {
        if (activeMobileSheet === 'groups') closeMobileSheet(); else openMobileSheet('groups');
      });
      if (el.mobileSettingsBtn) el.mobileSettingsBtn.addEventListener('click', function () {
        if (activeMobileSheet === 'settings') closeMobileSheet(); else openMobileSheet('settings');
      });
      if (el.groupSheetClose) el.groupSheetClose.addEventListener('click', closeMobileSheet);
      if (el.settingsSheetClose) el.settingsSheetClose.addEventListener('click', closeMobileSheet);
      if (el.mobileSheetBackdrop) el.mobileSheetBackdrop.addEventListener('click', closeMobileSheet);
    }

    return {
      bind, bindDialog,
      open: openMobileSheet, close: closeMobileSheet,
      get active() { return activeMobileSheet; }
    };
  }

  root.StarCubeSheets = { create };
})(window);
