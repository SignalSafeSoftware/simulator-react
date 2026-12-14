import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const require = createRequire(import.meta.url);
const packageRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    resolve: {
        alias: [
            { find: /^react-dom\/server$/, replacement: require.resolve('react-dom/server') },
            {
                find: /^@signalsafe\/simulator-react\/(.+)$/,
                replacement: path.resolve(packageRoot, 'src') + '/$1',
            },
            {
                find: '@workspace-simulator-test-support',
                replacement: path.resolve(packageRoot, 'tests/support'),
            },
            {
                find: /^@workspace-simulator-test-support\/(.+)$/,
                replacement: path.resolve(packageRoot, 'tests/support') + '/$1',
            },
        ],
    },
    test: {
        environment: 'node',
        setupFiles: ['tests/support/setupDom.ts'],
        include: ['tests/**/*.test.{ts,tsx,mjs}'],
        coverage: {
            provider: 'v8',
            thresholds: {
                perFile: true,
                statements: 100,
                branches: 100,
                functions: 100,
                lines: 100,
            },
            include: [
                'src/**',
                'scripts/audit-dependencies.mjs',
                'scripts/check-module-boundaries.mjs',
                'scripts/check-package-artifacts.mjs',
                'scripts/clean-dist.mjs',
                'scripts/fix-node-esm-relative-imports.ts',
                'scripts/smoke-package-lib.mjs',
                'scripts/smoke-package-checks.mjs',
                'scripts/prepare-runtime-consumer.mjs',
                'scripts/copy-runtime-artifacts.mjs',
                'scripts/runtime-artifact-paths.mjs',
                'docs/examples/**/*.ts',
            ],
            exclude: ['src/**/*.d.ts'],
            reporter: ['text', 'json-summary', 'lcov'],
            reportsDirectory: 'coverage',
        },
    },
});
