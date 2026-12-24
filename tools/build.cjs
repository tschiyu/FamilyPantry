const fs = require('node:fs'),
  { version } = require('../package.json');
const url = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
const key = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
const build = (process.env.GITHUB_SHA || `local-${Date.now()}`).slice(0, 18);
if (process.env.GITHUB_ACTIONS === 'true' || url || key) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !/^sb_publishable_[\w-]{10,}$/.test(key))
    throw Error(
      'Check SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Only sb_publishable_ keys are allowed.',
    );
}
fs.rmSync('dist', { recursive: true, force: true });
fs.cpSync('web', 'dist', { recursive: true });
fs.copyFileSync('node_modules/@supabase/supabase-js/dist/umd/supabase.js', 'dist/sdk.js');
fs.writeFileSync(
  'dist/config.js',
  'window.CONFIG=' + JSON.stringify({ url, key, version, build }) + ';',
);
fs.writeFileSync('dist/version.json', JSON.stringify({ build, version }));
let html = fs.readFileSync('dist/index.html', 'utf8').replaceAll(/(\.(?:js|css))"/g, `$1?v=${build}"`);
fs.writeFileSync('dist/index.html', html);
console.log('Built', version, build, url ? 'cloud' : 'local');
