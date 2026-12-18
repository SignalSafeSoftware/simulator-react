// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import PhoneDialView from '../src/views/phone/PhoneDialView.js';
import { SimulatorCapabilitiesContext } from '../src/contract/capabilities.js';
import PhoneCallView, { PhoneCallPhase } from '../src/views/phone/PhoneCallView';

it('keeps secondary context below working answer and decline actions', () => {
    const answer = vi.fn();
    const decline = vi.fn();
    const { container } = render(
        <PhoneCallView
            callerName='Example caller'
            incoming
            phase={PhoneCallPhase.Ringing}
            connectedAt={null}
            muted={false}
            digits=''
            onAnswer={answer}
            onHangup={decline}
        >
            <section aria-label='Previous calls'>
                <p>Received yesterday</p>
            </section>
        </PhoneCallView>,
    );
    const context = container.querySelector('.simulator-call-context');
    expect(context?.previousElementSibling?.className).toBe('simulator-call-actions');
    fireEvent.click(screen.getByRole('button', { name: 'Answer call' }));
    fireEvent.click(screen.getByRole('button', { name: 'Decline call' }));
    expect(answer).toHaveBeenCalledOnce();
    expect(decline).toHaveBeenCalledOnce();
});

it('explains an empty dial action and preserves a host unavailability reason', () => {
    const dialer = <PhoneDialView onDial={vi.fn()} />;
    const { rerender } = render(dialer);
    const emptyReason = 'Enter a phone number before calling.';
    expect(screen.getByRole('button', { name: 'Call', description: emptyReason })).toBeTruthy();

    const reason = 'Connect the line first.';
    rerender(
        <SimulatorCapabilitiesContext.Provider value={{ call: { state: 'unavailable', reason } }}>
            {dialer}
        </SimulatorCapabilitiesContext.Provider>,
    );
    expect(screen.getByRole('button', { name: 'Call', description: reason })).toBeTruthy();
    expect(screen.queryByText(emptyReason)).toBeNull();
});
