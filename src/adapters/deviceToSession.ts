import { migratePhoneCalls } from '@signalsafe/simulator-core/phoneCalls';
import type { SimulatorDevicePayload } from '@signalsafe/simulator-core/devicePayload';
import type { TopicTag } from '../types/shapes.js';
import { isSimulatorApp } from '@signalsafe/simulator-core/simulatorApp';
import type { SimulatorSessionContact, SimulatorTemplatePayload } from '../types/session.js';
import { appToChannel, mapDevice, mapContacts, mapDirectory } from './fullDeviceToSession.js';
import { mapEmail } from './device/emailMapper.js';
import { mapMessages } from './device/messagesMapper.js';
import { mapPhone } from './device/phoneMapper.js';
import { mapInternet } from './device/internetMapper.js';
import { mapHome } from './device/homeMapper.js';

/** Optional template/session identity supplied by the host transport adapter. */
export interface SimulatorPayloadMetadata {
    templateId?: number | null;
    templateKey?: string;
    name?: string;
    topicTags?: TopicTag[];
    runId?: number | null;
    attemptId?: number | null;
}

export type FullDeviceSessionPayload = SimulatorTemplatePayload & {
    contacts: SimulatorSessionContact[];
};

/** Convert full-device content directly, independently of any API template DTO. */
export function fullDeviceToPayload(
    value: SimulatorDevicePayload,
    metadata: SimulatorPayloadMetadata = {},
): FullDeviceSessionPayload {
    const entry = value?.entry_point;
    if (!entry || !isSimulatorApp(entry.app)) {
        throw new Error('Invalid simulator entry_point: a supported app is required.');
    }
    const contacts = mapContacts(value.contacts);
    const { email = { messages: [] }, messages = { threads: [] }, phone = { calls: [] } } = value;
    const suppliedPhone = value.phone;
    const normalizedPhone =
        suppliedPhone &&
        (suppliedPhone.calls ||
            suppliedPhone.history ||
            suppliedPhone.incoming_call ||
            suppliedPhone.voicemail)
            ? migratePhoneCalls(suppliedPhone)
            : phone;
    return {
        templateId: metadata.templateId ?? null,
        templateKey: metadata.templateKey ?? 'simulator-device',
        name: metadata.name ?? 'Simulator',
        topicTags: metadata.topicTags ?? [],
        runId: metadata.runId ?? null,
        attemptId: metadata.attemptId ?? null,
        channel: appToChannel(entry.app),
        entryPoint: {
            app: entry.app,
            screen: typeof entry.screen === 'string' ? entry.screen : '',
            ...(entry.target ? { target: entry.target } : {}),
        },
        device: mapDevice(value.device),
        email: mapEmail(email),
        sms: mapMessages(messages),
        browser: mapInternet(value.internet),
        phone: mapPhone(normalizedPhone),
        contacts,
        directory: mapDirectory(value.directory),
        home: mapHome(value.home),
    };
}
