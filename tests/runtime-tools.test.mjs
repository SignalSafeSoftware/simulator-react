import { execFileSync } from 'node:child_process';
import {
    existsSync,
    fstatSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyRuntimeArtifacts } from '../scripts/copy-runtime-artifacts.mjs';
import { prepareRuntimeConsumer } from '../scripts/prepare-runtime-consumer.mjs';
import {
    readArtifact,
    regularArtifact,
    runtimeDirectory,
    writeNewArtifact,
} from '../scripts/runtime-artifact-paths.mjs';
import { systemTarCommand } from '../scripts/smoke-package-checks.mjs';

vi.mock('node:fs', async (original) => {
    const filesystem = await original();
    return { ...filesystem, fstatSync: vi.fn(filesystem.fstatSync) };
});
vi.mock('node:child_process', async (original) => {
    const childProcess = await original();
    return { ...childProcess, execFileSync: vi.fn(childProcess.execFileSync) };
});

const roots = [];
const originalArguments = process.argv;
function fixture() {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'react-runtime-tools-')));
    roots.push(root);
    return root;
}
function packageArchive(temporary, filename, manifest) {
    const input = fixture();
    mkdirSync(join(input, 'package'));
    writeFileSync(join(input, 'package/package.json'), JSON.stringify(manifest));
    const file = join(runtimeDirectory(temporary, 'artifacts', true), filename);
    execFileSync(systemTarCommand(), ['-czf', file, '-C', input, 'package']);
    return file;
}
afterEach(() => {
    process.argv = originalArguments;
    vi.unstubAllEnvs();
    vi.clearAllMocks();
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('isolated packed-runtime cohort preparation', () => {
    it('uses only fixed, real workflow temporary directories', () => {
        expect(() => runtimeDirectory(undefined, 'artifacts', true)).toThrow('RUNNER_TEMP');
        const temporary = fixture();
        expect(() => runtimeDirectory(temporary, 'artifacts')).toThrow();
        const artifacts = runtimeDirectory(temporary, 'artifacts', true);
        expect(artifacts).toBe(join(temporary, 'runtime-artifacts'));
        expect(runtimeDirectory(temporary, 'artifacts', true)).toBe(artifacts);
        expect(runtimeDirectory(temporary, 'artifacts')).toBe(artifacts);
        const linked = fixture();
        symlinkSync(artifacts, join(linked, 'runtime-artifacts'));
        expect(() => runtimeDirectory(linked, 'artifacts')).toThrow('without symlinks');
        const nonDirectory = fixture();
        writeFileSync(join(nonDirectory, 'runtime-artifacts'), 'retained');
        expect(() => runtimeDirectory(nonDirectory, 'artifacts', true)).toThrow('real directories');
    });

    it('reads only canonical regular artifacts and never replaces existing output', () => {
        const root = fixture();
        const file = join(root, 'artifact.tgz');
        writeFileSync(file, 'original bytes');
        expect(readArtifact(file).toString()).toBe('original bytes');
        expect(() => regularArtifact(root)).toThrow('regular files');
        const link = join(root, 'linked.tgz');
        symlinkSync(file, link);
        expect(() => readArtifact(link)).toThrow('without symlinks');
        const parentLink = join(fixture(), 'linked-directory');
        symlinkSync(root, parentLink);
        expect(() => regularArtifact(join(parentLink, 'artifact.tgz'))).toThrow('without symlinks');
        vi.mocked(fstatSync).mockReturnValueOnce({ isFile: () => false });
        expect(() => readArtifact(file)).toThrow('not a regular file');
        const output = join(root, 'new.tgz');
        writeNewArtifact(output, readArtifact(file));
        expect(readFileSync(output, 'utf8')).toBe('original bytes');
        expect(() => writeNewArtifact(file, 'replacement')).toThrow();
        expect(() => writeNewArtifact(link, 'replacement')).toThrow();
        expect(readFileSync(file, 'utf8')).toBe('original bytes');
    });

    it('copies only allowlisted local artifact bytes into the fixed cohort directory', () => {
        const root = fixture();
        const temporary = fixture();
        copyRuntimeArtifacts(root, temporary);
        expect(existsSync(join(temporary, 'runtime-artifacts'))).toBe(true);
        mkdirSync(join(root, 'vendor/npm'), { recursive: true });
        writeFileSync(join(root, 'vendor/npm/owner.tgz'), 'sealed bytes');
        const manifest = join(root, 'vendor/npm/manifest.json');
        writeFileSync(manifest, JSON.stringify({ 'vendor/npm/owner.tgz': 'digest' }));
        copyRuntimeArtifacts(root, temporary);
        expect(readFileSync(join(temporary, 'runtime-artifacts/owner.tgz'), 'utf8')).toBe(
            'sealed bytes',
        );
        writeFileSync(manifest, JSON.stringify({ 'other/owner.tgz': 'digest' }));
        expect(() => copyRuntimeArtifacts(root, temporary)).toThrow('vendor/npm tarballs');
    });

    it('generates exact dependencies with the fixed system archive tool', () => {
        const temporary = fixture();
        const core = packageArchive(temporary, 'core.tgz', { name: '@signalsafe/simulator-core' });
        packageArchive(temporary, 'tree.tgz', { name: '@signalsafe/tree-spec' });
        writeFileSync(join(temporary, 'runtime-artifacts/release.sha256'), 'receipt');
        prepareRuntimeConsumer(temporary);
        expect(execFileSync).toHaveBeenCalledWith(
            systemTarCommand(),
            ['-xOf', core, 'package/package.json'],
            { encoding: 'utf8' },
        );
        expect(
            JSON.parse(readFileSync(join(temporary, 'runtime-consumer/package.json'), 'utf8')),
        ).toEqual({
            name: 'simulator-runtime-consumer',
            private: true,
            type: 'module',
            dependencies: {
                '@signalsafe/simulator-core': `file:${core}`,
                '@signalsafe/tree-spec': `file:${join(temporary, 'runtime-artifacts/tree.tgz')}`,
            },
            overrides: {
                '@signalsafe/simulator-core': '$@signalsafe/simulator-core',
                '@signalsafe/tree-spec': '$@signalsafe/tree-spec',
            },
        });
        expect(() => prepareRuntimeConsumer(temporary)).toThrow();
    });

    it('refuses unnamed or linked archive inputs before writing a consumer manifest', () => {
        for (const manifest of [{}, { name: '' }]) {
            const temporary = fixture();
            packageArchive(temporary, 'invalid.tgz', manifest);
            expect(() => prepareRuntimeConsumer(temporary)).toThrow('package name');
            expect(existsSync(join(temporary, 'runtime-consumer/package.json'))).toBe(false);
        }
        const temporary = fixture();
        const artifacts = runtimeDirectory(temporary, 'artifacts', true);
        symlinkSync(join(fixture(), 'absent.tgz'), join(artifacts, 'linked.tgz'));
        expect(() => prepareRuntimeConsumer(temporary)).toThrow('regular files');
    });

    it('CLI entrypoints reject directory arguments and use the workflow-owned root', async () => {
        const temporary = fixture();
        vi.stubEnv('RUNNER_TEMP', temporary);
        for (const name of ['copy-runtime-artifacts', 'prepare-runtime-consumer']) {
            const file = fileURLToPath(new URL(`../scripts/${name}.mjs`, import.meta.url));
            process.argv = [process.execPath, file, 'unexpected-directory'];
            vi.resetModules();
            await expect(import(`../scripts/${name}.mjs`)).rejects.toThrow(
                'does not accept directory arguments',
            );
        }
        process.argv = [process.execPath];
        vi.resetModules();
        await import('../scripts/copy-runtime-artifacts.mjs');
        expect(existsSync(join(temporary, 'runtime-artifacts'))).toBe(false);
        const copyEntry = join(temporary, 'copy-entry.mjs');
        symlinkSync(
            resolve(import.meta.dirname, '../scripts/copy-runtime-artifacts.mjs'),
            copyEntry,
        );
        process.argv = [process.execPath, copyEntry];
        vi.resetModules();
        await import('../scripts/copy-runtime-artifacts.mjs');
        packageArchive(temporary, 'core.tgz', { name: '@signalsafe/simulator-core' });
        const consumerEntry = join(temporary, 'consumer-entry.mjs');
        symlinkSync(
            resolve(import.meta.dirname, '../scripts/prepare-runtime-consumer.mjs'),
            consumerEntry,
        );
        process.argv = [process.execPath, consumerEntry];
        vi.resetModules();
        await import('../scripts/prepare-runtime-consumer.mjs');
        expect(existsSync(join(temporary, 'runtime-consumer/package.json'))).toBe(true);
    });
});
