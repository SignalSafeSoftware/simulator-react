import { existsSync, realpathSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    isRuntimeEntry,
    readArtifact,
    runtimeDirectory,
    writeNewArtifact,
} from './runtime-artifact-paths.mjs';

export function copyRuntimeArtifacts(root, temporary) {
    const checkout = realpathSync(root);
    const target = runtimeDirectory(temporary, 'artifacts', true);
    const manifest = resolve(checkout, 'vendor/npm/manifest.json');
    if (!existsSync(manifest)) return;
    for (const file of Object.keys(JSON.parse(readArtifact(manifest).toString('utf8')))) {
        if (!/^vendor\/npm\/[^/\\]+\.tgz$/.test(file)) {
            throw new Error('Runtime artifact manifest entries must name vendor/npm tarballs.');
        }
        writeNewArtifact(resolve(target, basename(file)), readArtifact(resolve(checkout, file)));
    }
}

if (isRuntimeEntry(import.meta.url)) {
    if (process.argv.length !== 2)
        throw new Error('Runtime artifact copying does not accept directory arguments.');
    copyRuntimeArtifacts(fileURLToPath(new URL('..', import.meta.url)), process.env.RUNNER_TEMP);
}
