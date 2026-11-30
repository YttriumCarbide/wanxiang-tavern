const fs = require('fs');
let content = fs.readFileSync('万象酒馆-Demo/src/app/overlord-battle.js', 'utf8');

const triggerCode = "} else if (apepAttack(event)?.type === 'plague') { context.renderer.engage.trigger('plagueEffect', performance.now());";
content = content.replace(/} else if \(apepAttack\(event\)\?\.type === 'plague'\) \{/g, triggerCode);

fs.writeFileSync('万象酒馆-Demo/src/app/overlord-battle.js', content);