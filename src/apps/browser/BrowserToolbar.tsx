import type { ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Home, RotateCw } from 'lucide-react';
import { useSimulatorLocale } from '../../i18n/SimulatorLocale.js';
import { AUTOCOMPLETE_OFF } from '../../constants.js';
import { SIM_BTN_OUTLINE, SIM_INPUT, SIM_TEXT_TRUNCATE } from '../../ui/styles/simulatorClasses.js';

export function BrowserToolbar({
    address,
    addressContent,
    onAddressChange,
    onSubmit,
    onBack,
    onForward,
    onRefresh,
    onHome,
}: Readonly<{
    address: string;
    addressContent?: ReactNode;
    onAddressChange?: (value: string) => void;
    onSubmit?: () => void;
    onBack?: () => void;
    onForward?: () => void;
    onRefresh?: () => void;
    onHome?: () => void;
}>) {
    const { t } = useSimulatorLocale();
    const actions = [
        { label: t('app.browser.back'), icon: ArrowLeft, onClick: onBack },
        { label: t('app.browser.forward'), icon: ArrowRight, onClick: onForward },
        { label: t('screen.simulatorBrowserChrome.refresh'), icon: RotateCw, onClick: onRefresh },
        { label: t('screen.simulatorBrowserChrome.home'), icon: Home, onClick: onHome },
    ];
    return (
        <form
            className='prototype-address-group'
            onSubmit={(event) => {
                event.preventDefault();
                onSubmit?.();
            }}
        >
            {actions.map(({ label, icon: Icon, onClick }) => (
                <button
                    key={label}
                    className={SIM_BTN_OUTLINE}
                    type='button'
                    aria-label={label}
                    title={label}
                    disabled={!onClick}
                    onClick={onClick}
                >
                    <Icon size={18} aria-hidden='true' />
                </button>
            ))}
            {addressContent ? (
                <div
                    className={`${SIM_INPUT} ${SIM_TEXT_TRUNCATE}`}
                    aria-label={t('app.browser.address')}
                >
                    {addressContent}
                </div>
            ) : (
                <input
                    className={SIM_INPUT}
                    type='text'
                    aria-label={t('app.browser.address')}
                    placeholder={t('app.browser.address')}
                    value={address}
                    onChange={(event) => onAddressChange?.(event.target.value)}
                    readOnly={!onAddressChange}
                    autoComplete={AUTOCOMPLETE_OFF}
                    spellCheck={false}
                />
            )}
        </form>
    );
}
