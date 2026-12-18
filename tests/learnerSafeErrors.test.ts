import { act, createWithAct } from './reactTestRenderer.js';
import type { ReactTestRendererJSON } from 'react-test-renderer';
import { simulatorEnglish } from '../src/i18n/catalog.js';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderFailedSimulator } from './support/renderFailedSimulator.js';
import UnsupportedScreenFallback from '../src/UnsupportedScreenFallback';

function flattenText(node: ReactTestRendererJSON | ReactTestRendererJSON[] | null): string {
    if (node == null) return '';
    if (Array.isArray(node)) return node.map((child) => flattenText(child)).join('');
    return (node.children ?? [])
        .map((child) => (typeof child === 'string' ? child : flattenText(child)))
        .join('');
}
describe('learner-safe simulator errors', () => {
    it('SimulatorErrorBoundary logs render errors but hides the message and stack by default', async () => {
        const renderer = await renderFailedSimulator();
        const text = flattenText(renderer.toJSON());
        expect(text).toContain(simulatorEnglish['fallback.learner_simulator_error_message']);
        expect(text).not.toContain('internal reducer');
        expect(text).not.toContain('foo.ts');
        expect(
            renderer.root.findAllByProps({ 'data-testid': 'simulator-error-diagnostics-stack' }),
        ).toHaveLength(0);
        renderer.unmount();
    });
    it('SimulatorErrorBoundary shows diagnostics when showDiagnostics is true', async () => {
        const renderer = await renderFailedSimulator({ showDiagnostics: true });
        const text = flattenText(renderer.toJSON());
        expect(text).toContain('internal reducer dispatch failed');
        expect(
            renderer.root.findByProps({ 'data-testid': 'simulator-error-diagnostics-stack' }),
        ).toHaveProperty('props');
        renderer.unmount();
    });
    it('UnsupportedScreenFallback hides app/screen ids by default', () => {
        const renderer = createWithAct(
            React.createElement(UnsupportedScreenFallback, {
                app: 'phone',
                screen: 'secret_internal_screen',
            }),
        );
        const text = flattenText(renderer.toJSON());
        expect(text).toContain(simulatorEnglish['fallback.learner_unsupported_screen_message']);
        expect(text).not.toContain('secret_internal_screen');
        expect(text).not.toContain('App:');
    });
    it('UnsupportedScreenFallback shows app/screen when showDiagnostics is true', () => {
        const renderer = createWithAct(
            React.createElement(UnsupportedScreenFallback, {
                app: 'phone',
                screen: 'mystery',
                showDiagnostics: true,
            }),
        );
        const text = flattenText(renderer.toJSON());
        expect(text).toContain('App: phone');
        expect(text).toContain('Screen: mystery');
    });
    it('renders fallback UI and calls onRetry when dismiss is clicked', async () => {
        const onRetry = vi.fn();
        const renderer = await renderFailedSimulator({ onRetry });
        const fallback = renderer.root.findByProps({ 'data-testid': 'simulator-error-fallback' });
        expect(fallback).toHaveProperty('props');
        expect(flattenText(renderer.toJSON())).not.toContain('internal reducer');
        const dismiss = renderer.root.find(
            (node) => node.type === 'button' && node.children?.includes('Dismiss'),
        );
        expect(dismiss).toHaveProperty('props');
        await act(async () => {
            dismiss.props.onClick();
        });
        expect(onRetry).toHaveBeenCalledTimes(1);
        renderer.unmount();
    });
});
