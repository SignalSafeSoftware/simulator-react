// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
    BROWSER_ACTION_TYPE,
    BROWSER_ACTION_VERSION,
} from '@signalsafe/simulator-core/apps/browserProtocol';
import BrowserWorkbench, { type MockPage } from '../src/apps/browser/BrowserWorkbench';
import ScenarioBrowserWorkbench from '../src/apps/browser/ScenarioBrowserWorkbench';
import PhoneSimulatorShell from '../src/shell/PhoneSimulatorShell';
import { SimulatorActionType } from '../src/utils/telemetry/simulatorActionTaxonomy';
import type { SimulatorBrowserPayload } from '../src/types/session';

afterEach(cleanup);
const pages: [MockPage, MockPage] = [
    {
        id: 'One',
        title: 'First page',
        url: 'https://example.test/one',
        html: '<p>First full body</p>',
    },
    {
        id: 'Two',
        title: 'Second page',
        url: 'https://example.test/two',
        html: '<p>Second full body</p>',
    },
];
function address(value: string) {
    const input = screen.getByRole('textbox', { name: 'Search or enter address' });
    fireEvent.change(input, { target: { value } });
    const form = input.closest('form');
    if (!form) throw new Error('Missing workbench address form');
    fireEvent.submit(form);
}
it('resolves authored URLs, preserves browser history on edits and removes deleted pages', async () => {
    const onNavigate = vi.fn();
    const view = render(<BrowserWorkbench pages={pages} onNavigate={onNavigate} />);
    address(pages[1].url);
    expect(screen.getByTitle('Second page').getAttribute('srcdoc')).toContain('Second full body');
    fireEvent.click(screen.getByRole('button', { name: 'Back page' }));
    expect(screen.getByTitle('First page')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Forward page' }));
    const updated = [pages[0], { ...pages[1], html: '<p>Updated full body</p>' }];
    view.rerender(<BrowserWorkbench pages={updated} onNavigate={onNavigate} />);
    await waitFor(() =>
        expect(screen.getByTitle('Second page').getAttribute('srcdoc')).toContain(
            'Updated full body',
        ),
    );
    expect(screen.getByRole('button', { name: 'Back page' }).hasAttribute('disabled')).toBe(false);
    view.rerender(<BrowserWorkbench pages={[pages[0]]} onNavigate={onNavigate} />);
    await waitFor(() => expect(screen.queryByTitle('Second page')).toBeNull());
    expect(screen.getByTitle('First page')).toBeDefined();
    view.rerender(
        <BrowserWorkbench
            pages={[pages[1]]}
            pageId='removed-authored-id'
            onNavigate={onNavigate}
        />,
    );
    await waitFor(() => expect(screen.getByTitle('Second page')).toBeDefined());
    expect(onNavigate).toHaveBeenCalledWith(pages[1]);
});
it('accepts external page selection and contains unknown URL navigation in the sandbox', async () => {
    const view = render(<BrowserWorkbench pages={pages} pageId='One' />);
    address('https://unknown.example.test/path');
    expect(screen.getByTitle('Page unavailable')).toBeDefined();
    view.rerender(<BrowserWorkbench pages={pages} pageId='Two' />);
    await waitFor(() => expect(screen.getByTitle('Second page')).toBeDefined());
});
it('maps authored links and form submissions to scenario actions without collecting field values', () => {
    const onAction = vi.fn();
    const onNavigate = vi.fn();
    const payload: SimulatorBrowserPayload = {
        defaultPageId: 'One',
        pages: [
            {
                id: 'One',
                url: pages[0].url,
                title: 'Login',
                layout: 'login',
                submitTargetPageId: 'ResultCase',
                formFields: [{ name: 'password', label: 'Password', type: 'password' }],
                buttons: [{ label: 'Next', targetPageId: 'Two' }],
            },
            {
                id: 'ResultCase',
                url: 'https://example.test/result',
                title: 'Result page',
                layout: 'result',
                content: 'Submission complete',
                formFields: [{ name: 'unused', type: 'text', label: 'Not a login' }],
            },
        ],
    };
    render(
        <ScenarioBrowserWorkbench
            payload={payload}
            screen='One'
            onAction={onAction}
            onNavigate={onNavigate}
        />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(onAction).toHaveBeenCalledWith({
        type: SimulatorActionType.ClickLink,
        href: pages[0].url,
        linkIndex: 0,
        pageId: 'Two',
    });
    fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'never-forward-this' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onAction).toHaveBeenCalledWith({
        type: SimulatorActionType.SubmitForm,
        submitMetadata: {},
    });
    expect(JSON.stringify(onAction.mock.calls)).not.toContain('never-forward-this');
    expect(screen.getByText('Submission complete')).toBeDefined();
    expect(screen.queryByLabelText('Not a login')).toBeNull();
    expect(onNavigate).toHaveBeenCalledWith('ResultCase');
    expect(screen.queryByText('submit: scenario-submit')).toBeNull();
});
it('leaves frame dimensions to the shared theme in standalone and compact modes', () => {
    const { container, rerender } = render(
        <PhoneSimulatorShell activeChannel='phone' onChannelChange={() => undefined} />,
    );
    expect(container.querySelector('.simulator-shell__frame')?.getAttribute('style')).toBeNull();
    rerender(
        <PhoneSimulatorShell activeChannel='phone' compact onChannelChange={() => undefined} />,
    );
    expect(container.querySelector('.simulator-shell__frame')?.getAttribute('style')).toBeNull();
});
it('renders imported rich Pages in the sandbox and routes only included page links', () => {
    const onAction = vi.fn();
    render(
        <ScenarioBrowserWorkbench
            payload={{
                defaultPageId: 'rich',
                pages: [
                    {
                        id: 'rich',
                        title: 'Rich page',
                        url: 'https://mock.test/rich',
                        layout: 'html',
                        content:
                            '<h2>Rich heading</h2><a href="https://mock.test/next" data-simulator-action="page-link:https://mock.test/next">Next</a><script>fetch("https://outside.test")</script>',
                    },
                    {
                        id: 'next',
                        title: 'Next page',
                        url: 'https://mock.test/next',
                        layout: 'content',
                        content: 'Included target',
                    },
                ],
            }}
            screen='rich'
            onAction={onAction}
        />,
    );
    const frame = screen.getByTitle('Rich page');
    if (!(frame instanceof HTMLIFrameElement)) throw new Error('Missing mocked page iframe');
    const source = frame.getAttribute('srcdoc') ?? '';
    expect(source).toContain('<h2>Rich heading</h2>');
    expect(source).not.toContain('fetch("https://outside.test")');
    expect(source).toContain("connect-src 'none'");
    const session = /"session":"([^"]+)"/.exec(source)?.[1];
    const post = (href: string) =>
        act(() =>
            window.dispatchEvent(
                new MessageEvent('message', {
                    origin: 'null',
                    source: frame.contentWindow,
                    data: {
                        type: BROWSER_ACTION_TYPE,
                        version: BROWSER_ACTION_VERSION,
                        pageId: 'rich',
                        session,
                        action: `page-link:${href}`,
                        event: 'click',
                        values: {},
                    },
                }),
            ),
        );
    post('https://outside.test');
    expect(screen.queryByTitle('Next page')).toBeNull();
    post('https://mock.test/next');
    expect(screen.getByText('Included target')).toBeDefined();
    expect(onAction).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'click_link', href: 'https://mock.test/next' }),
    );
});

it('uses the configured Home page after a deep link and retains Back history', () => {
    render(<BrowserWorkbench pages={pages} pageId='One' homePageId='Two' />);
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(screen.getByTitle('Second page')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Back page' }));
    expect(screen.getByTitle('First page')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Forward page' }));
    expect(screen.getByTitle('Second page')).toBeDefined();
});

it('shares history, address entry and refresh between structured and HTML pages', () => {
    const onAction = vi.fn();
    render(
        <ScenarioBrowserWorkbench
            screen='login'
            onAction={onAction}
            payload={{
                defaultPageId: 'home',
                pages: [
                    {
                        id: 'login',
                        title: 'Structured login',
                        url: 'https://mock.test/login',
                        layout: 'login',
                        formFields: [{ name: 'reference', label: 'Reference', type: 'text' }],
                    },
                    {
                        id: 'home',
                        title: 'Configured home',
                        url: 'https://mock.test/home',
                        layout: 'content',
                        content: 'Default page body',
                    },
                    {
                        id: 'rich',
                        title: 'HTML destination',
                        url: 'https://mock.test/rich',
                        layout: 'html',
                        content: '<p>HTML body</p>',
                    },
                ],
            }}
        />,
    );
    const field = screen.getByLabelText('Reference');
    fireEvent.change(field, { target: { value: 'synthetic test value' } });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(screen.getByLabelText('Reference').getAttribute('value')).toBeNull();
    expect(screen.getByLabelText('Reference')).not.toBe(field);
    address('https://mock.test/rich');
    expect(screen.getByTitle('HTML destination')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Back page' }));
    expect(screen.getByLabelText('Reference')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Forward page' }));
    expect(screen.getByTitle('HTML destination')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(screen.getByText('Default page body')).toBeDefined();
    expect(
        screen.getByRole('textbox', { name: 'Search or enter address' }).getAttribute('value'),
    ).toBe('https://mock.test/home');
    fireEvent.click(screen.getByRole('button', { name: 'Back page' }));
    expect(screen.getByTitle('HTML destination')).toBeDefined();
    expect(JSON.stringify(onAction.mock.calls)).not.toContain('synthetic test value');
    expect(document.querySelectorAll('.prototype-address-group')).toHaveLength(1);
});

it('restores the authored Home address when Home is already selected', () => {
    const onNavigate = vi.fn();
    render(<BrowserWorkbench pages={pages} homePageId='One' onNavigate={onNavigate} />);
    onNavigate.mockClear();
    const input = screen.getByRole('textbox', { name: 'Search or enter address' });
    fireEvent.change(input, { target: { value: 'unsubmitted address' } });
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(input).toHaveProperty('value', pages[0].url);
    expect(onNavigate).not.toHaveBeenCalled();
});
