// Lets the YouTube player use the account already signed in to this browser.
// The browser may ask once. Playback still starts if it says no.
export const allowYouTubeAccount = (url) => {
    if (!url?.includes('youtube.com/embed')) return Promise.resolve();
    if (typeof document.requestStorageAccessFor !== 'function') return Promise.resolve();
    return document.requestStorageAccessFor('https://www.youtube.com').catch(() => {});
};
