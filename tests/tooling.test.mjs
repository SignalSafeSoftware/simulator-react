import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
    files: new Map(),
    entries: [],
    removed: vi.fn(),
    written: vi.fn(),
}));
vi.mock('node:fs', () => ({
    readFileSync: vi.fn((file) => {
        if (!state.files.has(String(file))) throw new Error(`Unexpected fixture read: ${file}`);
        return state.files.get(String(file));
    }),
    readdirSync: vi.fn(() => state.entries),
    rmSync: state.removed,
    writeFileSync: state.written,
}));

const root = resolve(import.meta.dirname, '..');
const artifact = 'vendor/npm/package.tgz';
const load = (name) => import(`../scripts/${name}.mjs`);
const manifest = (value) => state.files.set(resolve(root, 'package.json'), JSON.stringify(value));

beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    state.files.clear();
    state.entries = [];
});

describe('production build and validation tools', () => {
    it('cleans obsolete build outputs from the owning package', async () => {
        await load('clean-dist');
        expect(state.removed).toHaveBeenCalledWith(resolve(root, 'dist'), {
            recursive: true,
            force: true,
        });
    });

    it('verifies registered artifact bytes and accepts a registry-only release', async () => {
        const output = vi.spyOn(console, 'log').mockImplementation(() => {});
        try {
            manifest({ name: 'fixture', dependencies: { package: '^1.0.0' } });
            await load('check-package-artifacts');
            expect(output).toHaveBeenLastCalledWith('Verified 0 local artifacts for fixture.');
            vi.resetModules();
            const contents = 'sealed package bytes';
            manifest({ name: 'fixture', dependencies: { package: `file:${artifact}` } });
            state.files.set(resolve(root, artifact), contents);
            state.files.set(
                resolve(root, 'vendor/npm/manifest.json'),
                JSON.stringify({ [artifact]: createHash('sha256').update(contents).digest('hex') }),
            );
            await load('check-package-artifacts');
            expect(output).toHaveBeenLastCalledWith('Verified 1 local artifacts for fixture.');
        } finally {
            output.mockRestore();
        }
    });

    it.each(['unmanaged', 'changed', 'stale', 'release'])(
        'rejects %s local artifact states',
        async (condition) => {
            manifest({ name: 'fixture', dependencies: { package: `file:${artifact}` } });
            state.files.set(resolve(root, artifact), 'changed bytes');
            state.files.set(
                resolve(root, 'vendor/npm/manifest.json'),
                JSON.stringify({ [artifact]: 'invalid hash' }),
            );
            if (condition === 'unmanaged') {
                manifest({ dependencies: { package: 'file:outside/package.tgz' } });
            }
            if (condition === 'stale') {
                const hash = createHash('sha256').update('changed bytes').digest('hex');
                state.files.set(
                    resolve(root, 'vendor/npm/manifest.json'),
                    JSON.stringify({ [artifact]: hash, 'vendor/npm/stale.tgz': hash }),
                );
            }
            const original = process.argv;
            if (condition === 'release') process.argv = [...original, '--release'];
            try {
                await expect(load('check-package-artifacts')).rejects.toThrow();
            } finally {
                process.argv = original;
            }
        },
    );

    it('checks actual module owners and rejects forwarding, barrels and invalid imports', async () => {
        manifest({ name: '@signalsafe/simulator-core' });
        state.entries = ['valid.ts', 'owner.ts'];
        state.files.set(resolve(root, 'src/valid.ts'), "import { x } from './owner.js';");
        state.files.set(resolve(root, 'src/owner.ts'), 'export const x = 1;');
        await load('check-module-boundaries');
        vi.resetModules();
        manifest({ name: '@signalsafe/simulator-react' });
        state.entries = ['index.ts', 'apps/local.tsx', 'bad.ts'];
        state.files.set(resolve(root, 'src/index.ts'), 'export const x = 1;');
        state.files.set(resolve(root, 'src/apps/local.tsx'), 'export const app = 1;');
        state.files.set(
            resolve(root, 'src/bad.ts'),
            "export { x } from './index.js';\nimport './missing.js';\nimport 'external';\nimport '@signalsafe/simulator-react';\nimport '@signalsafe/simulator-react/view';",
        );
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const code = process.exitCode;
        try {
            await load('check-module-boundaries');
            expect(process.exitCode).toBe(1);
            const message = error.mock.calls.flat().join('\n');
            for (const expected of [
                'forwarding exports',
                'barrel files',
                'feature directory',
                'unresolved source import',
                'owners directly',
                'public package entry',
            ]) {
                expect(message).toContain(expected);
            }
        } finally {
            process.exitCode = code;
            error.mockRestore();
        }
    });

    it.each([
        ["export * from './owner.js';", true],
        ["export * as namespace from './owner.js';", true],
        ["export type * from './owner.js';", true],
        ["export type * as namespace from './owner.js';", true],
        ["export { x as renamed } from './owner.js';", true],
        ["export type { X } from './owner.js';", true],
        ['export\n{\n x, type X\n}\nfrom\n"./owner.js";', true],
        ["export {} from './owner.js';", true],
        ["export/* type annotation */ { x } from './owner.js';", true],
        ["/* export * from './owner.js'; */ export const x = 1;", false],
        ["// export * from './owner.js';", true],
        ["import { x } from './owner.js'; export { x };", false],
        ["export const text = 'from owner';", false],
        ["export * as namespace './owner.js';", false],
        ["reexport { x } from './owner.js';", false],
        ["export { x } from '';", false],
    ])('preserves forwarding recognition for %s', async (source, rejected) => {
        manifest({ name: '@signalsafe/simulator-react' });
        state.entries = ['fixture.tsx', 'owner.ts'];
        state.files.set(resolve(root, 'src/fixture.tsx'), source);
        state.files.set(resolve(root, 'src/owner.ts'), 'export const x = 1;');
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const output = vi.spyOn(console, 'log').mockImplementation(() => {});
        const code = process.exitCode;
        try {
            process.exitCode = undefined;
            await load('check-module-boundaries');
            if (rejected) {
                expect(process.exitCode).toBe(1);
                expect(error).toHaveBeenCalledExactlyOnceWith(
                    'fixture.tsx: import from the owning module instead of forwarding exports',
                );
            } else {
                expect(error).not.toHaveBeenCalled();
                expect(process.exitCode).toBeUndefined();
            }
        } finally {
            process.exitCode = code;
            error.mockRestore();
            output.mockRestore();
        }
    });

    it('checks declaration files while leaving JavaScript files outside the source guard', async () => {
        manifest({ name: '@signalsafe/simulator-react' });
        state.entries = ['contract.d.ts', 'ignored.js', 'ignored.jsx', 'ignored.mjs'];
        state.files.set(resolve(root, 'src/contract.d.ts'), "export type { X } from 'external';");
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const code = process.exitCode;
        try {
            await load('check-module-boundaries');
            expect(error).toHaveBeenCalledExactlyOnceWith(
                'contract.d.ts: import from the owning module instead of forwarding exports',
            );
        } finally {
            process.exitCode = code;
            error.mockRestore();
        }
    });

    it('keeps the shipped Home authoring fixture explicit and executable', async () => {
        const { demoHomeFixture } = await import('../docs/examples/demo-home-fixture.ts');
        expect(demoHomeFixture.widgets).toEqual([{ id: 'demo-queue', label: 'Q Test queue' }]);
        expect(demoHomeFixture.featuredApps).toEqual([{ id: 'demo-quality-app', name: 'Q Test' }]);
        expect(demoHomeFixture.settingsSections).toEqual([
            { id: 'demo-general', title: 'Demo configuration' },
        ]);
    });
});
