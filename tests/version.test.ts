import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { RELEASES, VERSION } from '../src/content/version';
it('版次與 package.json 一致，日期由新到舊', () => { expect(JSON.parse(readFileSync('package.json', 'utf8')).version).toBe(VERSION); for (let i = 1; i < RELEASES.length; i++) expect(RELEASES[i - 1].date >= RELEASES[i].date).toBe(true); });
