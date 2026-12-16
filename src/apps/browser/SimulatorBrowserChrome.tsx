import type { ReactNode } from 'react';
import { useSimulatorLocale } from '../../i18n/SimulatorLocale.js';
import type { TextSpan } from '../../types/shapes.js';
import { withStableKeys } from '../../utils/lists/stableKeys.js';
import { DevicePage } from '../shared/DevicePage.js';
import { BrowserToolbar } from './BrowserToolbar.js';

export interface SimulatorBrowserChromeProps {
    title: string;
    url: string;
    urlHighlightSegments?: TextSpan[];
    onBack?: () => void;
    onForward?: () => void;
    onRefresh?: () => void;
    onHome?: () => void;
    children?: ReactNode;
    className?: string;
}

function renderUrlWithHighlights(
    url: string,
    segments: TextSpan[],
    fallback: string,
): React.ReactNode {
    const s = url || fallback;
    const parts: Array<{ text: string; highlight: boolean }> = [];
    let lastEnd = 0;
    const sorted = [...segments].sort((a, b) => a.start - b.start);
    for (const seg of sorted) {
        const start = Math.max(seg.start, lastEnd);
        const end = Math.min(seg.end, s.length);
        if (start < end) {
            if (start > lastEnd) parts.push({ text: s.slice(lastEnd, start), highlight: false });
            parts.push({ text: s.slice(start, end), highlight: true });
            lastEnd = end;
        }
    }
    if (lastEnd < s.length) parts.push({ text: s.slice(lastEnd), highlight: false });
    const keyedParts = withStableKeys(
        parts,
        (p) => `${p.highlight ? 'highlight' : 'plain'}:${p.text}`,
    );
    return (
        <>
            {keyedParts.map(({ item: p, key }) =>
                p.highlight ? (
                    <span
                        key={key}
                        style={{ backgroundColor: 'rgba(220, 53, 69, 0.25)', borderRadius: 2 }}
                    >
                        {p.text}
                    </span>
                ) : (
                    p.text
                ),
            )}
        </>
    );
}

export default function SimulatorBrowserChrome({
    url,
    urlHighlightSegments,
    onBack,
    onForward,
    onRefresh,
    onHome,
    children,
    className,
}: Readonly<SimulatorBrowserChromeProps>) {
    const { t } = useSimulatorLocale();
    return (
        <DevicePage title={t('app.browser.title')} listLayout>
            <div className={className}>
                <BrowserToolbar
                    address={url}
                    onBack={onBack}
                    onForward={onForward}
                    onRefresh={onRefresh}
                    onHome={onHome}
                    addressContent={
                        urlHighlightSegments?.length
                            ? renderUrlWithHighlights(
                                  url,
                                  urlHighlightSegments,
                                  t('app.browser.pageTitle'),
                              )
                            : undefined
                    }
                />
                {children}
            </div>
        </DevicePage>
    );
}
