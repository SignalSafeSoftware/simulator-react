import type { SimulatorDevicePayload } from '@signalsafe/simulator-core/devicePayload';
import { fullDeviceToPayload } from '../src/adapters/deviceToSession.js';
import type { SimulatorSessionContact } from '../src/types/session.js';

export function normalizedContacts(value: SimulatorDevicePayload): SimulatorSessionContact[] {
    return fullDeviceToPayload(value).contacts;
}
