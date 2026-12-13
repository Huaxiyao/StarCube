'use strict';

const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const buildDir = path.join(root, 'src');
const { scripts, styles } = require('./app-sources.cjs');
const read = name => fs.readFileSync(path.join(buildDir, name), 'utf8');
const template = read('template.html');
const solver = read('solver.bundle.js');

function escapeForInlineScript(source) {
  return source.replace(/<\/script/gi, '<\\/script');
}

const appSource = scripts.map(read).join('\n');
const appScripts = escapeForInlineScript(appSource);
const solverSource = escapeForInlineScript(solver);
new Function(appSource);
new Function(solver);

const css = styles.map(read).join('\n');
if (/<\/style|@import\b|url\(\s*['"]?(?:https?:)?\/\//i.test(css)) {
  throw new Error('样式必须完整内联，不能引入外部资源');
}
if (!template.includes('__SOLVER_SOURCE__') || !template.includes('//__APP_SCRIPTS__') || !template.includes('/*__APP_STYLES__*/')) {
  throw new Error('模板占位符缺失');
}

let output = template
  .replace('/*__APP_STYLES__*/', () => css)
  .replace('__SOLVER_SOURCE__', () => solverSource)
  .replace('//__APP_SCRIPTS__', () => appScripts);

const external = output.match(/<(?:script|link)\b[^>]*(?:src|href)\s*=\s*["']https?:\/\//gi) || [];
if (external.length) throw new Error('单文件交付不得包含外部脚本或样式');

const target = path.join(root, 'starcube.html');
fs.writeFileSync(target, output, 'utf8');
console.log('已生成 ' + target);
console.log('大小：' + (Buffer.byteLength(output, 'utf8') / 1024).toFixed(1) + ' KB');
console.log('外部脚本或样式：' + external.length);
