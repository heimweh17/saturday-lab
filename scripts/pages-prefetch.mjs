// Next exports nested segment files on Windows, but the browser requests
// dot-separated names on static hosts. Preserve both layouts. Already-flat
// exports (including Linux builds) require no additional files.
import {readdirSync, existsSync, readFileSync, copyFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';

let added = 0, checked = 0;
function visit(dir, page, segments) {
  for (const entry of readdirSync(dir, {withFileTypes:true})) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '_next' || entry.name === '.git') continue;
      if (segments.length || entry.name.startsWith('__next.')) {
        visit(path, page, [...segments,entry.name]);
      } else {
        visit(path, path, []);
      }
    } else if (entry.isFile() && entry.name.endsWith('__PAGE__.txt')) {
      if (segments.length) {
        const flat = join(page, [...segments,entry.name].join('.'));
        if (!existsSync(flat)) {
          copyFileSync(path,flat);
          added++;
        }
        assert(readFileSync(path).equals(readFileSync(flat)), 'Conflicting prefetch data: '+flat);
      }
      checked++;
    }
  }
}
visit('out','out',[]);
assert(checked > 0, 'No Next page segments found');
console.log('Checked '+checked+' page segments, added '+added+' static aliases.');
