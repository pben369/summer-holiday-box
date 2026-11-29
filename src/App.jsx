import React, { useState, useEffect } from 'react';
import './App.css';
import Topbar from './components/Topbar';
import Player from './components/Player';
import Settings from './components/Settings';
import SplashScreen from './components/SplashScreen';
import KeyPopup from './components/KeyPopup';
import Firefly from './components/Firefly';
import { parseM3U } from './utils/m3uParser';
import { keepPlayableStreams, readPlayableCache, writePlayableCache } from './utils/streamCheck';
import { keyLabel, readPlayerKeys, writePlayerKeys } from './utils/playerKeys';
import { allowYouTubeAccount } from './utils/youtubeAccount';
import useSpatialNavigation from './hooks/useSpatialNavigation';
import { Play, Star } from 'lucide-react';
import Tilt from 'react-parallax-tilt';

// A simpler component to show parsed channels
const ChannelGrid = ({ channels, onSelectChannel, searchQuery, favorites, toggleFavorite, showFavoritesOnly, contentType, setHoveredLogo }) => {
  const filteredChannels = channels.filter(channel => {
    const matchesSearch = channel.name.toLowerCase().includes(searchQuery.toLowerCase());
    const isFav = favorites.includes(channel.id);
    const matchesFavorite = showFavoritesOnly ? isFav : true;

    let matchesType = true;
    if (contentType === 'live') {
      matchesType = channel.category !== 'YouTube Series';
    } else if (contentType === 'series') {
      matchesType = channel.category === 'YouTube Series';
    }

    return matchesSearch && matchesFavorite && matchesType;
  });

  let categoryText = `All the shows (${filteredChannels.length})`;
  let categoryColor = '#FFCC00';

  if (showFavoritesOnly) {
    categoryText = `⭐ Star shows (${filteredChannels.length})`;
    categoryColor = '#FFD700';
  } else if (searchQuery) {
    categoryText = `Looking for "${searchQuery}" (${filteredChannels.length})`;
    categoryColor = 'var(--neon-blue)';
  } else if (contentType === 'live') {
    categoryText = `🔴 On now (${filteredChannels.length})`;
    categoryColor = '#FF3B30';
  } else if (contentType === 'series') {
    categoryText = `🟢 Shows (${filteredChannels.length})`;
    categoryColor = '#34C759';
  }

  // Detect touch device to skip hover-bg effect
  const isTouch = window.matchMedia('(hover: none)').matches;

  return (
    <div className="grid-wrapper">
      <h2 className="category-title" style={{ color: categoryColor }}>
        {categoryText}
      </h2>
      <div className="channel-grid">
        {filteredChannels.map((channel, idx) => (
          <Tilt
            key={idx}
            tiltMaxAngleX={15}
            tiltMaxAngleY={15}
            scale={1.05}
            transitionSpeed={400}
            glareEnable={!isTouch}
            glareMaxOpacity={0.3}
            glareBorderRadius="16px"
            style={{ position: 'relative' }}
          >
            <button
              className="glow-card focusable channel-card"
              onClick={() => onSelectChannel(channel)}
              onMouseEnter={() => !isTouch && setHoveredLogo(channel.logo)}
              onMouseLeave={() => !isTouch && setHoveredLogo(null)}
              onFocus={() => !isTouch && setHoveredLogo(channel.logo)}
              onBlur={() => !isTouch && setHoveredLogo(null)}
            >
              {channel.logo ? (
                <img src={channel.logo} alt={channel.name} style={styles.channelLogo} loading="lazy" />
              ) : (
                <div style={styles.placeholderLogo}><Play size={40} color="white" /></div>
              )}
              <div className="channel-name-overlay">
                <span className="channel-name">{channel.name}</span>
              </div>
            </button>
            <button
              className="focusable fav-btn"
              onClick={(e) => {
                e.stopPropagation();
                toggleFavorite(channel.id);
              }}
              title={favorites.includes(channel.id) ? "Take the star off" : "Give this show a star"}
            >
              <Star
                size={20}
                fill={favorites.includes(channel.id) ? "#FFD700" : "none"}
                color={favorites.includes(channel.id) ? "#FFD700" : "white"}
              />
            </button>
          </Tilt>
        ))}
      </div>
      {filteredChannels.length === 0 && showFavoritesOnly && (
        <div className="kids-note">
          <h3>No star shows yet!</h3>
          <p>Tap the little star on a show you love. It will wait for you here.</p>
        </div>
      )}
      {filteredChannels.length === 0 && !showFavoritesOnly && searchQuery && (
        <div className="kids-note">
          <h3>Hmm, nothing called that.</h3>
          <p>Try another word, like Mickey, Bheem, or Pooh.</p>
        </div>
      )}
    </div>
  )
}

const ContinueWatching = ({ history, onSelectChannel }) => {
  if (!history.length) return null;
  return (
    <div className="cw-section">
      <h2 className="category-title" style={{ color: '#00e1ff' }}>▶ Keep watching</h2>
      <div className="cw-row">
        {history.map((ch) => (
          <button
            key={ch.id}
            className="glow-card focusable cw-card"
            onClick={() => onSelectChannel(ch)}
            title={ch.name}
          >
            {ch.logo
              ? <img src={ch.logo} alt={ch.name} style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '12px' }} loading="lazy" />
              : <Play size={28} color="white" />}
            <div className="channel-name-overlay">
              <span className="channel-name">{ch.name}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

function App() {
  // Use custom hook for TV Remote navigation
  useSpatialNavigation();

  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedChannel, setSelectedChannel] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [favorites, setFavorites] = useState(() => {
    const saved = localStorage.getItem('praveen_tv_favorites');
    return saved ? JSON.parse(saved) : [];
  });
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [showKeyPopup, setShowKeyPopup] = useState(false);
  const [contentType, setContentType] = useState('all'); // 'all', 'live'
  const [hoveredLogo, setHoveredLogo] = useState(null);
  const [checkingLive, setCheckingLive] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [playerKeys, setPlayerKeys] = useState(readPlayerKeys);
  const [watchHistory, setWatchHistory] = useState(() => {
    const saved = localStorage.getItem('shb_watch_history');
    return saved ? JSON.parse(saved) : [];
  });

  const handleSelectChannel = (ch) => {
    const open = () => {
      setSelectedChannel(ch);
      setWatchHistory(prev => {
        const deduped = prev.filter(c => c.id !== ch.id);
        const updated = [ch, ...deduped].slice(0, 5);
        localStorage.setItem('shb_watch_history', JSON.stringify(updated));
        return updated;
      });
    };
    allowYouTubeAccount(ch.url).then(open);
  };

  useEffect(() => {
    localStorage.setItem('praveen_tv_favorites', JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    let cancelled = false;

    // Fetch and parse the IPTV playlist, then keep only streams this browser can play.
    const loadChannels = async () => {
      const data = await parseM3U('https://iptv-org.github.io/iptv/categories/kids.m3u');
      if (cancelled) return;

      const youtubePlaylists = [
        {
          id: 'yt-mickey',
          name: 'Mickey Mouse Shorts',
          logo: 'mickey-mouse-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLizxw74WMldc6_LcrvVBWbFHWEPVrLBJt&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-sonic',
          name: 'Adventures of Sonic the Hedgehog',
          logo: 'Adventures-of-sonic-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLySo2SlSHPSOOGZM3_2Qun52hCaRNYW9y&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-pooh',
          name: 'Winnie the Pooh Episodes',
          logo: 'Winnie-the-pooh-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLK4Lvw59uq_-1om0c83tCLEd9XaXv0kCJ&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-beyblade',
          name: 'BEYBLADE',
          logo: 'beyblade-metal-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLfX0BhjZoHNkPWPqBI6-TjUf2sMOJRUWu&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-beyblade-x',
          name: 'BEYBLADE X',
          logo: 'beyblade-x-logo.jpg',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLfX0BhjZoHNlzLJSi0-CPYQXfV_JPWPUh&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-avengers',
          name: 'AVENGERS ASSEMBLE (2013-19)',
          logo: 'Avengers-assemble-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLr_UAhQSlwSViOALgwdo7lLcl9n5Kp69Y&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-junglebook',
          name: 'The Jungle Book Hindi',
          logo: 'jungle-book-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PL7kd5bTo_Q1rKEFR6z3O0DPExOF8vKhyU&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-heman',
          name: 'He-Man Master of Universe',
          logo: 'hee-man-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLkiXH7NXzBmF_XbuEz7TmYLMYhKuJ3TVe&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-gravityfalls',
          name: 'Gravity Falls',
          logo: 'gravity-falls-logo.png',
          category: 'YouTube Live',
          url: 'https://www.youtube.com/embed/eE1L08hNdW8?autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-gooftroop',
          name: 'Goof Troop',
          logo: 'goof-troop-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLv042z7GzQ6uVDI5O6mjYNup985n97Dm0&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-tomjerry',
          name: 'Tom and Jerry',
          logo: 'tom-and-jerry-logo.png',
          category: 'YouTube Live',
          url: 'https://www.youtube.com/embed/400k2SKoeh4?autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-avengers-assemble',
          name: "Marvel's Avengers Assemble",
          logo: 'avengers-assemble-vid-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLNw_hEO5pK1rtEaKo3UEXueCZ3ODbnjap&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-winnie-pooh-adv',
          name: 'Live - Winnie the Pooh',
          logo: 'winnie-pooh-adv-logo.png',
          category: 'YouTube Live',
          url: 'https://www.youtube.com/embed/Yt5I8Fd91NQ?autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-regularshow',
          name: 'Regular Show',
          logo: 'regular-show-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLTQesLu3nTxsDo01ZXTZhx4Gv3WcFjvcS&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-bigcitygreens',
          name: 'Big City Greens',
          logo: 'big-city-greens-logo.png',
          category: 'YouTube Live',
          url: 'https://www.youtube.com/embed/B_5RPAixkG4?autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-avatar',
          name: 'Avatar Airbender (Hindi)',
          logo: 'avatar-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/hzl_9eRNeYY?autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-avatar-book1',
          name: 'Avatar Airbender Book1 (English)',
          logo: 'avatar-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/lc0gis09VZs?autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-avatar-book2',
          name: 'Avatar Airbender Book2 (English)',
          logo: 'avatar-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/nID6AAw4zQ4?autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-ducktales',
          name: 'DuckTales',
          logo: 'duck-tales-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLiv1IUQDVSNIvj9GuxvNjUb66FsQPViGX&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-tangled',
          name: 'Tangled Adventure',
          logo: 'tangled-logo.png',
          category: 'YouTube Live',
          url: 'https://www.youtube.com/embed/kuIgnSxGirw?autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-benholly-live',
          name: 'Live - Ben and Holly',
          logo: 'ben-and-holly-logo.png',
          category: 'YouTube Live',
          url: 'https://www.youtube.com/embed/rUi-tVzSUzM?autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-benholly-episodes',
          name: 'Ben and Holly Episodes',
          logo: 'ben-and-holly-logo.png',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PL6um4JyGrH5rGBeDWAyvIURc777RwP-xf&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-phineas',
          name: 'Phineas and Ferb',
          logo: 'phineas-ferb-logo.jpg',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLg6R6yXKSLYB7kxBoElpG5rSgThsWdrzr&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-bheem',
          name: 'Chhota Bheem',
          logo: 'chhota-bheem-logo.jpg',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PL0rMr_qVm_FI26GmFzX3Ri6UGIcRw9JjX&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-ben10',
          name: 'Ben 10: Kevin 11',
          logo: 'ben-10-logo.jpg',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/G41y4cjCwCA?autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-krishna',
          name: 'Krishna Balram: Vrindavan ke Rakshak',
          logo: 'krishna-balram-logo.jpg',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/FaaJ4zkFjk8?autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-tenali-en',
          name: 'Tenali Raman English',
          logo: 'tenali-raman-english-logo.jpg',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLl9G5KCyTk0eJKZvtK8pp3UAD7X4kNKrn&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        },
        {
          id: 'yt-tenali-hi',
          name: 'Tenali Raman Hindi',
          logo: 'tenali-raman-hindi-logo.jpg',
          category: 'YouTube Series',
          url: 'https://www.youtube.com/embed/videoseries?list=PLOLaDlkDEpeD8A00Ep5pXdi4Dx76hX4vJ&autoplay=1&controls=1&modestbranding=1&rel=0&fs=0',
        }
      ];

      const cachedLive = readPlayableCache();
      setChannels(cachedLive.length ? [...youtubePlaylists, ...cachedLive] : youtubePlaylists);
      setLoading(false);
      // A saved list is already on screen, so the new check stays quiet.
      setCheckingLive(cachedLive.length === 0);

      if (!data.length && cachedLive.length) return;

      const playable = await keepPlayableStreams(
        data,
        cachedLive.length
          ? undefined
          : (found) => {
              if (!cancelled) setChannels([...youtubePlaylists, ...found]);
            }
      );

      if (cancelled) return;
      writePlayableCache(playable);
      setChannels([...youtubePlaylists, ...playable]);
      setCheckingLive(false);
    };
    loadChannels();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <Firefly />
      {showSplash && <SplashScreen onComplete={() => { setShowSplash(false); setShowKeyPopup(true); }} />}
      {showKeyPopup && (
        <KeyPopup
          exitLabel={keyLabel(playerKeys.exit)}
          fullscreenLabel={keyLabel(playerKeys.fullscreen)}
          onClose={() => setShowKeyPopup(false)}
        />
      )}
      <div className="app-container">
        <div className="main-content">
          <div
            className="dynamic-bg"
            style={{
              backgroundImage: hoveredLogo ? `url(${hoveredLogo})` : 'none',
              opacity: hoveredLogo ? 0.4 : 0
            }}
          />
          <Topbar
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            showFavoritesOnly={showFavoritesOnly}
            setShowFavoritesOnly={setShowFavoritesOnly}
            contentType={contentType}
            setContentType={setContentType}
            showSettings={showSettings}
            onOpenSettings={() => {
              setSelectedChannel(null);
              setShowSettings(true);
            }}
          />

          <div className="content-area">
            {loading ? (
              <div className="loading-overlay" style={{ background: 'transparent' }}>
                <div className="spinner"></div>
                <div className="loading-text">Getting the shows ready...</div>
              </div>
            ) : selectedChannel ? (
              <Player
                key={selectedChannel.id}
                streamUrl={selectedChannel.url}
                onBack={() => setSelectedChannel(null)}
                exitKey={playerKeys.exit}
                fullscreenKey={playerKeys.fullscreen}
              />
            ) : showSettings ? (
              <Settings
                keys={playerKeys}
                onChange={(next) => {
                  setPlayerKeys(next);
                  writePlayerKeys(next);
                }}
                onBack={() => setShowSettings(false)}
              />
            ) : (
              <>
                {checkingLive && (
                  <p style={{ textAlign: 'center', color: '#b7f4ff', margin: '12px 0 0', fontWeight: 700 }}>
                    Looking for shows that are on right now...
                  </p>
                )}
                <ContinueWatching history={watchHistory} onSelectChannel={handleSelectChannel} />
                <ChannelGrid
                  channels={channels}
                  searchQuery={searchQuery}
                  favorites={favorites}
                  showFavoritesOnly={showFavoritesOnly}
                  contentType={contentType}
                  onSelectChannel={handleSelectChannel}
                  setHoveredLogo={setHoveredLogo}
                  toggleFavorite={(id) => {
                    setFavorites(prev =>
                      prev.includes(id) ? prev.filter(f => f !== id) : [...prev, id]
                    );
                  }}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

const styles = {
  channelLogo: {
    maxWidth: '80%',
    maxHeight: '80%',
    objectFit: 'contain',
    zIndex: 1,
  },
  placeholderLogo: {
    opacity: 0.5,
  },
  channelNameOverlay: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    background: 'linear-gradient(transparent, rgba(0,0,0,0.9))',
    padding: '10px',
    textAlign: 'center',
    zIndex: 2,
  },
  channelName: {
    fontSize: '14px',
    fontWeight: 'bold',
    color: 'white',
    textShadow: '0 1px 3px black',
  },
  favoriteButton: {
    position: 'absolute',
    top: '10px',
    right: '10px',
    zIndex: 10,
    background: 'rgba(0,0,0,0.5)',
    border: 'none',
    borderRadius: '50%',
    width: '36px',
    height: '36px',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    cursor: 'pointer',
    backdropFilter: 'blur(5px)',
    transition: 'all 0.2s ease'
  }
};

export default App;
