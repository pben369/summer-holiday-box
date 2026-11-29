import React, { useState, useEffect, useRef } from 'react';
import Hls from 'hls.js';
import { Power, Maximize, Minimize } from 'lucide-react';
import { keyLabel } from '../utils/playerKeys';

let youtubeApiPromise;

const loadYouTubeIframeApi = () => {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (youtubeApiPromise) return youtubeApiPromise;
    youtubeApiPromise = new Promise((resolve) => {
        const previous = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
            if (typeof previous === 'function') previous();
            resolve(window.YT);
        };
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(script);
    });
    return youtubeApiPromise;
};

const withYouTubeJsApi = (url) => {
    try {
        const parsed = new URL(url);
        parsed.searchParams.set('autoplay', '1');
        parsed.searchParams.set('enablejsapi', '1');
        parsed.searchParams.set('origin', window.location.origin);
        return parsed.toString();
    } catch {
        return url;
    }
};

// 100 removed or private, 101 and 150 blocked from other websites.
const youtubeIsUnavailable = (code) => code === 100 || code === 101 || code === 150;

const Player = ({ streamUrl, onBack, exitKey = 'Escape', fullscreenKey = 'KeyF' }) => {
    const videoRef = useRef(null);
    const wrapperRef = useRef(null);
    const youtubeRef = useRef(null);
    const youtubePlayerRef = useRef(null);
    const keyCatcherRef = useRef(null);
    const controlsTimerRef = useRef(null);
    const pointerRef = useRef(null);
    const [isBuffering, setIsBuffering] = useState(true);
    const [playbackError, setPlaybackError] = useState(false);
    const [showControls, setShowControls] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const showControlsTemporarily = () => {
        setShowControls(true);
        clearTimeout(controlsTimerRef.current);
        controlsTimerRef.current = setTimeout(() => setShowControls(false), 3000);
    };

    // The player opens under the pointer, so the first event is not a hover.
    const revealControls = (event) => {
        const previous = pointerRef.current;
        const next = { x: event.clientX, y: event.clientY };
        pointerRef.current = next;
        if (!previous) return;
        if (Math.abs(next.x - previous.x) + Math.abs(next.y - previous.y) < 2) return;
        setShowControls(true);
    };

    useEffect(() => () => clearTimeout(controlsTimerRef.current), []);

    const toggleFullscreen = async () => {
        // iOS Safari: only supports fullscreen on <video> elements directly
        if (!streamUrl?.includes('youtube.com/embed') && videoRef.current?.webkitEnterFullscreen) {
            videoRef.current.webkitEnterFullscreen();
            return; // iOS handles orientation itself
        }
        // Standard Fullscreen API (Android, desktop)
        const el = wrapperRef.current;
        if (!el) return;
        if (!document.fullscreenElement) {
            const req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen;
            if (req) {
                await req.call(el);
                // Lock to landscape after entering fullscreen
                try { await screen.orientation.lock('landscape'); } catch (_) {}
            }
        } else {
            const exit = document.exitFullscreen || document.webkitExitFullscreen;
            if (exit) {
                await exit.call(document);
                try { screen.orientation.unlock(); } catch (_) {}
            }
        }
    };

    useEffect(() => {
        const onFsChange = () => {
            const isFs = !!document.fullscreenElement;
            setIsFullscreen(isFs);
            // Unlock orientation whenever fullscreen exits (e.g. via browser back button)
            if (!isFs) { try { screen.orientation.unlock(); } catch (_) {} }
        };
        document.addEventListener('fullscreenchange', onFsChange);
        document.addEventListener('webkitfullscreenchange', onFsChange);
        return () => {
            document.removeEventListener('fullscreenchange', onFsChange);
            document.removeEventListener('webkitfullscreenchange', onFsChange);
        };
    }, []);

    useEffect(() => {
        let hls;
        let disposed = false;
        const video = videoRef.current;

        const handleWaiting = () => setIsBuffering(true);
        const handlePlaying = () => setIsBuffering(false);

        if (video) {
            video.addEventListener('waiting', handleWaiting);
            video.addEventListener('playing', handlePlaying);
            video.addEventListener('canplay', handlePlaying);
        }

        if (streamUrl && video) {
            if (Hls.isSupported()) {
                hls = new Hls({
                    maxBufferLength: 30, // seconds
                    maxMaxBufferLength: 600,
                });

                hls.loadSource(streamUrl);
                hls.attachMedia(video);

                hls.on(Hls.Events.MANIFEST_PARSED, () => {
                    video.play().catch(e => console.log('Playback failed:', e));
                });

                let triedRecovery = false;
                // Add robust error handling to attempt recovery from blank screens/stalls
                hls.on(Hls.Events.ERROR, (event, data) => {
                    if (disposed || !data.fatal) return;
                    if (!triedRecovery && data.type === Hls.ErrorTypes.NETWORK_ERROR) {
                        triedRecovery = true;
                        console.warn('Network error, trying to recover...', data);
                        hls.startLoad();
                        return;
                    }
                    if (!triedRecovery && data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                        triedRecovery = true;
                        console.warn('Media error (often causes black screens), trying to recover...', data);
                        hls.recoverMediaError();
                        return;
                    }
                    console.error('Fatal unrecoverable HLS error:', data);
                    disposed = true;
                    setPlaybackError(true);
                    setIsBuffering(false);
                    hls.destroy();
                });
            }
            else if (video.canPlayType('application/vnd.apple.mpegurl')) {
                // Fallback for Safari natively supporting HLS
                video.src = streamUrl;
                video.addEventListener('loadedmetadata', () => {
                    video.play().catch(e => console.log('Playback failed:', e));
                });
            }
        }

        return () => {
            disposed = true;
            if (hls) {
                hls.destroy();
            }
            if (video) {
                video.removeEventListener('waiting', handleWaiting);
                video.removeEventListener('playing', handlePlaying);
                video.removeEventListener('canplay', handlePlaying);
            }
        };
    }, [streamUrl]);

    useEffect(() => {
        const isYouTube = streamUrl?.includes('youtube.com/embed');
        const iframe = youtubeRef.current;
        if (!isYouTube || !iframe) return undefined;

        let cancelled = false;

        loadYouTubeIframeApi().then((YT) => {
            if (cancelled || !youtubeRef.current || !YT?.Player) return;
            youtubePlayerRef.current = new YT.Player(youtubeRef.current, {
                events: {
                    onError: (event) => {
                        if (!cancelled && youtubeIsUnavailable(event?.data)) setPlaybackError(true);
                    },
                },
            });
        }).catch((error) => {
            console.warn('YouTube player API failed', error);
        });

        return () => {
            cancelled = true;
            const player = youtubePlayerRef.current;
            youtubePlayerRef.current = null;
            if (player && typeof player.destroy === 'function') {
                try {
                    player.destroy();
                } catch (error) {
                    console.warn('YouTube player cleanup failed', error);
                }
            }
        };
    }, [streamUrl]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.code === exitKey) {
                e.preventDefault();
                onBack();
                return;
            }
            if (e.code === fullscreenKey && !e.repeat) {
                e.preventDefault();
                toggleFullscreen();
            }
        };
        window.addEventListener('keydown', handleKeyDown, true);
        return () => window.removeEventListener('keydown', handleKeyDown, true);
    }, [onBack, toggleFullscreen, exitKey, fullscreenKey]);

    useEffect(() => {
        if (!streamUrl?.includes('youtube.com/embed')) return undefined;
        const keepKeysInApp = () => {
            const catcher = keyCatcherRef.current;
            const iframe = wrapperRef.current?.querySelector('iframe');
            if (!catcher) return;
            if (document.activeElement === iframe || document.activeElement !== catcher) {
                iframe?.blur();
                catcher.focus({ preventScroll: true });
            }
        };
        keepKeysInApp();
        window.addEventListener('blur', keepKeysInApp);
        const timer = window.setInterval(keepKeysInApp, 400);
        return () => {
            window.removeEventListener('blur', keepKeysInApp);
            window.clearInterval(timer);
        };
    }, [streamUrl]);

    const isYouTube = streamUrl?.includes('youtube.com/embed');
    const youtubeSrc = isYouTube ? withYouTubeJsApi(streamUrl) : '';

    return (
        <div
            ref={wrapperRef}
            className="player-wrapper"
            tabIndex={-1}
            onMouseLeave={() => {
                pointerRef.current = null;
                setShowControls(false);
            }}
            onMouseMove={revealControls}
        >
            <button
                className="player-back-btn focusable"
                style={{
                    opacity: showControls ? 1 : 0,
                    pointerEvents: showControls ? 'auto' : 'none',
                }}
                onClick={onBack}
                onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); onBack(); }}
                autoFocus
                title={`Exit (${keyLabel(exitKey)})`}
            >
                <Power size={14} color="white" />
            </button>

            <button
                className="player-fs-btn focusable"
                style={{
                    opacity: showControls ? 1 : 0,
                    pointerEvents: showControls ? 'auto' : 'none',
                }}
                onClick={toggleFullscreen}
                onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); toggleFullscreen(); }}
                title={isFullscreen ? `Exit fullscreen (${keyLabel(fullscreenKey)})` : `Fullscreen (${keyLabel(fullscreenKey)})`}
            >
                {isFullscreen
                    ? <Minimize size={14} color="white" />
                    : <Maximize size={14} color="white" />}
            </button>

            <div
                className="player-edge-zone player-edge-zone--left"
                onMouseEnter={() => setShowControls(true)}
                onTouchStart={showControlsTemporarily}
            />
            <div
                className="player-edge-zone player-edge-zone--right"
                onMouseEnter={() => setShowControls(true)}
                onTouchStart={showControlsTemporarily}
            />

            {isYouTube ? (
                <>
                    <iframe
                        ref={youtubeRef}
                        width="100%"
                        height="100%"
                        src={youtubeSrc}
                        title="YouTube video player"
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                        style={styles.video}
                    ></iframe>
                    <div className="player-key-catcher" ref={keyCatcherRef} tabIndex={0} />
                </>
            ) : streamUrl ? (
                <video
                    ref={videoRef}
                    style={styles.video}
                    controls
                    autoPlay
                    playsInline
                />
            ) : null}

            {playbackError && (
                <div className="loading-overlay">
                    <div className="loading-text">This show is taking a nap. Press {keyLabel(exitKey)} to pick another one.</div>
                </div>
            )}

            {!isYouTube && !playbackError && (isBuffering || !streamUrl) && (
                <div className="loading-overlay">
                    <div className="spinner"></div>
                    <div className="loading-text">The show is starting...</div>
                </div>
            )}
        </div>
    );
};

const styles = {
    playerWrapper: {
        position: 'absolute',
        top: '10px',
        left: '10px',
        right: '10px',
        bottom: '10px',
        backgroundColor: 'rgba(0, 0, 0, 0.7)',
        zIndex: 100,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: '24px',
        overflow: 'hidden',
        border: '2px solid rgba(0, 225, 255, 0.3)',
        boxShadow: '0 0 30px rgba(0, 225, 255, 0.2), inset 0 0 20px rgba(0, 0, 0, 0.8)',
        backdropFilter: 'blur(10px)'
    },
    video: {
        width: '100%',
        height: '100%',
        objectFit: 'contain',
        borderRadius: '22px', // slightly smaller than wrapper
    },
    backButton: {
        position: 'absolute',
        top: '50%',
        right: '20px',
        transform: 'translateY(-50%)',
        zIndex: 101,
        background: 'rgba(0,0,0,0.5)',
        border: '1px solid rgba(0, 225, 255, 0.5)',
        borderRadius: '8px',
        cursor: 'pointer',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        backdropFilter: 'blur(5px)',
        boxShadow: '0 0 15px rgba(0, 225, 255, 0.4)'
    },
    loading: {
        color: 'white'
    }
};

export default Player;
