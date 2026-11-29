import React, { useEffect, useState } from 'react';
import { DEFAULT_PLAYER_KEYS, isBindableKey, keyLabel } from '../utils/playerKeys';

const ROWS = [
    { id: 'exit', title: 'Go back', hint: 'This key leaves the show and brings back the list.' },
    { id: 'fullscreen', title: 'Big screen', hint: 'This key makes the show fill the whole screen.' },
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
                setNotice('Oops! That key is already busy. Try a different one.');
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
            <h2 className="key-popup-title">Magic keys</h2>
            <p className="settings-lead">
                The little buttons hide until you move the mouse.
                Pick a key for each job. This tablet will remember.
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
                        {listening === row.id ? 'Press your key' : keyLabel(keys[row.id])}
                    </button>
                </div>
            ))}

            {notice && <p className="settings-notice">{notice}</p>}

            <div className="settings-actions">
                <button type="button" className="focusable settings-text-btn" onClick={onBack}>
                    Back to the shows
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
                    Use Esc and F again
                </button>
            </div>
        </section>
    );
};

export default Settings;
