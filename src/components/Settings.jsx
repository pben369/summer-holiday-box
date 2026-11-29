import React, { useEffect, useState } from 'react';
import { DEFAULT_PLAYER_KEYS, isBindableKey, keyLabel } from '../utils/playerKeys';

const ROWS = [
    { id: 'exit', title: 'Exit channel', hint: 'Leaves the video and returns to the list.' },
    { id: 'fullscreen', title: 'Fullscreen', hint: 'Turns fullscreen on and off.' },
];

const Settings = ({ keys, onChange, onBack }) => {
    const [listening, setListening] = useState(null);
    const [notice, setNotice] = useState('');

    useEffect(() => {
        if (!listening) return undefined;
        const onKey = (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (event.repeat || !isBindableKey(event.code)) return;

            const other = listening === 'exit' ? 'fullscreen' : 'exit';
            if (event.code === keys[other]) {
                setNotice('That key is already used for the other action.');
                return;
            }

            onChange({ ...keys, [listening]: event.code });
            setNotice('');
            setListening(null);
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [listening, keys, onChange]);

    return (
        <section className="settings-page">
            <h2 className="category-title" style={{ color: '#00e1ff' }}>Player keys</h2>
            <p className="settings-lead">
                The exit and fullscreen buttons still appear when you move the mouse.
                Choose a key for each one. It is saved on this device.
            </p>

            {ROWS.map((row) => (
                <div className="settings-row" key={row.id}>
                    <div>
                        <div className="settings-label">{row.title}</div>
                        <div className="settings-hint">{row.hint}</div>
                    </div>
                    <button
                        type="button"
                        className="focusable settings-key"
                        onClick={() => {
                            setNotice('');
                            setListening((current) => (current === row.id ? null : row.id));
                        }}
                    >
                        {listening === row.id ? 'Press a key' : keyLabel(keys[row.id])}
                    </button>
                </div>
            ))}

            {notice && <p className="settings-notice">{notice}</p>}

            <div className="settings-actions">
                <button type="button" className="focusable settings-text-btn" onClick={onBack}>
                    Back to channels
                </button>
                <button
                    type="button"
                    className="focusable settings-text-btn"
                    onClick={() => {
                        onChange({ ...DEFAULT_PLAYER_KEYS });
                        setListening(null);
                        setNotice('');
                    }}
                >
                    Reset to Esc and F
                </button>
            </div>
        </section>
    );
};

export default Settings;
