// Minimal argv parser: `--flag`, `--flag value`, `--flag=value`, and positionals.
//
// Value-less flags must be declared. Otherwise `--json raw GET …` swallows 'raw' as the value of
// --json and the command vanishes (the same way `--yes create …` broke before this set existed).
const BOOL_FLAGS = new Set(['json', 'yes', 'new', 'stdin', 'no-keychain', 'no-browser', 'help']);

export function parseArgs(argv) {
  const flags = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { pos.push(a); continue; }
    const eq = a.indexOf('=');
    if (eq > 0) { flags[a.slice(2, eq)] = a.slice(eq + 1); continue; }
    const k = a.slice(2);
    if (BOOL_FLAGS.has(k)) { flags[k] = true; continue; }
    flags[k] = (argv[i + 1] && !argv[i + 1].startsWith('--')) ? argv[++i] : true;
  }
  return { flags, pos };
}
