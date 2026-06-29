const fs = require('fs');

let content = fs.readFileSync('src/App.tsx', 'utf8');

content = content.replace(/\btext-white\b/g, 'text-slate-900 dark:text-white');
content = content.replace(/\btext-slate-100\b/g, 'text-slate-900 dark:text-slate-100');
content = content.replace(/\btext-slate-200\b/g, 'text-slate-800 dark:text-slate-200');
content = content.replace(/\btext-slate-300\b/g, 'text-slate-700 dark:text-slate-300');
content = content.replace(/\btext-slate-400\b/g, 'text-slate-500 dark:text-slate-400');

content = content.replace(/\bbg-white\/5\b/g, 'bg-black/5 dark:bg-white/5');
content = content.replace(/\bbg-white\/10\b/g, 'bg-black/10 dark:bg-white/10');
content = content.replace(/\bbg-white\/20\b/g, 'bg-black/20 dark:bg-white/20');
content = content.replace(/\bborder-white\/5\b/g, 'border-black/5 dark:border-white/5');
content = content.replace(/\bborder-white\/10\b/g, 'border-black/10 dark:border-white/10');
content = content.replace(/\bborder-white\/20\b/g, 'border-black/20 dark:border-white/20');

content = content.replace(/bg-\[#0b1329\]/g, 'bg-slate-50 dark:bg-[#0b1329]');
content = content.replace(/\bbg-slate-900\b/g, 'bg-white dark:bg-slate-900');
content = content.replace(/\bbg-slate-900\/(\d+)\b/g, 'bg-white/$1 dark:bg-slate-900/$1');
content = content.replace(/\bbg-slate-800\b/g, 'bg-slate-100 dark:bg-slate-800');
content = content.replace(/\bbg-slate-800\/(\d+)\b/g, 'bg-slate-100/$1 dark:bg-slate-800/$1');

content = content.replace(/\bshadow-inner\b/g, 'shadow-sm dark:shadow-inner');
content = content.replace(/\bborder-white\b/g, 'border-slate-300 dark:border-white');

fs.writeFileSync('src/App.tsx', content);
console.log('Replacement complete.');
