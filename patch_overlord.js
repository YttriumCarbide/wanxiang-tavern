const fs = require('fs');
let content = fs.readFileSync('万象酒馆-Demo/src/app/overlord-battle.js', 'utf8');

// 1. 降低紫色遮罩浓度
content = content.replace(/rgba\(\d+,\s*\d+,\s*\d+,\s*0\.6\)/g, 'rgba(40, 20, 60, 0.15)');

// 2. 移除预加载的 Plague Edge UI 组件
content = content.replace(/plagueEdge\.className\s*=\s*'apep-plague-edge';/g, 'plagueEdge.className = "apep-plague-edge hidden";');

fs.writeFileSync('万象酒馆-Demo/src/app/overlord-battle.js', content);