const STORAGE_KEY = 'shb_player_keys';

export const DEFAULT_PLAYER_KEYS = {
    exit: 'Escape',
    fullscreen: 'KeyF',
};

const MODIFIERS = new Set([
    'ShiftLeft', 'ShiftRight',
    'ControlLeft', 'ControlRight',
    'AltLeft', 'AltRight',
    'MetaLeft', 'MetaRight',
]);

export const isBindableKey = (code) =>
    typeof code === 'string' && code.length > 0 && code !== 'Tab' && !MODIFIERS.has(code);

export const readPlayerKeys = () => {
    try {
        const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '');
        const exit = isBindableKey(parsed?.exit) ? parsed.exit : DEFAULT_PLAYER_KEYS.exit;
        const fullscreen = isBindableKey(parsed?.fullscreen) ? parsed.fullscreen : DEFAULT_PLAYER_KEYS.fullscreen;
        if (exit === fullscreen) return { ...DEFAULT_PLAYER_KEYS };
        return { exit, fullscreen };
    } catch {
        return { ...DEFAULT_PLAYER_KEYS };
    }
};

export const writePlayerKeys = (keys) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
        exit: keys.exit,
        fullscreen: keys.fullscreen,
    }));
};

export const keyLabel = (code) => {
    if (code === 'Escape') return 'Esc';
    if (code === 'Space') return 'Space';
    if (code === 'Backspace') return 'Backspace';
    if (code === 'Enter') return 'Enter';
    if (code === 'ArrowLeft') return 'Left';
    if (code === 'ArrowRight') return 'Right';
    if (code === 'ArrowUp') return 'Up';
    if (code === 'ArrowDown') return 'Down';
    if (code?.startsWith('Key') && code.length === 4) return code.slice(3);
    if (code?.startsWith('Digit')) return code.slice(5);
    if (code?.startsWith('Numpad')) return `Num ${code.slice(6)}`;
    return code || '';
};
