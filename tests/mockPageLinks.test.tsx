// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { MockPageLinkContext, MockPageLinks } from '../src/contract/MockPageLinks.js';
import { resolveMockPage } from '../src/utils/navigation/resolveMockPage.js';
import { getInitialSessionState } from '../src/state/simulatorSessionInitialState.js';
import { simulatorSessionReducer } from '../src/state/simulatorSessionReducer.js';
import { createPayload } from './support/createPayload.js';
const pages = [
    { id: 'Payment', url: 'https://mock.test/Payment?code=X', title: 'Payment', layout: 'content' },
];
afterEach(cleanup);
describe('included mocked pages', () => {
    it('matches complete URLs and preserves path, query and page ID case', () => {
        expect(resolveMockPage(pages, 'https://MOCK.test/Payment?code=X#form')?.id).toBe('Payment');
        for (const url of [
            'https://mock.test/payment?code=X',
            'https://mock.test/Payment?code=x',
            'https://evil.test/https://mock.test/Payment?code=X',
            'javascript:alert(1)',
            '/Payment?code=X',
        ])
            expect(resolveMockPage(pages, url)).toBeUndefined();
        expect(resolveMockPage(pages, undefined, 'payment')).toBeUndefined();
    });
    it.each(['email', 'messages'] as const)(
        'opens included links from %s and blocks other links',
        (app) => {
            const payload = { ...createPayload(), browser: { pages, defaultPageId: 'Payment' } };
            const initial = getInitialSessionState(payload);
            const state = { ...initial, view: { ...initial.view, activeApp: app } };
            const next = simulatorSessionReducer(state, {
                type: 'SIMULATOR_ACTION',
                action: { type: 'click_link', href: pages[0]!.url },
            });
            expect(next.view.activeApp).toBe('internet');
            expect(next.view.internet.screen).toBe('Payment');
            const blocked = simulatorSessionReducer(state, {
                type: 'SIMULATOR_ACTION',
                action: { type: 'click_link', href: 'https://not-included.test' },
            });
            expect(blocked.view.activeApp).toBe(app);
            expect(blocked.view.internet).toEqual(state.view.internet);
            expect(blocked.view.actionHistory).toHaveLength(1);
        },
    );
    it('makes only included inline URLs actionable without a real href', () => {
        const onAction = vi.fn();
        render(
            <MockPageLinkContext.Provider value={{ pages, onAction }}>
                <MockPageLinks text={`Visit ${pages[0]!.url}. Ignore https://other.test.`} />
            </MockPageLinkContext.Provider>,
        );
        const link = screen.getByRole('button');
        expect(link.getAttribute('href')).toBeNull();
        expect(link.textContent).toBe(pages[0]!.url);
        expect(screen.getAllByRole('button')).toHaveLength(1);
        fireEvent.click(link);
        expect(onAction).toHaveBeenCalledWith(
            expect.objectContaining({ type: 'click_link', pageId: 'Payment', href: pages[0]!.url }),
        );
    });
    it('keeps standalone mail text unchanged', () => {
        render(<MockPageLinks text={pages[0]!.url} />);
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.getByText(pages[0]!.url)).toBeTruthy();
    });
});
