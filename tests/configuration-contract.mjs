import assert from 'node:assert/strict';
import { test } from 'node:test';
import configuration from '../vitest.config.ts';

test('the owning suite enforces source boundaries and complete authored coverage', () => {
    assert.equal(configuration.test.environment, 'node');
    assert.deepEqual(configuration.test.setupFiles, ['tests/support/setupDom.ts']);
    assert.deepEqual(configuration.test.include, ['tests/**/*.test.{ts,tsx,mjs}']);
    assert.equal(configuration.test.coverage.provider, 'v8');
    assert.deepEqual(configuration.test.coverage.thresholds, {
        perFile: true,
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
    });
    assert.deepEqual(configuration.test.coverage.include, [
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
    ]);
    assert.deepEqual(configuration.test.coverage.exclude, ['src/**/*.d.ts']);
    assert.ok(configuration.test.coverage.reporter.includes('lcov'));
    assert.equal(configuration.test.coverage.reportsDirectory, 'coverage');
    const server = configuration.resolve.alias.find((entry) =>
        entry.find.test?.('react-dom/server'),
    );
    assert.match(server.replacement, /react-dom/);
    const own = configuration.resolve.alias.find((entry) =>
        entry.find.test?.('@signalsafe/simulator-react/view'),
    );
    assert.ok(own.replacement.endsWith('/src/$1'));
    assert.ok(
        configuration.resolve.alias.some(
            (entry) => entry.find === '@workspace-simulator-test-support',
        ),
    );
});
