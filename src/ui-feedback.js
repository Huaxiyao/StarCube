// 消息、复制反馈与个人纪录庆祝。
(function (root) {
  'use strict';

  var TOAST_MS = 2000;
  var TOAST_LEAVE_MS = 160;

  const { normalizeScrambleText } = root.StarCubeScrambleEngine;

  function create(el, options) {
    const { triggerNativeHaptic, useTimerCaption } = options;
    const toastHome = el.toast?.parentNode;

    var pbCelebrateTimer = 0;
    var confettiRaf = 0;
    var toastLeaveTimer = 0;
    var toastHideTimer = 0;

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
      // 计时页提示随计时区滚动。抽屉、其他页面继续使用独立的全局提示。
      const host = useTimerCaption() ? el.pad : toastHome;
      if (host && host !== el.toast.parentNode) host.appendChild(el.toast);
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

    function copy(text, container, onSuccess, onFailure) {
      const fallback = () => fallbackCopyText(text, container) ? onSuccess() : onFailure();
      const clipboard = typeof navigator !== 'undefined' && navigator.clipboard;
      if (clipboard && typeof clipboard.writeText === 'function') {
        try {
          Promise.resolve(clipboard.writeText(text)).then(onSuccess, fallback);
          return;
        } catch (err) { /* WebView 禁止剪贴板访问时继续尝试本地选区。 */ }
      }
      fallback();
    }

    function copyPlainText(text, toastMsg) {
      const value = normalizeScrambleText(text);
      if (value) copy(value, document.body,
        () => showToast(toastMsg || '已复制'),
        () => showToast('不支持自动复制，请手动选中复制'));
    }

    function copyScramble(text, options = {}) {
      const value = normalizeScrambleText(text);
      if (!value) return;
      const host = options.inDialog ? el.recordDialog : document.body;
      const feedback = () => options.inDialog && el.recordDialog.open ? el.recordFeedback : el.feedback;
      copy(value, host, () => {
        feedback().textContent = '已复制打乱公式。';
        showToast('已复制打乱');
      }, () => {
        feedback().textContent = '当前浏览器不支持自动复制，请手动选中上方打乱公式复制。';
        showToast('不支持自动复制，请手动选中复制');
      });
    }

    const reducedMotion = root.matchMedia?.('(prefers-reduced-motion: reduce)');
    let pbHapticTimer = 0;

    function stopEffects() {
      if (pbHapticTimer) clearTimeout(pbHapticTimer);
      pbHapticTimer = 0;
      el.timer.classList.remove('is-pb-pop');
      if (!confettiRaf) return;
      cancelAnimationFrame(confettiRaf);
      confettiRaf = 0;
      // 重置画布，同时释放高分屏的像素缓冲。
      el.confettiCanvas.width = 0;
      el.confettiCanvas.height = 0;
    }

    function hidePbCelebration() {
      if (pbCelebrateTimer) clearTimeout(pbCelebrateTimer);
      pbCelebrateTimer = 0;
      el.pbCelebrateBanner.hidden = true;
      stopEffects();
    }

    function launchConfetti() {
      const canvas = el.confettiCanvas;
      const ctx = canvas?.getContext?.('2d');
      if (!ctx) return;
      const scale = Math.min(2, root.devicePixelRatio || 1);
      const width = root.innerWidth;
      const height = root.innerHeight;
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);

      const colors = root.getComputedStyle(document.documentElement);
      const palette = ['--accent', '--green', '--yellow', '--red-text'].map(name => colors.getPropertyValue(name).trim());
      const banner = el.pbCelebrateBanner.getBoundingClientRect();
      const originY = banner.top + banner.height / 2;
      const particles = Array.from({ length: 32 }, (_, index) => {
        const side = index % 2 ? 1 : -1;
        return {
          x: width * .5 + side * (banner.width / 2 + 6), vx: side * (12 + Math.random() * 80),
          vy: -80 - Math.random() * 240, spin: 12 * Math.random() - 6,
          size: 3 + Math.random() * 4, color: palette[index % palette.length]
        };
      });
      // 用时间计算位置，让 60 Hz 和 120 Hz 设备看到相同的轨迹。
      const start = performance.now();
      function draw(now) {
        const t = Math.max(0, now - start) / 1000;
        if (t >= 1.15) {
          stopEffects();
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.globalAlpha = Math.min(1, (1.15 - t) / .5);
        for (const p of particles) {
          ctx.save();
          ctx.translate(p.x + p.vx * t, originY + p.vy * t + 390 * t * t);
          ctx.rotate(p.spin * t);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -2, p.size, 4);
          ctx.restore();
        }
        confettiRaf = requestAnimationFrame(draw);
      }
      confettiRaf = requestAnimationFrame(draw);
    }

    function celebrateMilestone(label) {
      hidePbCelebration();
      el.pbCelebrateBanner.textContent = label;
      el.pbCelebrateBanner.hidden = false;
      if (!reducedMotion?.matches) {
        el.timer.classList.add('is-pb-pop');
        launchConfetti();
        triggerNativeHaptic('ready');
        pbHapticTimer = setTimeout(() => {
          pbHapticTimer = 0;
          triggerNativeHaptic('stop');
        }, 110);
      }
      pbCelebrateTimer = setTimeout(hidePbCelebration, 3600);
    }

    reducedMotion?.addEventListener?.('change', event => {
      if (event.matches) stopEffects();
    });

    return { showToast, hideToast, copyPlainText, copyScramble, celebrateMilestone, hidePbCelebration };
  }

  root.StarCubeFeedback = { create };
})(window);
