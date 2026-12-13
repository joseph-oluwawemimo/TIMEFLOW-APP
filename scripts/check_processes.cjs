const { execSync } = require('child_process');

try {
  const out = execSync('tasklist', { encoding: 'utf8' });
  const lines = out.split('\n').filter(l => 
    l.toLowerCase().includes('electron') || 
    l.toLowerCase().includes('node') || 
    l.toLowerCase().includes('makensis') ||
    l.toLowerCase().includes('7z')
  );
  console.log(lines.join('\n'));
} catch (e) {
  console.error(e.message);
}
