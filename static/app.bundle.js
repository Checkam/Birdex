// Use React UMD globals (React and ReactDOM are loaded via script tags in index.html)
const {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  memo
} = React;

// Version de static/oiseaux.min.json : à incrémenter quand la liste change
const BIRDS_DATA_VERSION = 1;

// Minimal icon components to avoid needing lucide-react in the browser build
const Camera = props => /*#__PURE__*/React.createElement("span", props, "\uD83D\uDCF7");
const Search = props => /*#__PURE__*/React.createElement("span", props, "\uD83D\uDD0D");
const MapPin = props => /*#__PURE__*/React.createElement("span", props, "\uD83D\uDCCD");
const BarChart3 = props => /*#__PURE__*/React.createElement("span", props, "\uD83D\uDCCA");
const ChevronLeft = props => /*#__PURE__*/React.createElement("span", props, "\u25C0");
const X = props => /*#__PURE__*/React.createElement("span", props, "\u2716");
const MapIcon = props => /*#__PURE__*/React.createElement("span", props, "\uD83D\uDDFA\uFE0F");
const User = props => /*#__PURE__*/React.createElement("span", props, "\uD83D\uDC64");
const LogOut = props => /*#__PURE__*/React.createElement("span", props, "\uD83D\uDEAA");

// ---------------------------------------------------------------------------
// Notifications & confirmations in-app (remplacent alert/confirm natifs).
// Hôte monté dans sa propre racine React : showToast/appConfirm sont donc
// utilisables depuis n'importe quel composant (MapPicker inclus).
// ---------------------------------------------------------------------------
let uiHostApi = null;
const showToast = (message, type = 'info') => {
  if (uiHostApi) uiHostApi.toast(message, type);else console.log(`[${type}] ${message}`);
};
const appConfirm = message => {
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
        setToast({
          message,
          type
        });
        timerRef.current = setTimeout(() => setToast(null), 3500);
      },
      confirm: message => new Promise(resolve => setConfirmState({
        message,
        resolve
      }))
    };
    return () => {
      uiHostApi = null;
      clearTimeout(timerRef.current);
    };
  }, []);
  const closeConfirm = value => {
    confirmState?.resolve(value);
    setConfirmState(null);
  };
  const colors = {
    success: 'bg-green-500',
    error: 'bg-red-500',
    info: 'bg-blue-500'
  };
  return /*#__PURE__*/React.createElement(React.Fragment, null, toast && /*#__PURE__*/React.createElement("div", {
    onClick: () => setToast(null),
    className: `fixed bottom-4 left-1/2 -translate-x-1/2 z-[10000] px-5 py-3 rounded-lg shadow-lg text-white font-bold max-w-[90vw] text-center whitespace-pre-line ${colors[toast.type] || colors.info}`
  }, toast.message), confirmState && /*#__PURE__*/React.createElement("div", {
    className: "fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 p-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "bg-white rounded-xl p-5 max-w-sm w-full border border-gray-300"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-center mb-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "text-4xl mb-3"
  }, "\u26A0\uFE0F"), /*#__PURE__*/React.createElement("p", {
    className: "font-bold text-gray-800 whitespace-pre-line"
  }, confirmState.message)), /*#__PURE__*/React.createElement("div", {
    className: "flex gap-3"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: () => closeConfirm(false),
    className: "flex-1 py-2.5 rounded-lg bg-gray-300 hover:bg-gray-400 text-gray-800 font-bold transition"
  }, "Annuler"), /*#__PURE__*/React.createElement("button", {
    onClick: () => closeConfirm(true),
    className: "flex-1 py-2.5 rounded-lg bg-red-500 hover:bg-red-600 text-white font-bold transition"
  }, "Confirmer")))));
};

// Composant d'image optimisée avec lazy loading
const LazyImage = memo(({
  src,
  alt,
  className,
  onClick,
  placeholder = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"%3E%3Crect fill="%23e5e7eb" width="400" height="300"/%3E%3C/svg%3E'
}) => {
  const [imageSrc, setImageSrc] = useState(placeholder);
  const [isLoading, setIsLoading] = useState(true);
  const [isInView, setIsInView] = useState(false);
  const imgRef = useRef(null);
  useEffect(() => {
    if (!imgRef.current) return;
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          setIsInView(true);
          observer.disconnect();
        }
      });
    }, {
      rootMargin: '50px' // Charger 50px avant que l'image soit visible
    });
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
  return /*#__PURE__*/React.createElement("div", {
    ref: imgRef,
    className: `relative ${className}`,
    onClick: onClick
  }, /*#__PURE__*/React.createElement("img", {
    src: imageSrc,
    alt: alt,
    className: `w-full h-full object-cover transition-opacity duration-300 ${isLoading ? 'opacity-50' : 'opacity-100'}`,
    loading: "lazy"
  }), isLoading && /*#__PURE__*/React.createElement("div", {
    className: "absolute inset-0 flex items-center justify-center bg-gray-200"
  }, /*#__PURE__*/React.createElement("div", {
    className: "animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"
  })));
});

// Composant Map avec Leaflet (optimisé)
const LeafletMap = ({
  observations,
  onMarkerClick
}) => {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    // Délai pour lazy load de la carte
    const timer = setTimeout(() => {
      setMapReady(true);
    }, 100);
    return () => clearTimeout(timer);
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
      const marker = L.marker([obs.photo.coordinates.lat, obs.photo.coordinates.lng]).addTo(map).bindPopup(`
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
      map.fitBounds(bounds, {
        padding: [50, 50]
      });
    }
    mapInstanceRef.current = map;
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [observations, onMarkerClick, mapReady]);
  return /*#__PURE__*/React.createElement("div", {
    ref: mapRef,
    style: {
      width: '100%',
      height: '100%',
      minHeight: '300px'
    }
  });
};

// Composant de sélection de point GPS sur carte
const MapPicker = ({
  initialCoords,
  onLocationSelect,
  onClose
}) => {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markerRef = useRef(null);
  const [selectedCoords, setSelectedCoords] = useState(initialCoords);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;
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
      markerRef.current.on('dragend', e => {
        const position = e.target.getLatLng();
        setSelectedCoords({
          lat: position.lat,
          lng: position.lng
        });
      });
    }

    // Clic sur la carte pour placer/déplacer le marqueur
    map.on('click', e => {
      if (markerRef.current) {
        markerRef.current.setLatLng(e.latlng);
      } else {
        markerRef.current = L.marker(e.latlng, {
          draggable: true
        }).addTo(map);
        markerRef.current.on('dragend', evt => {
          const position = evt.target.getLatLng();
          setSelectedCoords({
            lat: position.lat,
            lng: position.lng
          });
        });
      }
      setSelectedCoords({
        lat: e.latlng.lat,
        lng: e.latlng.lng
      });
    });
    mapInstanceRef.current = map;
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markerRef.current = null;
      }
    };
  }, [initialCoords]);
  const handleConfirm = () => {
    if (selectedCoords) {
      onLocationSelect(selectedCoords);
    }
    onClose();
  };
  const handleSearch = async e => {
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
  const selectSearchResult = result => {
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
        markerRef.current.on('dragend', e => {
          const position = e.target.getLatLng();
          setSelectedCoords({
            lat: position.lat,
            lng: position.lng
          });
        });
      }
      setSelectedCoords({
        lat,
        lng
      });
      setSearchResults([]);
      setSearchQuery('');
    }
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-2 sm:p-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "bg-white rounded-lg max-w-3xl w-full h-full sm:h-auto sm:max-h-[90vh] flex flex-col overflow-hidden"
  }, /*#__PURE__*/React.createElement("div", {
    className: "bg-red-600 text-white p-3 sm:p-4 flex items-center justify-between flex-shrink-0"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "text-base sm:text-lg font-bold"
  }, "S\xE9lectionner un point GPS"), /*#__PURE__*/React.createElement("button", {
    onClick: onClose,
    className: "text-white hover:text-red-200"
  }, /*#__PURE__*/React.createElement(X, {
    size: 24
  }))), /*#__PURE__*/React.createElement("div", {
    className: "p-3 sm:p-4 bg-blue-50 flex-shrink-0"
  }, /*#__PURE__*/React.createElement("p", {
    className: "text-xs sm:text-sm text-gray-700 mb-2"
  }, "\uD83D\uDCCD Cliquez sur la carte pour placer un marqueur ou d\xE9placez-le"), /*#__PURE__*/React.createElement("form", {
    onSubmit: handleSearch,
    className: "relative mb-2"
  }, /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: searchQuery,
    onChange: e => setSearchQuery(e.target.value),
    placeholder: "Rechercher un lieu (ville, adresse...)",
    className: "w-full p-2 pr-20 border-2 border-blue-300 rounded-lg text-sm focus:outline-none focus:border-blue-500"
  }), /*#__PURE__*/React.createElement("button", {
    type: "submit",
    disabled: isSearching || !searchQuery.trim(),
    className: "absolute right-1 top-1 bg-blue-500 text-white px-3 py-1 rounded text-xs font-bold hover:bg-blue-600 disabled:bg-gray-300 disabled:cursor-not-allowed"
  }, isSearching ? '...' : '🔍')), searchResults.length > 0 && /*#__PURE__*/React.createElement("div", {
    className: "bg-white border-2 border-blue-300 rounded-lg max-h-32 overflow-y-auto mb-2"
  }, searchResults.map((result, idx) => /*#__PURE__*/React.createElement("button", {
    key: idx,
    onClick: () => selectSearchResult(result),
    className: "w-full text-left p-2 text-xs hover:bg-blue-100 border-b border-gray-200 last:border-b-0"
  }, /*#__PURE__*/React.createElement("div", {
    className: "font-semibold"
  }, result.display_name)))), selectedCoords && /*#__PURE__*/React.createElement("p", {
    className: "text-xs text-gray-600"
  }, "Coordonn\xE9es: ", selectedCoords.lat.toFixed(6), ", ", selectedCoords.lng.toFixed(6))), /*#__PURE__*/React.createElement("div", {
    ref: mapRef,
    className: "flex-1 min-h-0",
    style: {
      minHeight: '200px'
    }
  }), /*#__PURE__*/React.createElement("div", {
    className: "p-3 sm:p-4 flex gap-2 border-t flex-shrink-0 bg-white"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: onClose,
    className: "flex-1 bg-gray-300 text-gray-700 py-2 sm:py-3 rounded-lg font-bold hover:bg-gray-400 transition text-sm sm:text-base"
  }, "Annuler"), /*#__PURE__*/React.createElement("button", {
    onClick: handleConfirm,
    disabled: !selectedCoords,
    className: "flex-1 bg-green-500 text-white py-2 sm:py-3 rounded-lg font-bold hover:bg-green-600 transition disabled:bg-gray-300 disabled:cursor-not-allowed text-sm sm:text-base"
  }, "Confirmer"))));
};

// Thèmes disponibles
const themes = {
  pokemon: {
    name: 'Pokémon',
    bg: 'bg-red-600',
    bgHeader: 'bg-red-700',
    bgNav: 'bg-red-500',
    btnPrimary: 'bg-red-500 hover:bg-red-600 text-white',
    btnSecondary: 'bg-white text-red-600 hover:bg-red-100',
    btnSuccess: 'bg-green-500 hover:bg-green-600 text-white',
    btnDanger: 'bg-red-500 hover:bg-red-600 text-white',
    text: 'text-white',
    textSecondary: 'text-red-200',
    gradient: 'bg-gradient-to-r from-red-500 to-red-600',
    border: 'border-gray-300',
    card: 'bg-white',
    accent: 'text-yellow-300'
  },
  dark: {
    name: 'Dark',
    bg: 'bg-gradient-to-br from-slate-700 via-slate-800 to-gray-800',
    bgHeader: 'bg-gradient-to-r from-slate-700 to-slate-800',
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
    accent: 'text-indigo-300'
  },
  white: {
    name: 'Light',
    bg: 'bg-gradient-to-br from-amber-50 via-stone-100 to-yellow-50',
    bgHeader: 'bg-gradient-to-r from-amber-600 to-yellow-600',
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
    accent: 'text-amber-600'
  }
};
const BirdPokedex = () => {
  const [birds, setBirds] = useState([]);
  const [discoveries, setDiscoveries] = useState({});
  const [view, setView] = useState('list'); // 'list', 'stats', 'detail', 'capture', 'map', 'auth', 'edit', 'share', 'admin'
  const [selectedBird, setSelectedBird] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState('login'); // 'login' ou 'register'
  const [authError, setAuthError] = useState('');
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [editPhotoIndex, setEditPhotoIndex] = useState(null); // Index de la photo en cours d'édition
  const [theme, setTheme] = useState('dark');

  // Synchroniser la classe 'dark' de Tailwind (darkMode: 'class') avec le thème de l'app.
  // Sans ça, les classes dark: suivent le mode sombre du SYSTÈME (media query) et
  // cassent la lisibilité dans les thèmes clairs (ex: pokemon = texte sombre sur fond sombre).
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
  const [showPassword, setShowPassword] = useState(false); // Pour afficher/masquer le mot de passe
  const [shareToken, setShareToken] = useState(null); // Token de partage
  const [showMap, setShowMap] = useState(true); // Afficher la carte sur le profil public
  const [adminStats, setAdminStats] = useState(null); // Statistiques admin
  const [adminMessages, setAdminMessages] = useState(null); // Messages admin
  const [geoFilter, setGeoFilter] = useState({
    country: '',
    region: ''
  }); // Filtres géographiques
  const [geoDisplayMode, setGeoDisplayMode] = useState('all'); // 'all', 'country', 'region'
  const [imageViewer, setImageViewer] = useState(null); // { src: string, title: string } ou null
  const [galleryPage, setGalleryPage] = useState(1); // Pagination de la galerie
  const PHOTOS_PER_PAGE = 12; // Nombre de photos par page
  const [debugLogs, setDebugLogs] = useState([]); // Logs pour admin
  const [settings, setSettings] = useState({
    numberingMode: 'alphabetical',
    // 'alphabetical' ou 'regional'
    defaultCountry: '',
    defaultRegion: ''
  });
  const [showDropdownMenu, setShowDropdownMenu] = useState(false); // Menu déroulant pour Partage, Settings, Admin
  const [captureData, setCaptureData] = useState({
    photo: null,
    photoPreview: null,
    date: new Date().toISOString().split('T')[0],
    location: '',
    coordinates: null,
    sex: '',
    note: ''
  });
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
    fetch(`/static/oiseaux.min.json?v=${BIRDS_DATA_VERSION}`).catch(() => {
      // Fallback: utiliser les données du document uploadé
      return {
        json: () => Promise.resolve([{
          "nom_francais": "Accenteur à gorge noire",
          "nom_scientifique": "Prunella atrogularis"
        }, {
          "nom_francais": "Accenteur alpin",
          "nom_scientifique": "Prunella collaris"
        }, {
          "nom_francais": "Accenteur mouchet",
          "nom_scientifique": "Prunella modularis"
        }, {
          "nom_francais": "Agrobate roux",
          "nom_scientifique": "Cercotrichas galactotes"
        }, {
          "nom_francais": "Aigle botté",
          "nom_scientifique": "Hieraaetus pennatus"
        }, {
          "nom_francais": "Aigle criard",
          "nom_scientifique": "Clanga clanga"
        }, {
          "nom_francais": "Aigle de Bonelli",
          "nom_scientifique": "Aquila fasciata"
        }, {
          "nom_francais": "Aigle royal",
          "nom_scientifique": "Aquila chrysaetos"
        }, {
          "nom_francais": "Aigrette garzette",
          "nom_scientifique": "Egretta garzetta"
        }, {
          "nom_francais": "Alouette des champs",
          "nom_scientifique": "Alauda arvensis"
        }])
      };
    }).then(res => res.json()).then(data => {
      // Fonction pour déterminer la priorité de région
      const getRegionPriority = bird => {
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
      const getRegionName = bird => {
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
      const sortedBirds = data.filter(b => b.nom_francais && b.nom_scientifique).sort((a, b) => {
        // Trier d'abord par région
        const regionDiff = getRegionPriority(a) - getRegionPriority(b);
        if (regionDiff !== 0) return regionDiff;
        // Puis par ordre alphabétique dans chaque région
        return a.nom_francais.localeCompare(b.nom_francais);
      }).map((bird, idx) => ({
        ...bird,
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
      const response = await fetch('/api/share/token', {
        credentials: 'same-origin'
      });
      const data = await response.json();
      setShareToken(data.share_token);
      setShowMap(data.show_map !== 0); // Convertir en boolean
    } catch (error) {
      console.error('Erreur chargement token:', error);
    }
  };
  const loadAdminStats = async () => {
    try {
      const response = await fetch('/api/admin/stats', {
        credentials: 'same-origin'
      });
      const data = await response.json();
      setAdminStats(data);
    } catch (error) {
      console.error('Erreur chargement stats:', error);
    }
  };
  const loadAdminMessages = async () => {
    try {
      const response = await fetch('/api/messages/list', {
        credentials: 'same-origin'
      });
      const data = await response.json();
      setAdminMessages(data);
    } catch (error) {
      console.error('Erreur chargement messages:', error);
    }
  };

  // Charger les templates de story personnalisés
  const loadCustomTemplates = async () => {
    try {
      const response = await fetch('/api/story-templates', {
        credentials: 'same-origin'
      });
      if (response.ok) {
        const data = await response.json();
        setCustomTemplates(data.templates || []);
      }
    } catch (error) {
      console.error('Erreur de chargement des templates:', error);
    }
  };

  // Sauvegarder (créer/mettre à jour) un template personnalisé
  const saveCustomTemplate = async editor => {
    try {
      const response = await fetch('/api/story-templates', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json'
        },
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
  const deleteCustomTemplate = async templateId => {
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
      const response = await fetch('/api/auth/me', {
        credentials: 'same-origin'
      });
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
    }
  };
  const updateTheme = async newTheme => {
    try {
      await fetch('/api/theme', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          theme: newTheme
        })
      });
      setTheme(newTheme);
    } catch (error) {
      console.error('Erreur de mise à jour du thème:', error);
    }
  };

  // Chargement léger au démarrage : uniquement les métadonnées (compteurs), pas les photos.
  // La liste n'a besoin que des compteurs -> chargement très rapide en réseau lent.
  const loadDiscoveries = async () => {
    try {
      const response = await fetch('/api/discoveries/metadata', {
        credentials: 'same-origin'
      });
      if (response.ok) {
        const meta = await response.json();
        const light = {};
        Object.entries(meta.birds || {}).forEach(([num, b]) => {
          // Objets vides de la bonne longueur pour que la liste affiche les bons compteurs
          light[num] = {
            photos: Array(b.photo_count || 0).fill({})
          };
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
      const response = await fetch('/api/discoveries/light', {
        credentials: 'same-origin'
      });
      if (response.ok) {
        const data = await response.json();
        setDiscoveries(data);
        setPhotosLoaded(true);
      }
    } catch (error) {
      console.error('Erreur chargement de secours:', error);
    }
  };

  // Chargement des photos d'UN SEUL oiseau (léger) pour la vue détail
  const loadBirdPhotos = async birdNumber => {
    try {
      const response = await fetch(`/api/discoveries/bird/${birdNumber}`, {
        credentials: 'same-origin'
      });
      if (response.ok) {
        const data = await response.json();
        setDiscoveries(prev => ({
          ...prev,
          [birdNumber]: {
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
    try {
      const response = await fetch('/api/discoveries/light', {
        credentials: 'same-origin'
      });
      if (response.ok) {
        const data = await response.json();
        setDiscoveries(data);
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
    setDebugLogs(prev => [...prev.slice(-19), {
      timestamp,
      message,
      type
    }]);
    console.log(message);
  };
  const compressImage = (base64Image, maxWidth = 800, quality = 0.7) => {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = height * maxWidth / width;
          width = maxWidth;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = base64Image;
    });
  };
  const saveDiscoveries = async newDiscoveries => {
    addDebugLog(`💾 Compression des images...`);

    // Compresser toutes les images avant envoi
    const compressed = {};
    for (const [birdNum, birdData] of Object.entries(newDiscoveries)) {
      compressed[birdNum] = {
        ...birdData
      };
      if (birdData.photos && Array.isArray(birdData.photos)) {
        compressed[birdNum].photos = await Promise.all(birdData.photos.map(async photo => {
          if (photo.photo && photo.photo.startsWith('data:image')) {
            const compressedPhoto = await compressImage(photo.photo);
            return {
              ...photo,
              photo: compressedPhoto
            };
          }
          return photo;
        }));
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
          return {
            error: 'Erreur inconnue'
          };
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
      return {
        country: 'Inconnu',
        region: 'Inconnu',
        city: ''
      };
    }
  };
  const handleLogin = async e => {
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
        body: JSON.stringify({
          username,
          password
        })
      });
      const data = await response.json();
      if (response.ok) {
        setUser(data);
        // Charger le thème de l'utilisateur
        const userResponse = await fetch('/api/auth/me', {
          credentials: 'same-origin'
        });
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
  const handleRegister = async e => {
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
        body: JSON.stringify({
          username,
          password
        })
      });
      const data = await response.json();
      if (response.ok) {
        setUser(data);
        // Charger le thème de l'utilisateur
        const userResponse = await fetch('/api/auth/me', {
          credentials: 'same-origin'
        });
        const userData = await userResponse.json();
        setTheme(userData.theme || 'pokemon');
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
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin'
      });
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
      const response = await fetch('/api/photos/thumbnails', {
        credentials: 'same-origin'
      });
      if (response.ok) {
        const data = await response.json();
        setPickerPhotos(data.photos || []);
      }
    } catch (error) {
      console.error('Erreur chargement miniatures:', error);
    }
  };
  const selectProfilePhoto = async photo => {
    try {
      const response = await fetch('/api/profile/photo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          photo_id: photo.id,
          photo: photo.photo || photo.thumbnail
        })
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
      const response = await fetch('/api/profile/photo', {
        method: 'DELETE',
        credentials: 'same-origin'
      });
      if (response.ok) {
        setProfilePhoto(null);
        showToast('Photo de profil retirée.', 'info');
      }
    } catch (error) {
      console.error('Erreur:', error);
    }
  };

  // Mettre à jour la visibilité dans l'annuaire public
  const updateProfileListed = async newValue => {
    setProfileListed(newValue);
    try {
      await fetch('/api/profile/listed', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        credentials: 'same-origin',
        body: JSON.stringify({
          profile_listed: newValue
        })
      });
    } catch (error) {
      console.error('Erreur:', error);
      setProfileListed(!newValue);
    }
  };

  // Uploader une photo de profil directement depuis l'appareil
  const uploadProfilePhoto = e => {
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
          headers: {
            'Content-Type': 'application/json'
          },
          credentials: 'same-origin',
          body: JSON.stringify({
            photo: compressed
          })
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
  const storyTemplates = [{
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
  }, {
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
      ctx.fillText('Birdex · Découverte d\'oiseau', 60, 1670);
    }
  }, {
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
  }, {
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
        const x = i * 137 % 1080;
        const y = i * 71 % 1400;
        ctx.globalAlpha = 0.4 + i % 5 * 0.12;
        ctx.beginPath();
        ctx.arc(x, y, 2 + i % 3, 0, Math.PI * 2);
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
  }];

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
    bgStyle: 'gradient',
    // 'gradient' | 'solid'
    bgTop: '#ef4444',
    bgBottom: '#7c3aed',
    layout: 'top',
    // 'top' | 'full' | 'circle' | 'card'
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
    const c = {
      ...defaultCustomConfig,
      ...cfg
    };
    const W = 1080,
      H = 1920;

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
      words.forEach(w => {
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
    wrap(bird.nom_francais, W - 120).forEach(line => {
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
  const renderStory = (templateId, photoData, bird, cfgOverride) => new Promise(resolve => {
    const custom = templateId && templateId.startsWith('custom-') ? customTemplates.find(t => t.id === templateId) : null;
    const template = cfgOverride ? {
      id: 'editor',
      build: (ctx, img, b, pd) => buildCustomTemplate(ctx, img, b, pd, cfgOverride)
    } : custom ? {
      id: custom.id,
      build: (ctx, img, b, pd) => buildCustomTemplate(ctx, img, b, pd, custom.config)
    } : storyTemplates.find(t => t.id === templateId) || storyTemplates[0];
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      template.build(ctx, img, bird, photoData, user);
      canvas.toBlob(blob => resolve(blob), 'image/jpeg', 0.9);
    };
    img.onerror = () => {
      // Si l'image ne charge pas, utiliser un fond vide
      const grad = ctx.createLinearGradient(0, 0, 0, 1920);
      grad.addColorStop(0, '#ef4444');
      grad.addColorStop(1, '#7c3aed');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1920);
      template.build(ctx, img, bird, photoData, user);
      canvas.toBlob(blob => resolve(blob), 'image/jpeg', 0.9);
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
    const blob = getStoryBlob(templateId, photoData, bird) || (await renderStory(templateId, photoData, bird));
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
    const fallback = async hint => {
      if (!blob) blob = await renderStory(templateId, photoData, bird);
      saveBlob(blob, fileName);
      setStoryHint(hint);
    };
    if (!window.isSecureContext || !navigator.share) {
      await fallback(window.isSecureContext ? "Ce navigateur ne propose pas le partage natif : l'image a été téléchargée, partagez-la depuis votre galerie." : "Le partage natif nécessite HTTPS (indisponible en HTTP sur le réseau local) : l'image a été téléchargée à la place.");
      return;
    }
    if (!blob) blob = await renderStory(templateId, photoData, bird); // aperçu pas encore prêt (rare)
    const file = new File([blob], fileName, {
      type: 'image/jpeg'
    });
    if (!(navigator.canShare && navigator.canShare({
      files: [file]
    }))) {
      await fallback("Ce navigateur ne sait pas partager d'images : l'image a été téléchargée, partagez-la depuis votre galerie.");
      return;
    }
    try {
      // Fichier seul (sans title/text) : toutes les apps acceptant une image apparaissent
      await navigator.share({
        files: [file]
      });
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

  // Aperçu live : régénérer le canvas à chaque changement de template ou d'édition
  useEffect(() => {
    if (!activeStory) return;
    let cancelled = false;
    const cfgOverride = storyEditor ? storyEditor.config : undefined;
    const tid = storyEditor ? 'editor' : storyTemplate;
    storyReadyRef.current = null;
    renderStory(tid, activeStory.photo, activeStory.bird, cfgOverride).then(blob => {
      if (cancelled || !blob) return;
      if (!storyEditor) storyReadyRef.current = {
        tid,
        photo: activeStory.photo,
        blob
      };
      setStoryPreview(prev => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
    });
    return () => {
      cancelled = true;
    };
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
  const handlePhotoUpload = e => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setCaptureData({
          ...captureData,
          photo: file,
          photoPreview: reader.result
        });
      };
      reader.readAsDataURL(file);
    }
  };
  const handleCapture = async () => {
    if (!selectedBird || !captureData.photoPreview) return;
    let geoData = {
      country: '',
      region: '',
      city: ''
    };

    // Si des coordonnées GPS sont présentes, faire le géocodage inversé
    if (captureData.coordinates) {
      geoData = await reverseGeocode(captureData.coordinates.lat, captureData.coordinates.lng);
    }
    const newDiscoveries = {
      ...discoveries,
      [selectedBird.number]: {
        ...discoveries[selectedBird.number],
        description: discoveries[selectedBird.number]?.description || '',
        photos: [...(discoveries[selectedBird.number]?.photos || []), {
          date: captureData.date,
          location: captureData.location,
          coordinates: captureData.coordinates,
          country: geoData.country,
          region: geoData.region,
          city: geoData.city,
          photo: captureData.photoPreview,
          sex: captureData.sex,
          note: captureData.note
        }]
      }
    };
    setDiscoveries(newDiscoveries);
    saveDiscoveries(newDiscoveries);
    setCaptureData({
      photo: null,
      photoPreview: null,
      date: new Date().toISOString().split('T')[0],
      location: '',
      coordinates: null,
      sex: '',
      note: ''
    });
    setView('detail');
  };
  const handleEditSave = async () => {
    if (!selectedBird || !captureData.photoPreview || editPhotoIndex === null) return;
    let geoData = {
      country: '',
      region: '',
      city: ''
    };

    // Si des coordonnées GPS sont présentes, faire le géocodage inversé
    if (captureData.coordinates) {
      geoData = await reverseGeocode(captureData.coordinates.lat, captureData.coordinates.lng);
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
    saveDiscoveries(newDiscoveries);
    setCaptureData({
      photo: null,
      photoPreview: null,
      date: new Date().toISOString().split('T')[0],
      location: '',
      coordinates: null,
      sex: '',
      note: ''
    });
    setEditPhotoIndex(null);
    setView('detail');
  };
  const handleDeletePhoto = async () => {
    if (!selectedBird || editPhotoIndex === null) return;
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
    saveDiscoveries(newDiscoveries);
    setCaptureData({
      photo: null,
      photoPreview: null,
      date: new Date().toISOString().split('T')[0],
      location: '',
      coordinates: null,
      sex: '',
      note: ''
    });
    setEditPhotoIndex(null);
    setView('detail');
  };
  const getLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(position => {
        setCaptureData({
          ...captureData,
          coordinates: {
            lat: position.coords.latitude,
            lng: position.coords.longitude
          }
        });
      }, error => console.log('Erreur GPS:', error));
    }
  };
  const filteredBirds = birds.filter(bird => bird.nom_francais.toLowerCase().includes(searchTerm.toLowerCase()) || bird.nom_scientifique.toLowerCase().includes(searchTerm.toLowerCase()));
  const discoveredCount = Object.keys(discoveries).length;
  const totalPhotos = Object.values(discoveries).reduce((sum, bird) => sum + (bird.photos?.length || 0), 0);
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
      setStoryEditor(prev => prev ? {
        ...prev,
        config: {
          ...prev.config,
          [key]: value
        }
      } : prev);
    };

    // ÉDITEUR DE TEMPLATE PERSONNALISÉ
    if (storyEditor) {
      const cfg = storyEditor.config;
      return /*#__PURE__*/React.createElement("div", {
        className: "fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-[9999] p-0 sm:p-4"
      }, /*#__PURE__*/React.createElement("div", {
        className: "bg-white dark:bg-slate-800 rounded-none sm:rounded-2xl w-full h-full sm:h-auto sm:max-w-md sm:max-h-[92vh] overflow-hidden flex flex-col"
      }, /*#__PURE__*/React.createElement("div", {
        className: "bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-4 sm:p-6 rounded-none sm:rounded-t-2xl flex items-center justify-between flex-shrink-0"
      }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
        className: "font-bold text-lg"
      }, "\u270F\uFE0F ", storyEditor.id ? 'Modifier le template' : 'Créer un template'), /*#__PURE__*/React.createElement("p", {
        className: "text-sm text-white/80"
      }, "Aper\xE7u en direct")), /*#__PURE__*/React.createElement("button", {
        onClick: () => setStoryEditor(null),
        className: "text-white/80 hover:text-white text-xl px-2",
        title: "Retour au choix des designs"
      }, "\u2190")), /*#__PURE__*/React.createElement("div", {
        className: "p-4 sm:p-6 space-y-4 flex-1 min-h-0 overflow-y-auto overscroll-contain thin-scroll"
      }, /*#__PURE__*/React.createElement("div", {
        className: "mx-auto w-48 aspect-[9/16] overflow-hidden rounded-xl border-4 border-gray-200 dark:border-slate-600 shadow-lg relative bg-gray-100"
      }, storyPreview ? /*#__PURE__*/React.createElement("img", {
        src: storyPreview,
        alt: "Aper\xE7u",
        className: "w-full h-full object-cover"
      }) : /*#__PURE__*/React.createElement("div", {
        className: "absolute inset-0 flex items-center justify-center"
      }, /*#__PURE__*/React.createElement("div", {
        className: "text-2xl animate-pulse"
      }, "\u23F3"))), /*#__PURE__*/React.createElement("input", {
        type: "text",
        value: storyEditor.name,
        onChange: e => setStoryEditor(prev => ({
          ...prev,
          name: e.target.value.slice(0, 40)
        })),
        placeholder: "Nom du template",
        className: "w-full px-3 py-2 rounded-lg bg-gray-100 dark:bg-slate-700 text-gray-800 dark:text-white font-bold text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
      }), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
        className: "font-bold text-xs mb-2 text-gray-700 dark:text-white"
      }, "Disposition de la photo"), /*#__PURE__*/React.createElement("div", {
        className: "grid grid-cols-4 gap-2"
      }, [{
        id: 'top',
        label: '⬆️ Haut'
      }, {
        id: 'full',
        label: '🖼️ Plein'
      }, {
        id: 'circle',
        label: '⚪ Cercle'
      }, {
        id: 'card',
        label: '🃏 Carte'
      }].map(l => /*#__PURE__*/React.createElement("button", {
        key: l.id,
        onClick: () => updateEditorConfig('layout', l.id),
        className: `px-1 py-2 rounded-lg text-xs font-bold transition border-2 ${cfg.layout === l.id ? 'border-purple-500 bg-purple-50 dark:bg-purple-900 text-purple-700 dark:text-white' : 'border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-300'}`
      }, l.label)))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
        className: "font-bold text-xs mb-2 text-gray-700 dark:text-white"
      }, "Fond"), /*#__PURE__*/React.createElement("div", {
        className: "flex items-center gap-2 mb-2"
      }, /*#__PURE__*/React.createElement("button", {
        onClick: () => updateEditorConfig('bgStyle', 'gradient'),
        className: `flex-1 py-2 rounded-lg text-xs font-bold border-2 ${cfg.bgStyle === 'gradient' ? 'border-purple-500 bg-purple-50 dark:bg-purple-900 text-purple-700 dark:text-white' : 'border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-300'}`
      }, "\uD83C\uDF08 D\xE9grad\xE9"), /*#__PURE__*/React.createElement("button", {
        onClick: () => updateEditorConfig('bgStyle', 'solid'),
        className: `flex-1 py-2 rounded-lg text-xs font-bold border-2 ${cfg.bgStyle === 'solid' ? 'border-purple-500 bg-purple-50 dark:bg-purple-900 text-purple-700 dark:text-white' : 'border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-300'}`
      }, "\u25A6\uFE0F Uni")), /*#__PURE__*/React.createElement("div", {
        className: "flex items-center gap-3 flex-wrap"
      }, /*#__PURE__*/React.createElement("label", {
        className: "flex items-center gap-2 text-xs text-gray-700 dark:text-white font-bold"
      }, cfg.bgStyle === 'solid' ? 'Couleur' : 'Couleur 1', /*#__PURE__*/React.createElement("input", {
        type: "color",
        value: cfg.bgTop,
        onChange: e => updateEditorConfig('bgTop', e.target.value),
        className: "w-9 h-9 rounded cursor-pointer bg-transparent"
      })), cfg.bgStyle === 'gradient' && /*#__PURE__*/React.createElement("label", {
        className: "flex items-center gap-2 text-xs text-gray-700 dark:text-white font-bold"
      }, "Couleur 2", /*#__PURE__*/React.createElement("input", {
        type: "color",
        value: cfg.bgBottom,
        onChange: e => updateEditorConfig('bgBottom', e.target.value),
        className: "w-9 h-9 rounded cursor-pointer bg-transparent"
      })))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
        className: "font-bold text-xs mb-2 text-gray-700 dark:text-white"
      }, "Texte"), /*#__PURE__*/React.createElement("div", {
        className: "flex items-center gap-3 flex-wrap"
      }, /*#__PURE__*/React.createElement("label", {
        className: "flex items-center gap-2 text-xs text-gray-700 dark:text-white font-bold"
      }, "Principal", /*#__PURE__*/React.createElement("input", {
        type: "color",
        value: cfg.textColor,
        onChange: e => updateEditorConfig('textColor', e.target.value),
        className: "w-9 h-9 rounded cursor-pointer bg-transparent"
      })), /*#__PURE__*/React.createElement("label", {
        className: "flex items-center gap-2 text-xs text-gray-700 dark:text-white font-bold"
      }, "Accent", /*#__PURE__*/React.createElement("input", {
        type: "color",
        value: cfg.accentColor,
        onChange: e => updateEditorConfig('accentColor', e.target.value),
        className: "w-9 h-9 rounded cursor-pointer bg-transparent"
      }))), /*#__PURE__*/React.createElement("label", {
        className: "block mt-3 text-xs text-gray-700 dark:text-white font-bold"
      }, "Taille du titre : ", cfg.titleSize, "px", /*#__PURE__*/React.createElement("input", {
        type: "range",
        min: "48",
        max: "110",
        value: cfg.titleSize,
        onChange: e => updateEditorConfig('titleSize', parseInt(e.target.value, 10)),
        className: "w-full mt-1 accent-purple-500"
      }))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
        className: "font-bold text-xs mb-2 text-gray-700 dark:text-white"
      }, "\xC9l\xE9ments affich\xE9s"), /*#__PURE__*/React.createElement("div", {
        className: "grid grid-cols-2 gap-2"
      }, [{
        key: 'showScientific',
        label: '🧪 Nom scientifique'
      }, {
        key: 'showUser',
        label: '🦅 Votre pseudo'
      }, {
        key: 'showDate',
        label: '📅 Date'
      }, {
        key: 'showBranding',
        label: '🌐 Badge Birdex'
      }].map(it => /*#__PURE__*/React.createElement("label", {
        key: it.key,
        className: "flex items-center gap-2 px-2 py-2 rounded-lg bg-gray-100 dark:bg-slate-700 text-xs font-bold text-gray-700 dark:text-white cursor-pointer"
      }, /*#__PURE__*/React.createElement("input", {
        type: "checkbox",
        checked: !!cfg[it.key],
        onChange: e => updateEditorConfig(it.key, e.target.checked),
        className: "accent-purple-500"
      }), it.label)))), /*#__PURE__*/React.createElement("div", {
        className: "space-y-2 pt-1"
      }, /*#__PURE__*/React.createElement("button", {
        onClick: async () => {
          setStoryBusy(true);
          const ok = await saveCustomTemplate(storyEditor);
          setStoryBusy(false);
          if (ok) setStoryEditor(null);
        },
        disabled: storyBusy,
        className: "w-full bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-bold py-3 rounded-xl transition disabled:opacity-50"
      }, storyBusy ? '⏳ Enregistrement...' : storyEditor.id ? '💾 Mettre à jour' : '💾 Enregistrer'), storyEditor.id && /*#__PURE__*/React.createElement("button", {
        onClick: async () => {
          setStoryBusy(true);
          const ok = await deleteCustomTemplate(storyEditor.id);
          setStoryBusy(false);
          if (ok) setStoryEditor(null);
        },
        disabled: storyBusy,
        className: "w-full bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-300 font-bold py-2 rounded-xl text-sm"
      }, "\uD83D\uDDD1\uFE0F Supprimer ce template")))));
    }
    return (
      /*#__PURE__*/
      // z-[9999] : passe au-dessus des panes Leaflet (z-index jusqu'à ~1000)
      React.createElement("div", {
        className: "fixed inset-0 bg-black bg-opacity-90 flex items-center justify-center z-[9999] p-0 sm:p-4"
      }, /*#__PURE__*/React.createElement("div", {
        className: "bg-white dark:bg-slate-800 rounded-none sm:rounded-2xl w-full h-full sm:h-auto sm:max-w-md sm:max-h-[92vh] overflow-hidden flex flex-col"
      }, /*#__PURE__*/React.createElement("div", {
        className: "bg-gradient-to-r from-purple-600 to-pink-600 text-white p-4 sm:p-6 rounded-none sm:rounded-t-2xl flex items-center justify-between flex-shrink-0"
      }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
        className: "font-bold text-lg"
      }, "\uD83D\uDCF1 Story Instagram"), /*#__PURE__*/React.createElement("p", {
        className: "text-sm text-white/80"
      }, activeStory.bird.nom_francais)), /*#__PURE__*/React.createElement("button", {
        onClick: close,
        className: "text-white/80 hover:text-white text-xl px-2"
      }, "\u2715")), /*#__PURE__*/React.createElement("div", {
        className: "p-4 sm:p-6 space-y-4 flex-1 min-h-0 overflow-y-auto overscroll-contain thin-scroll"
      }, /*#__PURE__*/React.createElement("div", {
        className: "mx-auto w-48 aspect-[9/16] overflow-hidden rounded-xl border-4 border-gray-200 dark:border-slate-600 shadow-lg relative bg-gray-100"
      }, storyPreview ? /*#__PURE__*/React.createElement("img", {
        src: storyPreview,
        alt: "Aper\xE7u du design",
        className: "w-full h-full object-cover"
      }) : /*#__PURE__*/React.createElement("div", {
        className: "absolute inset-0 flex items-center justify-center"
      }, /*#__PURE__*/React.createElement("div", {
        className: "text-2xl animate-pulse"
      }, "\u23F3"))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("p", {
        className: "font-bold text-sm mb-2 text-gray-700 dark:text-white"
      }, "Choisissez un design"), /*#__PURE__*/React.createElement("div", {
        className: "grid grid-cols-2 gap-2"
      }, storyTemplates.map(t => /*#__PURE__*/React.createElement("button", {
        key: t.id,
        onClick: () => setStoryTemplate(t.id),
        className: `px-3 py-2 rounded-lg font-bold text-sm transition border-2 ${storyTemplate === t.id ? 'border-purple-500 bg-purple-50 dark:bg-purple-900 text-purple-700 dark:text-white' : 'border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-300 hover:border-purple-300'}`
      }, t.emoji, " ", t.name)), customTemplates.map(t => /*#__PURE__*/React.createElement("button", {
        key: t.id,
        onClick: () => setStoryTemplate(t.id),
        className: `px-3 py-2 rounded-lg font-bold text-sm transition border-2 ${storyTemplate === t.id ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-900 text-indigo-700 dark:text-white' : 'border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-300 hover:border-indigo-300'}`
      }, /*#__PURE__*/React.createElement("span", {
        className: "flex items-center justify-between w-full"
      }, /*#__PURE__*/React.createElement("span", {
        className: "truncate"
      }, "\u2B50 ", t.name), /*#__PURE__*/React.createElement("span", {
        role: "button",
        tabIndex: 0,
        onClick: e => {
          e.stopPropagation();
          setStoryEditor({
            id: t.id,
            name: t.name,
            config: {
              ...defaultCustomConfig,
              ...(t.config || {})
            }
          });
        },
        onKeyDown: e => e.stopPropagation(),
        className: "text-gray-400 hover:text-indigo-600 flex-shrink-0",
        title: "Modifier ce template"
      }, "\u270F\uFE0F")))), /*#__PURE__*/React.createElement("button", {
        onClick: () => setStoryEditor({
          id: null,
          name: 'Mon template',
          config: {
            ...defaultCustomConfig
          }
        }),
        className: "px-3 py-2 rounded-lg font-bold text-sm transition border-2 border-dashed border-purple-400 text-purple-600 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-900"
      }, "\uFF0B Cr\xE9er"))), /*#__PURE__*/React.createElement("div", {
        className: "space-y-2"
      }, /*#__PURE__*/React.createElement("button", {
        onClick: async () => {
          setStoryBusy(true);
          await shareStory(storyTemplate, activeStory.photo, activeStory.bird);
          setStoryBusy(false);
        },
        disabled: storyBusy,
        className: "w-full bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-bold py-3 rounded-xl transition disabled:opacity-50 flex items-center justify-center gap-2"
      }, storyBusy ? '⏳ Génération...' : '📤 Partager'), /*#__PURE__*/React.createElement("button", {
        onClick: async () => {
          setStoryBusy(true);
          await downloadStory(storyTemplate, activeStory.photo, activeStory.bird);
          setStoryBusy(false);
        },
        disabled: storyBusy,
        className: "w-full bg-gray-200 dark:bg-slate-600 text-gray-700 dark:text-white font-bold py-3 rounded-xl hover:bg-gray-300 dark:hover:bg-slate-500 transition disabled:opacity-50"
      }, "\u2B07\uFE0F T\xE9l\xE9charger l'image")), storyHint ? /*#__PURE__*/React.createElement("div", {
        className: "bg-yellow-50 dark:bg-yellow-900 border border-yellow-300 dark:border-yellow-700 rounded-lg p-3"
      }, /*#__PURE__*/React.createElement("p", {
        className: "text-xs text-yellow-800 dark:text-yellow-200 text-center font-medium"
      }, "\uD83D\uDCA1 ", storyHint)) : /*#__PURE__*/React.createElement("p", {
        className: "text-xs text-gray-500 dark:text-gray-400 text-center"
      }, "\xAB Partager \xBB ouvre le panneau de partage du t\xE9l\xE9phone : choisissez Instagram (story ou message), WhatsApp, Messages\u2026 Sinon, l'image est t\xE9l\xE9charg\xE9e."))))
    );
  };
  // Garde : seulement pour les vues qui affichent tout le compte (gallery/stats/map/capture/edit),
  // et uniquement pendant le chargement effectif (loadingPhotos). La vue détail charge par oiseau
  // (loadBirdPhotos) et n'est donc pas bloquée ici.
  const fullPhotoViews = ['gallery', 'stats', 'map', 'capture', 'edit'];
  if (user && fullPhotoViews.includes(view) && !photosLoaded && !photosError && loadingPhotos) {
    return /*#__PURE__*/React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4 flex items-center justify-center`
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-center"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-5xl mb-4"
    }, "\u23F3"), /*#__PURE__*/React.createElement("p", {
      className: `${currentTheme.text}`
    }, "Chargement de vos photos...")));
  }

  // Vue Authentification
  if (view === 'auth') {
    return /*#__PURE__*/React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4 flex items-center justify-center`
    }, /*#__PURE__*/React.createElement("div", {
      className: "max-w-md w-full"
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-center gap-3 mb-4"
    }, /*#__PURE__*/React.createElement("div", {
      className: "w-16 h-16 bg-blue-400 rounded-full border-4 border-white shadow-lg relative"
    }, /*#__PURE__*/React.createElement("div", {
      className: "absolute inset-2 bg-blue-300 rounded-full"
    }), /*#__PURE__*/React.createElement("div", {
      className: "absolute inset-3 bg-white rounded-full opacity-30"
    })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h1", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "BIRDEX"), /*#__PURE__*/React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, "Version Naturaliste"))), /*#__PURE__*/React.createElement("div", {
      className: "mt-4 flex gap-2 justify-center"
    }, Object.keys(themes).map(themeKey => /*#__PURE__*/React.createElement("button", {
      key: themeKey,
      onClick: () => setTheme(themeKey),
      className: `px-3 py-1 rounded text-xs font-bold transition ${theme === themeKey ? 'bg-white bg-opacity-30 text-white' : 'bg-black bg-opacity-20 text-white opacity-60 hover:opacity-100'}`
    }, themes[themeKey].name)))), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6`
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex gap-2 mb-6"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setAuthMode('login'),
      className: `flex-1 py-2 px-4 rounded font-bold transition ${authMode === 'login' ? currentTheme.btnPrimary : currentTheme.btnSecondary}`
    }, "Connexion"), /*#__PURE__*/React.createElement("button", {
      onClick: () => setAuthMode('register'),
      className: `flex-1 py-2 px-4 rounded font-bold transition ${authMode === 'register' ? currentTheme.btnPrimary : currentTheme.btnSecondary}`
    }, "Inscription")), authError && /*#__PURE__*/React.createElement("div", {
      className: "bg-red-100 border-2 border-red-400 text-red-700 p-3 rounded mb-4"
    }, authError), authMode === 'login' ? /*#__PURE__*/React.createElement("form", {
      onSubmit: handleLogin,
      className: "space-y-4"
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Nom d'utilisateur"), /*#__PURE__*/React.createElement("input", {
      type: "text",
      name: "username",
      required: true,
      className: "w-full p-2 border-2 border-gray-300 rounded focus:outline-none focus:border-red-500",
      placeholder: "Votre nom d'utilisateur"
    })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Mot de passe"), /*#__PURE__*/React.createElement("div", {
      className: "relative"
    }, /*#__PURE__*/React.createElement("input", {
      type: showPassword ? "text" : "password",
      name: "password",
      required: true,
      className: "w-full p-2 pr-10 border-2 border-gray-300 rounded focus:outline-none focus:border-red-500",
      placeholder: "Votre mot de passe"
    }), /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: () => setShowPassword(!showPassword),
      className: "absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700",
      title: showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"
    }, showPassword ? '🙈' : '👁️'))), /*#__PURE__*/React.createElement("button", {
      type: "submit",
      className: `w-full ${currentTheme.btnPrimary} py-3 rounded-lg font-bold transition`
    }, "Se connecter")) : /*#__PURE__*/React.createElement("form", {
      onSubmit: handleRegister,
      className: "space-y-4"
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Nom d'utilisateur"), /*#__PURE__*/React.createElement("input", {
      type: "text",
      name: "username",
      required: true,
      minLength: "3",
      className: "w-full p-2 border-2 border-gray-300 rounded focus:outline-none focus:border-red-500",
      placeholder: "Minimum 3 caract\xE8res"
    })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Mot de passe"), /*#__PURE__*/React.createElement("div", {
      className: "relative"
    }, /*#__PURE__*/React.createElement("input", {
      type: showPassword ? "text" : "password",
      name: "password",
      required: true,
      minLength: "6",
      className: "w-full p-2 pr-10 border-2 border-gray-300 rounded focus:outline-none focus:border-red-500",
      placeholder: "Minimum 6 caract\xE8res"
    }), /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: () => setShowPassword(!showPassword),
      className: "absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700",
      title: showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"
    }, showPassword ? '🙈' : '👁️'))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Confirmer le mot de passe"), /*#__PURE__*/React.createElement("div", {
      className: "relative"
    }, /*#__PURE__*/React.createElement("input", {
      type: showPassword ? "text" : "password",
      name: "confirmPassword",
      required: true,
      minLength: "6",
      className: "w-full p-2 pr-10 border-2 border-gray-300 rounded focus:outline-none focus:border-red-500",
      placeholder: "Retapez votre mot de passe"
    }), /*#__PURE__*/React.createElement("button", {
      type: "button",
      onClick: () => setShowPassword(!showPassword),
      className: "absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700",
      title: showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"
    }, showPassword ? '🙈' : '👁️'))), /*#__PURE__*/React.createElement("button", {
      type: "submit",
      className: `w-full ${currentTheme.btnSuccess} py-3 rounded-lg font-bold transition`
    }, "S'inscrire")))));
  }

  // Vue Liste
  if (view === 'list') {
    return /*#__PURE__*/React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, /*#__PURE__*/React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6 relative`
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between mb-4"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center gap-3"
    }, /*#__PURE__*/React.createElement("div", {
      className: "w-16 h-16 bg-blue-400 rounded-full border-4 border-white shadow-lg relative"
    }, /*#__PURE__*/React.createElement("div", {
      className: "absolute inset-2 bg-blue-300 rounded-full"
    }), /*#__PURE__*/React.createElement("div", {
      className: "absolute inset-3 bg-white rounded-full opacity-30"
    })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h1", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "BIRDEX"), /*#__PURE__*/React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, "Version Naturaliste"), user && /*#__PURE__*/React.createElement("p", {
      className: `${currentTheme.accent} text-xs flex items-center gap-1`
    }, /*#__PURE__*/React.createElement(User, {
      size: 12
    }), " ", user.username))), /*#__PURE__*/React.createElement("div", {
      className: "flex flex-col items-end gap-2"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex gap-2"
    }, /*#__PURE__*/React.createElement("div", {
      className: "w-3 h-3 bg-red-500 rounded-full"
    }), /*#__PURE__*/React.createElement("div", {
      className: "w-3 h-3 bg-yellow-400 rounded-full"
    }), /*#__PURE__*/React.createElement("div", {
      className: "w-3 h-3 bg-green-400 rounded-full"
    })), user && /*#__PURE__*/React.createElement("button", {
      onClick: handleLogout,
      className: `${currentTheme.text} text-xs ${currentTheme.textSecondary} transition flex items-center gap-1`,
      title: "Se d\xE9connecter"
    }, /*#__PURE__*/React.createElement(LogOut, {
      size: 14
    }), " D\xE9connexion"))), /*#__PURE__*/React.createElement("div", {
      className: "mb-4 flex gap-2 justify-center"
    }, Object.keys(themes).map(themeKey => /*#__PURE__*/React.createElement("button", {
      key: themeKey,
      onClick: () => updateTheme(themeKey),
      className: `px-3 py-1 rounded text-xs font-bold transition ${theme === themeKey ? 'bg-white bg-opacity-30 text-white' : 'bg-black bg-opacity-20 text-white opacity-60 hover:opacity-100'}`
    }, themes[themeKey].name))), /*#__PURE__*/React.createElement("div", {
      className: "bg-black bg-opacity-30 rounded-lg p-3 flex justify-around text-white"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-center"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-2xl font-bold"
    }, discoveredCount), /*#__PURE__*/React.createElement("div", {
      className: "text-xs opacity-80"
    }, "D\xE9couverts")), /*#__PURE__*/React.createElement("div", {
      className: "text-center"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-2xl font-bold"
    }, birds.length), /*#__PURE__*/React.createElement("div", {
      className: "text-xs opacity-80"
    }, "Total")), /*#__PURE__*/React.createElement("div", {
      className: "text-center"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-2xl font-bold"
    }, totalPhotos), /*#__PURE__*/React.createElement("div", {
      className: "text-xs opacity-80"
    }, "Photos")))), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.bgNav} p-2 flex gap-2 relative`
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('stats'),
      className: `flex-1 min-w-0 ${currentTheme.btnSecondary} py-2 px-2 rounded font-bold transition flex items-center justify-center gap-1 text-xs sm:text-sm`
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-2xl"
    }, "\uD83D\uDCCA"), /*#__PURE__*/React.createElement("span", {
      className: "hidden sm:inline"
    }, "STATS")), /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('gallery'),
      className: `flex-1 min-w-0 ${currentTheme.btnSecondary} py-2 px-2 rounded font-bold transition flex items-center justify-center gap-1 text-xs sm:text-sm`
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-2xl"
    }, "\uD83D\uDDBC\uFE0F"), /*#__PURE__*/React.createElement("span", {
      className: "hidden sm:inline"
    }, "GALERIE")), /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('map'),
      className: `flex-1 min-w-0 ${currentTheme.btnSecondary} py-2 px-2 rounded font-bold transition flex items-center justify-center gap-1 text-xs sm:text-sm`
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-2xl"
    }, "\uD83D\uDDFA\uFE0F"), /*#__PURE__*/React.createElement("span", {
      className: "hidden sm:inline"
    }, "CARTE")), /*#__PURE__*/React.createElement("div", {
      className: "relative flex-shrink-0"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setShowDropdownMenu(!showDropdownMenu),
      className: `${currentTheme.btnSecondary} py-2 px-3 sm:px-4 rounded font-bold transition flex items-center justify-center text-lg`
    }, "\u2630"), showDropdownMenu && /*#__PURE__*/React.createElement("div", {
      className: `absolute right-0 top-12 ${theme === 'dark' ? 'bg-slate-700' : 'bg-white'} border-2 ${currentTheme.border} rounded-lg shadow-xl z-50 min-w-[150px]`
    }, /*#__PURE__*/React.createElement("a", {
      href: "/profiles",
      target: "_blank",
      rel: "noopener noreferrer",
      className: `block w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-slate-100' : 'hover:bg-gray-100 text-gray-800'} transition font-bold border-b ${currentTheme.border}`
    }, "\uD83C\uDF0D Annuaire"), /*#__PURE__*/React.createElement("button", {
      onClick: () => {
        setView('share');
        setShowDropdownMenu(false);
      },
      className: `w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-slate-100' : 'hover:bg-gray-100 text-gray-800'} transition font-bold border-b ${currentTheme.border}`
    }, "\uD83D\uDD17 Partager"), /*#__PURE__*/React.createElement("button", {
      onClick: () => {
        setView('settings');
        setShowDropdownMenu(false);
      },
      className: `w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-slate-100' : 'hover:bg-gray-100 text-gray-800'} transition font-bold border-b ${currentTheme.border}`
    }, "\u2699\uFE0F Param\xE8tres"), user?.is_admin && /*#__PURE__*/React.createElement("button", {
      onClick: () => {
        setView('admin');
        setShowDropdownMenu(false);
      },
      className: `w-full text-left px-4 py-3 ${theme === 'dark' ? 'hover:bg-slate-600 text-slate-100' : 'hover:bg-gray-100 text-gray-800'} transition font-bold rounded-b-lg`
    }, "\uD83D\uDC64 Admin")))), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.card} p-4 border-4 ${currentTheme.border}`
    }, /*#__PURE__*/React.createElement("div", {
      className: "relative"
    }, /*#__PURE__*/React.createElement(Search, {
      className: "absolute left-3 top-3 text-gray-400",
      size: 20
    }), /*#__PURE__*/React.createElement("input", {
      type: "text",
      placeholder: "Rechercher un oiseau...",
      value: searchTerm,
      onChange: e => setSearchTerm(e.target.value),
      className: `w-full pl-10 pr-4 py-2 border-2 ${currentTheme.border} rounded-lg focus:outline-none focus:border-blue-500 ${theme === 'dark' ? 'bg-gray-700 text-white' : 'bg-white text-gray-900'}`
    }))), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} max-h-[500px] overflow-y-auto`
    }, filteredBirds.map((bird, idx) => {
      const isDiscovered = discoveries[bird.number];
      const showRegionHeader = idx === 0 || bird.regionName !== filteredBirds[idx - 1].regionName;
      return /*#__PURE__*/React.createElement(React.Fragment, {
        key: bird.number
      }, showRegionHeader && /*#__PURE__*/React.createElement("div", {
        className: `sticky top-0 ${currentTheme.gradient} ${currentTheme.text} px-4 py-2 font-bold text-sm border-b-2 ${currentTheme.border} z-10`
      }, "\uD83C\uDF0D ", bird.regionName), /*#__PURE__*/React.createElement("div", {
        onClick: () => {
          setSelectedBird(bird);
          setView('detail');
        },
        className: `flex items-center p-4 border-b-2 ${currentTheme.border} cursor-pointer transition ${theme === 'dark' ? 'hover:bg-slate-700' : theme === 'white' ? 'hover:bg-blue-50' : 'hover:bg-red-50'} ${!isDiscovered ? 'opacity-50' : ''}`
      }, /*#__PURE__*/React.createElement("div", {
        className: `w-16 ${theme === 'dark' ? 'text-slate-400' : 'text-gray-500'} font-bold`
      }, "#", bird.number), /*#__PURE__*/React.createElement("div", {
        className: "flex-1"
      }, /*#__PURE__*/React.createElement("div", {
        className: `font-bold ${!isDiscovered ? 'text-gray-400' : theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
      }, bird.nom_francais), /*#__PURE__*/React.createElement("div", {
        className: `text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-gray-500'} italic`
      }, isDiscovered ? bird.nom_scientifique : '???')), isDiscovered && /*#__PURE__*/React.createElement("div", {
        className: "flex items-center gap-2 text-sm text-gray-600"
      }, /*#__PURE__*/React.createElement(Camera, {
        size: 16
      }), discoveries[bird.number].photos?.length || 0)));
    }))));
  }

  // Vue Statistiques
  if (view === 'stats') {
    // Calculer les statistiques géographiques
    const geoStats = {};
    let totalPhotosByGeo = 0;
    Object.entries(discoveries).forEach(([birdNumber, birdData]) => {
      if (birdData.photos) {
        birdData.photos.forEach(photo => {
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
    const regions = geoFilter.country && geoStats[geoFilter.country] ? Object.keys(geoStats[geoFilter.country].regions).sort() : [];
    return /*#__PURE__*/React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, /*#__PURE__*/React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('list'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, /*#__PURE__*/React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), /*#__PURE__*/React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "Statistiques")), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-6`
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.gradient} rounded-lg p-6 ${currentTheme.text}`
    }, /*#__PURE__*/React.createElement("h3", {
      className: "text-lg font-bold mb-4"
    }, "Progression"), /*#__PURE__*/React.createElement("div", {
      className: "space-y-4"
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
      className: "flex justify-between mb-2"
    }, /*#__PURE__*/React.createElement("span", null, "Oiseaux d\xE9couverts"), /*#__PURE__*/React.createElement("span", {
      className: "font-bold"
    }, discoveredCount, " / ", birds.length)), /*#__PURE__*/React.createElement("div", {
      className: "w-full bg-white bg-opacity-30 rounded-full h-4"
    }, /*#__PURE__*/React.createElement("div", {
      className: "bg-yellow-400 h-4 rounded-full transition-all",
      style: {
        width: `${discoveredCount / birds.length * 100}%`
      }
    }))), /*#__PURE__*/React.createElement("div", {
      className: "text-center text-3xl font-bold"
    }, Math.round(discoveredCount / birds.length * 100), "%"))), /*#__PURE__*/React.createElement("div", {
      className: "grid grid-cols-2 gap-4"
    }, /*#__PURE__*/React.createElement("div", {
      className: "bg-blue-100 rounded-lg p-4 text-center"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-3xl font-bold text-blue-600"
    }, totalPhotos), /*#__PURE__*/React.createElement("div", {
      className: "text-sm text-blue-800"
    }, "Photos prises")), /*#__PURE__*/React.createElement("div", {
      className: "bg-green-100 rounded-lg p-4 text-center"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-3xl font-bold text-green-600"
    }, discoveredCount), /*#__PURE__*/React.createElement("div", {
      className: "text-sm text-green-800"
    }, "Esp\xE8ces trouv\xE9es"))), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.gradient} rounded-lg p-4`
    }, /*#__PURE__*/React.createElement("h4", {
      className: `font-bold mb-3 flex items-center gap-2 ${currentTheme.text}`
    }, "\uD83D\uDDFA\uFE0F Progression par r\xE9gion du monde"), /*#__PURE__*/React.createElement("div", {
      className: "space-y-2"
    }, ['France', 'Europe', 'Afrique', 'Asie', 'Proche-Orient', 'Amérique du Nord', 'Océanie'].map(regionName => {
      const regionBirds = birds.filter(b => b.regionName === regionName);
      const regionDiscovered = regionBirds.filter(b => discoveries[b.number]);
      const regionTotal = regionBirds.length;
      const regionPercentage = regionTotal > 0 ? Math.round(regionDiscovered.length / regionTotal * 100) : 0;
      if (regionTotal === 0) return null;
      return /*#__PURE__*/React.createElement("div", {
        key: regionName,
        className: "bg-white bg-opacity-20 p-3 rounded shadow"
      }, /*#__PURE__*/React.createElement("div", {
        className: "flex items-center justify-between mb-2"
      }, /*#__PURE__*/React.createElement("span", {
        className: "font-semibold text-white"
      }, regionName), /*#__PURE__*/React.createElement("span", {
        className: "text-sm font-bold text-white text-opacity-90"
      }, regionDiscovered.length, " / ", regionTotal)), /*#__PURE__*/React.createElement("div", {
        className: "w-full bg-white bg-opacity-30 rounded-full h-3"
      }, /*#__PURE__*/React.createElement("div", {
        className: "bg-yellow-300 h-3 rounded-full transition-all",
        style: {
          width: `${regionPercentage}%`
        }
      })), /*#__PURE__*/React.createElement("div", {
        className: "text-xs text-white text-opacity-80 mt-1 text-right"
      }, regionPercentage, "% compl\xE9t\xE9"));
    }))), totalPhotosByGeo > 0 && /*#__PURE__*/React.createElement("div", {
      className: "bg-purple-50 dark:bg-purple-900 rounded-lg p-4"
    }, /*#__PURE__*/React.createElement("h4", {
      className: "font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83C\uDF0D Statistiques g\xE9ographiques"), geoDisplayMode === 'all' && /*#__PURE__*/React.createElement("div", {
      className: "space-y-2"
    }, countries.map(country => /*#__PURE__*/React.createElement("div", {
      key: country,
      className: "bg-white dark:bg-purple-800 p-3 rounded shadow"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between mb-1"
    }, /*#__PURE__*/React.createElement("span", {
      className: `font-semibold ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, country), /*#__PURE__*/React.createElement("span", {
      className: "text-sm text-gray-600 dark:text-gray-300"
    }, geoStats[country].count, " obs \u2022 ", geoStats[country].species.size, " esp.")), /*#__PURE__*/React.createElement("div", {
      className: "text-xs text-gray-500 dark:text-gray-400"
    }, Object.keys(geoStats[country].regions).length, " r\xE9gion(s)")))), geoDisplayMode === 'country' && geoFilter.country && /*#__PURE__*/React.createElement("div", {
      className: "space-y-2"
    }, /*#__PURE__*/React.createElement("div", {
      className: "bg-white dark:bg-purple-800 p-3 rounded shadow mb-3"
    }, /*#__PURE__*/React.createElement("div", {
      className: `font-bold text-lg ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, geoFilter.country), /*#__PURE__*/React.createElement("div", {
      className: "text-sm text-gray-600 dark:text-gray-300"
    }, geoStats[geoFilter.country].count, " observations \u2022 ", geoStats[geoFilter.country].species.size, " esp\xE8ces")), Object.entries(geoStats[geoFilter.country].regions).map(([region, data]) => /*#__PURE__*/React.createElement("div", {
      key: region,
      className: "bg-white dark:bg-purple-800 p-2 rounded shadow"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between"
    }, /*#__PURE__*/React.createElement("span", {
      className: `font-semibold text-sm ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, region), /*#__PURE__*/React.createElement("span", {
      className: "text-xs text-gray-600 dark:text-gray-300"
    }, data.count, " obs \u2022 ", data.species.size, " esp."))))), geoDisplayMode === 'region' && geoFilter.country && geoFilter.region && /*#__PURE__*/React.createElement("div", {
      className: "bg-white dark:bg-purple-800 p-3 rounded shadow"
    }, /*#__PURE__*/React.createElement("div", {
      className: "font-bold"
    }, geoFilter.region, ", ", geoFilter.country), /*#__PURE__*/React.createElement("div", {
      className: "text-sm text-gray-600 dark:text-gray-300 mt-1"
    }, geoStats[geoFilter.country].regions[geoFilter.region].count, " observations"), /*#__PURE__*/React.createElement("div", {
      className: "text-sm text-gray-600 dark:text-gray-300"
    }, geoStats[geoFilter.country].regions[geoFilter.region].species.size, " esp\xE8ces diff\xE9rentes"))), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.gradient} rounded-lg p-4`
    }, /*#__PURE__*/React.createElement("h4", {
      className: `font-bold mb-3 ${currentTheme.text}`
    }, "Derni\xE8res d\xE9couvertes"), /*#__PURE__*/React.createElement("div", {
      className: "space-y-2"
    }, Object.entries(discoveries).slice(-5).reverse().map(([number, data]) => {
      const bird = birds.find(b => b.number === number);
      const lastPhoto = data.photos?.[data.photos.length - 1];
      return /*#__PURE__*/React.createElement("div", {
        key: number,
        className: "flex items-center gap-3 bg-white bg-opacity-20 p-2 rounded"
      }, /*#__PURE__*/React.createElement("div", {
        className: "text-sm text-white text-opacity-80"
      }, "#", number), /*#__PURE__*/React.createElement("div", {
        className: "flex-1"
      }, /*#__PURE__*/React.createElement("div", {
        className: "font-semibold text-sm text-white"
      }, bird?.nom_francais), /*#__PURE__*/React.createElement("div", {
        className: "text-xs text-white text-opacity-70"
      }, lastPhoto?.date, lastPhoto?.country && ` • ${lastPhoto.region}, ${lastPhoto.country}`)));
    }))))));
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
    const allCountries = [...new Set(Object.values(discoveries).flatMap(d => d.photos?.filter(p => p.country).map(p => p.country) || []))].sort();
    const allRegions = geoFilter.country ? [...new Set(Object.values(discoveries).flatMap(d => d.photos?.filter(p => p.country === geoFilter.country && p.region).map(p => p.region) || []))].sort() : [];
    return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, /*#__PURE__*/React.createElement("div", {
      className: "max-w-4xl mx-auto"
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('list'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, /*#__PURE__*/React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), /*#__PURE__*/React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "Galerie Photos"), /*#__PURE__*/React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, allPhotos.length, " photo(s) ", geoFilter.country ? `(filtrée${geoFilter.region ? ' par région' : ' par pays'})` : 'au total')), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6`
    }, allCountries.length > 0 && /*#__PURE__*/React.createElement("div", {
      className: "bg-blue-50 dark:bg-blue-900 rounded-lg p-4 mb-6"
    }, /*#__PURE__*/React.createElement("h4", {
      className: "font-bold mb-3 text-gray-800 dark:text-white"
    }, "\uD83C\uDF0D Filtrer par localisation"), /*#__PURE__*/React.createElement("div", {
      className: "grid grid-cols-1 md:grid-cols-2 gap-3"
    }, /*#__PURE__*/React.createElement("select", {
      value: geoFilter.country,
      onChange: e => setGeoFilter({
        country: e.target.value,
        region: ''
      }),
      className: "w-full p-2 border-2 border-blue-300 rounded"
    }, /*#__PURE__*/React.createElement("option", {
      value: ""
    }, "Tous les pays"), allCountries.map(country => /*#__PURE__*/React.createElement("option", {
      key: country,
      value: country
    }, country))), geoFilter.country && allRegions.length > 0 && /*#__PURE__*/React.createElement("select", {
      value: geoFilter.region,
      onChange: e => setGeoFilter({
        ...geoFilter,
        region: e.target.value
      }),
      className: "w-full p-2 border-2 border-blue-300 rounded"
    }, /*#__PURE__*/React.createElement("option", {
      value: ""
    }, "Toutes les r\xE9gions"), allRegions.map(region => /*#__PURE__*/React.createElement("option", {
      key: region,
      value: region
    }, region)))), (geoFilter.country || geoFilter.region) && /*#__PURE__*/React.createElement("button", {
      onClick: () => setGeoFilter({
        country: '',
        region: ''
      }),
      className: `mt-3 ${currentTheme.btnSecondary} py-2 px-4 rounded font-bold text-sm`
    }, "\u2715 R\xE9initialiser les filtres")), allPhotos.length === 0 ? /*#__PURE__*/React.createElement("div", {
      className: "text-center py-12"
    }, /*#__PURE__*/React.createElement(Camera, {
      size: 48,
      className: "mx-auto mb-4 text-gray-400"
    }), /*#__PURE__*/React.createElement("p", {
      className: "text-gray-500"
    }, "Aucune photo pour le moment."), /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-gray-400 mt-2"
    }, "Commencez \xE0 capturer des oiseaux pour remplir votre galerie !")) : /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
      className: "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
    }, paginatedPhotos.map((item, idx) => /*#__PURE__*/React.createElement("div", {
      key: `${item.birdNumber}-${item.photoIdx}`,
      className: "bg-gray-100 rounded-lg overflow-hidden hover:shadow-xl transition-shadow"
    }, /*#__PURE__*/React.createElement("div", {
      className: "relative cursor-pointer h-48"
    }, /*#__PURE__*/React.createElement(LazyImage, {
      src: item.photo.photo_url || item.photo.photo,
      alt: item.bird.nom_francais,
      className: "w-full h-48",
      onClick: () => setImageViewer({
        src: item.photo.photo_url || item.photo.photo,
        title: `${item.bird.nom_francais} - ${item.photo.date}`
      })
    }), /*#__PURE__*/React.createElement("div", {
      className: "absolute top-2 left-2 bg-black bg-opacity-70 text-white px-2 py-1 rounded text-xs font-bold"
    }, "#", item.bird.number), item.photo.sex && /*#__PURE__*/React.createElement("div", {
      className: `absolute top-2 right-2 px-2 py-1 rounded text-xs font-bold ${item.photo.sex === 'male' ? 'bg-blue-500 text-white' : item.photo.sex === 'female' ? 'bg-pink-500 text-white' : 'bg-gray-500 text-white'}`
    }, item.photo.sex === 'male' ? '♂' : item.photo.sex === 'female' ? '♀' : '?')), /*#__PURE__*/React.createElement("div", {
      className: "p-3 cursor-pointer hover:bg-gray-200 transition",
      onClick: () => {
        setSelectedBird(item.bird);
        setView('detail');
      }
    }, /*#__PURE__*/React.createElement("div", {
      className: "font-bold text-sm mb-1"
    }, item.bird.nom_francais), /*#__PURE__*/React.createElement("div", {
      className: "text-xs text-gray-500 italic mb-2"
    }, item.bird.nom_scientifique), /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between text-xs text-gray-600"
    }, /*#__PURE__*/React.createElement("span", null, item.photo.date), item.photo.coordinates && /*#__PURE__*/React.createElement("span", {
      className: "flex items-center gap-1"
    }, /*#__PURE__*/React.createElement(MapPin, {
      size: 10
    }), "GPS")), item.photo.country && /*#__PURE__*/React.createElement("div", {
      className: "text-xs text-gray-500 mt-1 truncate"
    }, "\uD83C\uDF0D ", item.photo.region, ", ", item.photo.country), item.photo.location && /*#__PURE__*/React.createElement("div", {
      className: "text-xs text-gray-500 mt-1 truncate"
    }, "\uD83D\uDCCD ", item.photo.location), item.photo.note && /*#__PURE__*/React.createElement("div", {
      className: "text-xs text-gray-700 bg-yellow-50 p-2 rounded border border-yellow-200 mt-2 line-clamp-2"
    }, item.photo.note))))), totalPages > 1 && /*#__PURE__*/React.createElement("div", {
      className: "mt-8 flex justify-center items-center gap-2 flex-wrap"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setGalleryPage(Math.max(1, galleryPage - 1)),
      disabled: galleryPage === 1,
      className: `px-4 py-2 rounded font-bold ${galleryPage === 1 ? 'bg-gray-300 text-gray-500 cursor-not-allowed' : currentTheme.btnPrimary + ' hover:opacity-80'}`
    }, "\u2190 Pr\xE9c\xE9dent"), /*#__PURE__*/React.createElement("div", {
      className: "flex gap-1"
    }, Array.from({
      length: totalPages
    }, (_, i) => i + 1).map(page => {
      // Afficher seulement 5 pages autour de la page actuelle pour les grands nombres
      if (totalPages <= 7 || page === 1 || page === totalPages || page >= galleryPage - 2 && page <= galleryPage + 2) {
        return /*#__PURE__*/React.createElement("button", {
          key: page,
          onClick: () => setGalleryPage(page),
          className: `w-10 h-10 rounded font-bold ${page === galleryPage ? currentTheme.btnPrimary : 'bg-gray-200 hover:bg-gray-300'}`
        }, page);
      } else if (page === galleryPage - 3 || page === galleryPage + 3) {
        return /*#__PURE__*/React.createElement("span", {
          key: page,
          className: "px-2"
        }, "...");
      }
      return null;
    })), /*#__PURE__*/React.createElement("button", {
      onClick: () => setGalleryPage(Math.min(totalPages, galleryPage + 1)),
      disabled: galleryPage === totalPages,
      className: `px-4 py-2 rounded font-bold ${galleryPage === totalPages ? 'bg-gray-300 text-gray-500 cursor-not-allowed' : currentTheme.btnPrimary + ' hover:opacity-80'}`
    }, "Suivant \u2192"), /*#__PURE__*/React.createElement("div", {
      className: "w-full text-center mt-2 text-sm text-gray-600"
    }, "Page ", galleryPage, " sur ", totalPages, " (", allPhotos.length, " photo", allPhotos.length > 1 ? 's' : '', " au total)")))))), imageViewer && /*#__PURE__*/React.createElement("div", {
      className: "fixed inset-0 bg-black bg-opacity-95 flex items-center justify-center z-50 p-4",
      onClick: () => setImageViewer(null)
    }, /*#__PURE__*/React.createElement("div", {
      className: "relative max-w-7xl max-h-full",
      onClick: e => e.stopPropagation()
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setImageViewer(null),
      className: "absolute -top-12 right-0 text-white text-3xl hover:text-gray-300 font-bold"
    }, "\u2715"), /*#__PURE__*/React.createElement("img", {
      src: imageViewer.src,
      alt: imageViewer.title,
      className: "max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
    }), /*#__PURE__*/React.createElement("div", {
      className: "text-white text-center mt-4 text-xl font-bold"
    }, imageViewer.title))));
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
    return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, /*#__PURE__*/React.createElement("div", {
      className: "max-w-7xl mx-auto"
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => {
        setSelectedBird(null);
        setView('list');
      },
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, /*#__PURE__*/React.createElement(ChevronLeft, {
      size: 24
    }), "Retour")), /*#__PURE__*/React.createElement("div", {
      className: `grid grid-cols-1 lg:grid-cols-2 gap-0 ${currentTheme.card} border-4 ${currentTheme.border}`
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.card} lg:border-r-4 ${currentTheme.border}`
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.gradient} ${currentTheme.text} p-6`
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between"
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
      className: "text-sm opacity-80"
    }, "#", selectedBird.number), /*#__PURE__*/React.createElement("h2", {
      className: "text-2xl font-bold"
    }, selectedBird.nom_francais), /*#__PURE__*/React.createElement("p", {
      className: "text-sm italic opacity-90"
    }, isDiscovered ? selectedBird.nom_scientifique : '???')), /*#__PURE__*/React.createElement("div", {
      className: `px-4 py-2 rounded-full font-bold ${isDiscovered ? 'bg-green-400' : 'bg-gray-400'}`
    }, isDiscovered ? 'DÉCOUVERT' : 'NON VU'))), isDiscovered ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
      className: "p-6 space-y-4"
    }, /*#__PURE__*/React.createElement("div", {
      className: "bg-yellow-50 rounded-lg p-4 border-2 border-yellow-200"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-2"
    }, "Ma description"), /*#__PURE__*/React.createElement("textarea", {
      value: discoveries[selectedBird.number]?.description || '',
      onChange: e => {
        const newDiscoveries = {
          ...discoveries,
          [selectedBird.number]: {
            ...discoveries[selectedBird.number],
            description: e.target.value
          }
        };
        setDiscoveries(newDiscoveries);
        saveDiscoveries(newDiscoveries);
      },
      placeholder: "Ajoutez vos notes sur cet oiseau (comportement, habitat, observations personnelles...)",
      className: "w-full p-2 border-2 border-yellow-300 rounded resize-none focus:outline-none focus:border-yellow-400",
      rows: "3"
    })), /*#__PURE__*/React.createElement("div", {
      className: "bg-blue-50 rounded-lg p-4"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-2"
    }, "Informations"), /*#__PURE__*/React.createElement("div", {
      className: "space-y-2 text-sm"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex justify-between"
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-gray-600"
    }, "R\xE9gion:"), /*#__PURE__*/React.createElement("span", {
      className: "font-semibold"
    }, "Europe / France")), /*#__PURE__*/React.createElement("div", {
      className: "flex justify-between"
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-gray-600"
    }, "Taille:"), /*#__PURE__*/React.createElement("span", {
      className: "font-semibold"
    }, "Variable selon l'esp\xE8ce")), /*#__PURE__*/React.createElement("div", {
      className: "flex justify-between"
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-gray-600"
    }, "Photos:"), /*#__PURE__*/React.createElement("span", {
      className: "font-semibold"
    }, discoveries[selectedBird.number].photos?.length || 0)))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
      className: `font-bold mb-3 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Mes observations"), /*#__PURE__*/React.createElement("div", {
      className: "grid grid-cols-1 gap-3"
    }, discoveries[selectedBird.number].photos?.map((photo, idx) => /*#__PURE__*/React.createElement("div", {
      key: idx,
      className: "bg-gray-100 rounded-lg overflow-hidden"
    }, /*#__PURE__*/React.createElement("img", {
      src: photo.photo_url || photo.photo,
      alt: `Observation ${idx + 1}`,
      className: "w-full h-48 object-cover cursor-pointer hover:opacity-90 transition",
      onClick: () => setImageViewer({
        src: photo.photo_url || photo.photo,
        title: `${selectedBird.nom_francais} - ${photo.date}`
      })
    }), /*#__PURE__*/React.createElement("div", {
      className: "p-3 space-y-1"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between"
    }, /*#__PURE__*/React.createElement("div", {
      className: "font-semibold text-sm"
    }, photo.date), photo.sex && /*#__PURE__*/React.createElement("div", {
      className: `px-2 py-1 rounded text-xs font-bold ${photo.sex === 'male' ? 'bg-blue-100 text-blue-700' : photo.sex === 'female' ? 'bg-pink-100 text-pink-700' : 'bg-gray-200 text-gray-700'}`
    }, photo.sex === 'male' ? '♂ Mâle' : photo.sex === 'female' ? '♀ Femelle' : '?')), photo.location && /*#__PURE__*/React.createElement("div", {
      className: "text-gray-600 flex items-center gap-1 text-xs"
    }, /*#__PURE__*/React.createElement(MapPin, {
      size: 12
    }), photo.location), photo.note && /*#__PURE__*/React.createElement("div", {
      className: "text-gray-700 text-xs bg-yellow-50 p-2 rounded border border-yellow-200 mt-2"
    }, /*#__PURE__*/React.createElement("span", {
      className: "font-semibold"
    }, "Note:"), " ", photo.note), /*#__PURE__*/React.createElement("button", {
      onClick: () => {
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
      },
      className: "w-full mt-2 bg-blue-500 text-white py-2 px-3 rounded text-xs font-bold hover:bg-blue-600 transition"
    }, "\u270F\uFE0F Modifier cette observation"), /*#__PURE__*/React.createElement("button", {
      onClick: () => {
        setActiveStory({
          photo,
          bird: selectedBird
        });
        setStoryTemplate('classic');
      },
      className: "w-full mt-2 bg-gradient-to-r from-purple-500 to-pink-500 text-white py-2 px-3 rounded text-xs font-bold hover:from-purple-600 hover:to-pink-600 transition flex items-center justify-center gap-1"
    }, "\uD83D\uDCF1 Story Instagram"))))))), /*#__PURE__*/React.createElement("div", {
      className: `p-4 border-t-2 ${currentTheme.border}`
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('capture'),
      className: `w-full ${currentTheme.btnSuccess} py-3 rounded-lg font-bold transition flex items-center justify-center gap-2`
    }, /*#__PURE__*/React.createElement(Camera, {
      size: 20
    }), "Nouvelle observation"))) : /*#__PURE__*/React.createElement("div", {
      className: "p-12 text-center"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-6xl mb-4"
    }, "\u2753"), /*#__PURE__*/React.createElement("p", {
      className: "text-gray-500"
    }, "Cet oiseau n'a pas encore \xE9t\xE9 d\xE9couvert.", /*#__PURE__*/React.createElement("br", null), "Capturez-le pour d\xE9bloquer ses informations !"), /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('capture'),
      className: `mt-6 ${currentTheme.btnPrimary} py-3 px-6 rounded-lg font-bold transition`
    }, "Premi\xE8re capture"))), /*#__PURE__*/React.createElement("div", {
      className: currentTheme.card
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.gradient} ${currentTheme.text} p-4`
    }, /*#__PURE__*/React.createElement("h3", {
      className: "text-lg font-bold flex items-center gap-2"
    }, /*#__PURE__*/React.createElement(MapIcon, {
      size: 20
    }), " Carte des observations"), /*#__PURE__*/React.createElement("p", {
      className: `text-sm ${currentTheme.textSecondary}`
    }, birdObservations.length, " observation(s) g\xE9olocalis\xE9e(s)")), birdObservations.length > 0 ? /*#__PURE__*/React.createElement("div", {
      style: {
        height: '600px',
        width: '100%',
        overflow: 'hidden'
      }
    }, /*#__PURE__*/React.createElement(LeafletMap, {
      observations: birdObservations,
      onMarkerClick: obs => {
        // Optionnel: faire défiler vers la photo correspondante
        console.log('Marker clicked:', obs);
      }
    })) : /*#__PURE__*/React.createElement("div", {
      className: "p-12 text-center",
      style: {
        minHeight: '600px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center'
      }
    }, /*#__PURE__*/React.createElement(MapPin, {
      size: 48,
      className: "mb-4 text-gray-400"
    }), /*#__PURE__*/React.createElement("p", {
      className: "text-gray-500"
    }, "Aucune observation g\xE9olocalis\xE9e pour cet oiseau."), /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-gray-400 mt-2"
    }, "Utilisez le bouton GPS lors de vos captures !")))))), imageViewer && /*#__PURE__*/React.createElement("div", {
      className: "fixed inset-0 bg-black bg-opacity-95 flex items-center justify-center z-50 p-4",
      onClick: () => setImageViewer(null)
    }, /*#__PURE__*/React.createElement("div", {
      className: "relative max-w-7xl max-h-full",
      onClick: e => e.stopPropagation()
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setImageViewer(null),
      className: "absolute -top-12 right-0 text-white text-3xl hover:text-gray-300 font-bold"
    }, "\u2715"), /*#__PURE__*/React.createElement("img", {
      src: imageViewer.src,
      alt: imageViewer.title,
      className: "max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl"
    }), /*#__PURE__*/React.createElement("div", {
      className: "text-white text-center mt-4 text-xl font-bold"
    }, imageViewer.title))), /*#__PURE__*/React.createElement(StoryModal, null));
  }

  // Vue Capture
  if (view === 'capture' && selectedBird) {
    return /*#__PURE__*/React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, /*#__PURE__*/React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('detail'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, /*#__PURE__*/React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), /*#__PURE__*/React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "Nouvelle observation"), /*#__PURE__*/React.createElement("p", {
      className: currentTheme.textSecondary
    }, selectedBird.nom_francais)), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-4`
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Photo *"), /*#__PURE__*/React.createElement("div", {
      className: "border-2 border-dashed border-gray-300 rounded-lg p-8 text-center"
    }, captureData.photoPreview ? /*#__PURE__*/React.createElement("div", {
      className: "relative"
    }, /*#__PURE__*/React.createElement("img", {
      src: captureData.photoPreview,
      alt: "Preview",
      className: "max-h-64 mx-auto rounded"
    }), /*#__PURE__*/React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        photo: null,
        photoPreview: null
      }),
      className: "absolute top-2 right-2 bg-red-500 text-white p-2 rounded-full hover:bg-red-600"
    }, /*#__PURE__*/React.createElement(X, {
      size: 20
    }))) : /*#__PURE__*/React.createElement("label", {
      className: "cursor-pointer"
    }, /*#__PURE__*/React.createElement(Camera, {
      size: 48,
      className: `mx-auto mb-2 ${theme === 'dark' ? 'text-slate-400' : 'text-gray-400'}`
    }), /*#__PURE__*/React.createElement("div", {
      className: theme === 'dark' ? 'text-slate-300' : 'text-gray-600'
    }, "Cliquez pour ajouter une photo"), /*#__PURE__*/React.createElement("input", {
      type: "file",
      accept: "image/*",
      onChange: handlePhotoUpload,
      className: "hidden"
    })))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Date *"), /*#__PURE__*/React.createElement("input", {
      type: "date",
      value: captureData.date,
      onChange: e => setCaptureData({
        ...captureData,
        date: e.target.value
      }),
      className: `w-full p-2 border-2 rounded ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-slate-100' : 'bg-white border-gray-300 text-gray-900'}`
    })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Lieu"), /*#__PURE__*/React.createElement("div", {
      className: "flex gap-2 mb-2"
    }, /*#__PURE__*/React.createElement("input", {
      type: "text",
      value: captureData.location,
      onChange: e => setCaptureData({
        ...captureData,
        location: e.target.value
      }),
      placeholder: "Ex: For\xEAt de Fontainebleau",
      className: `flex-1 p-2 border-2 rounded ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-slate-100 placeholder-slate-400' : 'bg-white border-gray-300 text-gray-900'}`
    }), /*#__PURE__*/React.createElement("button", {
      onClick: getLocation,
      className: "bg-blue-500 text-white px-4 rounded hover:bg-blue-600 transition",
      title: "Utiliser ma position GPS"
    }, /*#__PURE__*/React.createElement(MapPin, {
      size: 20
    }))), /*#__PURE__*/React.createElement("button", {
      onClick: () => setShowMapPicker(true),
      className: "w-full bg-green-500 text-white py-2 px-4 rounded hover:bg-green-600 transition flex items-center justify-center gap-2"
    }, /*#__PURE__*/React.createElement(MapIcon, {
      size: 18
    }), "S\xE9lectionner sur la carte"), captureData.coordinates && /*#__PURE__*/React.createElement("div", {
      className: "text-xs text-gray-500 mt-2 bg-green-50 p-2 rounded border border-green-200"
    }, /*#__PURE__*/React.createElement("span", {
      className: "font-semibold"
    }, "\uD83D\uDCCD Position enregistr\xE9e:"), " ", captureData.coordinates.lat.toFixed(6), ", ", captureData.coordinates.lng.toFixed(6))), showMapPicker && /*#__PURE__*/React.createElement(MapPicker, {
      initialCoords: captureData.coordinates,
      onLocationSelect: coords => {
        setCaptureData({
          ...captureData,
          coordinates: coords
        });
      },
      onClose: () => setShowMapPicker(false)
    }), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Sexe"), /*#__PURE__*/React.createElement("div", {
      className: "flex gap-2"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        sex: 'male'
      }),
      className: `flex-1 py-2 px-4 rounded border-2 font-semibold transition ${captureData.sex === 'male' ? 'bg-blue-500 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`
    }, "\u2642 M\xE2le"), /*#__PURE__*/React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        sex: 'female'
      }),
      className: `flex-1 py-2 px-4 rounded border-2 font-semibold transition ${captureData.sex === 'female' ? 'bg-pink-500 text-white border-pink-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`
    }, "\u2640 Femelle"), /*#__PURE__*/React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        sex: ''
      }),
      className: `flex-1 py-2 px-4 rounded border-2 font-semibold transition ${captureData.sex === '' ? 'bg-gray-500 text-white border-gray-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`
    }, "? Inconnu"))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Note / Observation"), /*#__PURE__*/React.createElement("textarea", {
      value: captureData.note,
      onChange: e => setCaptureData({
        ...captureData,
        note: e.target.value
      }),
      placeholder: "Ajoutez des observations sur cette photo (comportement, particularit\xE9s...)",
      className: `w-full p-2 border-2 rounded resize-none focus:outline-none ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-slate-100 placeholder-slate-400 focus:border-indigo-500' : 'bg-white border-gray-300 text-gray-900 focus:border-red-500'}`,
      rows: "3"
    })), /*#__PURE__*/React.createElement("div", {
      className: "flex gap-2 pt-4"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('detail'),
      className: `flex-1 ${currentTheme.btnSecondary} py-3 rounded-lg font-bold transition`
    }, "Annuler"), /*#__PURE__*/React.createElement("button", {
      onClick: handleCapture,
      disabled: !captureData.photoPreview,
      className: `flex-1 ${currentTheme.btnSuccess} py-3 rounded-lg font-bold transition disabled:bg-gray-300 disabled:cursor-not-allowed`
    }, "Enregistrer")))));
  }

  // Vue Édition
  if (view === 'edit' && selectedBird && editPhotoIndex !== null) {
    return /*#__PURE__*/React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, /*#__PURE__*/React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => {
        setView('detail');
        setEditPhotoIndex(null);
        setCaptureData({
          photo: null,
          photoPreview: null,
          date: new Date().toISOString().split('T')[0],
          location: '',
          coordinates: null,
          sex: '',
          note: ''
        });
      },
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, /*#__PURE__*/React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), /*#__PURE__*/React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "Modifier l'observation"), /*#__PURE__*/React.createElement("p", {
      className: currentTheme.textSecondary
    }, selectedBird.nom_francais)), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-4`
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Photo *"), /*#__PURE__*/React.createElement("div", {
      className: "border-2 border-dashed border-gray-300 rounded-lg p-8 text-center"
    }, captureData.photoPreview ? /*#__PURE__*/React.createElement("div", {
      className: "relative"
    }, /*#__PURE__*/React.createElement("img", {
      src: captureData.photoPreview,
      alt: "Preview",
      className: "max-h-64 mx-auto rounded"
    }), /*#__PURE__*/React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        photo: null,
        photoPreview: null
      }),
      className: "absolute top-2 right-2 bg-red-500 text-white p-2 rounded-full hover:bg-red-600"
    }, /*#__PURE__*/React.createElement(X, {
      size: 20
    }))) : /*#__PURE__*/React.createElement("label", {
      className: "cursor-pointer"
    }, /*#__PURE__*/React.createElement(Camera, {
      size: 48,
      className: "mx-auto mb-2 text-gray-400"
    }), /*#__PURE__*/React.createElement("div", {
      className: "text-gray-600"
    }, "Cliquez pour changer la photo"), /*#__PURE__*/React.createElement("input", {
      type: "file",
      accept: "image/*",
      onChange: handlePhotoUpload,
      className: "hidden"
    })))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Date *"), /*#__PURE__*/React.createElement("input", {
      type: "date",
      value: captureData.date,
      onChange: e => setCaptureData({
        ...captureData,
        date: e.target.value
      }),
      className: `w-full p-2 border-2 rounded ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-slate-100' : 'bg-white border-gray-300 text-gray-900'}`
    })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Lieu"), /*#__PURE__*/React.createElement("div", {
      className: "flex gap-2 mb-2"
    }, /*#__PURE__*/React.createElement("input", {
      type: "text",
      value: captureData.location,
      onChange: e => setCaptureData({
        ...captureData,
        location: e.target.value
      }),
      placeholder: "Ex: For\xEAt de Fontainebleau",
      className: `flex-1 p-2 border-2 rounded ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-slate-100 placeholder-slate-400' : 'bg-white border-gray-300 text-gray-900'}`
    }), /*#__PURE__*/React.createElement("button", {
      onClick: getLocation,
      className: "bg-blue-500 text-white px-4 rounded hover:bg-blue-600 transition",
      title: "Utiliser ma position GPS"
    }, /*#__PURE__*/React.createElement(MapPin, {
      size: 20
    }))), /*#__PURE__*/React.createElement("button", {
      onClick: () => setShowMapPicker(true),
      className: "w-full bg-green-500 text-white py-2 px-4 rounded hover:bg-green-600 transition flex items-center justify-center gap-2"
    }, /*#__PURE__*/React.createElement(MapIcon, {
      size: 18
    }), "S\xE9lectionner sur la carte"), captureData.coordinates && /*#__PURE__*/React.createElement("div", {
      className: "text-xs text-gray-500 mt-2 bg-green-50 p-2 rounded border border-green-200"
    }, /*#__PURE__*/React.createElement("span", {
      className: "font-semibold"
    }, "\uD83D\uDCCD Position enregistr\xE9e:"), " ", captureData.coordinates.lat.toFixed(6), ", ", captureData.coordinates.lng.toFixed(6))), showMapPicker && /*#__PURE__*/React.createElement(MapPicker, {
      initialCoords: captureData.coordinates,
      onLocationSelect: coords => {
        setCaptureData({
          ...captureData,
          coordinates: coords
        });
      },
      onClose: () => setShowMapPicker(false)
    }), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Sexe"), /*#__PURE__*/React.createElement("div", {
      className: "flex gap-2"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        sex: 'male'
      }),
      className: `flex-1 py-2 px-4 rounded border-2 font-semibold transition ${captureData.sex === 'male' ? 'bg-blue-500 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`
    }, "\u2642 M\xE2le"), /*#__PURE__*/React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        sex: 'female'
      }),
      className: `flex-1 py-2 px-4 rounded border-2 font-semibold transition ${captureData.sex === 'female' ? 'bg-pink-500 text-white border-pink-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`
    }, "\u2640 Femelle"), /*#__PURE__*/React.createElement("button", {
      onClick: () => setCaptureData({
        ...captureData,
        sex: ''
      }),
      className: `flex-1 py-2 px-4 rounded border-2 font-semibold transition ${captureData.sex === '' ? 'bg-gray-500 text-white border-gray-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`
    }, "? Inconnu"))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`
    }, "Note / Observation"), /*#__PURE__*/React.createElement("textarea", {
      value: captureData.note,
      onChange: e => setCaptureData({
        ...captureData,
        note: e.target.value
      }),
      placeholder: "Ajoutez des observations sur cette photo (comportement, particularit\xE9s...)",
      className: `w-full p-2 border-2 rounded resize-none focus:outline-none ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-slate-100 placeholder-slate-400 focus:border-indigo-500' : 'bg-white border-gray-300 text-gray-900 focus:border-red-500'}`,
      rows: "3"
    })), /*#__PURE__*/React.createElement("div", {
      className: "space-y-2 pt-4"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex gap-2"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => {
        setView('detail');
        setEditPhotoIndex(null);
        setCaptureData({
          photo: null,
          photoPreview: null,
          date: new Date().toISOString().split('T')[0],
          location: '',
          coordinates: null,
          sex: '',
          note: ''
        });
      },
      className: `flex-1 ${currentTheme.btnSecondary} py-3 rounded-lg font-bold transition`
    }, "Annuler"), /*#__PURE__*/React.createElement("button", {
      onClick: handleEditSave,
      disabled: !captureData.photoPreview,
      className: `flex-1 ${currentTheme.btnSuccess} py-3 rounded-lg font-bold transition disabled:bg-gray-300 disabled:cursor-not-allowed`
    }, "\uD83D\uDCBE Enregistrer")), /*#__PURE__*/React.createElement("button", {
      onClick: handleDeletePhoto,
      className: `w-full ${currentTheme.btnDanger} py-3 rounded-lg font-bold transition`
    }, "\uD83D\uDDD1\uFE0F Supprimer cette observation")))));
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
    return /*#__PURE__*/React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, /*#__PURE__*/React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('list'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, /*#__PURE__*/React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), /*#__PURE__*/React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "Minimap des Observations"), /*#__PURE__*/React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, allObservations.length, " observation(s) g\xE9olocalis\xE9e(s)")), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border}`
    }, allObservations.length === 0 ? /*#__PURE__*/React.createElement("div", {
      className: "text-center py-12"
    }, /*#__PURE__*/React.createElement(MapPin, {
      size: 48,
      className: "mx-auto mb-4 text-gray-400"
    }), /*#__PURE__*/React.createElement("p", {
      className: "text-gray-500"
    }, "Aucune observation g\xE9olocalis\xE9e pour le moment."), /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-gray-400 mt-2"
    }, "Utilisez le bouton GPS lors de vos captures pour les voir appara\xEEtre ici !")) : /*#__PURE__*/React.createElement("div", {
      className: "space-y-4"
    }, /*#__PURE__*/React.createElement("div", {
      style: {
        height: '500px'
      }
    }, /*#__PURE__*/React.createElement(LeafletMap, {
      observations: allObservations,
      onMarkerClick: obs => {
        setSelectedBird(obs.bird);
        setView('detail');
      }
    })), /*#__PURE__*/React.createElement("div", {
      className: "p-6"
    }, /*#__PURE__*/React.createElement("h3", {
      className: `font-bold mb-3 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Liste des observations"), /*#__PURE__*/React.createElement("div", {
      className: "space-y-2 max-h-64 overflow-y-auto"
    }, allObservations.map((obs, idx) => /*#__PURE__*/React.createElement("div", {
      key: idx,
      onClick: () => {
        setSelectedBird(obs.bird);
        setView('detail');
      },
      className: "flex items-center gap-3 bg-gray-50 p-3 rounded-lg cursor-pointer hover:bg-blue-50 transition"
    }, /*#__PURE__*/React.createElement(MapPin, {
      size: 20,
      className: "text-red-500"
    }), /*#__PURE__*/React.createElement("div", {
      className: "flex-1"
    }, /*#__PURE__*/React.createElement("div", {
      className: "font-semibold text-sm"
    }, obs.bird.nom_francais), /*#__PURE__*/React.createElement("div", {
      className: "text-xs text-gray-500"
    }, obs.photo.date, " - ", obs.photo.location || 'Localisation inconnue'), /*#__PURE__*/React.createElement("div", {
      className: "text-xs text-gray-400"
    }, "\uD83D\uDCCD ", obs.photo.coordinates.lat.toFixed(4), ", ", obs.photo.coordinates.lng.toFixed(4)))))))))));
  }

  // Vue Partage
  if (view === 'share') {
    const regenerateToken = async () => {
      if (!(await appConfirm('Voulez-vous vraiment régénérer votre lien de partage ? L\'ancien lien ne fonctionnera plus.'))) return;
      try {
        const response = await fetch('/api/share/regenerate', {
          method: 'POST',
          credentials: 'same-origin'
        });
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
    return /*#__PURE__*/React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, /*#__PURE__*/React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('list'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, /*#__PURE__*/React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), /*#__PURE__*/React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "Partager mon profil"), /*#__PURE__*/React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, "Partagez vos d\xE9couvertes avec vos amis")), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-6`
    }, /*#__PURE__*/React.createElement("div", {
      className: "bg-blue-50 dark:bg-blue-900 p-4 rounded-lg border-2 border-blue-200 dark:border-blue-700"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-2 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDD12 Partage s\xE9curis\xE9"), /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-gray-700 dark:text-gray-300"
    }, "Votre lien de partage est unique et s\xE9curis\xE9. Les personnes qui visitent votre profil pourront voir vos d\xE9couvertes en ", /*#__PURE__*/React.createElement("strong", null, "lecture seule"), ".")), /*#__PURE__*/React.createElement("div", {
      className: "bg-green-50 dark:bg-green-900 p-4 rounded-lg border-2 border-green-200 dark:border-green-700"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\u2699\uFE0F Options d'affichage"), /*#__PURE__*/React.createElement("label", {
      className: "flex items-center gap-3 cursor-pointer"
    }, /*#__PURE__*/React.createElement("input", {
      type: "checkbox",
      checked: showMap,
      onChange: async e => {
        const newValue = e.target.checked;
        setShowMap(newValue);
        try {
          await fetch('/api/share/show-map', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify({
              show_map: newValue
            })
          });
        } catch (error) {
          console.error('Erreur mise à jour show_map:', error);
          setShowMap(!newValue); // Rollback en cas d'erreur
        }
      },
      className: "w-5 h-5 accent-green-600"
    }), /*#__PURE__*/React.createElement("span", {
      className: "text-sm text-gray-700 dark:text-gray-300"
    }, /*#__PURE__*/React.createElement("strong", null, "Afficher la carte \uD83D\uDDFA\uFE0F"), " sur mon profil public", /*#__PURE__*/React.createElement("p", {
      className: "text-xs opacity-75 mt-1"
    }, "La carte affiche toutes vos photos avec coordonn\xE9es GPS")))), shareToken && /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block font-bold mb-2 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Votre lien de partage"), /*#__PURE__*/React.createElement("div", {
      className: "flex gap-2"
    }, /*#__PURE__*/React.createElement("input", {
      type: "text",
      value: shareUrl,
      readOnly: true,
      className: `flex-1 p-2 border-2 rounded font-mono text-sm ${theme === 'dark' ? 'bg-slate-600 border-slate-500 text-white' : 'bg-gray-50 border-gray-300 text-gray-900'}`
    }), /*#__PURE__*/React.createElement("button", {
      onClick: copyToClipboard,
      className: `${currentTheme.btnPrimary} px-4 rounded font-bold`
    }, "\uD83D\uDCCB Copier"))), /*#__PURE__*/React.createElement("div", {
      className: "flex gap-2"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: regenerateToken,
      className: `flex-1 ${currentTheme.btnDanger} py-3 rounded-lg font-bold`
    }, "\uD83D\uDD04 R\xE9g\xE9n\xE9rer le lien"), /*#__PURE__*/React.createElement("a", {
      href: shareUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      className: `flex-1 ${currentTheme.btnSuccess} py-3 rounded-lg font-bold text-center`
    }, "\uD83D\uDC41\uFE0F Pr\xE9visualiser"))), /*#__PURE__*/React.createElement("div", {
      className: "bg-yellow-50 dark:bg-yellow-900 p-4 rounded-lg border-2 border-yellow-200 dark:border-yellow-700"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDCA1 Astuce"), /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-gray-700 dark:text-gray-300"
    }, "Si vous souhaitez r\xE9voquer l'acc\xE8s \xE0 votre profil, r\xE9g\xE9n\xE9rez simplement votre lien de partage. L'ancien lien cessera de fonctionner imm\xE9diatement.")))));
  }

  // Vue Paramètres
  if (view === 'settings') {
    return /*#__PURE__*/React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, /*#__PURE__*/React.createElement("div", {
      className: "max-w-2xl mx-auto"
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('list'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, /*#__PURE__*/React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), /*#__PURE__*/React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "\u2699\uFE0F Param\xE8tres"), /*#__PURE__*/React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, "Personnalisez votre exp\xE9rience")), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-6`
    }, /*#__PURE__*/React.createElement("div", {
      className: "bg-blue-50 dark:bg-blue-900 rounded-lg p-4"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83C\uDFA8 Th\xE8me d'affichage"), /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-gray-700 dark:text-gray-300 mb-3"
    }, "Choisissez le th\xE8me visuel de l'application"), /*#__PURE__*/React.createElement("div", {
      className: "grid grid-cols-3 gap-2"
    }, Object.entries(themes).map(([key, themeObj]) => /*#__PURE__*/React.createElement("button", {
      key: key,
      onClick: () => updateTheme(key),
      className: `py-3 px-4 rounded-lg font-bold transition ${theme === key ? 'ring-4 ring-blue-500 scale-105' : 'hover:scale-105'}`,
      style: {
        background: key === 'pokemon' ? '#dc2626' : key === 'dark' ? '#334155' : '#f5e6d3'
      }
    }, /*#__PURE__*/React.createElement("div", {
      className: key === 'white' ? 'text-amber-800' : 'text-white'
    }, themeObj.name))))), /*#__PURE__*/React.createElement("div", {
      className: "bg-purple-50 dark:bg-purple-900 rounded-lg p-4"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDDBC\uFE0F Photo de profil"), /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-gray-700 dark:text-gray-300 mb-3"
    }, "Importez une image ou choisissez une de vos photos de d\xE9couverte comme photo de profil. Elle appara\xEEt sur votre profil public et dans l'annuaire."), /*#__PURE__*/React.createElement("div", {
      className: "flex items-center gap-4 mb-3"
    }, /*#__PURE__*/React.createElement("div", {
      className: "w-20 h-20 rounded-full overflow-hidden border-4 border-white shadow-lg bg-blue-400 flex items-center justify-center text-4xl flex-shrink-0"
    }, profilePhoto ? /*#__PURE__*/React.createElement("img", {
      src: profilePhoto,
      alt: "Photo de profil",
      className: "w-full h-full object-cover"
    }) : '🦅'), /*#__PURE__*/React.createElement("div", {
      className: "flex flex-col gap-2"
    }, /*#__PURE__*/React.createElement("label", {
      className: "cursor-pointer"
    }, /*#__PURE__*/React.createElement("span", {
      className: "bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm px-4 py-2 rounded-lg transition inline-block"
    }, "\uD83D\uDCE4 Importer une image"), /*#__PURE__*/React.createElement("input", {
      type: "file",
      accept: "image/*",
      className: "hidden",
      onChange: uploadProfilePhoto
    })), /*#__PURE__*/React.createElement("button", {
      onClick: () => {
        const next = !showProfilePhotoPicker;
        setShowProfilePhotoPicker(next);
        if (next) loadPickerPhotos();
      },
      className: "bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm px-4 py-2 rounded-lg transition"
    }, profilePhoto ? '📷 Changer (mes photos)' : '📷 Choisir parmi mes photos'), profilePhoto && /*#__PURE__*/React.createElement("button", {
      onClick: clearProfilePhoto,
      className: "bg-red-500 hover:bg-red-600 text-white font-bold text-sm px-4 py-2 rounded-lg transition"
    }, "\uD83D\uDDD1\uFE0F Retirer"))), showProfilePhotoPicker && /*#__PURE__*/React.createElement("div", {
      className: "bg-white dark:bg-slate-700 rounded-lg border-2 border-purple-200 dark:border-purple-700 p-3 max-h-64 overflow-y-auto"
    }, pickerPhotos === null ? /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-center py-8"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-2xl animate-pulse"
    }, "\u23F3")) : pickerPhotos.length === 0 ? /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-gray-500 text-center py-6"
    }, "Ajoutez d'abord des photos \xE0 vos d\xE9couvertes.") : /*#__PURE__*/React.createElement("div", {
      className: "grid grid-cols-3 gap-2"
    }, pickerPhotos.map(photo => /*#__PURE__*/React.createElement("button", {
      key: photo.id,
      onClick: () => selectProfilePhoto(photo),
      className: "relative rounded-lg overflow-hidden aspect-square group",
      title: "Choisir comme photo de profil"
    }, /*#__PURE__*/React.createElement(LazyImage, {
      src: photo.thumbnail,
      alt: "Option photo de profil",
      className: "w-full h-full"
    }), /*#__PURE__*/React.createElement("div", {
      className: "absolute inset-0 bg-black opacity-0 group-hover:opacity-40 transition flex items-center justify-center text-white font-bold text-xs"
    }, "Choisir")))))), /*#__PURE__*/React.createElement("div", {
      className: "bg-green-50 dark:bg-green-900 rounded-lg p-4"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-2 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDC41\uFE0F Visites de mon profil public"), /*#__PURE__*/React.createElement("div", {
      className: "flex items-center gap-4"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-3xl font-bold text-green-600"
    }, visitCount), /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-gray-700 dark:text-gray-300"
    }, "visite", visitCount > 1 ? 's' : '', " au total sur votre profil public")), /*#__PURE__*/React.createElement("p", {
      className: "text-xs text-gray-500 dark:text-gray-400 mt-2"
    }, "Le compteur s'incr\xE9mente \xE0 chaque fois que quelqu'un consulte votre profil public via votre lien de partage.")), /*#__PURE__*/React.createElement("div", {
      className: "bg-blue-50 dark:bg-blue-900 rounded-lg p-4"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-2 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83C\uDF0D Annuaire public"), /*#__PURE__*/React.createElement("label", {
      className: "flex items-center gap-3 cursor-pointer"
    }, /*#__PURE__*/React.createElement("input", {
      type: "checkbox",
      checked: profileListed,
      onChange: e => updateProfileListed(e.target.checked),
      className: "w-5 h-5 accent-blue-600"
    }), /*#__PURE__*/React.createElement("span", {
      className: "text-sm text-gray-700 dark:text-gray-300"
    }, /*#__PURE__*/React.createElement("strong", null, "Appara\xEEtre"), " dans l'annuaire des naturalistes")), /*#__PURE__*/React.createElement("p", {
      className: "text-xs text-gray-500 dark:text-gray-400 mt-2"
    }, "Votre profil restera accessible via votre lien de partage m\xEAme si vous le masquez de l'annuaire."), /*#__PURE__*/React.createElement("a", {
      href: "/profiles",
      target: "_blank",
      rel: "noopener noreferrer",
      className: "inline-block mt-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm px-4 py-2 rounded-lg transition"
    }, "\uD83C\uDF0D Voir l'annuaire")), /*#__PURE__*/React.createElement("div", {
      className: "bg-gray-100 dark:bg-gray-700 rounded-lg p-4"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-2 text-gray-800 dark:text-white"
    }, "\u2139\uFE0F Informations"), /*#__PURE__*/React.createElement("div", {
      className: "text-sm text-gray-700 dark:text-gray-300 space-y-1"
    }, /*#__PURE__*/React.createElement("p", null, "\u2022 Le th\xE8me est sauvegard\xE9 automatiquement"), /*#__PURE__*/React.createElement("p", null, "\u2022 Les oiseaux sont organis\xE9s par r\xE9gion (France, Europe, Afrique, etc.)"), /*#__PURE__*/React.createElement("p", null, "\u2022 La num\xE9rotation est unique et continue sur toute la liste"))), /*#__PURE__*/React.createElement("div", {
      className: "bg-blue-50 dark:bg-blue-900 rounded-lg p-4"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDCE7 Contacter l'administrateur"), /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-gray-700 dark:text-gray-300 mb-3"
    }, "Besoin d'aide ? Mot de passe oubli\xE9 ? Envoyez un message \xE0 l'admin."), /*#__PURE__*/React.createElement("form", {
      onSubmit: async e => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const subject = formData.get('subject');
        const message = formData.get('message');
        try {
          const response = await fetch('/api/messages/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify({
              subject,
              message
            })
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
      },
      className: "space-y-3"
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`
    }, "Sujet (3-100 caract\xE8res)"), /*#__PURE__*/React.createElement("input", {
      type: "text",
      name: "subject",
      required: true,
      minLength: "3",
      maxLength: "100",
      placeholder: "Ex: Mot de passe oubli\xE9",
      className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
    })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`
    }, "Message (10-1000 caract\xE8res)"), /*#__PURE__*/React.createElement("textarea", {
      name: "message",
      required: true,
      minLength: "10",
      maxLength: "1000",
      rows: "4",
      placeholder: "D\xE9crivez votre demande...",
      className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 resize-none"
    })), /*#__PURE__*/React.createElement("button", {
      type: "submit",
      className: "w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg transition"
    }, "\uD83D\uDCE8 Envoyer le message"), /*#__PURE__*/React.createElement("p", {
      className: "text-xs text-gray-500 dark:text-gray-400"
    }, "\u26A0\uFE0F Limite : 3 messages par heure"))), /*#__PURE__*/React.createElement("div", {
      className: "bg-green-50 dark:bg-green-900 rounded-lg p-4"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-3 flex items-center gap-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDD12 Changer le mot de passe"), /*#__PURE__*/React.createElement("form", {
      onSubmit: async e => {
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
            headers: {
              'Content-Type': 'application/json'
            },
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
      },
      className: "space-y-3"
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`
    }, "Mot de passe actuel"), /*#__PURE__*/React.createElement("input", {
      type: "password",
      name: "current_password",
      required: true,
      className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
    })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`
    }, "Nouveau mot de passe"), /*#__PURE__*/React.createElement("input", {
      type: "password",
      name: "new_password",
      required: true,
      minLength: "6",
      className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
    })), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("label", {
      className: `block text-sm font-medium mb-1 ${theme === 'dark' ? 'text-white' : 'text-gray-700'}`
    }, "Confirmer le nouveau mot de passe"), /*#__PURE__*/React.createElement("input", {
      type: "password",
      name: "confirm_password",
      required: true,
      minLength: "6",
      className: "w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500"
    })), /*#__PURE__*/React.createElement("button", {
      type: "submit",
      className: "w-full bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg transition"
    }, "\uD83D\uDD10 Changer le mot de passe"))), user?.is_admin && /*#__PURE__*/React.createElement("div", {
      className: "bg-yellow-100 dark:bg-yellow-900 rounded-lg p-4"
    }, /*#__PURE__*/React.createElement("h3", {
      className: "font-bold mb-2 text-gray-800 dark:text-white"
    }, "\uD83D\uDC1B Debug Session (Mobile)"), /*#__PURE__*/React.createElement("button", {
      onClick: async () => {
        try {
          const response = await fetch('/api/debug/session', {
            credentials: 'same-origin'
          });
          const data = await response.json();
          console.log('📊 DEBUG SESSION:', data);
          alert(JSON.stringify(data, null, 2));
        } catch (error) {
          console.error('Erreur debug:', error);
          showToast('Erreur: ' + error.message, 'error');
        }
      },
      className: "w-full bg-yellow-500 hover:bg-yellow-600 text-white font-bold py-2 px-4 rounded"
    }, "\uD83D\uDD0D Tester la session"), /*#__PURE__*/React.createElement("p", {
      className: "text-xs mt-2 text-gray-600 dark:text-gray-300"
    }, "Ouvrez la console (F12) pour voir les logs d\xE9taill\xE9s")))));
  }

  // Vue Administration
  if (view === 'admin' && user?.is_admin) {
    return /*#__PURE__*/React.createElement("div", {
      className: `min-h-screen ${currentTheme.bg} p-4`
    }, /*#__PURE__*/React.createElement("div", {
      className: "max-w-4xl mx-auto"
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.bgHeader} rounded-t-3xl p-6`
    }, /*#__PURE__*/React.createElement("button", {
      onClick: () => setView('list'),
      className: `flex items-center gap-2 ${currentTheme.text} mb-4 hover:opacity-80`
    }, /*#__PURE__*/React.createElement(ChevronLeft, {
      size: 24
    }), "Retour"), /*#__PURE__*/React.createElement("h2", {
      className: `text-2xl font-bold ${currentTheme.text}`
    }, "\u2699\uFE0F Administration"), /*#__PURE__*/React.createElement("p", {
      className: `${currentTheme.textSecondary} text-sm`
    }, "Statistiques et gestion du site")), /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.card} border-4 ${currentTheme.border} p-6 space-y-6`
    }, adminStats ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement("div", {
      className: "grid grid-cols-1 md:grid-cols-3 gap-4"
    }, /*#__PURE__*/React.createElement("div", {
      className: `${currentTheme.gradient} ${currentTheme.text} rounded-lg p-6 text-center`
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-4xl font-bold"
    }, adminStats.total_users), /*#__PURE__*/React.createElement("div", {
      className: "text-sm opacity-80 mt-2"
    }, "Utilisateurs")), /*#__PURE__*/React.createElement("div", {
      className: "bg-gradient-to-r from-green-500 to-emerald-600 text-white rounded-lg p-6 text-center"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-4xl font-bold"
    }, adminStats.active_users || 0), /*#__PURE__*/React.createElement("div", {
      className: "text-sm opacity-80 mt-2"
    }, "Utilisateurs actifs"), /*#__PURE__*/React.createElement("div", {
      className: "text-xs opacity-60 mt-1"
    }, "(avec photos)")), /*#__PURE__*/React.createElement("div", {
      className: "bg-gradient-to-r from-orange-500 to-red-600 text-white rounded-lg p-6 text-center"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-4xl font-bold"
    }, adminStats.storage_mb, " MB"), /*#__PURE__*/React.createElement("div", {
      className: "text-sm opacity-80 mt-2"
    }, "Stockage utilis\xE9"))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
      className: `font-bold text-xl mb-4 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "\uD83D\uDCCA D\xE9tails des utilisateurs"), /*#__PURE__*/React.createElement("div", {
      className: "bg-white dark:bg-slate-700 rounded-lg overflow-hidden border-2 border-gray-200 dark:border-slate-600"
    }, /*#__PURE__*/React.createElement("div", {
      className: "overflow-x-auto"
    }, /*#__PURE__*/React.createElement("table", {
      className: "w-full"
    }, /*#__PURE__*/React.createElement("thead", {
      className: "bg-gray-100 dark:bg-slate-600"
    }, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", {
      className: `px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Utilisateur"), /*#__PURE__*/React.createElement("th", {
      className: `px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Inscription"), /*#__PURE__*/React.createElement("th", {
      className: `px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "D\xE9couvertes"), /*#__PURE__*/React.createElement("th", {
      className: `px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Photos"), /*#__PURE__*/React.createElement("th", {
      className: `px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Stockage"), /*#__PURE__*/React.createElement("th", {
      className: `px-4 py-3 text-left text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "Actions"))), /*#__PURE__*/React.createElement("tbody", {
      className: "divide-y divide-gray-200 dark:divide-slate-600"
    }, adminStats.users.map((u, idx) => /*#__PURE__*/React.createElement("tr", {
      key: idx,
      className: "hover:bg-gray-50 dark:hover:bg-slate-600"
    }, /*#__PURE__*/React.createElement("td", {
      className: `px-4 py-3 font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, u.username), /*#__PURE__*/React.createElement("td", {
      className: `px-4 py-3 text-sm ${theme === 'dark' ? 'text-slate-300' : 'text-gray-600'}`
    }, u.created_at), /*#__PURE__*/React.createElement("td", {
      className: "px-4 py-3 text-center"
    }, u.discoveries_count > 0 ? `✅ ${u.discoveries_count}` : '❌'), /*#__PURE__*/React.createElement("td", {
      className: `px-4 py-3 text-center ${theme === 'dark' ? 'text-slate-300' : 'text-gray-600'}`
    }, u.photos_count > 0 ? /*#__PURE__*/React.createElement("span", {
      className: u.photos_count >= 10000 ? 'text-red-600 font-bold' : ''
    }, "\uD83D\uDCF7 ", u.photos_count, " ", u.photos_count >= 10000 ? '⚠️ MAX' : '') : '❌'), /*#__PURE__*/React.createElement("td", {
      className: `px-4 py-3 text-sm ${theme === 'dark' ? 'text-slate-300' : 'text-gray-600'}`
    }, u.storage_used ? `${(u.storage_used / (1024 * 1024)).toFixed(1)} MB` : '-'), /*#__PURE__*/React.createElement("td", {
      className: "px-4 py-3"
    }, /*#__PURE__*/React.createElement("button", {
      onClick: async () => {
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
      },
      className: "bg-orange-500 hover:bg-orange-600 text-white text-xs px-3 py-1 rounded transition",
      title: "R\xE9initialiser le mot de passe"
    }, "\uD83D\uDD12 Reset MDP"), /*#__PURE__*/React.createElement("button", {
      onClick: async () => {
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
      },
      className: "bg-blue-500 hover:bg-blue-600 text-white text-xs px-3 py-1 rounded transition mt-1 w-full",
      title: "Voir les photos du compte"
    }, "\uD83D\uDCF7 Photos"), /*#__PURE__*/React.createElement("button", {
      onClick: async () => {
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
      },
      className: "bg-red-600 hover:bg-red-700 text-white text-xs px-3 py-1 rounded transition mt-1 w-full",
      title: "Supprimer le compte"
    }, "\uD83D\uDDD1\uFE0F Supprimer"))))))))), adminMessages && /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
      className: `font-bold text-xl mb-4 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "\uD83D\uDCE8 Messages (", adminMessages.unread > 0 && /*#__PURE__*/React.createElement("span", {
      className: "text-red-500"
    }, adminMessages.unread, " non lu(s)"), ")"), adminMessages.messages.length > 0 ? /*#__PURE__*/React.createElement("div", {
      className: "space-y-3"
    }, adminMessages.messages.map(msg => /*#__PURE__*/React.createElement("div", {
      key: msg.id,
      className: `border-2 rounded-lg p-4 ${msg.is_read ? 'bg-gray-50 dark:bg-slate-700 border-gray-300 dark:border-slate-600' : 'bg-blue-50 dark:bg-blue-900 border-blue-400 dark:border-blue-600'}`
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex justify-between items-start mb-2"
    }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h4", {
      className: `font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, msg.is_read ? '' : '🔵 ', msg.subject), /*#__PURE__*/React.createElement("p", {
      className: "text-sm text-gray-500 dark:text-gray-400"
    }, "De: ", msg.username, " \u2022 ", new Date(msg.created_at).toLocaleString('fr-FR'))), /*#__PURE__*/React.createElement("div", {
      className: "flex gap-2"
    }, !msg.is_read && /*#__PURE__*/React.createElement("button", {
      onClick: async () => {
        try {
          await fetch(`/api/messages/mark-read/${msg.id}`, {
            method: 'POST',
            credentials: 'same-origin'
          });
          loadAdminMessages(); // Recharger les messages
        } catch (error) {
          console.error('Erreur:', error);
        }
      },
      className: "bg-green-500 hover:bg-green-600 text-white text-xs px-2 py-1 rounded",
      title: "Marquer comme lu"
    }, "\u2713"), /*#__PURE__*/React.createElement("button", {
      onClick: async () => {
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
      },
      className: "bg-red-500 hover:bg-red-600 text-white text-xs px-2 py-1 rounded",
      title: "Supprimer"
    }, "\uD83D\uDDD1\uFE0F"))), /*#__PURE__*/React.createElement("p", {
      className: `text-sm whitespace-pre-wrap ${theme === 'dark' ? 'text-gray-300' : 'text-gray-700'}`
    }, msg.message)))) : /*#__PURE__*/React.createElement("div", {
      className: "text-center py-8 bg-gray-100 dark:bg-slate-700 rounded-lg"
    }, /*#__PURE__*/React.createElement("p", {
      className: "text-gray-500 dark:text-gray-400"
    }, "Aucun message")))) : /*#__PURE__*/React.createElement("div", {
      className: "text-center py-12"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-4xl mb-4"
    }, "\u23F3"), /*#__PURE__*/React.createElement("p", {
      className: "text-gray-500"
    }, "Chargement des statistiques...")), adminViewedPhotos && /*#__PURE__*/React.createElement("div", {
      className: "mt-6 border-t-2 border-gray-200 dark:border-slate-600 pt-6"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex items-center justify-between mb-4"
    }, /*#__PURE__*/React.createElement("h3", {
      className: `font-bold text-xl ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`
    }, "\uD83D\uDCF7 Photos de ", adminViewedPhotos.username, /*#__PURE__*/React.createElement("span", {
      className: "text-sm font-normal text-gray-500 ml-2"
    }, "(", adminViewedPhotos.total_photos, " photos, ", adminViewedPhotos.discovered_count, " esp\xE8ces)")), /*#__PURE__*/React.createElement("button", {
      onClick: () => setAdminViewedPhotos(null),
      className: "bg-gray-400 hover:bg-gray-500 text-white px-3 py-1 rounded text-sm font-bold transition"
    }, "\u2716 Fermer")), adminViewedPhotos.photos.length === 0 ? /*#__PURE__*/React.createElement("p", {
      className: `text-center py-8 ${theme === 'dark' ? 'text-gray-400' : 'text-gray-500'}`
    }, "Ce compte n'a aucune photo.") : /*#__PURE__*/React.createElement("div", {
      className: "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3"
    }, adminViewedPhotos.photos.map(ph => /*#__PURE__*/React.createElement("div", {
      key: ph.id,
      className: "bg-gray-100 rounded-lg overflow-hidden"
    }, /*#__PURE__*/React.createElement(LazyImage, {
      src: ph.photo_data,
      alt: `#${ph.bird_number}`,
      className: "w-full h-40"
    }), /*#__PURE__*/React.createElement("div", {
      className: "p-2"
    }, /*#__PURE__*/React.createElement("div", {
      className: "text-xs font-bold"
    }, "#", ph.bird_number), /*#__PURE__*/React.createElement("div", {
      className: "text-xs text-gray-500 truncate"
    }, ph.date || '', " ", ph.location ? '· ' + ph.location : '')))))))));
  }

  // Panneau de debug pour admin (visible partout)
  const DebugPanel = () => {
    if (!user?.is_admin || debugLogs.length === 0) return null;
    return /*#__PURE__*/React.createElement("div", {
      className: "fixed bottom-4 right-4 z-50 bg-black bg-opacity-90 text-white p-3 rounded-lg max-w-md w-full max-h-64 overflow-y-auto text-xs font-mono shadow-2xl"
    }, /*#__PURE__*/React.createElement("div", {
      className: "flex justify-between items-center mb-2 border-b border-gray-600 pb-2"
    }, /*#__PURE__*/React.createElement("span", {
      className: "font-bold"
    }, "\uD83D\uDC1B Debug Logs (Admin)"), /*#__PURE__*/React.createElement("button", {
      onClick: () => setDebugLogs([]),
      className: "text-red-400 hover:text-red-300"
    }, "\u2716")), debugLogs.map((log, i) => /*#__PURE__*/React.createElement("div", {
      key: i,
      className: `py-1 ${log.type === 'error' ? 'text-red-400' : 'text-green-400'}`
    }, /*#__PURE__*/React.createElement("span", {
      className: "text-gray-500"
    }, log.timestamp), " ", log.message)));
  };
  return /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(DebugPanel, null), null);

  // Note: Le code ci-dessus ne devrait jamais être atteint car toutes les vues font un return
  // Le composant ImageViewer doit être ajouté dans chaque vue qui l'utilise
};

// Mount the app into the #root element
const root = document.getElementById('root');
if (root) {
  ReactDOM.createRoot(root).render(/*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(BirdPokedex, null), /*#__PURE__*/React.createElement(UIHost, null)));
}
