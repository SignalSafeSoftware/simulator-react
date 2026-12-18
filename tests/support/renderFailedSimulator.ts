import { createElement } from 'react';
import { expect, vi } from 'vitest';
import SimulatorErrorBoundary, {
    type SimulatorErrorBoundaryProps,
} from '../../src/SimulatorErrorBoundary.js';
import { renderWithAct } from '../reactTestRenderer.js';

export async function renderFailedSimulator(
    options: Omit<SimulatorErrorBoundaryProps, 'children'> = {},
) {
    const failure = new Error('internal reducer dispatch failed at src/state/foo.ts:42');
    function Boom(): never {
        throw failure;
    }

    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
        const renderer = await renderWithAct(
            createElement(SimulatorErrorBoundary, { ...options, children: createElement(Boom) }),
        );
        // React 18 also reports the caught component. Reject anything else on stderr.
        const reports = errors.mock.calls.filter(
            ([message]) =>
                typeof message !== 'string' ||
                !message.startsWith('The above error occurred in the <Boom> component:'),
        );
        expect(reports).toEqual([
            ['[Simulator] Render error:', failure, expect.stringContaining('Boom')],
        ]);
        return renderer;
    } finally {
        errors.mockRestore();
    }
}
