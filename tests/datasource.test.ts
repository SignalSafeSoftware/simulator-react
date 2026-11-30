import { fullDeviceToPayload } from '../src/adapters/deviceToSession.js';
import { describe, expect, it } from 'vitest';
import {
    createSimulatorDatasource,
    createSimulatorDatasourceFromPayload,
    simulatorDatasourceToPayload,
    updateSimulatorDatasource,
    updateSimulatorPayload,
} from '../src/datasource/datasource.js';
import { getInitialSessionState } from '../src/state/simulatorSessionInitialState.js';
import { simulatorSessionReducer } from '../src/state/simulatorSessionReducer.js';
import type { SimulatorDevicePayload } from '@signalsafe/simulator-core/devicePayload';
const json: SimulatorDevicePayload = {
    entry_point: { app: 'phone', screen: 'incoming_call' },
    contacts: [{ id: 'c1', display_name: 'Sample', number: '+12025550123' }],
    phone: {
        history: [{ id: 'h1', direction: 'missed' }],
        incoming_call: { caller_name: 'Sample', transcript: 'Scenario content' },
    },
    messages: {
        threads: [{ id: 't1', contact_name: 'Sample' }],
        thread_detail: {
            id: 't1',
            messages: [
                {
                    from: 'them',
                    text: 'Sample SMS',
                    attachment: { label: 'File', url: '/sample' },
                },
            ],
        },
    },
    email: {
        messages: [
            {
                id: 'e1',
                subject: 'Sample mail',
                from: 'sample@example.test',
                folder_id: 'inbox',
            },
        ],
        detail: {
            id: 'e1',
            subject: 'Sample mail',
            from: 'sample@example.test',
            body: 'Mail content',
        },
    },
    home: { settings: { sections: [{ id: 's1', title: 'General' }] } },
    internet: {
        pages: [{ id: 'landing', url: 'https://example.test', title: 'Sample page' }],
    },
};
describe('JSON datasource conversion', () => {
    it('normalizes text/object JSON through the canonical full-device adapter', () => {
        const ds = createSimulatorDatasource(JSON.stringify(json));
        expect(simulatorDatasourceToPayload(ds)).toEqual(fullDeviceToPayload(json));
        expect(ds.calls?.content?.transcript).toBe('Scenario content');
        expect(ds.calls?.callHistory?.[0]!.number).toBe('');
        expect(ds.contacts?.[0]!.id).toBe('c1');
        expect(ds.sms?.thread.messages[0]!.text).toBe('Sample SMS');
        expect(ds.email?.inbox[0]!.id).toBe('e1');
        expect(ds.context.home?.settingsSections[0]!.id).toBe('s1');
        expect(ds.context.browser?.pages[0]!.id).toBe('landing');
    });
    it('copies and freezes content and initializes missing collections without records', () => {
        const ds = createSimulatorDatasource(json);
        expect(Object.isFrozen(ds.contacts?.[0])).toBe(true);
        const payload = simulatorDatasourceToPayload(ds);
        if (payload.contacts) payload.contacts[0]!.displayName = 'Changed';
        expect(ds.contacts?.[0]!.displayName).toBe('Sample');
        const empty = createSimulatorDatasource({
            entry_point: { app: 'home', screen: 'home' },
        });
        expect(empty.contacts).toEqual([]);
        expect(empty.email).toMatchObject({ inbox: [], selectedMessage: null });
    });
    it('rejects unsupported versions, duplicate ids, invalid fields and malformed JSON with paths', () => {
        expect(() => createSimulatorDatasource('{')).toThrow('JSON text');
        expect(() => createSimulatorDatasource({ ...json, schema_version: 2 })).toThrow(
            'schema_version',
        );
        expect(() =>
            createSimulatorDatasource({
                ...json,
                contacts: [json.contacts?.[0], json.contacts?.[0]],
            }),
        ).toThrow('unique');
        expect(() =>
            createSimulatorDatasource({
                ...json,
                messages: {
                    thread_detail: { messages: [{ from: 'invalid', text: 'x' }] },
                },
            }),
        ).toThrow('messages[0].from');
        expect(() =>
            createSimulatorDatasource({ ...json, email: { messages: 'invalid' } }),
        ).toThrow('$.email.messages');
    });
    it('refreshes content without resetting choices, navigation or scenario state', () => {
        const payload = fullDeviceToPayload(json);
        let state = getInitialSessionState(payload);
        state = simulatorSessionReducer(state, { type: 'PHONE_CHOOSE', index: 1 });
        state = simulatorSessionReducer(state, {
            type: 'SWITCH_APP',
            app: 'messages',
        });
        const source = createSimulatorDatasourceFromPayload({
            ...payload,
            contacts: [],
        });
        const next = updateSimulatorDatasource(state, source);
        expect(next.view).toBe(state.view);
        expect(next.view.phone.chosenIndex).toBe(1);
        expect(next.payload.contacts).toEqual([]);
        expect(next.payload.phone?.content).toEqual(state.payload.phone?.content);
    });
    it('clears a deleted email selection without disturbing other app state', () => {
        const state = getInitialSessionState(fullDeviceToPayload(json));
        state.view.email = {
            screen: 'detail',
            stack: ['list'],
            selectedMessageId: 'e1',
        };
        const ds = createSimulatorDatasource({ ...json, email: { messages: [] } });
        const next = updateSimulatorDatasource(state, ds);
        expect(next.view.email.screen).toBe('list');
        expect(next.view.email.selectedMessageId).toBeNull();
        expect(next.view.phone).toBe(state.view.phone);
    });
    it('keeps mutable calls, SMS, email and context copies independent of the snapshot', () => {
        const source = createSimulatorDatasource(json);
        const original = simulatorDatasourceToPayload(source);
        const copy = simulatorDatasourceToPayload(source);
        if (copy.phone?.content) copy.phone.content.transcript = 'Edited scenario';
        if (copy.sms) copy.sms.thread.messages.pop();
        if (copy.email) copy.email.inbox.pop();
        if (copy.home) copy.home.settingsSections.pop();
        expect(simulatorDatasourceToPayload(source)).toEqual(original);
        expect(copy).not.toEqual(original);
    });
    it('reconciles an already converted payload without allocating another content copy', () => {
        const source = createSimulatorDatasource(json);
        const payload = simulatorDatasourceToPayload(source);
        const state = getInitialSessionState(payload);
        const next = updateSimulatorPayload(state, payload);
        expect(next.payload).toBe(payload);
        expect(next.view).toBe(state.view);
    });
    it('uses no fabricated template identity for standalone device data', () => {
        const payload = fullDeviceToPayload(json);
        expect(payload.templateId).toBeNull();
        expect(payload.runId).toBeNull();
        expect(payload.attemptId).toBeNull();
    });
    it('rejects removed voicemail fields rather than silently losing their content', () => {
        const value = {
            ...json,
            phone: { incoming_call: null, voicemail_transcript: 'Saved message' },
        };
        expect(() => createSimulatorDatasource(value)).toThrow('phone.voicemail.transcript');
        expect(() => fullDeviceToPayload(value)).toThrow('phone.voicemail.transcript');
    });
});

it.each(['omitted', 'empty', 'populated'] as const)(
    'declares and returns normalized contacts for full-device %s input without changing its source',
    (mode) => {
        const input: SimulatorDevicePayload = {
            entry_point: { app: 'phone', screen: 'contacts' },
            ...(mode === 'omitted'
                ? {}
                : {
                      contacts:
                          mode === 'empty'
                              ? []
                              : [
                                    {
                                        id: 'contact',
                                        display_name: 'Saved contact',
                                        number: '+12025550123',
                                    },
                                ],
                  }),
        };
        const before = structuredClone(input);
        const contacts = fullDeviceToPayload(input).contacts;
        expect(contacts).toHaveLength(mode === 'populated' ? 1 : 0);
        expect(Array.isArray(contacts)).toBe(true);
        if (mode === 'populated')
            expect(contacts[0]).toMatchObject({ id: 'contact', displayName: 'Saved contact' });
        expect(input).toEqual(before);
    },
);
