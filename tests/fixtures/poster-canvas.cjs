'use strict';

const assert = require('node:assert/strict');

// 记录真实绘图调用，检查坐标和文本。PNG 编码由浏览器另行验证。
module.exports = function posterCanvas(canvas = {}) {
  const labels = [], calls = [];
  const ctx = {
    measureText(text) {
      const size = +this.font.match(/(\d+)px/)[1];
      return {width: Array.from(text).length * size * 0.62};
    },
    fillText(text, x, y, width) {
      assert.ok(x >= 0 && x <= canvas.width && y >= 0 && y <= canvas.height && width > 0);
      labels.push(text);
    }
  };
  for (const name of ['save','restore','translate','scale','fillRect','strokeRect','beginPath',
    'closePath','lineTo','moveTo','arc','fill','stroke']) {
    ctx[name] = function (...args) {
      assert.ok(args.every(Number.isFinite), name + ' requires finite numbers');
      calls.push({name, args, color: this.fillStyle});
    };
  }
  return Object.assign(canvas, {
    labels, calls,
    getContext(type) { assert.equal(type, '2d'); return ctx; },
    toDataURL(type) { assert.equal(type,'image/png'); return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=='; }
  });
};
