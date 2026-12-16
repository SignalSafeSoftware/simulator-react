import { SimulatorButton } from '../ui/primitives.js';
import { SimulatorButtonTone } from '../ui/styles/simulatorClasses.js';
import { createContext, useContext, type ReactNode } from 'react';
import { resolveMockPage } from '../utils/navigation/resolveMockPage.js';
import type { SimulatorAction, SimulatorBrowserPage } from '../types/session.js';
import { SimulatorActions } from '../actions/simulatorActions.js';

export const MockPageLinkContext = createContext<{
    pages: readonly SimulatorBrowserPage[];
    onAction: (action: SimulatorAction) => void;
} | null>(null);

/** Links remain inside the mocked device. Standalone mailboxes retain plain text. */
export function useMockPageText(text: string): ReactNode {
    const context = useContext(MockPageLinkContext);
    if (!context) return text;
    const parts: ReactNode[] = [];
    let offset = 0;
    for (const match of text.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
        let href = match[0];
        let target = resolveMockPage(context.pages, href);
        while (!target && /[.,;!?)\]]$/.test(href)) {
            href = href.slice(0, -1);
            target = resolveMockPage(context.pages, href);
        }
        const index = match.index;
        parts.push(text.slice(offset, index));
        parts.push(
            target ? (
                <SimulatorButton
                    key={index}
                    tone={SimulatorButtonTone.Link}
                    onClick={(event) => {
                        event.preventDefault();
                        context.onAction(SimulatorActions.clickLink({ href, pageId: target.id }));
                    }}
                >
                    {href}
                </SimulatorButton>
            ) : (
                href
            ),
        );
        offset = index + href.length;
    }
    parts.push(text.slice(offset));
    return <>{parts}</>;
}

export function MockPageLinks({ text }: Readonly<{ text: string }>) {
    return useMockPageText(text);
}
