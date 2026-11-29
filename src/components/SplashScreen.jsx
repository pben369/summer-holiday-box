import React, { useState, useEffect, useRef } from 'react';

const SplashScreen = ({ onComplete }) => {
    const [fadeOut, setFadeOut] = useState(false);
    const onCompleteRef = useRef(onComplete);
    onCompleteRef.current = onComplete;

    useEffect(() => {
        let fadeTimer;
        const showTimer = setTimeout(() => {
            setFadeOut(true);
            fadeTimer = setTimeout(() => onCompleteRef.current(), 800);
        }, 2500);

        return () => {
            clearTimeout(showTimer);
            clearTimeout(fadeTimer);
        };
    }, []);

    return (
        <div className={`splash-container ${fadeOut ? 'fade-out' : ''}`} style={{ opacity: fadeOut ? 0 : 1 }}>
            <div className="splash-background" style={{
                backgroundImage: 'url(./summer-splash.jpg)',
                position: 'absolute',
                top: 0, left: 0, right: 0, bottom: 0,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                opacity: 0.4, // Subdued background to keep text readable
                zIndex: -1
            }}></div>
            <div className="splash-logo-container">
                <h1 className="splash-title">SUMMER HOLIDAY BOX</h1>
                <p className="splash-subtitle">Magic Holiday Fun</p>
                <p className="splash-version">Version 1.1</p>
                <div className="splash-loader"></div>
            </div>
        </div>
    );
};

export default SplashScreen;
