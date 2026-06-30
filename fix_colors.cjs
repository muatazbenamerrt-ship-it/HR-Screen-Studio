const fs = require('fs');

let content = fs.readFileSync('src/App.tsx', 'utf8');

content = content.replace(/text-yellow-300/g, 'text-yellow-600 dark:text-yellow-300');
content = content.replace(/text-yellow-400/g, 'text-yellow-600 dark:text-yellow-400');
content = content.replace(/text-emerald-300/g, 'text-emerald-600 dark:text-emerald-300');
content = content.replace(/text-emerald-400/g, 'text-emerald-600 dark:text-emerald-400');
content = content.replace(/text-emerald-500/g, 'text-emerald-600 dark:text-emerald-500');

fs.writeFileSync('src/App.tsx', content);
