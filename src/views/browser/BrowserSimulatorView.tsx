import ScenarioBrowserWorkbench from '../../apps/browser/ScenarioBrowserWorkbench.js';
/**
 * Internet app: page-based browser. Wireframe: "Internet" banner, then browser chrome + page content.
 * Resolves current page by screen (page id), emits open_page, delegates to BrowserPageRenderer.
 */
import { useSimulatorLocale } from '../../i18n/SimulatorLocale.js';
import { type ReactNode } from 'react';
import type { SimulatorAction, SimulatorBrowserPayload } from '../../types/session.js';
import type {
    SimulatorChoiceRenderProps,
    SimulatorFeedbackRenderProps,
} from '../../ui/renderSlots.js';
import { SIM_MUTED, SIM_TEXT_SM, joinClasses } from '../../ui/styles/simulatorClasses.js';

export interface BrowserSimulatorViewProps {
    payload: SimulatorBrowserPayload | null;
    screen: string;
    stack?: string[];
    onAction: (action: SimulatorAction) => void;
    onBack?: () => void;
    onNavigate?: (pageId: string) => void;
    renderChoice?: (choice: SimulatorChoiceRenderProps) => ReactNode;
    renderFeedback?: (feedback: SimulatorFeedbackRenderProps) => ReactNode;
}

export default function BrowserSimulatorView({
    payload,
    screen,
    stack,
    onBack,
    onNavigate,
    onAction,
    renderChoice,
    renderFeedback,
}: Readonly<BrowserSimulatorViewProps>) {
    const screenLocale = useSimulatorLocale();

    const pages = payload?.pages ?? [];
    const currentPage = pages.find((p) => p.id === screen) ?? pages[0] ?? null;

    if (payload == null) {
        return (
            <p className={joinClasses(SIM_MUTED, SIM_TEXT_SM, 'simulator-text--empty')}>
                {screenLocale.t('screen.browserSimulatorView.no.browser.for.this.scenario')}
            </p>
        );
    }
    if (pages.length === 0 || currentPage == null) {
        return (
            <p className={joinClasses(SIM_MUTED, SIM_TEXT_SM, 'simulator-text--empty')}>
                {screenLocale.t('screen.browserSimulatorView.no.pages.for.this.site')}
            </p>
        );
    }

    return (
        <ScenarioBrowserWorkbench
            payload={payload}
            screen={screen}
            backStack={stack}
            onBack={onBack}
            onNavigate={onNavigate}
            onAction={onAction}
            renderChoice={renderChoice}
            renderFeedback={renderFeedback}
        />
    );
}
