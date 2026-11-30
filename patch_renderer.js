const fs = require('fs');
let content = fs.readFileSync('万象酒馆-Demo/src/app/renderer.js', 'utf8');

// 在渲染循环末尾增加 engage.update
const updateLine = 'context.engage?.update(uiRects || []);';
if (!content.includes(updateLine)) {
  content = content.replace(/context\.renderer\.render\(\);/g, "context.renderer.render();\n    " + updateLine);
}

fs.writeFileSync('万象酒馆-Demo/src/app/renderer.js', content);