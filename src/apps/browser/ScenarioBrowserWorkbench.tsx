import { useBrowserPageContent, type BrowserPageComponent } from './BrowserPageContent.js';
import { resolveMockPage } from '../../utils/navigation/resolveMockPage.js';
import { useMemo, useRef, type ReactNode } from 'react';
import { SimulatorActionType } from '../../utils/telemetry/simulatorActionTaxonomy.js';
import { getBrowserSubmitTargetId } from '../../utils/navigation/simulatorSecondaryMenuHelpers.js';
import { SimulatorActions } from '../../actions/simulatorActions.js';
import { useSimulatorLocale } from '../../i18n/SimulatorLocale.js';
import type {
    SimulatorAction,
    SimulatorBrowserPayload,
    SimulatorBrowserPage,
} from '../../types/session.js';
import BrowserWorkbench from './BrowserWorkbench.js';
import BrowserPageRenderer from '../../views/browser/BrowserPageRenderer.js';
import type {
    SimulatorChoiceRenderProps,
    SimulatorFeedbackRenderProps,
} from '../../ui/renderSlots.js';
import { scenarioBrowserAction, scenarioBrowserPage } from './scenarioBrowserPage.js';

/** Device and scenario content share the workbench's address bar, sandbox and history. */
function ResolvedScenarioBrowserWorkbench({
    payload,
    screen,
    backStack,
    onBack,
    onAction,
    themeCss,
    onNavigate,
    renderChoice,
    renderFeedback,
    components,
}: Readonly<{
    components?: ReadonlyMap<string, BrowserPageComponent>;
    payload: SimulatorBrowserPayload | null;
    screen: string;
    backStack?: readonly string[];
    onBack?: () => void;
    onAction: (action: SimulatorAction) => void;
    themeCss?: string;
    onNavigate?: (pageId: string) => void;
    renderChoice?: (choice: SimulatorChoiceRenderProps) => ReactNode;
    renderFeedback?: (feedback: SimulatorFeedbackRenderProps) => ReactNode;
}>) {
    const { t } = useSimulatorLocale();
    const authoredPages = payload?.pages ?? [];
    const visited = useRef(false);
    const pages = useMemo(
        () => payload?.pages.map((page) => scenarioBrowserPage(page, t)) ?? [],
        [payload, t],
    );
    function handleAction(page: SimulatorBrowserPage, action: SimulatorAction) {
        onAction(action);
        let targetId: string | undefined;
        if (action.type === SimulatorActionType.SubmitForm) {
            targetId = getBrowserSubmitTargetId(page.submitTargetPageId);
        } else if (action.type === SimulatorActionType.ClickLink) {
            targetId = action.pageId;
        }
        const target =
            action.type === SimulatorActionType.ClickLink
                ? resolveMockPage(authoredPages, action.href, targetId)
                : authoredPages.find((item) => item.id === targetId);
        if (target) return scenarioBrowserPage(target, t);
    }
    return (
        <BrowserWorkbench
            pages={pages}
            homePageId={payload?.defaultPageId}
            renderPage={(pageId, navigate) => {
                const page = payload?.pages.find((item) => item.id === pageId);
                if (!page) return undefined;
                const component = components?.get(page.id);
                if (component)
                    return component.render((href) => {
                        const action = SimulatorActions.clickLink({ href });
                        const target = handleAction(page, action);
                        if (target) navigate(target);
                    });
                if (page.layout === 'html') return undefined;
                return (
                    <BrowserPageRenderer
                        embedded
                        page={page}
                        renderChoice={renderChoice}
                        renderFeedback={renderFeedback}
                        onAction={(action) => {
                            const target = handleAction(page, action);
                            if (target) navigate(target);
                        }}
                    />
                );
            }}
            showActionStatus={false}
            pageId={screen}
            backStack={backStack}
            onBack={onBack}
            themeCss={themeCss}
            onNavigate={(page) => {
                if (payload?.pages.some((item) => item.id === page.id)) {
                    if (visited.current) onNavigate?.(page.id);
                    onAction(SimulatorActions.openPage(page.id));
                }
                visited.current = true;
            }}
            onAction={(event) => {
                const page = payload?.pages.find((item) => item.id === event.pageId);
                const action = page && scenarioBrowserAction(page, event);
                if (!action || !page) return;
                return handleAction(page, action);
            }}
        />
    );
}

export default function ScenarioBrowserWorkbench(
    props: Parameters<typeof ResolvedScenarioBrowserWorkbench>[0],
) {
    const resolved = useBrowserPageContent(props.payload);
    if (resolved.failed) return <p role='alert'>The pinned Page version could not be loaded.</p>;
    if (resolved.pending) return <output>Loading pinned Pages…</output>;
    return (
        <ResolvedScenarioBrowserWorkbench
            {...props}
            payload={resolved.payload}
            components={resolved.components}
        />
    );
}
