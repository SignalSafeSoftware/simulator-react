// @vitest-environment jsdom
import { getInitialSessionState } from '../src/state/simulatorSessionInitialState.js';
import { simulatorSessionReducer } from '../src/state/simulatorSessionReducer.js';
import { renderActiveScreen } from '../src/screenRegistry/registry.js';
import { employeeDeviceWorld } from './support/fixtureWorlds.js';
import { useReducer, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import BrowserSimulatorView from '../src/views/browser/BrowserSimulatorView.js';
import type { SimulatorBrowserPayload } from '../src/types/session.js';
const payload: SimulatorBrowserPayload = {
    defaultPageId: 'search',
    pages: [
        {
            id: 'search',
            title: 'Search',
            url: 'https://search.test',
            layout: 'content',
            buttons: [{ label: 'Delivery', targetPageId: 'delivery' }],
        },
        {
            id: 'delivery',
            title: 'Delivery',
            url: 'https://delivery.test',
            layout: 'content',
            buttons: [{ label: 'Other', targetPageId: 'other' }],
        },
        { id: 'other', title: 'Other', url: 'https://other.test', layout: 'content' },
    ],
};
afterEach(cleanup);
it('restores session-owned Back after an app switch and keeps forward and Home navigation synchronized', async () => {
    const actions = vi.fn(),
        back = vi.fn();
    function Session() {
        const [visible, setVisible] = useState(true);
        const [view, setView] = useState({ screen: 'search', stack: [] as string[] });
        return (
            <>
                <button onClick={() => setVisible((value) => !value)}>
                    Switch email and Internet
                </button>
                <output aria-label='Session history'>{JSON.stringify(view)}</output>
                {visible && (
                    <BrowserSimulatorView
                        payload={payload}
                        screen={view.screen}
                        stack={view.stack}
                        onAction={actions}
                        onNavigate={(next) =>
                            setView((current) =>
                                current.screen === next
                                    ? current
                                    : { screen: next, stack: [...current.stack, current.screen] },
                            )
                        }
                        onBack={() => {
                            back();
                            setView((current) => ({
                                screen: current.stack.at(-1) ?? 'search',
                                stack: current.stack.slice(0, -1),
                            }));
                        }}
                    />
                )}
            </>
        );
    }
    render(<Session />);
    fireEvent.click(screen.getByRole('button', { name: 'Delivery' }));
    expect(screen.getByLabelText('Session history').textContent).toContain('"stack":["search"]');
    fireEvent.click(screen.getByRole('button', { name: 'Switch email and Internet' }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch email and Internet' }));
    expect(screen.getByRole('button', { name: 'Back page' }).hasAttribute('disabled')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Back page' }));
    expect(back).toHaveBeenCalledOnce();
    expect(screen.getByLabelText('Session history').textContent).toContain(
        '"screen":"search","stack":[]',
    );
    expect(screen.getByRole('button', { name: 'Forward page' }).hasAttribute('disabled')).toBe(
        false,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Forward page' }));
    expect(screen.getByLabelText('Session history').textContent).toContain(
        '"screen":"delivery","stack":["search"]',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(screen.getByLabelText('Session history').textContent).toContain(
        '"screen":"search","stack":["search","delivery"]',
    );
    expect(actions.mock.calls.filter(([action]) => action.type === 'click_link')).toHaveLength(1);
});
it('does not invent Back navigation for an empty session stack or drop its owner for unavailable retained pages', () => {
    const onBack = vi.fn(),
        onAction = vi.fn();
    const view = render(
        <BrowserSimulatorView
            payload={payload}
            screen='delivery'
            stack={[]}
            onAction={onAction}
            onBack={onBack}
        />,
    );
    expect(screen.getByRole('button', { name: 'Back page' }).hasAttribute('disabled')).toBe(true);
    view.rerender(
        <BrowserSimulatorView
            payload={payload}
            screen='delivery'
            stack={['removed']}
            onAction={onAction}
            onBack={onBack}
        />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back page' }));
    expect(onBack).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Other' })).toBeDefined();
    view.rerender(
        <BrowserSimulatorView
            payload={payload}
            screen='other'
            stack={['delivery']}
            onAction={onAction}
            onBack={onBack}
        />,
    );
    expect(
        screen.getByRole('textbox', { name: 'Search or enter address' }).getAttribute('value'),
    ).toBe('https://other.test');
    fireEvent.click(screen.getByRole('button', { name: 'Back page' }));
    expect(onBack).toHaveBeenCalledTimes(2);
});
it('routes registry address navigation through the session history reducer without duplicate link actions', () => {
    const dispatch = vi.fn();
    const initial = getInitialSessionState({
        ...employeeDeviceWorld(),
        browser: payload,
        entryPoint: { app: 'internet', screen: 'search' },
    });
    function Session() {
        const [state, send] = useReducer(simulatorSessionReducer, initial);
        return (
            <>
                <button
                    onClick={() =>
                        send({
                            type: 'SWITCH_APP',
                            app: state.view.activeApp === 'internet' ? 'email' : 'internet',
                        })
                    }
                >
                    Switch active app
                </button>
                <output aria-label='Registry history'>{JSON.stringify(state.view.internet)}</output>
                {state.view.activeApp === 'internet' &&
                    renderActiveScreen('internet', {
                        state,
                        capabilities: {
                            phone: { dial: false, voicemail: false, directory: false },
                            home: { store: false, settings: false },
                            emailAttachments: false,
                            browserForms: true,
                        },
                        dispatch: (action) => {
                            dispatch(action);
                            send(action);
                        },
                        onAction: (action) => send({ type: 'SIMULATOR_ACTION', action }),
                        onSelectEmail: vi.fn(),
                        onBack: () => send({ type: 'BACK' }),
                        onSmsRevealNext: vi.fn(),
                        onSelectThread: vi.fn(),
                    })}
            </>
        );
    }
    render(<Session />);
    const address = screen.getByRole('textbox', { name: 'Search or enter address' });
    fireEvent.change(address, { target: { value: 'https://delivery.test' } });
    const form = address.closest('form');
    if (!form) throw new Error('Missing address form');
    fireEvent.submit(form);
    expect(dispatch).toHaveBeenCalledWith({ type: 'BROWSER_SCREEN', screen: 'delivery' });
    expect(screen.getByLabelText('Registry history').textContent).toContain('"stack":["search"]');
    fireEvent.click(screen.getByRole('button', { name: 'Switch active app' }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch active app' }));
    fireEvent.click(screen.getByRole('button', { name: 'Back page' }));
    expect(screen.getByLabelText('Registry history').textContent).toContain(
        '"screen":"search","stack":[]',
    );
});
it.each(['https://unavailable.test/page', 'delivery tracking'])(
    'returns from transient address %s without consuming authored session history',
    (address) => {
        const onBack = vi.fn(),
            onNavigate = vi.fn(),
            onAction = vi.fn();
        const props = {
            payload,
            screen: 'search',
            stack: [] as string[],
            onBack,
            onNavigate,
            onAction,
        };
        const view = render(<BrowserSimulatorView {...props} />);
        const input = screen.getByRole('textbox', { name: 'Search or enter address' });
        fireEvent.change(input, { target: { value: address } });
        const form = input.closest('form');
        if (!form) throw new Error('Missing address form');
        fireEvent.submit(form);
        expect(screen.getByRole('button', { name: 'Back page' }).hasAttribute('disabled')).toBe(
            false,
        );
        // A host update can recreate page content while the session still points at Search.
        view.rerender(
            <BrowserSimulatorView
                {...props}
                payload={{ ...payload, pages: [...payload.pages] }}
                stack={[]}
            />,
        );
        expect(screen.getByRole('button', { name: 'Back page' }).hasAttribute('disabled')).toBe(
            false,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Back page' }));
        expect(
            screen.getByRole('textbox', { name: 'Search or enter address' }).getAttribute('value'),
        ).toBe('https://search.test');
        expect(screen.getByRole('button', { name: 'Delivery' })).toBeDefined();
        expect(onBack).not.toHaveBeenCalled();
        expect(onNavigate).toHaveBeenCalledWith('search');
        expect(screen.getByRole('button', { name: 'Back page' }).hasAttribute('disabled')).toBe(
            true,
        );
        expect(screen.getByRole('button', { name: 'Forward page' }).hasAttribute('disabled')).toBe(
            false,
        );
    },
);
