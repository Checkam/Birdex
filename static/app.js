// Use React UMD globals (React and ReactDOM are loaded via script tags in index.html)
const { useState, useEffect, useRef, useMemo, useCallback, memo } = React;

// Version de static/oiseaux.min.json : à incrémenter quand la liste change
const BIRDS_DATA_VERSION = 2;

// Minimal icon components to avoid needing lucide-react in the browser build
const Camera = (props) => <span {...props}>📷</span>;
const Search = (props) => <span {...props}>🔍</span>;
const MapPin = (props) => <span {...props}>📍</span>;
const BarChart3 = (props) => <span {...props}>📊</span>;
const ChevronLeft = (props) => <span {...props}>◀</span>;
const X = (props) => <span {...props}>✖</span>;
const MapIcon = (props) => <span {...props}>🗺️</span>;
const User = (props) => <span {...props}>👤</span>;
const LogOut = (props) => <span {...props}>🚪</span>;

// Bouton « Retour » commun à tous les écrans (pastille avec chevron)
// Date du jour au format AAAA-MM-JJ dans le fuseau de l'utilisateur
// (toISOString() donne la date UTC : juste après minuit, on obtenait la veille)
const localISODate = (d = new Date()) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

// « 2026-12-16 » -> « 16 décembre 2026 »
const formatLongDate = (iso) => {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00`);
  if (isNaN(d)) return iso;
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
};

const normalizeSearch = (str) =>
  (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const BackButton = ({ onClick, theme, label = 'Retour' }) => (
  <button
    onClick={onClick}
    className={`inline-flex items-center gap-1 pl-2 pr-4 py-1.5 mb-4 rounded-full text-sm font-semibold transition active:scale-95 ${theme?.backBtn || 'bg-white/15 hover:bg-white/25 text-white'}`}
    aria-label={label}
  >
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12.5 4.5 7 10l5.5 5.5" />
    </svg>
    {label}
  </button>
);

// ---------------------------------------------------------------------------
// Notifications & confirmations in-app (remplacent alert/confirm natifs).
// Hôte monté dans sa propre racine React : showToast/appConfirm sont donc
// utilisables depuis n'importe quel composant (MapPicker inclus).
// ---------------------------------------------------------------------------
let uiHostApi = null;

const showToast = (message, type = 'info') => {
  if (uiHostApi) uiHostApi.toast(message, type);
  else console.log(`[${type}] ${message}`);
};

const appConfirm = (message) => {
  if (uiHostApi) return uiHostApi.confirm(message);
  return Promise.resolve(window.confirm(message));
};

const UIHost = () => {
  const [toast, setToast] = useState(null); // { message, type }
  const [confirmState, setConfirmState] = useState(null); // { message, resolve }
  const timerRef = useRef(null);

  useEffect(() => {
    uiHostApi = {
      toast: (message, type) => {
        clearTimeout(timerRef.current);
        setToast({ message, type });
        timerRef.current = setTimeout(() => setToast(null), 3500);
      },
      confirm: (message) => new Promise((resolve) => setConfirmState({ message, resolve }))
    };
    return () => { uiHostApi = null; clearTimeout(timerRef.current); };
  }, []);

  const closeConfirm = (value) => {
    confirmState?.resolve(value);
    setConfirmState(null);
  };

  const colors = { success: 'bg-green-500', error: 'bg-red-500', info: 'bg-blue-500' };

  return (
    <>
      {toast && (
        <div
          onClick={() => setToast(null)}
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-[10000] px-5 py-3 rounded-lg shadow-lg text-white font-bold max-w-[90vw] text-center whitespace-pre-line ${colors[toast.type] || colors.info}`}
        >
          {toast.message}
        </div>
      )}
      {confirmState && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 p-4">
          <div className="bg-white rounded-xl p-5 max-w-sm w-full border border-gray-300">
            <div className="text-center mb-4">
              <div className="text-4xl mb-3">⚠️</div>
              <p className="font-bold text-gray-800 whitespace-pre-line">{confirmState.message}</p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => closeConfirm(false)}
                className="flex-1 py-2.5 rounded-lg bg-gray-300 hover:bg-gray-400 text-gray-800 font-bold transition"
              >
                Annuler
              </button>
              <button
                onClick={() => closeConfirm(true)}
                className="flex-1 py-2.5 rounded-lg bg-red-500 hover:bg-red-600 text-white font-bold transition"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

// ---------------------------------------------------------------------------
// Leaflet chargé à la demande (uniquement quand une carte s'affiche) au lieu de
// bloquer le chargement de chaque page. Fichiers auto-hébergés : gzip + cache.
// ---------------------------------------------------------------------------
const LEAFLET_BASE = '/static/vendor/leaflet';
let leafletPromise = null;
const loadLeaflet = () => {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    const cssLoaded = new Promise((done) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = `${LEAFLET_BASE}/leaflet.css?v=1.9.4`;
      css.onload = done;
      css.onerror = done; // la carte reste utilisable, juste moins jolie
      document.head.appendChild(css);
    });
    const jsLoaded = new Promise((done, fail) => {
      const script = document.createElement('script');
      script.src = `${LEAFLET_BASE}/leaflet.js?v=1.9.4`;
      script.async = true;
      script.onload = done;
      script.onerror = () => { script.remove(); fail(new Error('Leaflet non chargé')); };
      document.head.appendChild(script);
    });
    Promise.all([cssLoaded, jsLoaded]).then(() => {
      // Chemin des icônes de marqueur (sinon déduit du CSS, pas forcément prêt)
      window.L.Icon.Default.imagePath = `${LEAFLET_BASE}/images/`;
      resolve(window.L);
    }).catch((err) => {
      leafletPromise = null; // permettre une nouvelle tentative
      reject(err);
    });
  });
  return leafletPromise;
};

// Composant d'image optimisée avec lazy loading
const LazyImage = memo(({ src, alt, className, onClick, placeholder = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"%3E%3Crect fill="%23e5e7eb" width="400" height="300"/%3E%3C/svg%3E' }) => {
  const [imageSrc, setImageSrc] = useState(placeholder);
  const [isLoading, setIsLoading] = useState(true);
  const [isInView, setIsInView] = useState(false);
  const imgRef = useRef(null);

  useEffect(() => {
    if (!imgRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsInView(true);
            observer.disconnect();
          }
        });
      },
      {
        rootMargin: '50px', // Charger 50px avant que l'image soit visible
      }
    );

    observer.observe(imgRef.current);

    return () => {
      if (imgRef.current) {
        observer.unobserve(imgRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isInView && src) {
      const img = new Image();
      img.src = src;
      img.onload = () => {
        setImageSrc(src);
        setIsLoading(false);
      };
      img.onerror = () => {
        setIsLoading(false);
      };
    }
  }, [isInView, src]);

  return (
    <div ref={imgRef} className={`relative ${className}`} onClick={onClick}>
      <img
        src={imageSrc}
        alt={alt}
        className={`w-full h-full object-cover transition-opacity duration-300 ${isLoading ? 'opacity-50' : 'opacity-100'}`}
        loading="lazy"
      />
      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-200">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
        </div>
      )}
    </div>
  );
});

// Composant Map avec Leaflet (optimisé)
const LeafletMap = ({ observations, onMarkerClick }) => {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(false);

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    // Charger Leaflet à la demande, puis initialiser la carte
    let cancelled = false;
    loadLeaflet()
      .then(() => { if (!cancelled) setMapReady(true); })
      .catch(() => { if (!cancelled) setMapError(true); });

    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current || !mapReady) return;

    // Calculer le centre
    let centerLat = 46.603354; // Centre de la France
    let centerLng = 1.888334;

    if (observations.length > 0) {
      const avgLat = observations.reduce((sum, obs) => sum + obs.photo.coordinates.lat, 0) / observations.length;
      const avgLng = observations.reduce((sum, obs) => sum + obs.photo.coordinates.lng, 0) / observations.length;
      centerLat = avgLat;
      centerLng = avgLng;
    }

    // Créer la carte
    const map = L.map(mapRef.current).setView([centerLat, centerLng], observations.length > 0 ? 10 : 6);

    // Ajouter la couche de tuiles OpenStreetMap
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    // Ajouter les marqueurs
    observations.forEach((obs, idx) => {
      const marker = L.marker([obs.photo.coordinates.lat, obs.photo.coordinates.lng])
        .addTo(map)
        .bindPopup(`
          <b>${obs.bird.nom_francais}</b><br/>
          ${obs.photo.date}<br/>
          ${obs.photo.location || 'Localisation inconnue'}
        `);

      if (onMarkerClick) {
        marker.on('click', () => onMarkerClick(obs));
      }
    });

    // Ajuster la vue pour inclure tous les marqueurs
    if (observations.length > 1) {
      const bounds = L.latLngBounds(observations.map(obs => [obs.photo.coordinates.lat, obs.photo.coordinates.lng]));
      map.fitBounds(bounds, { padding: [50, 50] });
    }

    mapInstanceRef.current = map;

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [observations, onMarkerClick, mapReady]);

  if (mapError) {
    return (
      <div style={{ width: '100%', height: '100%', minHeight: '300px' }} className="flex items-center justify-center text-sm text-gray-500 text-center p-4">
        Carte indisponible (connexion trop lente ?). Réessayez plus tard.
      </div>
    );
  }
  return <div ref={mapRef} style={{ width: '100%', height: '100%', minHeight: '300px' }} />;
};

// Composant de sélection de point GPS sur carte
const MapPicker = ({ initialCoords, onLocationSelect, onClose }) => {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const [selectedCoords, setSelectedCoords] = useState(initialCoords);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [leafletReady, setLeafletReady] = useState(!!window.L);
  const [leafletError, setLeafletError] = useState(false);

  // Charger Leaflet à la demande
  useEffect(() => {
    if (window.L) return;
    let cancelled = false;
    loadLeaflet()
      .then(() => { if (!cancelled) setLeafletReady(true); })
      .catch(() => { if (!cancelled) setLeafletError(true); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!leafletReady || !mapRef.current || mapInstanceRef.current) return;

    const startLat = initialCoords?.lat || 46.603354;
    const startLng = initialCoords?.lng || 1.888334;

    // Créer la carte
    const map = L.map(mapRef.current).setView([startLat, startLng], 13);

    // Ajouter la couche de tuiles
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    // Ajouter un marqueur initial si des coordonnées existent
    if (initialCoords) {
      markerRef.current = L.marker([initialCoords.lat, initialCoords.lng], {
        draggable: true
      }).addTo(map);

      markerRef.current.on('dragend', (e) => {
        const position = e.target.getLatLng();
        setSelectedCoords({ lat: position.lat, lng: position.lng });
      });
    }

    // Clic sur la carte pour placer/déplacer le marqueur
    map.on('click', (e) => {
      if (markerRef.current) {
        markerRef.current.setLatLng(e.latlng);
      } else {
        markerRef.current = L.marker(e.latlng, {
          draggable: true
        }).addTo(map);

        markerRef.current.on('dragend', (evt) => {
          const position = evt.target.getLatLng();
          setSelectedCoords({ lat: position.lat, lng: position.lng });
        });
      }
      setSelectedCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    mapInstanceRef.current = map;

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
    };
  }, [initialCoords, leafletReady]);

  const handleConfirm = () => {
    if (selectedCoords) {
      onLocationSelect(selectedCoords);
    }
    onClose();
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=5`);
      const data = await response.json();
      setSearchResults(data);
    } catch (error) {
      console.error('Erreur de recherche:', error);
      showToast('Erreur lors de la recherche de lieu', 'error');
    } finally {
      setIsSearching(false);
    }
  };

  const selectSearchResult = (result) => {
    const lat = parseFloat(result.lat);
    const lng = parseFloat(result.lon);

    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([lat, lng], 13);

      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lng]);
      } else {
        markerRef.current = L.marker([lat, lng], {
          draggable: true
        }).addTo(mapInstanceRef.current);

        markerRef.current.on('dragend', (e) => {
          const position = e.target.getLatLng();
          setSelectedCoords({ lat: position.lat, lng: position.lng });
        });
      }

      setSelectedCoords({ lat, lng });
      setSearchResults([]);
      setSearchQuery('');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4">
      <div className="bg-white rounded-lg max-w-3xl w-full h-full sm:h-auto sm:max-h-[90vh] flex flex-col overflow-hidden">
        <div className="bg-red-600 text-white p-3 sm:p-4 flex items-center justify-between flex-shrink-0">
          <h3 className="text-base sm:text-lg font-bold">Sélectionner un point GPS</h3>
          <button onClick={onClose} className="text-white hover:text-red-200">
            <X size={24} />
          </button>
        </div>

        <div className="p-3 sm:p-4 bg-blue-50 flex-shrink-0">
          <p className="text-xs sm:text-sm text-gray-700 mb-2">
            📍 Cliquez sur la carte pour placer un marqueur ou déplacez-le
          </p>

          {/* Barre de recherche */}
          <form onSubmit={handleSearch} className="relative mb-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un lieu (ville, adresse...)"
              className="w-full p-2 pr-20 border-2 border-blue-300 rounded-lg text-sm focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              disabled={isSearching || !searchQuery.trim()}
              className="absolute right-1 top-1 bg-blue-500 text-white px-3 py-1 rounded text-xs font-bold hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed"
            >
              {isSearching ? '...' : '🔍'}
            </button>
          </form>

          {/* Résultats de recherche */}
          {searchResults.length > 0 && (
            <div className="bg-white border-2 border-blue-300 rounded-lg max-h-32 overflow-y-auto mb-2">
              {searchResults.map((result, idx) => (
                <button
                  key={idx}
                  onClick={() => selectSearchResult(result)}
                  className="w-full text-left p-2 text-xs hover:bg-blue-100 border-b border-gray-200 last:border-b-0"
                >
                  <div className="font-semibold">{result.display_name}</div>
                </button>
              ))}
            </div>
          )}

          {selectedCoords && (
            <p className="text-xs text-gray-600">
              Coordonnées: {selectedCoords.lat.toFixed(6)}, {selectedCoords.lng.toFixed(6)}
            </p>
          )}
        </div>

        {leafletError ? (
          <div className="flex-1 min-h-0 flex items-center justify-center text-sm text-gray-500 text-center p-4" style={{ minHeight: '200px' }}>
            Carte indisponible (connexion trop lente ?). Vous pouvez saisir le lieu à la main.
          </div>
        ) : (
          <div ref={mapRef} className="flex-1 min-h-0" style={{ minHeight: '200px' }} />
        )}

        <div className="p-3 sm:p-4 flex gap-2 border-t flex-shrink-0 bg-white">
          <button
            onClick={onClose}
            className="flex-1 bg-gray-300 text-gray-700 py-2 sm:py-3 rounded-lg font-bold hover:bg-gray-400 transition text-sm sm:text-base"
          >
            Annuler
          </button>
          <button
            onClick={handleConfirm}
            disabled={!selectedCoords}
            className="flex-1 bg-green-500 text-white py-2 sm:py-3 rounded-lg font-bold hover:bg-green-600 transition disabled:bg-gray-300 disabled:cursor-not-allowed text-sm sm:text-base"
          >
            Confirmer
          </button>
        </div>
      </div>
    </div>
  );
};

// Thèmes disponibles
// Thèmes : classes Tailwind par rôle. Les valeurs sont écrites en entier (pas de
// concaténation) pour que le CSS précompilé les contienne.
//   swatch / swatchText : aperçu dans le sélecteur (paramètres, inscription)
//   backBtn : bouton Retour   statsBox : encart des compteurs dans l'en-tête
//   listHover : survol d'une ligne de la liste
const themes = {
  pokemon: {
    name: 'Pokémon',
    description: 'Le Pokédex rouge classique',
    swatch: 'bg-gradient-to-br from-red-500 to-red-700',
    swatchText: 'text-white',
    bg: 'bg-red-600',
    bgHeader: 'bg-gradient-to-b from-red-600 to-red-700 shadow-lg',
    bgNav: 'bg-red-500',
    btnPrimary: 'bg-red-500 hover:bg-red-600 text-white shadow-sm',
    btnSecondary: 'bg-white text-red-600 hover:bg-red-50 shadow-sm',
    btnSuccess: 'bg-green-500 hover:bg-green-600 text-white shadow-sm',
    btnDanger: 'bg-red-500 hover:bg-red-600 text-white shadow-sm',
    text: 'text-white',
    textSecondary: 'text-red-200',
    gradient: 'bg-gradient-to-r from-red-500 to-red-600',
    border: 'border-gray-300',
    card: 'bg-white',
    accent: 'text-yellow-300',
    backBtn: 'bg-white/15 hover:bg-white/25 text-white',
    statsBox: 'bg-black/25 text-white ring-1 ring-white/10',
    listHover: 'hover:bg-red-50',
    gradientText: 'text-white',
    sectionHeader: 'bg-gradient-to-r from-red-500 to-red-600 text-white',
    input: 'border-2 border-gray-300 rounded-xl bg-white focus:outline-none focus:border-red-500 focus:ring-4 focus:ring-red-500/15',
    navBtn: 'rounded-xl'
  },
  dark: {
    name: 'Sombre',
    description: 'Ardoise, reposant pour les yeux',
    swatch: 'bg-gradient-to-br from-slate-600 to-slate-900',
    swatchText: 'text-slate-100',
    bg: 'bg-gradient-to-br from-slate-700 via-slate-800 to-gray-800',
    bgHeader: 'bg-gradient-to-r from-slate-700 to-slate-800 shadow-lg',
    bgNav: 'bg-slate-700',
    btnPrimary: 'bg-indigo-500 hover:bg-indigo-600 text-white shadow-md',
    btnSecondary: 'bg-slate-600 text-slate-100 hover:bg-slate-500 border border-slate-500',
    btnSuccess: 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-md',
    btnDanger: 'bg-rose-500 hover:bg-rose-600 text-white shadow-md',
    text: 'text-slate-100',
    textSecondary: 'text-slate-300',
    gradient: 'bg-gradient-to-r from-indigo-700 to-purple-700',
    border: 'border-slate-600',
    card: 'bg-slate-700 shadow-lg',
    accent: 'text-indigo-300',
    backBtn: 'bg-white/10 hover:bg-white/20 text-slate-100',
    statsBox: 'bg-black/25 text-white ring-1 ring-white/10',
    listHover: 'hover:bg-slate-600',
    gradientText: 'text-white',
    sectionHeader: 'bg-gradient-to-r from-indigo-700 to-purple-700 text-white',
    input: 'border-2 border-gray-300 rounded-xl bg-white focus:outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/20',
    navBtn: 'rounded-xl'
  },
  white: {
    name: 'Clair',
    description: 'Tons sable et doré',
    swatch: 'bg-gradient-to-br from-amber-100 to-yellow-300',
    swatchText: 'text-amber-900',
    bg: 'bg-gradient-to-br from-amber-50 via-stone-100 to-yellow-50',
    bgHeader: 'bg-gradient-to-r from-amber-600 to-yellow-600 shadow-lg',
    bgNav: 'bg-amber-50 shadow-sm',
    btnPrimary: 'bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-white shadow-md',
    btnSecondary: 'bg-white text-amber-700 hover:bg-amber-50 border-2 border-amber-200',
    btnSuccess: 'bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 text-white shadow-md',
    btnDanger: 'bg-gradient-to-r from-red-500 to-orange-500 hover:from-red-600 hover:to-orange-600 text-white shadow-md',
    text: 'text-white',
    textSecondary: 'text-amber-100',
    gradient: 'bg-gradient-to-r from-amber-600 to-yellow-600',
    border: 'border-amber-200',
    card: 'bg-white shadow-lg',
    accent: 'text-amber-600',
    backBtn: 'bg-white/20 hover:bg-white/30 text-white',
    statsBox: 'bg-black/20 text-white ring-1 ring-white/10',
    listHover: 'hover:bg-amber-50',
    gradientText: 'text-white',
    sectionHeader: 'bg-gradient-to-r from-amber-600 to-yellow-600 text-white',
    input: 'border-2 border-amber-200 rounded-xl bg-white focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20',
    navBtn: 'rounded-xl'
  },
  modern: {
    name: 'Moderne',
    description: 'Épuré, verre dépoli, façon Apple',
    swatch: 'bg-gradient-to-br from-white to-[#e8e8ed] border border-black/10',
    swatchText: 'text-[#1d1d1f]',
    bg: 'bg-[#f5f5f7]',
    bgHeader: 'bg-white/80 backdrop-blur-xl shadow-[0_1px_0_rgba(0,0,0,0.06)]',
    bgNav: 'bg-white/70 backdrop-blur-xl',
    btnPrimary: 'bg-[#0071e3] hover:bg-[#0077ed] text-white rounded-full shadow-sm',
    btnSecondary: 'bg-white text-[#1d1d1f] hover:bg-[#f5f5f7] ring-1 ring-black/10',
    btnSuccess: 'bg-[#34c759] hover:bg-[#30b752] text-white rounded-full shadow-sm',
    btnDanger: 'bg-[#ff3b30] hover:bg-[#e6352b] text-white rounded-full shadow-sm',
    text: 'text-[#1d1d1f]',
    textSecondary: 'text-[#6e6e73]',
    gradient: 'bg-gradient-to-r from-[#0071e3] to-[#5e5ce6]',
    border: 'border-black/[0.06]',
    card: 'bg-white shadow-[0_2px_16px_rgba(0,0,0,0.06)]',
    accent: 'text-[#0071e3]',
    backBtn: 'bg-black/[0.05] hover:bg-black/[0.08] text-[#0071e3]',
    statsBox: 'bg-[#f5f5f7] text-[#1d1d1f] ring-1 ring-black/[0.04]',
    listHover: 'hover:bg-black/[0.03]',
    gradientText: 'text-white',
    sectionHeader: 'bg-white/90 backdrop-blur-xl text-[#1d1d1f]',
    input: 'border border-black/10 rounded-xl bg-white focus:outline-none focus:border-[#0071e3] focus:ring-4 focus:ring-[#0071e3]/15',
    navBtn: 'rounded-2xl'
  }
};

// Lentille bleue du Pokédex (effet verre bombé)
const PokedexLens = () => (
  <div className="w-16 h-16 shrink-0 rounded-full border-4 border-white relative bg-[radial-gradient(circle_at_35%_30%,#dbeafe_0%,#60a5fa_32%,#2563eb_72%,#1e3a8a_100%)] shadow-[0_0_0_2px_rgba(0,0,0,0.12),0_6px_18px_rgba(37,99,235,0.45)]">
    <div className="absolute left-[20%] top-[16%] w-[34%] h-[24%] rounded-full bg-white/70 blur-[1px]" />
  </div>
);

// Mini pokéball : pleine si l'oiseau est capturé, contour sinon
const Pokeball = ({ caught }) => (
  <svg viewBox="0 0 24 24" width="14" height="14" className="shrink-0" aria-hidden="true">
    {caught && <path d="M1.5 12a10.5 10.5 0 0 1 21 0z" fill="#ef4444" />}
    {caught && <path d="M1.5 12a10.5 10.5 0 0 0 21 0z" fill="#fff" />}
    <circle cx="12" cy="12" r="10.5" fill="none" stroke={caught ? '#1f2937' : 'currentColor'} strokeWidth="2" opacity={caught ? 1 : 0.45} />
    <path d="M1.5 12h7m7 0h7" stroke={caught ? '#1f2937' : 'currentColor'} strokeWidth="2" opacity={caught ? 1 : 0.45} />
    <circle cx="12" cy="12" r="3.3" fill={caught ? '#fff' : 'none'} stroke={caught ? '#1f2937' : 'currentColor'} strokeWidth="2" opacity={caught ? 1 : 0.45} />
  </svg>
);

// Sélecteur de thème visuel (paramètres et inscription)
const ThemePicker = ({ value, onChange }) => (
  <div className="grid grid-cols-2 gap-3">
    {Object.entries(themes).map(([key, t]) => (
      <button
        key={key}
        type="button"
        onClick={() => onChange(key)}
        aria-pressed={value === key}
        className={`relative text-left rounded-2xl p-3 min-h-[4.5rem] transition active:scale-[0.98] ${t.swatch} ${
          value === key ? 'ring-4 ring-blue-500 ring-offset-2' : 'hover:scale-[1.02]'
        }`}
      >
        <div className={`font-bold ${t.swatchText}`}>{t.name}</div>
        <div className={`text-xs opacity-80 leading-snug ${t.swatchText}`}>{t.description}</div>
        {value === key && (
          <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-blue-500 text-white text-xs font-bold flex items-center justify-center">✓</span>
        )}
      </button>
    ))}
  </div>
);

const BirdPokedex = () => {
  const [birds, setBirds] = useState([]);
  const [discoveries, setDiscoveries] = useState({});
  const [view, setView] = useState('list'); // 'list', 'stats', 'detail', 'capture', 'map', 'auth', 'edit', 'share', 'admin'
  const [selectedBird, setSelectedBird] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [listFilter, setListFilter] = useState('all'); // 'all' | 'seen' | 'unseen'
  const [listLimit, setListLimit] = useState(120);
  const [user, setUser] = useState(null);
  const [sessionChecked, setSessionChecked] = useState(false); // vérification de session terminée
  const [authMode, setAuthMode] = useState('login'); // 'login' ou 'register'
  const [authError, setAuthError] = useState('');
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [editPhotoIndex, setEditPhotoIndex] = useState(null); // Index de la photo en cours d'édition
  // Thème : celui du compte une fois connecté ; avant connexion, le dernier utilisé sur cet appareil
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('birdex-theme');
      return themes[saved] ? saved : 'pokemon';
    } catch (e) {
      return 'pokemon';
    }
  });

  // Synchroniser la classe 'dark' de Tailwind (darkMode: 'class') avec le thème de l'app.
  // Sans ça, les classes dark: suivent le mode sombre du SYSTÈME (media query) et
  // cassent la lisibilité dans les thèmes clairs (ex: pokemon = texte sombre sur fond sombre).
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try { localStorage.setItem('birdex-theme', theme); } catch (e) { /* stockage indisponible */ }
  }, [theme]);
  const [showPassword, setShowPassword] = useState(false); // Pour afficher/masquer le mot de passe
  const [shareToken, setShareToken] = useState(null); // Token de partage
  const [showMap, setShowMap] = useState(true); // Afficher la carte sur le profil public
  const [adminStats, setAdminStats] = useState(null); // Statistiques admin
  const [adminMessages, setAdminMessages] = useState(null); // Messages admin
  const [geoFilter, setGeoFilter] = useState({ country: '', region: '' }); // Filtres géographiques
  const [geoDisplayMode, setGeoDisplayMode] = useState('all'); // 'all', 'country', 'region'
  const [imageViewer, setImageViewer] = useState(null); // { src: string, title: string } ou null
  const [galleryPage, setGalleryPage] = useState(1); // Pagination de la galerie
  const PHOTOS_PER_PAGE = 12; // Nombre de photos par page
  const [debugLogs, setDebugLogs] = useState([]); // Logs pour admin
  const [settings, setSettings] = useState({
    numberingMode: 'alphabetical', // 'alphabetical' ou 'regional'
    defaultCountry: '',
    defaultRegion: ''
  });
  const [showDropdownMenu, setShowDropdownMenu] = useState(false); // Menu déroulant pour Partage, Settings, Admin
  const [captureData, setCaptureData] = useState({
    photo: null,
    photoPreview: null,
    date: localISODate(),
    location: '',
    coordinates: null,
    sex: '',
    note: ''
  });
  const [obsSaving, setObsSaving] = useState(false); // Enregistrement d'une observation en cours
  const [gpsState, setGpsState] = useState({ status: 'idle', message: '' }); // idle | loading | error
  const [profilePhoto, setProfilePhoto] = useState(null); // Photo de profil choisie
  const [visitCount, setVisitCount] = useState(0); // Visites du profil public
  const [profileListed, setProfileListed] = useState(true); // Visible dans l'annuaire
  const [showProfilePhotoPicker, setShowProfilePhotoPicker] = useState(false); // Sélecteur photo de profil
  const [pickerPhotos, setPickerPhotos] = useState(null); // Miniatures réelles pour le sélecteur
  const [adminViewedPhotos, setAdminViewedPhotos] = useState(null); // Photos d'un compte (admin)
  const [activeStory, setActiveStory] = useState(null); // { photo, bird } pour le générateur de story
  const [storyTemplate, setStoryTemplate] = useState('classic'); // Template de story sélectionné
  const [storyBusy, setStoryBusy] = useState(false); // Génération en cours
  const [storyHint, setStoryHint] = useState(null); // Instructions après repli téléchargement
  const storyReadyRef = useRef(null); // { tid, photo, blob } : image déjà rendue par l'aperçu
  const [storyPreview, setStoryPreview] = useState(null); // Aperçu du canvas généré (blob URL)
  const [customTemplates, setCustomTemplates] = useState([]); // Templates de story personnalisés
  const [storyEditor, setStoryEditor] = useState(null); // Config en cours d'édition (template personnalisé)
  const [photosLoaded, setPhotosLoaded] = useState(false); // Photos complètes chargées ?
  const [loadingPhotos, setLoadingPhotos] = useState(false); // Chargement des photos en cours
  const [photosError, setPhotosError] = useState(false); // Échec du chargement des photos
  // Vérifier la session utilisateur au chargement
  useEffect(() => {
    checkUserSession();
  }, []);

  // Charger les données des oiseaux (liste allégée générée par scripts/build_birds_min.py,
  // versionnée pour être mise en cache 1 an par le navigateur)
  useEffect(() => {
    fetch(`/static/oiseaux.min.json?v=${BIRDS_DATA_VERSION}`)
      .catch(() => {
        // Fallback: utiliser les données du document uploadé
        return {
          json: () => Promise.resolve([
            {"nom_francais": "Accenteur à gorge noire", "nom_scientifique": "Prunella atrogularis"},
            {"nom_francais": "Accenteur alpin", "nom_scientifique": "Prunella collaris"},
            {"nom_francais": "Accenteur mouchet", "nom_scientifique": "Prunella modularis"},
            {"nom_francais": "Agrobate roux", "nom_scientifique": "Cercotrichas galactotes"},
            {"nom_francais": "Aigle botté", "nom_scientifique": "Hieraaetus pennatus"},
            {"nom_francais": "Aigle criard", "nom_scientifique": "Clanga clanga"},
            {"nom_francais": "Aigle de Bonelli", "nom_scientifique": "Aquila fasciata"},
            {"nom_francais": "Aigle royal", "nom_scientifique": "Aquila chrysaetos"},
            {"nom_francais": "Aigrette garzette", "nom_scientifique": "Egretta garzetta"},
            {"nom_francais": "Alouette des champs", "nom_scientifique": "Alauda arvensis"}
          ])
        };
      })
      .then(res => res.json())
      .then(data => {
        // Fonction pour déterminer la priorité de région
        const getRegionPriority = (bird) => {
          const regions = bird.regions || [];
          if (regions.includes('France')) return 1;
          if (regions.includes('Europe')) return 2;
          if (regions.includes('Afrique')) return 3;
          if (regions.includes('Asie')) return 4;
          if (regions.includes('Proche-Orient')) return 5;
          if (regions.includes('Amérique du Nord')) return 6;
          if (regions.includes('Océanie')) return 7;
          return 8; // Autres régions
        };

        // Fonction pour obtenir le nom de la région principale
        const getRegionName = (bird) => {
          const regions = bird.regions || [];
          if (regions.includes('France')) return 'France';
          if (regions.includes('Europe')) return 'Europe';
          if (regions.includes('Afrique')) return 'Afrique';
          if (regions.includes('Asie')) return 'Asie';
          if (regions.includes('Proche-Orient')) return 'Proche-Orient';
          if (regions.includes('Amérique du Nord')) return 'Amérique du Nord';
          if (regions.includes('Océanie')) return 'Océanie';
          return 'Autres';
        };

        const sortedBirds = data
          .filter(b => b.nom_francais && b.nom_scientifique)
          .sort((a, b) => {
            // Trier d'abord par région
            const regionDiff = getRegionPriority(a) - getRegionPriority(b);
            if (regionDiff !== 0) return regionDiff;
            // Puis par ordre alphabétique dans chaque région
            return a.nom_francais.localeCompare(b.nom_francais);
          })
          .map((bird, idx) => ({
            ...bird,
            // Nom latin inconnu (le fichier reprend alors le nom français) : rien à afficher
            nom_scientifique: bird.nom_scientifique === bird.nom_francais ? '' : bird.nom_scientifique,
            number: String(idx + 1).padStart(3, '0'),
            regionName: getRegionName(bird)
          }));
        setBirds(sortedBirds);
      });
  }, []);

  // Charger les découvertes quand l'utilisateur change
  useEffect(() => {
    if (user) {
      loadDiscoveries();
    }
  }, [user]);

  // Charger le token de partage quand on accède à la vue share
  useEffect(() => {
    if (view === 'share' && user) {
      loadShareToken();
    }
  }, [view, user]);

  // Charger les stats admin quand on accède à la vue admin
  useEffect(() => {
    if (view === 'admin' && user?.is_admin) {
      loadAdminStats();
      loadAdminMessages();
    }
  }, [view, user]);

  // Gérer la pagination de la galerie
  useEffect(() => {
    // Réinitialiser la page à 1 quand on change de filtre
    if (view === 'gallery') {
      setGalleryPage(1);
    }
  }, [geoFilter.country, geoFilter.region, view]);

  const loadShareToken = async () => {
    try {
      const response = await fetch('/api/share/token', { credentials: 'same-origin' });
      const data = await response.json();
      setShareToken(data.share_token);
      setShowMap(data.show_map !== 0); // Convertir en boolean
    } catch (error) {
      console.error('Erreur chargement token:', error);
    }
  };

  const loadAdminStats = async () => {
    try {
      const response = await fetch('/api/admin/stats', { credentials: 'same-origin' });
      const data = await response.json();
      setAdminStats(data);
    } catch (error) {
      console.error('Erreur chargement stats:', error);
    }
  };

  const loadAdminMessages = async () => {
    try {
      const response = await fetch('/api/messages/list', { credentials: 'same-origin' });
      const data = await response.json();
      setAdminMessages(data);
    } catch (error) {
      console.error('Erreur chargement messages:', error);
    }
  };

  // Charger les templates de story personnalisés
  const loadCustomTemplates = async () => {
    try {
      const response = await fetch('/api/story-templates', { credentials: 'same-origin' });
      if (response.ok) {
        const data = await response.json();
        setCustomTemplates(data.templates || []);
      }
    } catch (error) {
      console.error('Erreur de chargement des templates:', error);
    }
  };

  // Sauvegarder (créer/mettre à jour) un template personnalisé
  const saveCustomTemplate = async (editor) => {
    try {
      const response = await fetch('/api/story-templates', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editor.id,
          name: editor.name || 'Mon template',
          config: editor.config
        })
      });
      if (response.ok) {
        const data = await response.json();
        setCustomTemplates(data.templates || []);
        setStoryTemplate(data.id);
        return true;
      }
      return false;
    } catch (error) {
      console.error('Erreur sauvegarde template:', error);
      return false;
    }
  };

  // Supprimer un template personnalisé
  const deleteCustomTemplate = async (templateId) => {
    try {
      const response = await fetch(`/api/story-templates/${templateId}`, {
        method: 'DELETE',
        credentials: 'same-origin'
      });
      if (response.ok) {
        const data = await response.json();
        setCustomTemplates(data.templates || []);
        if (storyTemplate === templateId) setStoryTemplate('classic');
        return true;
      }
      return false;
    } catch (error) {
      console.error('Erreur suppression template:', error);
      return false;
    }
  };

  const checkUserSession = async () => {
    try {
      const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
      const data = await response.json();
      if (data.logged_in) {
        setUser(data);
        setTheme(data.theme || 'pokemon');
        setProfilePhoto(data.profile_photo || null);
        setVisitCount(data.visit_count || 0);
        setProfileListed(data.profile_listed !== false);
        loadCustomTemplates();
      } else {
        setView('auth');
      }
    } catch (error) {
      console.error('Erreur de vérification session:', error);
      setView('auth');
    } finally {
      setSessionChecked(true);
    }
  };

  const updateTheme = async (newTheme) => {
    setTheme(newTheme); // appliqué tout de suite, enregistré ensuite
    try {
      await fetch('/api/theme', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'same-origin',
        body: JSON.stringify({ theme: newTheme })
      });
    } catch (error) {
      console.error('Erreur de mise à jour du thème:', error);
    }
  };

  // Chargement léger au démarrage : uniquement les métadonnées (compteurs), pas les photos.
  // La liste n'a besoin que des compteurs -> chargement très rapide en réseau lent.
  const loadDiscoveries = async () => {
    try {
      const response = await fetch('/api/discoveries/metadata', { credentials: 'same-origin' });
      if (response.ok) {
        const meta = await response.json();
        const light = {};
        Object.entries(meta.birds || {}).forEach(([num, b]) => {
          // Objets vides de la bonne longueur pour que la liste affiche les bons compteurs
          light[num] = { description: b.description || '', photos: Array(b.photo_count || 0).fill({}) };
        });
        setDiscoveries(light);
        setPhotosLoaded(false);
        setPhotosError(false);
      }
    } catch (error) {
      console.error('Erreur de chargement:', error);
      // En cas d'échec, recharger avec l'ancienne méthode pour ne pas bloquer l'app
      fallbackLoadDiscoveries();
    }
  };

  // Repli : ancienne méthode (photos complètes) en cas d'échec des métadonnées
  const fallbackLoadDiscoveries = async () => {
    try {
      const response = await fetch('/api/discoveries/light', { credentials: 'same-origin' });
      if (response.ok) {
        const data = await response.json();
        setDiscoveries(data);
        setPhotosLoaded(true);
      }
    } catch (error) {
      console.error('Erreur chargement de secours:', error);
    }
  };

  // GARDE-FOU ANTI-PERTE DE PHOTO (bug du 19/12/2026)
  // Une lecture des photos partie AVANT la fin d'un enregistrement ne connaît
  // pas la nouvelle photo : si on l'appliquait, la modification suivante
  // renverrait une liste sans cette photo, que le serveur prendrait pour une
  // suppression. On note donc chaque enregistrement (numéro de génération +
  // oiseau concerné) et on ignore les lectures périmées pour cet oiseau.
  const saveGenRef = useRef(0);          // incrémenté au début de chaque enregistrement
  const birdSaveGenRef = useRef({});     // oiseau -> génération de son dernier enregistrement
  const savesInFlightRef = useRef({});   // oiseau -> nombre d'enregistrements en cours
  const saveQueueRef = useRef(Promise.resolve()); // enregistrements envoyés un par un
  const isBirdStale = (birdNumber, fetchGen) => {
    const key = String(birdNumber);
    return (savesInFlightRef.current[key] || 0) > 0 || (birdSaveGenRef.current[key] || 0) > fetchGen;
  };
  // Liste exploitable pour une modification : chaque photo a son image
  const birdPhotosComplete = (birdNumber) =>
    (discoveries[birdNumber]?.photos || []).every(p => p && p.photo);

  // Chargement des photos d'UN SEUL oiseau (léger) pour la vue détail
  const loadBirdPhotos = async (birdNumber) => {
    const fetchGen = saveGenRef.current;
    if (isBirdStale(birdNumber, fetchGen)) return; // relu à la fin de l'enregistrement
    try {
      const response = await fetch(`/api/discoveries/bird/${birdNumber}`, { credentials: 'same-origin' });
      if (response.ok) {
        const data = await response.json();
        if (isBirdStale(birdNumber, fetchGen)) return; // lecture périmée : on garde l'état local
        setDiscoveries(prev => ({
          ...prev,
          [birdNumber]: {
            ...prev[birdNumber],
            description: prev[birdNumber]?.description ?? data.description ?? '',
            photos: data.photos || []
          }
        }));
      }
    } catch (error) {
      console.error('Erreur de chargement de l\'oiseau:', error);
    }
  };

  // Charger les photos de l'oiseau sélectionné quand on accède à la vue détail
  useEffect(() => {
    if (user && view === 'detail' && selectedBird && !discoveries[selectedBird.number]?.photos?.some(p => p && p.id)) {
      loadBirdPhotos(selectedBird.number);
    }
  }, [view, user, selectedBird]);

  // Chargement complet : photos réelles (utilisé par les vues qui montrent tout le compte)
  const loadFullPhotos = async () => {
    if (photosLoaded || loadingPhotos) return;
    setLoadingPhotos(true);
    const fetchGen = saveGenRef.current;
    try {
      const response = await fetch('/api/discoveries/light', { credentials: 'same-origin' });
      if (response.ok) {
        const data = await response.json();
        // Les oiseaux enregistrés pendant la lecture gardent leur version locale
        setDiscoveries(prev => {
          const merged = { ...data };
          Object.keys(prev).forEach((num) => {
            if (isBirdStale(num, fetchGen)) merged[num] = prev[num];
          });
          return merged;
        });
        setPhotosLoaded(true);
        setPhotosError(false);
      } else {
        setPhotosError(true);
      }
    } catch (error) {
      console.error('Erreur de chargement photos:', error);
      setPhotosError(true);
    }
    setLoadingPhotos(false);
  };

  // Charger les photos complètes quand on entre dans une vue qui affiche tout le compte
  useEffect(() => {
    const fullViews = ['gallery', 'stats', 'map', 'capture', 'edit'];
    if (user && fullViews.includes(view) && !photosLoaded) {
      loadFullPhotos();
    }
  }, [view, user]);

  const addDebugLog = (message, type = 'info') => {
    const timestamp = new Date().toLocaleTimeString();
    setDebugLogs(prev => [...prev.slice(-19), { timestamp, message, type }]);
    console.log(message);
  };

  // Réduit l'image côté client avant envoi (plus grand côté <= maxSide).
  // Le serveur produit ensuite un WebP 1600 px + une miniature 400 px sans EXIF.
  const compressImage = (base64Image, maxSide = 1600, quality = 0.82) => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        const scale = Math.min(1, maxSide / Math.max(width, height));
        width = Math.round(width * scale);
        height = Math.round(height * scale);

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = base64Image;
    });
  };

  // N'envoie QUE l'oiseau modifié : les autres peuvent n'avoir que des compteurs
  // (chargement léger) et ne doivent surtout pas être renvoyés au serveur.
  // "Ma description" : envoyée seule, 800 ms après la dernière frappe (ou à la
  // sortie du champ), au lieu de renvoyer tout l'oiseau à chaque caractère.
  const descSaveTimers = useRef({});
  const saveDescription = (birdNumber, text, immediate = false) => {
    const pending = descSaveTimers.current[birdNumber];
    if (immediate && !pending) return; // rien en attente : déjà enregistré
    clearTimeout(pending?.timer);
    const send = () => {
      delete descSaveTimers.current[birdNumber];
      fetch('/api/discoveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ [birdNumber]: { description: text } })
      }).then((r) => {
        if (!r.ok) showToast('❌ Description non enregistrée', 'error');
      }).catch(() => showToast('❌ Description non enregistrée (hors ligne ?)', 'error'));
    };
    if (immediate) { send(); return; }
    descSaveTimers.current[birdNumber] = { timer: setTimeout(send, 800) };
  };

  // Enregistre un oiseau. Les enregistrements partent l'un après l'autre ; une
  // fois le dernier terminé, on relit les photos de l'oiseau (ids et URL du serveur).
  const saveDiscoveries = (newDiscoveries, birdNumber) => {
    const key = String(birdNumber);
    saveGenRef.current += 1;
    birdSaveGenRef.current[key] = saveGenRef.current;
    savesInFlightRef.current[key] = (savesInFlightRef.current[key] || 0) + 1;
    const run = saveQueueRef.current
      .catch(() => {})
      .then(() => sendDiscoveries(newDiscoveries, birdNumber))
      .finally(() => {
        savesInFlightRef.current[key] -= 1;
        if (savesInFlightRef.current[key] <= 0) {
          delete savesInFlightRef.current[key];
          loadBirdPhotos(birdNumber);
        }
      });
    saveQueueRef.current = run;
    return run;
  };

  const sendDiscoveries = async (newDiscoveries, birdNumber) => {
    addDebugLog(`💾 Compression des images...`);
    const toSend = birdNumber ? { [birdNumber]: newDiscoveries[birdNumber] } : newDiscoveries;

    // Compresser toutes les images avant envoi
    const compressed = {};
    for (const [birdNum, birdData] of Object.entries(toSend)) {
      compressed[birdNum] = { ...birdData };

      if (birdData.photos && Array.isArray(birdData.photos)) {
        compressed[birdNum].photos = await Promise.all(
          birdData.photos.map(async (photo) => {
            if (photo.photo && photo.photo.startsWith('data:image')) {
              const compressedPhoto = await compressImage(photo.photo);
              return { ...photo, photo: compressedPhoto };
            }
            return photo;
          })
        );
      }
    }

    const dataStr = JSON.stringify(compressed);
    const sizeKB = (dataStr.length / 1024).toFixed(2);

    addDebugLog(`→ Taille: ${sizeKB} KB`);

    try {
      addDebugLog('→ Envoi fetch...');
      const response = await fetch('/api/discoveries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'same-origin',
        body: dataStr
      });

      addDebugLog(`→ Réponse: ${response.status} ${response.statusText}`);

      if (!response.ok) {
        const errorData = await response.json().catch(e => {
          addDebugLog(`❌ Impossible de lire JSON: ${e.message}`, 'error');
          return { error: 'Erreur inconnue' };
        });
        addDebugLog(`❌ ERREUR: ${errorData.error}`, 'error');
        showToast(`❌ Erreur ${response.status}: ${errorData.error}`, 'error');
        return;
      }

      addDebugLog('✅ Sauvegarde réussie');
    } catch (error) {
      addDebugLog(`❌ ${error.name}: ${error.message}`, 'error');
      addDebugLog(`Stack: ${error.stack}`, 'error');
      showToast(`❌ ${error.name}: ${error.message}`, 'error');
    }
  };

  const reverseGeocode = async (lat, lng) => {
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10`);
      const data = await response.json();

      return {
        country: data.address?.country || 'Inconnu',
        region: data.address?.state || data.address?.region || data.address?.province || 'Inconnu',
        city: data.address?.city || data.address?.town || data.address?.village || ''
      };
    } catch (error) {
      console.error('Erreur géocodage inversé:', error);
      return { country: 'Inconnu', region: 'Inconnu', city: '' };
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    const formData = new FormData(e.target);
    const username = formData.get('username');
    const password = formData.get('password');

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'same-origin',
        body: JSON.stringify({ username, password })
      });

      const data = await response.json();
      if (response.ok) {
        setUser(data);
        // Charger le thème de l'utilisateur
        const userResponse = await fetch('/api/auth/me', { credentials: 'same-origin' });
        const userData = await userResponse.json();
        setTheme(userData.theme || 'pokemon');
        setView('list');
      } else {
        setAuthError(data.error);
      }
    } catch (error) {
      setAuthError('Erreur de connexion');
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');
    const formData = new FormData(e.target);
    const username = formData.get('username');
    const password = formData.get('password');
    const confirmPassword = formData.get('confirmPassword');

    if (password !== confirmPassword) {
      setAuthError('Les mots de passe ne correspondent pas');
      return;
    }

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'same-origin',
        body: JSON.stringify({ username, password })
      });

      const data = await response.json();
      if (response.ok) {
        setUser(data);
        // Enregistrer le thème choisi pendant l'inscription
        await updateTheme(theme);
        setView('list');
      } else {
        setAuthError(data.error);
      }
    } catch (error) {
      setAuthError('Erreur d\'inscription');
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      setUser(null);
      setDiscoveries({});
      setView('auth');
    } catch (error) {
      console.error('Erreur de déconnexion:', error);
    }
  };

  // Sélectionner une photo de profil parmi ses photos
  // Charger les miniatures réelles pour le sélecteur de photo de profil
  const loadPickerPhotos = async () => {
    if (pickerPhotos) return; // Déjà chargées
    try {
      const response = await fetch('/api/photos/thumbnails', { credentials: 'same-origin' });
      if (response.ok) {
        const data = await response.json();
        setPickerPhotos(data.photos || []);
      }
    } catch (error) {
      console.error('Erreur chargement miniatures:', error);
    }
  };

  const selectProfilePhoto = async (photo) => {
    try {
      const response = await fetch('/api/profile/photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ photo_id: photo.id, photo: photo.photo || photo.thumbnail })
      });
      const data = await response.json();
      if (response.ok) {
        setProfilePhoto(data.profile_photo);
        setShowProfilePhotoPicker(false);
        showToast('✅ Photo de profil mise à jour !', 'success');
      } else {
        showToast('❌ ' + (data.error || 'Erreur'), 'error');
      }
    } catch (error) {
      console.error('Erreur:', error);
      showToast('❌ Erreur lors de la mise à jour de la photo de profil', 'error');
    }
  };

  // Retirer la photo de profil
  const clearProfilePhoto = async () => {
    if (!(await appConfirm('Retirer votre photo de profil ?'))) return;
    try {
      const response = await fetch('/api/profile/photo', { method: 'DELETE', credentials: 'same-origin' });
      if (response.ok) {
        setProfilePhoto(null);
        showToast('Photo de profil retirée.', 'info');
      }
    } catch (error) {
      console.error('Erreur:', error);
    }
  };

  // Mettre à jour la visibilité dans l'annuaire public
  const updateProfileListed = async (newValue) => {
    setProfileListed(newValue);
    try {
      await fetch('/api/profile/listed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ profile_listed: newValue })
      });
    } catch (error) {
      console.error('Erreur:', error);
      setProfileListed(!newValue);
    }
  };

  // Uploader une photo de profil directement depuis l'appareil
  const uploadProfilePhoto = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('❌ Veuillez choisir une image', 'info');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        // Compresser côté client (image carrée 400x400 max)
        const compressed = await compressImage(reader.result, 800, 0.8);
        const response = await fetch('/api/profile/photo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ photo: compressed })
        });
        const data = await response.json();
        if (response.ok) {
          setProfilePhoto(data.profile_photo);
          setShowProfilePhotoPicker(false);
          showToast('✅ Photo de profil mise à jour !', 'success');
        } else {
          showToast('❌ ' + (data.error || 'Erreur'), 'error');
        }
      } catch (error) {
        console.error('Erreur:', error);
        showToast('❌ Erreur lors de l\'envoi de la photo de profil', 'error');
      }
      e.target.value = '';
    };
    reader.readAsDataURL(file);
  };

  // Définitions des templates de story (1080x1920)
  const storyTemplates = [
    {
      id: 'classic',
      name: 'Classique',
      emoji: '🎨',
      build: (ctx, img, bird, photoData, user) => {
        // Fond dégradé
        const grad = ctx.createLinearGradient(0, 0, 0, 1920);
        grad.addColorStop(0, '#ef4444');
        grad.addColorStop(1, '#7c3aed');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 1080, 1920);

        // Photo en haut
        drawCover(ctx, img, 0, 0, 1080, 1080);

        // Barre en bas
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(0, 1080, 1080, 840);

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.font = 'bold 72px Arial, sans-serif';
        ctx.fillText(bird.nom_francais, 540, 1260);
        ctx.font = 'italic 44px Arial, sans-serif';
        ctx.fillStyle = '#facc15';
        ctx.fillText(bird.nom_scientifique, 540, 1335);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 60px Arial, sans-serif';
        ctx.fillText(`🦅 ${user.username}`, 540, 1500);
        ctx.font = '40px Arial, sans-serif';
        ctx.fillText('Birdex - Découverte d\'oiseau', 540, 1580);
        ctx.fillText('📅 ' + (photoData.date || 'Date inconnue'), 540, 1650);

        ctx.font = 'bold 34px Arial, sans-serif';
        ctx.fillStyle = '#93c5fd';
        ctx.fillText('Rejoignez Birdex ! 🦅', 540, 1760);
      }
    },
    {
      id: 'photo',
      name: 'Photo plein cadre',
      emoji: '📸',
      build: (ctx, img, bird, photoData, user) => {
        // Photo plein écran (couvre tout)
        drawCover(ctx, img, 0, 0, 1080, 1920);

        // Voile sombre en bas
        const g = ctx.createLinearGradient(0, 1200, 0, 1920);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,0.85)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 1200, 1080, 720);

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.font = 'bold 70px Arial, sans-serif';
        ctx.fillText(bird.nom_francais, 60, 1400);
        ctx.font = 'italic 42px Arial, sans-serif';
        ctx.fillStyle = '#facc15';
        ctx.fillText(bird.nom_scientifique, 60, 1465);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 44px Arial, sans-serif';
        ctx.fillText(`🦅 ${user.username}`, 60, 1560);
        ctx.font = '34px Arial, sans-serif';
        ctx.fillText('📅 ' + (photoData.date || 'Date inconnue'), 60, 1620);
        const photoPlace = photoData.city || photoData.location || photoData.region;
        if (photoPlace) ctx.fillText('📍 ' + photoPlace, 60, 1670);
      }
    },
    {
      id: 'epure',
      name: 'Épuré',
      emoji: '◻️',
      // Minimaliste, sans marque : la photo, le nom, la date et le lieu.
      build: (ctx, img, bird, photoData, user) => {
        const W = 1080, H = 1920, M = 90, CW = W - 2 * M, PH = 1125;
        const hasSci = bird.nom_scientifique && bird.nom_scientifique !== bird.nom_francais;
        const hasUser = !!(user && user.username);
        // Bloc centré verticalement : photo + nom (+ nom latin) + filet + date/lieu (+ auteur)
        const blockH = PH + 125 + (hasSci ? 68 : 0) + 70 + 72 + (hasUser ? 60 : 0);
        let y = Math.round((H - blockH) / 2);

        ctx.fillStyle = '#f6f4ef';
        ctx.fillRect(0, 0, W, H);

        // Photo au format 4:5
        if (img && img.width) {
          drawCover(ctx, img, M, y, CW, PH);
        } else {
          ctx.fillStyle = '#e7e3da';
          ctx.fillRect(M, y, CW, PH);
        }
        y += PH + 125;

        // Nom : on réduit la police si le nom est long
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#1c1b19';
        let size = 84;
        do {
          ctx.font = `600 ${size}px Georgia, "Times New Roman", serif`;
          size -= 4;
        } while (ctx.measureText(bird.nom_francais).width > CW && size > 40);
        ctx.fillText(bird.nom_francais, M, y);

        if (hasSci) {
          y += 68;
          ctx.fillStyle = '#7a756b';
          let s2 = 42;
          do {
            ctx.font = `italic ${s2}px Georgia, "Times New Roman", serif`;
            s2 -= 2;
          } while (ctx.measureText(bird.nom_scientifique).width > CW && s2 > 24);
          ctx.fillText(bird.nom_scientifique, M, y);
        }

        // Filet
        y += 70;
        ctx.fillStyle = '#d9d4c9';
        ctx.fillRect(M, y, CW, 2);

        // Date et lieu
        y += 72;
        const dateLabel = formatLongDate(photoData.date);
        const place = photoData.city || photoData.location || photoData.region || '';
        ctx.fillStyle = '#7a756b';
        ctx.font = '500 34px "Helvetica Neue", Helvetica, Arial, sans-serif';
        if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
        ctx.fillText(dateLabel.toUpperCase(), M, y);
        if (place) {
          ctx.textAlign = 'right';
          const full = place.toUpperCase();
          let p = full;
          while (p.length > 3 && ctx.measureText(p + '…').width > CW / 2 - 20) p = p.slice(0, -1);
          ctx.fillText(p === full ? full : p.trim() + '…', W - M, y);
          ctx.textAlign = 'left';
        }
        if (hasUser) {
          y += 60;
          ctx.fillStyle = '#a39e93';
          ctx.font = '400 30px "Helvetica Neue", Helvetica, Arial, sans-serif';
          ctx.fillText(`Observé par ${user.username}`, M, y);
        }
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      }
    },
    {
      id: 'carte',
      name: 'Carte',
      emoji: '🃏',
      // Carte à collectionner (design original, sans marque) : cadre doré,
      // numéro d'espèce, « type » selon la région, fiche d'observation.
      build: (ctx, img, bird, photoData, user) => {
        const W = 1080, H = 1920;
        const rr = (x, y, w, h, r) => {
          ctx.beginPath();
          ctx.moveTo(x + r, y);
          ctx.arcTo(x + w, y, x + w, y + h, r);
          ctx.arcTo(x + w, y + h, x, y + h, r);
          ctx.arcTo(x, y + h, x, y, r);
          ctx.arcTo(x, y, x + w, y, r);
          ctx.closePath();
        };
        const fit = (text, weight, max, maxW, family) => {
          let s = max;
          do { ctx.font = `${weight} ${s}px ${family}`; s -= 2; } while (ctx.measureText(text).width > maxW && s > 18);
        };
        const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';

        // Couleur du « type » selon la région de l'espèce
        const TYPES = {
          'France': ['#4d9a3b', '#dff0cf', 'Bocage'],
          'Europe': ['#3b74b8', '#d6e6f6', 'Continent'],
          'Afrique': ['#c9771f', '#f7e3c8', 'Savane'],
          'Asie': ['#b8456b', '#f6d8e2', 'Mousson'],
          'Proche-Orient': ['#b0892c', '#f3e9c9', 'Désert'],
          'Amérique du Nord': ['#2f8f88', '#d3efec', 'Toundra'],
          'Amérique du Sud': ['#3f8f3f', '#d6efd0', 'Jungle'],
          'Océanie': ['#1f8fb3', '#d0edf6', 'Récif']
        };
        const [typeColor, panel, typeLabel] = TYPES[bird.regionName] || ['#6b7280', '#e8e8ea', 'Monde'];

        // Fond : dégradé rouge et halo
        const bg = ctx.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, '#d42a2a');
        bg.addColorStop(1, '#6e1010');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
        const halo = ctx.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, 1000);
        halo.addColorStop(0, 'rgba(255,220,120,0.35)');
        halo.addColorStop(1, 'rgba(255,220,120,0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, W, H);
        // Trame de points
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        for (let y = 20; y < H; y += 40) {
          for (let x = (y / 40) % 2 ? 20 : 40; x < W; x += 40) {
            ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
          }
        }

        // Carte
        const CX = 100, CY = 210, CWd = 880, CH = 1500;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 50;
        ctx.shadowOffsetY = 20;
        const gold = ctx.createLinearGradient(CX, CY, CX + CWd, CY + CH);
        gold.addColorStop(0, '#fbe38a');
        gold.addColorStop(0.5, '#e8b923');
        gold.addColorStop(1, '#f7d860');
        ctx.fillStyle = gold;
        rr(CX, CY, CWd, CH, 44);
        ctx.fill();
        ctx.restore();

        // Panneau intérieur (couleur du type)
        const IX = CX + 28, IY = CY + 28, IW = CWd - 56, IH = CH - 56;
        const pg = ctx.createLinearGradient(0, IY, 0, IY + IH);
        pg.addColorStop(0, panel);
        pg.addColorStop(1, '#fffdf6');
        ctx.fillStyle = pg;
        rr(IX, IY, IW, IH, 26);
        ctx.fill();

        // En-tête : nom + numéro
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#1b1b1b';
        fit(bird.nom_francais, '800', 60, IW - 260, SANS);
        ctx.fillText(bird.nom_francais, IX + 30, IY + 88);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#7a1414';
        ctx.font = `800 46px ${SANS}`;
        ctx.fillText(`N° ${bird.number}`, IX + IW - 30, IY + 86);

        // Pastille de type
        ctx.textAlign = 'left';
        ctx.font = `700 28px ${SANS}`;
        const tl = typeLabel.toUpperCase();
        const tw = ctx.measureText(tl).width + 70;
        ctx.fillStyle = typeColor;
        rr(IX + 30, IY + 112, tw, 46, 23);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(IX + 56, IY + 135, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillText(tl, IX + 78, IY + 145);
        ctx.fillStyle = '#5b5b5b';
        ctx.font = `italic 28px Georgia, serif`;
        if (bird.nom_scientifique && bird.nom_scientifique !== bird.nom_francais) {
          fit(bird.nom_scientifique, 'italic', 28, IW - tw - 90, 'Georgia, serif');
          ctx.fillText(bird.nom_scientifique, IX + 30 + tw + 20, IY + 145);
        }

        // Fenêtre photo avec liseré doré
        const PX = IX + 30, PY = IY + 186, PW = IW - 60, PHh = 640;
        ctx.fillStyle = gold;
        rr(PX - 10, PY - 10, PW + 20, PHh + 20, 14);
        ctx.fill();
        ctx.save();
        rr(PX, PY, PW, PHh, 8);
        ctx.clip();
        if (img && img.width) drawCover(ctx, img, PX, PY, PW, PHh);
        else { ctx.fillStyle = '#d9d4c9'; ctx.fillRect(PX, PY, PW, PHh); }
        // Reflet holographique
        const sheen = ctx.createLinearGradient(PX, PY, PX + PW, PY + PHh);
        sheen.addColorStop(0, 'rgba(255,255,255,0)');
        sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
        sheen.addColorStop(0.5, 'rgba(255,255,255,0.18)');
        sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(PX, PY, PW, PHh);
        ctx.restore();

        // Bandeau sous la photo
        const BY = PY + PHh + 22;
        ctx.fillStyle = gold;
        rr(PX + 40, BY, PW - 80, 44, 22);
        ctx.fill();
        ctx.fillStyle = '#5a3d00';
        ctx.textAlign = 'center';
        ctx.font = `italic 600 26px ${SANS}`;
        const total = birds.length ? ` · ${birds.length} espèces au catalogue` : '';
        ctx.fillText(`Oiseau de ${bird.regionName || 'tous horizons'}${total}`, W / 2, BY + 31);

        // Fiche d'observation (lignes façon attaques)
        const sexLabel = photoData.sex === 'male' ? 'Mâle ♂' : photoData.sex === 'female' ? 'Femelle ♀' : 'Inconnu';
        const place = photoData.city || photoData.location || photoData.region || 'Lieu secret';
        const rows = [
          ['Observé le', formatLongDate(photoData.date) || 'Date inconnue'],
          ['Lieu', place],
          ['Sexe', sexLabel]
        ];
        let ry = BY + 120;
        rows.forEach(([label, value], i) => {
          ctx.fillStyle = typeColor;
          ctx.beginPath(); ctx.arc(PX + 22, ry - 12, 16, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(PX + 22, ry - 12, 6, 0, Math.PI * 2); ctx.fill();
          ctx.textAlign = 'left';
          ctx.fillStyle = '#1b1b1b';
          ctx.font = `700 34px ${SANS}`;
          ctx.fillText(label, PX + 56, ry);
          ctx.textAlign = 'right';
          ctx.font = `600 34px ${SANS}`;
          let v = value;
          while (v.length > 3 && ctx.measureText(v).width > PW - 320) v = v.slice(0, -2);
          ctx.fillText(v === value ? value : v.trim() + '…', PX + PW, ry);
          if (i < rows.length - 1) {
            ctx.fillStyle = 'rgba(0,0,0,0.12)';
            ctx.fillRect(PX, ry + 30, PW, 2);
          }
          ry += 84;
        });

        // Texte d'ambiance : la note de l'observation, sinon une phrase par défaut
        const flavor = (photoData.note && photoData.note.trim())
          || `Repéré${user && user.username ? ` par ${user.username}` : ''} et ajouté à la collection.`;
        const FY = ry - 10;
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        rr(PX, FY, PW, 170, 14);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.12)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#3a3a3a';
        ctx.textAlign = 'left';
        ctx.font = 'italic 30px Georgia, serif';
        const words = flavor.split(/\s+/);
        const lines = [];
        let line = '';
        words.forEach((w) => {
          const test = line ? `${line} ${w}` : w;
          if (ctx.measureText(test).width > PW - 50 && line) { lines.push(line); line = w; } else line = test;
        });
        if (line) lines.push(line);
        if (lines.length > 3) { lines.length = 3; lines[2] = lines[2].replace(/\s*\S*$/, '') + '…'; }
        lines.forEach((l, i) => ctx.fillText(l, PX + 25, FY + 52 + i * 42));

        // Pied de carte
        ctx.fillStyle = '#6b6b6b';
        ctx.font = `600 26px ${SANS}`;
        ctx.textAlign = 'left';
        if (user && user.username) ctx.fillText(`Collection de ${user.username}`, PX, IY + IH - 30);
        ctx.textAlign = 'right';
        ctx.fillText(`${bird.number}/${String(birds.length || '').padStart(3, '0')} ★`, PX + PW, IY + IH - 30);
      }
    },
    {
      id: 'minimal',
      name: 'Minimal',
      emoji: '⬜',
      build: (ctx, img, bird, photoData, user) => {
        // Fond blanc
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, 1080, 1920);

        // Photo avec cadre
        drawCover(ctx, img, 140, 180, 800, 800);

        // Texte sombre
        ctx.fillStyle = '#1e293b';
        ctx.textAlign = 'center';
        ctx.font = 'bold 78px Arial, sans-serif';
        ctx.fillText(bird.nom_francais, 540, 1120);
        ctx.font = 'italic 46px Arial, sans-serif';
        ctx.fillStyle = '#64748b';
        ctx.fillText(bird.nom_scientifique, 540, 1190);

        ctx.font = 'bold 52px Arial, sans-serif';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(`🦅 ${user.username}`, 540, 1380);
        ctx.font = '38px Arial, sans-serif';
        ctx.fillStyle = '#64748b';
        ctx.fillText('📅 ' + (photoData.date || 'Date inconnue'), 540, 1450);
        ctx.fillText('Découverte Birdex', 540, 1520);

        ctx.font = 'bold 36px Arial, sans-serif';
        ctx.fillStyle = '#6366f1';
        ctx.fillText('Rejoignez Birdex ! 🦅', 540, 1680);
      }
    },
    {
      id: 'night',
      name: 'Nuit',
      emoji: '🌙',
      build: (ctx, img, bird, photoData, user) => {
        // Fond sombre
        const g = ctx.createLinearGradient(0, 0, 0, 1920);
        g.addColorStop(0, '#0f172a');
        g.addColorStop(1, '#1e1b4b');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1080, 1920);

        // Petites étoiles
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 40; i++) {
          const x = (i * 137) % 1080;
          const y = (i * 71) % 1400;
          ctx.globalAlpha = 0.4 + (i % 5) * 0.12;
          ctx.beginPath();
          ctx.arc(x, y, 2 + (i % 3), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Photo en cercle
        drawCirclePhoto(ctx, img, 540, 480, 300);

        ctx.fillStyle = '#f1f5f9';
        ctx.textAlign = 'center';
        ctx.font = 'bold 78px Arial, sans-serif';
        ctx.fillText(bird.nom_francais, 540, 900);
        ctx.font = 'italic 46px Arial, sans-serif';
        ctx.fillStyle = '#a5b4fc';
        ctx.fillText(bird.nom_scientifique, 540, 970);

        ctx.font = 'bold 52px Arial, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`🦅 ${user.username}`, 540, 1120);
        ctx.font = '38px Arial, sans-serif';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('📅 ' + (photoData.date || 'Date inconnue'), 540, 1190);
        ctx.fillText('Découverte Birdex · Story', 540, 1260);

        ctx.font = 'bold 36px Arial, sans-serif';
        ctx.fillStyle = '#818cf8';
        ctx.fillText('Rejoignez Birdex ! 🦅', 540, 1420);
      }
    }
  ];

  // Aide : couvrir une zone avec l'image (recadrage)
  const drawCover = (ctx, img, x, y, w, h) => {
    const scale = Math.max(w / img.width, h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  };

  // Aide : photo en cercle
  const drawCirclePhoto = (ctx, img, cx, cy, radius) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    const side = radius * 2;
    const scale = Math.max(side / img.width, side / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  };

  // Config par défaut d'un template personnalisé
  const defaultCustomConfig = {
    name: 'Mon template',
    bgStyle: 'gradient',       // 'gradient' | 'solid'
    bgTop: '#ef4444',
    bgBottom: '#7c3aed',
    layout: 'top',             // 'top' | 'full' | 'circle' | 'card'
    textColor: '#ffffff',
    accentColor: '#facc15',
    titleSize: 72,
    showScientific: true,
    showUser: true,
    showDate: true,
    showBranding: true
  };

  // Builder générique piloté par la config d'un template personnalisé
  const buildCustomTemplate = (ctx, img, bird, photoData, cfg) => {
    const c = { ...defaultCustomConfig, ...cfg };
    const W = 1080, H = 1920;

    // Fond
    if (c.bgStyle === 'solid') {
      ctx.fillStyle = c.bgTop;
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, c.bgTop);
      grad.addColorStop(1, c.bgBottom);
      ctx.fillStyle = grad;
    }
    ctx.fillRect(0, 0, W, H);

    // Photo selon la disposition + position du bloc texte
    let textY = 1150;
    if (c.layout === 'top') {
      drawCover(ctx, img, 0, 0, W, 1080);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 1080, W, H - 1080);
      textY = 1260;
    } else if (c.layout === 'full') {
      drawCover(ctx, img, 0, 0, W, H);
      const g = ctx.createLinearGradient(0, 1100, 0, H);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.75)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 1100, W, H - 1100);
      textY = 1400;
    } else if (c.layout === 'circle') {
      drawCirclePhoto(ctx, img, W / 2, 480, 300);
      textY = 950;
    } else if (c.layout === 'card') {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(120, 120, W - 240, 900);
      drawCover(ctx, img, 140, 140, W - 280, 860);
      textY = 1180;
    }

    // Texte (avec retour à la ligne automatique du nom)
    ctx.textAlign = 'center';
    ctx.fillStyle = c.textColor;
    ctx.font = `bold ${c.titleSize}px Arial, sans-serif`;
    const wrap = (text, maxW) => {
      const words = String(text).split(' ');
      const lines = [];
      let line = '';
      words.forEach((w) => {
        const test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width > maxW && line) {
          lines.push(line);
          line = w;
        } else {
          line = test;
        }
      });
      if (line) lines.push(line);
      return lines;
    };
    let y = textY;
    wrap(bird.nom_francais, W - 120).forEach((line) => {
      ctx.fillText(line, W / 2, y);
      y += Math.round(c.titleSize * 1.15);
    });

    if (c.showScientific && bird.nom_scientifique) {
      ctx.font = 'italic 44px Arial, sans-serif';
      ctx.fillStyle = c.accentColor;
      ctx.fillText(bird.nom_scientifique, W / 2, y + 60);
      y += 60;
    }
    if (c.showUser && user) {
      ctx.font = 'bold 56px Arial, sans-serif';
      ctx.fillStyle = c.textColor;
      ctx.fillText(`🦅 ${user.username}`, W / 2, y + 160);
      y += 160;
    }
    if (c.showDate && photoData.date) {
      ctx.font = '40px Arial, sans-serif';
      ctx.fillStyle = c.textColor;
      ctx.fillText('📅 ' + photoData.date, W / 2, y + 80);
      y += 80;
    }
    if (c.showBranding) {
      ctx.font = 'bold 44px Arial, sans-serif';
      ctx.fillStyle = c.accentColor;
      ctx.fillText('Rejoignez Birdex ! 🦅', W / 2, y + 180);
    }
  };

  // Générer une story selon le template (retourne un Blob)
  const renderStory = (templateId, photoData, bird, cfgOverride) => new Promise((resolve) => {
    const custom = templateId && templateId.startsWith('custom-')
      ? customTemplates.find(t => t.id === templateId)
      : null;
    const template = cfgOverride
      ? { id: 'editor', build: (ctx, img, b, pd) => buildCustomTemplate(ctx, img, b, pd, cfgOverride) }
      : custom
        ? { id: custom.id, build: (ctx, img, b, pd) => buildCustomTemplate(ctx, img, b, pd, custom.config) }
        : storyTemplates.find(t => t.id === templateId) || storyTemplates[0];
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');

    const img = new Image();
    img.onload = () => {
      template.build(ctx, img, bird, photoData, user);
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9);
    };
    img.onerror = () => {
      // Si l'image ne charge pas, utiliser un fond vide
      const grad = ctx.createLinearGradient(0, 0, 0, 1920);
      grad.addColorStop(0, '#ef4444');
      grad.addColorStop(1, '#7c3aed');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1920);
      template.build(ctx, img, bird, photoData, user);
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9);
    };
    img.src = photoData.photo || photoData.thumbnail;
  });

  // Enregistrer un blob comme fichier
  const saveBlob = (blob, fileName) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = fileName;
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Image de la story : réutilise celle de l'aperçu si elle correspond, sinon la génère
  const getStoryBlob = (templateId, photoData, bird) => {
    const ready = storyReadyRef.current;
    if (ready && ready.tid === templateId && ready.photo === photoData) return ready.blob;
    return null;
  };

  // Télécharger la story
  const downloadStory = async (templateId, photoData, bird) => {
    const blob = getStoryBlob(templateId, photoData, bird) || await renderStory(templateId, photoData, bird);
    saveBlob(blob, `birdex-story-${bird.number}.jpg`);
  };

  // Partager : ouvre le panneau de partage natif (Instagram, WhatsApp, Messages...).
  // IMPORTANT : navigator.share() doit être appelé tout de suite après le tap. Si on
  // génère l'image avant (await), iOS/Android considèrent que le geste utilisateur est
  // expiré et refusent (NotAllowedError). On utilise donc l'image déjà rendue par l'aperçu.
  const shareStory = async (templateId, photoData, bird) => {
    setStoryHint(null);
    const fileName = `birdex-story-${bird.number}.jpg`;
    let blob = getStoryBlob(templateId, photoData, bird);

    const fallback = async (hint) => {
      if (!blob) blob = await renderStory(templateId, photoData, bird);
      saveBlob(blob, fileName);
      setStoryHint(hint);
    };

    if (!window.isSecureContext || !navigator.share) {
      await fallback(window.isSecureContext
        ? "Ce navigateur ne propose pas le partage natif : l'image a été téléchargée, partagez-la depuis votre galerie."
        : "Le partage natif nécessite HTTPS (indisponible en HTTP sur le réseau local) : l'image a été téléchargée à la place.");
      return;
    }

    if (!blob) blob = await renderStory(templateId, photoData, bird); // aperçu pas encore prêt (rare)
    const file = new File([blob], fileName, { type: 'image/jpeg' });

    if (!(navigator.canShare && navigator.canShare({ files: [file] }))) {
      await fallback("Ce navigateur ne sait pas partager d'images : l'image a été téléchargée, partagez-la depuis votre galerie.");
      return;
    }

    try {
      // Fichier seul (sans title/text) : toutes les apps acceptant une image apparaissent
      await navigator.share({ files: [file] });
    } catch (err) {
      if (err.name === 'AbortError') return; // Partage annulé
      if (err.name === 'NotAllowedError') {
        setStoryHint("Le téléphone a bloqué le partage : touchez à nouveau « Partager ».");
        return;
      }
      console.error('Erreur partage:', err);
      await fallback("Le partage a échoué : l'image a été téléchargée, partagez-la depuis votre galerie.");
    }
  };

  // ---------------------------------------------------------------------------
  // ÉCRAN « OBSERVATION ENREGISTRÉE »
  // S'ouvre sur la fiche de l'oiseau juste après une nouvelle observation :
  // récapitulatif + partage direct de la découverte (image « Épuré », sans marque).
  // ---------------------------------------------------------------------------
  const SHARE_TEMPLATE = 'epure';
  const [savedSheet, setSavedSheet] = useState(null); // { bird, photo, isNewSpecies, speciesCount, birdObsCount }
  const [savedSharePreview, setSavedSharePreview] = useState(null); // aperçu (blob URL) de l'image de partage
  const pendingSavedRef = useRef(null);

  // Ouvrir l'écran une fois revenu sur la fiche (après le retour d'historique)
  useEffect(() => {
    if (view === 'detail' && pendingSavedRef.current) {
      setSavedSheet(pendingSavedRef.current);
      pendingSavedRef.current = null;
    } else if (view !== 'detail' && view !== 'capture') {
      pendingSavedRef.current = null;
    }
  }, [view]);

  // Préparer l'image de partage dès l'ouverture : navigator.share() doit partir
  // tout de suite après le tap (sinon le téléphone refuse le partage).
  useEffect(() => {
    if (!savedSheet) return;
    let cancelled = false;
    let url = null;
    renderStory(SHARE_TEMPLATE, savedSheet.photo, savedSheet.bird).then((blob) => {
      if (cancelled || !blob) return;
      storyReadyRef.current = { tid: SHARE_TEMPLATE, photo: savedSheet.photo, blob };
      url = URL.createObjectURL(blob);
      setSavedSharePreview(url);
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
      setSavedSharePreview(null);
    };
  }, [savedSheet]);

  const closeSavedSheet = () => {
    setSavedSheet(null);
    setStoryHint(null);
  };

  const SavedSheet = () => {
    if (!savedSheet) return null;
    const { bird, photo, isNewSpecies, speciesCount, birdObsCount } = savedSheet;
    const dark = theme === 'dark';
    const place = photo.city || photo.location || photo.region || '';
    const muted = dark ? 'text-slate-400' : 'text-gray-500';
    const tile = `rounded-2xl p-3 ${dark ? 'bg-slate-700' : 'bg-gray-50'}`;

    const openDesigns = () => {
      setSavedSheet(null);
      setStoryHint(null);
      setStoryTemplate(SHARE_TEMPLATE);
      setActiveStory({ photo, bird });
    };

    return (
      <div
        className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
        onClick={closeSavedSheet}
        role="dialog"
        aria-modal="true"
        aria-label="Observation enregistrée"
      >
        <div
          className={`w-full sm:max-w-md max-h-[100dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-3xl shadow-2xl ${dark ? 'bg-slate-800 text-slate-100' : 'bg-white text-gray-900'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="relative">
            <img src={photo.photo || photo.thumbnail} alt={bird.nom_francais} className="w-full aspect-[4/3] object-cover" />
            <span className={`absolute top-3 left-3 rounded-full px-3 py-1 text-sm font-bold shadow ${isNewSpecies ? 'bg-amber-400 text-amber-950' : 'bg-white/90 text-gray-900'}`}>
              {isNewSpecies ? '✨ Nouvelle espèce !' : '✓ Observation ajoutée'}
            </span>
            <button
              type="button"
              onClick={closeSavedSheet}
              aria-label="Fermer"
              className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70"
            >
              ✕
            </button>
          </div>

          <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <p className={`text-xs font-bold tabular-nums ${muted}`}>#{bird.number}</p>
            <h2 className="text-2xl font-black leading-tight">{bird.nom_francais}</h2>
            {bird.nom_scientifique && bird.nom_scientifique !== bird.nom_francais && (
              <p className={`italic text-sm ${muted}`}>{bird.nom_scientifique}</p>
            )}

            <div className="grid grid-cols-2 gap-2 mt-4 text-left">
              <div className={tile}>
                <div className="text-2xl font-black tabular-nums">{isNewSpecies ? speciesCount : birdObsCount}</div>
                <div className={`text-xs leading-snug ${muted}`}>
                  {isNewSpecies ? `espèces découvertes sur ${birds.length}` : 'observations de cette espèce'}
                </div>
              </div>
              <div className={tile}>
                <div className="text-sm font-bold leading-snug">{formatLongDate(photo.date) || 'Date inconnue'}</div>
                <div className={`text-xs leading-snug truncate ${muted}`}>{place ? `📍 ${place}` : 'Lieu non précisé'}</div>
              </div>
            </div>

            {/* Partage */}
            <div className={`mt-4 rounded-2xl p-3 flex items-center gap-3 ${dark ? 'bg-slate-700' : 'bg-gray-50'}`}>
              <div className="w-14 shrink-0 aspect-[9/16] rounded-md overflow-hidden ring-1 ring-black/10 bg-gray-200">
                {savedSharePreview
                  ? <img src={savedSharePreview} alt="Aperçu de l'image partagée" className="w-full h-full object-cover" />
                  : <div className="w-full h-full animate-pulse bg-gray-300" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-sm">Partagez votre découverte</p>
                <p className={`text-xs leading-snug ${muted}`}>Une image épurée, prête pour Instagram, WhatsApp, Messages…</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => shareStory(SHARE_TEMPLATE, photo, bird)}
              className={`w-full mt-3 py-3.5 rounded-xl font-bold text-base transition active:scale-[0.98] ${currentTheme.btnPrimary}`}
            >
              📤 Partager
            </button>
            {storyHint && (
              <p className={`text-xs text-center mt-2 ${muted}`}>{storyHint}</p>
            )}

            <div className="grid grid-cols-2 gap-2 mt-2">
              <button
                type="button"
                onClick={openDesigns}
                className={`py-3 rounded-xl font-bold text-sm transition ${dark ? 'bg-slate-700 hover:bg-slate-600' : 'bg-gray-100 hover:bg-gray-200'}`}
              >
                🎨 Autres designs
              </button>
              <button
                type="button"
                onClick={closeSavedSheet}
                className={`py-3 rounded-xl font-bold text-sm transition ${dark ? 'bg-slate-700 hover:bg-slate-600' : 'bg-gray-100 hover:bg-gray-200'}`}
              >
                Voir la fiche
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Aperçu live : régénérer le canvas à chaque changement de template ou d'édition
  useEffect(() => {
    if (!activeStory) return;
    let cancelled = false;
    const cfgOverride = storyEditor ? storyEditor.config : undefined;
    const tid = storyEditor ? 'editor' : storyTemplate;
    storyReadyRef.current = null;
    renderStory(tid, activeStory.photo, activeStory.bird, cfgOverride).then((blob) => {
      if (cancelled || !blob) return;
      if (!storyEditor) storyReadyRef.current = { tid, photo: activeStory.photo, blob };
      setStoryPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
    });
    return () => { cancelled = true; };
  }, [activeStory, storyTemplate, storyEditor]);

  // Bloquer le scroll de fond quand le modal story est ouvert (mobile)
  useEffect(() => {
    if (activeStory) {
      document.body.style.overflow = 'hidden';
      document.body.style.touchAction = 'none';
    } else {
      document.body.style.overflow = '';
      document.body.style.touchAction = '';
    }
    return () => {
      document.body.style.overflow = '';
      document.body.style.touchAction = '';
    };
  }, [activeStory]);

  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCaptureData(prev => ({
          ...prev,
          photo: file,
          photoPreview: reader.result
        }));
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleCapture = async () => {
    if (!selectedBird || !captureData.photoPreview || obsSaving) return;
    setObsSaving(true); // évite un double enregistrement pendant le géocodage

    let geoData = { country: '', region: '', city: '' };

    // Si des coordonnées GPS sont présentes, faire le géocodage inversé
    try {
      if (captureData.coordinates) {
        geoData = await reverseGeocode(captureData.coordinates.lat, captureData.coordinates.lng);
      }
    } finally {
      setObsSaving(false);
    }

    const newDiscoveries = {
      ...discoveries,
      [selectedBird.number]: {
        ...discoveries[selectedBird.number],
        photos: [
          ...(discoveries[selectedBird.number]?.photos || []),
          {
            date: captureData.date,
            location: captureData.location,
            coordinates: captureData.coordinates,
            country: geoData.country,
            region: geoData.region,
            city: geoData.city,
            photo: captureData.photoPreview,
            sex: captureData.sex,
            note: captureData.note
          }
        ]
      }
    };

    setDiscoveries(newDiscoveries);
    saveDiscoveries(newDiscoveries, selectedBird.number);

    // Récapitulatif + partage, affiché par-dessus la fiche
    const addedPhotos = newDiscoveries[selectedBird.number].photos;
    pendingSavedRef.current = {
      bird: selectedBird,
      photo: addedPhotos[addedPhotos.length - 1],
      isNewSpecies: !discoveries[selectedBird.number],
      speciesCount: Object.keys(newDiscoveries).length,
      birdObsCount: addedPhotos.length
    };

    setCaptureData({
      photo: null,
      photoPreview: null,
      date: localISODate(),
      location: '',
      coordinates: null,
      sex: '',
      note: ''
    });
    goBack('detail');
  };

  const handleEditSave = async () => {
    if (!selectedBird || !captureData.photoPreview || editPhotoIndex === null || obsSaving) return;
    if (!birdPhotosComplete(selectedBird.number)) {
      showToast('⏳ Photos en cours de chargement, réessayez dans un instant', 'error');
      loadBirdPhotos(selectedBird.number);
      return;
    }
    setObsSaving(true);

    let geoData = { country: '', region: '', city: '' };

    // Si des coordonnées GPS sont présentes, faire le géocodage inversé
    try {
      if (captureData.coordinates) {
        geoData = await reverseGeocode(captureData.coordinates.lat, captureData.coordinates.lng);
      }
    } finally {
      setObsSaving(false);
    }

    const updatedPhotos = [...discoveries[selectedBird.number].photos];
    updatedPhotos[editPhotoIndex] = {
      date: captureData.date,
      location: captureData.location,
      coordinates: captureData.coordinates,
      country: geoData.country,
      region: geoData.region,
      city: geoData.city,
      photo: captureData.photoPreview,
      sex: captureData.sex,
      note: captureData.note
    };

    const newDiscoveries = {
      ...discoveries,
      [selectedBird.number]: {
        ...discoveries[selectedBird.number],
        photos: updatedPhotos
      }
    };

    setDiscoveries(newDiscoveries);
    saveDiscoveries(newDiscoveries, selectedBird.number);

    setCaptureData({
      photo: null,
      photoPreview: null,
      date: localISODate(),
      location: '',
      coordinates: null,
      sex: '',
      note: ''
    });
    setEditPhotoIndex(null);
    goBack('detail');
  };

  const handleDeletePhoto = async () => {
    if (!selectedBird || editPhotoIndex === null) return;
    if (!birdPhotosComplete(selectedBird.number)) {
      showToast('⏳ Photos en cours de chargement, réessayez dans un instant', 'error');
      loadBirdPhotos(selectedBird.number);
      return;
    }

    if (!(await appConfirm('Êtes-vous sûr de vouloir supprimer cette observation ?'))) return;

    const updatedPhotos = discoveries[selectedBird.number].photos.filter((_, idx) => idx !== editPhotoIndex);

    const newDiscoveries = {
      ...discoveries,
      [selectedBird.number]: {
        ...discoveries[selectedBird.number],
        photos: updatedPhotos
      }
    };

    setDiscoveries(newDiscoveries);
    saveDiscoveries(newDiscoveries, selectedBird.number);

    setCaptureData({
      photo: null,
      photoPreview: null,
      date: localISODate(),
      location: '',
      coordinates: null,
      sex: '',
      note: ''
    });
    setEditPhotoIndex(null);
    goBack('detail');
  };

  const getLocation = () => {
    if (!navigator.geolocation) {
      setGpsState({ status: 'error', message: "La géolocalisation n'est pas disponible sur cet appareil." });
      return;
    }
    setGpsState({ status: 'loading', message: '' });
    navigator.geolocation.getCurrentPosition(
      (position) => {
        // Mise à jour fonctionnelle : la réponse GPS peut arriver après
        // d'autres saisies (note, sexe...), qu'il ne faut pas écraser.
        setCaptureData(prev => ({
          ...prev,
          coordinates: {
            lat: position.coords.latitude,
            lng: position.coords.longitude
          }
        }));
        setGpsState({ status: 'idle', message: '' });
      },
      (error) => {
        console.log('Erreur GPS:', error);
        const message = error && error.code === 1
          ? "Accès à la position refusé. Autorisez-le dans les réglages du navigateur, ou choisissez sur la carte."
          : "Position introuvable pour l'instant. Réessayez ou choisissez sur la carte.";
        setGpsState({ status: 'error', message });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  // Nouveau brouillon quand on commence une observation pour un autre oiseau
  // (sinon la photo d'un oiseau précédent restait pré-remplie).
  const captureBirdRef = useRef(null);
  useEffect(() => {
    if (view !== 'capture' || !selectedBird) return;
    if (captureBirdRef.current !== selectedBird.number) {
      captureBirdRef.current = selectedBird.number;
      setCaptureData({
        photo: null,
        photoPreview: null,
        date: localISODate(),
        location: '',
        coordinates: null,
        sex: '',
        note: ''
      });
    }
  }, [view, selectedBird]);
  useEffect(() => { setGpsState({ status: 'idle', message: '' }); }, [view]);

  // Recherche insensible aux majuscules et aux accents (« mesange » trouve « Mésange »)
  const searchIndex = useMemo(
    () => birds.map(b => normalizeSearch(`${b.nom_francais} ${b.nom_scientifique}`)),
    [birds]
  );
  const filteredBirds = useMemo(() => {
    const q = normalizeSearch(searchTerm.trim());
    return birds.filter((bird, i) => {
      if (q && !searchIndex[i].includes(q)) return false;
      if (listFilter === 'seen') return !!discoveries[bird.number];
      if (listFilter === 'unseen') return !discoveries[bird.number];
      return true;
    });
  }, [birds, searchIndex, searchTerm, listFilter, discoveries]);

  // Rendu progressif de la liste (8 000+ espèces) : on affiche par tranches
  // au fil du défilement au lieu de tout monter d'un coup.
  const LIST_PAGE = 120;
  useEffect(() => { setListLimit(LIST_PAGE); }, [searchTerm, listFilter]);
  const listSentinelRef = useRef(null);
  useEffect(() => {
    const el = listSentinelRef.current;
    if (view !== 'list' || !el || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some(e => e.isIntersecting)) setListLimit(l => l + LIST_PAGE);
    }, { rootMargin: '800px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [view, listLimit, filteredBirds.length]);

  // Position de défilement : on la retrouve en revenant sur la liste,
  // et chaque autre écran s'ouvre en haut de page.
  const listScrollRef = useRef(0);
  useEffect(() => {
    const onScroll = () => {
      if (navRef.current.view === 'list') listScrollRef.current = window.scrollY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  React.useLayoutEffect(() => {
    // Le navigateur ne doit pas restaurer lui-même le défilement au retour :
    // les écrans sont rendus par l'app, c'est elle qui s'en charge.
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    const y = view === 'list' ? listScrollRef.current : 0;
    window.scrollTo(0, y);
    // Seconde passe une fois la mise en page stabilisée (polices, images)
    const raf = requestAnimationFrame(() => window.scrollTo(0, y));
    return () => cancelAnimationFrame(raf);
  }, [view]);

  // Fermer le menu ☰ en touchant ailleurs
  useEffect(() => {
    if (!showDropdownMenu) return;
    const close = (e) => {
      if (!e.target.closest || !e.target.closest('[data-dropdown-menu]')) setShowDropdownMenu(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [showDropdownMenu]);
  useEffect(() => { if (view !== 'list') setShowDropdownMenu(false); }, [view]);

  const discoveredCount = Object.keys(discoveries).length;
  const totalPhotos = Object.values(discoveries).reduce(
    (sum, bird) => sum + (bird.photos?.length || 0), 0
  );

  // ---------------------------------------------------------------------------
  // NAVIGATION ET BOUTON RETOUR
  // L'app change d'écran via `view` sans recharger la page. Chaque écran (et
  // chaque fenêtre : story, visionneuse photo, carte) reçoit une entrée dans
  // l'historique du navigateur : le bouton retour du téléphone / navigateur /
  // app Android revient à l'écran précédent au lieu de quitter Birdex.
  // ---------------------------------------------------------------------------
  const ROOT_VIEWS = ['list', 'auth'];
  const navRef = useRef({});
  navRef.current = { view, user, selectedBird, editPhotoIndex, sessionChecked };
  const navFromPopRef = useRef(false);    // changement de vue provoqué par popstate
  const pendingRootRef = useRef(null);    // vue racine à afficher après un retour multiple
  const ignorePopRef = useRef(false);     // popstate déclenché par nous-mêmes (fermeture de fenêtre)
  const overlayClosedByPopRef = useRef(false);
  const prevOverlayRef = useRef(false);

  const overlayOpen = !!imageViewer || !!activeStory || showMapPicker || !!savedSheet;
  const overlayOpenRef = useRef(false);
  overlayOpenRef.current = overlayOpen;
  const closeOverlaysRef = useRef(() => {});
  closeOverlaysRef.current = () => {
    setImageViewer(null);
    setShowMapPicker(false);
    if (savedSheet) closeSavedSheet();
    if (activeStory) {
      if (storyPreview) URL.revokeObjectURL(storyPreview);
      setStoryPreview(null);
      setActiveStory(null);
      setStoryBusy(false);
      setStoryHint(null);
      setStoryEditor(null);
    }
  };

  const historyDepth = () => {
    const st = window.history.state;
    return st && st.birdex ? (st.depth || 0) : 0;
  };

  // Vue réellement affichable (ex. après un rechargement, plus d'oiseau sélectionné)
  const sanitizeView = (v) => {
    const { user: u, selectedBird: bird, editPhotoIndex: idx, sessionChecked: checked } = navRef.current;
    const known = ['list', 'auth', 'detail', 'capture', 'edit', 'stats', 'gallery', 'map', 'share', 'settings', 'admin'];
    if (!known.includes(v)) v = 'list';
    if (!u) return checked ? 'auth' : 'list'; // session pas encore vérifiée : rester sur la liste
    if (v === 'auth') return 'list';
    if ((v === 'detail' || v === 'capture') && !bird) return 'list';
    if (v === 'edit' && (!bird || idx === null)) return bird ? 'detail' : 'list';
    if (v === 'admin' && !u.is_admin) return 'list';
    return v;
  };

  const showViewFromHistory = (v) => {
    if (v !== navRef.current.view) {
      navFromPopRef.current = true;
      setView(v);
    }
  };

  // Retour « logique » des boutons de l'app : revient dans l'historique si
  // possible (même effet que le bouton retour du téléphone), sinon va à `fallback`.
  const goBack = (fallback = 'list') => {
    if (historyDepth() > 0) window.history.back();
    else setView(fallback);
  };

  // Chaque changement d'écran -> entrée d'historique
  useEffect(() => {
    if (navFromPopRef.current) { navFromPopRef.current = false; return; }
    const st = window.history.state;
    const depth = historyDepth();
    if (ROOT_VIEWS.includes(view)) {
      if (depth > 0) {
        // Retour à l'accueil depuis un écran profond : on dépile tout
        pendingRootRef.current = view;
        window.history.go(-depth);
      } else {
        window.history.replaceState({ birdex: true, view, depth: 0 }, '');
      }
      return;
    }
    if (st && st.birdex && st.view === view && !st.overlay) return;
    window.history.pushState({ birdex: true, view, depth: depth + 1 }, '');
  }, [view]);

  // Ouverture / fermeture d'une fenêtre (story, visionneuse, carte de sélection)
  useEffect(() => {
    if (overlayOpen && !prevOverlayRef.current) {
      window.history.pushState({ birdex: true, view: navRef.current.view, depth: historyDepth() + 1, overlay: true }, '');
    } else if (!overlayOpen && prevOverlayRef.current) {
      if (overlayClosedByPopRef.current) {
        overlayClosedByPopRef.current = false;
      } else if (window.history.state && window.history.state.overlay) {
        ignorePopRef.current = true; // fermée par un bouton : retirer son entrée
        window.history.back();
      }
    }
    prevOverlayRef.current = overlayOpen;
  }, [overlayOpen]);

  // Bouton retour du téléphone / navigateur
  useEffect(() => {
    const onPop = (e) => {
      if (ignorePopRef.current) { ignorePopRef.current = false; return; }
      if (overlayOpenRef.current) {
        overlayClosedByPopRef.current = true;
        closeOverlaysRef.current();
        return;
      }
      if (pendingRootRef.current) {
        const root = sanitizeView(pendingRootRef.current);
        pendingRootRef.current = null;
        window.history.replaceState({ birdex: true, view: root, depth: 0 }, '');
        showViewFromHistory(root);
        return;
      }
      const st = e.state;
      const wanted = st && st.birdex ? st.view : 'list';
      const v = sanitizeView(wanted);
      if (v !== wanted && st && st.birdex) {
        window.history.replaceState({ ...st, view: v }, '');
      }
      showViewFromHistory(v);
    };
    window.addEventListener('popstate', onPop);
    // Utilisé par l'app Android (Capacitor) : true si Birdex a géré le retour
    window.birdexHandleBack = () => {
      if (overlayOpenRef.current || historyDepth() > 0) { window.history.back(); return true; }
      return false;
    };
    return () => {
      window.removeEventListener('popstate', onPop);
      delete window.birdexHandleBack;
    };
  }, []);

  const currentTheme = themes[theme];

  // Sélecteur de template + partage de story Instagram

  const StoryModal = () => {
    if (!activeStory) return null;

    const close = () => {
      if (storyPreview) URL.revokeObjectURL(storyPreview);
      setStoryPreview(null);
      setActiveStory(null);
      setStoryBusy(false);
      setStoryHint(null);
      setStoryEditor(null);
    };

    // Mettre à jour un champ de la config en cours d'édition (aperçu live)
    const updateEditorConfig = (key, value) => {
      setStoryEditor((prev) => prev ? { ...prev, config: { ...prev.config, [key]: value } } : prev);
    };

    // ÉDITEUR DE TEMPLATE PERSONNALISÉ
    if (storyEditor) {
      const cfg = storyEditor.config;
      return (
        <div className="fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-[9999] p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-800 rounded-none sm:rounded-2xl w-full h-full sm:h-auto sm:max-w-md sm:max-h-[92vh] overflow-hidden flex flex-col">
            <div className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-4 sm:p-6 rounded-none sm:rounded-t-2xl flex items-center justify-between flex-shrink-0">
              <div>
                <h3 className="font-bold text-lg">✏️ {storyEditor.id ? 'Modifier le template' : 'Créer un template'}</h3>
                <p className="text-sm text-white/80">Aperçu en direct</p>
              </div>
              <button
                onClick={() => setStoryEditor(null)}
                className="text-white/80 hover:text-white text-xl px-2"
                title="Retour au choix des designs"
              >
                ←
              </button>
            </div>
            <div className="p-4 sm:p-6 space-y-4 flex-1 min-h-0 overflow-y-auto overscroll-contain thin-scroll">
              {/* Aperçu live */}
              <div className="mx-auto w-48 aspect-[9/16] overflow-hidden rounded-xl border-4 border-gray-200 dark:border-slate-600 shadow-lg relative bg-gray-100">
                {storyPreview ? (
                  <img src={storyPreview} alt="Aperçu" className="w-full h-full object-cover" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="text-2xl animate-pulse">⏳</div>
                  </div>
                )}
              </div>

              {/* Nom du template */}
              <input
                type="text"
                value={storyEditor.name}
                onChange={(e) => setStoryEditor((prev) => ({ ...prev, name: e.target.value.slice(0, 40) }))}
                placeholder="Nom du template"
                className="w-full px-3 py-2 rounded-lg bg-gray-100 dark:bg-slate-700 text-gray-800 dark:text-white font-bold text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
              />

              {/* Disposition de la photo */}
              <div>
                <p className="font-bold text-xs mb-2 text-gray-700 dark:text-white">Disposition de la photo</p>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { id: 'top', label: '⬆️ Haut' },
                    { id: 'full', label: '🖼️ Plein' },
                    { id: 'circle', label: '⚪ Cercle' },
                    { id: 'card', label: '🃏 Carte' }
                  ].map((l) => (
                    <button
                      key={l.id}
                      onClick={() => updateEditorConfig('layout', l.id)}
                      className={`px-1 py-2 rounded-lg text-xs font-bold transition border-2 ${
                        cfg.layout === l.id
                          ? 'border-purple-500 bg-purple-50 dark:bg-purple-900 text-purple-700 dark:text-white'
                          : 'border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Fond */}
              <div>
                <p className="font-bold text-xs mb-2 text-gray-700 dark:text-white">Fond</p>
                <div className="flex items-center gap-2 mb-2">
                  <button
                    onClick={() => updateEditorConfig('bgStyle', 'gradient')}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold border-2 ${
                      cfg.bgStyle === 'gradient'
                        ? 'border-purple-500 bg-purple-50 dark:bg-purple-900 text-purple-700 dark:text-white'
                        : 'border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    🌈 Dégradé
                  </button>
                  <button
                    onClick={() => updateEditorConfig('bgStyle', 'solid')}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold border-2 ${
                      cfg.bgStyle === 'solid'
                        ? 'border-purple-500 bg-purple-50 dark:bg-purple-900 text-purple-700 dark:text-white'
                        : 'border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-300'
                    }`}
                  >
                    ▦️ Uni
                  </button>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                  <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-white font-bold">
                    {cfg.bgStyle === 'solid' ? 'Couleur' : 'Couleur 1'}
                    <input
                      type="color"
                      value={cfg.bgTop}
                      onChange={(e) => updateEditorConfig('bgTop', e.target.value)}
                      className="w-9 h-9 rounded cursor-pointer bg-transparent"
                    />
                  </label>
                  {cfg.bgStyle === 'gradient' && (
                    <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-white font-bold">
                      Couleur 2
                      <input
                        type="color"
                        value={cfg.bgBottom}
                        onChange={(e) => updateEditorConfig('bgBottom', e.target.value)}
                        className="w-9 h-9 rounded cursor-pointer bg-transparent"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Couleurs du texte */}
              <div>
                <p className="font-bold text-xs mb-2 text-gray-700 dark:text-white">Texte</p>
                <div className="flex items-center gap-3 flex-wrap">
                  <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-white font-bold">
                    Principal
                    <input
                      type="color"
                      value={cfg.textColor}
                      onChange={(e) => updateEditorConfig('textColor', e.target.value)}
                      className="w-9 h-9 rounded cursor-pointer bg-transparent"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-white font-bold">
                    Accent
                    <input
                      type="color"
                      value={cfg.accentColor}
                      onChange={(e) => updateEditorConfig('accentColor', e.target.value)}
                      className="w-9 h-9 rounded cursor-pointer bg-transparent"
                    />
                  </label>
                </div>
                <label className="block mt-3 text-xs text-gray-700 dark:text-white font-bold">
                  Taille du titre : {cfg.titleSize}px
                  <input
                    type="range"
                    min="48"
                    max="110"
                    value={cfg.titleSize}
                    onChange={(e) => updateEditorConfig('titleSize', parseInt(e.target.value, 10))}
                    className="w-full mt-1 accent-purple-500"
                  />
                </label>
              </div>

              {/* Éléments affichés */}
              <div>
                <p className="font-bold text-xs mb-2 text-gray-700 dark:text-white">Éléments affichés</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { key: 'showScientific', label: '🧪 Nom scientifique' },
                    { key: 'showUser', label: '🦅 Votre pseudo' },
                    { key: 'showDate', label: '📅 Date' },
                    { key: 'showBranding', label: '🌐 Badge Birdex' }
                  ].map((it) => (
                    <label
                      key={it.key}
                      className="flex items-center gap-2 px-2 py-2 rounded-lg bg-gray-100 dark:bg-slate-700 text-xs font-bold text-gray-700 dark:text-white cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={!!cfg[it.key]}
                        onChange={(e) => updateEditorConfig(it.key, e.target.checked)}
                        className="accent-purple-500"
                      />
                      {it.label}
                    </label>
                  ))}
                </div>
              </div>

              {/* Enregistrer / Annuler / Supprimer */}
              <div className="space-y-2 pt-1">
                <button
                  onClick={async () => {
                    setStoryBusy(true);
                    const ok = await saveCustomTemplate(storyEditor);
                    setStoryBusy(false);
                    if (ok) setStoryEditor(null);
                  }}
                  disabled={storyBusy}
                  className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-bold py-3 rounded-xl transition disabled:opacity-50"
                >
                  {storyBusy ? '⏳ Enregistrement...' : (storyEditor.id ? '💾 Mettre à jour' : '💾 Enregistrer')}
                </button>
                {storyEditor.id && (
                  <button
                    onClick={async () => {
                      setStoryBusy(true);
                      const ok = await deleteCustomTemplate(storyEditor.id);
                      setStoryBusy(false);
                      if (ok) setStoryEditor(null);
                    }}
                    disabled={storyBusy}
                    className="w-full bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300 font-bold py-2 rounded-xl text-sm"
                  >
                    🗑️ Supprimer ce template
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Ordre d'affichage des designs (les plus sobres d'abord) et aperçu miniature
    const DESIGN_ORDER = ['epure', 'carte', 'photo', 'classic', 'minimal', 'night'];
    const orderedTemplates = [...storyTemplates].sort(
      (a, b) => DESIGN_ORDER.indexOf(a.id) - DESIGN_ORDER.indexOf(b.id)
    );
    const DESIGN_SWATCH = {
      epure: { bg: 'bg-[#f6f4ef]', photo: 'absolute left-[12%] right-[12%] top-[14%] h-[52%]' },
      carte: { bg: 'bg-gradient-to-br from-red-600 to-red-900', photo: 'absolute left-[16%] right-[16%] top-[22%] h-[34%] ring-2 ring-amber-300 rounded-sm' },
      photo: { bg: 'bg-black', photo: 'absolute inset-0 h-full' },
      classic: { bg: 'bg-gradient-to-b from-red-500 to-violet-600', photo: 'absolute inset-x-0 top-0 h-[56%]' },
      minimal: { bg: 'bg-slate-50', photo: 'absolute left-[13%] right-[13%] top-[10%] h-[42%]' },
      night: { bg: 'bg-gradient-to-b from-slate-900 to-indigo-950', photo: 'absolute left-[22%] right-[22%] top-[14%] aspect-square rounded-full' }
    };
    const thumb = activeStory.photo.thumbnail || activeStory.photo.photo;
    const busyRun = async (fn) => {
      setStoryBusy(true);
      await fn(storyTemplate, activeStory.photo, activeStory.bird);
      setStoryBusy(false);
    };
    const tileCls = (selected) => `relative w-[4.5rem] aspect-[9/16] rounded-xl overflow-hidden transition ${selected
      ? 'ring-[3px] ring-offset-2 ring-offset-white dark:ring-offset-slate-800 ring-blue-500 scale-[1.03]'
      : 'ring-1 ring-black/10 dark:ring-white/15 opacity-90 hover:opacity-100'}`;

    return (
      // z-[9999] : passe au-dessus des panes Leaflet (z-index jusqu'à ~1000)
      <div className="fixed inset-0 bg-black/80 flex items-end sm:items-center justify-center z-[9999] sm:p-4" onClick={close}>
        {/* Plein écran sur téléphone, fenêtre centrée sur ordinateur */}
        <div
          className="bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 w-full h-[100dvh] sm:h-auto sm:max-h-[92vh] sm:max-w-md sm:rounded-3xl overflow-hidden flex flex-col"
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label="Partager"
        >
          {/* En-tête */}
          <div className="flex items-center justify-between gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 border-b border-black/5 dark:border-white/10 flex-shrink-0">
            <div className="min-w-0">
              <h3 className="font-bold text-lg leading-tight">Partager</h3>
              <p className="text-sm text-gray-500 dark:text-slate-400 truncate">{activeStory.bird.nom_francais}</p>
            </div>
            <button
              onClick={close}
              aria-label="Fermer"
              className="w-10 h-10 shrink-0 rounded-full bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 flex items-center justify-center text-lg"
            >
              ✕
            </button>
          </div>

          {/* Aperçu : prend la place disponible, sans faire défiler */}
          <div className="flex-1 min-h-0 flex items-center justify-center p-4 bg-gray-50 dark:bg-slate-900/40">
            <div className="h-full max-h-[52vh] sm:max-h-[420px] aspect-[9/16] rounded-2xl overflow-hidden shadow-xl ring-1 ring-black/10 bg-gray-200 dark:bg-slate-700 relative">
              {storyPreview ? (
                <img src={storyPreview} alt="Aperçu de l'image partagée" className="w-full h-full object-cover" />
              ) : (
                <div className="absolute inset-0 animate-pulse bg-gray-300 dark:bg-slate-600" />
              )}
            </div>
          </div>

          {/* Choix du design : une rangée de miniatures */}
          <div className="flex-shrink-0 pt-3">
            <p className="px-4 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">Design</p>
            <div className="flex gap-3 overflow-x-auto px-4 scroll-px-4 pt-3 pb-3 thin-scroll snap-x">
              {orderedTemplates.map((t) => {
                const sw = DESIGN_SWATCH[t.id] || { bg: 'bg-gray-300', photo: 'absolute inset-[15%]' };
                const selected = storyTemplate === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setStoryTemplate(t.id)}
                    aria-pressed={selected}
                    className="snap-start flex flex-col items-center gap-1.5 shrink-0"
                  >
                    <span className={`${tileCls(selected)} ${sw.bg}`}>
                      {thumb && (
                        <span className={`${sw.photo} overflow-hidden block`}>
                          <img src={thumb} alt="" className="w-full h-full object-cover" />
                        </span>
                      )}
                    </span>
                    <span className={`text-xs font-semibold ${selected ? 'text-blue-600 dark:text-blue-400' : 'text-gray-600 dark:text-slate-300'}`}>{t.name}</span>
                  </button>
                );
              })}
              {customTemplates.map((t) => {
                const selected = storyTemplate === t.id;
                return (
                  <div key={t.id} className="snap-start flex flex-col items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => setStoryTemplate(t.id)}
                      aria-pressed={selected}
                      className={`${tileCls(selected)} bg-gradient-to-br from-indigo-400 to-purple-500 flex items-center justify-center text-2xl`}
                    >
                      ⭐
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          setStoryEditor({ id: t.id, name: t.name, config: { ...defaultCustomConfig, ...(t.config || {}) } });
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="absolute bottom-1 right-1 w-6 h-6 rounded-full bg-white/90 text-xs flex items-center justify-center"
                        title="Modifier ce design"
                      >
                        ✏️
                      </span>
                    </button>
                    <span className={`text-xs font-semibold max-w-[4.5rem] truncate ${selected ? 'text-blue-600 dark:text-blue-400' : 'text-gray-600 dark:text-slate-300'}`}>{t.name}</span>
                  </div>
                );
              })}
              <button
                onClick={() => setStoryEditor({ id: null, name: 'Mon design', config: { ...defaultCustomConfig } })}
                className="snap-start flex flex-col items-center gap-1.5 shrink-0"
              >
                <span className="w-[4.5rem] aspect-[9/16] rounded-xl border-2 border-dashed border-gray-300 dark:border-slate-500 flex items-center justify-center text-2xl text-gray-400 dark:text-slate-400">＋</span>
                <span className="text-xs font-semibold text-gray-600 dark:text-slate-300">Créer</span>
              </button>
            </div>
          </div>

          {/* Actions, toujours visibles */}
          <div className="flex-shrink-0 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-black/5 dark:border-white/10">
            <div className="flex gap-2">
              <button
                onClick={() => busyRun(downloadStory)}
                disabled={storyBusy}
                aria-label="Télécharger l'image"
                title="Télécharger l'image"
                className="w-14 shrink-0 rounded-xl bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-xl transition disabled:opacity-50"
              >
                ⬇️
              </button>
              <button
                onClick={() => busyRun(shareStory)}
                disabled={storyBusy}
                className={`flex-1 py-3.5 rounded-xl font-bold text-base transition active:scale-[0.98] disabled:opacity-60 ${currentTheme.btnPrimary}`}
              >
                {storyBusy ? 'Préparation…' : '📤 Partager'}
              </button>
            </div>
            <p className={`text-xs text-center mt-2 ${storyHint ? 'text-amber-700 dark:text-amber-300 font-medium' : 'text-gray-500 dark:text-slate-400'}`}>
              {storyHint || 'Instagram, WhatsApp, Messages… ou ⬇️ pour enregistrer l’image.'}
            </p>
          </div>
        </div>
      </div>
    );
  };
  // Garde : seulement pour les vues qui affichent tout le compte (gallery/stats/map/capture/edit),
  // et uniquement pendant le chargement effectif (loadingPhotos). La vue détail charge par oiseau
  // (loadBirdPhotos) et n'est donc pas bloquée ici.
  const fullPhotoViews = ['gallery', 'stats', 'map', 'capture', 'edit'];
  if (user && fullPhotoViews.includes(view) && !photosLoaded && !photosError && loadingPhotos) {
    return (
      <div className={`min-h-screen ${currentTheme.bg} p-4 flex items-center justify-center`}>
        <div className="text-center">
          <div className="text-5xl mb-4">⏳</div>
          <p className={`${currentTheme.text}`}>Chargement de vos photos...</p>
        </div>
      </div>
    );
  }

  // Vue Authentification
  // ---------------------------------------------------------------------------
  // FORMULAIRE D'OBSERVATION (nouvelle observation et modification)
  // Un seul formulaire pour les deux écrans : mêmes champs, même ergonomie.
  // ---------------------------------------------------------------------------
  const resetCaptureData = () => setCaptureData({
    photo: null,
    photoPreview: null,
    date: localISODate(),
    location: '',
    coordinates: null,
    sex: '',
    note: ''
  });

  const renderObservationForm = (mode) => {
    const isEdit = mode === 'edit';
    const dark = theme === 'dark';
    const labelCls = `block text-xs font-bold uppercase tracking-wider mb-2 ${dark ? 'text-slate-300' : 'text-gray-500'}`;
    const fieldCls = `w-full px-3 py-3 border-2 rounded-xl focus:outline-none transition ${dark
      ? 'bg-slate-600 border-slate-500 text-slate-100 placeholder-slate-400 focus:border-indigo-400'
      : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400 focus:border-red-500'}`;
    const chipIdle = dark
      ? 'bg-slate-600 text-slate-100 border-slate-500 hover:bg-slate-500'
      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50';
    const today = localISODate();
    const yesterday = localISODate(new Date(Date.now() - 86400000));
    const coords = captureData.coordinates;
    const gpsLoading = gpsState.status === 'loading';

    const cancel = () => {
      goBack('detail');
      if (isEdit) {
        setEditPhotoIndex(null);
        resetCaptureData();
      }
    };
    const save = isEdit ? handleEditSave : handleCapture;

    const photoInput = (
      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
    );

    const sexOptions = [
      ['male', '♂ Mâle', 'bg-blue-500 text-white border-blue-600'],
      ['female', '♀ Femelle', 'bg-pink-500 text-white border-pink-600'],
      ['', '? Inconnu', 'bg-gray-500 text-white border-gray-600']
    ];

    return (
      <div className={`min-h-screen ${currentTheme.bg} p-4`}>
        <div className="max-w-2xl mx-auto">
          <div className={`${currentTheme.bgHeader} rounded-t-3xl p-6`}>
            <BackButton theme={currentTheme} onClick={cancel} />
            <h2 className={`text-2xl font-bold ${currentTheme.text}`}>
              {isEdit ? "Modifier l'observation" : 'Nouvelle observation'}
            </h2>
            <p className={currentTheme.textSecondary}>
              <span className="opacity-75 tabular-nums">#{selectedBird.number}</span> · {selectedBird.nom_francais}
            </p>
          </div>

          <div className={`${currentTheme.card} border-4 ${currentTheme.border} p-5 space-y-6`}>
            {/* Photo */}
            <section>
              <span className={labelCls}>Photo *</span>
              {captureData.photoPreview ? (
                <div className={`relative rounded-xl overflow-hidden ${dark ? 'bg-slate-800' : 'bg-gray-100'}`}>
                  <img
                    src={captureData.photoPreview}
                    alt={`Photo de ${selectedBird.nom_francais}`}
                    className="w-full max-h-80 object-contain"
                  />
                  <div className="absolute bottom-2 right-2 flex gap-2">
                    <label className="cursor-pointer bg-black/65 hover:bg-black/80 text-white text-sm font-bold px-3 py-2 rounded-full backdrop-blur-sm">
                      🔄 Changer
                      {photoInput}
                    </label>
                    {!isEdit && (
                      <button
                        type="button"
                        onClick={() => setCaptureData(prev => ({ ...prev, photo: null, photoPreview: null }))}
                        className="bg-black/65 hover:bg-black/80 text-white text-sm font-bold px-3 py-2 rounded-full backdrop-blur-sm"
                      >
                        ✖ Retirer
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <label className={`block cursor-pointer border-2 border-dashed rounded-xl px-6 py-10 text-center transition active:scale-[0.99] ${dark
                  ? 'border-slate-500 hover:bg-slate-600/50 text-slate-200'
                  : 'border-gray-300 hover:bg-gray-50 text-gray-700'}`}>
                  <span className="block text-5xl mb-3">📷</span>
                  <span className="block font-bold">Touchez pour prendre ou choisir une photo</span>
                  <span className={`block text-xs mt-1 ${dark ? 'text-slate-400' : 'text-gray-500'}`}>Appareil photo ou galerie</span>
                  {photoInput}
                </label>
              )}
            </section>

            {/* Date */}
            <section>
              <label htmlFor="obs-date" className={labelCls}>Date *</label>
              <div className="flex gap-2 mb-2">
                {[["Aujourd'hui", today], ['Hier', yesterday]].map(([label, value]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setCaptureData(prev => ({ ...prev, date: value }))}
                    aria-pressed={captureData.date === value}
                    className={`px-4 py-1.5 rounded-full border-2 text-sm font-bold transition ${captureData.date === value ? currentTheme.btnPrimary + ' border-transparent' : chipIdle}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                id="obs-date"
                type="date"
                max={today}
                value={captureData.date}
                onChange={(e) => setCaptureData(prev => ({ ...prev, date: e.target.value }))}
                className={fieldCls}
              />
            </section>

            {/* Lieu */}
            <section>
              <label htmlFor="obs-location" className={labelCls}>Lieu</label>
              <input
                id="obs-location"
                type="text"
                value={captureData.location}
                onChange={(e) => setCaptureData(prev => ({ ...prev, location: e.target.value }))}
                placeholder="Nom du lieu (ex : Forêt de Fontainebleau)"
                className={fieldCls}
              />
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button
                  type="button"
                  onClick={getLocation}
                  disabled={gpsLoading}
                  className="bg-blue-500 hover:bg-blue-600 text-white py-3 px-2 rounded-xl font-bold transition active:scale-[0.98] disabled:opacity-70 flex items-center justify-center gap-2 text-sm sm:text-base"
                >
                  {gpsLoading ? '⏳ Localisation…' : '📍 Ma position'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowMapPicker(true)}
                  className="bg-green-500 hover:bg-green-600 text-white py-3 px-2 rounded-xl font-bold transition active:scale-[0.98] flex items-center justify-center gap-2 text-sm sm:text-base"
                >
                  🗺️ Sur la carte
                </button>
              </div>
              {gpsState.status === 'error' && (
                <p role="alert" className={`text-sm mt-2 ${dark ? 'text-rose-300' : 'text-red-600'}`}>{gpsState.message}</p>
              )}
              {coords ? (
                <div className={`mt-2 flex items-center justify-between gap-2 text-sm rounded-xl px-3 py-2 border ${dark
                  ? 'bg-emerald-900/40 border-emerald-700 text-emerald-200'
                  : 'bg-green-50 border-green-200 text-green-800'}`}>
                  <span className="min-w-0">
                    <span className="font-bold">📍 Position enregistrée</span>{' '}
                    <span className="text-xs opacity-75 tabular-nums whitespace-nowrap">{coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCaptureData(prev => ({ ...prev, coordinates: null }))}
                    aria-label="Retirer la position"
                    title="Retirer la position"
                    className="w-8 h-8 shrink-0 flex items-center justify-center rounded-full hover:bg-black/10"
                  >
                    ✕
                  </button>
                </div>
              ) : gpsState.status !== 'error' && (
                <p className={`text-xs mt-2 ${dark ? 'text-slate-400' : 'text-gray-500'}`}>
                  La position place l'observation sur vos cartes.
                </p>
              )}
            </section>

            {showMapPicker && (
              <MapPicker
                initialCoords={captureData.coordinates}
                onLocationSelect={(c) => setCaptureData(prev => ({ ...prev, coordinates: c }))}
                onClose={() => setShowMapPicker(false)}
              />
            )}

            {/* Sexe */}
            <section>
              <span className={labelCls}>Sexe</span>
              <div role="radiogroup" aria-label="Sexe" className="grid grid-cols-3 gap-2">
                {sexOptions.map(([value, label, activeCls]) => (
                  <button
                    key={value || 'unknown'}
                    type="button"
                    role="radio"
                    aria-checked={captureData.sex === value}
                    onClick={() => setCaptureData(prev => ({ ...prev, sex: value }))}
                    className={`py-2.5 px-1 rounded-xl border-2 font-semibold whitespace-nowrap transition active:scale-[0.98] ${captureData.sex === value ? activeCls : chipIdle}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </section>

            {/* Note */}
            <section>
              <label htmlFor="obs-note" className={labelCls}>Note</label>
              <textarea
                id="obs-note"
                value={captureData.note}
                onChange={(e) => setCaptureData(prev => ({ ...prev, note: e.target.value }))}
                placeholder="Comportement, habitat, particularités..."
                className={`${fieldCls} resize-none`}
                rows="3"
              />
            </section>

            {isEdit && (
              <button
                type="button"
                onClick={handleDeletePhoto}
                className={`w-full py-3 rounded-xl font-bold border-2 transition ${dark
                  ? 'border-rose-500/60 text-rose-300 hover:bg-rose-500/10'
                  : 'border-red-300 text-red-600 hover:bg-red-50'}`}
              >
                🗑️ Supprimer cette observation
              </button>
            )}

            {/* Actions : restent visibles en bas de l'écran */}
            <div className={`sticky bottom-0 z-20 -mx-5 -mb-5 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t-2 ${currentTheme.border} ${currentTheme.card} shadow-[0_-4px_12px_rgba(0,0,0,0.08)]`}>
              {!captureData.photoPreview && (
                <p className={`text-xs text-center mb-2 ${dark ? 'text-slate-400' : 'text-gray-500'}`}>
                  Ajoutez une photo pour pouvoir enregistrer
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={cancel}
                  className={`flex-1 ${currentTheme.btnSecondary} py-3 rounded-xl font-bold transition`}
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={save}
                  disabled={!captureData.photoPreview || obsSaving}
                  className={`flex-[2] ${currentTheme.btnSuccess} py-3 rounded-xl font-bold transition active:scale-[0.98] disabled:bg-gray-300 disabled:text-white disabled:cursor-not-allowed`}
                >
                  {obsSaving ? 'Enregistrement…' : '✓ Enregistrer'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  if (view === 'auth') {
    return (
      <div className={`min-h-screen ${currentTheme.bg} p-4 flex items-center justify-center`}>
        <div className="max-w-md w-full">
          <div className={`${currentTheme.bgHeader} rounded-t-3xl p-6`}>
            <div className="flex items-center justify-center gap-3 mb-4">
              <PokedexLens />
              <div>
                <h1 className={`text-2xl font-black tracking-wider ${currentTheme.text}`}>BIRDEX</h1>
                <p className={`${currentTheme.textSecondary} text-sm`}>Version Naturaliste</p>
              </div>
            </div>

          </div>

          <div className={`${currentTheme.card} border-4 ${currentTheme.border} p-6`}>
            <div className="flex gap-2 mb-6">
              <button
                onClick={() => setAuthMode('login')}
                className={`flex-1 py-2 px-4 rounded font-bold transition ${
                  authMode === 'login'
                    ? currentTheme.btnPrimary
                    : currentTheme.btnSecondary
                }`}
              >
                Connexion
              </button>
              <button
                onClick={() => setAuthMode('register')}
                className={`flex-1 py-2 px-4 rounded font-bold transition ${
                  authMode === 'register'
                    ? currentTheme.btnPrimary
                    : currentTheme.btnSecondary
                }`}
              >
                Inscription
              </button>
            </div>

            {authError && (
              <div className="bg-red-100 border-2 border-red-400 text-red-700 p-3 rounded mb-4">
                {authError}
              </div>
            )}

            {authMode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className={`block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`}>Nom d'utilisateur</label>
                  <input
                    type="text"
                    name="username"
                    required
                    className={`w-full p-2.5 transition ${currentTheme.input}`}
                    placeholder="Votre nom d'utilisateur"
                  />
                </div>
                <div>
                  <label className={`block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`}>Mot de passe</label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      required
                      className={`w-full p-2.5 pr-10 transition ${currentTheme.input}`}
                      placeholder="Votre mot de passe"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                      title={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                    >
                      {showPassword ? '🙈' : '👁️'}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  className={`w-full ${currentTheme.btnPrimary} py-3 rounded-lg font-bold transition`}
                >
                  Se connecter
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-4">
                <div>
                  <label className={`block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`}>Nom d'utilisateur</label>
                  <input
                    type="text"
                    name="username"
                    required
                    minLength="3"
                    className={`w-full p-2.5 transition ${currentTheme.input}`}
                    placeholder="Minimum 3 caractères"
                  />
                </div>
                <div>
                  <label className={`block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`}>Mot de passe</label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      required
                      minLength="6"
                      className={`w-full p-2.5 pr-10 transition ${currentTheme.input}`}
                      placeholder="Minimum 6 caractères"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                      title={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                    >
                      {showPassword ? '🙈' : '👁️'}
                    </button>
                  </div>
                </div>
                <div>
                  <label className={`block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`}>Confirmer le mot de passe</label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      name="confirmPassword"
                      required
                      minLength="6"
                      className={`w-full p-2.5 pr-10 transition ${currentTheme.input}`}
                      placeholder="Retapez votre mot de passe"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700"
                      title={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                    >
                      {showPassword ? '🙈' : '👁️'}
                    </button>
                  </div>
                </div>
                <div>
                  <label className={`block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`}>Choisissez votre thème</label>
                  <ThemePicker value={theme} onChange={setTheme} />
                  <p className={`text-xs mt-2 ${theme === 'dark' ? 'text-slate-400' : 'text-gray-500'}`}>Modifiable à tout moment dans les paramètres.</p>
                </div>
                <button
                  type="submit"
                  className={`w-full ${currentTheme.btnSuccess} py-3 rounded-lg font-bold transition`}
                >
                  S'inscrire
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Vue Liste
  if (view === 'list') {
    return (
      <div className={`min-h-screen ${currentTheme.bg} p-4`}>
        <div className="max-w-2xl mx-auto">
          {/* En-tête Pokédex */}
          <div className={`${currentTheme.bgHeader} rounded-t-3xl p-6 relative`}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <PokedexLens />
                <div>
                  <h1 className={`text-2xl font-black tracking-wider ${currentTheme.text}`}>BIRDEX</h1>
                  <p className={`${currentTheme.textSecondary} text-sm`}>Version Naturaliste</p>
                  {user && (
                    <p className={`${currentTheme.accent} text-xs flex items-center gap-1`}>
                      <User size={12} /> {user.username}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <div className="flex gap-2">
                  <div className="w-3 h-3 bg-red-500 rounded-full ring-1 ring-black/20 shadow-[0_0_6px_rgba(239,68,68,0.9)]"></div>
                  <div className="w-3 h-3 bg-yellow-400 rounded-full ring-1 ring-black/20 shadow-[0_0_6px_rgba(250,204,21,0.9)]"></div>
                  <div className="w-3 h-3 bg-green-400 rounded-full ring-1 ring-black/20 shadow-[0_0_6px_rgba(74,222,128,0.9)]"></div>
                </div>
              </div>
            </div>

            
            {/* Statistiques rapides */}
            <div className={`mt-4 rounded-2xl p-3 flex justify-around ${currentTheme.statsBox}`}>
              <div className="text-center">
                <div className="text-2xl font-bold">{discoveredCount}</div>
                <div className="text-xs opacity-80">Découverts</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold">{birds.length}</div>
                <div className="text-xs opacity-80">Total</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold">{totalPhotos}</div>
                <div className="text-xs opacity-80">Photos</div>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <div className={`${currentTheme.bgNav} p-2 flex gap-2 relative z-30`}>
            <button
              onClick={() => setView('stats')}
              className={`flex-1 min-w-0 ${currentTheme.btnSecondary} ${currentTheme.navBtn} py-1.5 px-1 font-bold transition active:scale-95 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 text-xs sm:text-sm`}
            >
              <span className="text-xl sm:text-2xl leading-none">📊</span>
              <span className="text-[11px] sm:text-sm leading-tight">Stats</span>
            </button>
            <button
              onClick={() => setView('gallery')}
              className={`flex-1 min-w-0 ${currentTheme.btnSecondary} ${currentTheme.navBtn} py-1.5 px-1 font-bold transition active:scale-95 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 text-xs sm:text-sm`}
            >
              <span className="text-xl sm:text-2xl leading-none">🖼️</span>
              <span className="text-[11px] sm:text-sm leading-tight">Galerie</span>
            </button>
            <button
              onClick={() => setView('map')}
              className={`flex-1 min-w-0 ${currentTheme.btnSecondary} ${currentTheme.navBtn} py-1.5 px-1 font-bold transition active:scale-95 flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 text-xs sm:text-sm`}
            >
              <span className="text-xl sm:text-2xl leading-none">🗺️</span>
              <span className="text-[11px] sm:text-sm leading-tight">Carte</span>
            </button>

            {/* Menu déroulant */}
            <div className="relative flex-shrink-0" data-dropdown-menu>
              <button
                onClick={() => setShowDropdownMenu(!showDropdownMenu)}
                aria-label="Menu"
                aria-expanded={showDropdownMenu}
                className={`${currentTheme.btnSecondary} ${currentTheme.navBtn} h-full py-1.5 px-3 sm:px-4 font-bold transition active:scale-95 flex flex-col items-center justify-center gap-0.5`}
              >
                <span className="text-xl leading-none">☰</span>
                <span className="text-[11px] sm:text-sm leading-tight">Menu</span>
              </button>

              {showDropdownMenu && (
                <div className={`absolute right-0 top-12 ${theme === 'dark' ? 'bg-slate-700' : 'bg-white'} border-2 ${currentTheme.border} rounded-lg shadow-xl z-50 min-w-[180px]`}>
                  <a
                    href="/profiles"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`block w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-slate-100' : 'hover:bg-gray-100 text-gray-800'} transition font-bold border-b ${currentTheme.border}`}
                  >
                    🌍 Annuaire
                  </a>
                  <button
                    onClick={() => {
                      setView('share');
                      setShowDropdownMenu(false);
                    }}
                    className={`w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-slate-100' : 'hover:bg-gray-100 text-gray-800'} transition font-bold border-b ${currentTheme.border}`}
                  >
                    🔗 Partager
                  </button>
                  <button
                    onClick={() => {
                      setView('settings');
                      setShowDropdownMenu(false);
                    }}
                    className={`w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-slate-100' : 'hover:bg-gray-100 text-gray-800'} transition font-bold border-b ${currentTheme.border}`}
                  >
                    ⚙️ Paramètres
                  </button>
                  {user?.is_admin && (
                    <button
                      onClick={() => {
                        setView('admin');
                        setShowDropdownMenu(false);
                      }}
                      className={`w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-slate-100' : 'hover:bg-gray-100 text-gray-800'} transition font-bold border-b ${currentTheme.border}`}
                    >
                      👤 Admin
                    </button>
                  )}
                  {user && (
                    <button
                      onClick={() => {
                        setShowDropdownMenu(false);
                        handleLogout();
                      }}
                      className={`w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-rose-300' : 'hover:bg-red-50 text-red-600'} transition font-bold rounded-b-lg`}
                    >
                      🚪 Déconnexion
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Barre de recherche + filtres (reste visible pendant le défilement) */}
          <div className={`${currentTheme.card} p-3 border-4 ${currentTheme.border} sticky top-0 z-20`}>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={20} />
              <input
                type="search"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                placeholder="Rechercher un oiseau..."
                aria-label="Rechercher un oiseau"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                className={`w-full pl-10 pr-10 py-2 border-2 ${currentTheme.border} rounded-lg focus:outline-none focus:border-blue-500 [&::-webkit-search-cancel-button]:hidden ${
                  theme === 'dark' ? 'bg-gray-700 text-white' : 'bg-white text-gray-900'
                }`}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Effacer la recherche"
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-full text-gray-400 hover:text-gray-600 text-lg"
                >
                  ✕
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 mt-2">
              {[
                ['all', 'Tous', birds.length],
                ['seen', 'Vus', discoveredCount],
                ['unseen', 'Pas vus', Math.max(0, birds.length - discoveredCount)]
              ].map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setListFilter(key)}
                  aria-pressed={listFilter === key}
                  className={`flex-1 min-w-0 px-2 py-1.5 rounded-full text-xs sm:text-sm font-bold transition active:scale-95 ${
                    listFilter === key
                      ? currentTheme.btnPrimary
                      : theme === 'dark' ? 'bg-slate-600 text-slate-200' : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {label} <span className="opacity-75 font-normal tabular-nums">{count}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Liste des oiseaux */}
          <div className={`${currentTheme.card} border-4 border-t-0 ${currentTheme.border} rounded-b-3xl overflow-hidden`}>
            {filteredBirds.length === 0 && (
              <div className={`p-8 text-center ${theme === 'dark' ? 'text-slate-300' : 'text-gray-500'}`}>
                <div className="text-4xl mb-2">🔎</div>
                <p className="font-bold">Aucun oiseau trouvé</p>
                <p className="text-sm mt-1">
                  {listFilter === 'seen' && !searchTerm
                    ? "Vous n'avez encore découvert aucun oiseau."
                    : 'Essayez un autre nom ou un autre filtre.'}
                </p>
                {(searchTerm || listFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => { setSearchTerm(''); setListFilter('all'); }}
                    className={`mt-4 px-4 py-2 rounded-lg font-bold ${currentTheme.btnPrimary}`}
                  >
                    Tout afficher
                  </button>
                )}
              </div>
            )}
            {filteredBirds.slice(0, listLimit).map((bird, idx) => {
              const isDiscovered = discoveries[bird.number];
              const showRegionHeader = idx === 0 || bird.regionName !== filteredBirds[idx - 1].regionName;

              return (
                <React.Fragment key={bird.number}>
                  {/* En-tête de région */}
                  {showRegionHeader && (
                    <div className={`${currentTheme.sectionHeader} px-4 py-2 font-bold text-sm border-b ${currentTheme.border}`}>
                      🌍 {bird.regionName}
                    </div>
                  )}

                  {/* Oiseau */}
                  <div
                    onClick={() => {
                      setSelectedBird(bird);
                      setView('detail');
                    }}
                    className={`flex items-center p-4 border-b-2 ${currentTheme.border} cursor-pointer transition ${
                      currentTheme.listHover
                    } ${!isDiscovered ? 'opacity-50' : ''}`}
                  >
                    <div className={`w-[4.75rem] shrink-0 flex items-center gap-1.5 ${theme === 'dark' ? 'text-slate-400' : 'text-gray-500'} font-bold tabular-nums`}><Pokeball caught={isDiscovered} />#{bird.number}</div>
                    <div className="flex-1">
                      <div className={`font-bold ${!isDiscovered ? 'text-gray-400' : theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`}>
                        {bird.nom_francais}
                      </div>
                      <div className={`text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-gray-500'} italic`}>
                        {isDiscovered ? bird.nom_scientifique : '???'}
                      </div>
                    </div>
                    {isDiscovered && (
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <Camera size={16} />
                        {discoveries[bird.number].photos?.length || 0}
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            })}
            {filteredBirds.length > listLimit && (
              <div ref={listSentinelRef} className="p-4 text-center">
                <button
                  type="button"
                  onClick={() => setListLimit(l => l + LIST_PAGE)}
                  className={`text-sm font-bold ${theme === 'dark' ? 'text-slate-300' : 'text-gray-500'}`}
                >
                  Afficher plus ({filteredBirds.length - listLimit} restants)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Vue Statistiques
  if (view === 'stats') {
    // Calculer les statistiques géographiques
    const geoStats = {};
    let totalPhotosByGeo = 0;

    Object.entries(discoveries).forEach(([birdNumber, birdData]) => {
      if (birdData.photos) {
        birdData.photos.forEach((photo) => {
          if (photo.country && photo.region) {
            totalPhotosByGeo++;

            if (!geoStats[photo.country]) {
              geoStats[photo.country] = {
                count: 0,
                regions: {},
                species: new Set()
              };
            }

            geoStats[photo.country].count++;
            geoStats[photo.country].species.add(birdNumber);

            if (!geoStats[photo.country].regions[photo.region]) {
              geoStats[photo.country].regions[photo.region] = {
                count: 0,
                species: new Set()
              };
            }

            geoStats[photo.country].regions[photo.region].count++;
            geoStats[photo.country].regions[photo.region].species.add(birdNumber);
          }
        });
      }
    });

    // Obtenir la liste des pays et régions
    const countries = Object.keys(geoStats).sort();
    const regions = geoFilter.country && geoStats[geoFilter.country]
      ? Object.keys(geoStats[geoFilter.country].regions).sort()
      : [];

    return (
      <div className={`min-h-screen ${currentTheme.bg} p-4`}>
        <div className="max-w-2xl mx-auto">
          <div className={`${currentTheme.bgHeader} rounded-t-3xl p-6`}>
            <BackButton theme={currentTheme} onClick={() => goBack('list')} />
            <h2 className={`text-2xl font-bold ${currentTheme.text}`}>Statistiques</h2>
          </div>

          <div className={`${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-6`}>
            <div className={`${currentTheme.gradient} rounded-lg p-6 ${currentTheme.text}`}>
              <h3 className="text-lg font-bold mb-4">Progression</h3>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between mb-2">
                    <span>Oiseaux découverts</span>
                    <span className="font-bold">{discoveredCount} / {birds.length}</span>
                  </div>
                  <div className="w-full bg-white bg-opacity-30 rounded-full h-4">
                    <div
                      className="bg-yellow-400 h-4 rounded-full transition-all"
                      style={{ width: `${(discoveredCount / birds.length) * 100}%` }}
                    ></div>
                  </div>
                </div>
                <div className="text-center text-3xl font-bold">
                  {Math.round((discoveredCount / birds.length) * 100)}%
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-blue-100 rounded-lg p-4 text-center">
                <div className="text-3xl font-bold text-blue-600">{totalPhotos}</div>
                <div className="text-sm text-blue-800">Photos prises</div>
              </div>
              <div className="bg-green-100 rounded-lg p-4 text-center">
                <div className="text-3xl font-bold text-green-600">{discoveredCount}</div>
                <div className="text-sm text-green-800">Espèces trouvées</div>
              </div>
            </div>

            {/* Statistiques par région d'oiseaux */}
            <div className={`${currentTheme.gradient} rounded-lg p-4`}>
              <h4 className={`font-bold mb-3 flex items-center gap-2 ${currentTheme.text}`}>
                🗺️ Progression par région du monde
              </h4>
              <div className="space-y-2">
                {['France', 'Europe', 'Afrique', 'Asie', 'Proche-Orient', 'Amérique du Nord', 'Océanie'].map((regionName) => {
                  const regionBirds = birds.filter(b => b.regionName === regionName);
                  const regionDiscovered = regionBirds.filter(b => discoveries[b.number]);
                  const regionTotal = regionBirds.length;
                  const regionPercentage = regionTotal > 0 ? Math.round((regionDiscovered.length / regionTotal) * 100) : 0;

                  if (regionTotal === 0) return null;

                  return (
                    <div key={regionName} className="bg-white bg-opacity-20 p-3 rounded shadow">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-semibold text-white">{regionName}</span>
                        <span className="text-sm font-bold text-white text-opacity-90">
                          {regionDiscovered.length} / {regionTotal}
                        </span>
                      </div>
                      <div className="w-full bg-white bg-opacity-30 rounded-full h-3">
                        <div
                          className="bg-yellow-300 h-3 rounded-full transition-all"
                          style={{ width: `${regionPercentage}%` }}
                        ></div>
                      </div>
                      <div className="text-xs text-white text-opacity-80 mt-1 text-right">
                        {regionPercentage}% complété
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Statistiques géographiques */}
            {totalPhotosByGeo > 0 && (
              <div className="bg-purple-50 dark:bg-purple-900 rounded-lg p-4">
                <h4 className="font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white">
                  🌍 Statistiques géographiques
                </h4>

                {geoDisplayMode === 'all' && (
                  <div className="space-y-2">
                    {countries.map((country) => (
                      <div key={country} className="bg-white dark:bg-purple-800 p-3 rounded shadow">
                        <div className="flex items-center justify-between mb-1">
                          <span className={`font-semibold ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`}>{country}</span>
                          <span className="text-sm text-gray-600 dark:text-gray-300">
                            {geoStats[country].count} obs • {geoStats[country].species.size} esp.
                          </span>
                        </div>
                        <div className="text-xs text-gray-500 dark:text-gray-400">
                          {Object.keys(geoStats[country].regions).length} région(s)
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {geoDisplayMode === 'country' && geoFilter.country && (
                  <div className="space-y-2">
                    <div className="bg-white dark:bg-purple-800 p-3 rounded shadow mb-3">
                      <div className={`font-bold text-lg ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`}>{geoFilter.country}</div>
                      <div className="text-sm text-gray-600 dark:text-gray-300">
                        {geoStats[geoFilter.country].count} observations • {geoStats[geoFilter.country].species.size} espèces
                      </div>
                    </div>
                    {Object.entries(geoStats[geoFilter.country].regions).map(([region, data]) => (
                      <div key={region} className="bg-white dark:bg-purple-800 p-2 rounded shadow">
                        <div className="flex items-center justify-between">
                          <span className={`font-semibold text-sm ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`}>{region}</span>
                          <span className="text-xs text-gray-600 dark:text-gray-300">
                            {data.count} obs • {data.species.size} esp.
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {geoDisplayMode === 'region' && geoFilter.country && geoFilter.region && (
                  <div className="bg-white dark:bg-purple-800 p-3 rounded shadow">
                    <div className="font-bold">{geoFilter.region}, {geoFilter.country}</div>
                    <div className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                      {geoStats[geoFilter.country].regions[geoFilter.region].count} observations
                    </div>
                    <div className="text-sm text-gray-600 dark:text-gray-300">
                      {geoStats[geoFilter.country].regions[geoFilter.region].species.size} espèces différentes
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className={`${currentTheme.gradient} rounded-lg p-4`}>
              <h4 className={`font-bold mb-3 ${currentTheme.text}`}>Dernières découvertes</h4>
              <div className="space-y-2">
                {Object.entries(discoveries)
                  .slice(-5)
                  .reverse()
                  .map(([number, data]) => {
                    const bird = birds.find(b => b.number === number);
                    const lastPhoto = data.photos?.[data.photos.length - 1];
                    return (
                      <div key={number} className="flex items-center gap-3 bg-white bg-opacity-20 p-2 rounded">
                        <div className="text-sm text-white text-opacity-80">#{number}</div>
                        <div className="flex-1">
                          <div className="font-semibold text-sm text-white">{bird?.nom_francais}</div>
                          <div className="text-xs text-white text-opacity-70">
                            {lastPhoto?.date}
                            {lastPhoto?.country && ` • ${lastPhoto.region}, ${lastPhoto.country}`}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Vue Galerie (optimisée)
  if (view === 'gallery') {
    // Récupérer toutes les photos de tous les oiseaux découverts
    let allPhotos = [];
    Object.entries(discoveries).forEach(([birdNumber, birdData]) => {
      const bird = birds.find(b => b.number === birdNumber);
      if (bird && birdData.photos) {
        birdData.photos.forEach((photo, photoIdx) => {
          allPhotos.push({
            bird,
            photo,
            photoIdx,
            birdNumber
          });
        });
      }
    });

    // Filtrer selon les critères géographiques
    if (geoFilter.country) {
      allPhotos = allPhotos.filter(item => item.photo.country === geoFilter.country);
    }
    if (geoFilter.region) {
      allPhotos = allPhotos.filter(item => item.photo.region === geoFilter.region);
    }

    // Trier par date (plus récent en premier)
    allPhotos.sort((a, b) => new Date(b.photo.date) - new Date(a.photo.date));

    // Pagination
    const totalPages = Math.ceil(allPhotos.length / PHOTOS_PER_PAGE);
    const startIndex = (galleryPage - 1) * PHOTOS_PER_PAGE;
    const endIndex = startIndex + PHOTOS_PER_PAGE;
    const paginatedPhotos = allPhotos.slice(startIndex, endIndex);

    // Obtenir la liste des pays et régions uniques
    const allCountries = [...new Set(
      Object.values(discoveries).flatMap(d =>
        d.photos?.filter(p => p.country).map(p => p.country) || []
      )
    )].sort();

    const allRegions = geoFilter.country
      ? [...new Set(
          Object.values(discoveries).flatMap(d =>
            d.photos?.filter(p => p.country === geoFilter.country && p.region).map(p => p.region) || []
          )
        )].sort()
      : [];

    return (
      <>
      <div className={`min-h-screen ${currentTheme.bg} p-4`}>
        <div className="max-w-4xl mx-auto">
          <div className={`${currentTheme.bgHeader} rounded-t-3xl p-6`}>
            <BackButton theme={currentTheme} onClick={() => goBack('list')} />
            <h2 className={`text-2xl font-bold ${currentTheme.text}`}>Galerie Photos</h2>
            <p className={`${currentTheme.textSecondary} text-sm`}>{allPhotos.length} photo(s) {geoFilter.country ? `(filtrée${geoFilter.region ? ' par région' : ' par pays'})` : 'au total'}</p>
          </div>

          <div className={`${currentTheme.card} border-4 ${currentTheme.border} p-6`}>
            {/* Filtres géographiques */}
            {allCountries.length > 0 && (
              <div className="bg-blue-50 dark:bg-blue-900 rounded-lg p-4 mb-6">
                <h4 className="font-bold mb-3 text-gray-800 dark:text-white">🌍 Filtrer par localisation</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <select
                    value={geoFilter.country}
                    onChange={(e) => setGeoFilter({ country: e.target.value, region: '' })}
                    className="w-full p-2 border-2 border-blue-300 rounded"
                  >
                    <option value="">Tous les pays</option>
                    {allCountries.map((country) => (
                      <option key={country} value={country}>{country}</option>
                    ))}
                  </select>

                  {geoFilter.country && allRegions.length > 0 && (
                    <select
                      value={geoFilter.region}
                      onChange={(e) => setGeoFilter({ ...geoFilter, region: e.target.value })}
                      className="w-full p-2 border-2 border-blue-300 rounded"
                    >
                      <option value="">Toutes les régions</option>
                      {allRegions.map((region) => (
                        <option key={region} value={region}>{region}</option>
                      ))}
                    </select>
                  )}
                </div>

                {(geoFilter.country || geoFilter.region) && (
                  <button
                    onClick={() => setGeoFilter({ country: '', region: '' })}
                    className={`mt-3 ${currentTheme.btnSecondary} py-2 px-4 rounded font-bold text-sm`}
                  >
                    ✕ Réinitialiser les filtres
                  </button>
                )}
              </div>
            )}
            {allPhotos.length === 0 ? (
              <div className="text-center py-12">
                <Camera size={48} className="mx-auto mb-4 text-gray-400" />
                <p className="text-gray-500">Aucune photo pour le moment.</p>
                <p className="text-sm text-gray-400 mt-2">
                  Commencez à capturer des oiseaux pour remplir votre galerie !
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {paginatedPhotos.map((item, idx) => (
                    <div
                      key={`${item.birdNumber}-${item.photoIdx}`}
                      className="bg-gray-100 rounded-lg overflow-hidden hover:shadow-xl transition-shadow"
                    >
                      <div className="relative cursor-pointer h-48">
                        <LazyImage
                          src={item.photo.photo_url || item.photo.photo}
                          alt={item.bird.nom_francais}
                          className="w-full h-48"
                          onClick={() => setImageViewer({
                            src: item.photo.photo_url || item.photo.photo,
                            title: `${item.bird.nom_francais} - ${item.photo.date}`
                          })}
                        />
                      <div className="absolute top-2 left-2 bg-black bg-opacity-70 text-white px-2 py-1 rounded text-xs font-bold">
                        #{item.bird.number}
                      </div>
                      {item.photo.sex && (
                        <div className={`absolute top-2 right-2 px-2 py-1 rounded text-xs font-bold ${
                          item.photo.sex === 'male' ? 'bg-blue-500 text-white' :
                          item.photo.sex === 'female' ? 'bg-pink-500 text-white' :
                          'bg-gray-500 text-white'
                        }`}>
                          {item.photo.sex === 'male' ? '♂' : item.photo.sex === 'female' ? '♀' : '?'}
                        </div>
                      )}
                    </div>
                    <div
                      className="p-3 cursor-pointer hover:bg-gray-200 transition"
                      onClick={() => {
                        setSelectedBird(item.bird);
                        setView('detail');
                      }}
                    >
                      <div className="font-bold text-sm mb-1">{item.bird.nom_francais}</div>
                      <div className="text-xs text-gray-500 italic mb-2">{item.bird.nom_scientifique}</div>
                      <div className="flex items-center justify-between text-xs text-gray-600">
                        <span>{item.photo.date}</span>
                        {item.photo.coordinates && (
                          <span className="flex items-center gap-1">
                            <MapPin size={10} />
                            GPS
                          </span>
                        )}
                      </div>
                      {item.photo.country && (
                        <div className="text-xs text-gray-500 mt-1 truncate">
                          🌍 {item.photo.region}, {item.photo.country}
                        </div>
                      )}
                      {item.photo.location && (
                        <div className="text-xs text-gray-500 mt-1 truncate">
                          📍 {item.photo.location}
                        </div>
                      )}
                      {item.photo.note && (
                        <div className="text-xs text-gray-700 bg-yellow-50 p-2 rounded border border-yellow-200 mt-2 line-clamp-2">
                          {item.photo.note}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Contrôles de pagination */}
              {totalPages > 1 && (
                <div className="mt-8 flex justify-center items-center gap-2 flex-wrap">
                  <button
                    onClick={() => setGalleryPage(Math.max(1, galleryPage - 1))}
                    disabled={galleryPage === 1}
                    className={`px-4 py-2 rounded font-bold ${
                      galleryPage === 1
                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        : currentTheme.btnPrimary + ' hover:opacity-80'
                    }`}
                  >
                    ← Précédent
                  </button>

                  <div className="flex gap-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                      // Afficher seulement 5 pages autour de la page actuelle pour les grands nombres
                      if (
                        totalPages <= 7 ||
                        page === 1 ||
                        page === totalPages ||
                        (page >= galleryPage - 2 && page <= galleryPage + 2)
                      ) {
                        return (
                          <button
                            key={page}
                            onClick={() => setGalleryPage(page)}
                            className={`w-10 h-10 rounded font-bold ${
                              page === galleryPage
                                ? currentTheme.btnPrimary
                                : 'bg-gray-200 hover:bg-gray-300'
                            }`}
                          >
                            {page}
                          </button>
                        );
                      } else if (page === galleryPage - 3 || page === galleryPage + 3) {
                        return <span key={page} className="px-2">...</span>;
                      }
                      return null;
                    })}
                  </div>

                  <button
                    onClick={() => setGalleryPage(Math.min(totalPages, galleryPage + 1))}
                    disabled={galleryPage === totalPages}
                    className={`px-4 py-2 rounded font-bold ${
                      galleryPage === totalPages
                        ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        : currentTheme.btnPrimary + ' hover:opacity-80'
                    }`}
                  >
                    Suivant →
                  </button>

                  <div className="w-full text-center mt-2 text-sm text-gray-600">
                    Page {galleryPage} sur {totalPages} ({allPhotos.length} photo{allPhotos.length > 1 ? 's' : ''} au total)
                  </div>
                </div>
              )}
            </>
            )}
          </div>
        </div>
      </div>
      {/* ImageViewer modal par-dessus */}
      {imageViewer && (
        <div
          className="fixed inset-0 bg-black bg-opacity-95 flex items-center justify-center z-50 p-4"
          onClick={() => setImageViewer(null)}
        >
          <div className="relative max-w-7xl max-h-full" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setImageViewer(null)}
              className="absolute -top-12 right-0 text-white text-3xl hover:text-gray-300 font-bold"
            >
              ✕
            </button>
            <img
              src={imageViewer.src}
              alt={imageViewer.title}
              className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
            />
            <div className="text-white text-center mt-4 text-xl font-bold">
              {imageViewer.title}
            </div>
          </div>
        </div>
      )}
    </>
    );
  }

  // Vue Détail
  if (view === 'detail' && selectedBird) {
    const isDiscovered = discoveries[selectedBird.number];

    // Récupérer les observations avec coordonnées pour cet oiseau
    const birdObservations = [];
    if (isDiscovered && discoveries[selectedBird.number]?.photos) {
      discoveries[selectedBird.number].photos.forEach((photo, idx) => {
        if (photo.coordinates) {
          birdObservations.push({
            bird: selectedBird,
            photo,
            photoIdx: idx,
            birdNumber: selectedBird.number
          });
        }
      });
    }

    return (
      <>
      <div className={`min-h-screen ${currentTheme.bg} p-4`}>
        <div className="max-w-7xl mx-auto">
          <div className={`${currentTheme.bgHeader} rounded-t-3xl p-6`}>
            <BackButton theme={currentTheme} onClick={() => goBack('list')} />
          </div>

          {/* Layout Split Screen : Info à gauche, Carte à droite */}
          <div className={`grid grid-cols-1 ${isDiscovered && birdObservations.length > 0 ? 'lg:grid-cols-2' : ''} gap-0 ${currentTheme.card} border-4 ${currentTheme.border}`}>
            {/* Colonne Gauche : Informations de l'oiseau */}
            <div className={`${currentTheme.card} lg:border-r-4 ${currentTheme.border}`}>
            {/* En-tête */}
            <div className={`${currentTheme.gradient} ${currentTheme.gradientText} p-6`}>
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm opacity-80">#{selectedBird.number}</div>
                  <h2 className="text-2xl font-bold">
                    {selectedBird.nom_francais}
                  </h2>
                  <p className="text-sm italic opacity-90">
                    {isDiscovered ? selectedBird.nom_scientifique : '???'}
                  </p>
                </div>
                <div className={`px-4 py-2 rounded-full font-bold ${
                  isDiscovered ? 'bg-green-400' : 'bg-gray-400'
                }`}>
                  {isDiscovered ? 'DÉCOUVERT' : 'NON VU'}
                </div>
              </div>
            </div>

            {isDiscovered ? (
              <>
                {/* Informations */}
                <div className="p-6 space-y-4">
                  {/* Repères : régions, nombre d'observations, première observation */}
                  {(() => {
                    const dark = theme === 'dark';
                    const photos = discoveries[selectedBird.number].photos || [];
                    const dates = photos.map(p => p && p.date).filter(Boolean).sort();
                    const chip = `inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${dark ? 'bg-slate-600 text-slate-100' : 'bg-gray-100 text-gray-700'}`;
                    return (
                      <div className="flex flex-wrap gap-1.5">
                        <span className={chip}>📷 {photos.length} observation{photos.length > 1 ? 's' : ''}</span>
                        {dates[0] && <span className={chip}>🗓️ Depuis le {new Date(`${dates[0]}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
                        {(selectedBird.regions || []).length > 0 && (
                          <span className={chip}>🌍 {selectedBird.regions.slice(0, 2).join(' · ')}{selectedBird.regions.length > 2 ? '…' : ''}</span>
                        )}
                      </div>
                    );
                  })()}

                  {/* Mes observations (la plus récente en premier) */}
                  <div>
                    <h3 className={`font-bold mb-3 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>
                      Mes observations
                      <span className={`ml-2 text-sm font-semibold ${theme === 'dark' ? 'text-slate-400' : 'text-gray-500'}`}>
                        {discoveries[selectedBird.number].photos?.length || 0}
                      </span>
                    </h3>
                    <div className="grid grid-cols-1 gap-4">
                      {(discoveries[selectedBird.number].photos || [])
                        .map((photo, idx) => ({ photo, idx }))
                        .reverse()
                        .map(({ photo, idx }) => {
                          const dark = theme === 'dark';
                          const place = photo.city || photo.location || photo.region || '';
                          const src = photo.photo_url || photo.photo;
                          const sexLabel = photo.sex === 'male' ? '♂ Mâle' : photo.sex === 'female' ? '♀ Femelle' : null;
                          return (
                            <div
                              key={photo.id || idx}
                              className={`rounded-2xl overflow-hidden ${dark ? 'bg-slate-800 ring-1 ring-white/10' : 'bg-white ring-1 ring-black/[0.08] shadow-sm'}`}
                            >
                              <button
                                type="button"
                                className="relative block w-full"
                                onClick={() => setImageViewer({
                                  src,
                                  title: `${selectedBird.nom_francais} · ${formatLongDate(photo.date) || ''}`
                                })}
                                aria-label="Agrandir la photo"
                              >
                                <img src={src} alt={`Observation du ${formatLongDate(photo.date) || ''}`} className="w-full h-56 object-cover" />
                                {sexLabel && (
                                  <span className={`absolute top-2 right-2 px-2.5 py-1 rounded-full text-xs font-bold shadow ${
                                    photo.sex === 'male' ? 'bg-blue-500 text-white' : 'bg-pink-500 text-white'
                                  }`}>
                                    {sexLabel}
                                  </span>
                                )}
                              </button>
                              <div className="p-4">
                                <div className={`font-bold ${dark ? 'text-slate-100' : 'text-gray-900'}`}>
                                  {formatLongDate(photo.date) || 'Date inconnue'}
                                </div>
                                {place && (
                                  <div className={`text-sm mt-0.5 truncate ${dark ? 'text-slate-400' : 'text-gray-500'}`}>📍 {place}</div>
                                )}
                                {photo.note && (
                                  <p className={`text-sm italic mt-3 pl-3 border-l-2 ${dark ? 'text-slate-300 border-slate-500' : 'text-gray-700 border-gray-300'}`}>
                                    {photo.note}
                                  </p>
                                )}
                                <div className="grid grid-cols-2 gap-2 mt-4">
                                  <button
                                    onClick={() => {
                                      setEditPhotoIndex(idx);
                                      setCaptureData({
                                        photo: photo.photo,
                                        photoPreview: photo.photo,
                                        date: photo.date,
                                        location: photo.location || '',
                                        coordinates: photo.coordinates || null,
                                        sex: photo.sex || '',
                                        note: photo.note || ''
                                      });
                                      setView('edit');
                                    }}
                                    className={`py-2.5 rounded-xl text-sm font-bold transition active:scale-[0.98] ${dark ? 'bg-slate-700 text-slate-100 hover:bg-slate-600' : 'bg-gray-100 text-gray-800 hover:bg-gray-200'}`}
                                  >
                                    ✏️ Modifier
                                  </button>
                                  <button
                                    onClick={() => {
                                      setStoryTemplate('epure');
                                      setActiveStory({ photo, bird: selectedBird });
                                    }}
                                    className={`py-2.5 rounded-xl text-sm font-bold transition active:scale-[0.98] ${currentTheme.btnPrimary}`}
                                  >
                                    📤 Partager
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>

                  {/* Description personnalisée */}
                  <div className={`rounded-2xl p-4 ${theme === 'dark' ? 'bg-slate-800 ring-1 ring-white/10' : 'bg-amber-50 ring-1 ring-amber-200'}`}>
                    <h3 className={`font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`}>📝 Mes notes sur cette espèce</h3>
                    <textarea
                      value={discoveries[selectedBird.number]?.description || ''}
                      onChange={(e) => {
                        const text = e.target.value;
                        setDiscoveries(prev => ({
                          ...prev,
                          [selectedBird.number]: {
                            ...prev[selectedBird.number],
                            description: text
                          }
                        }));
                        // Envoi différé de la description seule (pas des photos)
                        saveDescription(selectedBird.number, text);
                      }}
                      onBlur={(e) => saveDescription(selectedBird.number, e.target.value, true)}
                      placeholder="Comportement, habitat, où le revoir…"
                      className={`w-full p-3 rounded-xl resize-none focus:outline-none border-2 ${theme === 'dark' ? 'bg-slate-700 border-slate-600 text-slate-100 placeholder-slate-400 focus:border-indigo-400' : 'bg-white border-amber-200 text-gray-900 focus:border-amber-400'}`}
                      rows="3"
                    />
                  </div>

                </div>

                {/* Bouton capture : reste accessible en bas de l'écran */}
                <div className={`sticky bottom-0 z-20 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t-2 ${currentTheme.border} ${currentTheme.card} shadow-[0_-4px_12px_rgba(0,0,0,0.08)]`}>
                  <button
                    onClick={() => setView('capture')}
                    className={`w-full ${currentTheme.btnSuccess} py-3 rounded-lg font-bold transition active:scale-[0.98] flex items-center justify-center gap-2`}
                  >
                    <Camera size={20} />
                    Nouvelle observation
                  </button>
                </div>
              </>
            ) : (
              <div className="p-12 text-center">
                <div className="text-6xl mb-4">❓</div>
                <p className="text-gray-500">
                  Cet oiseau n'a pas encore été découvert.
                  <br />
                  Capturez-le pour débloquer ses informations !
                </p>
                <button
                  onClick={() => setView('capture')}
                  className={`mt-6 ${currentTheme.btnPrimary} py-3 px-6 rounded-lg font-bold transition`}
                >
                  Première capture
                </button>
              </div>
            )}
            </div>

            {/* Colonne Droite : Minimap (seulement s'il y a des observations géolocalisées) */}
            {isDiscovered && birdObservations.length > 0 && (
            <div className={currentTheme.card}>
              <div className={`${currentTheme.gradient} ${currentTheme.gradientText} p-4`}>
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <MapIcon size={20} /> Carte des observations
                </h3>
                <p className={`text-sm ${currentTheme.textSecondary}`}>{birdObservations.length} observation(s) géolocalisée(s)</p>
              </div>

              {birdObservations.length > 0 ? (
                <div className="h-[360px] lg:h-[600px] w-full overflow-hidden">
                  <LeafletMap
                    observations={birdObservations}
                    onMarkerClick={(obs) => {
                      // Optionnel: faire défiler vers la photo correspondante
                      console.log('Marker clicked:', obs);
                    }}
                  />
                </div>
              ) : (
                <div className="p-8 text-center flex flex-col items-center justify-center lg:min-h-[600px]">
                  <MapPin size={48} className="mb-4 text-gray-400" />
                  <p className="text-gray-500">
                    Aucune observation géolocalisée pour cet oiseau.
                  </p>
                  <p className="text-sm text-gray-400 mt-2">
                    Utilisez le bouton GPS lors de vos captures !
                  </p>
                </div>
              )}
            </div>
            )}
          </div>
        </div>
      </div>
      {/* ImageViewer modal par-dessus */}
      {imageViewer && (
        <div
          className="fixed inset-0 bg-black bg-opacity-95 flex items-center justify-center z-50 p-4"
          onClick={() => setImageViewer(null)}
        >
          <div className="relative max-w-7xl max-h-full" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setImageViewer(null)}
              className="absolute -top-12 right-0 text-white text-3xl hover:text-gray-300 font-bold"
            >
              ✕
            </button>
            <img
              src={imageViewer.src}
              alt={imageViewer.title}
              className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
            />
            <div className="text-white text-center mt-4 text-xl font-bold">
              {imageViewer.title}
            </div>
          </div>
        </div>
      )}
      <StoryModal />
      <SavedSheet />
    </>
    );
  }

  // Vue Capture
  if (view === 'capture' && selectedBird) {
    return renderObservationForm('capture');
  }

  // Vue Édition
  if (view === 'edit' && selectedBird && editPhotoIndex !== null) {
    return renderObservationForm('edit');
  }

  // Vue Minimap Globale
  if (view === 'map') {
    // Récupérer toutes les observations avec coordonnées
    const allObservations = [];
    Object.entries(discoveries).forEach(([birdNumber, birdData]) => {
      const bird = birds.find(b => b.number === birdNumber);
      if (bird && birdData.photos) {
        birdData.photos.forEach((photo, photoIdx) => {
          if (photo.coordinates) {
            allObservations.push({
              bird,
              photo,
              photoIdx,
              birdNumber
            });
          }
        });
      }
    });

    return (
      <div className={`min-h-screen ${currentTheme.bg} p-4`}>
        <div className="max-w-2xl mx-auto">
          <div className={`${currentTheme.bgHeader} rounded-t-3xl p-6`}>
            <BackButton theme={currentTheme} onClick={() => goBack('list')} />
            <h2 className={`text-2xl font-bold ${currentTheme.text}`}>Minimap des Observations</h2>
            <p className={`${currentTheme.textSecondary} text-sm`}>{allObservations.length} observation(s) géolocalisée(s)</p>
          </div>

          <div className={`${currentTheme.card} border-4 ${currentTheme.border}`}>
            {allObservations.length === 0 ? (
              <div className="text-center py-12">
                <MapPin size={48} className="mx-auto mb-4 text-gray-400" />
                <p className="text-gray-500">Aucune observation géolocalisée pour le moment.</p>
                <p className="text-sm text-gray-400 mt-2">
                  Utilisez le bouton GPS lors de vos captures pour les voir apparaître ici !
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Carte Leaflet */}
                <div style={{ height: '500px' }}>
                  <LeafletMap
                    observations={allObservations}
                    onMarkerClick={(obs) => {
                      setSelectedBird(obs.bird);
                      setView('detail');
                    }}
                  />
                </div>

                {/* Liste des observations */}
                <div className="p-6">
                  <h3 className={`font-bold mb-3 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>Liste des observations</h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {allObservations.map((obs, idx) => (
                      <div
                        key={idx}
                        onClick={() => {
                          setSelectedBird(obs.bird);
                          setView('detail');
                        }}
                        className="flex items-center gap-3 bg-gray-50 p-3 rounded-lg cursor-pointer hover:bg-blue-50 transition"
                      >
                        <MapPin size={20} className="text-red-500" />
                        <div className="flex-1">
                          <div className="font-semibold text-sm">{obs.bird.nom_francais}</div>
                          <div className="text-xs text-gray-500">
                            {obs.photo.date} - {obs.photo.location || 'Localisation inconnue'}
                          </div>
                          <div className="text-xs text-gray-400">
                            📍 {obs.photo.coordinates.lat.toFixed(4)}, {obs.photo.coordinates.lng.toFixed(4)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Vue Partage
  if (view === 'share') {
    const regenerateToken = async () => {
      if (!(await appConfirm('Voulez-vous vraiment régénérer votre lien de partage ? L\'ancien lien ne fonctionnera plus.'))) return;

      try {
        const response = await fetch('/api/share/regenerate', { method: 'POST', credentials: 'same-origin' });
        const data = await response.json();
        setShareToken(data.share_token);
      } catch (error) {
        console.error('Erreur régénération token:', error);
      }
    };

    const copyToClipboard = () => {
      const shareUrl = `${window.location.origin}/share/${shareToken}`;
      navigator.clipboard.writeText(shareUrl).then(() => {
        showToast('Lien copié dans le presse-papier !', 'info');
      });
    };

    const shareUrl = shareToken ? `${window.location.origin}/share/${shareToken}` : '';

    return (
      <div className={`min-h-screen ${currentTheme.bg} p-4`}>
        <div className="max-w-2xl mx-auto">
          <div className={`${currentTheme.bgHeader} rounded-t-3xl p-6`}>
            <BackButton theme={currentTheme} onClick={() => goBack('list')} />
            <h2 className={`text-2xl font-bold ${currentTheme.text}`}>Partager mon profil</h2>
            <p className={`${currentTheme.textSecondary} text-sm`}>Partagez vos découvertes avec vos amis</p>
          </div>

          <div className={`${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-6`}>
            <div className="bg-blue-50 dark:bg-blue-900 p-4 rounded-lg border-2 border-blue-200 dark:border-blue-700">
              <h3 className="font-bold mb-2 flex items-center gap-2 text-gray-800 dark:text-white">
                🔒 Partage sécurisé
              </h3>
              <p className="text-sm text-gray-700 dark:text-gray-300">
                Votre lien de partage est unique et sécurisé. Les personnes qui visitent votre profil pourront voir vos découvertes en <strong>lecture seule</strong>.
              </p>
            </div>

            {/* Options de partage */}
            <div className="bg-green-50 dark:bg-green-900 p-4 rounded-lg border-2 border-green-200 dark:border-green-700">
              <h3 className="font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white">
                ⚙️ Options d'affichage
              </h3>
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showMap}
                  onChange={async (e) => {
                    const newValue = e.target.checked;
                    setShowMap(newValue);
                    try {
                      await fetch('/api/share/show-map', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'same-origin',
                        body: JSON.stringify({ show_map: newValue })
                      });
                    } catch (error) {
                      console.error('Erreur mise à jour show_map:', error);
                      setShowMap(!newValue); // Rollback en cas d'erreur
                    }
                  }}
                  className="w-5 h-5 accent-green-600"
                />
                <span className="text-sm text-gray-700 dark:text-gray-300">
                  <strong>Afficher la carte 🗺️</strong> sur mon profil public
                  <p className="text-xs opacity-75 mt-1">La carte affiche toutes vos photos avec coordonnées GPS</p>
                </span>
              </label>
            </div>

            {shareToken && (
              <>
                <div>
                  <label className={`block font-bold mb-2 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>Votre lien de partage</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={shareUrl}
                      readOnly
                      className={`flex-1 p-2 border-2 rounded font-mono text-sm ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-white' : 'bg-gray-50 border-gray-300 text-gray-900'}`}
                    />
                    <button
                      onClick={copyToClipboard}
                      className={`${currentTheme.btnPrimary} px-4 rounded font-bold`}
                    >
                      📋 Copier
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={regenerateToken}
                    className={`flex-1 ${currentTheme.btnDanger} py-3 rounded-lg font-bold`}
                  >
                    🔄 Régénérer le lien
                  </button>
                  <a
                    href={shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex-1 ${currentTheme.btnSuccess} py-3 rounded-lg font-bold text-center`}
                  >
                    👁️ Prévisualiser
                  </a>
                </div>
              </>
            )}

            <div className="bg-yellow-50 dark:bg-yellow-900 p-4 rounded-lg border-2 border-yellow-200 dark:border-yellow-700">
              <h3 className="font-bold mb-2 text-gray-800 dark:text-white">💡 Astuce</h3>
              <p className="text-sm text-gray-700 dark:text-gray-300">
                Si vous souhaitez révoquer l'accès à votre profil, régénérez simplement votre lien de partage. L'ancien lien cessera de fonctionner immédiatement.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Vue Paramètres
  if (view === 'settings') {
    return (
      <div className={`min-h-screen ${currentTheme.bg} p-4`}>
        <div className="max-w-2xl mx-auto">
          <div className={`${currentTheme.bgHeader} rounded-t-3xl p-6`}>
            <BackButton theme={currentTheme} onClick={() => goBack('list')} />
            <h2 className={`text-2xl font-bold ${currentTheme.text}`}>⚙️ Paramètres</h2>
            <p className={`${currentTheme.textSecondary} text-sm`}>Personnalisez votre expérience</p>
          </div>

          <div className={`${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-6`}>
            {/* Thème */}
            <div className="bg-blue-50 dark:bg-blue-900 rounded-lg p-4">
              <h3 className="font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white">
                🎨 Thème d'affichage
              </h3>
              <p className="text-sm text-gray-700 dark:text-gray-300 mb-3">
                Choisissez le thème visuel de l'application
              </p>
              <ThemePicker value={theme} onChange={updateTheme} />
            </div>

            {/* Photo de profil */}
            <div className="bg-purple-50 dark:bg-purple-900 rounded-lg p-4">
              <h3 className="font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white">
                🖼️ Photo de profil
              </h3>
              <p className="text-sm text-gray-700 dark:text-gray-300 mb-3">
                Importez une image ou choisissez une de vos photos de découverte comme photo de profil. Elle apparaît sur votre profil public et dans l'annuaire.
              </p>
              <div className="flex items-center gap-4 mb-3">
                <div className="w-20 h-20 rounded-full overflow-hidden border-4 border-white shadow-lg bg-blue-400 flex items-center justify-center text-4xl flex-shrink-0">
                  {profilePhoto ? (
                    <img src={profilePhoto} alt="Photo de profil" className="w-full h-full object-cover" />
                  ) : (
                    '🦅'
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <label className="cursor-pointer">
                    <span className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm px-4 py-2 rounded-lg transition inline-block">
                      📤 Importer une image
                    </span>
                    <input type="file" accept="image/*" className="hidden" onChange={uploadProfilePhoto} />
                  </label>
                  <button
                    onClick={() => {
                      const next = !showProfilePhotoPicker;
                      setShowProfilePhotoPicker(next);
                      if (next) loadPickerPhotos();
                    }}
                    className="bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm px-4 py-2 rounded-lg transition"
                  >
                    {profilePhoto ? '📷 Changer (mes photos)' : '📷 Choisir parmi mes photos'}
                  </button>
                  {profilePhoto && (
                    <button
                      onClick={clearProfilePhoto}
                      className="bg-red-500 hover:bg-red-600 text-white font-bold text-sm px-4 py-2 rounded-lg transition"
                    >
                      🗑️ Retirer
                    </button>
                  )}
                </div>
              </div>

              {showProfilePhotoPicker && (
                <div className="bg-white dark:bg-slate-700 rounded-lg border-2 border-purple-200 dark:border-purple-700 p-3 max-h-64 overflow-y-auto">
                  {pickerPhotos === null ? (
                    <div className="flex items-center justify-center py-8">
                      <div className="text-2xl animate-pulse">⏳</div>
                    </div>
                  ) : pickerPhotos.length === 0 ? (
                    <p className="text-sm text-gray-500 text-center py-6">Ajoutez d'abord des photos à vos découvertes.</p>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {pickerPhotos.map((photo) => (
                        <button
                          key={photo.id}
                          onClick={() => selectProfilePhoto(photo)}
                          className="relative rounded-lg overflow-hidden aspect-square group"
                          title="Choisir comme photo de profil"
                        >
                          <LazyImage src={photo.thumbnail} alt="Option photo de profil" className="w-full h-full" />
                          <div className="absolute inset-0 bg-black opacity-0 group-hover:opacity-40 transition flex items-center justify-center text-white font-bold text-xs">
                            Choisir
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Visites du profil public */}
            <div className="bg-green-50 dark:bg-green-900 rounded-lg p-4">
              <h3 className="font-bold mb-2 flex items-center gap-2 text-gray-800 dark:text-white">
                👁️ Visites de mon profil public
              </h3>
              <div className="flex items-center gap-4">
                <div className="text-3xl font-bold text-green-600">{visitCount}</div>
                <p className="text-sm text-gray-700 dark:text-gray-300">
                  visite{visitCount > 1 ? 's' : ''} au total sur votre profil public
                </p>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                Le compteur s'incrémente à chaque fois que quelqu'un consulte votre profil public via votre lien de partage.
              </p>
            </div>

            {/* Visibilité dans l'annuaire */}
            <div className="bg-blue-50 dark:bg-blue-900 rounded-lg p-4">
              <h3 className="font-bold mb-2 flex items-center gap-2 text-gray-800 dark:text-white">
                🌍 Annuaire public
              </h3>
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={profileListed}
                  onChange={(e) => updateProfileListed(e.target.checked)}
                  className="w-5 h-5 accent-blue-600"
                />
                <span className="text-sm text-gray-700 dark:text-gray-300">
                  <strong>Apparaître</strong> dans l'annuaire des naturalistes
                </span>
              </label>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                Votre profil restera accessible via votre lien de partage même si vous le masquez de l'annuaire.
              </p>
              <a href="/profiles" target="_blank" rel="noopener noreferrer"
                 className="inline-block mt-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm px-4 py-2 rounded-lg transition">
                🌍 Voir l'annuaire
              </a>
            </div>

            {/* Informations */}
            <div className="bg-gray-100 dark:bg-gray-700 rounded-lg p-4">
              <h3 className="font-bold mb-2 text-gray-800 dark:text-white">ℹ️ Informations</h3>
              <div className="text-sm text-gray-700 dark:text-gray-300 space-y-1">
                <p>• Le thème est sauvegardé automatiquement</p>
                <p>• Les oiseaux sont organisés par région (France, Europe, Afrique, etc.)</p>
                <p>• La numérotation est unique et continue sur toute la liste</p>
              </div>
            </div>

            {/* Contacter l'administrateur */}
            <div className="bg-blue-50 dark:bg-blue-900 rounded-lg p-4">
              <h3 className="font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white">
                📧 Contacter l'administrateur
              </h3>
              <p className="text-sm text-gray-700 dark:text-gray-300 mb-3">
                Besoin d'aide ? Mot de passe oublié ? Envoyez un message à l'admin.
              </p>
              <form onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.target);
                const subject = formData.get('subject');
                const message = formData.get('message');

                try {
                  const response = await fetch('/api/messages/send', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    body: JSON.stringify({ subject, message })
                  });

                  const data = await response.json();

                  if (response.ok) {
                    showToast('✅ ' + data.message, 'error');
                    e.target.reset();
                  } else {
                    showToast('❌ ' + data.error, 'error');
                  }
                } catch (error) {
                  console.error('Erreur:', error);
                  showToast('❌ Erreur lors de l\'envoi du message', 'error');
                }
              }} className="space-y-3">
                <div>
                  <label className={`block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`}>
                    Sujet (3-100 caractères)
                  </label>
                  <input
                    type="text"
                    name="subject"
                    required
                    minLength="3"
                    maxLength="100"
                    placeholder="Ex: Mot de passe oublié"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className={`block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`}>
                    Message (10-1000 caractères)
                  </label>
                  <textarea
                    name="message"
                    required
                    minLength="10"
                    maxLength="1000"
                    rows="4"
                    placeholder="Décrivez votre demande..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 resize-none"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg transition"
                >
                  📨 Envoyer le message
                </button>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  ⚠️ Limite : 3 messages par heure
                </p>
              </form>
            </div>

            {/* Changer le mot de passe */}
            <div className="bg-green-50 dark:bg-green-900 rounded-lg p-4">
              <h3 className="font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white">
                🔒 Changer le mot de passe
              </h3>
              <form onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.target);
                const currentPassword = formData.get('current_password');
                const newPassword = formData.get('new_password');
                const confirmPassword = formData.get('confirm_password');

                if (newPassword !== confirmPassword) {
                  showToast('Les nouveaux mots de passe ne correspondent pas', 'info');
                  return;
                }

                if (newPassword.length < 6) {
                  showToast('Le mot de passe doit contenir au moins 6 caractères', 'info');
                  return;
                }

                try {
                  const response = await fetch('/api/auth/change-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'same-origin',
                    body: JSON.stringify({
                      current_password: currentPassword,
                      new_password: newPassword
                    })
                  });

                  const data = await response.json();

                  if (response.ok) {
                    showToast('✅ Mot de passe changé avec succès !', 'info');
                    e.target.reset();
                  } else {
                    showToast('❌ ' + data.error, 'error');
                  }
                } catch (error) {
                  console.error('Erreur:', error);
                  showToast('❌ Erreur lors du changement de mot de passe', 'error');
                }
              }} className="space-y-3">
                <div>
                  <label className={`block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`}>
                    Mot de passe actuel
                  </label>
                  <input
                    type="password"
                    name="current_password"
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                  />
                </div>
                <div>
                  <label className={`block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`}>
                    Nouveau mot de passe
                  </label>
                  <input
                    type="password"
                    name="new_password"
                    required
                    minLength="6"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                  />
                </div>
                <div>
                  <label className={`block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`}>
                    Confirmer le nouveau mot de passe
                  </label>
                  <input
                    type="password"
                    name="confirm_password"
                    required
                    minLength="6"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg transition"
                >
                  🔐 Changer le mot de passe
                </button>
              </form>
            </div>

          </div>
        </div>
      </div>
    );
  }

  // Vue Administration
  if (view === 'admin' && user?.is_admin) {
    return (
      <div className={`min-h-screen ${currentTheme.bg} p-4`}>
        <div className="max-w-4xl mx-auto">
          <div className={`${currentTheme.bgHeader} rounded-t-3xl p-6`}>
            <BackButton theme={currentTheme} onClick={() => goBack('list')} />
            <h2 className={`text-2xl font-bold ${currentTheme.text}`}>⚙️ Administration</h2>
            <p className={`${currentTheme.textSecondary} text-sm`}>Statistiques et gestion du site</p>
          </div>

          <div className={`${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-6`}>
            {adminStats ? (
              <>
                {/* Statistiques globales */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className={`${currentTheme.gradient} ${currentTheme.gradientText} rounded-lg p-6 text-center`}>
                    <div className="text-4xl font-bold">{adminStats.total_users}</div>
                    <div className="text-sm opacity-80 mt-2">Utilisateurs</div>
                  </div>
                  <div className="bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-lg p-6 text-center">
                    <div className="text-4xl font-bold">{adminStats.active_users || 0}</div>
                    <div className="text-sm opacity-80 mt-2">Utilisateurs actifs</div>
                    <div className="text-xs opacity-60 mt-1">(avec photos)</div>
                  </div>
                  <div className="bg-gradient-to-r from-orange-500 to-red-600 text-white rounded-lg p-6 text-center">
                    <div className="text-4xl font-bold">{adminStats.storage_mb} MB</div>
                    <div className="text-sm opacity-80 mt-2">Stockage utilisé</div>
                  </div>
                </div>

                {/* Liste des utilisateurs */}
                <div>
                  <h3 className={`font-bold text-xl mb-4 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>📊 Détails des utilisateurs</h3>
                  <div className="bg-white dark:bg-slate-700 rounded-lg overflow-hidden border-2 border-gray-200 dark:border-slate-600">
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-gray-100 dark:bg-slate-600">
                          <tr>
                            <th className={`px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>Utilisateur</th>
                            <th className={`px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>Inscription</th>
                            <th className={`px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>Découvertes</th>
                            <th className={`px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>Photos</th>
                            <th className={`px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>Stockage</th>
                            <th className={`px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200 dark:divide-slate-600">
                          {adminStats.users.map((u, idx) => (
                            <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-slate-600">
                              <td className={`px-4 py-3 font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>{u.username}</td>
                              <td className={`px-4 py-3 text-sm ${theme === 'dark' ? 'text-slate-300' : 'text-gray-600'}`}>{u.created_at}</td>
                              <td className="px-4 py-3 text-center">
                                {u.discoveries_count > 0 ? `✅ ${u.discoveries_count}` : '❌'}
                              </td>
                              <td className={`px-4 py-3 text-center ${theme === 'dark' ? 'text-slate-300' : 'text-gray-600'}`}>
                                {u.photos_count > 0 ? (
                                  <span className={u.photos_count >= 10000 ? 'text-red-600 font-bold' : ''}>
                                    📷 {u.photos_count} {u.photos_count >= 10000 ? '⚠️ MAX' : ''}
                                  </span>
                                ) : '❌'}
                              </td>
                              <td className={`px-4 py-3 text-sm ${theme === 'dark' ? 'text-slate-300' : 'text-gray-600'}`}>
                                {u.storage_used ? `${(u.storage_used / (1024 * 1024)).toFixed(1)} MB` : '-'}
                              </td>
                              <td className="px-4 py-3">
                                <button
                                  onClick={async () => {
                                    if (!(await appConfirm(`⚠️ Réinitialiser le mot de passe de "${u.username}" ?\n\nUn nouveau mot de passe temporaire sera généré.`))) {
                                      return;
                                    }

                                    try {
                                      const response = await fetch(`/api/admin/reset-password/${u.id}`, {
                                        method: 'POST',
                                        credentials: 'same-origin'
                                      });

                                      const data = await response.json();

                                      if (response.ok) {
                                        showToast(`✅ Mot de passe réinitialisé pour ${data.username}\n\n🔑 Mot de passe temporaire:\n${data.temporary_password}\n\n⚠️ Communiquez ce mot de passe à l'utilisateur de manière sécurisée.`, 'info');
                                      } else {
                                        showToast('❌ Erreur: ' + data.error, 'error');
                                      }
                                    } catch (error) {
                                      console.error('Erreur:', error);
                                      showToast('❌ Erreur lors de la réinitialisation du mot de passe', 'error');
                                    }
                                  }}
                                  className="bg-orange-500 hover:bg-orange-600 text-white text-xs px-3 py-1 rounded transition"
                                  title="Réinitialiser le mot de passe"
                                >
                                  🔒 Reset MDP
                                </button>
                                <button
                                  onClick={async () => {
                                    try {
                                      const response = await fetch(`/api/admin/user/${u.id}/photos`, {
                                        credentials: 'same-origin'
                                      });
                                      const data = await response.json();
                                      if (response.ok) {
                                        setAdminViewedPhotos(data);
                                      } else {
                                        showToast('❌ ' + data.error, 'error');
                                      }
                                    } catch (error) {
                                      console.error('Erreur:', error);
                                    }
                                  }}
                                  className="bg-blue-500 hover:bg-blue-600 text-white text-xs px-3 py-1 rounded transition mt-1 w-full"
                                  title="Voir les photos du compte"
                                >
                                  📷 Photos
                                </button>
                                <button
                                  onClick={async () => {
                                    if (!(await appConfirm(`⚠️ SUPPRIMER DÉFINITIVEMENT le compte "${u.username}" ?\n\nToutes ses photos, découvertes et données seront irrémédiablement perdues. Cette action est irréversible !`))) {
                                      return;
                                    }
                                    if (!(await appConfirm(`Confirmer la suppression définitive du compte "${u.username}" ?`))) {
                                      return;
                                    }
                                    try {
                                      const response = await fetch(`/api/admin/delete-user/${u.id}`, {
                                        method: 'POST',
                                        credentials: 'same-origin'
                                      });
                                      const data = await response.json();
                                      if (response.ok) {
                                        showToast('✅ ' + data.message, 'error');
                                        loadAdminStats(); // Recharger la liste
                                      } else {
                                        showToast('❌ ' + data.error, 'error');
                                      }
                                    } catch (error) {
                                      console.error('Erreur:', error);
                                      showToast('❌ Erreur lors de la suppression', 'error');
                                    }
                                  }}
                                  className="bg-red-600 hover:bg-red-700 text-white text-xs px-3 py-1 rounded transition mt-1 w-full"
                                  title="Supprimer le compte"
                                >
                                  🗑️ Supprimer
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Messages des utilisateurs */}
                {adminMessages && (
                  <div>
                    <h3 className={`font-bold text-xl mb-4 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>
                      📨 Messages ({adminMessages.unread > 0 && <span className="text-red-500">{adminMessages.unread} non lu(s)</span>})
                    </h3>
                    {adminMessages.messages.length > 0 ? (
                      <div className="space-y-3">
                        {adminMessages.messages.map((msg) => (
                          <div
                            key={msg.id}
                            className={`border-2 rounded-lg p-4 ${
                              msg.is_read
                                ? 'bg-gray-50 dark:bg-slate-700 border-gray-300 dark:border-slate-600'
                                : 'bg-blue-50 dark:bg-blue-900 border-blue-400 dark:border-blue-600'
                            }`}
                          >
                            <div className="flex justify-between items-start mb-2">
                              <div>
                                <h4 className={`font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>
                                  {msg.is_read ? '' : '🔵 '}{msg.subject}
                                </h4>
                                <p className="text-sm text-gray-500 dark:text-gray-400">
                                  De: {msg.username} • {new Date(msg.created_at).toLocaleString('fr-FR')}
                                </p>
                              </div>
                              <div className="flex gap-2">
                                {!msg.is_read && (
                                  <button
                                    onClick={async () => {
                                      try {
                                        await fetch(`/api/messages/mark-read/${msg.id}`, {
                                          method: 'POST',
                                          credentials: 'same-origin'
                                        });
                                        loadAdminMessages(); // Recharger les messages
                                      } catch (error) {
                                        console.error('Erreur:', error);
                                      }
                                    }}
                                    className="bg-green-500 hover:bg-green-600 text-white text-xs px-2 py-1 rounded"
                                    title="Marquer comme lu"
                                  >
                                    ✓
                                  </button>
                                )}
                                <button
                                  onClick={async () => {
                                    if (!(await appConfirm('Supprimer ce message ?'))) return;
                                    try {
                                      await fetch(`/api/messages/delete/${msg.id}`, {
                                        method: 'DELETE',
                                        credentials: 'same-origin'
                                      });
                                      loadAdminMessages(); // Recharger les messages
                                    } catch (error) {
                                      console.error('Erreur:', error);
                                    }
                                  }}
                                  className="bg-red-500 hover:bg-red-600 text-white text-xs px-2 py-1 rounded"
                                  title="Supprimer"
                                >
                                  🗑️
                                </button>
                              </div>
                            </div>
                            <p className={`text-sm whitespace-pre-wrap ${theme === 'dark' ? 'text-gray-300' : 'text-gray-700'}`}>
                              {msg.message}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 bg-gray-100 dark:bg-slate-700 rounded-lg">
                        <p className="text-gray-500 dark:text-gray-400">Aucun message</p>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="text-center py-12">
                <div className="text-4xl mb-4">⏳</div>
                <p className="text-gray-500">Chargement des statistiques...</p>
              </div>
            )}

            {/* Visionneuse de photos d'un compte (admin) */}
            {adminViewedPhotos && (
              <div className="mt-6 border-t-2 border-gray-200 dark:border-slate-600 pt-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className={`font-bold text-xl ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>
                    📷 Photos de {adminViewedPhotos.username}
                    <span className="text-sm font-normal text-gray-500 ml-2">
                      ({adminViewedPhotos.total_photos} photos, {adminViewedPhotos.discovered_count} espèces)
                    </span>
                  </h3>
                  <button
                    onClick={() => setAdminViewedPhotos(null)}
                    className="bg-gray-400 hover:bg-gray-500 text-white px-3 py-1 rounded text-sm font-bold transition"
                  >
                    ✖ Fermer
                  </button>
                </div>
                {adminViewedPhotos.photos.length === 0 ? (
                  <p className={`text-center py-8 ${theme === 'dark' ? 'text-gray-400' : 'text-gray-500'}`}>
                    Ce compte n'a aucune photo.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {adminViewedPhotos.photos.map((ph) => (
                      <div key={ph.id} className="bg-gray-100 rounded-lg overflow-hidden">
                        <LazyImage
                          src={ph.photo_data}
                          alt={`#${ph.bird_number}`}
                          className="w-full h-40"
                        />
                        <div className="p-2">
                          <div className="text-xs font-bold">#{ph.bird_number}</div>
                          <div className="text-xs text-gray-500 truncate">{ph.date || ''} {ph.location ? '· ' + ph.location : ''}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Panneau de debug pour admin (visible partout)
  const DebugPanel = () => {
    if (!user?.is_admin || debugLogs.length === 0) return null;

    return (
      <div className="fixed bottom-4 right-4 z-50 bg-black bg-opacity-90 text-white p-3 rounded-lg max-w-md w-full max-h-64 overflow-y-auto text-xs font-mono shadow-2xl">
        <div className="flex justify-between items-center mb-2 border-b border-gray-600 pb-2">
          <span className="font-bold">🐛 Debug Logs (Admin)</span>
          <button onClick={() => setDebugLogs([])} className="text-red-400 hover:text-red-300">✖</button>
        </div>
        {debugLogs.map((log, i) => (
          <div key={i} className={`py-1 ${log.type === 'error' ? 'text-red-400' : 'text-green-400'}`}>
            <span className="text-gray-500">{log.timestamp}</span> {log.message}
          </div>
        ))}
      </div>
    );
  };

  return (
    <>
      <DebugPanel />
      {null}
    </>
  );

  // Note: Le code ci-dessus ne devrait jamais être atteint car toutes les vues font un return
  // Le composant ImageViewer doit être ajouté dans chaque vue qui l'utilise
};

// Mount the app into the #root element
const root = document.getElementById('root');
if (root) {
  ReactDOM.createRoot(root).render(
    <>
      <BirdPokedex />
      <UIHost />
    </>
  );
}