import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { SimulatorBrowserPayload } from '../../types/session.js';

export interface BrowserPageComponent {
    render: (navigate: (href: string) => void) => ReactNode;
}
export type ResolvedBrowserPage = string | BrowserPageComponent;
export type BrowserPageResolver = (
    key: string,
    version: string,
    signal: AbortSignal,
) => Promise<ResolvedBrowserPage>;
/** Hosts resolve immutable content; the shared browser retains navigation and sandbox ownership. */
export const BrowserPageContentContext = createContext<BrowserPageResolver | null>(null);
const REFERENCE = /^page:([a-z0-9][a-z0-9_-]{0,63})@([a-f0-9]{64})$/;
export function pageContentReference(content: string): { key: string; version: string } | null {
    const match = REFERENCE.exec(content);
    return match?.[1] && match[2] ? { key: match[1], version: match[2] } : null;
}

export function useBrowserPageContent(payload: SimulatorBrowserPayload | null) {
    const resolver = useContext(BrowserPageContentContext);
    const references = useMemo(
        () => [
            ...new Set(
                payload?.pages.flatMap((page) =>
                    page.layout === 'html' && page.content && page.content.startsWith('page:')
                        ? [page.content]
                        : [],
                ) ?? [],
            ),
        ],
        [payload],
    );
    const signature = JSON.stringify(references);
    const [loaded, setLoaded] = useState<{
        signature: string;
        resolver: BrowserPageResolver | null;
        content: ReadonlyMap<string, ResolvedBrowserPage>;
    }>();
    const [failure, setFailure] = useState<string>();
    useEffect(() => {
        if (references.length === 0) return;
        const controller = new AbortController();
        setFailure(undefined);
        void Promise.all(
            references.map(async (value): Promise<readonly [string, ResolvedBrowserPage]> => {
                const reference = pageContentReference(value);
                if (!reference || !resolver) throw new Error('Page version unavailable');
                return [value, await resolver(reference.key, reference.version, controller.signal)];
            }),
        )
            .then((entries) => {
                if (!controller.signal.aborted)
                    setLoaded({ signature, resolver, content: new Map(entries) });
            })
            .catch(() => {
                if (!controller.signal.aborted) setFailure(signature);
            });
        return () => controller.abort();
    }, [resolver, signature, references]);
    const pending =
        references.length > 0 && (loaded?.signature !== signature || loaded.resolver !== resolver);
    return {
        components: new Map(
            payload?.pages.flatMap((page) => {
                const value = page.content ? loaded?.content.get(page.content) : undefined;
                return value && typeof value !== 'string' ? [[page.id, value] as const] : [];
            }) ?? [],
        ),
        pending,
        failed: pending && failure === signature,
        payload:
            !payload || pending
                ? payload
                : {
                      ...payload,
                      pages: payload.pages.map((page) =>
                          page.layout === 'html' &&
                          page.content &&
                          loaded?.content.has(page.content)
                              ? {
                                    ...page,
                                    content:
                                        typeof loaded.content.get(page.content) === 'string'
                                            ? String(loaded.content.get(page.content))
                                            : '',
                                }
                              : page,
                      ),
                  },
    };
}
