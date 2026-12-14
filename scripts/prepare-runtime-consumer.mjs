import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import {
    isRuntimeEntry,
    regularArtifact,
    runtimeDirectory,
    writeNewArtifact,
} from './runtime-artifact-paths.mjs';
import { systemTarCommand } from './smoke-package-checks.mjs';

export function prepareRuntimeConsumer(temporary) {
    const artifacts = runtimeDirectory(temporary, 'artifacts');
    const dependencies = Object.fromEntries(
        readdirSync(artifacts)
            .filter((file) => file.endsWith('.tgz'))
            .map((file) => {
                const tarball = regularArtifact(resolve(artifacts, file));
                const manifest = JSON.parse(
                    execFileSync(systemTarCommand(), ['-xOf', tarball, 'package/package.json'], {
                        encoding: 'utf8',
                    }),
                );
                if (typeof manifest.name !== 'string' || !manifest.name)
                    throw new Error('Runtime tarballs require a package name.');
                return [manifest.name, `file:${tarball}`];
            }),
    );
    const consumer = runtimeDirectory(temporary, 'consumer', true);
    writeNewArtifact(
        resolve(consumer, 'package.json'),
        JSON.stringify(
            {
                name: 'simulator-runtime-consumer',
                private: true,
                type: 'module',
                dependencies,
                overrides: Object.fromEntries(
                    Object.keys(dependencies).map((name) => [name, `$${name}`]),
                ),
            },
            null,
            2,
        ),
    );
}

if (isRuntimeEntry(import.meta.url)) {
    if (process.argv.length !== 2)
        throw new Error('Runtime consumer preparation does not accept directory arguments.');
    prepareRuntimeConsumer(process.env.RUNNER_TEMP);
}
