// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ScenarioBrowserWorkbench from '../src/apps/browser/ScenarioBrowserWorkbench.js';
import {
    BrowserPageContentContext,
    pageContentReference,
    type BrowserPageResolver,
    type ResolvedBrowserPage,
} from '../src/apps/browser/BrowserPageContent.js';
import type { SimulatorBrowserPayload } from '../src/types/session.js';

afterEach(cleanup);
const version = 'a'.repeat(64);
const payload: SimulatorBrowserPayload = {
    defaultPageId: 'one',
    pages: [
        {
            id: 'one',
            title: 'Pinned Page',
            url: 'https://example.test',
            layout: 'html',
            content: `page:test_page@${version}`,
        },
    ],
};
it('resolves the exact pinned key and version before sandbox rendering', async () => {
    const read = vi.fn().mockResolvedValue('<p>Retained body</p>');
    render(
        <BrowserPageContentContext.Provider value={read}>
            <ScenarioBrowserWorkbench payload={payload} screen='one' onAction={vi.fn()} />
        </BrowserPageContentContext.Provider>,
    );
    expect(screen.getByText('Loading pinned Pages…')).toBeDefined();
    const frame = await screen.findByTitle('Pinned Page');
    expect(frame.getAttribute('srcdoc')).toContain('Retained body');
    expect(frame.getAttribute('srcdoc')).not.toContain(`page:test_page@${version}`);
    expect(read).toHaveBeenCalledWith('test_page', version, expect.any(AbortSignal));
});
it('fails closed for a missing immutable version instead of showing the reference as HTML', async () => {
    const read = vi.fn().mockRejectedValue(new Error('missing'));
    render(
        <BrowserPageContentContext.Provider value={read}>
            <ScenarioBrowserWorkbench payload={payload} screen='one' onAction={vi.fn()} />
        </BrowserPageContentContext.Provider>,
    );
    await waitFor(() =>
        expect(screen.getByRole('alert').textContent).toContain('could not be loaded'),
    );
    expect(screen.queryByTitle('Pinned Page')).toBeNull();
});
it('preserves existing inline publications without a content provider', () => {
    render(
        <ScenarioBrowserWorkbench
            payload={{
                ...payload,
                pages: [{ ...payload.pages[0]!, content: '<p>Original publication</p>' }],
            }}
            screen='one'
            onAction={vi.fn()}
        />,
    );
    expect(screen.getByTitle('Pinned Page').getAttribute('srcdoc')).toContain(
        'Original publication',
    );
    expect(pageContentReference('not-a-reference')).toBeNull();
});

it('rejects malformed reserved references without sending them to the sandbox', async () => {
    const read = vi.fn();
    render(
        <BrowserPageContentContext.Provider value={read}>
            <ScenarioBrowserWorkbench
                payload={{
                    ...payload,
                    pages: [{ ...payload.pages[0]!, content: 'page:test_page@invalid' }],
                }}
                screen='one'
                onAction={vi.fn()}
            />
        </BrowserPageContentContext.Provider>,
    );
    await screen.findByRole('alert');
    expect(read).not.toHaveBeenCalled();
    expect(screen.queryByTitle('Pinned Page')).toBeNull();
});
it('does not reuse resolved content when the host resolver changes', async () => {
    const first = vi.fn().mockResolvedValue('<p>First authority</p>');
    let complete: ((value: string) => void) | undefined;
    const second = vi.fn(
        () =>
            new Promise<string>((resolve) => {
                complete = resolve;
            }),
    );
    const view = render(
        <BrowserPageContentContext.Provider value={first}>
            <ScenarioBrowserWorkbench payload={payload} screen='one' onAction={vi.fn()} />
        </BrowserPageContentContext.Provider>,
    );
    await screen.findByTitle('Pinned Page');
    view.rerender(
        <BrowserPageContentContext.Provider value={second}>
            <ScenarioBrowserWorkbench payload={payload} screen='one' onAction={vi.fn()} />
        </BrowserPageContentContext.Provider>,
    );
    expect(screen.queryByTitle('Pinned Page')).toBeNull();
    await act(async () => {
        complete?.('<p>Second authority</p>');
    });
    expect((await screen.findByTitle('Pinned Page')).getAttribute('srcdoc')).toContain(
        'Second authority',
    );
});

it('keeps composed Page links on the shared toolbar history and configured Home path', async () => {
    const read = vi.fn().mockResolvedValue({
        render: (navigate: (href: string) => void) => (
            <>
                <button type='button' onClick={() => navigate('https://example.test/two')}>
                    Composed link
                </button>
                <button type='button' onClick={() => navigate('https://not-included.test')}>
                    Unavailable composed link
                </button>
            </>
        ),
    });
    const onAction = vi.fn();
    render(
        <BrowserPageContentContext.Provider value={read}>
            <ScenarioBrowserWorkbench
                payload={{
                    ...payload,
                    pages: [
                        ...payload.pages,
                        {
                            id: 'two',
                            title: 'Second page',
                            url: 'https://example.test/two',
                            layout: 'html',
                            content: '<p>Destination</p>',
                        },
                    ],
                }}
                screen='one'
                onAction={onAction}
            />
        </BrowserPageContentContext.Provider>,
    );
    const link = await screen.findByRole('button', { name: 'Composed link' });
    await act(async () =>
        screen.getByRole('button', { name: 'Unavailable composed link' }).click(),
    );
    expect(screen.queryByTitle('Second page')).toBeNull();
    expect(screen.getByRole('button', { name: 'Composed link' })).toBeDefined();
    await act(async () => link.click());
    expect(screen.getByTitle('Second page').getAttribute('srcdoc')).toContain('Destination');
    await act(async () => screen.getByRole('button', { name: 'Back page' }).click());
    expect(screen.getByRole('button', { name: 'Composed link' })).toBeDefined();
    await act(async () => screen.getByRole('button', { name: 'Forward page' }).click());
    await act(async () => screen.getByRole('button', { name: 'Home' }).click());
    expect(screen.getByRole('button', { name: 'Composed link' })).toBeDefined();
    expect(onAction).toHaveBeenCalledWith(
        expect.objectContaining({ href: 'https://example.test/two' }),
    );
});

it.each(['resolve', 'reject'] as const)(
    'ignores an aborted %s when the same Page is opened again before the old lookup settles',
    async (settle) => {
        let resolveFirst: ((value: ResolvedBrowserPage) => void) | undefined;
        let rejectFirst: ((reason: Error) => void) | undefined;
        let resolveSecond: ((value: ResolvedBrowserPage) => void) | undefined;
        const first = new Promise<ResolvedBrowserPage>((resolve, reject) => {
            resolveFirst = resolve;
            rejectFirst = reject;
        });
        const second = new Promise<ResolvedBrowserPage>((resolve) => {
            resolveSecond = resolve;
        });
        const read = vi
            .fn<BrowserPageResolver>()
            .mockReturnValueOnce(first)
            .mockReturnValueOnce(second);
        const content = (value: SimulatorBrowserPayload | null) => (
            <BrowserPageContentContext.Provider value={read}>
                <ScenarioBrowserWorkbench payload={value} screen='one' onAction={vi.fn()} />
            </BrowserPageContentContext.Provider>
        );
        const view = render(content(payload));
        const signal = read.mock.calls[0]?.[2];
        view.rerender(content(null));
        expect(signal?.aborted).toBe(true);
        view.rerender(content(payload));
        expect(read).toHaveBeenCalledTimes(2);
        await act(async () => {
            if (settle === 'resolve') resolveFirst?.('<p>Stale Page</p>');
            else rejectFirst?.(new Error('Stale lookup failed'));
        });
        expect(screen.queryByRole('alert')).toBeNull();
        expect(screen.queryByTitle('Pinned Page')).toBeNull();
        expect(screen.getByText('Loading pinned Pages…')).toBeDefined();
        await act(async () => resolveSecond?.('<p>Fresh Page</p>'));
        expect((await screen.findByTitle('Pinned Page')).getAttribute('srcdoc')).toContain(
            'Fresh Page',
        );
    },
);
