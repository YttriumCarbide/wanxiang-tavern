const fs = require('fs');
let content = fs.readFileSync('万象酒馆-Demo/src/app/application.js', 'utf8');

// 1. 注入导入
if (!content.includes('import { EngageSystem }')) {
  content = "import { EngageSystem } from '../render/engage-system.js';\n" + content;
}

// 2. 注入实例化
content = content.replace(/context\.renderer = createRenderer\(context\);/g, 
  "context.renderer = createRenderer(context);\n  context.engage = new EngageSystem(document.querySelector('canvas'));");

fs.writeFileSync('万象酒馆-Demo/src/app/application.js', content);