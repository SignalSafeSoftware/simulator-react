/** Resolve only complete authored HTTP(S) addresses; paths and query values are case-sensitive. */
export function mockPageUrl(value: string): string | null {
    try {
        const url = new URL(value);
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
            return null;
        url.hash = '';
        return url.href;
    } catch {
        return null;
    }
}
export function resolveMockPage<T extends { id?: string; url?: string }>(
    pages: readonly T[],
    href: string | undefined,
    pageId?: string,
): T | undefined {
    if (pageId) return pages.find((page) => page.id === pageId);
    const target = href ? mockPageUrl(href) : null;
    if (!target) return undefined;
    return pages.find((page) => page.url && mockPageUrl(page.url) === target);
}
