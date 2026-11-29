import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const repoRoot = resolve(__dirname, '../..');
const documents = ['README.md', 'DECISIONS.md'];

function relativeLinkTargets(markdown: string): string[] {
  return [...markdown.matchAll(/\]\(([^)\s]+)\)/g)]
    .map((match) => match[1] ?? '')
    .filter((target) => !/^(https?:|mailto:|#)/.test(target))
    .map((target) => target.split('#')[0] ?? target);
}

function brokenLinks(document: string): string[] {
  const path = resolve(repoRoot, document);
  return relativeLinkTargets(readFileSync(path, 'utf8'))
    .filter((target) => !existsSync(resolve(dirname(path), target)))
    .map((target) => `${document} → ${target}`);
}

it('every relative link in README.md and DECISIONS.md points to an existing file', () => {
  expect(documents.flatMap(brokenLinks)).toEqual([]);
});
