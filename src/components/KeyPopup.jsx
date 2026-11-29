import React from 'react';

const KeyPopup = ({ exitLabel = 'Esc', fullscreenLabel = 'F', onClose }) => {
    return (
        <div className="key-popup-backdrop" role="dialog" aria-modal="true" aria-labelledby="key-popup-title">
            <div className="key-popup">
                <h2 id="key-popup-title" className="key-popup-title">Hi, superstars!</h2>
                <p className="key-popup-lead">Two magic keys help you while a show is playing.</p>
                <div className="key-popup-cards">
                    <div className="key-popup-card">
                        <span className="key-popup-badge">{exitLabel}</span>
                        <p>Press this key to go back to all the shows.</p>
                    </div>
                    <div className="key-popup-card">
                        <span className="key-popup-badge key-popup-badge-blue">{fullscreenLabel}</span>
                        <p>Press this key to make the show fill the whole screen.</p>
                    </div>
                </div>
                <button type="button" className="focusable key-popup-ok" onClick={onClose} autoFocus>
                    Yay, I got it!
                </button>
            </div>
        </div>
    );
};

export default KeyPopup;
