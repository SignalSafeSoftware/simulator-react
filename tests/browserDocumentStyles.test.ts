// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { buildBrowserDocument } from '../src/apps/browser/browserDocument.js';
it('retains authored body styles within the sandbox while keeping the document security policy', () => {
    const html = buildBrowserDocument(
        '<body><style>.notice{color:green}</style><p class="notice">Example</p></body>',
        '',
        'page',
        'session',
        window.location.origin,
    );
    const rendered = new DOMParser().parseFromString(html, 'text/html');
    expect(rendered.body.querySelector('style')?.textContent).toBe('.notice{color:green}');
    expect(rendered.body.querySelector('p')?.textContent).toBe('Example');
    expect(
        rendered.head
            .querySelector('meta[http-equiv="Content-Security-Policy"]')
            ?.getAttribute('content'),
    ).toContain("connect-src 'none'");
    expect(rendered.querySelector('iframe')).toBeNull();
});
