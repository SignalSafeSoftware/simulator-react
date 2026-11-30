// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import EmailComposeView from '../src/views/email/EmailComposeView';
import MessagesNewThreadView from '../src/views/messages/MessagesNewThreadView';
import HomeSimulatorView from '../src/views/home/HomeSimulatorView';
import { setup, mail, openFolder } from './support/mailboxSupport';

afterEach(cleanup);
function deferred() {
    let complete: (() => void) | undefined;
    const promise = new Promise<void>((resolve) => {
        complete = resolve;
    });
    return {
        promise,
        complete: () => {
            if (!complete) throw new Error('Missing completion');
            complete();
        },
    };
}
it('retains email sending state until the host accepts the exact draft', async () => {
    const request = deferred(),
        send = vi.fn(() => request.promise),
        cancel = vi.fn();
    render(
        <EmailComposeView
            onCancel={cancel}
            onSend={send}
            draft={{ to: 'recipient@example.test', bcc: '', subject: 'Pending', body: 'Retained' }}
        />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(send).toHaveBeenCalledOnce();
    expect(screen.getByText(/Sending/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true);
    expect(cancel).not.toHaveBeenCalled();
    await act(async () => request.complete());
    await waitFor(() => expect(cancel).toHaveBeenCalledOnce());
});
it('retains message sending state until the host accepts and then returns once', async () => {
    const request = deferred(),
        send = vi.fn(() => request.promise),
        back = vi.fn();
    render(<MessagesNewThreadView onBack={back} onSend={send} />);
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '+12025550123' } });
    fireEvent.change(screen.getByLabelText('Message body'), {
        target: { value: 'Pending message' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(send).toHaveBeenCalledOnce();
    expect(screen.getByText(/Sending/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true);
    expect(back).not.toHaveBeenCalled();
    await act(async () => request.complete());
    await waitFor(() => expect(back).toHaveBeenCalledOnce());
});
it('renders absent scenario Home data through the same disabled-capability shared Home', () => {
    render(
        <HomeSimulatorView
            payload={null}
            homeCapabilities={{ store: false, settings: false }}
            screen='home'
            onNavigate={vi.fn()}
            onAction={vi.fn()}
            onBack={vi.fn()}
        />,
    );
    expect(screen.getByRole('button', { name: 'Settings' }).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Store' })).toBeNull();
});
it('waits for the opened mail details before checking the missing sent date', async () => {
    setup({ mails: [mail('unknown', { sentAt: null, subject: '' })] });
    await openFolder(/Inbox/);
    fireEvent.click(screen.getByRole('button', { name: /No subject/ }));
    const article = await screen.findByRole('article');
    expect(within(article).getByText(/Date not set/)).toBeTruthy();
    expect(within(article).getByText('Body unknown')).toBeTruthy();
});
