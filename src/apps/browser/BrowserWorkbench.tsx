import { simulatorAnchorAttributes } from '../../contract/semanticAnchors.js';
import { SIM_BTN_OUTLINE } from '../../ui/styles/simulatorClasses.js';
import {
    BROWSER_ACTION_TYPE,
    BROWSER_ACTION_VERSION,
    browserActionSchema,
    type BrowserAction,
} from '@signalsafe/simulator-core/apps/browserProtocol';
import { BrowserToolbar } from './BrowserToolbar.js';
import { DevicePage } from '../shared/DevicePage.js';
import { createSimulatorId } from '@signalsafe/simulator-core/apps/id';
import { useEffect, useMemo, useRef, useState, Fragment, type ReactNode } from 'react';
import { useBrowserHistory } from './useBrowserHistory.js';
import { buildBrowserDocument } from './browserDocument.js';
import { SEARCH_ACTION, searchResultPage, unavailablePage } from './browserWorkbenchPages.js';
import { useSimulatorLocale } from '../../i18n/SimulatorLocale.js';
export interface MockPage {
    id: string;
    title: string;
    url: string;
    html: string;
    css?: string;
}
export function HtmlMockPage({
    page,
    onAction,
    themeCss = '',
}: Readonly<{
    themeCss?: string;
    page: MockPage;
    onAction: (action: BrowserAction) => void;
}>) {
    const frame = useRef<HTMLIFrameElement>(null);
    const { t } = useSimulatorLocale();
    const callback = useRef(onAction);
    useEffect(() => {
        callback.current = onAction;
    }, [onAction]);
    const document = useMemo(() => {
        const session = createSimulatorId();
        try {
            return {
                session,
                html: buildBrowserDocument(
                    page.html,
                    page.css ?? '',
                    page.id,
                    session,
                    window.location.origin,
                    themeCss,
                ),
                error: '',
            };
        } catch (reason) {
            return {
                session,
                html: '',
                error: reason instanceof Error ? reason.message : t('app.browser.renderFailed'),
            };
        }
    }, [page.html, page.css, page.id, themeCss, t]);
    useEffect(() => {
        function receive(event: MessageEvent<unknown>) {
            if (event.source !== frame.current?.contentWindow || event.origin !== 'null') return;
            const parsed = browserActionSchema.safeParse(event.data);
            if (
                parsed.success &&
                parsed.data.pageId === page.id &&
                parsed.data.session === document.session
            )
                callback.current(parsed.data);
        }
        window.addEventListener('message', receive);
        return () => window.removeEventListener('message', receive);
    }, [page.id, document.session]);
    return document.error ? (
        <p role='alert'>{document.error}</p>
    ) : (
        <iframe
            key={document.session}
            ref={frame}
            title={page.title}
            sandbox='allow-scripts allow-forms'
            referrerPolicy='no-referrer'
            srcDoc={document.html}
            className='prototype-browser-frame'
            {...simulatorAnchorAttributes({
                kind: 'simulator',
                anchor: 'browser-page',
                recordId: page.id,
            })}
        />
    );
}
/** Trusted consuming-app components run in the host and use the same action envelope. */
export function ReactMockPage({
    pageId,
    render,
    onAction,
}: Readonly<{
    pageId: string;
    render: (emit: (action: string, values?: Record<string, string>) => void) => ReactNode;
    onAction: (event: BrowserAction) => void;
}>) {
    return (
        <div className='prototype-react-page'>
            {render((action, values = {}) => {
                const parsed = browserActionSchema.safeParse({
                    type: BROWSER_ACTION_TYPE,
                    version: BROWSER_ACTION_VERSION,
                    pageId,
                    session: 'host-react',
                    event: 'custom',
                    action,
                    values,
                });
                if (parsed.success) onAction(parsed.data);
            })}
        </div>
    );
}
export default function BrowserWorkbench({
    templates,
    mode = 'html',
    themeCss = '',
    pages,
    pageId,
    homePageId,
    backStack,
    onBack,
    renderPage,
    onNavigate,
    onAction,
    showActionStatus = true,
}: Readonly<{
    themeCss?: string;
    showActionStatus?: boolean;
    templates?: ReactNode;
    pages?: readonly MockPage[];
    pageId?: string;
    homePageId?: string;
    backStack?: readonly string[];
    onBack?: () => void;
    renderPage?: (pageId: string, navigate: (page: MockPage) => void) => ReactNode;
    onNavigate?: (page: MockPage) => void;
    onAction?: (action: BrowserAction) => MockPage | void;
    mode?: 'html' | 'react' | 'templates';
}>) {
    const { t } = useSimulatorLocale();
    const { nav, setNav, address, setAddress } = useBrowserHistory(
        pages,
        pageId,
        onNavigate,
        backStack,
    );
    const { history, position, page } = nav;
    const [last, setLast] = useState('');
    const [reload, setReload] = useState(0);
    const previousPage = history[position - 1];
    const nextPage = history[position + 1];
    const localHistory = backStack === undefined || !pages?.some((item) => item.id === page.id);
    function navigate(next: MockPage) {
        setNav((current) => ({
            history: [...current.history.slice(0, current.position + 1), next].slice(-100),
            position: Math.min(current.position + 1, 99),
            page: next,
        }));
        setAddress(next.url);
    }
    function goTo(index: number, target: MockPage) {
        setNav((current) => ({ ...current, position: index, page: target }));
        setAddress(target.url);
    }
    function search(query: string) {
        navigate(searchResultPage(t, query));
    }
    function action(event: BrowserAction) {
        const destination = onAction?.(event);
        if (destination) navigate(destination);
        setLast(showActionStatus ? `${event.event}: ${event.action}` : '');
        if (event.action === SEARCH_ACTION) search(String(event.values.query ?? ''));
    }
    function submitAddress() {
        const value = address.trim();
        if (!value) return;
        const looksLikeUrl = /^[a-z][a-z0-9+.-]*:/i.test(value) || /^[^\s/]+\.[^\s/]+/.test(value);
        if (!looksLikeUrl) {
            search(value);
            return;
        }
        try {
            const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`);
            if (!['http:', 'https:'].includes(url.protocol)) {
                setLast(t('app.browser.badProtocol'));
                return;
            }
            const existing = [...(pages ?? []), ...history].find((item) => {
                try {
                    return new URL(item.url).href === url.href;
                } catch {
                    return item.url === url.href;
                }
            });
            navigate(existing ?? unavailablePage(t, url.href));
            setLast('');
        } catch {
            setLast(t('app.browser.badAddress'));
        }
    }
    return (
        <DevicePage title={t('app.browser.title')} listLayout>
            {mode === 'templates' ? (
                templates
            ) : (
                <>
                    <BrowserToolbar
                        address={address}
                        onAddressChange={setAddress}
                        onSubmit={submitAddress}
                        onBack={
                            localHistory && previousPage
                                ? () => goTo(position - 1, previousPage)
                                : backStack && backStack.length > 0
                                  ? onBack
                                  : undefined
                        }
                        onForward={nextPage ? () => goTo(position + 1, nextPage) : undefined}
                        onRefresh={() => {
                            setAddress(page.url);
                            setReload((value) => value + 1);
                        }}
                        onHome={() => {
                            const home =
                                pages?.find((item) => item.id === homePageId) ??
                                pages?.[0] ??
                                history[0];
                            if (home && home.id !== page.id) navigate(home);
                            else setAddress(page.url);
                        }}
                    />
                    <Fragment key={`${page.id}:${reload}`}>
                        {renderPage?.(page.id, navigate) ??
                            (mode === 'html' ? (
                                <HtmlMockPage
                                    key={reload}
                                    page={page}
                                    onAction={action}
                                    themeCss={themeCss}
                                />
                            ) : (
                                <ReactMockPage
                                    pageId='react-example'
                                    onAction={action}
                                    render={(emit) => (
                                        <>
                                            <h3>{t('app.browser.example.title')}</h3>
                                            <p>{t('app.browser.example.body')}</p>
                                            <button
                                                className={SIM_BTN_OUTLINE}
                                                onClick={() => emit('open-account')}
                                            >
                                                {t('app.browser.example.account')}
                                            </button>
                                        </>
                                    )}
                                />
                            ))}
                    </Fragment>
                    <output aria-live='polite'>{last}</output>
                </>
            )}
        </DevicePage>
    );
}
